import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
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
      navigate('/admin/login', { replace: true });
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
  if (!isAuthenticated) return <div className="admin-unauthorized"><Link to="/admin/login">Admin Login</Link></div>;
  // Do not render the admin navigation or child routes until the server-side
  // authorization check has completed. This avoids flashing admin UI to a
  // signed-in non-administrator; every action is still denied server-side.
  if (isAdmin === null) return <div className="admin-loading">Verifying administrator access…</div>;
  if (isAdmin === false)
    return (
      <div className="admin-unauthorized">
        <h2>Administrator access required</h2>
        <p>{adminError}</p>
        <Link to="/" className="button button-ghost">Return to Website</Link>
      </div>
    );

  return (
    <div className="admin">
      <nav className="admin-nav" aria-label="Admin navigation">
        <div className="admin-nav-heading">Administration</div>
        <NavLink to="/admin/dashboard" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>Dashboard</NavLink>
        <NavLink to="/admin/users" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>Users</NavLink>
        <NavLink to="/admin/models" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>AI models</NavLink>
        <NavLink to="/admin/releases" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>Releases</NavLink>
        <NavLink to="/admin/announcements" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>Announcements</NavLink>
        <NavLink to="/admin/audit" className={({ isActive }) => isActive ? 'admin-nav-link active' : 'admin-nav-link'}>Audit logs</NavLink>
        <button className="admin-nav-signout" onClick={signOut}>Sign out</button>
      </nav>
      <main className="admin-body">{children ?? <Outlet />}</main>
    </div>
  );
}
