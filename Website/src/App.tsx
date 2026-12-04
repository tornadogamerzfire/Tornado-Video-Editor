import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { AuthProvider } from '@/hooks/AuthProvider';
import Layout from '@/components/Layout';
import AdminLayout from '@/admin/AdminLayout';

import Home from '@/pages/Home';
import Features from '@/pages/Features';
import HowItWorks from '@/pages/HowItWorks';
import Downloads from '@/pages/Downloads';
import DocsFaq from '@/pages/DocsFaq';
import ReleaseNotes from '@/pages/ReleaseNotes';
import Privacy from '@/pages/Privacy';
import Terms from '@/pages/Terms';
import Support from '@/pages/Support';
import SignIn from '@/pages/SignIn';
import AdminLogin from '@/pages/AdminLogin';
import SignUp from '@/pages/SignUp';
import ForgotPassword from '@/pages/ForgotPassword';
import AuthConfirm from '@/pages/AuthConfirm';
import AuthResetPassword from '@/pages/AuthResetPassword';
import Account from '@/pages/Account';

import AdminDashboard from '@/admin/AdminDashboard';
import AdminUsers from '@/admin/AdminUsers';
import AdminModels from '@/admin/AdminModels';
import AdminReleases from '@/admin/AdminReleases';
import AdminAnnouncements from '@/admin/AdminAnnouncements';
import AdminAuditLogs from '@/admin/AdminAuditLogs';

function requireAuth(Component: React.ComponentType<any>) {
  return function Protected(props: any) {
    const {
      user, isAuthenticated, loading, authorization, authorizationError,
      initializationError, refreshSession, refreshAuthorization,
    } = useAuth();
    if (loading) return <div className="admin-loading" role="status">Restoring your session…</div>;
    if (initializationError) {
      return (
        <div className="admin-unauthorized" role="alert">
          <h2>Session could not be restored</h2>
          <p>{initializationError}</p>
          <button className="button button-primary" onClick={() => void refreshSession()}>Retry</button>
        </div>
      );
    }
    if (!isAuthenticated) return <Navigate to="/sign-in" replace />;
    if (authorization === 'checking' || authorization === 'unknown') {
      return <div className="admin-loading" role="status">Verifying account access…</div>;
    }
    if (authorization === 'error') {
      return (
        <div className="admin-unauthorized" role="alert">
          <h2>Account access could not be verified</h2>
          <p>{authorizationError}</p>
          <button className="button button-primary" onClick={() => void refreshAuthorization()}>Retry</button>
        </div>
      );
    }
    if (authorization === 'suspended') {
      return (
        <div className="admin-unauthorized" role="alert">
          <h2>Account suspended</h2>
          <p>Account access is currently unavailable. Contact support for assistance.</p>
        </div>
      );
    }
    return <Component {...props} user={user} />;
  };
}

const AccountProtected = requireAuth(Account);

/**
 * Authentication gate for the admin routes. Actual administrator
 * authorization is resolved in AuthProvider using the trusted admin-dashboard
 * Edge Function; each privileged action is independently authorized server-side.
 */
function AdminGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, initializationError, authorization, authorizationError, refreshSession, refreshAuthorization } = useAuth();
  const location = useLocation();
  if (loading) return <div className="admin-loading" role="status">Restoring your session…</div>;
  if (initializationError) {
    return (
      <div className="admin-unauthorized" role="alert">
        <h2>Session could not be restored</h2>
        <p>{initializationError}</p>
        <button className="button button-primary" onClick={() => void refreshSession()}>Retry</button>
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }
  if (authorization === 'checking' || authorization === 'unknown') {
    return <div className="admin-loading" role="status">Verifying administrator access…</div>;
  }
  if (authorization === 'error') {
    return (
      <div className="admin-unauthorized" role="alert">
        <h2>Administrator access could not be verified</h2>
        <p>{authorizationError}</p>
        <button className="button button-primary" onClick={() => void refreshAuthorization()}>Retry</button>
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
        {authorization !== 'suspended' && <Link to="/account" className="button button-ghost">Go to Account</Link>}
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/features" element={<Features />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/downloads" element={<Downloads />} />
        <Route path="/docs" element={<DocsFaq />} />
        <Route path="/release-notes" element={<ReleaseNotes />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/support" element={<Support />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/sign-up" element={<SignUp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/confirm" element={<AuthConfirm />} />
        <Route path="/auth/reset-password" element={<AuthResetPassword />} />
        <Route path="/account" element={<AccountProtected />} />

        {/* Protected admin panel. Authorization enforced server-side via RLS + Edge Functions. */}
        <Route
          path="/admin"
          element={
            <AdminGate>
              <AdminLayout />
            </AdminGate>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="models" element={<AdminModels />} />
          <Route path="releases" element={<AdminReleases />} />
          <Route path="announcements" element={<AdminAnnouncements />} />
          <Route path="audit" element={<AdminAuditLogs />} />
        </Route>
        </Routes>
      </Layout>
    </AuthProvider>
  );
}
