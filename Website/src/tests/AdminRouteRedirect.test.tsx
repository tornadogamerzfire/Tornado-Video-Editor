import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    loading: false,
    isAuthenticated: false,
    configured: true,
    user: null,
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  }),
}));

vi.mock('@/admin/adminApi', () => ({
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

describe('admin route access', () => {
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
});
