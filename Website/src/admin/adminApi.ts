import { getSupabaseClient } from '@/lib/supabaseClient';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');
const functionsOverride = import.meta.env.VITE_FUNCTIONS_BASE_URL;
const FUNCTIONS_BASE = ((functionsOverride && functionsOverride !== 'REPLACE_LOCALLY') ? functionsOverride : SUPABASE_URL).replace(/\/+$/, '');
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

async function functionRequest<T>(functionName: string, init: RequestInit = {}): Promise<T> {
  const sb = getSupabaseClient();
  if (!sb || !FUNCTIONS_BASE) throw new Error('Supabase is not configured');
  const { data: { session } } = await sb.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in to continue');
  if (!PUBLISHABLE_KEY || PUBLISHABLE_KEY === 'REPLACE_LOCALLY') {
    throw new Error('Supabase publishable key is not configured');
  }

  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('Authorization', `Bearer ${session.access_token}`);
  headers.set('apikey', PUBLISHABLE_KEY);
  const response = await fetch(`${FUNCTIONS_BASE}/functions/v1/${functionName}`, { ...init, headers });
  if (!response.ok) {
    let detail = '';
    try {
      const err = await response.json();
      detail = typeof err.error === 'string' ? err.error : typeof err.message === 'string' ? err.message : '';
    } catch {
      detail = response.statusText;
    }
    throw new Error(detail || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

type RowsResult<T> = { data: T[]; error: null; count?: number | null };

/* All administrator reads run through server-authorized Edge Functions.
   Direct client queries were incomplete under RLS and could silently misreport counts. */
export async function fetchAdminStats() {
  return functionRequest<{
    totalAccounts: number;
    totalDevices: number;
    recentReleases: any[];
    announcements: any[];
    models: any[];
  }>('admin-dashboard', { method: 'GET' });
}

export async function fetchUsers(page = 0, pageSize = 20, search?: string): Promise<RowsResult<any>> {
  const params = new URLSearchParams({ page: String(Math.max(0, page)), limit: String(Math.min(100, Math.max(1, pageSize))) });
  if (search?.trim()) params.set('search', search.trim().slice(0, 120));
  const result = await functionRequest<{ users: any[]; total: number }>(`admin-users?${params.toString()}`, { method: 'GET' });
  return { data: result.users ?? [], count: result.total ?? 0, error: null };
}

export async function fetchModels(): Promise<RowsResult<any>> {
  const result = await functionRequest<{ models: any[] }>('admin-models', { method: 'GET' });
  return { data: result.models ?? [], error: null };
}

export async function fetchReleases(): Promise<RowsResult<any>> {
  const result = await functionRequest<{ releases: any[] }>('admin-releases', { method: 'GET' });
  return { data: result.releases ?? [], error: null };
}

export async function fetchAnnouncements(): Promise<RowsResult<any>> {
  const result = await functionRequest<{ announcements: any[] }>('admin-announcements', { method: 'GET' });
  return { data: result.announcements ?? [], error: null };
}

export async function fetchAuditLogs(page = 0, pageSize = 50, action?: string): Promise<RowsResult<any>> {
  const params = new URLSearchParams({ page: String(Math.max(0, page)), limit: String(Math.min(100, Math.max(1, pageSize))) });
  if (action?.trim()) params.set('action', action.trim().slice(0, 120));
  const result = await functionRequest<{ logs: any[]; total: number }>(`admin-audit-logs?${params.toString()}`, { method: 'GET' });
  return { data: result.logs ?? [], count: result.total ?? 0, error: null };
}

/* Privileged writes. Each Edge Function validates the session and admin role. */
export async function updateModel(modelId: string, patch: Record<string, unknown>) {
  return functionRequest('admin-models', { method: 'PUT', body: JSON.stringify({ id: modelId, ...patch }) });
}
export async function createModel(model: Record<string, unknown>) {
  return functionRequest('admin-models', { method: 'POST', body: JSON.stringify(model) });
}
export async function suspendUser(userId: string, suspend: boolean) {
  return functionRequest('admin-users', { method: 'POST', body: JSON.stringify({ targetUserId: userId, suspend }) });
}
export async function publishRelease(release: Record<string, unknown>) {
  return functionRequest('admin-releases', { method: 'POST', body: JSON.stringify(release) });
}
export async function updateRelease(id: string, patch: Record<string, unknown>) {
  return functionRequest('admin-releases', { method: 'PUT', body: JSON.stringify({ id, ...patch }) });
}
export async function createAnnouncement(announcement: Record<string, unknown>) {
  return functionRequest('admin-announcements', { method: 'POST', body: JSON.stringify(announcement) });
}
export async function updateAnnouncement(id: string, patch: Record<string, unknown>) {
  return functionRequest('admin-announcements', { method: 'PUT', body: JSON.stringify({ id, ...patch }) });
}

/* API-key operations only expose masked metadata; encrypted keys stay server-side. */
export async function saveApiKey(provider: string, apiKey: string) {
  return functionRequest<{ success: boolean; key_prefix: string }>('user-api-key', {
    method: 'POST', body: JSON.stringify({ provider, apiKey }),
  });
}
export async function deleteApiKey() {
  return functionRequest<{ success: boolean }>('user-api-key', { method: 'DELETE' });
}
export async function getApiKeyStatus() {
  const result = await functionRequest<{ hasKey: boolean; key: any }>('user-api-key', { method: 'GET' });
  return result.key;
}

/* User-scoped reads protected by RLS. */
export async function getCreditBalance() {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.from('credit_accounts').select('balance').maybeSingle();
  if (error) throw error;
  return data?.balance ?? 0;
}
export async function getCreditTransactions(limit = 50) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.from('credit_transactions').select('*').order('created_at', { ascending: false }).limit(Math.min(100, Math.max(1, limit)));
  if (error) throw error;
  return data ?? [];
}

export async function getAdStatus() {
  return functionRequest<{
    adsToday: number; maxAdsPerDay: number; creditsEarnedToday: number;
    maxAdCreditsPerDay: number; canWatchAd: boolean; rewardCreditsPerAd: number;
    rewardVerificationConfigured: boolean; reason?: string;
  }>('rewarded-ad', { method: 'GET' });
}
export async function grantAdReward(adEventId: string, rewardSignature: string, platform: string) {
  return functionRequest<{ success: boolean; creditsGranted: number; balanceAfter: number }>('rewarded-ad', {
    method: 'POST', body: JSON.stringify({ adEventId, rewardSignature, platform }),
  });
}

export async function geminiRequest(payload: {
  modelId: string;
  capability?: 'text' | 'tts';
  prompt: string;
  idempotencyKey: string;
  voice?: string;
  style?: string;
}) {
  return functionRequest<any>('gemini-request', { method: 'POST', body: JSON.stringify(payload) });
}
