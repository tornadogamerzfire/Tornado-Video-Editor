import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAdminStats, FunctionRequestError } from '@/admin/adminApi';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  signOut: vi.fn(),
  client: { auth: {} as Record<string, unknown> },
}));
mocks.client.auth = {
  getSession: mocks.getSession,
  refreshSession: mocks.refreshSession,
  signOut: mocks.signOut,
};

vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseClient: () => mocks.client,
}));

const originalSession = {
  access_token: 'expired-access-token',
  user: { id: 'user-id' },
};

function response(status: number, body: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    statusText: status === 401 ? 'Unauthorized' : status === 403 ? 'Forbidden' : 'Internal Server Error',
    json: async () => body,
  };
}

describe('admin function requests', () => {
  beforeEach(() => {
    mocks.getSession.mockResolvedValue({ data: { session: originalSession }, error: null });
    mocks.refreshSession.mockReset();
    mocks.signOut.mockReset().mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the current access token and configured API key to the function endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, {
      totalAccounts: 3,
      totalDevices: 2,
      recentReleases: [],
      announcements: [],
      models: [],
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAdminStats()).resolves.toMatchObject({ totalAccounts: 3 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/functions/v1/admin-dashboard');
    expect(init.method).toBe('GET');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer expired-access-token');
    expect(new Headers(init.headers).get('apikey')).toBeTruthy();
  });

  it.each([403, 429, 500])('preserves HTTP %i so authorization failures are not confused with service failures', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(status, { error: 'Backend response' })));

    await expect(fetchAdminStats()).rejects.toMatchObject({
      name: 'FunctionRequestError',
      status,
      functionName: 'admin-dashboard',
      message: 'Backend response',
    });
  });

  it('refreshes once and retries a function request rejected with an expired access token', async () => {
    mocks.refreshSession.mockResolvedValue({
      data: { session: { ...originalSession, access_token: 'refreshed-access-token' } },
      error: null,
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(401, { message: 'Expired token' }))
      .mockResolvedValueOnce(response(200, {
        totalAccounts: 3,
        totalDevices: 2,
        recentReleases: [],
        announcements: [],
        models: [],
      }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAdminStats()).resolves.toMatchObject({ totalAccounts: 3 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get('Authorization')).toBe('Bearer refreshed-access-token');
    expect(mocks.refreshSession).toHaveBeenCalledOnce();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it('clears local auth state when a 401 cannot be recovered by refreshing the session', async () => {
    mocks.refreshSession.mockResolvedValue({ data: { session: null }, error: new Error('Refresh failed') });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(401, { message: 'Expired token' })));

    await expect(fetchAdminStats()).rejects.toBeInstanceOf(FunctionRequestError);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
