import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Hand,
  PauseCircle,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, StatusIndicator } from '../../../components/shared';
import { TRIP_STATUS, WAITING_STATUS } from '../../../utils/constants';
import {
  formatRelativeTime,
  formatShortDate,
  getLocalDateKey,
} from '../../../utils/formatters';
import {
  deleteMyWaitingStatus,
  setMyDailyAttendance,
  subscribeMyDailyAttendance,
  subscribeMyWaitingStatus,
  updateMyWaitingStatus,
} from '../services/studentService';

function formatCountdown(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function WaitingStatus({
  uid,
  busId,
  stopId,
  stopName,
  liveBus,
}) {
  const [record, setRecord] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(3);
  const [now, setNow] = useState(() => Date.now());

  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);
  const [todayIntent, setTodayIntent] = useState(null);
  const [tomorrowIntent, setTomorrowIntent] = useState(null);
  const [savingIntentKey, setSavingIntentKey] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!uid || !busId) {
      setRecord(null);
      setTodayIntent(null);
      setTomorrowIntent(null);
      return;
    }
    const unsubWaiting = subscribeMyWaitingStatus(
      busId,
      uid,
      (data) => setRecord(data),
      (err) => console.error('[WaitingStatus Error]', err)
    );
    const unsubToday = subscribeMyDailyAttendance(
      busId,
      todayKey,
      uid,
      setTodayIntent,
      (err) => console.error('[TodayAttendance Error]', err)
    );
    const unsubTomorrow = subscribeMyDailyAttendance(
      busId,
      tomorrowKey,
      uid,
      setTomorrowIntent,
      (err) => console.error('[TomorrowAttendance Error]', err)
    );

    return () => {
      unsubWaiting();
      unsubToday();
      unsubTomorrow();
    };
  }, [uid, busId, todayKey, tomorrowKey]);

  const currentTripId = liveBus?.tripId || null;
  const isTripFinished =
    liveBus?.status === TRIP_STATUS.COMPLETED ||
    liveBus?.status === TRIP_STATUS.CANCELLED;

  // Automatically ignore waiting records belonging to previous trips
  const belongsToCurrentTrip =
    !currentTripId || !record?.tripId || record.tripId === currentTripId;

  const isCurrentlyWaiting =
    !isTripFinished &&
    belongsToCurrentTrip &&
    record?.status === WAITING_STATUS.WAITING &&
    record?.stopId === stopId;

  const hasActiveHold =
    isCurrentlyWaiting &&
    Boolean(record?.isLate) &&
    Number(record?.holdUntil || 0) > now;

  const handleToggle = async (nextWaiting, holdMins = 0) => {
    setUpdating(true);
    try {
      await updateMyWaitingStatus({
        busId,
        uid,
        stopId,
        tripId: currentTripId,
        isWaiting: nextWaiting,
        holdMinutes: holdMins,
      });
      if (!nextWaiting) {
        toast.success('Waiting / hold status cancelled.');
      } else if (holdMins > 0) {
        toast.success(
          `Hold requested for ${holdMins} min! Driver sees your request at ${stopName}.`
        );
      } else {
        toast.success(
          `Marked Present / Coming at ${stopName}! Driver sees updated count.`
        );
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to update waiting status.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteWaiting = async () => {
    setUpdating(true);
    try {
      await deleteMyWaitingStatus({ busId, uid });
      toast.success('Waiting check-in cleared.');
    } catch (err) {
      toast.error(err?.message || 'Unable to clear waiting record.');
    } finally {
      setUpdating(false);
    }
  };

  const handleAttendanceUpdate = async (dateKey, label, nextStatus) => {
    setSavingIntentKey(dateKey);
    try {
      await setMyDailyAttendance({
        busId,
        dateKey,
        uid,
        stopId,
        status: nextStatus,
      });
      toast.success(
        `${label}: Updated to ${
          nextStatus === 'COMING' ? 'Coming by Bus' : 'Not Coming'
        }`
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to update daily attendance.');
    } finally {
      setSavingIntentKey('');
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Live Boarding Check-In (Present / Late Hold)
                </h3>
                <StatusIndicator
                  status={isCurrentlyWaiting ? 'active' : 'inactive'}
                  label={
                    hasActiveHold
                      ? `Late Hold (${formatCountdown(record.holdUntil - now)})`
                      : isCurrentlyWaiting
                      ? 'Present / Coming'
                      : 'Not Checked In'
                  }
                />
              </div>
              <p className="text-xs text-slate-500">
                Tap <strong>Present / Coming</strong> so your driver knows you are at{' '}
                <strong>{stopName || 'your stop'}</strong>.
                {isCurrentlyWaiting && record?.updatedAt && (
                  <span className="ml-1 text-slate-400">
                    (Updated {formatRelativeTime(record.updatedAt)})
                  </span>
                )}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isCurrentlyWaiting ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => handleToggle(false)}
                    loading={updating}
                    className="w-full border-red-200 text-[#DC2626] hover:bg-red-50 sm:w-auto"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDeleteWaiting}
                    disabled={updating}
                    title="Delete waiting check-in"
                  >
                    <Trash2 className="h-4 w-4 text-slate-500 hover:text-[#DC2626]" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="success"
                    onClick={() => handleToggle(true, 0)}
                    loading={updating}
                    disabled={!busId || !stopId || isTripFinished}
                    className="w-full sm:w-auto"
                  >
                    {isTripFinished ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Trip Finished
                      </>
                    ) : (
                      <>
                        <Hand className="h-4 w-4" />
                        I Am Present / Coming
                      </>
                    )}
                  </Button>
                  {record && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleDeleteWaiting}
                      disabled={updating}
                      title="Delete saved waiting status"
                    >
                      <Trash2 className="h-4 w-4 text-slate-400 hover:text-[#DC2626]" />
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Running Late? Request Bus Hold at Stop (1, 2, 5 min or Custom) */}
          {!isTripFinished && busId && stopId && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                  <PauseCircle className="h-4 w-4 text-[#F59E0B]" />
                  Running Late? Ask Driver to Hold Bus at {stopName}
                </p>
                {hasActiveHold && (
                  <span className="font-mono text-xs font-bold text-amber-900">
                    Holding for {formatCountdown(record.holdUntil - now)}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {[1, 2, 5].map((mins) => (
                  <Button
                    key={mins}
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={updating}
                    onClick={() => handleToggle(true, mins)}
                    className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Hold {mins} min
                  </Button>
                ))}

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="h-8 w-16 rounded-lg border border-amber-300 bg-white px-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                    aria-label="Custom hold minutes"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={updating || Number(customMinutes) < 1}
                    onClick={() =>
                      handleToggle(
                        true,
                        Math.min(15, Math.max(1, Number(customMinutes) || 1))
                      )
                    }
                  >
                    Hold Custom (min)
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Daily Travel Schedule: This Morning (editable) & Tomorrow (advance confirmation) */}
      <Card
        title="Daily Travel Plan (Morning & Tomorrow)"
        subtitle="Confirm the day before if you are coming tomorrow, or edit your morning status anytime"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Today Morning */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                <Sun className="h-4 w-4 text-[#F59E0B]" />
                This Morning ({formatShortDate(0)})
              </span>
              <StatusIndicator
                status={
                  todayIntent?.status === 'COMING'
                    ? 'active'
                    : todayIntent?.status === 'NOT_COMING'
                    ? 'BREAKDOWN'
                    : 'NOT_STARTED'
                }
                label={
                  todayIntent?.status === 'COMING'
                    ? 'Coming'
                    : todayIntent?.status === 'NOT_COMING'
                    ? 'Not Coming'
                    : 'Not Set'
                }
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={todayIntent?.status === 'COMING' ? 'success' : 'secondary'}
                loading={savingIntentKey === todayKey}
                onClick={() =>
                  handleAttendanceUpdate(todayKey, 'This Morning', 'COMING')
                }
              >
                Coming Morning
              </Button>
              <Button
                type="button"
                size="sm"
                variant={todayIntent?.status === 'NOT_COMING' ? 'danger' : 'secondary'}
                loading={savingIntentKey === todayKey}
                onClick={() =>
                  handleAttendanceUpdate(todayKey, 'This Morning', 'NOT_COMING')
                }
              >
                Not Coming
              </Button>
            </div>
          </div>

          {/* Tomorrow (Day Before Confirmation) */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                <Calendar className="h-4 w-4 text-[#2563EB]" />
                Tomorrow ({formatShortDate(1)})
              </span>
              <StatusIndicator
                status={
                  tomorrowIntent?.status === 'COMING'
                    ? 'active'
                    : tomorrowIntent?.status === 'NOT_COMING'
                    ? 'BREAKDOWN'
                    : 'NOT_STARTED'
                }
                label={
                  tomorrowIntent?.status === 'COMING'
                    ? 'Coming'
                    : tomorrowIntent?.status === 'NOT_COMING'
                    ? 'Not Coming'
                    : 'Not Set'
                }
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={tomorrowIntent?.status === 'COMING' ? 'success' : 'secondary'}
                loading={savingIntentKey === tomorrowKey}
                onClick={() =>
                  handleAttendanceUpdate(tomorrowKey, 'Tomorrow', 'COMING')
                }
              >
                Coming Tomorrow
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tomorrowIntent?.status === 'NOT_COMING' ? 'danger' : 'secondary'}
                loading={savingIntentKey === tomorrowKey}
                onClick={() =>
                  handleAttendanceUpdate(tomorrowKey, 'Tomorrow', 'NOT_COMING')
                }
              >
                Not Coming
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
