package com.chatcord.app

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.*
import android.view.View
import android.webkit.*
import android.widget.FrameLayout
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : Activity() {
    private val chatUrl = ChatcordEndpoints.EDGE + "/"
    private var fallbackUsed = false
    private var shareBase: String? = null
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var fullView: View? = null
    private var fullCallback: WebChromeClient.CustomViewCallback? = null
    private var pendingPermission: PermissionRequest? = null
    private val uploadCode = 301
    private val permissionsCode = 302
    private val captureCode = 303
    private val notificationCode = 304
    private var requestedChannel = -1

    private val handler = Handler(Looper.getMainLooper())
    private var shareSession = 0
    private var launching = false
    private var remote: Messenger? = null
    private var death: IBinder.DeathRecipient? = null
    private var quality = StreamQuality.AUTO
    private var owner = ""
    private var destroyed = false
    private var cancelled = false
    private var events: Messenger? = null
    private var lastPhase = "idle"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener { view, insets ->
            val safe = insets.getInsets(android.view.WindowInsets.Type.systemBars() or
                android.view.WindowInsets.Type.displayCutout() or android.view.WindowInsets.Type.ime())
            view.setPadding(safe.left,safe.top,safe.right,safe.bottom)
            android.view.WindowInsets.CONSUMED
        }
        setContentView(root)
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = true
        web.settings.javaScriptCanOpenWindowsAutomatically = false
        web.settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        web.settings.safeBrowsingEnabled = true

        // AndroidX WebMessageListener restricts messages to the trusted origin
        // AND the main frame. Unlike addJavascriptInterface, untrusted iframes
        // cannot invoke this native capture bridge.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "ChatcordNative", ChatcordEndpoints.allowed) {
                _, message, sourceOrigin, isMainFrame, _ ->
                if (!isMainFrame || !ChatcordEndpoints.trusted(sourceOrigin)) return@addWebMessageListener
                val event = try { JSONObject(message.data.orEmpty()) } catch (_: Exception) { return@addWebMessageListener }
                runOnUiThread {
                    when (event.optString("type")) {
                        "share-start" -> startScreenShare(event)
                        "share-stop" -> stopScreenShare()
                        "share-quality" -> {
                            val next=StreamQuality.parse(event.optString("quality"))
                            if(remote!=null && lastPhase in listOf("live","connecting","waiting","starting")) {
                                runCatching {
                                    remote?.send(Message.obtain().apply {
                                        what=1
                                        data=Bundle().apply { putString("quality",next.wire) }
                                    })
                                }
                            }
                        }
                        "message-alert" -> sendMessageNotification(
                            event.optString("title", "Nova mensagem"), event.optString("body", "Você recebeu uma mensagem"))
                    }
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView,url: String?,icon: android.graphics.Bitmap?) {
                stopScreenShare()
                super.onPageStarted(view,url,icon)
            }
            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                val uri = Uri.parse(url.orEmpty())
                if (!ChatcordEndpoints.trusted(uri)) return
                // Keep portrait shares inside their tile, including the current v15 web deployment.
                // Apply only to our own origin. Other frames and external websites are unaffected.
                view.evaluateJavascript("""
                    (function(){
                      window.ChatcordNativeVersion=24;
                      if(document.getElementById('chatcord-screen-fit-161')) return;
                      var style=document.createElement('style');
                      style.id='chatcord-screen-fit-161';
                      style.textContent='.tile.video-active > video{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important;object-position:center!important}';
                      (document.head || document.documentElement).appendChild(style);
                    })();
                """.trimIndent(), null)
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame && error.errorCode in listOf(ERROR_HOST_LOOKUP, ERROR_CONNECT, ERROR_TIMEOUT, ERROR_IO)) fallback(view,request.url)
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                super.onReceivedHttpError(view, request, response)
                if (request.isForMainFrame && response.statusCode >= 500) fallback(view,request.url)
            }
            private fun fallback(view: WebView, url: Uri) {
                if (fallbackUsed || ChatcordEndpoints.base(url) != ChatcordEndpoints.EDGE) return
                fallbackUsed = true
                view.post {
                    android.widget.Toast.makeText(this@MainActivity,"Conectando pelo endereço alternativo. Entre na conta se necessário.",android.widget.Toast.LENGTH_LONG).show()
                    view.loadUrl(ChatcordEndpoints.ORIGIN + "/")
                }
            }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                stopScreenShare()
                root.removeView(view)
                destroyed = true
                view.destroy()
                android.widget.Toast.makeText(this@MainActivity,"A página foi encerrada pelo Android. Reconectando…",android.widget.Toast.LENGTH_LONG).show()
                recreate()
                return true
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (ChatcordEndpoints.trusted(url)) return false
                if (url.scheme == "https") runCatching { startActivity(Intent(Intent.ACTION_VIEW, url)) }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (!ChatcordEndpoints.trusted(request.origin)) {
                        request.deny(); return@runOnUiThread
                    }
                    val allowed = request.resources.filter {
                        it == PermissionRequest.RESOURCE_AUDIO_CAPTURE || it == PermissionRequest.RESOURCE_VIDEO_CAPTURE
                    }
                    if (allowed.isEmpty() || allowed.size != request.resources.size) {
                        request.deny(); return@runOnUiThread
                    }
                    val perms = allowed.map {
                        if (it == PermissionRequest.RESOURCE_AUDIO_CAPTURE) Manifest.permission.RECORD_AUDIO else Manifest.permission.CAMERA
                    }
                    val missing = perms.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
                    if (missing.isEmpty()) request.grant(allowed.toTypedArray())
                    else { pendingPermission?.deny(); pendingPermission = request
                        requestPermissions(missing.toTypedArray(), permissionsCode) }
                }
            }
            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (pendingPermission === request) pendingPermission = null
            }
            override fun onShowFileChooser(view: WebView, filePathCallback: ValueCallback<Array<Uri>>,
                                          params: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null); chooser = filePathCallback
                return try { startActivityForResult(params.createIntent(), uploadCode); true }
                catch (e: Exception) { chooser = null; filePathCallback.onReceiveValue(null); false }
            }
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                fullView = view; fullCallback = callback; web.visibility = View.GONE
                root.addView(view, FrameLayout.LayoutParams(-1, -1))
            }
            override fun onHideCustomView() {
                fullView?.let { root.removeView(it) }; fullView = null
                web.visibility = View.VISIBLE; fullCallback?.onCustomViewHidden(); fullCallback = null
            }
        }
        web.loadUrl(chatUrl)
        val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.createNotificationChannel(NotificationChannel(
            "chatcord_messages", "Mensagens do Chatcord", NotificationManager.IMPORTANCE_DEFAULT))
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), notificationCode)
    }

    private fun startScreenShare(event: JSONObject) {
        if (requestedChannel > 0 || launching || remote != null || destroyed) return
        val channel = event.optInt("channel",-1)
        if (channel <= 0) { updateScreenState("stopped","Entre primeiro em uma sala de voz."); return }
        shareBase = ChatcordEndpoints.base(Uri.parse(web.url.orEmpty()))
        if (shareBase == null) { updateScreenState("stopped","Endereço não autorizado."); return }
        requestedChannel = channel
        owner = event.optString("parent")
        quality = StreamQuality.parse(event.optString("quality","auto"))
        cancelled = false
        try {
            updateScreenState("permission","Aguardando sua autorização.")
            val manager = getSystemService(MediaProjectionManager::class.java)
            startActivityForResult(manager.createScreenCaptureIntent(),captureCode)
        } catch (_: RuntimeException) {
            requestedChannel = -1
            updateScreenState("stopped","Permissão de tela indisponível.")
        }
    }
    private fun launchShare(channel: Int,consent: Intent) {
        val base = shareBase ?: return
        if (ChatcordEndpoints.base(Uri.parse(web.url.orEmpty())) != base) { updateScreenState("stopped","A página mudou. Tente novamente."); return }
        val token = CookieManager.getInstance().getCookie(base).orEmpty().split(';')
            .map { it.trim() }.firstOrNull { it.matches(Regex("s=[a-f0-9]{64}")) }
        if (token == null) { updateScreenState("stopped","Entre novamente na sua conta."); return }
        launching = true
        val session = ++shareSession
        val listener = Messenger(Handler(Looper.getMainLooper()) { msg ->
            if (session != shareSession || destroyed || msg.sendingUid != android.os.Process.myUid()) return@Handler true
            val phase = msg.data.getString("phase") ?: return@Handler true
            val detail = msg.data.getString("message").orEmpty()
            if (phase == "stopped") {
                finishShare(detail)
            } else if (!cancelled) {
                if (remote == null) {
                    remote = msg.replyTo
                    launching = false
                    val recipient = IBinder.DeathRecipient {
                        handler.post {
                            if (shareSession == session) finishShare("A captura parou durante a etapa " + lastPhase + ". A chamada continua.")
                        }
                    }
                    try {
                        remote!!.binder.linkToDeath(recipient,0)
                        death = recipient
                    } catch (_: RemoteException) {
                        finishShare("Captura interrompida. Tente novamente.")
                        return@Handler true
                    }
                }
                updateScreenState(phase,detail)
            }
            true
        })
        events = listener
        val service = Intent(this,ScreenShareService::class.java).setAction(ScreenShareService.START)
            .putExtra("channel",channel).putExtra("capture",consent).putExtra("receiver",listener)
            .putExtra("base",base).putExtra("session",token).putExtra("quality",quality.wire).putExtra("economy",quality == StreamQuality.ECONOMY).putExtra("parent",owner)
        try {
            checkNotNull(startForegroundService(service))
            handler.postDelayed({
                if (shareSession == session && launching) {
                    stopService(Intent(this,ScreenShareService::class.java))
                    finishShare("A captura não iniciou a tempo.")
                }
            },30000)
        } catch (_: RuntimeException) { finishShare("Não foi possível iniciar o serviço de tela.") }
    }
    private fun finishShare(message: String) {
        ++shareSession
        death?.let { runCatching { remote?.binder?.unlinkToDeath(it,0) } }
        death = null
        remote = null
        events = null
        launching = false
        updateScreenState("stopped",message)
    }
    private fun stopScreenShare() {
        cancelled = true
        if (remote == null && !launching) return
        val session = shareSession
        if (remote != null) {
            runCatching { remote?.send(Message.obtain()) }.onFailure {
                stopService(Intent(this,ScreenShareService::class.java))
            }
        } else stopService(Intent(this,ScreenShareService::class.java))
        handler.postDelayed({
            if (shareSession == session) {
                stopService(Intent(this,ScreenShareService::class.java))
                finishShare("Transmissão encerrada.")
            }
        },4500)
    }
    private fun updateScreenState(phase: String,message: String) {
        if (destroyed || isFinishing) return
        lastPhase = phase
        val payload = JSONObject().put("sharing",phase != "stopped" && phase != "permission")
            .put("phase",phase).put("message",message)
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('chatcord-native-screen',{detail:$payload}));",null)
    }
    private fun sendMessageNotification(title: String, body: String) {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val intent = PendingIntent.getActivity(this, 400, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, "chatcord_messages")
            .setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle(title.take(60)).setContentText(body.take(140))
            .setContentIntent(intent).setAutoCancel(true).build()
        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager)
            .notify((System.currentTimeMillis() % 30000).toInt(), notification)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (requestCode == permissionsCode) {
            val pending = pendingPermission ?: return
            pendingPermission = null
            val required = pending.resources.mapNotNull {
                when(it) {
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                    else -> null
                }
            }
            if (required.isNotEmpty() && required.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED })
                pending.grant(pending.resources)
            else pending.deny()
        }
    }
    @Deprecated("Activity result compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == uploadCode) {
            chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            chooser = null
        } else if (requestCode == captureCode) {
            val channel = requestedChannel
            requestedChannel = -1
            if (!destroyed && !cancelled && resultCode == RESULT_OK && data != null && channel > 0) {
                try { launchShare(channel,data) }
                catch (_: RuntimeException) { finishShare("Não foi possível abrir a captura.") }
            } else updateScreenState("stopped","Compartilhamento cancelado.")
        }
    }
    @Deprecated("Back navigation")
    override fun onBackPressed() {
        if (fullView != null) { web.webChromeClient?.onHideCustomView(); return }
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
    override fun onDestroy() {
        stopScreenShare()
        if (!destroyed) {
            pendingPermission?.deny()
            root.removeView(web)
            web.destroy()
        }
        destroyed = true
        handler.removeCallbacksAndMessages(null)
        death?.let { runCatching { remote?.binder?.unlinkToDeath(it,0) } }
        super.onDestroy()
    }
}
