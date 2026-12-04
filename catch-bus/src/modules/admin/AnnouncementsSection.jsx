import { useMemo, useState } from 'react';
import { Globe, Bus, Megaphone, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  StatusIndicator,
} from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import {
  deleteAnnouncement,
  publishAnnouncement,
  purgePastDayBusNotifications,
} from '../../services/notificationService';
import {
  NOTIFICATION_TYPE,
  NOTIFICATION_TYPE_LABELS,
  ROLES,
} from '../../utils/constants';
import { formatDateTime } from '../../utils/formatters';

export default function AnnouncementsSection({ buses, notifications }) {
  const { user, profile } = useAuth();
  const [form, setForm] = useState({
    scope: 'global',
    busId: '',
    type: NOTIFICATION_TYPE.GENERAL,
    title: '',
    message: '',
  });
  const [sending, setSending] = useState(false);

  const busMap = useMemo(
    () => Object.fromEntries(buses.map((b) => [b.id, b])),
    [buses]
  );

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!user?.uid) return;
    setSending(true);
    try {
      await publishAnnouncement({
        scope: form.scope,
        busId: form.scope === 'bus' ? form.busId : null,
        senderId: user.uid,
        senderRole: profile?.role || ROLES.ADMIN,
        title: form.title,
        message: form.message,
        type: form.type,
      });
      toast.success(
        form.scope === 'global'
          ? 'Global announcement broadcast to all users!'
          : 'Bus announcement sent!'
      );
      setForm((p) => ({ ...p, title: '', message: '' }));
    } catch (err) {
      toast.error(err?.message || 'Unable to publish announcement.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete announcement "${item.title}"?`)) return;
    try {
      await deleteAnnouncement(item);
      toast.success('Announcement deleted.');
    } catch (err) {
      toast.error(err?.message || 'Unable to delete announcement.');
    }
  };

  const handlePurgePastDays = async () => {
    try {
      const count = await purgePastDayBusNotifications();
      toast.success(
        count > 0
          ? `Cleared ${count} previous-day bus notification(s).`
          : 'No previous-day bus notifications to clear.'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to purge old notifications.');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
      {/* Compose Announcement */}
      <Card
        className="xl:col-span-2"
        title="Broadcast Announcement"
        subtitle="Delivered in real time via Firebase Realtime Database"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Audience Scope
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, scope: 'global', busId: '' }))}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  form.scope === 'global'
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Globe className="h-4 w-4" />
                Global (All Users)
              </button>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, scope: 'bus' }))}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  form.scope === 'bus'
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bus className="h-4 w-4" />
                Specific Bus
              </button>
            </div>
          </div>

          {form.scope === 'bus' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Bus *
              </label>
              <select
                required
                value={form.busId}
                onChange={(e) => setForm((p) => ({ ...p, busId: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">-- Select a bus --</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.busNumber} ({b.registrationNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Category
            </label>
            <select
              value={form.type}
              onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              {[
                NOTIFICATION_TYPE.GENERAL,
                NOTIFICATION_TYPE.SCHEDULE_CHANGE,
                NOTIFICATION_TYPE.DELAY,
                NOTIFICATION_TYPE.CANCELLATION,
                NOTIFICATION_TYPE.EMERGENCY,
              ].map((typeKey) => (
                <option key={typeKey} value={typeKey}>
                  {NOTIFICATION_TYPE_LABELS[typeKey]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Morning departure shifted by 15 mins"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Message *
            </label>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Provide clear instructions for students and drivers..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={sending} className="w-full" size="lg">
            <Send className="h-4 w-4" />
            Publish Announcement
          </Button>
        </form>
      </Card>

      {/* Live Announcement Feed */}
      <Card
        className="xl:col-span-3"
        title={`Broadcast History (${notifications.length})`}
        subtitle="Global & bus-targeted messages synced in real time"
        action={
          <Button size="sm" variant="secondary" onClick={handlePurgePastDays}>
            <Trash2 className="h-3.5 w-3.5" />
            Clear Past-Day Bus Alerts
          </Button>
        }
      >
        {notifications.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements sent yet"
            description="Messages published here appear immediately for connected drivers and students."
          />
        ) : (
          <div className="max-h-[560px] space-y-3 overflow-y-auto pr-1">
            {notifications.map((item) => {
              const targetBus = item.busId ? busMap[item.busId] : null;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusIndicator status={item.type} />
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {item.scope === 'global' ? (
                          <>
                            <Globe className="h-3 w-3" /> Global
                          </>
                        ) : (
                          <>
                            <Bus className="h-3 w-3" /> Bus{' '}
                            {targetBus?.busNumber || item.busId}
                          </>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(item.timestamp)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        title="Delete announcement"
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="mt-2.5 text-sm font-bold text-[#0F172A]">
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

