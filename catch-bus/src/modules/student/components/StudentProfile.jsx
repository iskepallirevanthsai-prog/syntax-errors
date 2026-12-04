import { Bus, Hash, LogOut, Mail, MapPin, RefreshCw, ShieldCheck, User } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../../components/shared';

export default function StudentProfile({
  user,
  profile,
  studentRecord,
  assignedBus,
  assignedRoute,
  assignedStop,
  onChangeSelection,
  onLogout,
}) {
  return (
    <div className="space-y-4">
      <Card title="Student Profile" subtitle="Account & assigned transportation details">
        <div className="space-y-4">
          <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB] text-lg font-bold text-white">
              {(studentRecord?.name || profile?.name || 'S').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                {studentRecord?.name || profile?.name || 'Student'}
              </h3>
              <p className="text-xs text-slate-500">{user?.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <StatusIndicator status={studentRecord?.status || profile?.status || 'active'} />
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  <ShieldCheck className="h-3 w-3 text-[#2563EB]" />
                  Role: {profile?.role || 'student'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <User className="h-3.5 w-3.5" /> Full Name
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {studentRecord?.name || profile?.name || '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Hash className="h-3.5 w-3.5" /> Roll Number
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {studentRecord?.rollNumber || '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Mail className="h-3.5 w-3.5" /> Verified Email
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                {user?.email || '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Bus className="h-3.5 w-3.5" /> Selected Bus
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {assignedBus
                  ? `${assignedBus.busNumber} (${assignedRoute?.name || 'Route'})`
                  : 'Not selected'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> Boarding Location
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {assignedStop
                  ? `${assignedStop.name} (Scheduled pickup: ${assignedStop.scheduledTime || '—'})`
                  : 'Not selected'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row">
            <Button
              variant="primary"
              onClick={onChangeSelection}
              className="flex-1"
            >
              <RefreshCw className="h-4 w-4" />
              Change Bus &amp; Stop
            </Button>
            <Button
              variant="secondary"
              onClick={onLogout}
              className="flex-1 border-red-200 text-[#DC2626] hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

