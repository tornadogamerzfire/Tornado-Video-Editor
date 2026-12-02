var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// supabase/functions/_shared/ssv.ts
var ssv_exports = {};
__export(ssv_exports, {
  ADMOB_KEY_CACHE_TTL_MS: () => ADMOB_KEY_CACHE_TTL_MS,
  ADMOB_VERIFIER_KEYS_URL: () => ADMOB_VERIFIER_KEYS_URL,
  buildVerificationMessage: () => buildVerificationMessage,
  clearVerifyingKeyCache: () => clearVerifyingKeyCache,
  getVerifyingPublicKeys: () => getVerifyingPublicKeys,
  validateSsvCallbackFields: () => validateSsvCallbackFields,
  verifySsvSignature: () => verifySsvSignature
});
async function getVerifyingPublicKeys(fetchImpl = fetch, now = Date.now()) {
  if (keyCache && now - keyCache.fetchedAt < ADMOB_KEY_CACHE_TTL_MS) {
    return keyCache.keys;
  }
  const response = await fetchImpl(ADMOB_VERIFIER_KEYS_URL, {
    headers: { Accept: "application/json" }
  });
  if (!response.ok) {
    if (keyCache) return keyCache.keys;
    throw new Error("Failed to fetch AdMob verification public keys");
  }
  const payload = await response.json();
  const keys = /* @__PURE__ */ new Map();
  for (const entry of payload.keys ?? []) {
    if (entry.keyId === void 0 || entry.keyId === null) continue;
    const keyId = String(entry.keyId);
    let der;
    try {
      if (entry.base64) {
        der = Uint8Array.from(atob(entry.base64), (c) => c.charCodeAt(0));
      } else if (entry.pem) {
        const b64 = entry.pem.replace(/-----BEGIN PUBLIC KEY-----/g, "").replace(/-----END PUBLIC KEY-----/g, "").replace(/\s+/g, "");
        der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      } else {
        continue;
      }
    } catch {
      continue;
    }
    try {
      const cryptoKey = await crypto.subtle.importKey(
        "spki",
        der.buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      keys.set(keyId, cryptoKey);
    } catch {
    }
  }
  if (keys.size === 0) {
    throw new Error("No usable AdMob verification public keys were found");
  }
  keyCache = { fetchedAt: now, keys };
  return keys;
}
function clearVerifyingKeyCache() {
  keyCache = null;
}
function buildVerificationMessage(rawQuery) {
  if (!rawQuery) return "";
  const parts = rawQuery.split("&").filter((p) => {
    const name = p.split("=")[0] ?? "";
    return name !== "signature" && name !== "key_id";
  });
  return parts.join("&");
}
function b64ToBytes(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
function derSignatureToRaw(der) {
  let i = 0;
  const readLen = () => {
    let len = der[i++];
    if ((len & 128) !== 0) {
      const n = len & 127;
      len = 0;
      for (let k = 0; k < n; k++) len = len << 8 | der[i++];
    }
    return len;
  };
  if (der[i++] !== 48) throw new Error("Invalid DER signature: missing sequence");
  readLen();
  const parts = [];
  for (let n = 0; n < 2; n++) {
    if (der[i++] !== 2) throw new Error("Invalid DER signature: missing integer tag");
    const len = readLen();
    const start = i;
    i += len;
    let hex2 = "";
    for (let k = start; k < i; k++) hex2 += der[k].toString(16).padStart(2, "0");
    parts.push(hex2.padStart(64, "0").slice(-64));
  }
  const raw = new Uint8Array(64);
  const hex = parts[0] + parts[1];
  for (let k = 0; k < 64; k++) raw[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16);
  return raw;
}
async function verifySsvSignature(rawQuery, fetchImpl = fetch, now = Date.now()) {
  const params = new URLSearchParams(rawQuery);
  const signature = params.get("signature") ?? "";
  const keyId = params.get("key_id") ?? "";
  if (!signature || !keyId) {
    return { ok: false, error: "missing signature or key_id" };
  }
  let keys;
  try {
    keys = await getVerifyingPublicKeys(fetchImpl, now);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "key fetch failed" };
  }
  const cryptoKey = keys.get(keyId);
  if (!cryptoKey) {
    return { ok: false, error: `no verifying key for key_id ${keyId}` };
  }
  const message = buildVerificationMessage(rawQuery);
  if (!message) {
    return { ok: false, error: "empty verification message" };
  }
  let der;
  try {
    der = b64ToBytes(decodeURIComponent(signature));
  } catch {
    return { ok: false, error: "signature is not valid base64" };
  }
  let raw;
  try {
    raw = derSignatureToRaw(der);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "invalid signature encoding" };
  }
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    raw.buffer,
    new TextEncoder().encode(message).buffer
  );
  return valid ? { ok: true, keyId, signature } : { ok: false, error: "signature verification failed", keyId };
}
function validateSsvCallbackFields(params, expectedAdUnitIds, expectedRewardAmount = 10, expectedRewardItem = "credits", now = Date.now()) {
  const adUnit = params.get("ad_unit") ?? "";
  const rewardAmount = params.get("reward_amount") ?? "";
  const rewardItem = params.get("reward_item") ?? "";
  const transactionId = params.get("transaction_id") ?? "";
  const timestampRaw = params.get("timestamp") ?? "";
  const customData = params.get("custom_data") ?? "";
  const adNetwork = params.get("ad_network") ?? "";
  if (!adUnit) return { ok: false, error: "missing ad_unit" };
  if (!expectedAdUnitIds.includes(adUnit)) return { ok: false, error: `unexpected ad_unit ${adUnit}` };
  if (rewardAmount !== String(expectedRewardAmount)) return { ok: false, error: `unexpected reward_amount ${rewardAmount}` };
  if (rewardItem !== expectedRewardItem) return { ok: false, error: `unexpected reward_item ${rewardItem}` };
  if (!/^[0-9a-fA-F]{8,64}$/.test(transactionId)) return { ok: false, error: "invalid transaction_id" };
  const timestampMs = Number(timestampRaw);
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return { ok: false, error: "invalid timestamp" };
  const skewMs = Math.abs(now - timestampMs);
  if (skewMs > 10 * 60 * 1e3) return { ok: false, error: "timestamp too far from now (replay window)" };
  if (!customData || customData.length > 128) return { ok: false, error: "invalid custom_data" };
  return {
    ok: true,
    adUnit,
    rewardAmount: expectedRewardAmount,
    rewardItem: expectedRewardItem,
    transactionId,
    timestampMs: Number(timestampMs),
    customData,
    adNetwork
  };
}
var ADMOB_VERIFIER_KEYS_URL, ADMOB_KEY_CACHE_TTL_MS, keyCache;
var init_ssv = __esm({
  "supabase/functions/_shared/ssv.ts"() {
    ADMOB_VERIFIER_KEYS_URL = "https://gstatic.com/admob/reward/verifier-keys.json";
    ADMOB_KEY_CACHE_TTL_MS = 24 * 60 * 60 * 1e3;
    keyCache = null;
  }
});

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

