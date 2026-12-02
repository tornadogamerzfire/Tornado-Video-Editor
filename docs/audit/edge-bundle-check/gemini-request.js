var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// supabase/functions/_shared/utils.ts
var utils_exports = {};
__export(utils_exports, {
  DEFAULT_CREDIT_COSTS: () => DEFAULT_CREDIT_COSTS,
  adminClient: () => adminClient,
  applyCreditTransaction: () => applyCreditTransaction,
  creditCostFor: () => creditCostFor,
  decryptKey: () => decryptKey,
  encryptKey: () => encryptKey,
  errorResponse: () => errorResponse,
  json: () => json,
  maskKey: () => maskKey,
  requireAdmin: () => requireAdmin,
  requireAuth: () => requireAuth,
  voiceoverCredits: () => voiceoverCredits
});
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
function adminClient() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server credentials not configured");
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
async function requireAuth(req, sb) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Missing or invalid Authorization header");
  }
  const token = authHeader.substring(7);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) {
    throw new Error("Authentication failed: " + (error?.message ?? "invalid token"));
  }
  const { data: profile, error: profileError } = await sb.from("profiles").select("suspended").eq("id", data.user.id).maybeSingle();
  if (profileError || !profile) throw new Error("Account provisioning could not be verified");
  if (profile.suspended) throw new Error("Account is suspended");
  return { userId: data.user.id, email: data.user.email };
}
async function requireAdmin(req, sb) {
  const user = await requireAuth(req, sb);
  const { data, error } = await sb.from("admin_roles").select("role").eq("user_id", user.userId).maybeSingle();
  if (error || !data || !["admin", "super_admin"].includes(data.role)) {
    throw new Error("Administrator authorization required");
  }
  return user;
}
function encryptionKeyBytes() {
  if (!API_ENCRYPTION_KEY_B64) {
    throw new Error("Server encryption key not configured");
  }
  let bytes;
  try {
    bytes = Uint8Array.from(atob(API_ENCRYPTION_KEY_B64), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("Server encryption key must be valid base64");
  }
  if (bytes.byteLength !== 32) {
    throw new Error("Server encryption key must decode to exactly 32 bytes");
  }
  return bytes;
}
async function encryptKey(plaintext) {
  const keyBytes = encryptionKeyBytes();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, keyMaterial, encoded);
  return {
    ciphertextB64: btoa(String.fromCharCode(...new Uint8Array(ciphertext))),
    ivB64: btoa(String.fromCharCode(...iv))
  };
}
async function decryptKey(ciphertextB64, ivB64) {
  const keyBytes = encryptionKeyBytes();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const ciphertext = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0));
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, keyMaterial, ciphertext);
  return new TextDecoder().decode(plaintext);
}
function maskKey(key) {
  if (!key || key.length < 8) return "****";
  return key.slice(0, 4) + "****" + key.slice(-4);
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: RESPONSE_CORS_HEADERS
  });
}
function errorResponse(message, status = 400) {
  return json({ error: message }, status);
}
async function applyCreditTransaction(sb, input) {
  const { data, error } = await sb.rpc("apply_credit_transaction", {
    p_user_id: input.userId,
    p_amount: input.amount,
    p_type: input.type,
    p_idempotency_key: input.idempotencyKey,
    p_description: input.description ?? null
  });
  if (error) {
    throw new Error("Atomic credit transaction failed");
  }
  if (!data || typeof data !== "object" || typeof data.success !== "boolean") {
    throw new Error("Credit transaction returned an invalid response");
  }
  return data;
}
function creditCostFor(modelId, capability = "text") {
  return DEFAULT_CREDIT_COSTS[modelId] ?? (capability === "tts" ? 2 : 1);
}
function voiceoverCredits(chars, ratePer1000) {
  if (chars <= 0) return 0;
  return Math.max(1, Math.ceil(chars / 1e3 * ratePer1000));
}
var SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, API_ENCRYPTION_KEY_B64, DEFAULT_CREDIT_COSTS, RESPONSE_CORS_HEADERS;
var init_utils = __esm({
  "supabase/functions/_shared/utils.ts"() {
    SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
    SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    API_ENCRYPTION_KEY_B64 = Deno.env.get("API_ENCRYPTION_KEY") ?? "";
    DEFAULT_CREDIT_COSTS = {
      "gemini-3.8-flash": 3,
      "gemini-3.6-flash": 2,
      "gemini-3.5-flash-lite": 1,
      "gemini-3.8-flash-tts": 3,
      // per 1000 input chars
      "gemini-3.8-flash-lite-tts": 2
      // per 1000 input chars
    };
    RESPONSE_CORS_HEADERS = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    };
  }
});

