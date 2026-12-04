const STATUS_STYLES = {
  // Operational / Account statuses
  active: {
    bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dot: 'bg-[#16A34A]',
    label: 'Active',
  },
  inactive: {
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Inactive',
  },
  suspended: {
    bg: 'bg-red-50 text-[#DC2626] border-red-200',
    dot: 'bg-[#DC2626]',
    label: 'Suspended',
  },
  maintenance: {
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-[#F59E0B]',
    label: 'Maintenance',
  },

  // Trip statuses
  NOT_STARTED: {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Not Started',
  },
  ON_ROUTE: {
    bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dot: 'bg-[#16A34A]',
    label: 'On Route',
  },
  DELAYED: {
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-[#F59E0B]',
    label: 'Delayed',
  },
  BREAKDOWN: {
    bg: 'bg-red-50 text-[#DC2626] border-red-200',
    dot: 'bg-[#DC2626]',
    label: 'Breakdown',
  },
  COMPLETED: {
    bg: 'bg-blue-50 text-[#2563EB] border-blue-200',
    dot: 'bg-[#2563EB]',
    label: 'Completed',
  },
  CANCELLED: {
    bg: 'bg-slate-100 text-slate-600 border-slate-300',
    dot: 'bg-slate-500',
    label: 'Cancelled',
  },

  // Live telemetry freshness
  live: {
    bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dot: 'bg-[#16A34A] animate-pulse',
    label: 'Live',
  },
  stale: {
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-[#F59E0B]',
    label: 'Stale',
  },
  offline: {
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Offline',
  },

  // Tracking modes
  LIVE_GPS: {
    bg: 'bg-blue-50 text-[#2563EB] border-blue-200',
    dot: 'bg-[#2563EB]',
    label: 'Live GPS',
  },
  SIMULATION: {
    bg: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-500',
    label: 'Simulation',
  },

  // Notification types
  SCHEDULE_CHANGE: {
    bg: 'bg-blue-50 text-[#2563EB] border-blue-200',
    dot: 'bg-[#2563EB]',
    label: 'Schedule Change',
  },
  DELAY: {
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-[#F59E0B]',
    label: 'Delay',
  },
  CANCELLATION: {
    bg: 'bg-red-50 text-[#DC2626] border-red-200',
    dot: 'bg-[#DC2626]',
    label: 'Cancellation',
  },
  EMERGENCY: {
    bg: 'bg-red-100 text-[#DC2626] border-red-300',
    dot: 'bg-[#DC2626] animate-ping',
    label: 'Emergency',
  },
  GENERAL: {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
    label: 'General',
  },
  TRIP_UPDATE: {
    bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dot: 'bg-[#16A34A]',
    label: 'Trip Update',
  },

  // Custom stop request statuses
  PENDING: {
    bg: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-[#F59E0B] animate-pulse',
    label: 'Pending Approval',
  },
  APPROVED: {
    bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    dot: 'bg-[#16A34A]',
    label: 'Approved',
  },
  REJECTED: {
    bg: 'bg-red-50 text-[#DC2626] border-red-200',
    dot: 'bg-[#DC2626]',
    label: 'Rejected',
  },
};

export default function StatusIndicator({ status, label, className = '' }) {
  const config = STATUS_STYLES[status] || {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    label: status || 'Unknown',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${config.bg} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      <span>{label || config.label}</span>
    </span>
  );
}

