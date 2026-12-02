import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { validateSignUpFields, normalizeEmail } from '@/lib/authValidation';

export default function SignUp() {
  const { signUp, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = validateSignUpFields(email, password, confirm);
    const first = errors.email ?? errors.password ?? errors.confirm;
    if (first) {
      setError(first);
      return;
    }
    setBusy(true);
    try {
      const data = await signUp(normalizeEmail(email), password);
      setBusy(false);
      if (data.session) {
        setCheckEmail(false);
      } else {
        // Email confirmation is expected to be enabled; show the generic state.
        setCheckEmail(true);
      }
    } catch (err) {
      setBusy(false);
      const raw = err instanceof Error ? err.message : 'Account creation failed';
      if (/already registered/i.test(raw)) {
        setError('An account with this email may already exist. Try signing in or using the forgot-password flow.');
      } else {
        setError(raw);
      }
    }
  }

  if (checkEmail) {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Check your inbox</h1>
        <div className="sign-in-card">
          <p>
            If this address can be registered, a confirmation email has been sent.
            Follow the link in the email to confirm your account, then sign in.
          </p>
          <Link to="/sign-in" className="button button-primary">Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page sign-in">
      <h1 className="section-title">Create account</h1>
      {configured === false && <div className="error-banner">Supabase is not configured.</div>}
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
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!configured || busy}
              required
            />
          </label>
          <label>
            Re-enter password
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={!configured || busy}
              required
            />
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <p className="note">Password confirmation is validated on this page only; it is never sent to the server.</p>
        <div className="auth-links">
          <Link to="/sign-in" className="auth-link">Already have an account? Sign in</Link>
        </div>
      </div>
    </div>
  );
}
