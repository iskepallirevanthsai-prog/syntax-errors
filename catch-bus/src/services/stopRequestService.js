import { onValue, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { STOP_REQUEST_STATUS, USER_STATUS } from '../utils/constants';
import {
  calculateDistanceKm,
  computeStopAnnualFee,
  computeStopTimesFromOrigin,
  slugifyId,
} from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

/**
 * Subscribe to all commuter custom-stop requests for Admin review.
 */
export function subscribeAllStopRequests(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'stopRequests'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([uid, req]) => ({ uid, ...req }));
      const rank = {
        [STOP_REQUEST_STATUS.PENDING]: 0,
        [STOP_REQUEST_STATUS.APPROVED]: 1,
        [STOP_REQUEST_STATUS.REJECTED]: 2,
      };
      list.sort((a, b) => {
        const ra = rank[a.status] ?? 9;
        const rb = rank[b.status] ?? 9;
        if (ra !== rb) return ra - rb;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      callback(list);
    },
    onError
  );
}

/**
 * Subscribe to the signed-in student's own custom boarding stop request.
 */
export function subscribeMyStopRequest(uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `stopRequests/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? { uid, ...snapshot.val() } : null);
    },
    onError
  );
}

/**
 * Submit a custom stop request ("I will stop here") for Admin approval.
 */
export async function submitCustomStopRequest({
  uid,
  name,
  rollNumber,
  passengerType = 'student',
  department = '',
  busId,
  busNumber = '',
  routeId = null,
  routeName = '',
  stopName,
  latitude,
  longitude,
  note = '',
  existingStatus = USER_STATUS.ACTIVE,
}) {
  const database = ensureDb();
  if (!uid) throw new Error('Authenticated UID is required.');

  const cleanName = String(name || '').trim();
  const cleanRoll = String(rollNumber || '').trim().toUpperCase();
  const cleanStop = String(stopName || '').trim();
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!cleanName || !cleanRoll) {
    throw new Error('Full Name and Roll Number / ID are required.');
  }
  if (!busId) {
    throw new Error('Please choose which bus you want to customize.');
  }
  if (!cleanStop) {
    throw new Error('Enter a name for your requested boarding stop.');
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Pick your custom boarding location on the map first.');
  }

  const cleanType = passengerType === 'faculty' ? 'faculty' : 'student';
  const cleanDept = String(department || '').trim() || null;

  await update(ref(database), {
    [`students/${uid}/name`]: cleanName,
    [`students/${uid}/rollNumber`]: cleanRoll,
    [`students/${uid}/passengerType`]: cleanType,
    [`students/${uid}/department`]: cleanDept,
    [`students/${uid}/status`]: existingStatus || USER_STATUS.ACTIVE,
    [`users/${uid}/name`]: cleanName,
  });

  await set(ref(database, `stopRequests/${uid}`), {
    studentId: uid,
    studentName: cleanName,
    rollNumber: cleanRoll,
    passengerType: cleanType,
    department: cleanDept,
    busId,
    busNumber: busNumber || '',
    routeId: routeId || null,
    routeName: routeName || '',
    stopName: cleanStop,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    note: String(note || '').trim() || null,
    status: STOP_REQUEST_STATUS.PENDING,
    createdAt: serverTimestamp(),
  });
}

export async function cancelMyStopRequest(uid) {
  const database = ensureDb();
  if (!uid) return;
  await remove(ref(database, `stopRequests/${uid}`));
}

/**
 * Find the least-detour insertion index for a new stop along an existing ordered route.
 */
export function findNearestRouteInsertIndex(stops = [], collegeSettings, lat, lng) {
  if (!Array.isArray(stops) || stops.length === 0) return 0;

  const nodes = stops.map((s) => ({
    lat: Number(s.latitude),
    lng: Number(s.longitude),
  }));
  if (
    collegeSettings &&
    Number.isFinite(Number(collegeSettings.latitude)) &&
    Number.isFinite(Number(collegeSettings.longitude))
  ) {
    nodes.push({
      lat: Number(collegeSettings.latitude),
      lng: Number(collegeSettings.longitude),
    });
  }

  // Test prepending before stop[0]
  let bestIdx = stops.length;
  let bestDetour = calculateDistanceKm(lat, lng, nodes[0].lat, nodes[0].lng);
  bestIdx = 0;

  // Test inserting between node[i] -> node[i+1]
  for (let i = 0; i < nodes.length - 1; i += 1) {
    const dPrev = calculateDistanceKm(nodes[i].lat, nodes[i].lng, lat, lng);
    const dNext = calculateDistanceKm(lat, lng, nodes[i + 1].lat, nodes[i + 1].lng);
    const dDirect = calculateDistanceKm(
      nodes[i].lat,
      nodes[i].lng,
      nodes[i + 1].lat,
      nodes[i + 1].lng
    );
    const detour = dPrev + dNext - dDirect;
    if (detour < bestDetour) {
      bestDetour = detour;
      bestIdx = Math.min(i + 1, stops.length);
    }
  }

  return bestIdx;
}

/**
 * Admin approval: inserts the custom stop into the bus's route, updates route timings,
 * assigns the student to the bus + new stop, and marks the request APPROVED.
 */
export async function approveCustomStopRequest({
  request,
  route,
  studentRecord = null,
  collegeSettings,
  feeSettings,
  adminUid,
  insertIndex = null,
  customStopName = '',
  customFee = null,
  adjustedAnnualFee = null,
  feeAdjustmentNote = null,
}) {
  const database = ensureDb();
  if (!request?.uid || !request?.studentId) {
    throw new Error('Invalid custom stop request.');
  }
  if (!route?.id) {
    throw new Error('Target bus has no linked route. Link a route in Bus Management first.');
  }

  const finalStopName = String(customStopName || request.stopName || '').trim();
  if (!finalStopName) {
    throw new Error('Stop name cannot be empty.');
  }

  const existingStops = (route.orderedStops || []).map((s) => ({ ...s }));
  const newStopId = slugifyId('stop', finalStopName);
  const computedFee =
    customFee !== null && customFee !== '' && Number.isFinite(Number(customFee))
      ? Math.max(0, Number(customFee))
      : computeStopAnnualFee(
          { latitude: request.latitude, longitude: request.longitude },
          collegeSettings,
          feeSettings
        );

  const newStopObj = {
    id: newStopId,
    name: finalStopName,
    latitude: Number(request.latitude),
    longitude: Number(request.longitude),
    annualFee: computedFee,
    scheduledTime: '07:30',
  };

  const targetIdx =
    insertIndex !== null && Number.isFinite(Number(insertIndex))
      ? Math.max(0, Math.min(existingStops.length, Number(insertIndex)))
      : findNearestRouteInsertIndex(
          existingStops,
          collegeSettings,
          Number(request.latitude),
          Number(request.longitude)
        );

  const mergedStops = [
    ...existingStops.slice(0, targetIdx),
    newStopObj,
    ...existingStops.slice(targetIdx),
  ];

  const timedStops = computeStopTimesFromOrigin(
    route.departureTime || '07:15',
    mergedStops
  );

  const stopsMap = {};
  timedStops.forEach((stop, index) => {
    const sid = stop.id || slugifyId('stop', stop.name);
    stopsMap[sid] = {
      name: String(stop.name || '').trim(),
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
      order: index + 1,
      scheduledTime: stop.scheduledTime || '07:30',
      annualFee: Math.max(0, Number(stop.annualFee) || 0),
      feeZone: stop.feeZone || null,
    };
  });

  const existingPaid = Math.max(0, Number(studentRecord?.paidAmount || 0));
  const studentFinalFee =
    adjustedAnnualFee !== null &&
    adjustedAnnualFee !== '' &&
    Number.isFinite(Number(adjustedAnnualFee))
      ? Math.max(0, Number(adjustedAnnualFee))
      : computedFee;
  const creditAmount = Math.max(0, existingPaid - studentFinalFee);
  const nextFeeStatus =
    studentFinalFee > 0 && existingPaid >= studentFinalFee
      ? 'paid'
      : existingPaid > 0
      ? 'partial'
      : 'pending';

  const updates = {
    [`routes/${route.id}/stops`]: stopsMap,
    [`students/${request.studentId}/busId`]: request.busId,
    [`students/${request.studentId}/stopId`]: newStopId,
    [`students/${request.studentId}/annualFee`]: studentFinalFee,
    [`students/${request.studentId}/creditAmount`]: creditAmount > 0 ? creditAmount : null,
    [`students/${request.studentId}/feeAdjustmentNote`]: feeAdjustmentNote || null,
    [`students/${request.studentId}/stopAssignedAt`]: Date.now(),
    [`students/${request.studentId}/feeStatus`]: nextFeeStatus,
    [`students/${request.studentId}/status`]: USER_STATUS.ACTIVE,
    [`users/${request.studentId}/status`]: USER_STATUS.ACTIVE,
    [`stopRequests/${request.uid}/status`]: STOP_REQUEST_STATUS.APPROVED,
    [`stopRequests/${request.uid}/stopName`]: finalStopName,
    [`stopRequests/${request.uid}/approvedStopId`]: newStopId,
    [`stopRequests/${request.uid}/approvedAnnualFee`]: studentFinalFee,
    [`stopRequests/${request.uid}/reviewedBy`]: adminUid || null,
    [`stopRequests/${request.uid}/reviewedAt`]: serverTimestamp(),
  };

  await update(ref(database), updates);
  return { stopId: newStopId, annualFee: studentFinalFee };
}

export async function rejectCustomStopRequest({ requestUid, adminUid, reason = '' }) {
  const database = ensureDb();
  if (!requestUid) throw new Error('Request ID is required.');
  await update(ref(database), {
    [`stopRequests/${requestUid}/status`]: STOP_REQUEST_STATUS.REJECTED,
    [`stopRequests/${requestUid}/rejectionReason`]: String(reason || '').trim() || null,
    [`stopRequests/${requestUid}/reviewedBy`]: adminUid || null,
    [`stopRequests/${requestUid}/reviewedAt`]: serverTimestamp(),
  });
}

