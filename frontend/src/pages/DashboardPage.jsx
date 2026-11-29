import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, isAdmin, refreshProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(false);
  const [deniedBanner, setDeniedBanner] = useState(null);

  useEffect(() => {
    if (location.state?.accessDenied) {
      setDeniedBanner(
        location.state.message ||
          'Access Denied (403 Forbidden): Administrator privileges are required to access /admin.'
      );
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  const handleRefresh = async () => {
    setSyncing(true);
    await refreshProfile();
    setSyncing(false);
  };

  if (!user) return null;

  const permissions = [
    {
      endpoint: 'GET /api/user/profile',
      description: 'Read own user profile & live RBAC role',
      allowed: true,
    },
    {
      endpoint: 'GET /api/admin/users',
      description: 'View all registered user accounts',
      allowed: isAdmin,
    },
    {
      endpoint: 'PATCH /api/admin/users/:id/role',
      description: 'Promote or demote user roles',
      allowed: isAdmin,
    },
    {
      endpoint: 'GET /api/admin/audit-logs',
      description: 'Inspect authentication & RBAC security logs',
      allowed: isAdmin,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {deniedBanner && (
        <div
          role="alert"
          data-testid="access-denied-banner"
          className="flex items-start justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-200 shadow-lg shadow-rose-950/20"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h2 className="text-sm font-semibold text-rose-100">Access Denied — Redirected</h2>
              <p className="mt-0.5 text-sm text-rose-200/90">{deniedBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeniedBanner(null)}
            className="rounded-lg px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            User Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Welcome back, {user.username}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Authenticated via JWT bearer token &amp; backed by PostgreSQL RBAC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>Sync Role</span>
          </button>

          <Link
            to="/admin"
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              isAdmin
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
            }`}
          >
            {isAdmin ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span>{isAdmin ? 'Open Admin Panel' : 'Try Admin Panel (/admin)'}</span>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <UserIcon className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">Profile Details</h2>
          </div>

          <dl className="divide-y divide-slate-800/80 text-sm">
            <div className="flex justify-between py-3">
              <dt className="text-slate-400">User ID</dt>
              <dd className="font-mono text-slate-200">#{user.id}</dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-400">Username</dt>
              <dd className="font-medium text-white">{user.username}</dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-400">Email</dt>
              <dd className="text-slate-200">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-400">Assigned Role</dt>
              <dd>
                <span
                  data-testid="current-user-role"
                  className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                    isAdmin
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                      : 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                  }`}
                >
                  {user.role}
                </span>
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-400">Member Since</dt>
              <dd className="text-slate-300">{new Date(user.created_at).toLocaleString()}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-semibold text-white">Effective RBAC Permissions</h2>
          </div>

          <ul className="space-y-3">
            {permissions.map((perm) => (
              <li
                key={perm.endpoint}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div>
                  <code className="text-xs font-semibold text-indigo-300">{perm.endpoint}</code>
                  <p className="mt-0.5 text-xs text-slate-400">{perm.description}</p>
                </div>
                {perm.allowed ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Allowed
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-300">
                    <XCircle className="h-3.5 w-3.5" />
                    Denied
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
