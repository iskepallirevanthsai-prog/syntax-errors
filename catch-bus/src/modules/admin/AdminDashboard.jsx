import { LogOut, ShieldCheck } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';

/**
 * Starter Admin Dashboard placeholder on `main`.
 * Full administrator suite is developed on `feature/admin-backend`.
 */
export default function AdminDashboard() {
  const { profile, user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">Catch Bus Admin</h1>
              <p className="text-xs text-slate-500">
                Signed in as {profile?.name || user?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusIndicator status="active" />
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </header>

        <Card
          title="Starter Foundation Active"
          subtitle="Full Administrator Dashboard is implemented on branch feature/admin-backend"
        >
          <p className="text-sm text-slate-600">
            Shared Firebase configuration, role-based protected routing, database security rules,
            and shared UI primitives are ready.
          </p>
        </Card>
      </div>
    </div>
  );
}

