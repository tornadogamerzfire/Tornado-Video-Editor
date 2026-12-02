import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getSupabaseClient } from '@/lib/supabaseClient';
import { MIN_PASSWORD_LENGTH, passwordsMatch } from '@/lib/authValidation';

type Stage = 'verify' | 'form' | 'done' | 'error';

/**
 * /auth/reset-password — cross-device recovery flow using token-hash
 * verification (type=recovery). Establishes a recovery session, then allows
 * the user to set a new password with the verified session. A successful
 * password change signs the account out (users must log in again).
 */
export default function AuthResetPassword() {
  const location = useLocation();
  const [stage, setStage] = useState<Stage>('verify');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const hash = params.get('token_hash');
    const type = params.get('type');
    if (!hash) {
      setError('This password reset link is invalid or incomplete.');
      setStage('error');
      return;
    }
    if (type !== 'recovery') {
      setError('This link is not a valid password reset link.');
      setStage('error');
      return;
    }
    // Prevent the token being visible in browser history/screenshots.
    window.history.replaceState({}, document.title, window.location.pathname);
  }, [location.search]);

  async function handleVerify() {
    const params = new URLSearchParams(location.search);
    const hash = params.get('token_hash');
    setBusy(true);
    setError(null);
    const sb = getSupabaseClient();
    if (!sb) {
      setError('Supabase is not configured.');
      setBusy(false);
      setStage('error');
      return;
    }
    const { error: err } = await sb.auth.verifyOtp({ token_hash: hash ?? '', type: 'recovery' });
    setBusy(false);
    if (err) {
      setError('This reset link is invalid, expired, or already used. Request a new password reset email.');
      setStage('error');
    } else {
      setStage('form');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (!passwordsMatch(password, confirm)) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    const sb = getSupabaseClient();
    if (!sb) {
      setError('Supabase is not configured.');
      setBusy(false);
      return;
    }
    const { error: err } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    // Recovery session: sign out after password change, then direct to login.
    await sb.auth.signOut();
    setStage('done');
  }

  if (stage === 'verify') {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Reset your password</h1>
        <div className="sign-in-card">
          <p>Click below to verify your password reset request.</p>
          <button className="button button-primary" onClick={handleVerify} disabled={busy}>
            {busy ? 'Verifying…' : 'Continue'}
          </button>
          {error && <p className="error-banner" role="alert">{error}</p>}
        </div>
      </div>
    );
  }

  if (stage === 'form') {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Choose a new password</h1>
        <div className="sign-in-card">
          <form onSubmit={handleSave} noValidate>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <label>
              Re-enter new password
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save new password'}
            </button>
          </form>
          {error && <p className="error-banner" role="alert">{error}</p>}
        </div>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div className="page sign-in">
        <h1 className="section-title">Password updated</h1>
        <div className="sign-in-card">
          <p>Your password has been changed. Sign in with your new password.</p>
          <Link to="/sign-in" className="button button-primary">Go to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page sign-in">
      <h1 className="section-title">Reset your password</h1>
      <div className="sign-in-card">
        {error && <p className="error-banner" role="alert">{error}</p>}
        <Link to="/forgot-password" className="button button-ghost">Request a new reset email</Link>
      </div>
    </div>
  );
}
