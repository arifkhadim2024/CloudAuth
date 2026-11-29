import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { adminApi, getStoredToken } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}

export function RequireAdmin({ children }) {
  const { loading, refreshProfile } = useAuth();
  const location = useLocation();
  const [verifying, setVerifying] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [deniedMessage, setDeniedMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function verifyAdminAccess() {
      const token = getStoredToken();
      if (!token) {
        if (active) {
          setAuthorized(false);
          setVerifying(false);
        }
        return;
      }

      const freshProfile = await refreshProfile();
      if (!active) return;

      if (!freshProfile) {
        setAuthorized(false);
        setVerifying(false);
        return;
      }

      if (freshProfile.role !== 'admin') {
        // Trigger backend RBAC middleware verification so 403 ACCESS_DENIED is enforced and audited.
        try {
          await adminApi.listUsers();
        } catch (err) {
          if (active) {
            setDeniedMessage(
              err?.message || 'Access denied: Admin privileges are required to access /admin.'
            );
          }
        }
        if (active) {
          setAuthorized(false);
          setVerifying(false);
        }
        return;
      }

      if (active) {
        setAuthorized(true);
        setVerifying(false);
      }
    }

    if (!loading) {
      verifyAdminAccess();
    }

    return () => {
      active = false;
    };
  }, [loading, refreshProfile]);

  if (loading || verifying) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-400">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <p className="text-sm">Verifying role permissions...</p>
      </div>
    );
  }

  if (!getStoredToken()) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!authorized) {
    return (
      <Navigate
        to="/dashboard"
        state={{
          accessDenied: true,
          attemptedPath: location.pathname,
          message:
            deniedMessage ||
            'Access Denied (403 Forbidden): Administrator role is required to access /admin.',
        }}
        replace
      />
    );
  }

  return children;
}
