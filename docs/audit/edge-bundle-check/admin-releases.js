var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// supabase/functions/admin-releases/_shared/utils.ts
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
  "supabase/functions/admin-releases/_shared/utils.ts"() {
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

// supabase/functions/admin-releases/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS" };
function validUrl(v) {
  if (v == null || v === "") return true;
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { adminClient: adminClient2, requireAdmin: requireAdmin2, json: json2, errorResponse: errorResponse3 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId: adminUserId } = await requireAdmin2(req, sb);
    if (req.method === "GET") {
      const { data, error } = await sb.from("app_releases").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return json2({ releases: data ?? [] });
    }
    if (req.method === "POST") {
      const b = await req.json();
      const { platform, version, status, releaseNotes, downloadUrl, fileSizeBytes, checksumSha256, minSupportedVersion } = b ?? {};
      if (platform !== "android" || typeof version !== "string" || !version.trim() || version.length > 40) return errorResponse3("Android platform and a valid version are required", 400);
      if (status !== void 0 && !["draft", "staged", "published", "paused", "superseded"].includes(status)) return errorResponse3("Invalid release status", 400);
      if (!validUrl(downloadUrl)) return errorResponse3("downloadUrl must be HTTPS", 400);
      if (fileSizeBytes != null && (!Number.isSafeInteger(fileSizeBytes) || fileSizeBytes < 0)) return errorResponse3("Invalid file size", 400);
      if (checksumSha256 != null && !/^[a-f0-9]{64}$/i.test(checksumSha256)) return errorResponse3("Invalid SHA-256 checksum", 400);
      const { data, error } = await sb.from("app_releases").insert({ platform, version: version.trim(), status: status ?? "draft", release_notes: releaseNotes ?? null, download_url: downloadUrl ?? null, file_size_bytes: fileSizeBytes ?? null, checksum_sha256: checksumSha256 ?? null, min_supported_version: minSupportedVersion ?? null, published_at: status === "published" ? (/* @__PURE__ */ new Date()).toISOString() : null }).select().maybeSingle();
      if (error) throw error;
      const { error: auditError } = await sb.from("admin_audit_logs").insert({ admin_user_id: adminUserId, action: "create_release", target_table: "app_releases", target_id: data.id, after_value: { platform, version, status } });
      if (auditError) return json2({ success: true, release: data, auditWarning: true });
      return json2({ success: true, release: data });
    }
    if (req.method === "PUT") {
      const b = await req.json();
      const { id, ...patch } = b ?? {};
      if (typeof id !== "string") return errorResponse3("id is required", 400);
      const u = {};
      for (const k of ["platform", "version", "status", "release_notes", "download_url", "file_size_bytes", "checksum_sha256", "min_supported_version"]) if (k in patch) u[k] = patch[k];
      if ("platform" in u && u.platform !== "android") return errorResponse3("Only Android releases are supported", 400);
      if ("status" in u && !["draft", "staged", "published", "paused", "superseded"].includes(String(u.status))) return errorResponse3("Invalid status", 400);
      if ("download_url" in u && !validUrl(u.download_url)) return errorResponse3("download_url must be HTTPS", 400);
      if ("checksum_sha256" in u && u.checksum_sha256 != null && !/^[a-f0-9]{64}$/i.test(String(u.checksum_sha256))) return errorResponse3("Invalid checksum", 400);
      if (patch.status === "published" && !patch.published_at) u.published_at = (/* @__PURE__ */ new Date()).toISOString();
      u.updated_at = (/* @__PURE__ */ new Date()).toISOString();
      const { data, error } = await sb.from("app_releases").update(u).eq("id", id).select().maybeSingle();
      if (error) throw error;
      if (!data) return errorResponse3("Release not found", 404);
      const { error: auditError } = await sb.from("admin_audit_logs").insert({ admin_user_id: adminUserId, action: "update_release", target_table: "app_releases", target_id: id, after_value: data });
      if (auditError) return json2({ success: true, release: data, auditWarning: true });
      return json2({ success: true, release: data });
    }
    return errorResponse3("Method not allowed", 405);
  } catch {
    return errorResponse("Administrator release operation could not be completed", 500);
  }
});
