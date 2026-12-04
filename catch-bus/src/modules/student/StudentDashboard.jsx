import { Bus, LogOut, MapPin } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';

/**
 * Placeholder Student Dashboard for Member 3 (branch: feature/student-interface).
 * Member 3 should replace/expand this module while adhering to docs/CONTRACT.md.
 */
export default function StudentDashboard() {
  const { profile, user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white">
              <Bus className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">Student Portal</h1>
              <p className="text-xs text-slate-500">
                Signed in as {profile?.name || user?.email} ({profile?.role})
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
          title="Student Live Tracking Placeholder"
          subtitle="Branch: feature/student-interface — Owned by Member 3"
        >
          <div className="space-y-4 text-sm text-slate-600">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <div>
                <p className="font-semibold">Integration Ready</p>
                <p className="mt-1">
                  Student authentication and privacy-scoped RTDB rules are active. Subscribe to your
                  assigned bus in <code>liveBuses/{'{busId}'}</code>, route stops in{' '}
                  <code>routes/{'{routeId}'}</code>, announcements in <code>notifications/</code>,
                  and publish boarding intent to <code>waitingStatus/{'{busId}/{uid}'}</code> per{' '}
                  <code>docs/CONTRACT.md</code>.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

