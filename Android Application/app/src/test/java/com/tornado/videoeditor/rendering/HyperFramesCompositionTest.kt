package com.tornado.videoeditor.rendering

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HyperFramesCompositionTest {

    @Test
    fun buildProducesHyperFramesRootContract() {
        val html = HyperFramesComposition.build(
            HyperFramesComposition.BuildSpec(width = 720, height = 1280, fps = 30, durationSeconds = 3.0),
            imageDataUri = null,
        )
        assertTrue(html.contains("data-composition-id=\"main\""))
        assertTrue(html.contains("data-width=\"720\""))
        assertTrue(html.contains("data-height=\"1280\""))
        assertTrue(html.contains("data-duration=\"3.0\""))
        assertTrue(html.contains("data-track-index=\"0\""))
        assertTrue(html.contains("data-track-index=\"1\""))
        assertTrue(html.contains("window.__seek = applyFrame;"))
        assertTrue(html.contains("window.__timelines.main = { seek: function (t) { applyFrame(t); } };"))
    }

    // NOTE: sampleImageDataUri() uses android.graphics.Bitmap (device-only) and
    // is intentionally not exercised in local JVM tests (android.jar stubs).
    // The <img> path is covered by imageTagIsIncludedWhenImageProvided below.

    @Test
    fun buildEscapesText() {
        val html = HyperFramesComposition.build(
            HyperFramesComposition.BuildSpec(title = "<script>alert(1)</script>", caption = "a\"b'c"),
            imageDataUri = null,
        )
        assertFalse(html.contains("<script>alert"))
        assertTrue(html.contains("&lt;script&gt;"))
        assertTrue(html.contains("a&quot;b&#39;c"))
    }

    @Test
    fun specClampingIsApplied() {
        val spec = HyperFramesComposition.clampSpec(
            HyperFramesComposition.BuildSpec(width = 100, height = 99999, fps = 120, durationSeconds = 99999.0),
        )
        assertTrue(spec.width >= 160 && spec.width <= 3840)
        assertTrue(spec.height <= 3840)
        assertTrue(spec.fps <= 60)
        assertTrue(spec.durationSeconds <= 3600.0)
    }

    @Test
    fun imageTagIsIncludedWhenImageProvided() {
        val html = HyperFramesComposition.build(
            HyperFramesComposition.BuildSpec(),
            imageDataUri = "data:image/png;base64,AAAA",
        )
        assertTrue(html.contains("<img id=\"photo\""))
    }
}
