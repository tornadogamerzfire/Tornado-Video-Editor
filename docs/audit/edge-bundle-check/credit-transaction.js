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
  errorResponse: () => errorResponse2,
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
function errorResponse2(message, status = 400) {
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

// supabase/functions/credit-transaction/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS"
};
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { adminClient: adminClient2, requireAdmin: requireAdmin2, json: json2, errorResponse: errorResponse3, applyCreditTransaction: applyCreditTransaction2 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId: adminUserId } = await requireAdmin2(req, sb);
    const url = new URL(req.url);
    if (req.method === "GET") {
      const targetUserId = url.searchParams.get("user_id") ?? "";
      const requestedLimit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
      if (!UUID_RE.test(targetUserId)) return errorResponse3("A valid user_id is required", 400);
      const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, requestedLimit)) : 50;
      const { data, error } = await sb.from("credit_transactions").select("id, user_id, type, amount, balance_after, idempotency_key, description, created_at").eq("user_id", targetUserId).order("created_at", { ascending: false }).limit(limit);
      if (error) throw new Error("Unable to read credit transactions");
      return json2({ transactions: data ?? [] });
    }
    if (req.method === "POST") {
      let body;
      try {
        body = await req.json();
      } catch {
        return errorResponse3("Request body must be valid JSON", 400);
      }
      const { targetUserId, amount, type, idempotencyKey, description } = body ?? {};
      if (!UUID_RE.test(targetUserId ?? "")) return errorResponse3("A valid targetUserId is required", 400);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1e5) {
        return errorResponse3("amount must be a positive integer up to 100000", 400);
      }
      if (!["admin_grant", "refund"].includes(type)) return errorResponse3("type must be admin_grant or refund", 400);
      if (typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 200) {
        return errorResponse3("idempotencyKey must be 8 to 200 characters", 400);
      }
      if (description !== void 0 && (typeof description !== "string" || description.length > 500)) {
        return errorResponse3("description must be at most 500 characters", 400);
      }
      const result = await applyCreditTransaction2(sb, {
        userId: targetUserId,
        amount,
        type,
        idempotencyKey,
        description: description ?? `Admin ${type} by ${adminUserId}`
      });
      if (!result.success) {
        if (result.error === "credit_account_missing") return errorResponse3("No credit account for target user", 404);
        return errorResponse3("Credit transaction was not applied", 409);
      }
      if (!result.idempotent) {
        const { error: auditError } = await sb.from("admin_audit_logs").insert({
          admin_user_id: adminUserId,
          action: `${type}_credits`,
          target_table: "credit_accounts",
          after_value: { target_user_id: targetUserId, amount, balance_after: result.balanceAfter }
        });
        if (auditError) {
          return json2({ success: true, transactionId: result.transactionId, balanceAfter: result.balanceAfter, auditWarning: true }, 200);
        }
      }
      return json2({ success: true, idempotent: Boolean(result.idempotent), transactionId: result.transactionId, balanceAfter: result.balanceAfter });
    }
    return errorResponse3("Method not allowed", 405);
  } catch {
    return errorResponse("Credit transaction request could not be completed", 500);
  }
});
