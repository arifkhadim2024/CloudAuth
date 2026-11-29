import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ApiError, adminApi } from '../api/client';
import { useAuth } from '../context/AuthContext';

const ACTION_BADGE_STYLES = {
  USER_REGISTERED: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30',
  USER_LOGIN: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
  LOGIN_FAILED: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
  ACCESS_DENIED: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
  ROLE_CHANGED: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30',
};

export default function AdminPage() {
  const { user: currentAdmin, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const handleAuthError = useCallback(
    async (err) => {
      if (err instanceof ApiError && err.status === 403) {
        await refreshProfile();
        navigate('/dashboard', {
          replace: true,
          state: {
            accessDenied: true,
            attemptedPath: '/admin',
            message: err.message,
          },
        });
        return true;
      }
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login', { replace: true });
        return true;
      }
      return false;
    },
    [navigate, refreshProfile]
  );

  const fetchAdminData = useCallback(
    async (isInitial = false) => {
      setError('');
      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const [usersData, logsData] = await Promise.all([
          adminApi.listUsers(),
          adminApi.getAuditLogs(100),
        ]);
        setUsers(usersData);
        setAuditLogs(logsData);
      } catch (err) {
        const handled = await handleAuthError(err);
        if (!handled) {
          setError(err.message || 'Failed to load administrative data.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleAuthError]
  );

  useEffect(() => {
    fetchAdminData(true);
  }, [fetchAdminData]);

  const handleRoleChange = async (targetUser, nextRole) => {
    if (targetUser.role === nextRole) return;
    setError('');
    setUpdatingId(targetUser.id);
    try {
      await adminApi.updateUserRole(targetUser.id, nextRole);
      await fetchAdminData(false);
    } catch (err) {
      const handled = await handleAuthError(err);
      if (!handled) {
        setError(err.message || 'Unable to update user role.');
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            <span>Restricted Admin Panel</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">Identity &amp; RBAC Administration</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage user roles and inspect real-time authentication &amp; authorization audit logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchAdminData(false)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">Registered Users ({users.length})</h2>
          </div>
          <code className="text-xs text-slate-400">GET /api/admin/users</code>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800 text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">Username</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">Created</th>
                <th className="px-6 py-3 text-right">Role Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    Loading registered users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentAdmin?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-6 py-3.5 font-mono text-slate-400">#{u.id}</td>
                      <td className="px-6 py-3.5 font-medium text-white">
                        {u.username}
                        {isSelf && (
                          <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-slate-300">{u.email}</td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                            u.role === 'admin'
                              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                              : 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-slate-400">
                        {new Date(u.created_at).toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <select
                          aria-label={`Role for ${u.username}`}
                          value={u.role}
                          disabled={updatingId === u.id || isSelf}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-semibold text-white">Security Audit Logs</h2>
          </div>
          <code className="text-xs text-slate-400">GET /api/admin/audit-logs</code>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800 text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Actor</th>
                <th className="px-6 py-3">Target</th>
                <th className="px-6 py-3">Details</th>
                <th className="px-6 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    Loading audit logs...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No audit log entries recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30">
                    <td className="whitespace-nowrap px-6 py-3 text-xs text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          ACTION_BADGE_STYLES[log.action] ||
                          'bg-slate-800 text-slate-300 ring-1 ring-slate-700'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-200">{log.actor_username || '—'}</td>
                    <td className="px-6 py-3 text-slate-300">{log.target_username || '—'}</td>
                    <td className="px-6 py-3 text-slate-300">{log.details || '—'}</td>
                    <td className="px-6 py-3 font-mono text-xs text-slate-400">
                      {log.ip_address || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
