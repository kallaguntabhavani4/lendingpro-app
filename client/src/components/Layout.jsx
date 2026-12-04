import {
  Bell,
  Download,
  FileBarChart2,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Smartphone,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePWA } from '../hooks/usePWA';
import { notificationsApi } from '../services/api';

const navItems = [
  { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, end: true },
  { to: '/borrowers', label: 'Borrowers', shortLabel: 'Borrowers', icon: Users },
  { to: '/notifications', label: 'Due Alerts', shortLabel: 'Alerts', icon: Bell, showBadge: true },
  { to: '/reports', label: 'Reports', shortLabel: 'Reports', icon: FileBarChart2 },
];

export default function Layout() {
  const { admin, logout } = useAuth();
  const { canInstall, isIOS, isInstalled, isOnline, promptInstall } = usePWA();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [iosHelpOpen, setIosHelpOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();

  useEffect(() => {
    setSidebarOpen(false);
    const refreshUnread = () => {
      notificationsApi
        .list({ status: 'unread' })
        .then((res) => {
          setUnreadCount(res.unreadCount || 0);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const seen = JSON.parse(sessionStorage.getItem('mlms_seen_os_alerts') || '[]');
            const overdueUnread = (res.notifications || []).filter(
              (n) => n.notificationType === 'OVERDUE' && !seen.includes(n._id)
            );
            overdueUnread.slice(0, 3).forEach((n) => {
              new Notification('LendingPro — Not Paid Alert', {
                body: n.message,
                icon: '/icons/icon-192.png',
              });
              seen.push(n._id);
            });
            if (overdueUnread.length > 0) {
              sessionStorage.setItem('mlms_seen_os_alerts', JSON.stringify(seen));
            }
          }
        })
        .catch(() => {});
    };
    refreshUnread();
    window.addEventListener('mlms-alerts-updated', refreshUnread);
    return () => window.removeEventListener('mlms-alerts-updated', refreshUnread);
  }, [location.pathname]);

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">LendingPro</p>
            <p className="text-[11px] font-medium text-navy-200">Loan &amp; Repayment Suite</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-navy-100 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.showBadge && unreadCount > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}

        {(canInstall || isIOS) && !isInstalled && (
          <button
            type="button"
            onClick={() => (canInstall ? promptInstall() : setIosHelpOpen(true))}
            className="mt-4 flex w-full items-center gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Download className="h-4 w-4" />
            Install App
          </button>
        )}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-xl bg-white/5 px-3.5 py-3">
          <p className="truncate text-sm font-semibold text-white">{admin?.name || 'Admin'}</p>
          <p className="truncate text-xs text-navy-200">{admin?.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-navy-100 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {!isOnline && (
          <div className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-semibold text-navy-950">
            <WifiOff className="h-3.5 w-3.5" />
            You are currently offline. Live loan updates require an active connection.
          </div>
        )}

        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-navy-900 sm:text-base">
                Money Lending Management
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Track loans, repayments, and automated due-date reminders
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {(canInstall || isIOS) && !isInstalled && (
              <button
                type="button"
                onClick={() => (canInstall ? promptInstall() : setIosHelpOpen(true))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-navy-800"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            <Link
              to="/notifications"
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-navy-200 hover:bg-navy-50 hover:text-navy-900"
              title="Due Date Alerts"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile App Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition ${
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-navy-900'
                }`
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.showBadge && unreadCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </div>
              <span>{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* iOS Safari Add-to-Home-Screen Helper Modal */}
      {iosHelpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-navy-50 p-2 text-navy-900">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-navy-900">Install LendingPro on iOS</h3>
              </div>
              <button
                type="button"
                onClick={() => setIosHelpOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-600">
              <li>
                Tap the <strong>Share</strong> button at the bottom of Safari.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> to launch LendingPro in full-screen app mode.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setIosHelpOpen(false)}
              className="mt-5 w-full rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
