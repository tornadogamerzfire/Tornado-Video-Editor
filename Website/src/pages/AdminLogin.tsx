import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { normalizeEmail, validateLoginFields } from '@/lib/authValidation';

export default function AdminLogin() {
  const {
    signInWithPassword, configured, authorization, authorizationError,
    refreshAuthorization, user, loading,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const getAdminDestination = useCallback(() => {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    return from?.startsWith('/admin/') && from !== '/admin/login' ? from : '/admin/dashboard';
  }, [location.state]);

  useEffect(() => {
    if (loading || !user) return;
    if (authorization === 'admin') navigate(getAdminDestination(), { replace: true });
    if (authorization === 'user') setError('This account does not have administrator permissions.');
    if (authorization === 'suspended') setError('This account is suspended. Contact support for assistance.');
    if (authorization === 'error') setError(authorizationError ?? 'Administrator access could not be verified. Retry the check.');
  }, [authorization, authorizationError, getAdminDestination, loading, navigate, user]);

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
      const { authorization: access } = await signInWithPassword(normalizeEmail(email), password);
      if (access === 'admin') {
        navigate(getAdminDestination(), { replace: true });
      } else if (access === 'user') {
        setError('This account does not have administrator permissions. You can continue to your account.');
      } else if (access === 'suspended') {
        setError('This account is suspended. Contact support for assistance.');
      } else {
        setError(authorizationError ?? 'Administrator access could not be verified. Retry the check.');
      }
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

  async function retryAccessCheck() {
    setError(null);
    setRetrying(true);
    try {
      const access = await refreshAuthorization();
      if (access === 'admin') navigate(getAdminDestination(), { replace: true });
      else if (access === 'user') setError('This account does not have administrator permissions. You can continue to your account.');
      else if (access === 'suspended') setError('This account is suspended. Contact support for assistance.');
      else setError(authorizationError ?? 'Administrator access could not be verified. Retry the check.');
    } finally {
      setRetrying(false);
    }
  }

  const sessionCheckPending = Boolean(user) && (authorization === 'checking' || authorization === 'unknown');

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
              disabled={!configured || busy || Boolean(user)}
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
                disabled={!configured || busy || Boolean(user)}
                required
              />
              <button
                type="button"
                className="button button-ghost"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
                disabled={Boolean(user)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy || retrying || Boolean(user)}>
            {busy ? 'Verifying access…' : sessionCheckPending ? 'Checking session…' : 'Sign In'}
          </button>
        </form>
        {sessionCheckPending && <p role="status">Verifying administrator access…</p>}
        {error && <p className="error-banner" role="alert">{error}</p>}
        {authorization === 'error' && user && (
          <button type="button" className="button button-ghost" onClick={retryAccessCheck} disabled={retrying}>
            {retrying ? 'Checking access…' : 'Retry access check'}
          </button>
        )}
        <div className="auth-links">
          {authorization === 'user' && <Link to="/account" className="auth-link">Go to Account</Link>}
          <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
          <Link to="/" className="auth-link">Return to Website</Link>
        </div>
      </div>
    </main>
  );
}
