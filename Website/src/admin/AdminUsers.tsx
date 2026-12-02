import { useEffect, useState } from 'react';
import { fetchUsers, suspendUser } from '@/admin/adminApi';

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadUsers();
  }, [search]);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await fetchUsers(0, 20, search || undefined);
      if (err) throw err;
      setUsers(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  async function toggleSuspend(userId: string, currentlySuspended: boolean) {
    setError(null);
    try {
      await suspendUser(userId, !currentlySuspended);
      loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  if (loading) return <div className="admin-panel">Loading users…</div>;
  if (error) return <div className="admin-panel error">{error}</div>;

  return (
    <div className="admin-panel">
      <h2>User management</h2>
      <div className="toolbar">
        <input
          type="text"
          aria-label="Search users by email"
          placeholder="Search by email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="pagination">Showing {users.length} users</div>
      </div>
      <table className="admin-table" aria-label="Users">
        <thead>
          <tr>
            <th>Email</th>
            <th>Registered</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.email}</td>
              <td>{u.created_at}</td>
              <td>{u.suspended ? 'Suspended' : 'Active'}</td>
              <td>
                <button
                  onClick={() => toggleSuspend(u.id, u.suspended)}
                  disabled={loading}
                >
                  {u.suspended ? 'Reactivate' : 'Suspend'}
                </button>
              </td>
            </tr>
          ))}
          {users.length === 0 && (
            <tr><td colSpan={4} className="empty-cell">No users match this search.</td></tr>
          )}
        </tbody>
      </table>
      <div className="admin-note">
        Suspension/reactivation is a privileged operation routed through the
        admin-users Edge Function. Account deletion requires a separate
        deletion workflow and is not implemented in this release.
      </div>
    </div>
  );
}
