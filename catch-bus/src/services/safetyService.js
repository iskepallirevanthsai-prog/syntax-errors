import { get, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { NOTIFICATION_TYPE, ROLES } from '../utils/constants';
import { getLocalDateKey } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

/**
 * Encode student pass payload for the Digital QR Boarding Pass.
 */
export function encodeStudentQrPayload({
  uid,
  name,
  rollNumber,
  busId,
  stopId,
  stopName = '',
}) {
  return JSON.stringify({
    app: 'CATCH_BUS_PASS',
    v: 1,
    uid,
    roll: String(rollNumber || '').trim().toUpperCase(),
    name: String(name || 'Commuter').trim(),
    busId: busId || null,
    stopId: stopId || null,
    stopName: String(stopName || '').trim(),
  });
}

/**
 * Decode scanned QR text or manual roll/UID input cleanly.
 */
export function parseStudentQrPayload(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed?.app === 'CATCH_BUS_PASS' && parsed?.uid) {
        return {
          uid: String(parsed.uid),
          rollNumber: String(parsed.roll || '').toUpperCase(),
          name: String(parsed.name || 'Commuter'),
          busId: parsed.busId || null,
          stopId: parsed.stopId || null,
          stopName: parsed.stopName || '',
        };
      }
    } catch {
      return null;
    }
  }
  return { rawCode: text };
}

/**
 * Subscribe to today's (or dateKey's) boarding/deboarding logs for a bus.
 */
