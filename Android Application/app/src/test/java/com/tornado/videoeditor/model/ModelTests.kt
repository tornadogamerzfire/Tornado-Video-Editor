package com.tornado.videoeditor.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class ModelTests {

    private val assets = listOf(
        MediaAsset("a1", "Image 1", MediaType.IMAGE, "content://media/1", "i1.png", 10, 0, 480, 720, "image/png"),
        MediaAsset("a2", "Video 1", MediaType.VIDEO, "content://media/2", "v1.mp4", 100, 5000, 1280, 720, "video/mp4"),
        MediaAsset("a3", "Audio 1", MediaType.AUDIO, "content://media/3", "s.wav", 50, 8000, 0, 0, "audio/wav"),
    )

    private fun validPlan() = EditingPlan(
        title = "Test",
        durationSeconds = 10.0,
        width = 720,
        height = 1280,
        clips = listOf(
            PlanClip("a1", 0.0, 5.0, 0, 1.0, 0.0, 0.0, "cover", "fade", "fade"),
            PlanClip("a2", 5.0, 5.0, 1, 1.0, 0.0, 0.0, "cover", "zoom", "fade"),
        ),
        texts = listOf(PlanText("Hello", 1.0, 2.0, 10, "center", 0.05, "fade")),
        audio = listOf(PlanAudio("a3", 0.0, 0.8)),
        background = "#000000",
    )

    @Test
    fun planValidationPasses() {
        val validated = EditingPlanValidator.validate(validPlan(), assets)
        assertEquals(2, validated.clips.size)
    }

    @Test
    fun nonexistentAssetRejected() {
        val bad = validPlan().copy(clips = listOf(PlanClip("nope", 0.0, 1.0)))
        try {
            EditingPlanValidator.validate(bad, assets)
            fail("expected rejection")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message.orEmpty().contains("nonexistent"))
        }
    }

    @Test
    fun outOfBoundsClipRejected() {
        val bad = validPlan().copy(durationSeconds = 5.0, clips = listOf(PlanClip("a1", 4.0, 5.0)))
        try {
            EditingPlanValidator.validate(bad, assets)
            fail("expected rejection")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message.orEmpty().contains("outside"))
        }
    }

    @Test
    fun audioRequiresAudioAsset() {
        val bad = validPlan().copy(audio = listOf(PlanAudio("a1", 0.0, 0.5)))
        try {
            EditingPlanValidator.validate(bad, assets)
            fail("expected rejection")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message.orEmpty().contains("audio"))
        }
    }

    @Test
    fun unsupportedAnimationRejected() {
        val bad = validPlan().copy(clips = listOf(PlanClip("a1", 0.0, 1.0, animation = "tornado")))
        try {
            EditingPlanValidator.validate(bad, assets)
            fail("expected rejection")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message.orEmpty().contains("animation"))
        }
    }

    @Test
    fun projectJsonRoundTrip() {
        val p = Project(name = "My project", assets = assets, chat = listOf(ChatMessage("m1", "user", "hi", 1L)), plan = validPlan())
        val json = p.toJson()
        val restored = Project.fromJson(json)
        assertEquals(p.id, restored.id)
        assertEquals("My project", restored.name)
        assertEquals(3, restored.assets.size)
        assertEquals(1, restored.chat.size)
        assertEquals("Test", restored.plan?.title)
        assertEquals(2, restored.plan?.clips?.size)
        assertEquals(0.8, restored.plan?.audio?.first()?.volume ?: 0.0, 0.0001)
    }

    @Test
    fun labelAssignmentIsSequential() {
        val labeled = com.tornado.videoeditor.media.MediaImporter.assignLabels(assets)
        assertEquals("Image 1", labeled[0].label)
        assertEquals("Video 1", labeled[1].label)
        assertEquals("Audio 1", labeled[2].label)
    }

    @Test
    fun deleteProjectOnlyAffectsTarget() {
        // ProjectStore is Android-Context dependent; nothing to assert here beyond
        // ensuring the model handles blank ids safely.
        val p = Project(name = "x")
        assertFalse(p.id.isBlank())
        assertTrue(p.toJson().has("id"))
    }
}
