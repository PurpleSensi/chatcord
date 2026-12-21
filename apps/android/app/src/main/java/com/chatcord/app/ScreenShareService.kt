package com.chatcord.app

import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.os.*
import android.util.Log
import okhttp3.*
import org.json.JSONObject
import org.webrtc.*
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Runs in :share, without loading WebView or re-opening its profile. */
class ScreenShareService : Service() {
    companion object {
        const val START = "com.chatcord.app.SHARE_START"
        const val STOP = "com.chatcord.app.SHARE_STOP"
        
        private const val TAG = "ChatcordShare"
        private const val NOTIFY = 1201
        private var initialized = false
    }
    private var base = ChatcordEndpoints.ORIGIN
    private val main = Handler(Looper.getMainLooper())
    private val thread = HandlerThread("ShareWorker").apply { start() }
    private val worker = Handler(thread.looper)
    private val closing = AtomicBoolean()
    private var receiver: Messenger? = null
    private val commands = Messenger(Handler(Looper.getMainLooper()) {
        if (it.sendingUid == android.os.Process.myUid()) {
            if (it.what==1) {
                val next=StreamQuality.parse(it.data.getString("quality").orEmpty())
                enqueue { changeQuality(next) }
            } else stop("Transmissão encerrada.")
        }
        true
    })
    private val died = IBinder.DeathRecipient { stop("Chamada encerrada.") }
    private var started = false
    private var channel = 0
    private var owner = ""
    private var me = -1
    private var modern = false
    private var joined = false
    private var quality = StreamQuality.AUTO
    private var firstFrame = false
    private val httpClient = lazy { OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(18,TimeUnit.SECONDS).followRedirects(false).build() }
    private val client by httpClient
    private var socket: WebSocket? = null
    private var capture: ProjectionFrames? = null
    private var source: VideoSource? = null
    private var track: VideoTrack? = null
    private var factory: PeerConnectionFactory? = null
    private val stream = "android-screen-" + java.util.UUID.randomUUID()
    private val servers = mutableListOf<PeerConnection.IceServer>()
    private val peers = mutableMapOf<String, Peer>()
    override fun onBind(intent: Intent?) = null
    private fun enqueue(action: () -> Unit) {
        if (!closing.get()) worker.post {
            if (!closing.get()) try { action() } catch (ex: Throwable) {
                Log.e(TAG,"SHARE_OPERATION",ex)
                stop("A transmissão foi interrompida (" + ex.javaClass.simpleName + ").")
            }
        }
    }
    @Suppress("DEPRECATION")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action != START) { stop("Transmissão encerrada."); return START_NOT_STICKY }
        if (started || closing.get()) return START_NOT_STICKY
        started = true
        try {
            receiver = checkNotNull(intent.getParcelableExtra<Messenger>("receiver"))
            receiver!!.binder.linkToDeath(died,0)
            val stop = PendingIntent.getService(this,NOTIFY,Intent(this,ScreenShareService::class.java)
                .setAction(STOP),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val nc = "chatcord_screen"
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(nc,"Compartilhamento de tela",NotificationManager.IMPORTANCE_LOW))
            val notification = Notification.Builder(this,nc)
                .setSmallIcon(android.R.drawable.ic_menu_share)
                .setContentTitle("Chatcord • Compartilhamento de tela")
                .setContentText("Para encerrar a captura, toque em Parar.")
                .setOngoing(true).addAction(Notification.Action.Builder(null,"Parar",stop).build()).build()
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFY,notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            else startForeground(NOTIFY,notification)
            // NetworkMonitor runs through JNI. A permission exception on that thread aborts
            // native WebRTC, outside the reach of a Kotlin catch on our worker.
            if (checkSelfPermission(android.Manifest.permission.ACCESS_NETWORK_STATE) !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                stop("Acesso ao estado da rede ausente. Atualize o Chatcord.")
                return START_NOT_STICKY
            }
            val grant = checkNotNull(intent.getParcelableExtra<Intent>("capture"))
            channel = intent.getIntExtra("channel",0)
            owner = intent.getStringExtra("parent").orEmpty()
            base = intent.getStringExtra("base").orEmpty()
            require(base in ChatcordEndpoints.allowed)
            val cookie = intent.getStringExtra("session").orEmpty()
            quality = StreamQuality.parse(intent.getStringExtra("quality") ?: if (intent.getBooleanExtra("economy",true)) "economy" else "balanced")
            require(channel > 0 && cookie.matches(Regex("s=[a-f0-9]{64}")))
            report("starting","Preparando a captura…")
            worker.postDelayed({ if (!joined && !closing.get()) stop("A sala demorou para responder. Tente novamente.") },45000)
            enqueue {
                if (!initialized) {
                    PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions
                        .builder(applicationContext).createInitializationOptions())
                    initialized = true
                }
                val f = PeerConnectionFactory.builder()
                    .setVideoEncoderFactory(SoftwareVideoEncoderFactory())
                    .setVideoDecoderFactory(SoftwareVideoDecoderFactory()).createPeerConnectionFactory()
                factory = f
                val video = f.createVideoSource(true)
                source = video
                track = f.createVideoTrack("video-" + stream,video)
                if (closing.get()) return@enqueue
                val frames = ProjectionFrames(this,worker,video.capturerObserver,quality,{
                    firstFrame = true
                    status()
                },::stop)
                capture = frames
                frames.start(grant)
                worker.postDelayed(qualityTick,4000L)
                // HTTP work is asynchronous so a slow TURN provider never blocks Stop.
                fetch("/api/build",cookie) { build ->
                    val protocol = build.optInt("androidScreenShareProtocol")
                    if (protocol < 2) { stop("Atualize o servidor Chatcord."); return@fetch }
                    modern = protocol >= 3 && owner.isNotBlank()
                    if (modern) configure(cookie)
                    else fetch("/api/me",cookie) {
                        me = it.getInt("id")
                        configure(cookie)
                    }
                }
            }
        } catch (e: Throwable) {
            Log.e(TAG,"START",e)
            stop("Não foi possível iniciar a captura. Autorize novamente.")
        }
        return START_NOT_STICKY
    }
    private fun fetch(path: String,cookie: String, consume: (JSONObject)->Unit) {
        val request = Request.Builder().url(base + path).header("Cookie",cookie).build()
        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call,e: java.io.IOException) { stop("Sem resposta do servidor. Verifique a rede.") }
            override fun onResponse(call: Call,response: Response) {
                try {
                    response.use {
                        if (!it.isSuccessful) {
                            stop(if (it.code == 401) "Entre novamente no Chatcord." else "Falha na configuração (HTTP ${it.code}).")
                            return
                        }
                        val json = JSONObject(it.body?.string().orEmpty())
                        enqueue { consume(json) }
                    }
                } catch (_: Exception) { stop("Resposta inválida do servidor.") }
            }
        })
    }
    private fun configure(cookie: String) = fetch("/api/config",cookie) { cfg ->
        val ice = cfg.getJSONArray("ice")
        for (i in 0 until ice.length()) {
            val value = ice.optJSONObject(i) ?: continue
            val urls = value.optJSONArray("urls")?.let { a -> (0 until a.length()).map { a.optString(it) } }
                ?: listOf(value.optString("urls"))
            val valid = urls.filter { it.startsWith("stun:") || it.startsWith("turn:") || it.startsWith("turns:") }
            if (valid.isNotEmpty()) servers.add(PeerConnection.IceServer.builder(valid)
                .setUsername(value.optString("username")).setPassword(value.optString("credential")).createIceServer())
        }
        check(servers.isNotEmpty())
        val req = Request.Builder().url(base.replace("https://","wss://") + "/ws")
            .header("Cookie",cookie).header("Origin",base).build()
        socket = client.newBuilder().readTimeout(0,TimeUnit.SECONDS).pingInterval(15,TimeUnit.SECONDS)
            .build().newWebSocket(req,object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket,text: String) { enqueue { handle(JSONObject(text)) } }
                override fun onClosing(webSocket: WebSocket,code: Int,reason: String) { stop("Sessão de tela encerrada.") }
                override fun onFailure(webSocket: WebSocket,t: Throwable,response: Response?) { stop("Conexão da tela interrompida.") }
            })
    }
    private fun send(msg: JSONObject) {
        if (!closing.get() && socket?.send(msg.toString()) != true) stop("Conexão de tela indisponível.")
    }
    private fun handle(m: JSONObject) {
        when (m.optString("t")) {
            "hello" -> send(JSONObject().put("t","vjoin").put("cid",channel)
                .put("screenOnly",true).put("parent",owner))
            "peers" -> {
                if (m.optInt("cid") != channel) return
                joined = true
                val list = m.getJSONArray("peers")
                for (i in 0 until list.length()) addPeer(list.getJSONObject(i))
                status()
            }
            "vpeer" -> if (joined && m.optInt("cid") == channel) { addPeer(m); status() }
            "vleave" -> { peers.remove(m.optString("id"))?.dispose(); peers.values.forEach { it.tune() }; status() }
            "sig" -> peers[m.optString("from")]?.receive(m.optJSONObject("data") ?: return)
            "err","vend" -> stop(m.optString("m","Você saiu da sala."))
        }
    }
    private fun addPeer(m: JSONObject) {
        val id = m.optString("id")
        if (id.isBlank() || id == owner || m.optInt("uid") == me || m.optBoolean("screenOnly") || id in peers) return
        val peer = Peer(id)
        peers[id] = peer
        peer.start()
        peers.values.forEach { it.tune() }
    }
    private fun status() {
        if (closing.get() || !firstFrame) return
        val count = peers.values.count { it.connected }
        when {
            count > 0 -> report("live","Tela conectada a $count " + (if (count == 1) "participante" else "participantes") + " • " + quality.wire)
            !joined -> report("connecting","Captura pronta. Conectando à sala…")
            peers.isEmpty() -> report("waiting","Captura ativa. Aguardando participantes.")
            else -> report("connecting","Conectando a tela aos participantes…")
        }
    }

    private val qualityTick=object: Runnable {
        override fun run() {
            if (closing.get()) return
            peers.values.toList().forEach { it.measure() }
            worker.postDelayed(this,4000L)
        }
    }
    private fun changeQuality(next: StreamQuality) {
        if(quality==next || closing.get())return
        quality=next
        capture?.changeQuality(next)
        peers.values.forEach { it.resetQuality() }
        status()
    }

    // Only this worker touches peer objects. No WebRTC method is called from its own callback.
    private inner class Peer(val id: String) : PeerConnection.Observer {
        private lateinit var pc: PeerConnection
        private val pending = ArrayList<IceCandidate>()
        private val descriptions = ArrayList<JSONObject>()
        private var ready = false
        private var sending = false
        private var busy = false
        private var retried = false
        private var sender: RtpSender? = null
        private val adaptation = QualityAdaptation()
        private var lastTune = ""
        private var measuring = false
        private var retryWaits = 0
        var connected = false
        private fun current(action: () -> Unit) = enqueue { if (peers[id] === this) action() }
        private fun signal(key: String,obj: JSONObject) = send(JSONObject().put("t","sig").put("to",id)
            .put("data",JSONObject().put(key,obj)))
        fun start() {
            val config = PeerConnection.RTCConfiguration(servers)
            config.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            config.enableImplicitRollback = true
            pc = checkNotNull(factory?.createPeerConnection(config,this))
            pc.setAudioPlayout(false)
            pc.setAudioRecording(false)
            signal("media",JSONObject().put("screen",true).put("screenStream",stream).put("cam",false))
            // On v15 the browser starts with an audio offer. Answer it before adding a video
            // transceiver. On v16 the browser is receive-only and waits for our offer.
            if (modern) attach()
            worker.postDelayed({ if (peers[id] === this && !connected) retry() },40000L)
        }
        private fun attach() {
            if (sending) return
            sending = true
            sender=pc.addTransceiver(checkNotNull(track),RtpTransceiver.RtpTransceiverInit(
                RtpTransceiver.RtpTransceiverDirection.SEND_ONLY,listOf(stream)))?.sender
            tune()
            describe(true)
        }
        private fun describe(offer: Boolean) {
            busy = true
            val listener = Sdp(created = { desc ->
                pc.setLocalDescription(Sdp(done = {
                    busy = false
                    signal("d",JSONObject().put("type",if (offer) "offer" else "answer").put("sdp",desc.description))
                    if (!offer && !sending) attach() else drainDescriptions()
                }),desc)
            })
            if (offer) pc.createOffer(listener,MediaConstraints()) else pc.createAnswer(listener,MediaConstraints())
        }
        fun receive(data: JSONObject) {
            data.optJSONObject("c")?.let {
                val ice = IceCandidate(it.optString("sdpMid"),it.optInt("sdpMLineIndex"),it.optString("candidate"))
                if (ready) pc.addIceCandidate(ice) else if (pending.size < 128) pending.add(ice)
            }
            val obj = data.optJSONObject("d") ?: return
            val type = when (obj.optString("type")) {
                "answer" -> SessionDescription.Type.ANSWER
                "offer" -> SessionDescription.Type.OFFER
                else -> return
            }
            if (busy) {
                if (descriptions.size < 8) descriptions.add(JSONObject().put("d", obj))
                return
            }
            if (type == SessionDescription.Type.ANSWER &&
                    pc.signalingState() != PeerConnection.SignalingState.HAVE_LOCAL_OFFER) return
            busy = true
            ready = false
            pc.setRemoteDescription(Sdp(done = {
                ready = true
                pending.forEach { pc.addIceCandidate(it) }
                pending.clear()
                busy = false
                if (type == SessionDescription.Type.OFFER) describe(false) else { tune(); drainDescriptions() }
            }), SessionDescription(type,obj.getString("sdp")))
        }
        fun resetQuality(){ adaptation.reset(); lastTune=""; tune() }
        fun tune() {
            val out=sender ?: return
            if(closing.get())return
            val cap=quality.budget(peers.size)
            val max=(cap*adaptation.factor()).toInt().coerceAtLeast(120_000)
            val fps=when(adaptation.level){3->minOf(quality.fps,12);2->minOf(quality.fps,20);else->quality.fps}
            val scale=if(adaptation.level>=2) 1.5 else 1.0
            val key="$max:$fps:$scale:${quality.wire}"
            if(lastTune==key)return
            runCatching {
                val params=out.parameters
                if(params.encodings.isEmpty())return@runCatching
                params.encodings.forEach { e ->
                    e.maxBitrateBps=max
                    e.maxFramerate=fps
                    e.scaleResolutionDownBy=scale
                }
                params.degradationPreference=if(quality==StreamQuality.DETAIL)
                    RtpParameters.DegradationPreference.MAINTAIN_RESOLUTION
                else RtpParameters.DegradationPreference.MAINTAIN_FRAMERATE
                if(out.setParameters(params))lastTune=key
            }.onFailure { Log.w(TAG,"QUALITY_PARAMETERS_UNAVAILABLE") }
        }
        fun measure(){
            if(!connected || measuring || closing.get())return
            measuring=true
            runCatching {
                pc.getStats { report -> current {
                    measuring=false
                    val stats=report.statsMap
                    val transport=stats.values.firstOrNull { it.type=="transport" }
                    val selected=transport?.members?.get("selectedCandidatePairId") as? String
                    val pair=selected?.let { stats[it] } ?: stats.values.firstOrNull {
                        it.type=="candidate-pair" && it.members["state"]=="succeeded" && it.members["nominated"]==true
                    }
                    fun number(map: Map<String,Any>?,key: String)=(map?.get(key) as? Number)?.toDouble()
                    val remote=stats.values.filter { it.type=="remote-inbound-rtp" }
                    val loss=remote.mapNotNull { number(it.members,"fractionLost") }.maxOrNull()
                    val rtt=remote.mapNotNull { number(it.members,"roundTripTime") }.maxOrNull()
                        ?:number(pair?.members,"currentRoundTripTime")
                    val available=number(pair?.members,"availableOutgoingBitrate")
                    adaptation.update(loss,rtt,available,quality.budget(peers.size))
                    tune()
                } }
            }.onFailure { measuring=false }
        }
        private fun drainDescriptions() {
            while (!busy && descriptions.isNotEmpty()) receive(descriptions.removeAt(0))
        }
        private fun retry() {
            if (closing.get() || peers[id] !== this || connected) return
            if (!retried && !busy && sending && pc.signalingState() == PeerConnection.SignalingState.STABLE) {
                retried = true
                pc.restartIce()
                describe(true)
                worker.postDelayed({ if (!connected && peers[id] === this) failed() },30000)
            } else if (!retried && retryWaits++ < 3) {
                worker.postDelayed({ retry() }, 8000L)
            } else if (!retried) failed()
        }
        private fun failed() {
            if (closing.get()) return
            peers.remove(id)
            dispose()
            if (peers.isEmpty()) stop("Não foi possível conectar a tela. Tente transmitir de novo.")
            else status()
        }
        private inner class Sdp(val created: (SessionDescription)->Unit = {},val done: ()->Unit = {}) : SdpObserver {
            override fun onCreateSuccess(sdp: SessionDescription?) = current { if (sdp != null) created(sdp) else failed() }
            override fun onSetSuccess() = current { done() }
            override fun onCreateFailure(error: String?) = current { Log.w(TAG,"SDP_CREATE_FAILED"); failed() }
            override fun onSetFailure(error: String?) = current { Log.w(TAG,"SDP_SET_FAILED"); failed() }
        }
        override fun onConnectionChange(state: PeerConnection.PeerConnectionState?) = current {
            Log.i(TAG,"peer_state=$state")
            connected = state == PeerConnection.PeerConnectionState.CONNECTED
            if(connected){retried=false;retryWaits=0;tune()}
            if (state == PeerConnection.PeerConnectionState.FAILED) retry() else status()
        }
        override fun onIceCandidate(candidate: IceCandidate?) = current {
            if (candidate != null) {
                Log.i(TAG,"ice_candidate_type=" + when { candidate.sdp.contains(" typ relay") -> "relay"; candidate.sdp.contains(" typ srflx") -> "srflx"; else -> "other" })
                signal("c",JSONObject().put("candidate",candidate.sdp)
                .put("sdpMid",candidate.sdpMid).put("sdpMLineIndex",candidate.sdpMLineIndex))
            }
        }
        override fun onSignalingChange(state: PeerConnection.SignalingState?) {}
        override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) { Log.i(TAG,"ice_state=$state") }
        override fun onIceConnectionReceivingChange(receiving: Boolean) {}
        override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) {}
        override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}
        override fun onAddStream(stream: MediaStream?) {}
        override fun onRemoveStream(stream: MediaStream?) {}
        override fun onDataChannel(channel: DataChannel?) {}
        override fun onRenegotiationNeeded() {}
        override fun onAddTrack(receiver: RtpReceiver?,streams: Array<out MediaStream>?) {}
        fun dispose() { if (::pc.isInitialized) runCatching { pc.dispose() } }
    }
    private fun report(phase: String,detail: String) {
        if (closing.get() && phase != "stopped") return
        Log.i(TAG,"phase=$phase")
        val msg = Message.obtain().apply {
            replyTo = commands
            data = Bundle().apply { putString("phase",phase); putString("message",detail) }
        }
        try { receiver?.send(msg) } catch (_: RemoteException) { stop("Sessão encerrada.") }
    }
    private fun stop(detail: String) {
        if (!closing.compareAndSet(false,true)) return
        worker.removeCallbacks(qualityTick)
        if (httpClient.isInitialized()) client.dispatcher.cancelAll()
        worker.post {
            capture?.close()
            runCatching { socket?.close(1000,"Stop") }
            peers.values.forEach { it.dispose() }
            peers.clear()
            runCatching { track?.dispose() }
            runCatching { source?.dispose() }
            runCatching { factory?.dispose() }
            main.post {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                report("stopped",detail)
                runCatching { receiver?.binder?.unlinkToDeath(died,0) }
                receiver = null
            }
            thread.quitSafely()
        }
    }
    override fun onConfigurationChanged(newConfig: Configuration) { super.onConfigurationChanged(newConfig); enqueue { capture?.rotate() } }
    override fun onTaskRemoved(rootIntent: Intent?) { stop("Aplicativo fechado."); super.onTaskRemoved(rootIntent) }
    override fun onDestroy() { stop("Transmissão encerrada."); super.onDestroy() }
}
