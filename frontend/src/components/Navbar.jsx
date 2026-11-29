import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = (path) => {
    const active = location.pathname === path;
    return `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to={isAuthenticated ? '/dashboard' : '/login'} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-lg shadow-indigo-500/25">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-white">CloudAuth</span>
            <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-cyan-300">
              RBAC
            </span>
          </div>
        </Link>

        {isAuthenticated ? (
          <div className="flex items-center gap-3">
            <nav className="flex items-center gap-1.5">
              <Link to="/dashboard" className={navLinkClass('/dashboard')}>
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Link>
              <Link to="/admin" className={navLinkClass('/admin')}>
                {isAdmin ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
                <span>Admin Panel</span>
              </Link>
            </nav>

            <div className="hidden h-6 w-px bg-slate-800 sm:block" />

            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-sm text-slate-300">{user.username}</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                  isAdmin
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                }`}
              >
                {user.role}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link to="/login" className={navLinkClass('/login')}>
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-500"
            >
              Create Account
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
