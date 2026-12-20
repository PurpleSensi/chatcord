package com.chatcord.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.util.Log
import android.view.WindowManager
import org.webrtc.CapturerObserver
import org.webrtc.JavaI420Buffer
import org.webrtc.VideoFrame
import org.webrtc.YuvHelper
import java.nio.ByteBuffer
import java.util.ArrayDeque

/** All callbacks and all ownership transfers run on the same worker looper. */
internal class ProjectionFrames(
    private val context: Context,
    private val worker: Handler,
    private val observer: CapturerObserver,
    private var quality: StreamQuality,
    private val firstFrame: () -> Unit,
    private val end: (String) -> Unit
) {
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var closed = false
    private var started = false
    private var received = false
    private var last: JavaI420Buffer? = null
    private var lastAt = 0L
    private var sourceWidth = 0
    private var sourceHeight = 0
    private var pool: FramePool? = null
    private val dpi get() = context.resources.configuration.densityDpi.coerceAtLeast(1)
    private val callback = object : MediaProjection.Callback() {
        override fun onStop() { if (!closed) end("O Android encerrou o compartilhamento.") }
        override fun onCapturedContentResize(width: Int, height: Int) { resize(width, height) }
    }
    private val repeatFrame = object : Runnable {
        override fun run() {
            if (closed) return
            // A completely static screen must still be visible to someone who just joined.
            if (SystemClock.elapsedRealtime() - lastAt >= 900L) {
                try { last?.let { emit(it) } } catch (ex: Throwable) { fail(ex); return }
            }
            worker.postDelayed(this, 1000L)
        }
    }
    private fun size(w: Int, h: Int): Pair<Int, Int> {
        require(w > 0 && h > 0)
        val scale = minOf(1.0, quality.longSide.toDouble() / maxOf(w,h),
            quality.shortSide.toDouble() / minOf(w,h))
        fun even(n: Int) = ((n * scale).toInt() and -2).coerceAtLeast(2)
        return even(w) to even(h)
    }
    private fun target(w: Int, h: Int) = ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,2).apply {
        setOnImageAvailableListener({ r -> if (!closed && r === reader) read(r) },worker)
    }
    fun start(consent: Intent) {
        check(projection == null && !closed)
        val manager = context.getSystemService(MediaProjectionManager::class.java)
        val session = checkNotNull(manager.getMediaProjection(Activity.RESULT_OK, consent))
        projection = session
        session.registerCallback(callback,worker)
        val dm = context.resources.displayMetrics
        val dimensions = if (Build.VERSION.SDK_INT >= 30) {
            val bounds = context.getSystemService(WindowManager::class.java).maximumWindowMetrics.bounds
            bounds.width() to bounds.height()
        } else dm.widthPixels to dm.heightPixels
        sourceWidth=dimensions.first
        sourceHeight=dimensions.second
        val (w,h) = size(sourceWidth,sourceHeight)
        pool=FramePool(w,h)
        val input = target(w,h)
        reader = input
        display = checkNotNull(session.createVirtualDisplay("Chatcord",w,h,dpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,input.surface,null,worker))
        observer.onCapturerStarted(true)
        started = true
        worker.postDelayed(repeatFrame,1000L)
        worker.postDelayed({ if (!closed && !received) end("Não recebemos imagem do Android. Tente compartilhar a tela inteira.") },12000)
    }
    fun rotate() {
        if (Build.VERSION.SDK_INT < 34) {
            val dm = context.resources.displayMetrics
            resize(dm.widthPixels,dm.heightPixels)
        }
    }
    fun changeQuality(next: StreamQuality) {
        if (closed || quality==next) return
        quality=next
        if(sourceWidth>0 && sourceHeight>0) resize(sourceWidth,sourceHeight)
    }
    private fun resize(width: Int,height: Int) {
        val vd = display ?: return
        val old = reader ?: return
        if (closed || width <= 0 || height <= 0) return
        sourceWidth=width;sourceHeight=height
        try {
            val (w,h) = size(width,height)
            if (w == old.width && h == old.height) return
            val next = target(w,h)
            try {
                vd.resize(w,h,dpi)
                vd.surface = next.surface
            } catch (ex: Throwable) { next.close(); throw ex }
            reader = next
            old.close()
            last?.release()
            last = null
            pool = FramePool(w,h)
            lastAt = 0L
        } catch (ex: Throwable) { fail(ex) }
    }
    private fun read(input: ImageReader) {
        try {
            input.acquireLatestImage()?.use { image ->
                val now = SystemClock.elapsedRealtime()
                if (last != null && now - lastAt < (1000L / quality.fps)) return
                val plane = image.planes.first()
                val w = input.width
                val h = input.height
                val src = plane.buffer
                check(image.width == w && image.height == h && plane.pixelStride == 4 &&
                    src.isDirect && plane.rowStride >= w*4 &&
                    src.remaining().toLong() >= (h-1L)*plane.rowStride + 4L*w)
                // Bounded, reusable direct planes. Never overwrite a frame retained by WebRTC.
                // Under encoder pressure, drop the stale input rather than grow an unbounded queue.
                val buf = pool?.acquire() ?: return
                try {
                    // Android RGBA bytes correspond to libyuv ABGR on little-endian CPUs.
                    YuvHelper.ABGRToI420(src.slice(),plane.rowStride,buf.dataY,buf.strideY,
                        buf.dataU,buf.strideU,buf.dataV,buf.strideV,w,h)
                    emit(buf)
                } catch (ex: Throwable) { buf.release(); throw ex }
                last?.release()
                last = buf
                lastAt = now
                if (!received) { received = true; firstFrame() }
            }
        } catch (ex: Throwable) { fail(ex) }
    }
    private fun emit(buf: JavaI420Buffer) {
        buf.retain()
        val frame = VideoFrame(buf,0,SystemClock.elapsedRealtimeNanos())
        try { observer.onFrameCaptured(frame) } finally { frame.release() }
    }
    private fun fail(ex: Throwable) {
        Log.e("ChatcordShare","FRAME_FAILED",ex)
        end("Captura interrompida. Tente o modo econômico.")
    }
    fun close() {
        if (closed) return
        closed = true
        worker.removeCallbacks(repeatFrame)
        runCatching { projection?.unregisterCallback(callback) }
        runCatching { display?.release() }
        runCatching { reader?.close() }
        runCatching { projection?.stop() }
        runCatching { last?.release() }
        if (started) runCatching { observer.onCapturerStopped() }
        projection = null
        reader = null
        display = null
        last = null
        pool = null
    }
    private class FramePool(private val w: Int, private val h: Int) {
        private class Planes(w: Int,h: Int) {
            val y: ByteBuffer = ByteBuffer.allocateDirect(w*h)
            val u: ByteBuffer = ByteBuffer.allocateDirect(w*h/4)
            val v: ByteBuffer = ByteBuffer.allocateDirect(w*h/4)
        }
        private val free=ArrayDeque<Planes>()
        private var allocated=0
        @Synchronized fun acquire(): JavaI420Buffer? {
            val p = if (free.isNotEmpty()) free.removeFirst() else {
                if (allocated >= 4) return null
                allocated++
                Planes(w,h)
            }
            p.y.clear();p.u.clear();p.v.clear()
            return JavaI420Buffer.wrap(w,h,p.y,w,p.u,w/2,p.v,w/2) { recycle(p) }
        }
        @Synchronized private fun recycle(p: Planes) { free.addLast(p) }
    }
}
