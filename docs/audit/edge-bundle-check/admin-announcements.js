var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// supabase/functions/admin-announcements/_shared/utils.ts
var utils_exports = {};
__export(utils_exports, {
  DEFAULT_CREDIT_COSTS: () => DEFAULT_CREDIT_COSTS,
  adminClient: () => adminClient,
  applyCreditTransaction: () => applyCreditTransaction,
  creditCostFor: () => creditCostFor,
  decryptKey: () => decryptKey,
  encryptKey: () => encryptKey,
  errorResponse: () => errorResponse2,
  json: () => json,
  maskKey: () => maskKey,
  requireAdmin: () => requireAdmin,
  requireAuth: () => requireAuth,
  voiceoverCredits: () => voiceoverCredits
});
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
function adminClient() {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Supabase server credentials not configured");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function requireAuth(req, sb) {
  const h = req.headers.get("Authorization");
  if (!h?.startsWith("Bearer ")) throw new Error("Missing or invalid Authorization header");
  const { data, error } = await sb.auth.getUser(h.substring(7));
  if (error || !data.user) throw new Error("Authentication failed");
  const { data: p, error: pe } = await sb.from("profiles").select("suspended").eq("id", data.user.id).maybeSingle();
  if (pe || !p) throw new Error("Account provisioning could not be verified");
  if (p.suspended) throw new Error("Account is suspended");
  return { userId: data.user.id, email: data.user.email };
}
async function requireAdmin(req, sb) {
  const u = await requireAuth(req, sb);
  const { data, error } = await sb.from("admin_roles").select("role").eq("user_id", u.userId).maybeSingle();
  if (error || !data || !["admin", "super_admin"].includes(data.role)) throw new Error("Administrator authorization required");
  return u;
}
function keyBytes() {
  if (!API_ENCRYPTION_KEY_B64) throw new Error("Server encryption key not configured");
  let b;
  try {
    b = Uint8Array.from(atob(API_ENCRYPTION_KEY_B64), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("Server encryption key must be valid base64");
  }
  if (b.byteLength !== 32) throw new Error("Server encryption key must decode to exactly 32 bytes");
  return b;
}
async function encryptKey(plaintext) {
  const k = await crypto.subtle.importKey("raw", keyBytes(), { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(plaintext));
  return { ciphertextB64: btoa(String.fromCharCode(...new Uint8Array(ct))), ivB64: btoa(String.fromCharCode(...iv)) };
}
async function decryptKey(ciphertextB64, ivB64) {
  const k = await crypto.subtle.importKey("raw", keyBytes(), { name: "AES-GCM" }, false, ["decrypt"]);
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const ct = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, k, ct));
}
function maskKey(key) {
  return !key || key.length < 8 ? "****" : key.slice(0, 4) + "****" + key.slice(-4);
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: H });
}
function errorResponse2(message, status = 400) {
  return json({ error: message }, status);
}
async function applyCreditTransaction(sb, input) {
  const { data, error } = await sb.rpc("apply_credit_transaction", { p_user_id: input.userId, p_amount: input.amount, p_type: input.type, p_idempotency_key: input.idempotencyKey, p_description: input.description ?? null });
  if (error) throw new Error("Atomic credit transaction failed");
  if (!data || typeof data !== "object" || typeof data.success !== "boolean") throw new Error("Credit transaction returned an invalid response");
  return data;
}
function creditCostFor(modelId, capability = "text") {
  return DEFAULT_CREDIT_COSTS[modelId] ?? (capability === "tts" ? 2 : 1);
}
function voiceoverCredits(chars, ratePer1000) {
  return chars <= 0 ? 0 : Math.max(1, Math.ceil(chars / 1e3 * ratePer1000));
}
var SUPABASE_URL, SERVICE_KEY, API_ENCRYPTION_KEY_B64, DEFAULT_CREDIT_COSTS, H;
var init_utils = __esm({
  "supabase/functions/admin-announcements/_shared/utils.ts"() {
    SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
    SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    API_ENCRYPTION_KEY_B64 = Deno.env.get("API_ENCRYPTION_KEY") ?? "";
    DEFAULT_CREDIT_COSTS = {
      "gemini-3.8-flash": 3,
      "gemini-3.6-flash": 2,
      "gemini-3.5-flash-lite": 1,
      "gemini-3.8-flash-tts": 3,
      "gemini-3.8-flash-lite-tts": 2
    };
    H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  }
});

