import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export default function Navbar() {
  const { isAuthenticated, signOut, user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  const nav = [
    { to: '/', label: 'Home' },
    { to: '/features', label: 'Features' },
    { to: '/how-it-works', label: 'How it works' },
    { to: '/downloads', label: 'Downloads' },
    { to: '/docs', label: 'Documentation' },
    { to: '/release-notes', label: 'Release notes' },
  ];

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <div className="navbar-inner">
          <Link to="/" className="brand" aria-label="Tornado Video Editor home" onClick={closeMenu}>
            <img src="/tornado-mark.svg" alt="" width="36" height="36" />
            <span>Tornado <strong>Video Editor</strong></span>
          </Link>
          <button
            type="button"
            className="nav-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <div
            id="primary-navigation"
            className={`navbar-menu${menuOpen ? ' is-open' : ''}`}
          >
            <div className="nav-links">
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                  onClick={closeMenu}
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
            <div className="navbar-actions">
              {!isAuthenticated ? (
                <Link to="/sign-in" className="button button-primary" onClick={closeMenu}>Sign in</Link>
              ) : (
                <>
                  <span className="user-chip" title={user?.email ?? undefined}>{user?.email}</span>
                  <Link to="/account" className="button button-ghost" onClick={closeMenu}>Account</Link>
                  <button className="button button-ghost" onClick={signOut}>Sign out</button>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
