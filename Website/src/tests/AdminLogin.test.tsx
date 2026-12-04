import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminLogin from '@/pages/AdminLogin';

const auth = vi.hoisted(() => ({
  configured: true,
  isAuthenticated: false,
  authorization: 'unknown' as string,
  authorizationError: null as string | null,
  user: null as { email?: string } | null,
  signInWithPassword: vi.fn(),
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
  useAuth: () => ({
    ...auth,
    loading: false,
    refreshSession: vi.fn(),
  }),
}));
vi.mock('@/admin/adminApi', () => adminApi);

function renderAdminLogin() {
  return render(
    <MemoryRouter initialEntries={['/admin/login']}>
      <Routes>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminLogin', () => {
  beforeEach(() => {
    auth.signInWithPassword.mockReset();
    adminApi.fetchAdminStats.mockReset();
    auth.configured = true;
    auth.isAuthenticated = false;
    auth.authorization = 'unknown';
    auth.authorizationError = null;
    auth.user = null;
  });

  it('redirects an authorized administrator to the dashboard after sign-in', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'admin' });
    const user = userEvent.setup();
    renderAdminLogin();

    await user.type(screen.getByLabelText('Email'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
    expect(auth.signInWithPassword).toHaveBeenCalledWith('admin@example.test', 'secret-password');
    expect(adminApi.fetchAdminStats).not.toHaveBeenCalled();
  });

  it('restores a safe intended admin destination after sign-in', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'admin' });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[{
        pathname: '/admin/login',
        state: { from: { pathname: '/admin/releases' } },
      }]}>
        <Routes>
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/releases" element={<h1>Release management</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Email'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('heading', { name: 'Release management' })).toBeInTheDocument();
  });

  it('does not redirect a normal user to administrator routes', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'user' });
    const user = userEvent.setup();
    renderAdminLogin();

    await user.type(screen.getByLabelText('Email'), 'user@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/does not have administrator permissions/i);
    expect(screen.queryByRole('heading', { name: 'Admin dashboard' })).not.toBeInTheDocument();
  });

  it('stays on the login page when authorization resolution fails and provides retry', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'error' });
    auth.authorization = 'error';
    auth.user = { email: 'admin@example.test' };
    auth.authorizationError = 'Authorization service unavailable';
    auth.refreshAuthorization.mockResolvedValue('admin');
    const user = userEvent.setup();
    renderAdminLogin();

    await user.type(screen.getByLabelText('Email'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/authorization service unavailable/i);
    await user.click(screen.getByRole('button', { name: 'Retry access check' }));
    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
    expect(auth.refreshAuthorization).toHaveBeenCalledOnce();
  });

  it('supports showing and hiding the password', async () => {
    const user = userEvent.setup();
    renderAdminLogin();
    const password = screen.getByLabelText('Password');

    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

});
