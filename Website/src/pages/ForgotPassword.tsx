import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { normalizeEmail, validateResetFields } from '@/lib/authValidation';

export default function ForgotPassword() {
  const { resetPasswordForEmail, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = validateResetFields(email);
    if (errors.email) {
      setError(errors.email);
      return;
    }
    setBusy(true);
    try {
      await resetPasswordForEmail(normalizeEmail(email));
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email');
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Check your inbox</h1>
        <div className="sign-in-card">
          <p>
            If an account exists for this email, you will receive a password reset email.
            Follow the link in the email to choose a new password.
          </p>
          <Link to="/sign-in" className="button button-primary">Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page sign-in">
      <h1 className="section-title">Forgot password</h1>
      {configured === false && <div className="error-banner">Supabase is not configured.</div>}
      <div className="sign-in-card">
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Account email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!configured || busy}
              required
            />
          </label>
          <button type="submit" className="button button-primary" disabled={!configured || busy}>
            {busy ? 'Sending…' : 'Send reset email'}
          </button>
        </form>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <div className="auth-links">
          <Link to="/sign-in" className="auth-link">Back to sign in</Link>
        </div>
      </div>
    </div>
  );
}
