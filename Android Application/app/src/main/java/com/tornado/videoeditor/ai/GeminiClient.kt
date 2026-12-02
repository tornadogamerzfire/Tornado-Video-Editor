package com.tornado.videoeditor.ai

import android.content.Context
import com.tornado.videoeditor.model.ChatMessage
import com.tornado.videoeditor.model.EditingPlan
import com.tornado.videoeditor.model.MediaAsset
import com.tornado.videoeditor.model.Project
import com.tornado.videoeditor.net.SupabaseApi
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

sealed class GeminiResult {
    data class PlanResult(val plan: EditingPlan, val creditsCharged: Int, val balanceAfter: Int?) : GeminiResult()
    data class Error(val message: String) : GeminiResult()
}

/**
 * Prompts the existing Supabase `gemini-request` Edge Function for an editing
 * plan, then parses + validates the plan locally. All credits/usage stay
 * server-side. No raw model IDs are exposed — the client picks the configured
 * brain tier label and the backend maps it to the current model config.
 */
class GeminiClient(private val context: Context) {

    enum class BrainTier(val label: String, val requestModel: String) {
        HIGH("Brain High", "gemini-3.8-flash"),
        BALANCED("Brain Balanced", "gemini-3.6-flash"),
        LOW("Brain Low", "gemini-3.5-flash-lite"),
    }

    fun buildSystemPrompt(project: Project): String {
        val sb = StringBuilder()
        sb.append("You are the editing planner for Tornado Video Editor. ")
        sb.append("Return ONLY valid JSON, no markdown, no prose.\n")
        sb.append("Schema: {\"title\":string,\"durationSeconds\":number,\"width\":number,\"height\":number,")
        sb.append("\"clips\":[{\"assetId\":string,\"start\":number,\"duration\":number,\"layer\":number,")
        sb.append("\"scale\":number,\"fit\":\"cover\"|\"contain\",\"animation\":\"fade\"|\"zoom\"|\"slide-left\"|\"slide-right\"|\"none\",\"transitionIn\":\"fade\"}],")
        sb.append("\"texts\":[{\"text\":string,\"start\":number,\"duration\":number,\"layer\":number,\"alignment\":\"center\"|\"top\"|\"bottom\",\"animation\":\"fade\"}],")
        sb.append("\"audio\":[{\"assetId\":string,\"start\":number,\"volume\":number}],")
        sb.append("\"background\":string}\n")
        sb.append("Composition is ${project.plan?.width ?: 720}x${project.plan?.height ?: 1280} @ 30fps. ")
        sb.append("Duration must be between 0.5 and 600 seconds. Clips must use assetId exactly as listed. ")
        sb.append("Start+duration must fit within durationSeconds. Only audio assets may be in \"audio\". ")
        sb.append("Do not invent assetIds. Use layers 0-100.\n")
        sb.append("Available assets: ")
        val arr = JSONArray()
        project.assets.forEach {
            arr.put(
                JSONObject()
                    .put("assetId", it.id)
                    .put("label", it.label)
                    .put("type", it.type.name.lowercase())
                    .put("durationMs", it.durationMs),
            )
        }
        sb.append(arr.toString()).append("\n")

        // Context: preserve the existing plan so follow-up requests modify it.
        project.plan?.let { plan ->
            sb.append("Current editing plan:\n")
            sb.append("  title=${plan.title}, duration=${plan.durationSeconds}s, ${plan.width}x${plan.height}\n")
            sb.append("  clips=").append(
                plan.clips.joinToString(";") { "${it.assetId}@${it.start}s+${it.duration}s layer=${it.layer}" },
            ).append("\n")
            sb.append("  texts=").append(
                plan.texts.joinToString(";") { "\"${it.text}\"@${it.start}s+${it.duration}s" },
            ).append("\n")
            sb.append("  audio=").append(
                plan.audio.joinToString(";") { "${it.assetId}@${it.start}s vol=${it.volume}" },
            ).append("\n")
            sb.append("If the user asks to modify the edit, return the FULL updated plan (not a diff).\n")
        }

        // Recent chat context (last 6 messages).
        val recent = project.chat.takeLast(6)
        if (recent.isNotEmpty()) {
            sb.append("Recent conversation:\n")
            recent.forEach { msg ->
                sb.append("  [${msg.role}] ").append(msg.content.take(500)).append("\n")
            }
        }

        sb.append("User request: ")
        return sb.toString()
    }

