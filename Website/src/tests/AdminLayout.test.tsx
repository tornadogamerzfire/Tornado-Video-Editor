import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AdminLayout from '@/admin/AdminLayout';

const auth = vi.hoisted(() => ({
  signOut: vi.fn(),
  refreshAuthorization: vi.fn(),
  authorization: 'admin' as string,
  authorizationError: null as string | null,
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    loading: false,
    signOut: auth.signOut,
    authorization: auth.authorization,
    authorizationError: auth.authorizationError,
    refreshAuthorization: auth.refreshAuthorization,
  }),
}));

describe('AdminLayout', () => {
  beforeEach(() => {
    auth.signOut.mockReset();
    auth.refreshAuthorization.mockReset();
    auth.authorization = 'admin';
    auth.authorizationError = null;
  });

  it('does not render admin content while authorization is unresolved', () => {
    auth.authorization = 'checking';
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Verifying administrator access/i)).toBeInTheDocument();
    expect(screen.queryByText('Protected admin content')).not.toBeInTheDocument();
  });

  it('renders admin content after the trusted role check confirms access', () => {
    auth.authorization = 'admin';
    render(
      <MemoryRouter initialEntries={['/admin/models']}>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(screen.getByText('Protected admin content')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AI models' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'AI models' })).toHaveClass('active');
    expect(screen.getAllByRole('link').filter((link) => link.classList.contains('active'))).toHaveLength(1);
  });

  it('shows a retryable error instead of treating a backend failure as access denial', async () => {
    auth.authorization = 'error';
    auth.authorizationError = 'Authorization service unavailable';
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Administrator access could not be verified/i)).toBeInTheDocument();
    expect(screen.getByText(/Authorization service unavailable/i)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(auth.refreshAuthorization).toHaveBeenCalledOnce();
    expect(screen.queryByText('Protected admin content')).not.toBeInTheDocument();
  });

  it('calls the shared Supabase sign-out handler from the admin navigation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('denies a normal account without calling the dashboard endpoint', () => {
    auth.authorization = 'user';
    render(
      <MemoryRouter>
        <AdminLayout><div>Protected admin content</div></AdminLayout>
      </MemoryRouter>,
    );
    expect(screen.getByText(/does not have administrator permissions/i)).toBeInTheDocument();
    expect(screen.queryByText('Protected admin content')).not.toBeInTheDocument();
  });
});
