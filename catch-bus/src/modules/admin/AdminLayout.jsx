import { useState } from 'react';
import {
  Bus,
  LayoutDashboard,
  MapPin,
  Megaphone,
  Menu,
  Navigation,
  Route as RouteIcon,
  Settings,
  Users,
  UserCheck,
  History,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { StatusIndicator } from '../../components/shared';

export const ADMIN_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'live-fleet', label: 'Live Fleet Tracking', icon: Navigation },
  { id: 'buses', label: 'Bus Management', icon: Bus },
  { id: 'drivers', label: 'Driver Management', icon: UserCheck },
  { id: 'routes', label: 'Route Management', icon: RouteIcon },
  { id: 'students', label: 'Student Management', icon: Users },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'trips', label: 'Trip History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout({
  activeTab,
  onSelectTab,
  collegeName,
  activeBusCount = 0,
  pendingStopRequestsCount = 0,
  children,
}) {
  const { profile, user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = ADMIN_NAV_ITEMS.find((n) => n.id === activeTab) || ADMIN_NAV_ITEMS[0];

  const handleSelect = (id) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-3">
          <img
            src="/logo.jpg"
            alt="Catch Bus Logo"
            className="glass-logo-3d h-10 w-10 rounded-xl object-contain p-0.5"
          />
          <div>
            <p className="text-sm font-bold tracking-tight text-white">Catch Bus</p>
            <p className="text-[11px] text-slate-400">Admin Console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Campus Pill */}
      <div className="mx-4 mt-4 rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
          <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
          <span className="truncate">{collegeName || 'Main College Campus'}</span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Admin Navigation">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${isActive
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all ${
                    isActive
                      ? 'bg-white/20 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] backdrop-blur-md'
                      : 'glass-icon-3d-dark text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span>{item.label}</span>
              </span>
              {item.id === 'live-fleet' && activeBusCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                >
                  {activeBusCount}
                </span>
              )}
              {item.id === 'students' && pendingStopRequestsCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-500/25 text-amber-300'
                    }`}
                >
                  {pendingStopRequestsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Profile Footer */}
      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-blue-300">
            {(profile?.name || 'A').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {profile?.name || 'Transport Admin'}
            </p>
            <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-68 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-[#0F172A] sm:text-lg">
                {currentNav.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Track. Connect. Catch Your Bus.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusIndicator status="live" label="RTDB Connected" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

