import { LogOut, Navigation, Radio } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';

/**
 * Placeholder Driver Dashboard for Member 2 (branch: feature/driver-tracking).
 * Member 2 should replace/expand this module while adhering to docs/CONTRACT.md.
 */
export default function DriverDashboard() {
  const { profile, user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">Driver Workspace</h1>
              <p className="text-xs text-slate-500">
                Signed in as {profile?.name || user?.email} ({profile?.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusIndicator status="NOT_STARTED" />
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </header>

        <Card
          title="Driver Tracking Module Placeholder"
          subtitle="Branch: feature/driver-tracking — Owned by Member 2"
        >
          <div className="space-y-4 text-sm text-slate-600">
            <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
              <Radio className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <div>
                <p className="font-semibold">Integration Ready</p>
                <p className="mt-1">
                  Authentication, role verification, Firebase Realtime Database rules, and shared UI
                  components are active. Implement live GPS/Simulation broadcasting to{' '}
                  <code>liveBuses/{'{busId}'}</code>, trip lifecycle updates to{' '}
                  <code>trips/{'{busId}/{tripId}'}</code>, and bus alerts to{' '}
                  <code>notifications/buses/{'{busId}'}</code> per <code>docs/CONTRACT.md</code>.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