    suspend fun requestEditingPlan(
        api: SupabaseApi,
        session: SupabaseApi.Session,
        project: Project,
        userMessage: String,
        tier: BrainTier,
    ): GeminiResult {
        val prompt = buildSystemPrompt(project) + userMessage
        val body = JSONObject()
            .put("modelId", tier.requestModel)
            .put("capability", "text")
            .put("responseFormat", "editing_plan")
            .put("prompt", prompt)
            .put("idempotencyKey", UUID.randomUUID().toString())
            .put("availableAssets", JSONArray().apply {
                project.assets.forEach {
                    put(JSONObject().put("label", it.label).put("type", it.type.name.lowercase()))
                }
            })

        val response = api.functionCall("gemini-request", body, session)
        if (!response.ok) {
            return GeminiResult.Error(response.error ?: "Gemini request failed (HTTP ${response.code})")
        }
        val json = response.json ?: return GeminiResult.Error("Gemini returned no response body")
        val text = json.optString("text")
        if (text.isBlank()) {
            return GeminiResult.Error(json.optString("error").ifBlank { "Gemini returned no plan" })
        }
        val plan = runCatching { EditingPlanParser.parse(text, project) }
            .getOrElse { e -> return GeminiResult.Error(e.message ?: "Invalid plan from Gemini") }
        val credits = json.optInt("creditsCharged", 0)
        val balance = if (json.has("balanceAfter")) json.optInt("balanceAfter") else null
        return GeminiResult.PlanResult(plan, credits, balance)
    }
}

/**
 * Parses raw Gemini JSON into an EditingPlan then runs the shared validator.
 */
object EditingPlanParser {

    fun parse(raw: String, project: Project): EditingPlan {
        val cleaned = raw.trim()
            .removePrefix("```json").removePrefix("```")
            .trim()
        val json = runCatching { JSONObject(cleaned) }
            .getOrElse { runCatching { JSONObject(cleaned.substring(cleaned.indexOf('{'), cleaned.lastIndexOf('}') + 1)) }.getOrThrow() }

        val clips = mutableListOf<com.tornado.videoeditor.model.PlanClip>()
        json.optJSONArray("clips")?.let { arr ->
            for (i in 0 until arr.length()) {
                val c = arr.getJSONObject(i)
                clips.add(
                    com.tornado.videoeditor.model.PlanClip(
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
        val texts = mutableListOf<com.tornado.videoeditor.model.PlanText>()
        json.optJSONArray("texts")?.let { arr ->
            for (i in 0 until arr.length()) {
                val c = arr.getJSONObject(i)
                texts.add(
                    com.tornado.videoeditor.model.PlanText(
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
        val audio = mutableListOf<com.tornado.videoeditor.model.PlanAudio>()
        json.optJSONArray("audio")?.let { arr ->
            for (i in 0 until arr.length()) {
                val c = arr.getJSONObject(i)
                audio.add(
                    com.tornado.videoeditor.model.PlanAudio(
                        assetId = c.getString("assetId"),
                        start = c.optDouble("start", 0.0),
                        volume = c.optDouble("volume", 1.0),
                    ),
                )
            }
        }

        val plan = EditingPlan(
            title = json.optString("title", project.name),
            durationSeconds = json.optDouble("durationSeconds", 10.0),
            width = json.optInt("width", project.plan?.width ?: 720),
            height = json.optInt("height", project.plan?.height ?: 1280),
            clips = clips,
            texts = texts,
            audio = audio,
            background = json.optString("background", "#0b0d14"),
        )
        return com.tornado.videoeditor.model.EditingPlanValidator.validate(plan, project.assets)
    }
}

/** Builds a user/agent chat message pair helper. */
fun userMessage(content: String): ChatMessage =
    ChatMessage(UUID.randomUUID().toString(), "user", content, System.currentTimeMillis())

fun agentMessage(content: String): ChatMessage =
    ChatMessage(UUID.randomUUID().toString(), "agent", content, System.currentTimeMillis())
