import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AdminLayout from '@/admin/AdminLayout';
import { fetchAdminStats } from '@/admin/adminApi';

const auth = vi.hoisted(() => ({
  signOut: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    loading: false,
    signOut: auth.signOut,
  }),
}));

vi.mock('@/admin/adminApi', () => ({
  fetchAdminStats: vi.fn(),
}));

const mockedFetchAdminStats = vi.mocked(fetchAdminStats);

describe('AdminLayout', () => {
  beforeEach(() => {
    mockedFetchAdminStats.mockReset();
    auth.signOut.mockReset();
  });

  it('does not render admin content before server authorization resolves', () => {
    mockedFetchAdminStats.mockReturnValue(new Promise(() => undefined));
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Verifying administrator access/i)).toBeInTheDocument();
    expect(screen.queryByText('Protected admin content')).not.toBeInTheDocument();
  });

  it('renders admin content after the server confirms the administrator role', async () => {
    mockedFetchAdminStats.mockResolvedValue({
      totalAccounts: 0,
      totalDevices: 0,
      recentReleases: [],
      announcements: [],
      models: [],
    });
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Protected admin content')).toBeInTheDocument();
  });

  it('shows an access-denied state when server authorization fails', async () => {
    mockedFetchAdminStats.mockRejectedValue(new Error('Administrator authorization required'));
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Administrator access required/i)).toBeInTheDocument();
    expect(screen.queryByText('Protected admin content')).not.toBeInTheDocument();
  });

  it('calls the shared Supabase sign-out handler from the admin navigation', async () => {
    const user = userEvent.setup();
    mockedFetchAdminStats.mockResolvedValue({
      totalAccounts: 0,
      totalDevices: 0,
      recentReleases: [],
      announcements: [],
      models: [],
    });
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(auth.signOut).toHaveBeenCalledOnce();
  });
});
