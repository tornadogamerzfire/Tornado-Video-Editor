// AdMob rewarded-ad Server-Side Verification (SSV) verification.
//
// Implements the verification procedure from Google's official documentation:
// https://developers.google.com/admob/android/ssv
//
// - Public keys are fetched from Google's key server and cached for at most
//   24 hours (Google rotates keys periodically).
// - The signed "message" is the raw query string with the `signature` and
//   `key_id` parameters removed, byte-for-byte as received (Google signs the
//   exact query content it sends; do not re-sort or decode it).
// - Signatures are ECDSA over P-256 with SHA-256, DER-encoded (as produced by
//   Google/Tink). WebCrypto expects raw r||s, so DER is converted.
//
// This module intentionally has no Supabase-specific code; it is pure crypto
// and can be unit-tested outside of Deno.

export const ADMOB_VERIFIER_KEYS_URL = 'https://gstatic.com/admob/reward/verifier-keys.json';
export const ADMOB_KEY_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // Google recommends <= 24h

export interface AdmobSsvParams {
  adNetwork?: string;
  adUnit?: string;
  customData?: string;
  rewardAmount?: string;
  rewardItem?: string;
  timestamp?: string;
  transactionId?: string;
  userId?: string;
  keyId?: string;
  signature?: string;
  rawQuery?: string;
}

interface CachedKeys {
  fetchedAt: number;
  keys: Map<string, CryptoKey>;
}

let keyCache: CachedKeys | null = null;

/**
 * Fetch and parse Google's AdMob SSV public keys.
 * Keys are cached for at most 24 hours; a fetch failure while a valid cache
 * exists keeps the previous keys (rotation grace). Keys older than 24h are
 * always refreshed.
 */
export async function getVerifyingPublicKeys(
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
): Promise<Map<string, CryptoKey>> {
  if (keyCache && now - keyCache.fetchedAt < ADMOB_KEY_CACHE_TTL_MS) {
    return keyCache.keys;
  }
  const response = await fetchImpl(ADMOB_VERIFIER_KEYS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    // If we have a cache (even slightly stale), keep it to avoid a hard outage
    // during key rotation fetch problems.
    if (keyCache) return keyCache.keys;
    throw new Error('Failed to fetch AdMob verification public keys');
  }
  const payload = (await response.json()) as { keys?: Array<{ keyId?: number | string; base64?: string; pem?: string }> };
  const keys = new Map<string, CryptoKey>();
  for (const entry of payload.keys ?? []) {
    if (entry.keyId === undefined || entry.keyId === null) continue;
    const keyId = String(entry.keyId);
    let der: Uint8Array;
    try {
      if (entry.base64) {
        der = Uint8Array.from(atob(entry.base64), (c) => c.charCodeAt(0));
      } else if (entry.pem) {
        const b64 = entry.pem
          .replace(/-----BEGIN PUBLIC KEY-----/g, '')
          .replace(/-----END PUBLIC KEY-----/g, '')
          .replace(/\s+/g, '');
        der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      } else {
        continue;
      }
    } catch {
      continue;
    }
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'spki',
        der.buffer as ArrayBuffer,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      );
      keys.set(keyId, cryptoKey);
    } catch {
      // skip unsupported key encodings
    }
  }
  if (keys.size === 0) {
    throw new Error('No usable AdMob verification public keys were found');
  }
  keyCache = { fetchedAt: now, keys };
  return keys;
}

/** Clear the cached keys (used by tests and rotation refreshes). */
export function clearVerifyingKeyCache(): void {
  keyCache = null;
}

/**
 * Build the exact signed message from the raw callback query string.
 * Google always appends `signature` and `key_id` last; the signed content is
 * everything before them. We drop any param named signature/key_id from the
 * raw query and keep the remaining bytes untouched.
 */
export function buildVerificationMessage(rawQuery: string): string {
  if (!rawQuery) return '';
  const parts = rawQuery.split('&').filter((p) => {
    const name = p.split('=')[0] ?? '';
    return name !== 'signature' && name !== 'key_id';
  });
  return parts.join('&');
}

