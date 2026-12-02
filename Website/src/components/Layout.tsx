import Navbar from './Navbar';

interface LayoutProps {
  children?: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="app">
      <Navbar />
      {children}
      <footer className="app-footer">
        Tornado Video Editor &middot; Local projects by default &middot;
        <a href="/privacy">Privacy</a> &middot;
        <a href="/terms">Terms</a> &middot;
        <a href="/support">Support</a>
      </footer>
    </div>
  );
}