// supabase/functions/admin-announcements/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS" };
var ALLOWED_TARGET_PLATFORMS = ["android", "all", null];
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { adminClient: adminClient2, requireAdmin: requireAdmin2, json: json2, errorResponse: errorResponse3 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId: adminUserId } = await requireAdmin2(req, sb);
    if (req.method === "GET") {
      const { data, error } = await sb.from("announcements").select("*").order("published_at", { ascending: false });
      if (error) throw error;
      return json2({ announcements: data ?? [] });
    }
    if (req.method === "POST") {
      const body = await req.json();
      const { title, message, targetPlatform, relatedRelease, publishedAt, expiresAt } = body ?? {};
      if (typeof title !== "string" || !title.trim() || title.length > 160 || typeof message !== "string" || !message.trim() || message.length > 5e3) return errorResponse3("Valid title and message are required", 400);
      if (targetPlatform !== void 0 && !ALLOWED_TARGET_PLATFORMS.includes(targetPlatform)) return errorResponse3("Invalid target platform. Supported targets are android and all.", 400);
      const { data, error } = await sb.from("announcements").insert({ title: title.trim(), message: message.trim(), target_platform: targetPlatform ?? "all", related_release: relatedRelease ?? null, published_at: publishedAt ?? (/* @__PURE__ */ new Date()).toISOString(), expires_at: expiresAt ?? null }).select().maybeSingle();
      if (error) throw error;
      const { error: auditError } = await sb.from("admin_audit_logs").insert({ admin_user_id: adminUserId, action: "publish_announcement", target_table: "announcements", target_id: data.id, after_value: { title, targetPlatform } });
      if (auditError) return json2({ success: true, announcement: data, auditWarning: true });
      return json2({ success: true, announcement: data });
    }
    if (req.method === "PUT") {
      const body = await req.json();
      const { id, ...patch } = body ?? {};
      if (typeof id !== "string") return errorResponse3("id is required", 400);
      const updateData = {};
      const allowed = ["title", "message", "target_platform", "related_release", "expires_at"];
      for (const k of allowed) {
        if (k in patch) updateData[k] = patch[k];
      }
      if ("title" in updateData && (typeof updateData.title !== "string" || !String(updateData.title).trim() || String(updateData.title).length > 160)) return errorResponse3("Invalid title", 400);
      if ("message" in updateData && (typeof updateData.message !== "string" || !String(updateData.message).trim() || String(updateData.message).length > 5e3)) return errorResponse3("Invalid message", 400);
      if ("target_platform" in updateData && !ALLOWED_TARGET_PLATFORMS.includes(updateData.target_platform)) return errorResponse3("Invalid target platform. Supported targets are android and all.", 400);
      updateData.updated_at = (/* @__PURE__ */ new Date()).toISOString();
      const { data, error } = await sb.from("announcements").update(updateData).eq("id", id).select().maybeSingle();
      if (error) throw error;
      if (!data) return errorResponse3("Announcement not found", 404);
      const { error: auditError } = await sb.from("admin_audit_logs").insert({ admin_user_id: adminUserId, action: "update_announcement", target_table: "announcements", target_id: id, after_value: data });
      if (auditError) return json2({ success: true, announcement: data, auditWarning: true });
      return json2({ success: true, announcement: data });
    }
    return errorResponse3("Method not allowed", 405);
  } catch {
    return errorResponse("Administrator announcement operation could not be completed", 500);
  }
});
