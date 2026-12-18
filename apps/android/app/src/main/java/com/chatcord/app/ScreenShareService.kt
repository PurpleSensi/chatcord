package com.chatcord.app

import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.os.*
import android.util.Log
import android.webkit.CookieManager
import android.media.projection.MediaProjection
import android.content.res.Configuration
import android.view.WindowManager
import org.json.JSONObject
import org.webrtc.*
import okhttp3.*
import java.util.concurrent.TimeUnit
import java.util.concurrent.ConcurrentHashMap

/**
 * Independent video-only WebRTC endpoint, authenticated using the same HttpOnly
 * session cookie as the user's Chatcord WebView. A second signaling socket is
 * intentional: WebView doesn't accept MediaProjection frames as MediaStreamTrack.
 * The server already supports multiple sockets per account in a voice channel.
 */
class ScreenShareService : Service() {
    companion object {
        const val ACTION_START = "com.chatcord.app.SHARE_START"
        const val ACTION_STOP = "com.chatcord.app.SHARE_STOP"
        const val EXTRA_CAPTURE = "capture"
        const val EXTRA_CHANNEL = "channel"
        const val EXTRA_RESULT = "result"
        private const val NOTIF_CHANNEL = "chatcord_screen"
        private const val NOTIF_ID = 1201
        private const val BASE = "https://chatcord1.onrender.com"
        @Volatile var active = false
            private set
        var onState: ((Boolean, String) -> Unit)? = null
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val captureThread = HandlerThread("Chatcord-Capture").apply { start() }
    private val captureHandler = Handler(captureThread.looper)
    @Volatile private var stopping = false
    private val network = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS).build()
    private val websocketClient = network.newBuilder().readTimeout(0, TimeUnit.SECONDS)
        .pingInterval(20, TimeUnit.SECONDS).build()
    private var signaling: WebSocket? = null
    private var factory: PeerConnectionFactory? = null
    private var egl: EglBase? = null
    private var texture: SurfaceTextureHelper? = null
    private var capturer: ScreenCapturerAndroid? = null
    private var videoSource: VideoSource? = null
    private var videoTrack: VideoTrack? = null
    private var streamId = ""
    private var currentSocketId = ""
    private var voiceChannel = 0
    private val peers = ConcurrentHashMap<String, NativePeer>()
    // Guard against a second capture session or accidental duplicate initializations.
    private var videoStarted = false
    private var running = false
    private val lock = Any()
    private var iceServers: List<PeerConnection.IceServer> = emptyList()

    private inner class NativePeer(val id: String) {
        var pc: PeerConnection? = null
        val pendingIce = mutableListOf<IceCandidate>()
        var remoteReady = false
        @Volatile var makingOffer = false
        @Volatile var ignoreOffer = false
    }

    override fun onBind(intent: Intent?) = null

