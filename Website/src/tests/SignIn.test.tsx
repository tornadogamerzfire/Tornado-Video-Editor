import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SignIn from '@/pages/SignIn';

const auth = vi.hoisted(() => ({
  configured: true,
  user: null as { email?: string } | null,
  loading: false,
  authorization: 'unknown' as string,
  authorizationError: null as string | null,
  signInWithPassword: vi.fn(),
  refreshAuthorization: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    ...auth,
    isAuthenticated: !!auth.user,
    refreshSession: vi.fn(),
  }),
}));

function renderSignIn() {
  return render(
    <MemoryRouter initialEntries={['/sign-in']}>
      <Routes>
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/account" element={<h1>Account page</h1>} />
        <Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SignIn', () => {
  beforeEach(() => {
    auth.configured = true;
    auth.user = null;
    auth.loading = false;
    auth.authorization = 'unknown';
    auth.authorizationError = null;
    auth.signInWithPassword.mockReset();
    auth.refreshAuthorization.mockReset();
  });

  it('automatically routes normal users to Account after successful sign-in', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'user' });
    const user = userEvent.setup();
    renderSignIn();

    await user.type(screen.getByLabelText('Email'), 'user@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Account page' })).toBeInTheDocument();
  });

  it('automatically routes administrators to the dashboard after normal sign-in', async () => {
    auth.signInWithPassword.mockResolvedValue({ authorization: 'admin' });
    const user = userEvent.setup();
    renderSignIn();

    await user.type(screen.getByLabelText('Email'), 'admin@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
  });

  it('keeps the user on the login page for invalid credentials', async () => {
    auth.signInWithPassword.mockRejectedValue(new Error('Invalid login credentials'));
    const user = userEvent.setup();
    renderSignIn();

    await user.type(screen.getByLabelText('Email'), 'user@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});
