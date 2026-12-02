import { useEffect, useState, useCallback } from 'react';
import { fetchAuditLogs } from '@/admin/adminApi';

export default function AdminAuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await fetchAuditLogs(0, 50, actionFilter || undefined);
      if (err) throw err;
      setLogs(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (loading) return <div className="admin-panel">Loading audit logs…</div>;
  if (error) return <div className="admin-panel error">{error}</div>;

  return (
    <div className="admin-panel">
      <h2>Audit logs</h2>
      <div className="toolbar">
        <input
          type="text"
          aria-label="Filter audit logs by action"
          placeholder="Filter by action (e.g. suspend_user)"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
        />
        <div className="pagination">Showing {logs.length} events</div>
      </div>
      <table className="admin-table" aria-label="Admin audit events">
        <thead>
          <tr>
            <th>When</th>
            <th>Admin</th>
            <th>Action</th>
            <th>Target</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((entry) => (
            <tr key={entry.id}>
              <td>{new Date(entry.created_at).toLocaleString()}</td>
              <td>{entry.admin_user_id ? entry.admin_user_id.slice(0, 8) + '…' : 'system'}</td>
              <td><code>{entry.action}</code></td>
              <td>{entry.target_table ? `${entry.target_table}${entry.target_id ? ` (${entry.target_id.slice(0, 8)}…)` : ''}` : '—'}</td>
              <td className="audit-details">
                <pre>{JSON.stringify(entry.after_value ?? entry.before_value ?? {}, null, 1)}</pre>
              </td>
            </tr>
          ))}
          {logs.length === 0 && (
            <tr><td colSpan={5}>No audit events recorded yet.</td></tr>
          )}
        </tbody>
      </table>
      <div className="admin-note">
        Audit events are written by the admin Edge Functions and are read-only here.
        Only assigned administrators can access this page.
      </div>
    </div>
  );
}
