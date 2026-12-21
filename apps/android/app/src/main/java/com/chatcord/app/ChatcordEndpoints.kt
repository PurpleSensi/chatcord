package com.chatcord.app

import android.net.Uri

internal object ChatcordEndpoints {
    const val EDGE = "https://chatcord-edge.zinock799.workers.dev"
    const val ORIGIN = "https://chatcord1.onrender.com"
    val allowed = setOf(EDGE, ORIGIN)
    fun base(uri: Uri): String? {
        if (uri.scheme != "https" || uri.userInfo != null || uri.port !in listOf(-1, 443)) return null
        return "https://${uri.host}".takeIf { it in allowed }
    }
    fun trusted(uri: Uri): Boolean = base(uri) != null
}
