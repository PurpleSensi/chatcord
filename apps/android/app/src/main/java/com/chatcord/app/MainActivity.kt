package com.chatcord.app

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.*
import android.widget.FrameLayout

class MainActivity : Activity() {
    private val chatUrl = "https://chatcord1.onrender.com/"
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var fullView: View? = null
    private var fullCallback: WebChromeClient.CustomViewCallback? = null
    private var pendingPermission: PermissionRequest? = null
    private val uploadCode = 301
    private val permissionsCode = 302

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.scheme == "https" && url.host == "chatcord1.onrender.com") return false
                if (url.scheme == "https") startActivity(Intent(Intent.ACTION_VIEW, url))
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (request.origin.scheme != "https" || request.origin.host != "chatcord1.onrender.com") {request.deny();return@runOnUiThread}
                    val allowed = request.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE || it == PermissionRequest.RESOURCE_VIDEO_CAPTURE }
                    if (allowed.isEmpty() || allowed.size != request.resources.size) {request.deny();return@runOnUiThread}
                    val androidPermissions = allowed.map {if (it == PermissionRequest.RESOURCE_AUDIO_CAPTURE) Manifest.permission.RECORD_AUDIO else Manifest.permission.CAMERA}
                    val missing = androidPermissions.filter {checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED}
                    if (missing.isEmpty()) request.grant(allowed.toTypedArray())
                    else {pendingPermission?.deny();pendingPermission = request;requestPermissions(missing.toTypedArray(),permissionsCode)}
                }
            }
            override fun onPermissionRequestCanceled(request: PermissionRequest) {if (pendingPermission === request) pendingPermission = null}
            override fun onShowFileChooser(view: WebView, filePathCallback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null);chooser = filePathCallback
                return try {startActivityForResult(params.createIntent(),uploadCode);true} catch(e: Exception) {chooser = null;filePathCallback.onReceiveValue(null);false}
            }
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                fullView = view;fullCallback = callback;web.visibility = View.GONE;root.addView(view, FrameLayout.LayoutParams(-1,-1))
            }
            override fun onHideCustomView() {
                fullView?.let { root.removeView(it) };fullView=null;web.visibility=View.VISIBLE;fullCallback?.onCustomViewHidden();fullCallback=null
            }
        }
        web.loadUrl(chatUrl)
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if(requestCode == permissionsCode){val pending = pendingPermission ?: return;pendingPermission=null
            val required=pending.resources.mapNotNull {when(it){PermissionRequest.RESOURCE_AUDIO_CAPTURE->Manifest.permission.RECORD_AUDIO;PermissionRequest.RESOURCE_VIDEO_CAPTURE->Manifest.permission.CAMERA;else->null}}
            if(required.isNotEmpty()&&required.all {checkSelfPermission(it)==PackageManager.PERMISSION_GRANTED}) pending.grant(pending.resources)
            else pending.deny()
        }
    }
    @Deprecated("Legacy file chooser compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode,resultCode,data)
        if(requestCode==uploadCode){chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode,data));chooser=null}
    }
    @Deprecated("Back navigation")
    override fun onBackPressed(){ if(fullView!=null){web.webChromeClient?.onHideCustomView();return};if(web.canGoBack())web.goBack() else super.onBackPressed() }
    override fun onDestroy(){pendingPermission?.deny();web.destroy();super.onDestroy()}
}