/** Base64 → bytes. URL-decoded by the caller when needed. */
function b64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Convert a DER-encoded ECDSA signature (SEQUENCE of two INTEGERs) to raw r||s. */
function derSignatureToRaw(der: Uint8Array): Uint8Array {
  let i = 0;
  const readLen = (): number => {
    let len = der[i++];
    if ((len & 0x80) !== 0) {
      const n = len & 0x7f;
      len = 0;
      for (let k = 0; k < n; k++) len = (len << 8) | der[i++];
    }
    return len;
  };
  if (der[i++] !== 0x30) throw new Error('Invalid DER signature: missing sequence');
  readLen(); // sequence length
  const parts: string[] = [];
  for (let n = 0; n < 2; n++) {
    if (der[i++] !== 0x02) throw new Error('Invalid DER signature: missing integer tag');
    const len = readLen();
    const start = i;
    i += len;
    let hex = '';
    for (let k = start; k < i; k++) hex += der[k].toString(16).padStart(2, '0');
    // Unsigned big-endian integer → left-pad to 32 bytes (64 hex chars).
    parts.push(hex.padStart(64, '0').slice(-64));
  }
  const raw = new Uint8Array(64);
  const hex = parts[0] + parts[1];
  for (let k = 0; k < 64; k++) raw[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16);
  return raw;
}

/**
 * Verify an AdMob SSV callback signature.
 * `rawQuery` is the full query string (after '?') exactly as received.
 */
export async function verifySsvSignature(
  rawQuery: string,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
): Promise<{ ok: boolean; error?: string; keyId?: string; signature?: string }> {
  const params = new URLSearchParams(rawQuery);
  const signature = params.get('signature') ?? '';
  const keyId = params.get('key_id') ?? '';
  if (!signature || !keyId) {
    return { ok: false, error: 'missing signature or key_id' };
  }
  let keys: Map<string, CryptoKey>;
  try {
    keys = await getVerifyingPublicKeys(fetchImpl, now);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'key fetch failed' };
  }
  const cryptoKey = keys.get(keyId);
  if (!cryptoKey) {
    return { ok: false, error: `no verifying key for key_id ${keyId}` };
  }
  const message = buildVerificationMessage(rawQuery);
  if (!message) {
    return { ok: false, error: 'empty verification message' };
  }
  let der: Uint8Array;
  try {
    der = b64ToBytes(decodeURIComponent(signature));
  } catch {
    return { ok: false, error: 'signature is not valid base64' };
  }
  let raw: Uint8Array;
  try {
    raw = derSignatureToRaw(der);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'invalid signature encoding' };
  }
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    raw.buffer as ArrayBuffer,
    new TextEncoder().encode(message).buffer as ArrayBuffer,
  );
  return valid
    ? { ok: true, keyId, signature }
    : { ok: false, error: 'signature verification failed', keyId };
}

/**
 * Validate the SSV callback fields against the product configuration.
 * Returns a normalized result; does NOT grant credits.
 */
export function validateSsvCallbackFields(
  params: URLSearchParams,
  expectedAdUnitIds: string[],
  expectedRewardAmount = 10,
  expectedRewardItem = 'credits',
  now = Date.now(),
): { ok: boolean; error?: string; adUnit?: string; rewardAmount?: number; rewardItem?: string; transactionId?: string; timestampMs?: number; customData?: string; adNetwork?: string } {
  const adUnit = params.get('ad_unit') ?? '';
  const rewardAmount = params.get('reward_amount') ?? '';
  const rewardItem = params.get('reward_item') ?? '';
  const transactionId = params.get('transaction_id') ?? '';
  const timestampRaw = params.get('timestamp') ?? '';
  const customData = params.get('custom_data') ?? '';
  const adNetwork = params.get('ad_network') ?? '';

  if (!adUnit) return { ok: false, error: 'missing ad_unit' };
  if (!expectedAdUnitIds.includes(adUnit)) return { ok: false, error: `unexpected ad_unit ${adUnit}` };
  if (rewardAmount !== String(expectedRewardAmount)) return { ok: false, error: `unexpected reward_amount ${rewardAmount}` };
  if (rewardItem !== expectedRewardItem) return { ok: false, error: `unexpected reward_item ${rewardItem}` };
  if (!/^[0-9a-fA-F]{8,64}$/.test(transactionId)) return { ok: false, error: 'invalid transaction_id' };
  const timestampMs = Number(timestampRaw);
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return { ok: false, error: 'invalid timestamp' };
  const skewMs = Math.abs(now - timestampMs);
  if (skewMs > 10 * 60 * 1000) return { ok: false, error: 'timestamp too far from now (replay window)' };
  if (!customData || customData.length > 128) return { ok: false, error: 'invalid custom_data' };

  return {
    ok: true,
    adUnit,
    rewardAmount: expectedRewardAmount,
    rewardItem: expectedRewardItem,
    transactionId,
    timestampMs: Number(timestampMs),
    customData,
    adNetwork,
  };
}
