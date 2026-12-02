import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminLogin from '@/pages/AdminLogin';

const auth = vi.hoisted(() => ({
  configured: true,
  isAuthenticated: false,
  signInWithPassword: vi.fn(),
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
  });

  it('verifies access through the admin backend before redirecting after sign-in', async () => {
    auth.signInWithPassword.mockResolvedValue({});
    adminApi.fetchAdminStats.mockResolvedValue({});
    const user = userEvent.setup();
    renderAdminLogin();

    await user.type(screen.getByLabelText('Email'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
    expect(auth.signInWithPassword).toHaveBeenCalledWith('admin@example.test', 'secret-password');
    expect(adminApi.fetchAdminStats).toHaveBeenCalledOnce();
  });

  it('does not redirect when trusted server-side administrator authorization fails', async () => {
    auth.signInWithPassword.mockResolvedValue({});
    adminApi.fetchAdminStats.mockRejectedValue(new Error('forbidden'));
    const user = userEvent.setup();
    renderAdminLogin();

    await user.type(screen.getByLabelText('Email'), 'user@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Administrator access could not be verified/i);
    expect(screen.queryByRole('heading', { name: 'Admin dashboard' })).not.toBeInTheDocument();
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
