import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useEffect, useState } from 'react';
import { fetchAdminStats } from '@/admin/adminApi';

export default function AdminLayout({ children }: { children?: React.ReactNode }) {
  const { isAuthenticated, loading, signOut } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/sign-in', { replace: true });
      return;
    }
    // The dashboard Edge Function checks the authenticated user against
    // admin_roles using the server-side service-role client.
    const checkAdmin = async () => {
      try {
        await fetchAdminStats();
        setIsAdmin(true);
      } catch (err) {
        setIsAdmin(false);
        setAdminError(err instanceof Error ? err.message : 'Admin authorization failed');
      }
    };
    checkAdmin();
  }, [isAuthenticated, navigate]);

  if (loading) return <div className="admin-loading">Loading admin…</div>;
  if (!isAuthenticated) return <div className="admin-unauthorized">Please sign in.</div>;
  // Do not render the admin navigation or child routes until the server-side
  // authorization check has completed. This avoids flashing admin UI to a
  // signed-in non-administrator; every action is still denied server-side.
  if (isAdmin === null) return <div className="admin-loading">Verifying administrator access…</div>;
  if (isAdmin === false)
    return (
      <div className="admin-unauthorized">
        <h2>Administrator access required</h2>
        <p>{adminError}</p>
      </div>
    );

  return (
    <div className="admin">
      <nav className="admin-nav" aria-label="Admin navigation">
        <a href="/admin/dashboard" className="admin-nav-link">Dashboard</a>
        <a href="/admin/users" className="admin-nav-link">Users</a>
        <a href="/admin/models" className="admin-nav-link">AI models</a>
        <a href="/admin/releases" className="admin-nav-link">Releases</a>
        <a href="/admin/announcements" className="admin-nav-link">Announcements</a>
        <a href="/admin/audit" className="admin-nav-link">Audit logs</a>
        <button className="admin-nav-signout" onClick={signOut}>Sign out</button>
      </nav>
      <main className="admin-body">{children ?? <Outlet />}</main>
    </div>
  );
}
