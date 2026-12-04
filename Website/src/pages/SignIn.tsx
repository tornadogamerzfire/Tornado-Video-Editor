import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { normalizeEmail, validateLoginFields } from '@/lib/authValidation';

export default function SignIn() {
  const { signInWithPassword, configured, authorization, authorizationError, refreshAuthorization, user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (loading || !user) return;
    if (authorization === 'admin') navigate('/admin/dashboard', { replace: true });
    if (authorization === 'user') navigate('/account', { replace: true });
    if (authorization === 'suspended') setError('This account is suspended. Contact support for assistance.');
    if (authorization === 'error') setError(authorizationError ?? 'Your account access could not be verified. Please retry.');
  }, [authorization, authorizationError, loading, navigate, user]);

  async function routeByAuthorization(access: Awaited<ReturnType<typeof refreshAuthorization>>) {
    if (access === 'admin') {
      navigate('/admin/dashboard', { replace: true });
      return true;
    }
    if (access === 'user') {
      navigate('/account', { replace: true });
      return true;
    }
    if (access === 'suspended') {
      setError('This account is suspended. Contact support for assistance.');
    } else if (access === 'error') {
      setError(authorizationError ?? 'Your account access could not be verified. Please retry.');
    }
    return false;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = validateLoginFields(email, password);
    if (errors.email ?? errors.password) {
      setError(errors.email ?? errors.password!);
      return;
    }
    setBusy(true);
    try {
      const { authorization: access } = await signInWithPassword(normalizeEmail(email), password);
      await routeByAuthorization(access);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Sign-in failed';
      if (/Email not confirmed/i.test(raw)) {
        setError('Your email is not confirmed yet. Check your inbox for the confirmation email.');
      } else if (/Invalid login credentials/i.test(raw)) {
        setError('Invalid email or password.');
      } else {
        setError(raw);
      }
    } finally {
      setBusy(false);
    }
  }

  async function retryAccessCheck() {
    setError(null);
    setRetrying(true);
    try {
      await routeByAuthorization(await refreshAuthorization());
    } finally {
      setRetrying(false);
    }
  }

  const sessionCheckPending = Boolean(user) && (authorization === 'checking' || authorization === 'unknown');

  return (
    <div className="page sign-in">
      <h1 className="section-title">Sign in</h1>
      {configured === false && (
        <div className="error-banner">
          Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to
          Website/.env.
        </div>
      )}
      <div className="sign-in-card">
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!configured || busy || Boolean(user)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!configured || busy || Boolean(user)}
              required
            />
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy || retrying || Boolean(user)}>
            {busy ? 'Signing in…' : sessionCheckPending ? 'Verifying session…' : 'Sign in'}
          </button>
        </form>
        {sessionCheckPending && <p role="status">Verifying your account access…</p>}
        {error && <p className="error-banner" role="alert">{error}</p>}
        {authorization === 'error' && user && (
          <button type="button" className="button button-ghost" onClick={retryAccessCheck} disabled={retrying}>
            {retrying ? 'Checking access…' : 'Retry access check'}
          </button>
        )}
        <div className="auth-links">
          <Link to="/sign-up" className="auth-link">Create account</Link>
          <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
        </div>
      </div>
    </div>
  );
}
