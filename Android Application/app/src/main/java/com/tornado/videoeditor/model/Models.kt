package com.tornado.videoeditor.model

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

// ---------------------------------------------------------------------------
// Core domain models (serializable to JSON for local project files).
// ---------------------------------------------------------------------------

enum class MediaType { IMAGE, VIDEO, AUDIO }

data class MediaAsset(
    val id: String,
    val label: String,
    val type: MediaType,
    val uri: String,          // content:// or file:// URI string
    val displayName: String,
    val sizeBytes: Long,
    val durationMs: Long = 0, // 0 for images
    val width: Int = 0,
    val height: Int = 0,
    val mimeType: String = "",
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("label", label)
        .put("type", type.name)
        .put("uri", uri)
        .put("displayName", displayName)
        .put("sizeBytes", sizeBytes)
        .put("durationMs", durationMs)
        .put("width", width)
        .put("height", height)
        .put("mimeType", mimeType)

    companion object {
        fun fromJson(o: JSONObject): MediaAsset = MediaAsset(
            id = o.getString("id"),
            label = o.getString("label"),
            type = MediaType.valueOf(o.getString("type")),
            uri = o.getString("uri"),
            displayName = o.optString("displayName"),
            sizeBytes = o.optLong("sizeBytes"),
            durationMs = o.optLong("durationMs"),
            width = o.optInt("width"),
            height = o.optInt("height"),
            mimeType = o.optString("mimeType"),
        )
    }
}

data class ChatMessage(
    val id: String,
    val role: String, // "user" | "agent"
    val content: String,
    val createdAt: Long,
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("role", role)
        .put("content", content)
        .put("createdAt", createdAt)

    companion object {
        fun fromJson(o: JSONObject): ChatMessage = ChatMessage(
            id = o.getString("id"),
            role = o.getString("role"),
            content = o.getString("content"),
            createdAt = o.optLong("createdAt"),
        )
    }
}

// ---------------------------------------------------------------------------
// Editing plan (Gemini output, validated before composition).
// ---------------------------------------------------------------------------

data class PlanClip(
    val assetId: String,
    val start: Double,          // where the clip starts in the timeline (sec)
    val duration: Double,       // clip visible duration (sec)
    val layer: Int = 0,         // data-track-index
    val scale: Double = 1.0,
    val x: Double = 0.0,        // normalized -1..1 offset
    val y: Double = 0.0,
    val fit: String = "cover",  // cover | contain
    val animation: String = "fade", // fade | zoom | slide-left | slide-right | none
    val transitionIn: String = "fade",
)

data class PlanText(
    val text: String,
    val start: Double,
    val duration: Double,
    val layer: Int = 10,
    val alignment: String = "center", // center | top | bottom
    val sizeFactor: Double = 0.05,    // of frame height
    val animation: String = "fade",
)

data class PlanAudio(
    val assetId: String,
    val start: Double = 0.0,
    val volume: Double = 1.0,        // 0..1
)

data class EditingPlan(
    val title: String,
    val durationSeconds: Double,
    val width: Int,
    val height: Int,
    val clips: List<PlanClip>,
    val texts: List<PlanText>,
    val audio: List<PlanAudio>,
    val background: String,        // css background shorthand
) {
    companion object {
        const val MIN_DURATION = 0.5
        const val MAX_DURATION = 3600.0
        const val MAX_DIMENSION = 3840
        const val MIN_DIMENSION = 160
        const val MAX_CLIPS = 200
        const val MAX_TEXTS = 100
        const val MAX_AUDIO = 50
    }
}

/**
 * Validates an editing plan. Throws IllegalArgumentException with a useful
 * message on the first problem. No asset is trusted before this validation.
 */
object EditingPlanValidator {

