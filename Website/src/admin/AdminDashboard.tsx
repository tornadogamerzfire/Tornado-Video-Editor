import { useCallback, useEffect, useState } from 'react';
import { fetchAdminStats } from '@/admin/adminApi';

export default function AdminDashboard() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await fetchAdminStats());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  if (loading) return <div className="admin-panel">Loading dashboard…</div>;
  if (error) {
    return (
      <div className="admin-panel error" role="alert">
        <p>{error}</p>
        <button className="button button-ghost" onClick={() => void loadStats()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="admin-panel">
      <h2>Admin dashboard</h2>
      <div className="metric-grid">
        <div className="metric">
          <div className="metric-label">Total registered accounts</div>
          <div className="metric-value">{stats?.totalAccounts ?? '—'}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Registered devices</div>
          <div className="metric-value">{stats?.totalDevices ?? '—'}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Recent releases</div>
          <div className="metric-value">{stats?.recentReleases?.length ?? '—'}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Active announcements</div>
          <div className="metric-value">{stats?.announcements?.length ?? '—'}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Configured AI models</div>
          <div className="metric-value">{stats?.models?.length ?? '—'}</div>
        </div>
      </div>
      <div className="admin-note">
        Metrics are genuine Supabase data. A historical login is not labeled as an active session.
        Admin write operations require deployed Edge Functions (see Website/src/admin/adminApi.ts).
      </div>
    </div>
  );
}
