import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getSupabaseClient } from '@/lib/supabaseClient';

/**
 * /auth/confirm — consumes the email-confirmation link (token_hash + type=signup).
 * The token is consumed only after the user deliberately taps Continue, so
 * automated email scanners that prefetch the URL cannot consume it.
 */
export default function AuthConfirm() {
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Remove sensitive query params from history after safely reading them.
    const params = new URLSearchParams(location.search);
    const hash = params.get('token_hash');
    const type = params.get('type');
    if (hash && type === 'signup') {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [location.search]);

  async function handleContinue() {
    const params = new URLSearchParams(location.search);
    const hash = params.get('token_hash');
    const type = params.get('type');
    if (!hash) {
      setError('This confirmation link is invalid or incomplete.');
      return;
    }
    setBusy(true);
    setError(null);
    const sb = getSupabaseClient();
    if (!sb) {
      setError('Supabase is not configured.');
      setBusy(false);
      return;
    }
    const { error: err } = await sb.auth.verifyOtp({ token_hash: hash, type: type === 'recovery' ? 'recovery' : 'signup' });
    setBusy(false);
    if (err) {
      setError('This confirmation link is invalid, expired, or already used.');
    } else {
      setDone(true);
    }
  }

  if (done) {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Email confirmed</h1>
        <div className="sign-in-card">
          <p>Your email is confirmed. You can now sign in.</p>
          <Link to="/sign-in" className="button button-primary">Go to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page sign-in">
      <h1 className="section-title">Confirm your email</h1>
      <div className="sign-in-card">
        <p>Click below to confirm your Tornado Video Editor account email.</p>
        <button className="button button-primary" onClick={handleContinue} disabled={busy}>
          {busy ? 'Confirming…' : 'Continue'}
        </button>
        {error && <p className="error-banner" role="alert">{error}</p>}
      </div>
    </div>
  );
}