    fun validate(plan: EditingPlan, assets: List<MediaAsset>): EditingPlan {
        if (plan.title.isBlank() || plan.title.length > 200) {
            throw IllegalArgumentException("Plan title must be 1-200 characters")
        }
        if (plan.durationSeconds < EditingPlan.MIN_DURATION || plan.durationSeconds > EditingPlan.MAX_DURATION) {
            throw IllegalArgumentException("Duration must be between 0.5 and 3600 seconds")
        }
        if (plan.width < EditingPlan.MIN_DIMENSION || plan.width > EditingPlan.MAX_DIMENSION ||
            plan.height < EditingPlan.MIN_DIMENSION || plan.height > EditingPlan.MAX_DIMENSION
        ) {
            throw IllegalArgumentException("Invalid composition dimensions")
        }
        if (plan.clips.size > EditingPlan.MAX_CLIPS) {
            throw IllegalArgumentException("Too many clips")
        }
        val assetById = assets.associateBy { it.id }
        if (assetById.isEmpty()) {
            throw IllegalArgumentException("No imported assets available")
        }

        for (clip in plan.clips) {
            val asset = assetById[clip.assetId]
                ?: throw IllegalArgumentException("Clip references nonexistent asset ${clip.assetId}")
            if (clip.duration <= 0 || clip.duration > EditingPlan.MAX_DURATION) {
                throw IllegalArgumentException("Clip ${asset.label} has invalid duration")
            }
            if (clip.start < 0 || clip.start + clip.duration > plan.durationSeconds + 0.001) {
                throw IllegalArgumentException("Clip ${asset.label} is outside the timeline")
            }
            if (clip.layer < 0 || clip.layer > 100) throw IllegalArgumentException("Invalid layer for ${asset.label}")
            if (clip.scale < 0.1 || clip.scale > 10.0) throw IllegalArgumentException("Invalid scale for ${asset.label}")
            if (clip.fit != "cover" && clip.fit != "contain") throw IllegalArgumentException("Invalid fit mode")
            if (clip.animation !in setOf("fade", "zoom", "slide-left", "slide-right", "none")) {
                throw IllegalArgumentException("Unsupported animation")
            }
        }
        for (text in plan.texts) {
            if (text.text.isBlank() || text.text.length > 500) throw IllegalArgumentException("Invalid text overlay")
            if (text.start < 0 || text.start + text.duration > plan.durationSeconds + 0.001) {
                throw IllegalArgumentException("Text overlay is outside the timeline")
            }
            if (text.alignment !in setOf("center", "top", "bottom")) throw IllegalArgumentException("Invalid text alignment")
        }
        for (audio in plan.audio) {
            val asset = assetById[audio.assetId]
                ?: throw IllegalArgumentException("Audio references nonexistent asset ${audio.assetId}")
            if (asset.type != MediaType.AUDIO) {
                throw IllegalArgumentException("Audio clip references non-audio asset ${asset.label}")
            }
            if (audio.volume < 0.0 || audio.volume > 1.0) throw IllegalArgumentException("Audio volume out of range")
            if (audio.start < 0) throw IllegalArgumentException("Audio start out of range")
        }
        return plan
    }
}

// ---------------------------------------------------------------------------
// Project model.
// ---------------------------------------------------------------------------

