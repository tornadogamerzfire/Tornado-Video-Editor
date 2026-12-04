import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '@/hooks/AuthProvider';
import { useAuth } from '@/hooks/useAuth';

const mocks = vi.hoisted(() => {
  const profileQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  };
  const auth = {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    signUp: vi.fn(),
  };
  const supabase = {
    auth,
    from: vi.fn(),
  };
  const adminApi = {
    fetchAdminStats: vi.fn(),
    FunctionRequestError: class FunctionRequestError extends Error {
      constructor(message: string, readonly status: number) {
        super(message);
      }
    },
  };
  return { profileQuery, auth, supabase, adminApi };
});

vi.mock('@/admin/adminApi', () => mocks.adminApi);
vi.mock('@/lib/supabaseClient', () => ({
  getSupabaseClient: () => mocks.supabase,
  isSupabaseConfigured: () => true,
}));

function AuthState() {
  const auth = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(auth.loading)}</span>
      <span data-testid="authorization">{auth.authorization}</span>
      <span data-testid="user">{auth.user?.email ?? 'signed out'}</span>
      <span data-testid="authorization-error">{auth.authorizationError ?? ''}</span>
      <button onClick={() => void auth.signInWithPassword('admin@example.test', 'password')}>Sign in</button>
    </div>
  );
}

const session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4_000_000_000,
  user: { id: 'user-id', email: 'admin@example.test', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
};

function configureAuthorization(role: boolean, suspended = false) {
  mocks.profileQuery.select.mockReturnValue(mocks.profileQuery);
  mocks.profileQuery.eq.mockReturnValue(mocks.profileQuery);
  mocks.profileQuery.maybeSingle.mockResolvedValue({
    data: { suspended },
    error: null,
  });
  mocks.supabase.from.mockReturnValue(mocks.profileQuery);
  if (role) mocks.adminApi.fetchAdminStats.mockResolvedValue({});
  else mocks.adminApi.fetchAdminStats.mockRejectedValue(new mocks.adminApi.FunctionRequestError('Administrator required', 403));
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    configureAuthorization(true);
  });

  it('restores a saved session and waits for the server role check before marking it authorized', async () => {
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    mocks.adminApi.fetchAdminStats.mockResolvedValue({});
    render(<AuthProvider><AuthState /></AuthProvider>);

    expect(await screen.findByTestId('authorization')).toHaveTextContent('admin');
    expect(screen.getByTestId('user')).toHaveTextContent('admin@example.test');
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
    expect(mocks.adminApi.fetchAdminStats).toHaveBeenCalledOnce();
  });

  it('keeps an authenticated session unresolved on authorization-service failure', async () => {
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    mocks.adminApi.fetchAdminStats.mockRejectedValue(new mocks.adminApi.FunctionRequestError('network unavailable', 0));
    render(<AuthProvider><AuthState /></AuthProvider>);

    expect(await screen.findByTestId('authorization')).toHaveTextContent('error');
    expect(screen.getByTestId('user')).toHaveTextContent('admin@example.test');
    expect(screen.getByTestId('authorization-error')).toHaveTextContent('network unavailable');
  });

  it('resolves a normal user only from an explicit administrator denial response', async () => {
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    mocks.adminApi.fetchAdminStats.mockRejectedValue(
      new mocks.adminApi.FunctionRequestError('Administrator authorization required', 403),
    );
    render(<AuthProvider><AuthState /></AuthProvider>);

    expect(await screen.findByTestId('authorization')).toHaveTextContent('user');
  });

  it('does not treat a generic HTTP 403 as proof that the account is a normal user', async () => {
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    mocks.adminApi.fetchAdminStats.mockRejectedValue(
      new mocks.adminApi.FunctionRequestError('Authorization could not be verified', 403),
    );
    render(<AuthProvider><AuthState /></AuthProvider>);

    expect(await screen.findByTestId('authorization')).toHaveTextContent('error');
    expect(screen.getByTestId('user')).toHaveTextContent('admin@example.test');
  });

  it('blocks suspended accounts before assigning a normal or administrator role', async () => {
    configureAuthorization(false, true);
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    render(<AuthProvider><AuthState /></AuthProvider>);

    expect(await screen.findByTestId('authorization')).toHaveTextContent('suspended');
  });

  it('sets the session and resolves role after successful password authentication', async () => {
    mocks.auth.signInWithPassword.mockResolvedValue({ data: { session }, error: null });
    const user = userEvent.setup();
    render(<AuthProvider><AuthState /></AuthProvider>);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByTestId('authorization')).toHaveTextContent('admin'));
    expect(screen.getByTestId('user')).toHaveTextContent('admin@example.test');
  });

  it('does not duplicate the role request when auth event and session restoration return the same session', async () => {
    let onAuthChange: ((event: string, value: typeof session) => void) | undefined;
    mocks.auth.getSession.mockResolvedValue({ data: { session }, error: null });
    mocks.auth.onAuthStateChange.mockImplementation((callback) => {
      onAuthChange = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const pending = new Promise((resolve) => {
      setTimeout(() => resolve({}), 10);
    });
    mocks.adminApi.fetchAdminStats.mockReturnValue(pending);
    render(<AuthProvider><AuthState /></AuthProvider>);
    onAuthChange?.('SIGNED_IN', session);

    await waitFor(() => expect(mocks.adminApi.fetchAdminStats).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByTestId('authorization')).toHaveTextContent('admin'));
  });
});
