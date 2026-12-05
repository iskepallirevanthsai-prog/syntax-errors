import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Hand,
  PauseCircle,
  Play,
  Square,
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
  subscribeMyRecentDailyAttendance,
  subscribeMyWaitingStatus,
  updateMyWaitingStatus,
  updateStudentBusLifecycleDates,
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
  studentRecord = null,
}) {
  const [record, setRecord] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(3);
  const [now, setNow] = useState(() => Date.now());

  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);
  const recentDateKeys = useMemo(
    () => [-4, -3, -2, -1, 0, 1, 2].map((offset) => getLocalDateKey(offset)),
    [todayKey]
  );

  const [attendanceMap, setAttendanceMap] = useState({});
  const [customAttendanceDate, setCustomAttendanceDate] = useState(todayKey);
  const [savingIntentKey, setSavingIntentKey] = useState('');

  // Bus lifecycle dates state (Stop & Restart)
  const [stopDateInput, setStopDateInput] = useState(
    studentRecord?.busStoppedDate || todayKey
  );
  const [resumeDateInput, setResumeDateInput] = useState(
    studentRecord?.busResumeDate || tomorrowKey
  );
  const [lifecycleNote, setLifecycleNote] = useState('');
  const [savingLifecycle, setSavingLifecycle] = useState(false);

  const todayIntent = attendanceMap[todayKey] || null;
  const tomorrowIntent = attendanceMap[tomorrowKey] || null;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (studentRecord?.busStoppedDate) {
      setStopDateInput(studentRecord.busStoppedDate);
    }
    if (studentRecord?.busResumeDate) {
      setResumeDateInput(studentRecord.busResumeDate);
    }
  }, [studentRecord?.busStoppedDate, studentRecord?.busResumeDate]);

  useEffect(() => {
    if (!uid || !busId) {
      setRecord(null);
      setAttendanceMap({});
      return;
    }
    const unsubWaiting = subscribeMyWaitingStatus(
      busId,
      uid,
      (data) => setRecord(data),
      (err) => console.error('[WaitingStatus Error]', err)
    );
    const allKeys = Array.from(new Set([...recentDateKeys, customAttendanceDate].filter(Boolean)));
    const unsubRecent = subscribeMyRecentDailyAttendance(
      busId,
      uid,
      allKeys,
      setAttendanceMap,
      (err) => console.warn('[DailyAttendance Error]', err)
    );

    return () => {
      unsubWaiting();
      unsubRecent();
    };
  }, [uid, busId, recentDateKeys, customAttendanceDate]);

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

  const handleStopBusDates = async () => {
    if (!stopDateInput) {
      toast.error('Select the date you want to stop taking the bus.');
      return;
    }
    setSavingLifecycle(true);
    try {
      await updateStudentBusLifecycleDates({
        uid,
        busId,
        stopId,
        action: 'STOPPED',
        date: stopDateInput,
        resumeDate: resumeDateInput || null,
        note: lifecycleNote,
      });
      toast.success(
        resumeDateInput
          ? `Bus paused from ${stopDateInput} until ${resumeDateInput}.`
          : `Bus marked stopped from ${stopDateInput}.`
      );
      setLifecycleNote('');
    } catch (err) {
      toast.error(err?.message || 'Unable to save stop date.');
    } finally {
      setSavingLifecycle(false);
    }
  };

  const handleRestartBusDate = async () => {
    if (!resumeDateInput) {
      toast.error('Select the date you want to start taking the bus again.');
      return;
    }
    setSavingLifecycle(true);
    try {
      await updateStudentBusLifecycleDates({
        uid,
        busId,
        stopId,
        action: 'RESUMED',
        date: resumeDateInput,
        note: lifecycleNote,
      });
      toast.success(`Bus restart date set to ${resumeDateInput}!`);
      setLifecycleNote('');
    } catch (err) {
      toast.error(err?.message || 'Unable to save restart date.');
    } finally {
      setSavingLifecycle(false);
    }
  };

  const lifecycleEntries = useMemo(() => {
    const raw = studentRecord?.busLifecycleLog;
    if (!raw || typeof raw !== 'object') return [];
    return Object.entries(raw)
      .map(([id, item]) => ({ id, ...item }))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [studentRecord?.busLifecycleLog]);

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

        {/* 7-Day Daily Attendance History + Custom Date Update */}
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#0F172A]">
              7-Day Daily Attendance Record
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customAttendanceDate}
                onChange={(e) => setCustomAttendanceDate(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-[11px] focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="success"
                loading={savingIntentKey === customAttendanceDate}
                onClick={() =>
                  handleAttendanceUpdate(customAttendanceDate, customAttendanceDate, 'COMING')
                }
              >
                Mark Coming
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                loading={savingIntentKey === customAttendanceDate}
                onClick={() =>
                  handleAttendanceUpdate(customAttendanceDate, customAttendanceDate, 'NOT_COMING')
                }
              >
                Mark Off
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {[-4, -3, -2, -1, 0, 1, 2].map((offset) => {
              const dk = getLocalDateKey(offset);
              const entry = attendanceMap[dk];
              const isComing = entry?.status === 'COMING';
              const isOff = entry?.status === 'NOT_COMING';
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setCustomAttendanceDate(dk)}
                  className={`rounded-xl border p-2 text-[10px] transition-all ${
                    customAttendanceDate === dk
                      ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                      : 'border-slate-200'
                  } ${
                    isComing
                      ? 'bg-emerald-50 text-[#16A34A]'
                      : isOff
                      ? 'bg-red-50 text-[#DC2626]'
                      : 'bg-white text-slate-500'
                  }`}
                >
                  <p className="font-bold">
                    {offset === 0 ? 'Today' : offset === 1 ? 'Tmrw' : dk.slice(5)}
                  </p>
                  <p className="mt-1 font-extrabold">
                    {isComing ? '✓ In' : isOff ? '✕ Off' : '—'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Bus Pass Lifecycle: Joined Date, Stop Bus Date & Restart Again Date */}
      <Card
        title={
          <span className="inline-flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#2563EB]" />
            Bus Membership Dates (Joined • Stop • Start Again)
          </span>
        }
        subtitle="Track when you joined the bus, schedule a stop/leave date, or set your restart date"
        action={
          <StatusIndicator
            status={
              studentRecord?.busServiceState === 'STOPPED'
                ? 'BREAKDOWN'
                : studentRecord?.busServiceState === 'PAUSED'
                ? 'DELAYED'
                : 'active'
            }
            label={studentRecord?.busServiceState || 'ACTIVE'}
          />
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <p className="text-[11px] text-slate-500">Bus Joined / Started On</p>
              <p className="mt-1 font-bold text-[#0F172A]">
                {studentRecord?.busJoinedDate || todayKey}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs">
              <p className="text-[11px] text-amber-800">Stopped / Leave From Date</p>
              <p className="mt-1 font-bold text-[#0F172A]">
                {studentRecord?.busStoppedDate || 'Active (Not Stopped)'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
              <p className="text-[11px] text-[#16A34A]">Restart / Start Again Date</p>
              <p className="mt-1 font-bold text-[#0F172A]">
                {studentRecord?.busResumeDate || '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Stop Bus Date
              </label>
              <input
                type="date"
                value={stopDateInput}
                onChange={(e) => setStopDateInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Start Again / Restart Date
              </label>
              <input
                type="date"
                value={resumeDateInput}
                onChange={(e) => setResumeDateInput(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Reason / Note (Optional)
              </label>
              <input
                type="text"
                value={lifecycleNote}
                onChange={(e) => setLifecycleNote(e.target.value)}
                placeholder="e.g., Vacation / Exams / Shifting"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="danger"
              loading={savingLifecycle}
              onClick={handleStopBusDates}
            >
              <Square className="h-3.5 w-3.5" />
              Stop / Pause Bus from {stopDateInput || 'Date'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="success"
              loading={savingLifecycle}
              onClick={handleRestartBusDate}
            >
              <Play className="h-3.5 w-3.5" />
              Start Again on {resumeDateInput || 'Date'}
            </Button>
          </div>

          {lifecycleEntries.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Bus Start / Stop Timeline
              </p>
              <div className="flex flex-wrap gap-1.5">
                {lifecycleEntries.slice(0, 6).map((item) => (
                  <span
                    key={item.id}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      item.action === 'STOPPED'
                        ? 'border-red-200 bg-red-50 text-[#DC2626]'
                        : item.action === 'RESUMED'
                        ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                        : 'border-blue-200 bg-blue-50 text-[#2563EB]'
                    }`}
                  >
                    {item.action}: {item.date}
                    {item.resumeDate ? ` → Restart: ${item.resumeDate}` : ''}
                    {item.note ? ` (${item.note})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