    override fun onCreate() {
        super.onCreate()
        val channel = NotificationChannel(NOTIF_CHANNEL, "Compartilhamento de tela", NotificationManager.IMPORTANCE_LOW)
        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopCapture("Transmissão encerrada"); return START_NOT_STICKY }
        if (intent?.action != ACTION_START) return START_NOT_STICKY
        if (running || stopping) return START_NOT_STICKY
        @Suppress("DEPRECATION")
        val permissionData: Intent? = if (Build.VERSION.SDK_INT >= 33)
            intent.getParcelableExtra(EXTRA_CAPTURE, Intent::class.java)
        else intent.getParcelableExtra(EXTRA_CAPTURE)
        val channelId = intent.getIntExtra(EXTRA_CHANNEL, -1)
        if (channelId <= 0 || permissionData == null || intent.getIntExtra(EXTRA_RESULT, 0) != Activity.RESULT_OK) {
            report(false, "Autorização da captura inválida"); stopSelf(); return START_NOT_STICKY
        }
        // On Android 14+, the foreground service must start before obtaining MediaProjection.
        val pending = PendingIntent.getService(this, 1202,
            Intent(this, ScreenShareService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, NOTIF_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_share)
            .setContentTitle("Chatcord · Transmitindo a tela")
            .setContentText("Sua tela está sendo compartilhada na sala de voz")
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Parar transmissão", pending).build())
            .build()
        try {
            if (Build.VERSION.SDK_INT >= 29)
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            else startForeground(NOTIF_ID, notification)
            running = true
            active = true
            voiceChannel = channelId
            report(true, "Solicitando conexão de transmissão...")
            // Critical: MediaProjection and WebRTC may allocate graphics resources or
            // block. Never initialize them on the Android main thread (ANR/crash).
            captureHandler.post {
                if (!running || stopping) return@post
                try {
                    startVideo(permissionData)
                    if (running && !stopping) initializeSignaling()
                } catch (e: Throwable) {
                    Log.e("ChatcordShare", "START_CAPTURE_FAILED", e)
                    mainHandler.post { stopCapture("Falha ao iniciar tela: ${e.javaClass.simpleName}: ${e.message ?: "ver Logcat"}") }
                }
            }
        } catch (e: Throwable) {
            Log.e("ChatcordShare", "FOREGROUND_START_FAILED", e)
            report(false, "Não foi possível iniciar a captura: ${e.javaClass.simpleName}: ${e.message}")
            stopCapture("Captura não iniciada")
        }
        return START_NOT_STICKY
    }