data class Project(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "Untitled project",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val assets: List<MediaAsset> = emptyList(),
    val chat: List<ChatMessage> = emptyList(),
    val plan: EditingPlan? = null,
    val lastExportPath: String? = null,
) {
    fun toJson(): JSONObject {
        val o = JSONObject()
            .put("id", id)
            .put("name", name)
            .put("createdAt", createdAt)
            .put("updatedAt", updatedAt)
            .put("lastExportPath", lastExportPath)
        val assetsArr = JSONArray()
        assets.forEach { assetsArr.put(it.toJson()) }
        o.put("assets", assetsArr)
        val chatArr = JSONArray()
        chat.forEach { chatArr.put(it.toJson()) }
        o.put("chat", chatArr)
        if (plan != null) o.put("plan", planToJson(plan))
        return o
    }

    companion object {
        fun fromJson(o: JSONObject): Project {
            val assets = mutableListOf<MediaAsset>()
            o.optJSONArray("assets")?.let { arr ->
                for (i in 0 until arr.length()) assets.add(MediaAsset.fromJson(arr.getJSONObject(i)))
            }
            val chat = mutableListOf<ChatMessage>()
            o.optJSONArray("chat")?.let { arr ->
                for (i in 0 until arr.length()) chat.add(ChatMessage.fromJson(arr.getJSONObject(i)))
            }
            val plan = if (o.has("plan")) planFromJson(o.getJSONObject("plan")) else null
            return Project(
                id = o.getString("id"),
                name = o.optString("name", "Untitled project"),
                createdAt = o.optLong("createdAt"),
                updatedAt = o.optLong("updatedAt"),
                assets = assets,
                chat = chat,
                plan = plan,
                lastExportPath = o.optString("lastExportPath").ifBlank { null },
            )
        }

        fun planToJson(plan: EditingPlan): JSONObject {
            val clips = JSONArray()
            plan.clips.forEach {
                clips.put(
                    JSONObject()
                        .put("assetId", it.assetId)
                        .put("start", it.start)
                        .put("duration", it.duration)
                        .put("layer", it.layer)
                        .put("scale", it.scale)
                        .put("x", it.x)
                        .put("y", it.y)
                        .put("fit", it.fit)
                        .put("animation", it.animation)
                        .put("transitionIn", it.transitionIn),
                )
            }
            val texts = JSONArray()
            plan.texts.forEach {
                texts.put(
                    JSONObject()
                        .put("text", it.text)
                        .put("start", it.start)
                        .put("duration", it.duration)
                        .put("layer", it.layer)
                        .put("alignment", it.alignment)
                        .put("sizeFactor", it.sizeFactor)
                        .put("animation", it.animation),
                )
            }
            val audio = JSONArray()
            plan.audio.forEach {
                audio.put(
                    JSONObject()
                        .put("assetId", it.assetId)
                        .put("start", it.start)
                        .put("volume", it.volume),
                )
            }
            return JSONObject()
                .put("title", plan.title)
                .put("durationSeconds", plan.durationSeconds)
                .put("width", plan.width)
                .put("height", plan.height)
                .put("clips", clips)
                .put("texts", texts)
                .put("audio", audio)
                .put("background", plan.background)
        }

        fun planFromJson(o: JSONObject): EditingPlan {
            val clips = mutableListOf<PlanClip>()
            o.optJSONArray("clips")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val c = arr.getJSONObject(i)
                    clips.add(
                        PlanClip(
                            assetId = c.getString("assetId"),
                            start = c.optDouble("start", 0.0),
                            duration = c.optDouble("duration", 1.0),
                            layer = c.optInt("layer", 0),
                            scale = c.optDouble("scale", 1.0),
                            x = c.optDouble("x", 0.0),
                            y = c.optDouble("y", 0.0),
                            fit = c.optString("fit", "cover"),
                            animation = c.optString("animation", "fade"),
                            transitionIn = c.optString("transitionIn", "fade"),
                        ),
                    )
                }
            }
            val texts = mutableListOf<PlanText>()
            o.optJSONArray("texts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val c = arr.getJSONObject(i)
                    texts.add(
                        PlanText(
                            text = c.getString("text"),
                            start = c.optDouble("start", 0.0),
                            duration = c.optDouble("duration", 1.0),
                            layer = c.optInt("layer", 10),
                            alignment = c.optString("alignment", "center"),
                            sizeFactor = c.optDouble("sizeFactor", 0.05),
                            animation = c.optString("animation", "fade"),
                        ),
                    )
                }
            }
            val audio = mutableListOf<PlanAudio>()
            o.optJSONArray("audio")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val c = arr.getJSONObject(i)
                    audio.add(PlanAudio(assetId = c.getString("assetId"), start = c.optDouble("start", 0.0), volume = c.optDouble("volume", 1.0)))
                }
            }
            return EditingPlan(
                title = o.optString("title", "Untitled video"),
                durationSeconds = o.optDouble("durationSeconds", 10.0),
                width = o.optInt("width", 720),
                height = o.optInt("height", 1280),
                clips = clips,
                texts = texts,
                audio = audio,
                background = o.optString("background", "#0b0d14"),
            )
        }
    }
}