// supabase/functions/gemini-request/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var MAX_PROMPT_CHARS = 2e4;
var GEMINI_TIMEOUT_MS = 45e3;
var TEXT_MODELS = /* @__PURE__ */ new Set(["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]);
var TTS_MODELS = /* @__PURE__ */ new Set(["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]);
function extractText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts.filter((part) => typeof part?.text === "string").map((part) => part.text).join("") : "";
}
function extractAudioBase64(payload) {
  if (typeof payload?.output_audio?.data === "string") return payload.output_audio.data;
  for (const step of Array.isArray(payload?.steps) ? payload.steps : []) {
    for (const part of Array.isArray(step?.content) ? step.content : []) {
      if (part?.type === "audio" && typeof part?.data === "string") return part.data;
    }
  }
  return null;
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...cors, "Content-Type": "application/json" }
    });
  }
  try {
    const {
      adminClient: adminClient2,
      requireAuth: requireAuth2,
      json: json2,
      errorResponse: errorResponse2,
      decryptKey: decryptKey2,
      applyCreditTransaction: applyCreditTransaction2,
      voiceoverCredits: voiceoverCredits2
    } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId } = await requireAuth2(req, sb);
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 1e6) {
      return errorResponse2("Request body is too large", 413);
    }
    let body;
    try {
      body = await req.json();
    } catch {
      return errorResponse2("Request body must be valid JSON", 400);
    }
    const modelId = typeof body?.modelId === "string" ? body.modelId : "";
    const capability = body?.capability ?? "text";
    const prompt = typeof body?.prompt === "string" ? body.prompt : "";
    const idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey : "";
    const voice = typeof body?.voice === "string" ? body.voice : "Kore";
    const style = typeof body?.style === "string" ? body.style.slice(0, 500) : "clear, natural narration";
    const responseFormat = body?.responseFormat === "editing_plan" ? "editing_plan" : "text";
    const availableAssets = Array.isArray(body?.availableAssets) ? body.availableAssets : [];
    if (availableAssets.length > 200) return errorResponse2("Too many asset labels", 400);
    const availableVisualLabels = new Set(availableAssets.filter((asset) => asset && (asset.type === "image" || asset.type === "video") && typeof asset.label === "string").map((asset) => asset.label.slice(0, 80)));
    if (!modelId || !idempotencyKey) {
      return errorResponse2("modelId and idempotencyKey are required", 400);
    }
    if (idempotencyKey.length < 8 || idempotencyKey.length > 200) {
      return errorResponse2("idempotencyKey must be 8 to 200 characters", 400);
    }
    if (capability !== "text" && capability !== "tts") {
      return errorResponse2("Unsupported capability. Use text or tts.", 400);
    }
    if (!prompt.trim() || prompt.length > MAX_PROMPT_CHARS) {
      return errorResponse2(`prompt must contain 1 to ${MAX_PROMPT_CHARS} characters`, 400);
    }
    const isTts = capability === "tts";
    if (responseFormat === "editing_plan" && isTts) return errorResponse2("Editing plans require text generation", 400);
    if (responseFormat === "editing_plan" && availableVisualLabels.size === 0) return errorResponse2("An editing plan requires imported image or video assets", 400);
    if (isTts && !TTS_MODELS.has(modelId) || !isTts && !TEXT_MODELS.has(modelId)) {
      return errorResponse2("Requested model does not support this capability", 400);
    }
    const { data: modelCfg, error: cfgErr } = await sb.from("ai_model_configs").select("model_id, capability, thinking, credit_cost, enabled").eq("model_id", modelId).eq("enabled", true).maybeSingle();
    if (cfgErr) throw new Error("Model configuration lookup failed");
    if (!modelCfg) return errorResponse2("Model not available or disabled", 400);
    if (modelCfg.capability !== capability && !(capability === "text" && modelCfg.capability === "brain")) {
      return errorResponse2("Model capability does not match its server configuration", 400);
    }
    const { data: existing, error: idemErr } = await sb.from("credit_transactions").select("id, amount, balance_after, type").eq("user_id", userId).eq("idempotency_key", idempotencyKey).maybeSingle();
    if (idemErr) throw new Error("Idempotency lookup failed");
    if (existing) {
      return errorResponse2("This request ID has already been processed. Create a new idempotencyKey for a new request.", 409);
    }
    const { data: keyRow, error: keyErr } = await sb.from("user_api_keys").select("encrypted_key, iv_b64").eq("user_id", userId).eq("provider", "gemini").maybeSingle();
    if (keyErr) throw new Error("API-key lookup failed");
    let apiKey = null;
    let keySource = "server";
    if (keyRow) {
      apiKey = await decryptKey2(keyRow.encrypted_key, keyRow.iv_b64);
      keySource = "user";
    } else {
      apiKey = Deno.env.get("GEMINI_API_KEY") ?? null;
    }
    if (!apiKey) return errorResponse2("No Gemini API key configured for this user or server", 400);
    const cost = isTts ? voiceoverCredits2(prompt.length, Number(modelCfg.credit_cost)) : Number(modelCfg.credit_cost);
    if (!Number.isInteger(cost) || cost < 1 || cost > 1e3) {
      return errorResponse2("Invalid model credit configuration", 500);
    }
    const { data: account, error: accountErr } = await sb.from("credit_accounts").select("balance").eq("user_id", userId).maybeSingle();
    if (accountErr) throw new Error("Credit account lookup failed");
    if (!account) return errorResponse2("Credit account is not available", 409);
    if (account.balance < cost) return errorResponse2("Insufficient credits. No request was sent to Gemini.", 402);
    const reservation = await applyCreditTransaction2(sb, {
      userId,
      amount: -cost,
      type: isTts ? "voiceover" : "ai_request",
      idempotencyKey,
      description: `Gemini ${modelId} ${capability} request reservation`
    });
    if (!reservation.success) {
      if (reservation.error === "insufficient_credits") return errorResponse2("Insufficient credits. No request was sent to Gemini.", 402);
      return errorResponse2("Credit account is unavailable. No request was sent to Gemini.", 409);
    }
    if (reservation.idempotent) {
      return errorResponse2("This request ID is already being processed or was processed before. Use a new idempotencyKey for a new request.", 409);
    }
    const refundReservation = async (errorCode) => {
      try {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(idempotencyKey));
        const refundKey = `refund:${Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("")}`;
        const refund = await applyCreditTransaction2(sb, {
          userId,
          amount: cost,
          type: "refund",
          idempotencyKey: refundKey,
          description: `Refund unsuccessful Gemini ${modelId} ${capability} request (${errorCode})`
        });
        if (!refund.success) return false;
        await sb.from("ai_usage_events").insert({ user_id: userId, model_id: modelId, capability, success: false, credits_charged: 0, error_code: errorCode });
        return true;
      } catch {
        return false;
      }
    };
    const failReservedRequest = async (message, status, errorCode) => {
      const refunded = await refundReservation(errorCode);
      return errorResponse2(refunded ? `${message} No credits were charged.` : `${message} Credit restoration could not be confirmed; contact support before retrying.`, status);
    };
    const timeout = AbortSignal.timeout(GEMINI_TIMEOUT_MS);
    let geminiResp;
    let result;
    try {
      if (isTts) {
        const ttsBody = {
          model: modelId,
          input: [{
            type: "user_input",
            content: [{
              type: "text",
              text: prompt,
              annotations: [{ type: "speech_metadata", style }]
            }]
          }],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice }] }
        };
        geminiResp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(ttsBody),
          signal: timeout
        });
      } else {
        const generationConfig = {
          temperature: 0.7,
          maxOutputTokens: 4096
        };
        if (responseFormat === "editing_plan") {
          generationConfig.responseMimeType = "application/json";
          generationConfig.responseSchema = {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              duration: { type: "NUMBER" },
              clips: {
                type: "ARRAY",
                items: { type: "OBJECT", properties: {
                  assetLabel: { type: "STRING" },
                  start: { type: "NUMBER" },
                  duration: { type: "NUMBER" }
                }, required: ["assetLabel", "start", "duration"] }
              },
              captions: {
                type: "ARRAY",
                items: { type: "OBJECT", properties: {
                  text: { type: "STRING" },
                  start: { type: "NUMBER" },
                  duration: { type: "NUMBER" }
                }, required: ["text", "start", "duration"] }
              }
            },
            required: ["title", "duration", "clips"]
          };
        }
        if (modelCfg.thinking && TEXT_MODELS.has(modelId)) {
          generationConfig.thinkingConfig = { thinkingLevel: "high" };
        }
        geminiResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig
            }),
            signal: timeout
          }
        );
      }
      result = await geminiResp.json().catch(() => null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "TimeoutError") {
        return await failReservedRequest("Gemini request timed out.", 504, "timeout");
      }
      return await failReservedRequest("Gemini service is unavailable.", 502, "network_error");
    }
    if (!geminiResp.ok) {
      if (geminiResp.status === 429) return await failReservedRequest("Gemini rate limit reached.", 429, "rate_limit");
      if (geminiResp.status === 401 || geminiResp.status === 403) {
        return await failReservedRequest("Gemini rejected the configured API key or its permissions.", 502, "invalid_api_key");
      }
      if (geminiResp.status === 400 && /model|not found|unsupported/i.test(JSON.stringify(result?.error ?? ""))) {
        return await failReservedRequest("Gemini model or request configuration is unsupported.", 400, "unsupported_model_or_request");
      }
      return await failReservedRequest(`Gemini request failed (${geminiResp.status}).`, 502, "provider_error");
    }
    let responsePayload;
    if (isTts) {
      const audioBase64 = extractAudioBase64(result);
      if (!audioBase64) {
        return await failReservedRequest("Gemini returned no audio data.", 502, "empty_audio_response");
      }
      responsePayload = {
        success: true,
        model: modelId,
        capability,
        audio: { mimeType: "audio/wav", data: audioBase64, encoding: "base64" }
      };
    } else {
      const generatedText = extractText(result);
      if (!generatedText.trim()) {
        return await failReservedRequest("Gemini returned no usable text.", 502, "empty_text_response");
      }
      if (responseFormat === "editing_plan") {
        let plan;
        try {
          plan = JSON.parse(generatedText);
        } catch {
          return await failReservedRequest("Gemini returned an invalid editing plan.", 502, "invalid_editing_plan_json");
        }
        const validClip = (clip) => clip && typeof clip.assetLabel === "string" && clip.assetLabel.trim().length > 0 && clip.assetLabel.length <= 80 && availableVisualLabels.has(clip.assetLabel) && Number.isFinite(clip.start) && clip.start >= 0 && clip.start <= 3600 && Number.isFinite(clip.duration) && clip.duration > 0 && clip.duration <= 3600;
        const validCaption = (caption) => caption && typeof caption.text === "string" && caption.text.length <= 500 && Number.isFinite(caption.start) && caption.start >= 0 && caption.start <= 3600 && Number.isFinite(caption.duration) && caption.duration > 0 && caption.duration <= 3600;
        if (!plan || typeof plan !== "object" || typeof plan.title !== "string" || plan.title.length > 300 || !Number.isFinite(plan.duration) || plan.duration < 1 || plan.duration > 3600 || !Array.isArray(plan.clips) || plan.clips.length < 1 || plan.clips.length > 200 || !plan.clips.every(validClip) || plan.captions !== void 0 && (!Array.isArray(plan.captions) || plan.captions.length > 200 || !plan.captions.every(validCaption))) {
          return await failReservedRequest("Gemini returned an invalid editing plan.", 502, "invalid_editing_plan_schema");
        }
      }
      responsePayload = { success: true, model: modelId, capability, text: generatedText, result };
    }
    const { error: usageErr } = await sb.from("ai_usage_events").insert({
      user_id: userId,
      model_id: modelId,
      capability,
      success: true,
      credits_charged: cost
    });
    if (usageErr) {
    }
    return json2({
      ...responsePayload,
      creditsCharged: cost,
      balanceAfter: reservation.balanceAfter,
      transactionId: reservation.transactionId,
      keySource,
      ...isTts ? { audioFileName: "tornado-voiceover.wav" } : {}
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Request could not be completed. No credentials were returned." }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
});
