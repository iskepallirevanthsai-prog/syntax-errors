import { get, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../../../config/firebase';
import {
  BUS_STATUS,
  DEFAULT_COLLEGE_SETTINGS,
  ROUTE_STATUS,
  USER_STATUS,
  WAITING_STATUS,
} from '../../../utils/constants';
import {
  computeProRataAnnualFee,
  estimateMonthsSince,
  getLocalDateKey,
  normalizeStops,
} from '../../../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeStudentRecord(uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `students/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? { uid, ...snapshot.val() } : null);
    },
    onError
  );
}

export function subscribeActiveBuses(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'buses'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val)
        .map(([id, bus]) => ({ id, ...bus }))
        .filter((b) => b.status === BUS_STATUS.ACTIVE);
      list.sort((a, b) => String(a.busNumber || '').localeCompare(String(b.busNumber || '')));
      callback(list);
    },
    onError
  );
}

export function subscribeActiveRoutes(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'routes'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val)
        .map(([id, route]) => ({
          id,
          ...route,
          orderedStops: normalizeStops(route.stops),
        }))
        .filter((r) => r.status !== ROUTE_STATUS.INACTIVE);
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    onError
  );
}

/**
 * Subscribe ONLY to the driver's public display name (email/phone stay private per RTDB rules).
 */
export function subscribeDriverPublicName(driverId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `drivers/${driverId}/name`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

export function subscribeCollegeSettingsForStudent(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'settings/college'),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : DEFAULT_COLLEGE_SETTINGS);
    },
    onError
  );
}

