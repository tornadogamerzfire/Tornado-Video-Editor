import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { normalizeEmail, validateLoginFields } from '@/lib/authValidation';

export default function SignIn() {
  const { signInWithPassword, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      await signInWithPassword(normalizeEmail(email), password);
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
              disabled={!configured || busy}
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
              disabled={!configured || busy}
              required
            />
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <div className="auth-links">
          <Link to="/sign-up" className="auth-link">Create account</Link>
          <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
        </div>
      </div>
    </div>
  );
}
