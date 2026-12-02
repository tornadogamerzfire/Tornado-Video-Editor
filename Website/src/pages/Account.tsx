import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  getCreditBalance,
  getCreditTransactions,
  saveApiKey,
  deleteApiKey,
  getApiKeyStatus,
} from '@/admin/adminApi';

export default function Account({ user }: { user: any }) {
  const { signOut, loading } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [keyStatus, setKeyStatus] = useState<any | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    Promise.allSettled([
      getCreditBalance(),
      getCreditTransactions(10),
      getApiKeyStatus(),
    ]).then(([balanceResult, txsResult, keyResult]) => {
      if (cancelled) return;
      if (balanceResult.status === 'fulfilled') setBalance(balanceResult.value);
      else setError(balanceResult.reason instanceof Error ? balanceResult.reason.message : 'Could not load credit balance');
      if (txsResult.status === 'fulfilled') setTransactions(txsResult.value);
      if (keyResult.status === 'fulfilled') setKeyStatus(keyResult.value);
    });

    return () => { cancelled = true; };
  }, [user?.id]);

  async function handleSaveKey() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const result = await saveApiKey('gemini', keyInput.trim());
      setKeyStatus({ key_prefix: result.key_prefix, provider: 'gemini' });
      setKeyInput('');
      setMessage(`Gemini key saved. Only the masked prefix ${result.key_prefix} is stored locally.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Gemini key');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteKey() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await deleteApiKey();
      setKeyStatus(null);
      setMessage('Gemini key deleted from the server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete Gemini key');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page account"><div>Loading…</div></div>;

  return (
    <div className="page account">
      <h1 className="section-title">Account settings</h1>
      <div className="account-card">
        <h2>Profile</h2>
        <p>Email: {user?.email}</p>
        <p>Provider: Supabase Auth</p>
      </div>

      <div className="account-card">
        <h2>Credits</h2>
        <p className="credit-balance">
          Balance: {balance === null ? '—' : balance} credits
        </p>
        {transactions.length > 0 && (
          <table className="admin-table account-transactions" aria-label="Recent credit transactions">
            <thead>
              <tr><th>When</th><th>Type</th><th>Amount</th><th>Balance after</th></tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{new Date(tx.created_at).toLocaleString()}</td>
                  <td>{tx.type}</td>
                  <td>{tx.amount > 0 ? `+${tx.amount}` : tx.amount}</td>
                  <td>{tx.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {transactions.length === 0 && balance !== null && (
          <p className="note">No credit transactions yet. AI requests and rewarded ads appear here.</p>
        )}
      </div>

      <div className="account-card">
        <h2>Gemini API key</h2>
        <p>
          Your Gemini API key is encrypted with AES-256-GCM server-side and never
          returned to this page or any client.
        </p>
        {keyStatus ? (
          <div>
            <p>Saved key: <code>{keyStatus.key_prefix}</code> (masked)</p>
            <button className="button button-ghost" onClick={handleDeleteKey} disabled={busy}>
              {busy ? 'Working…' : 'Remove saved key'}
            </button>
          </div>
        ) : (
          <div>
            <label className="account-key-label">
              Gemini API key
              <input
                type="password"
                placeholder="Paste a Gemini API key"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button className="button button-primary" onClick={handleSaveKey} disabled={busy || keyInput.trim().length < 20}>
              {busy ? 'Saving…' : 'Save key'}
            </button>
          </div>
        )}
      </div>

      {message && <div className="success-banner" role="status">{message}</div>}
      {error && <div className="error-banner">{error}</div>}

      <div className="account-card">
        <button className="button button-ghost" onClick={signOut} disabled={loading}>
          {loading ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  );
}
