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

// supabase/functions/rewarded-ad/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
var REWARD_CREDITS_PER_AD = 10;
var MAX_ADS_PER_DAY = 6;
var MAX_AD_CREDITS_PER_DAY = 60;
var MAX_PENDING_ATTEMPTS = 5;
var ATTEMPT_TTL_MINUTES = 30;
var PACIFIC_TZ = "America/Los_Angeles";
var localDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PACIFIC_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
var zonedDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PACIFIC_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});
function dateParts(formatter, date) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}
function pacificWallTimeToUtc(year, month, day, hour = 0) {
  const target = Date.UTC(year, month - 1, day, hour, 0, 0);
  let guess = target;
  for (let i = 0; i < 4; i += 1) {
    const parts = Object.fromEntries(zonedDateTimeFormatter.formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const observedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second)
    );
    guess += target - observedAsUtc;
  }
  return new Date(guess);
}
function getPacificDayBounds(now = /* @__PURE__ */ new Date()) {
  const local = dateParts(localDateFormatter, now);
  const start = pacificWallTimeToUtc(local.year, local.month, local.day, 0);
  const nextDay = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
  const end = pacificWallTimeToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), 0);
  return { start, end };
}
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { adminClient: adminClient2, requireAuth: requireAuth2, json: json2, errorResponse: errorResponse3 } = await Promise.resolve().then(() => (init_utils(), utils_exports));
    const sb = adminClient2();
    const { userId } = await requireAuth2(req, sb);
    if (req.method === "GET") {
      const { start, end } = getPacificDayBounds();
      const { data: txs, error } = await sb.from("credit_transactions").select("amount, created_at").eq("user_id", userId).eq("type", "reward_ad").gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
      if (error) throw new Error("Unable to read ad reward status");
      const { data: attempts, error: attemptsError } = await sb.from("rewarded_ad_attempts").select("id, status, created_at, expires_at").eq("user_id", userId).in("status", ["pending", "verified"]).order("created_at", { ascending: false }).limit(20);
      if (attemptsError) throw new Error("Unable to read ad attempts");
      const adsToday = (txs ?? []).length;
      const creditsEarnedToday = (txs ?? []).reduce((sum, t) => sum + t.amount, 0);
      const canWatchAd = adsToday < MAX_ADS_PER_DAY && creditsEarnedToday < MAX_AD_CREDITS_PER_DAY;
      return json2({
        adsToday,
        maxAdsPerDay: MAX_ADS_PER_DAY,
        creditsEarnedToday,
        maxAdCreditsPerDay: MAX_AD_CREDITS_PER_DAY,
        canWatchAd,
        rewardCreditsPerAd: REWARD_CREDITS_PER_AD,
        rewardVerificationConfigured: true,
        attempts: (attempts ?? []).map((a) => ({
          id: a.id,
          status: a.status,
          createdAt: a.created_at,
          expiresAt: a.expires_at
        }))
      });
    }
    if (req.method === "POST") {
      const { start, end } = getPacificDayBounds();
      const { data: txs, error } = await sb.from("credit_transactions").select("amount").eq("user_id", userId).eq("type", "reward_ad").gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
      if (error) throw new Error("Unable to read ad reward status");
      const adsToday = (txs ?? []).length;
      const creditsEarnedToday = (txs ?? []).reduce((sum, t) => sum + t.amount, 0);
      if (adsToday >= MAX_ADS_PER_DAY) {
        return errorResponse3("Daily rewarded-ad limit reached (6 per day).", 429);
      }
      if (creditsEarnedToday + REWARD_CREDITS_PER_AD > MAX_AD_CREDITS_PER_DAY) {
        return errorResponse3("Daily ad-earned credit limit reached (60 credits).", 429);
      }
      const { data: pending, error: pendingError } = await sb.from("rewarded_ad_attempts").select("id").eq("user_id", userId).eq("status", "pending").limit(MAX_PENDING_ATTEMPTS + 1);
      if (pendingError) throw new Error("Unable to check pending attempts");
      if ((pending ?? []).length >= MAX_PENDING_ATTEMPTS) {
        return errorResponse3("Too many pending ad attempts. Wait for verification or retry later.", 429);
      }
      const attemptKey = crypto.randomUUID();
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const expiresAt = new Date(Date.now() + ATTEMPT_TTL_MINUTES * 60 * 1e3).toISOString();
      const { data: attempt, error: insertError } = await sb.from("rewarded_ad_attempts").insert({
        user_id: userId,
        attempt_key: attemptKey,
        status: "pending",
        reward_amount: REWARD_CREDITS_PER_AD,
        reward_item: "credits",
        created_at: nowIso,
        expires_at: expiresAt
      }).select("id, attempt_key, expires_at").maybeSingle();
      if (insertError) throw new Error("Unable to create ad attempt");
      if (!attempt) throw new Error("Ad attempt was not created");
      return json2({
        success: true,
        attemptId: attempt.id,
        customData: attempt.attempt_key,
        expiresAt: attempt.expires_at,
        rewardCreditsPerAd: REWARD_CREDITS_PER_AD
      }, 201);
    }
    return errorResponse3("Method not allowed", 405);
  } catch {
    return errorResponse("Reward status request could not be completed", 500);
  }
});