    private fun startVideo(projectionIntent: Intent) {
        if (videoStarted) return
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(applicationContext).createInitializationOptions())
        egl = EglBase.create()
        factory = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(egl!!.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(egl!!.eglBaseContext))
            .createPeerConnectionFactory()
        val source = factory!!.createVideoSource(true)
        videoSource = source
        capturer = ScreenCapturerAndroid(projectionIntent, object : MediaProjection.Callback() {
            override fun onStop() { mainHandler.post { stopCapture("O Android encerrou a transmissão") } }
        })
        texture = SurfaceTextureHelper.create("Chatcord-Screen", egl!!.eglBaseContext)
        capturer!!.initialize(texture, applicationContext, source.capturerObserver)
        if (!running || stopping) return
        // Constrain screen encoder dimensions to reduce memory and GPU pressure.
        // Avoid requesting full display pixels on 1080p/1440p Android phones.
        val metrics = resources.displayMetrics
        val rawW = metrics.widthPixels.coerceAtLeast(2)
        val rawH = metrics.heightPixels.coerceAtLeast(2)
        val economical = getSharedPreferences("capture", MODE_PRIVATE).getBoolean("economy", false)
        val maxLong = if (economical) 640.0 else 1280.0
        val maxShort = if (economical) 360.0 else 720.0
        val scale = minOf(1.0, maxLong / maxOf(rawW, rawH), maxShort / minOf(rawW, rawH))
        val width = ((rawW * scale).toInt().coerceAtLeast(2) / 2) * 2
        val height = ((rawH * scale).toInt().coerceAtLeast(2) / 2) * 2
        Log.i("ChatcordShare", "Starting capture ${width}x${height} @${if (economical) 8 else 12} fps")
        capturer!!.startCapture(width, height, if (economical) 8 else 12)
        videoStarted = true
        if (!running || stopping) return
        streamId = "chatcord-android-screen-${System.currentTimeMillis()}"
        videoTrack = factory!!.createVideoTrack("screen-video", source)
    }

    private fun initializeSignaling() {
        try {
            val cookie = CookieManager.getInstance().getCookie(BASE).orEmpty()
            if (!cookie.split(';').any { it.trim().startsWith("s=") })
                throw IllegalStateException("Entre na conta do Chatcord antes de compartilhar a tela")
            val configReq = Request.Builder().url("$BASE/api/config")
                .header("Cookie", cookie).build()
            network.newCall(configReq).execute().use { response ->
                if (!response.isSuccessful) error("Não foi possível obter TURN: HTTP ${response.code}")
                val config = JSONObject(response.body?.string().orEmpty())
                val ice = config.optJSONArray("ice")
                if (ice == null || ice.length() == 0) error("Configuração STUN/TURN ausente")
                val result = mutableListOf<PeerConnection.IceServer>()
                for (i in 0 until ice.length()) {
                    val value = ice.optJSONObject(i) ?: continue
                    val urls = value.optJSONArray("urls")?.let { a -> (0 until a.length()).map { a.optString(it) } }
                        ?: listOf(value.optString("urls"))
                    val valid = urls.filter { it.startsWith("stun:") || it.startsWith("turn:") || it.startsWith("turns:") }
                    if (valid.isEmpty()) continue
                    result.add(PeerConnection.IceServer.builder(valid)
                        .setUsername(value.optString("username"))
                        .setPassword(value.optString("credential"))
                        .createIceServer())
                }
                iceServers = result
                if (iceServers.isEmpty()) error("Nenhum servidor ICE válido")
            }
            // Do not claim success when the Render deployment is an outdated build.
            val buildReq = Request.Builder().url("$BASE/api/build").header("Cookie", cookie).build()
            network.newCall(buildReq).execute().use { response ->
                if (!response.isSuccessful) error("Servidor Chatcord desatualizado: publique a v15 no Render")
                val version = JSONObject(response.body?.string().orEmpty())
                if (version.optInt("androidScreenShareProtocol", 0) < 2)
                    error("Servidor desatualizado para transmissão Android. Atualize o Render para v15.")
            }
            if (!running) return
            val wsReq = Request.Builder().url("wss://chatcord1.onrender.com/ws")
                .header("Cookie", cookie).header("Origin", BASE).build()
            signaling = websocketClient.newWebSocket(wsReq, object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    report(true, "Conectando a transmissão à sala...")
                }
                override fun onMessage(webSocket: WebSocket, text: String) {
                    if (!running) return
                    try { handleSignal(JSONObject(text)) } catch (e: Exception) {
                        android.util.Log.w("ChatcordShare", "Sinalização de vídeo", e)
                        report(false, "Sinalização WebRTC: ${e.message}")
                    }
                }
                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    mainHandler.post { stopCapture("Falha na conexão de transmissão: ${t.message}") }
                }
                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    if (running) mainHandler.post { stopCapture("Conexão da transmissão encerrada") }
                }
            })
        } catch (e: Exception) {
            mainHandler.post { stopCapture("Falha TURN/WebRTC: ${e.message}") }
        }
    }

    private fun sendMessage(v: JSONObject) { if (running) signaling?.send(v.toString()) }
    private fun signal(peer: String, data: JSONObject) = sendMessage(
        JSONObject().put("t", "sig").put("to", peer).put("data", data))
    private fun mediaState(peer: String) {
        signal(peer, JSONObject().put("media", JSONObject().put("cam", false).put("screen", true)
            .put("camStream", "").put("screenStream", streamId)))
    }
    private fun handleSignal(m: JSONObject) {
        when (m.optString("t")) {
            "hello" -> {
                currentSocketId = m.optString("id")
                sendMessage(JSONObject().put("t", "vjoin").put("cid", voiceChannel))
            }
            "peers" -> {
                val list = m.optJSONArray("peers") ?: return
                for (i in 0 until list.length()) {
                    val peer = list.optJSONObject(i)?.optString("id").orEmpty()
                    if (peer.isNotBlank() && peer != currentSocketId) makePeer(peer)
                }
                report(true, if (list.length() == 0) "Captura ativa. Aguardando alguém entrar na sala." else
                    "Conectando vídeo a ${list.length()} participante(s)...")
            }
            "vpeer" -> {
                if (m.optInt("cid") == voiceChannel) {
                    val id = m.optString("id")
                    if (id.isNotBlank() && id != currentSocketId) makePeer(id)
                }
            }
            "vleave" -> peers.remove(m.optString("id"))?.pc?.close()
            "err" -> {
                val reason = m.optString("m", "Servidor recusou a entrada na sala")
                mainHandler.post { stopCapture("Servidor: $reason") }
            }
            "sig" -> {
                val id = m.optString("from")
                if (id.isNotBlank()) receivePeerSignal(id, m.optJSONObject("data") ?: return)
            }
        }
    }

    private fun makePeer(id: String): NativePeer? {
        if (!running) return null
        peers[id]?.let { return it }
        val native = NativePeer(id)
        val config = PeerConnection.RTCConfiguration(iceServers)
        config.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
        config.continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        val pc = factory?.createPeerConnection(config, object : PeerConnection.Observer {
            override fun onSignalingChange(state: PeerConnection.SignalingState?) {}
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) {
                android.util.Log.i("ChatcordShare", "ICE para $id: $state")
                if (state == PeerConnection.IceConnectionState.FAILED)
                    report(true, "Tela capturada, mas ICE falhou para um participante. Confira TURN no Render.")
            }
            override fun onIceConnectionReceivingChange(receiving: Boolean) {}
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) {}
            override fun onIceCandidate(candidate: IceCandidate?) {
                if (candidate != null) signal(id, JSONObject().put("c", JSONObject()
                    .put("candidate", candidate.sdp).put("sdpMid", candidate.sdpMid)
                    .put("sdpMLineIndex", candidate.sdpMLineIndex)))
            }
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}
            override fun onAddStream(stream: MediaStream?) {}
            override fun onRemoveStream(stream: MediaStream?) {}
            override fun onDataChannel(channel: DataChannel?) {}
            override fun onRenegotiationNeeded() {}
            override fun onAddTrack(receiver: RtpReceiver?, streams: Array<out MediaStream>?) {}
            override fun onConnectionChange(state: PeerConnection.PeerConnectionState?) {
                when (state) {
                    PeerConnection.PeerConnectionState.CONNECTED ->
                        report(true, "Tela transmitida · conexão estabelecida")
                    PeerConnection.PeerConnectionState.FAILED ->
                        report(true, "Tela capturada, mas conexão WebRTC falhou. Confira TURN e a rede.")
                    else -> Unit
                }
            }
        }) ?: return null
        native.pc = pc
        peers[id] = native
        pc.addTrack(videoTrack!!, listOf(streamId))
        mediaState(id)
        // This is the new participant; existing web peers aren't notified by 'peers'.
        // The initial SDP offer is therefore initiated from the native endpoint.
        createOffer(native)
        return native
    }

    private fun createOffer(peer: NativePeer) {
        peer.makingOffer = true
        peer.pc?.createOffer(object : SimpleSdp() {
            override fun onCreateSuccess(sdp: SessionDescription?) {
                if (sdp == null) return
                peer.pc?.setLocalDescription(object : SimpleSdp() {
                    override fun onSetSuccess() {
                        peer.makingOffer = false
                        signal(peer.id, JSONObject().put("d", JSONObject()
                            .put("type", "offer").put("sdp", sdp.description)))
                    }
                }, sdp)
            }
        }, MediaConstraints())
    }
    private fun receivePeerSignal(id: String, data: JSONObject) {
        if (data.has("media")) return
        val peer = peers[id] ?: makePeer(id) ?: return
        val desc = data.optJSONObject("d")
        if (desc != null) {
            val kind = when (desc.optString("type")) {
                "offer" -> SessionDescription.Type.OFFER
                "answer" -> SessionDescription.Type.ANSWER
                else -> return
            }
            val pc = peer.pc ?: return
            val collision = kind == SessionDescription.Type.OFFER &&
                (peer.makingOffer || pc.signalingState() != PeerConnection.SignalingState.STABLE)
            // Perfect-negotiation tie break: only the endpoint with the lower
            // WebSocket ID rolls back its local offer. The other ignores glare.
            val polite = currentSocketId < id
            peer.ignoreOffer = collision && !polite
            if (peer.ignoreOffer) return
            val sdp = SessionDescription(kind, desc.optString("sdp"))
            val applyRemote = {
              peer.pc?.setRemoteDescription(object : SimpleSdp() {
                override fun onSetSuccess() {
                    peer.remoteReady = true
                    synchronized(peer.pendingIce) {
                        peer.pendingIce.forEach { peer.pc?.addIceCandidate(it) }
                        peer.pendingIce.clear()
                    }
                    if (kind == SessionDescription.Type.OFFER) peer.pc?.createAnswer(object : SimpleSdp() {
                        override fun onCreateSuccess(answer: SessionDescription?) {
                            if (answer == null) return
                            peer.pc?.setLocalDescription(object : SimpleSdp() {
                                override fun onSetSuccess() {
                                    signal(id, JSONObject().put("d", JSONObject()
                                        .put("type", "answer").put("sdp", answer.description)))
                                }
                            }, answer)
                        }
                    }, MediaConstraints())
                }
              }, sdp)
            }
            if (collision && kind == SessionDescription.Type.OFFER) {
                pc.setLocalDescription(object : SimpleSdp() {
                    override fun onSetSuccess() { peer.makingOffer = false; applyRemote() }
                }, SessionDescription(SessionDescription.Type.ROLLBACK, ""))
            } else applyRemote()
        }
        val ice = data.optJSONObject("c")
        if (ice != null) {
            val candidate = IceCandidate(ice.optString("sdpMid"), ice.optInt("sdpMLineIndex"), ice.optString("candidate"))
            if (peer.ignoreOffer) return
            if (peer.remoteReady) peer.pc?.addIceCandidate(candidate)
            else synchronized(peer.pendingIce) { if (peer.pendingIce.size < 100) peer.pendingIce.add(candidate) }
        }
    }

    private open class SimpleSdp : SdpObserver {
        override fun onCreateSuccess(sdp: SessionDescription?) {}
        override fun onSetSuccess() {}
        override fun onCreateFailure(error: String?) { android.util.Log.e("ChatcordShare", "SDP: $error") }
        override fun onSetFailure(error: String?) { android.util.Log.e("ChatcordShare", "SDP remote/local: $error") }
    }

    private fun report(isActive: Boolean, text: String) {
        Log.i("ChatcordShare", "status=$isActive detail=$text")
        active = isActive
        mainHandler.post { onState?.invoke(isActive, text) }
    }
    private fun stopCapture(message: String) {
        synchronized(lock) {
            if (stopping) return
            stopping = true
            running = false
        }
        active = false
        // WebRTC shutdown and MediaProjection callbacks can be re-entrant; keep
        // native disposal off the UI thread and isolate each operation.
        captureHandler.post {
            try { signaling?.send(JSONObject().put("t", "vleave").toString()) } catch (e: Throwable) { Log.w("ChatcordShare", "vleave", e) }
            try { signaling?.close(1000, "Share stopped") } catch (e: Throwable) { Log.w("ChatcordShare", "socket", e) }
            signaling = null
            peers.values.forEach { peer ->
                try { peer.pc?.close() } catch (e: Throwable) { Log.w("ChatcordShare", "pc.close", e) }
                try { peer.pc?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "pc.dispose", e) }
            }
            peers.clear()
            try { capturer?.stopCapture() } catch (e: Throwable) { Log.w("ChatcordShare", "stopCapture", e) }
            try { capturer?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "capturer.dispose", e) }
            try { texture?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "texture.dispose", e) }
            try { videoTrack?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "track.dispose", e) }
            try { videoSource?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "source.dispose", e) }
            try { factory?.dispose() } catch (e: Throwable) { Log.w("ChatcordShare", "factory.dispose", e) }
            try { egl?.release() } catch (e: Throwable) { Log.w("ChatcordShare", "egl.release", e) }
            videoStarted = false
            try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (e: Throwable) { Log.w("ChatcordShare", "foreground", e) }
            mainHandler.post { report(false, message); stopSelf() }
            captureThread.quitSafely()
        }
    }
    override fun onDestroy() {
        if (running || active) stopCapture("Transmissão encerrada")
        if (!stopping) captureThread.quitSafely()
        super.onDestroy()
    }
}
