import { useMemo, useState } from 'react';
import { Bell, Bus, CheckCheck, Globe, MapPin, Trash2 } from 'lucide-react';
import { Button, Card, EmptyState, StatusIndicator } from '../../../components/shared';
import { formatDateTime, formatRelativeTime } from '../../../utils/formatters';

export default function NotificationCenter({
  notifications = [],
  readSet,
  unreadCount = 0,
  assignedBusNumber,
  assignedStopId,
  onMarkAsRead,
  onMarkAllRead,
  onDismissNotification,
  onClearRead,
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'bus' | 'global' | 'stop'

  const filtered = useMemo(() => {
    if (filter === 'bus') return notifications.filter((n) => n.scope === 'bus');
    if (filter === 'global') return notifications.filter((n) => n.scope === 'global');
    if (filter === 'stop') {
      return notifications.filter(
        (n) => n.stopId && assignedStopId && n.stopId === assignedStopId
      );
    }
    return notifications;
  }, [notifications, filter, assignedStopId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'bus', label: `Bus ${assignedBusNumber || ''}`.trim() },
            { id: 'global', label: 'Global' },
            { id: 'stop', label: 'My Stop' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <Button size="sm" variant="secondary" onClick={onMarkAllRead}>
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read ({unreadCount})
            </Button>
          )}
          {notifications.some((n) => readSet.has(n.id)) && onClearRead && (
            <Button size="sm" variant="ghost" onClick={onClearRead}>
              <Trash2 className="h-3.5 w-3.5 text-slate-500" />
              Clear Read
            </Button>
          )}
        </div>
      </div>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Trip updates, delays, schedule changes, and campus announcements will appear here automatically."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isRead = readSet.has(item.id);
              const isStopSpecific = Boolean(item.stopId && item.stopId === assignedStopId);

              return (
                <div
                  key={item.id}
                  onClick={() => onMarkAsRead(item.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition-all ${
                    isRead
                      ? 'border-slate-200 bg-white'
                      : 'border-blue-200 bg-blue-50/50 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isRead && (
                        <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                      )}
                      <StatusIndicator status={item.type} />
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {item.scope === 'global' ? (
                          <>
                            <Globe className="h-3 w-3" /> Global
                          </>
                        ) : (
                          <>
                            <Bus className="h-3 w-3" /> Bus {assignedBusNumber || item.busId}
                          </>
                        )}
                      </span>
                      {isStopSpecific && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#16A34A]">
                          <MapPin className="h-3 w-3" /> Your Stop
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[11px] text-slate-400"
                        title={formatDateTime(item.timestamp)}
                      >
                        {formatRelativeTime(item.timestamp)}
                      </span>
                      {onDismissNotification && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDismissNotification(item.id);
                          }}
                          title="Delete from my inbox"
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h4 className="mt-2 text-sm font-bold text-[#0F172A]">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.message}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

