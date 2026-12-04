import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';

const auth = vi.hoisted(() => ({
  loading: false,
  isAuthenticated: false,
  configured: true,
  authorization: 'unknown' as string,
  authorizationError: null as string | null,
  user: null as { email?: string } | null,
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  refreshSession: vi.fn(),
  refreshAuthorization: vi.fn(),
}));
const adminApi = vi.hoisted(() => ({
  fetchAdminStats: vi.fn(),
  fetchUsers: vi.fn(),
  suspendUser: vi.fn(),
  fetchModels: vi.fn(),
  updateModel: vi.fn(),
  createModel: vi.fn(),
  fetchReleases: vi.fn(),
  publishRelease: vi.fn(),
  updateRelease: vi.fn(),
  fetchAnnouncements: vi.fn(),
  createAnnouncement: vi.fn(),
  fetchAuditLogs: vi.fn(),
  getCreditBalance: vi.fn(),
  getCreditTransactions: vi.fn(),
  saveApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  getApiKeyStatus: vi.fn(),
  getAdStatus: vi.fn(),
  grantAdReward: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => auth,
}));

vi.mock('@/admin/adminApi', () => adminApi);

describe('admin route access', () => {
  beforeEach(() => {
    auth.loading = false;
    auth.isAuthenticated = false;
    auth.authorization = 'unknown';
    auth.authorizationError = null;
    auth.user = null;
    adminApi.fetchAdminStats.mockReset();
    adminApi.fetchAdminStats.mockResolvedValue({
      totalAccounts: 0,
      totalDevices: 0,
      recentReleases: [],
      announcements: [],
      models: [],
    });
  });

  it('redirects an unauthenticated direct admin URL to Admin Login', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/releases']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Admin Login' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.getByRole('link', { name: 'Return to Website' })).toHaveAttribute('href', '/');
  });

  it('waits for role resolution instead of redirecting an authenticated administrator to login', () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'admin@example.test' };
    auth.authorization = 'checking';
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/Verifying administrator access/i);
    expect(screen.queryByRole('heading', { name: 'Admin Login' })).not.toBeInTheDocument();
  });

  it('shows access denied to a normal user without redirecting through Admin Login', () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'user@example.test' };
    auth.authorization = 'user';
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/does not have administrator permissions/i);
    expect(screen.getByRole('link', { name: 'Go to Account' })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('heading', { name: 'Admin Login' })).not.toBeInTheDocument();
  });

  it('opens a direct dashboard URL after session and administrator role restoration', async () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'admin@example.test' };
    auth.authorization = 'admin';
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/admin/dashboard');
  });

  it('keeps an authorization-service failure retryable without sending the user to login', () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'admin@example.test' };
    auth.authorization = 'error';
    auth.authorizationError = 'Authorization service unavailable';
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be verified/i);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin Login' })).not.toBeInTheDocument();
  });
});
