// Shared utilities for Tornado Video Editor Edge Functions.
// All secrets (service_role key, encryption key) come from Supabase Edge Function
// environment variables -- never from client code or the repository.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

// ---------------------------------------------------------------------------
// Environment configuration
// ---------------------------------------------------------------------------
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
// Server-side encryption key for user API keys. Must be 32 bytes for AES-256-GCM.
// Set via Supabase Edge Function secrets: supabase secrets set API_ENCRYPTION_KEY=<base64>
const API_ENCRYPTION_KEY_B64 = Deno.env.get('API_ENCRYPTION_KEY') ?? '';

// ---------------------------------------------------------------------------
// Admin-configured credit costs (mirrors ai_model_configs; admin sets these).
// These are defaults only; the admin panel is the source of truth.
// ---------------------------------------------------------------------------
export const DEFAULT_CREDIT_COSTS: Record<string, number> = {
  'gemini-3.8-flash': 3,
  'gemini-3.6-flash': 2,
  'gemini-3.5-flash-lite': 1,
  'gemini-3.8-flash-tts': 3,   // per 1000 input chars
  'gemini-3.8-flash-lite-tts': 2, // per 1000 input chars
};

// ---------------------------------------------------------------------------
// Supabase admin client (service role). Server-side only.
export function adminClient(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase server credentials not configured');
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ---------------------------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------------------------
export async function requireAuth(
  req: Request,
  sb: SupabaseClient
): Promise<{ userId: string; email?: string }> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }
  const token = authHeader.substring(7);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) {
    throw new Error('Authentication failed: ' + (error?.message ?? 'invalid token'));
  }
  const { data: profile, error: profileError } = await sb.from('profiles')
    .select('suspended').eq('id', data.user.id).maybeSingle();
  if (profileError || !profile) throw new Error('Account provisioning could not be verified');
  if (profile.suspended) throw new Error('Account is suspended');
  return { userId: data.user.id, email: data.user.email };
}

export async function requireAdmin(
  req: Request,
  sb: SupabaseClient
): Promise<{ userId: string; email?: string }> {
  const user = await requireAuth(req, sb);
  // This client uses the service-role key server-side, so the lookup is not
  // truncated by admin_roles RLS. Never trust a role supplied by the caller.
  const { data, error } = await sb
    .from('admin_roles')
    .select('role')
    .eq('user_id', user.userId)
    .maybeSingle();
  if (error || !data || !['admin', 'super_admin'].includes(data.role)) {
    throw new Error('Administrator authorization required');
  }
  return user;
}

// ---------------------------------------------------------------------------
// Encryption for user API keys (AES-256-GCM). Key held server-side only.
function encryptionKeyBytes(): Uint8Array {
  if (!API_ENCRYPTION_KEY_B64) {
    throw new Error('Server encryption key not configured');
  }
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(API_ENCRYPTION_KEY_B64), (c) => c.charCodeAt(0));
  } catch {
    throw new Error('Server encryption key must be valid base64');
  }
  if (bytes.byteLength !== 32) {
    throw new Error('Server encryption key must decode to exactly 32 bytes');
  }
  return bytes;
}

export async function encryptKey(plaintext: string): Promise<{ ciphertextB64: string; ivB64: string }> {
  const keyBytes = encryptionKeyBytes();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyMaterial, encoded);
  return {
    ciphertextB64: btoa(String.fromCharCode(...new Uint8Array(ciphertext))),
    ivB64: btoa(String.fromCharCode(...iv)),
  };
}

export async function decryptKey(ciphertextB64: string, ivB64: string): Promise<string> {
  const keyBytes = encryptionKeyBytes();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const ciphertext = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0));
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, keyMaterial, ciphertext);
  return new TextDecoder().decode(plaintext);
}

export function maskKey(key: string): string {
  if (!key || key.length < 8) return '****';
  return key.slice(0, 4) + '****' + key.slice(-4);
}

// ---------------------------------------------------------------------------
// JSON response helpers
// ---------------------------------------------------------------------------
const RESPONSE_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: RESPONSE_CORS_HEADERS,
  });
}

export function errorResponse(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export function adminErrorResponse(error: unknown, fallbackMessage: string): Response {
  const message = error instanceof Error ? error.message : '';
  if (
    message === 'Missing or invalid Authorization header' ||
    message === 'Authentication failed' ||
    message.startsWith('Authentication failed:')
  ) {
    return errorResponse('Authentication failed', 401);
  }
  if (
    message === 'Account is suspended' ||
    message === 'Account unavailable' ||
    message === 'Administrator authorization required'
  ) {
    return errorResponse(message, 403);
  }
  return errorResponse(fallbackMessage, 500);
}

export type CreditMutationResult = {
  success: boolean;
  idempotent?: boolean;
  error?: 'credit_account_missing' | 'insufficient_credits';
  transactionId?: string;
  amount?: number;
  balanceAfter?: number;
};

export async function applyCreditTransaction(
  sb: SupabaseClient,
  input: { userId: string; amount: number; type: string; idempotencyKey: string; description?: string }
): Promise<CreditMutationResult> {
  const { data, error } = await sb.rpc('apply_credit_transaction', {
    p_user_id: input.userId,
    p_amount: input.amount,
    p_type: input.type,
    p_idempotency_key: input.idempotencyKey,
    p_description: input.description ?? null,
  });
  if (error) {
    // Avoid propagating database internals or secret-related data to clients.
    throw new Error('Atomic credit transaction failed');
  }
  if (!data || typeof data !== 'object' || typeof data.success !== 'boolean') {
    throw new Error('Credit transaction returned an invalid response');
  }
  return data as CreditMutationResult;
}

// ---------------------------------------------------------------------------
// Credit cost lookup
// ---------------------------------------------------------------------------
export function creditCostFor(modelId: string, capability: 'text' | 'tts' = 'text'): number {
  return DEFAULT_CREDIT_COSTS[modelId] ?? (capability === 'tts' ? 2 : 1);
}

// Voiceover: credits per 1000 input characters, rounded up, minimum 1.
export function voiceoverCredits(chars: number, ratePer1000: number): number {
  if (chars <= 0) return 0;
  return Math.max(1, Math.ceil((chars / 1000) * ratePer1000));
}
