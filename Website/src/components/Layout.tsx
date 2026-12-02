import Navbar from './Navbar';
import { Link, useLocation } from 'react-router-dom';

interface LayoutProps {
  children?: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');

  return (
    <div className="app">
      {!isAdminRoute && <Navbar />}
      {children}
      {!isAdminRoute && (
        <footer className="app-footer">
          <Link to="/" className="footer-brand">
            <img src="/tornado-mark.svg" alt="" width="28" height="28" />
            <span>Tornado Video Editor</span>
          </Link>
          <p>Android video editing, with your projects kept on your device.</p>
          <nav aria-label="Footer navigation">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/docs">Documentation</Link>
            <Link to="/support">Support</Link>
            <Link to="/admin/login">Admin Login</Link>
          </nav>
          <small>&copy; {new Date().getFullYear()} Tornado Video Editor</small>
        </footer>
      )}
    </div>
  );
}