export function subscribeBusBoardingLogs(busId, dateKey = getLocalDateKey(0), callback, onError) {
  const database = ensureDb();
  if (!busId) {
    callback({});
    return () => {};
  }
  return onValue(
    ref(database, `boardingLogs/${busId}/${dateKey}`),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

export function subscribeMyBoardingLog(busId, dateKey = getLocalDateKey(0), uid, callback, onError) {
  const database = ensureDb();
  if (!busId || !uid) {
    callback(null);
    return () => {};
  }
  return onValue(
    ref(database, `boardingLogs/${busId}/${dateKey}/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

/**
 * Record verified student boarding or deboarding (`BOARDED` | `DROPPED`) by Driver/Admin.
 */
export async function recordStudentBoarding({
  busId,
  dateKey = getLocalDateKey(0),
  uid,
  studentName,
  rollNumber,
  stopId = null,
  stopName = '',
  status = 'BOARDED',
  verifiedBy,
  verifiedByRole = ROLES.DRIVER,
  method = 'QR_SCAN',
}) {
  const database = ensureDb();
  if (!busId || !uid) throw new Error('Bus ID and Student UID are required.');

  const cleanStatus = status === 'DROPPED' ? 'DROPPED' : 'BOARDED';
  const entry = {
    studentId: uid,
    studentName: String(studentName || 'Commuter').trim(),
    rollNumber: String(rollNumber || '—').trim().toUpperCase(),
    stopId: stopId || null,
    stopName: String(stopName || '').trim() || null,
    status: cleanStatus,
    method,
    verifiedBy: verifiedBy || null,
    verifiedByRole,
    updatedAt: Date.now(),
  };

  await set(ref(database, `boardingLogs/${busId}/${dateKey}/${uid}`), entry);

  // Sync boarding state to any active Parent Live-Track links for this student
  try {
    const idxSnap = await get(ref(database, `busShareIndex/${busId}`));
    if (idxSnap.exists()) {
      const shareUpdates = {};
      Object.entries(idxSnap.val() || {}).forEach(([token, ownerUid]) => {
        if (ownerUid === uid) {
          shareUpdates[`parentShares/${token}/boardingStatus`] = cleanStatus;
          shareUpdates[`parentShares/${token}/boardingUpdatedAt`] = Date.now();
        }
      });
      if (Object.keys(shareUpdates).length > 0) {
        await update(ref(database), shareUpdates);
      }
    }
  } catch {
    // Non-fatal
  }

  return entry;
}

/**
 * Trigger a real-time SOS or Breakdown Alert with GPS coordinates.
 */
export async function triggerSosAlert({
  reporterId,
  reporterName,
  reporterRole = ROLES.STUDENT,
  busId = null,
  busNumber = '',
  stopName = '',
  latitude = null,
  longitude = null,
  type = 'SOS', // 'SOS' | 'BREAKDOWN'
  message = '',
}) {
  const database = ensureDb();
  if (!reporterId) throw new Error('Authenticated UID is required to raise SOS alert.');

  const newRef = push(ref(database, 'sosAlerts'));
  const alertId = newRef.key;

  const payload = {
    id: alertId,
    reporterId,
    reporterName: String(reporterName || 'User').trim(),
    reporterRole,
    busId: busId || null,
    busNumber: busNumber || '',
    stopName: stopName || '',
    latitude: Number.isFinite(Number(latitude)) ? Number(latitude) : null,
    longitude: Number.isFinite(Number(longitude)) ? Number(longitude) : null,
    type: type === 'BREAKDOWN' ? 'BREAKDOWN' : 'SOS',
    message:
      String(message || '').trim() ||
      (type === 'BREAKDOWN'
        ? `Emergency vehicle breakdown reported on Bus ${busNumber || '—'}. Requesting backup bus.`
        : `Emergency SOS raised by ${reporterName || 'Commuter'} on Bus ${busNumber || '—'}.`),
    status: 'OPEN',
    createdAt: Date.now(),
  };

  await set(newRef, payload);

  // If raised by Driver or Admin with a busId, also push bus alert to commuters immediately
  if (busId && (reporterRole === ROLES.DRIVER || reporterRole === ROLES.ADMIN)) {
    const notifRef = push(ref(database, `notifications/buses/${busId}`));
    await set(notifRef, {
      senderId: reporterId,
      senderRole: reporterRole,
      title:
        payload.type === 'BREAKDOWN'
          ? `Breakdown Alert — Bus ${busNumber || ''}`
          : `SOS Emergency Alert — Bus ${busNumber || ''}`,
      message: payload.message,
      type: NOTIFICATION_TYPE.EMERGENCY,
      timestamp: serverTimestamp(),
    }).catch(() => {});
  }

  return payload;
}

export function subscribeSosAlerts(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'sosAlerts'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({ id, ...item }));
      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'OPEN' ? -1 : 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      callback(list);
    },
    onError
  );
}

export async function resolveSosAlert({
  alert,
  adminUid,
  resolutionNote = '',
  backupBusNumber = '',
}) {
  const database = ensureDb();
  if (!alert?.id) throw new Error('Alert ID is required.');

  const note = String(resolutionNote || '').trim();
  const backupText = String(backupBusNumber || '').trim();
  const finalNote = backupText
    ? `Standby Backup Bus ${backupText} dispatched.${note ? ` ${note}` : ''}`
    : note || 'Resolved by Transport Administrator.';

  await update(ref(database), {
    [`sosAlerts/${alert.id}/status`]: 'RESOLVED',
    [`sosAlerts/${alert.id}/resolvedBy`]: adminUid || null,
    [`sosAlerts/${alert.id}/resolutionNote`]: finalNote,
    [`sosAlerts/${alert.id}/backupBusNumber`]: backupText || null,
    [`sosAlerts/${alert.id}/resolvedAt`]: Date.now(),
  });

  if (alert.busId && backupText && adminUid) {
    const notifRef = push(ref(database, `notifications/buses/${alert.busId}`));
    await set(notifRef, {
      senderId: adminUid,
      senderRole: ROLES.ADMIN,
      title: `Backup Bus ${backupText} Dispatched`,
      message: `Standby Bus ${backupText} has been assigned to cover Bus ${
        alert.busNumber || ''
      }'s route. ${note}`.trim(),
      type: NOTIFICATION_TYPE.EMERGENCY,
      timestamp: serverTimestamp(),
    }).catch(() => {});
  }
}

export function generateParentShareToken() {
  const partA = Math.random().toString(36).slice(2, 12);
  const partB = Math.random().toString(36).slice(2, 12);
  return `cb_${partA}${partB}`;
}

/**
 * Create or refresh the read-only Parent Live-Track share record.
 */
export async function createOrSyncParentShare({
  studentRecord,
  bus,
  route,
  stop,
  liveBus = null,
  boardingStatus = null,
  attendanceStatus = null,
}) {
  const database = ensureDb();
  if (!studentRecord?.uid || !bus?.id) {
    throw new Error('Student and assigned bus are required to generate a Parent Track link.');
  }

  const token = studentRecord.parentShareToken || generateParentShareToken();
  const payload = {
    studentId: studentRecord.uid,
    studentName: studentRecord.name || 'Commuter',
    rollNumber: studentRecord.rollNumber || '—',
    busId: bus.id,
    busNumber: bus.busNumber || '—',
    routeName: route?.name || 'Assigned Route',
    stopName: stop?.name || 'Boarding Stop',
    scheduledTime: stop?.scheduledTime || bus.departureTime || '—',
    boardingStatus: boardingStatus || null,
    attendanceStatus: attendanceStatus || null,
    busLat: Number.isFinite(Number(liveBus?.latitude)) ? Number(liveBus.latitude) : null,
    busLng: Number.isFinite(Number(liveBus?.longitude)) ? Number(liveBus.longitude) : null,
    tripStatus: liveBus?.status || 'NOT_STARTED',
    lastUpdated: liveBus?.lastUpdated || Date.now(),
  };

  await update(ref(database), {
    [`parentShares/${token}`]: payload,
    [`busShareIndex/${bus.id}/${token}`]: studentRecord.uid,
    [`students/${studentRecord.uid}/parentShareToken`]: token,
  });

  return token;
}

export async function revokeParentShare({ uid, busId, shareToken }) {
  const database = ensureDb();
  if (!uid || !shareToken) return;
  const updates = {
    [`parentShares/${shareToken}`]: null,
    [`students/${uid}/parentShareToken`]: null,
  };
  if (busId) {
    updates[`busShareIndex/${busId}/${shareToken}`] = null;
  }
  await update(ref(database), updates);
}

export function subscribeParentShare(shareToken, callback, onError) {
  const database = ensureDb();
  if (!shareToken) {
    callback(null);
    return () => {};
  }
  return onValue(
    ref(database, `parentShares/${shareToken}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

/**
 * Sync live bus telemetry into any active Parent Track links for this bus.
 */
export async function syncActiveBusParentShares({ busId, liveBus }) {
  const database = ensureDb();
  if (!busId || !liveBus) return;
  try {
    const snap = await get(ref(database, `busShareIndex/${busId}`));
    if (!snap.exists()) return;
    const updates = {};
    Object.keys(snap.val() || {}).forEach((token) => {
      if (Number.isFinite(Number(liveBus.latitude)) && Number.isFinite(Number(liveBus.longitude))) {
        updates[`parentShares/${token}/busLat`] = Number(liveBus.latitude);
        updates[`parentShares/${token}/busLng`] = Number(liveBus.longitude);
      }
      if (liveBus.status) {
        updates[`parentShares/${token}/tripStatus`] = liveBus.status;
      }
      updates[`parentShares/${token}/lastUpdated`] = Date.now();
    });
    if (Object.keys(updates).length > 0) {
      await update(ref(database), updates);
    }
  } catch {
    // Silent non-blocking telemetry sync
  }
}

