import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

const publicRoutes = [
  ['/features', 'Features'],
  ['/how-it-works', 'How it works'],
  ['/downloads', 'Downloads'],
  ['/docs', 'Documentation & FAQ'],
  ['/release-notes', 'Release notes'],
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms of service'],
  ['/support', 'Support'],
  ['/sign-in', 'Sign in'],
  ['/admin/login', 'Admin Login'],
  ['/admin/login', 'Admin Login'],
  ['/sign-up', 'Create account'],
  ['/forgot-password', 'Forgot password'],
  ['/auth/confirm', 'Confirm your email'],
  ['/auth/reset-password', 'Reset your password'],
] as const;

describe('App', () => {
  it('renders the home page and navigation links', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/Tornado Video Editor/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Downloads/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin Login' })).toHaveAttribute('href', '/admin/login');
    expect(screen.getByRole('link', { name: 'Check Android availability' })).toHaveAttribute('href', '/downloads');
    expect(screen.getByRole('link', { name: 'Check Android release status' })).toHaveAttribute('href', '/downloads');
    // No Google login UI anywhere in the shell.
    expect(screen.queryByText(/Sign in with Google/i)).not.toBeInTheDocument();
  });

  it.each(publicRoutes)('renders the public route %s', (path, heading) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: new RegExp(heading, 'i') })).toBeInTheDocument();
  });
});
