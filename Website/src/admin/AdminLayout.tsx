import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useState } from 'react';

export default function AdminLayout({ children }: { children?: React.ReactNode }) {
  const { isAuthenticated, loading, signOut, authorization, authorizationError, refreshAuthorization } = useAuth();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }

  if (loading) return <div className="admin-loading">Loading admin…</div>;
  if (!isAuthenticated) return <div className="admin-unauthorized"><Link to="/admin/login">Admin Login</Link></div>;
  if (authorization === 'checking' || authorization === 'unknown') {
    return <div className="admin-loading" role="status">Verifying administrator access…</div>;
  }
  if (authorization === 'error') {
    return (
      <div className="admin-unauthorized" role="alert">
        <h2>Administrator access could not be verified</h2>
        <p>{authorizationError}</p>
        <button className="button button-primary" onClick={() => void refreshAuthorization()}>Retry</button>
        <Link to="/" className="button button-ghost">Return to Website</Link>
      </div>
    );
  }
  if (authorization !== 'admin') {
    return (
      <div className="admin-unauthorized" role="alert">
        <h2>{authorization === 'suspended' ? 'Account suspended' : 'Administrator access required'}</h2>
        <p>{authorization === 'suspended'
          ? 'Account access is currently unavailable. Contact support for assistance.'
          : 'This account does not have administrator permissions.'}</p>
        <Link to={authorization === 'suspended' ? '/' : '/account'} className="button button-ghost">
          {authorization === 'suspended' ? 'Return to Website' : 'Go to Account'}
        </Link>
      </div>
    );
  }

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
        <Link to="/account" className="admin-nav-link">Account</Link>
        <button className="admin-nav-signout" onClick={() => void handleSignOut()}>Sign out</button>
      </nav>
      <main className="admin-body">
        {signOutError && <p className="error-banner" role="alert">{signOutError}</p>}
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
