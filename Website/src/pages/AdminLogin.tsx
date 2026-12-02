import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchAdminStats } from '@/admin/adminApi';
import { useAuth } from '@/hooks/useAuth';
import { normalizeEmail, validateLoginFields } from '@/lib/authValidation';

export default function AdminLogin() {
  const { signInWithPassword, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const errors = validateLoginFields(email, password);
    if (errors.email || errors.password) {
      setError(errors.email ?? errors.password ?? 'Enter your email and password.');
      return;
    }

    setBusy(true);
    try {
      await signInWithPassword(normalizeEmail(email), password);
      await fetchAdminStats();
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error
        ? err.message.includes('Invalid login credentials')
          ? 'Invalid email or password.'
          : err.message.includes('Email not confirmed')
            ? 'Confirm your email before signing in.'
            : 'Administrator access could not be verified. Check your account authorization or contact an administrator.'
        : 'Administrator sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page sign-in admin-login">
      <Link to="/" className="admin-login-brand">
        <img src="/tornado-mark.svg" alt="" width="40" height="40" />
        <span>Tornado Video Editor</span>
      </Link>
      <h1 className="section-title">Admin Login</h1>
      {configured === false && (
        <div className="error-banner" role="alert">
          Supabase is not configured. Administrator sign-in is unavailable.
        </div>
      )}
      <div className="sign-in-card">
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={!configured || busy}
              required
            />
          </label>
          <label>
            Password
            <span className="admin-password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={!configured || busy}
                required
              />
              <button
                type="button"
                className="button button-ghost"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy}>
            {busy ? 'Verifying access…' : 'Sign In'}
          </button>
        </form>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <div className="auth-links">
          <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
          <Link to="/" className="auth-link">Return to Website</Link>
        </div>
      </div>
    </main>
  );
}