export function subscribeLiveBus(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `liveBuses/${busId}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

/**
 * Subscribe ONLY to the current student's own waiting record (students cannot read peers).
 */
export function subscribeMyWaitingStatus(busId, uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `waitingStatus/${busId}/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

/**
 * Save student onboarding / bus & stop selection after validating against active routes.
 * Respects RTDB rules: student cannot alter `status` or `role`.
 */
export async function saveStudentSelection({
  uid,
  name,
  rollNumber,
  passengerType = 'student',
  department = '',
  busId,
  stopId,
  existingStatus = USER_STATUS.ACTIVE,
  buses = [],
  routes = [],
}) {
  const database = ensureDb();
  if (!uid) throw new Error('Authenticated UID is required.');

  const cleanName = String(name || '').trim();
  const cleanRoll = String(rollNumber || '').trim().toUpperCase();
  const cleanType = passengerType === 'faculty' ? 'faculty' : 'student';
  const cleanDept = String(department || '').trim();

  if (!cleanName || !cleanRoll) {
    throw new Error('Name and ID / Roll Number are required.');
  }

  const targetBus = buses.find((b) => b.id === busId && b.status === BUS_STATUS.ACTIVE);
  if (!targetBus) {
    throw new Error('Selected bus is unavailable or inactive.');
  }

  const targetRoute = routes.find((r) => r.id === targetBus.routeId);
  const validStop = targetRoute?.orderedStops?.find((s) => s.id === stopId);
  if (!targetRoute || !validStop) {
    throw new Error('Selected boarding stop does not belong to the chosen bus route.');
  }

  // Compute pro-rata adjusted annual fee automatically if switching stops after riding prior months
  let prevRecord = null;
  try {
    const snap = await get(ref(database, `students/${uid}`));
    if (snap.exists()) prevRecord = snap.val();
  } catch {
    prevRecord = null;
  }

  const newStopFee = Math.max(0, Number(validStop.annualFee) || 0);
  let resolvedAnnualFee = newStopFee;
  let adjustmentNote = prevRecord?.feeAdjustmentNote || null;
  const isStopChanged = Boolean(prevRecord?.stopId && prevRecord.stopId !== validStop.id);

  if (isStopChanged && Number(prevRecord?.annualFee) > 0) {
    const monthsUsed = prevRecord?.stopAssignedAt
      ? estimateMonthsSince(prevRecord.stopAssignedAt)
      : 0;
    if (monthsUsed > 0) {
      const proRata = computeProRataAnnualFee({
        oldAnnualFee: prevRecord.annualFee,
        newAnnualFee: newStopFee,
        monthsUsed,
        totalMonths: 12,
        paidAmount: prevRecord.paidAmount || 0,
      });
      resolvedAnnualFee = proRata.adjustedAnnualFee;
      adjustmentNote = proRata.note;
    } else {
      resolvedAnnualFee = newStopFee;
      adjustmentNote = null;
    }
  }

  const existingPaid = Math.max(0, Number(prevRecord?.paidAmount || 0));
  const nextCredit = Math.max(0, existingPaid - resolvedAnnualFee);
  const nextFeeStatus =
    resolvedAnnualFee > 0 && existingPaid >= resolvedAnnualFee
      ? 'paid'
      : existingPaid > 0
      ? 'partial'
      : 'pending';

  const todayStr = getLocalDateKey(0);
  const updates = {
    [`students/${uid}/name`]: cleanName,
    [`students/${uid}/rollNumber`]: cleanRoll,
    [`students/${uid}/passengerType`]: cleanType,
    [`students/${uid}/department`]: cleanDept || null,
    [`students/${uid}/busId`]: targetBus.id,
    [`students/${uid}/stopId`]: validStop.id,
    [`students/${uid}/annualFee`]: resolvedAnnualFee,
    [`students/${uid}/feeAdjustmentNote`]: adjustmentNote,
    [`students/${uid}/stopAssignedAt`]:
      isStopChanged || !prevRecord?.stopAssignedAt ? Date.now() : prevRecord.stopAssignedAt,
    [`students/${uid}/busJoinedDate`]: prevRecord?.busJoinedDate || todayStr,
    [`students/${uid}/busServiceState`]: prevRecord?.busServiceState || 'ACTIVE',
    [`students/${uid}/status`]: existingStatus || USER_STATUS.ACTIVE,
    [`users/${uid}/name`]: cleanName,
  };

  if (prevRecord && (existingPaid > 0 || prevRecord.feeStatus !== undefined)) {
    updates[`students/${uid}/feeStatus`] = nextFeeStatus;
    updates[`students/${uid}/creditAmount`] = nextCredit > 0 ? nextCredit : null;
  }

  await update(ref(database), updates);

  if (!prevRecord?.busJoinedDate) {
    const logRef = push(ref(database, `students/${uid}/busLifecycleLog`));
    await set(logRef, {
      action: 'JOINED',
      date: todayStr,
      note: `Joined Bus ${targetBus.busNumber} (${validStop.name})`,
      updatedAt: Date.now(),
    }).catch(() => {});
  }
}

export async function updateMyWaitingStatus({
  busId,
  uid,
  stopId,
  tripId = null,
  isWaiting = true,
  holdMinutes = 0,
}) {
  const database = ensureDb();
  if (!busId || !uid || !stopId) {
    throw new Error('Bus and boarding stop must be selected first.');
  }

  const parsedHold = Number(holdMinutes) || 0;
  const isLate = Boolean(isWaiting && parsedHold > 0);
  const holdUntil = isLate ? Date.now() + parsedHold * 60_000 : null;

  await set(ref(database, `waitingStatus/${busId}/${uid}`), {
    stopId,
    tripId: tripId || null,
    status: isWaiting ? WAITING_STATUS.WAITING : WAITING_STATUS.CANCELLED,
    isLate,
    holdMinutes: isLate ? parsedHold : 0,
    holdUntil,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMyWaitingStatus({ busId, uid }) {
  const database = ensureDb();
  if (!busId || !uid) return;
  await remove(ref(database, `waitingStatus/${busId}/${uid}`));
}

export async function clearStudentSelection({ uid, busId = null }) {
  const database = ensureDb();
  if (!uid) throw new Error('Authenticated UID is required.');
  const updates = {
    [`students/${uid}/busId`]: null,
    [`students/${uid}/stopId`]: null,
  };
  if (busId) {
    updates[`waitingStatus/${busId}/${uid}`] = null;
  }
  await update(ref(database), updates);
}

export function subscribeMyDailyAttendance(busId, dateKey, uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `dailyAttendance/${busId}/${dateKey}/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

export async function setMyDailyAttendance({ busId, dateKey, uid, stopId, status }) {
  const database = ensureDb();
  if (!busId || !dateKey || !uid || !stopId) {
    throw new Error('Bus, date, and boarding stop are required.');
  }
  await set(ref(database, `dailyAttendance/${busId}/${dateKey}/${uid}`), {
    stopId,
    status: status === 'NOT_COMING' ? 'NOT_COMING' : 'COMING',
    updatedAt: serverTimestamp(),
  });
}

/**
 * Subscribe to the signed-in student's daily attendance across a list of date keys (`YYYY-MM-DD`).
 */
export function subscribeMyRecentDailyAttendance(busId, uid, dateKeys = [], callback, onError) {
  const database = ensureDb();
  if (!busId || !uid || dateKeys.length === 0) {
    callback({});
    return () => {};
  }
  const map = {};
  const unsubs = dateKeys.map((dk) =>
    onValue(
      ref(database, `dailyAttendance/${busId}/${dk}/${uid}`),
      (snapshot) => {
        map[dk] = snapshot.exists() ? snapshot.val() : null;
        callback({ ...map });
      },
      onError
    )
  );
  return () => {
    unsubs.forEach((u) => typeof u === 'function' && u());
  };
}

/**
 * Update a student's bus membership lifecycle dates:
 * - action: 'STOPPED' (stopped taking bus on `date`, optional `resumeDate`)
 * - action: 'RESUMED' (start/resume taking bus on `date`)
 */
export async function updateStudentBusLifecycleDates({
  uid,
  busId = null,
  stopId = null,
  action, // 'STOPPED' | 'RESUMED'
  date,
  resumeDate = null,
  note = '',
}) {
  const database = ensureDb();
  if (!uid) throw new Error('Student UID is required.');
  if (!date) throw new Error('Select a valid date.');

  const todayStr = getLocalDateKey(0);
  const tomorrowStr = getLocalDateKey(1);
  const logRef = push(ref(database, `students/${uid}/busLifecycleLog`));

  const updates = {};
  if (action === 'STOPPED') {
    const cleanResume = resumeDate && String(resumeDate).trim() ? String(resumeDate).trim() : null;
    updates[`students/${uid}/busStoppedDate`] = date;
    updates[`students/${uid}/busResumeDate`] = cleanResume;
    updates[`students/${uid}/busServiceState`] = cleanResume ? 'PAUSED' : 'STOPPED';
    updates[`students/${uid}/busLifecycleLog/${logRef.key}`] = {
      action: 'STOPPED',
      date,
      resumeDate: cleanResume,
      note: String(note || '').trim() || null,
      updatedAt: Date.now(),
    };

    if (busId && stopId && (date === todayStr || date === tomorrowStr)) {
      updates[`dailyAttendance/${busId}/${date}/${uid}`] = {
        stopId,
        status: 'NOT_COMING',
        updatedAt: serverTimestamp(),
      };
    }
  } else {
    updates[`students/${uid}/busResumeDate`] = date;
    updates[`students/${uid}/busServiceState`] = date <= todayStr ? 'ACTIVE' : 'PAUSED';
    updates[`students/${uid}/busLifecycleLog/${logRef.key}`] = {
      action: 'RESUMED',
      date,
      note: String(note || '').trim() || null,
      updatedAt: Date.now(),
    };

    if (busId && stopId && (date === todayStr || date === tomorrowStr)) {
      updates[`dailyAttendance/${busId}/${date}/${uid}`] = {
        stopId,
        status: 'COMING',
        updatedAt: serverTimestamp(),
      };
    }
  }

  await update(ref(database), updates);
}