// supabase/functions/admob-ssv-callback/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var EXPECTED_AD_UNIT_IDS = ["1303589672", "ca-app-pub-2799689918348394/1303589672"];
var REWARD_AMOUNT = 10;
var REWARD_ITEM = "credits";
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store"
};
function json2(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
  });
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") {
    return json2({ error: "Method not allowed" }, 405);
  }
  const url = new URL(req.url);
  const rawQuery = url.search.replace(/^\?/, "");
  const params = url.searchParams;
  try {
    const { verifySsvSignature: verifySsvSignature2, validateSsvCallbackFields: validateSsvCallbackFields2 } = await Promise.resolve().then(() => (init_ssv(), ssv_exports));
    const fields = validateSsvCallbackFields2(params, EXPECTED_AD_UNIT_IDS, REWARD_AMOUNT, REWARD_ITEM);
    if (!fields.ok) {
      return json2({ success: false, reason: fields.error }, 400);
    }
    const verified = await verifySsvSignature2(rawQuery);
    if (!verified.ok) {
      return json2({ success: false, reason: verified.error }, 400);
    }
    const { adminClient: adminClient2, json: serverJson, errorResponse: errorResponse3 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { data: attempt, error: attemptError } = await sb.from("rewarded_ad_attempts").select("id, user_id, status, expires_at, ssv_transaction_id").eq("attempt_key", fields.customData).maybeSingle();
    if (attemptError) throw new Error("Unable to read ad attempt");
    if (!attempt) {
      return json2({ success: false, reason: "unknown attempt" }, 400);
    }
    if (attempt.status === "verified") {
      return json2({ success: true, idempotent: true });
    }
    if (attempt.ssv_transaction_id && attempt.ssv_transaction_id !== fields.transactionId) {
      return json2({ success: false, reason: "attempt already used by another transaction" }, 409);
    }
    if (attempt.status !== "pending") {
      return json2({ success: false, reason: "attempt is not pending" }, 409);
    }
    if (new Date(attempt.expires_at).getTime() < Date.now()) {
      return serverJson({ success: false, reason: "attempt expired" }, 410);
    }
    const idempotencyKey = `admob-ssv:${fields.transactionId}`;
    const { data: grant, error: grantError } = await sb.rpc("apply_rewarded_ad_credit", {
      p_user_id: attempt.user_id,
      p_amount: REWARD_AMOUNT,
      p_idempotency_key: idempotencyKey,
      p_description: `Rewarded ad verified via AdMob SSV (${fields.transactionId})`
    });
    if (grantError) {
      if (String(grantError.code) === "23505") {
        return json2({ success: true, idempotent: true });
      }
      throw new Error("Rewarded-ad credit grant failed");
    }
    if (!grant || typeof grant.success !== "boolean" || !grant.success) {
      const reason = typeof grant?.error === "string" ? grant.error : "grant_failed";
      return json2({ success: false, reason }, 200);
    }
    const { error: updateError } = await sb.from("rewarded_ad_attempts").update({
      status: "verified",
      ssv_transaction_id: fields.transactionId,
      ad_unit_id: fields.adUnit,
      verified_at: (/* @__PURE__ */ new Date()).toISOString()
    }).eq("id", attempt.id).eq("status", "pending");
    if (updateError) {
      return json2({ success: true, auditWarning: true, balanceAfter: grant.balanceAfter ?? null });
    }
    return json2({ success: true, balanceAfter: grant.balanceAfter ?? null });
  } catch {
    return errorResponse("Ad verification request could not be completed", 500);
  }
});
