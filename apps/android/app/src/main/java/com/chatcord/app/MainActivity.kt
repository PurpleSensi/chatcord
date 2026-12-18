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
import android.os.Bundle
import android.view.View
import android.webkit.*
import android.widget.FrameLayout
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : Activity() {
    private val chatUrl = "https://chatcord1.onrender.com/"
    private val trustedHost = "chatcord1.onrender.com"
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

    // Use a raw string: evaluateJavascript runs in the same JS context as the
    // page, so it can access global lexical variables (V, CAP, ctl).
    private val LEGACY_NATIVE_BRIDGE = """
        (function(){
          if (window.__chatcordNativeLegacy || typeof nativeBridge === 'function') return;
          if (!window.ChatcordNative || typeof window.ChatcordNative.postMessage !== 'function') return;
          window.__chatcordNativeLegacy = true;
          window.__chatcordNativeSharing = false;
          try { if (typeof CAP !== 'undefined') CAP.screen = true; if (typeof V !== 'undefined' && V) ctl(); } catch(e) {}
          document.addEventListener('click', function(e){
            var btn = e.target.closest && e.target.closest('#vs, #vl');
            if (!btn) return;
            if (btn.id === 'vl') {
              window.ChatcordNative.postMessage(JSON.stringify({type:'share-stop'}));
              return;
            }
            e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
            var channel = -1;
            try { if (typeof V !== 'undefined' && V) channel = Number(V.cid) || -1; } catch(err) {}
            if (channel <= 0) { if(typeof toast==='function')toast('Entre primeiro em uma sala de voz.');return; }
            window.ChatcordNative.postMessage(JSON.stringify({type:window.__chatcordNativeSharing?'share-stop':'share-start',channel:channel}));
          }, true);
          window.addEventListener('chatcord-native-screen', function(e){
            var state=e.detail||{};
            window.__chatcordNativeSharing=!!state.sharing;
            if (state.message && typeof toast==='function')toast(String(state.message));
            try { if(typeof V!=='undefined' && V)ctl(); }catch(err){}
            var btn=document.getElementById('vs');
            if(btn){var span=btn.querySelector('span');if(span)span.textContent=window.__chatcordNativeSharing?'Parar tela':'Compartilhar tela';btn.classList.toggle('on',window.__chatcordNativeSharing);}
          });
        })();
    """.trimIndent()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(17, 20, 30)
        window.navigationBarColor = android.graphics.Color.rgb(17, 20, 30)
        root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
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
            WebViewCompat.addWebMessageListener(web, "ChatcordNative", setOf("https://$trustedHost")) {
                _, message, sourceOrigin, isMainFrame, _ ->
                if (!isMainFrame || sourceOrigin.scheme != "https" || sourceOrigin.host != trustedHost) return@addWebMessageListener
                val event = try { JSONObject(message.data.orEmpty()) } catch (_: Exception) { return@addWebMessageListener }
                runOnUiThread {
                    when (event.optString("type")) {
                        "share-start" -> startScreenShare(event.optInt("channel", -1))
                        "share-stop" -> stopScreenShare()
                        "message-alert" -> sendMessageNotification(
                            event.optString("title", "Nova mensagem"), event.optString("body", "Você recebeu uma mensagem"))
                    }
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                // Legacy web (v11) has no native screen button; this shim lets
                // the v12 Android build work while the web deployment is updated.
                // It runs only on our trusted, HTTPS Chatcord origin.
                if (android.net.Uri.parse(url ?: "").host == trustedHost &&
                    android.net.Uri.parse(url ?: "").scheme == "https") {
                    view.evaluateJavascript(LEGACY_NATIVE_BRIDGE, null)
                }
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.scheme == "https" && url.host == trustedHost) return false
                if (url.scheme == "https") startActivity(Intent(Intent.ACTION_VIEW, url))
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (request.origin.scheme != "https" || request.origin.host != trustedHost) {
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
        ScreenShareService.onState = { sharing, message ->
            val payload = JSONObject().put("sharing", sharing).put("message", message)
            runOnUiThread {
                if (!sharing) android.widget.Toast.makeText(this, message, android.widget.Toast.LENGTH_LONG).show()
                web.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('chatcord-native-screen', {detail:$payload}));", null)
            }
        }
        web.loadUrl(chatUrl)
        val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.createNotificationChannel(NotificationChannel(
            "chatcord_messages", "Mensagens do Chatcord", NotificationManager.IMPORTANCE_DEFAULT))
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), notificationCode)
    }

    private fun startScreenShare(channel: Int) {
        if (channel <= 0) { updateScreenState(false, "Entre primeiro em uma sala de voz"); return }
        if (ScreenShareService.active) { updateScreenState(true, "Transmissão já está ativa"); return }
        requestedChannel = channel
        val manager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        try {
            startActivityForResult(manager.createScreenCaptureIntent(), captureCode)
        } catch (e: RuntimeException) {
            android.util.Log.e("ChatcordShare", "PERMISSION_DIALOG_FAILED", e)
            updateScreenState(false, "Permissão de tela indisponível: ${e.message}")
        }
    }
    private fun stopScreenShare() {
        startService(Intent(this, ScreenShareService::class.java).setAction(ScreenShareService.ACTION_STOP))
    }
    private fun updateScreenState(sharing: Boolean, message: String) {
        ScreenShareService.onState?.invoke(sharing, message)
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
            if (resultCode == RESULT_OK && data != null && requestedChannel > 0) {
                val share = Intent(this, ScreenShareService::class.java)
                    .setAction(ScreenShareService.ACTION_START)
                    .putExtra(ScreenShareService.EXTRA_RESULT, resultCode)
                    .putExtra(ScreenShareService.EXTRA_CAPTURE, data)
                    .putExtra(ScreenShareService.EXTRA_CHANNEL, requestedChannel)
                try {
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(share)
                    else startService(share)
                } catch (e: RuntimeException) {
                    android.util.Log.e("ChatcordShare", "SERVICE_LAUNCH_FAILED", e)
                    updateScreenState(false, "Não foi possível iniciar serviço: ${e.message}")
                }
            } else updateScreenState(false, "Compartilhamento cancelado")
            requestedChannel = -1
        }
    }
    @Deprecated("Back navigation")
    override fun onBackPressed() {
        if (fullView != null) { web.webChromeClient?.onHideCustomView(); return }
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
    override fun onDestroy() {
        ScreenShareService.onState = null
        pendingPermission?.deny()
        web.destroy()
        super.onDestroy()
    }
}
