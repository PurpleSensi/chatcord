package com.chatcord.app

/** Resolution and bitrate ceilings, not a promise of measured FPS. */
internal enum class StreamQuality(val wire: String, val longSide: Int, val shortSide: Int,
                                 val fps: Int, val bitrate: Int) {
    AUTO("auto",960,540,24,1_500_000),
    ECONOMY("economy",800,448,12,600_000),
    BALANCED("balanced",960,540,24,1_500_000),
    MOTION("motion",960,540,30,2_000_000),
    DETAIL("detail",1280,720,20,2_300_000);
    companion object {
        fun parse(value: String): StreamQuality = entries.firstOrNull { it.wire==value } ?: AUTO
    }
    fun budget(viewers: Int): Int = minOf(bitrate, (3_400_000 / viewers.coerceAtLeast(1)).coerceAtLeast(180_000))
}
internal class QualityAdaptation {
    var level = 0
        private set
    private var bad = 0
    private var good = 0
    fun reset() { level=0;bad=0;good=0 }
    fun update(loss: Double?, rtt: Double?, available: Double?, ceiling: Int) {
        val current = ceiling * factor()
        val degraded = (loss != null && loss >= .08) || (rtt != null && rtt >= .65) ||
            (available != null && available > 0 && available < current * .7)
        val recovered = !degraded && (loss != null || rtt != null || available != null) &&
            (loss == null || loss < .025) && (rtt == null || rtt < .3) &&
            (available == null || available <= 0 || available > current * 1.35)
        bad = if (degraded) bad+1 else 0
        good = if (recovered) good+1 else 0
        if (bad >= 2) { level=(level+1).coerceAtMost(3);bad=0;good=0 }
        if (good >= 4) { level=(level-1).coerceAtLeast(0);bad=0;good=0 }
    }
    fun factor() = doubleArrayOf(1.0,.75,.5,.32)[level]
}
