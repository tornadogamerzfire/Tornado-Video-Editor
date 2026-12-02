import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export default function Navbar() {
  const { isAuthenticated, signOut, user } = useAuth();

  const nav = [
    { to: '/', label: 'Home' },
    { to: '/features', label: 'Features' },
    { to: '/how-it-works', label: 'How it works' },
    { to: '/downloads', label: 'Downloads' },
    { to: '/docs', label: 'Documentation' },
    { to: '/release-notes', label: 'Release notes' },
  ];

  return (
    <nav className="navbar" aria-label="Main navigation">
      <div className="navbar-inner">
        <Link to="/" className="brand" aria-label="Tornado Video Editor home">
          Tornado Video Editor
        </Link>
        <div className="nav-links">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              aria-current="page"
            >
              {item.label}
            </NavLink>
          ))}
        </div>
        <div className="navbar-actions">
          {!isAuthenticated ? (
            <Link to="/sign-in" className="button button-primary">Sign in</Link>
          ) : (
            <>
              <span className="user-chip">{user?.email}</span>
              <Link to="/account" className="button button-ghost">Account</Link>
              <button className="button button-ghost" onClick={signOut}>Sign out</button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
