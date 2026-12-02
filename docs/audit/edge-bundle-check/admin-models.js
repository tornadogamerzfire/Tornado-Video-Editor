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

// supabase/functions/admin-models/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var MAX_BODY_BYTES = 32 * 1024;
var CAPABILITIES = /* @__PURE__ */ new Set(["text", "tts"]);
var MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,100}$/;
async function readJsonBody(req) {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new Error("Request body too large");
  }
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw new Error("Request body too large");
  }
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected a JSON object");
  }
  return value;
}
function validateModelFields(value, creating) {
  if (creating || "name" in value) {
    if (typeof value.name !== "string" || value.name.trim().length < 1 || value.name.trim().length > 120) return "name must be 1-120 characters";
  }
  const modelId = value.modelId ?? value.model_id;
  if (creating || modelId !== void 0) {
    if (typeof modelId !== "string" || !MODEL_ID_RE.test(modelId)) return "modelId must be a valid model identifier";
  }
  const capability = value.capability;
  if (capability !== void 0 && (typeof capability !== "string" || !CAPABILITIES.has(capability))) return "capability must be text or tts";
  const thinking = value.thinking;
  if (thinking !== void 0 && typeof thinking !== "boolean") return "thinking must be a boolean";
  const creditCost = value.creditCost ?? value.credit_cost;
  if (creditCost !== void 0 && (!Number.isSafeInteger(creditCost) || creditCost < 1 || creditCost > 1e3)) return "creditCost must be an integer between 1 and 1000";
  const enabled = value.enabled;
  if (enabled !== void 0 && typeof enabled !== "boolean") return "enabled must be a boolean";
  const fallback = value.fallbackModelId ?? value.fallback_model_id;
  if (fallback !== void 0 && fallback !== null && (typeof fallback !== "string" || !MODEL_ID_RE.test(fallback))) return "fallbackModelId must be null or a valid model identifier";
  return null;
}
function safeErrorResponse(err, errorResponse2) {
  const message = err instanceof Error ? err.message : "";
  if (message === "Request body too large") return errorResponse2(message, 413);
  if (message === "Expected a JSON object" || err instanceof SyntaxError) return errorResponse2("Invalid JSON request body", 400);
  if (message.startsWith("Missing or invalid Authorization") || message.startsWith("Authentication failed")) return errorResponse2("Authentication required", 401);
  if (message.includes("authorization required") || message.includes("suspended")) return errorResponse2("Access denied", 403);
  return errorResponse2("Request failed. Check server logs using the request timestamp.", 500);
}
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS"
};
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  try {
    const { adminClient: adminClient2, requireAdmin: requireAdmin2, json: json2, errorResponse: errorResponse2 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId: adminUserId } = await requireAdmin2(req, sb);
    if (req.method === "GET") {
      const { data, error } = await sb.from("ai_model_configs").select("*").order("name", { ascending: true });
      if (error) throw error;
      return json2({ models: data ?? [] });
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const validationError = validateModelFields(body, true);
      if (validationError) return errorResponse2(validationError, 400);
      const {
        name,
        modelId,
        capability,
        thinking,
        creditCost,
        enabled,
        fallbackModelId
      } = body;
      const { data, error } = await sb.from("ai_model_configs").insert({
        name,
        model_id: modelId,
        capability: capability ?? "text",
        thinking: thinking ?? false,
        credit_cost: creditCost ?? 1,
        enabled: enabled ?? true,
        fallback_model_id: fallbackModelId ?? null,
        version: 1,
        created_by: adminUserId
      }).select().maybeSingle();
      if (error) throw error;
      await sb.from("admin_audit_logs").insert({
        admin_user_id: adminUserId,
        action: "create_model",
        target_table: "ai_model_configs",
        target_id: data.id,
        after_value: { name, modelId, enabled }
      });
      return json2({ success: true, model: data });
    }
    if (req.method === "PUT") {
      const body = await readJsonBody(req);
      const { id, ...patch } = body;
      if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        return errorResponse2("id must be a valid UUID", 400);
      }
      const validationError = validateModelFields(patch, false);
      if (validationError) return errorResponse2(validationError, 400);
      const { data: before } = await sb.from("ai_model_configs").select("*").eq("id", id).maybeSingle();
      if (!before) {
        return errorResponse2("Model not found", 404);
      }
      const updateData = {};
      const allowed = [
        "name",
        "capability",
        "thinking",
        "enabled"
      ];
      for (const k of allowed) {
        if (k in patch) updateData[k] = patch[k];
      }
      if ("modelId" in patch) updateData["model_id"] = patch.modelId;
      if ("model_id" in patch) updateData["model_id"] = patch.model_id;
      if ("creditCost" in patch) updateData["credit_cost"] = patch.creditCost;
      if ("credit_cost" in patch) updateData["credit_cost"] = patch.credit_cost;
      if ("fallbackModelId" in patch) updateData["fallback_model_id"] = patch.fallbackModelId;
      if ("fallback_model_id" in patch) updateData["fallback_model_id"] = patch.fallback_model_id;
      if (Object.keys(updateData).length === 0) return errorResponse2("No supported fields supplied", 400);
      updateData["version"] = before.version + 1;
      updateData["updated_at"] = (/* @__PURE__ */ new Date()).toISOString();
      const { data, error } = await sb.from("ai_model_configs").update(updateData).eq("id", id).select().maybeSingle();
      if (error) throw error;
      await sb.from("admin_audit_logs").insert({
        admin_user_id: adminUserId,
        action: "update_model",
        target_table: "ai_model_configs",
        target_id: id,
        before_value: before,
        after_value: data
      });
      return json2({ success: true, model: data });
    }
    return errorResponse2("Method not allowed", 405);
  } catch (err) {
    const { errorResponse: errorResponse2 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    return safeErrorResponse(err, errorResponse2);
  }
});
