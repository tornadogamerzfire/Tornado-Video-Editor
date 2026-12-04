import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import Navbar from '@/components/Navbar';

const auth = vi.hoisted(() => ({
  isAuthenticated: false,
  user: null as { email?: string } | null,
  authorization: 'unknown' as string,
  loading: false,
  signOut: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => auth,
}));

describe('Navbar', () => {
  beforeEach(() => {
    auth.isAuthenticated = false;
    auth.user = null;
    auth.authorization = 'unknown';
    auth.loading = false;
    auth.signOut.mockReset();
  });

  it('shows a Sign in link (no Google button)', () => {
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin Login' })).toHaveAttribute('href', '/admin/login');
    expect(screen.queryByRole('button', { name: /Sign in with Google/i })).not.toBeInTheDocument();
  });

  it('shows admin navigation only for an authorized administrator', () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'admin@example.test' };
    auth.authorization = 'admin';
    render(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Admin Dashboard' })).toHaveAttribute('href', '/admin/dashboard');
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('does not expose administrator navigation to a normal user', () => {
    auth.isAuthenticated = true;
    auth.user = { email: 'user@example.test' };
    auth.authorization = 'user';
    render(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Admin Dashboard' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
  });

  it('indicates the active route and exposes a keyboard-operable mobile menu control', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/features']}>
        <Navbar />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Features' })).toHaveAttribute('aria-current', 'page');
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toBeInTheDocument();
  });
});
