import { get, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import {
  DEFAULT_COLLEGE_SETTINGS,
  NOTIFICATION_TYPE,
  ROLES,
  TRACKING_MODE,
  TRIP_STATUS,
} from '../utils/constants';
import { getLocalDateKey, normalizeStops } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeDriverProfile(uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `drivers/${uid}`),
    (snapshot) => {
      callback(snapshot.exists() ? { uid, ...snapshot.val() } : null);
    },
    onError
  );
}

export function subscribeBusById(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `buses/${busId}`),
    (snapshot) => {
      callback(snapshot.exists() ? { id: busId, ...snapshot.val() } : null);
    },
    onError
  );
}

export function subscribeRouteById(routeId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `routes/${routeId}`),
    (snapshot) => {
      if (!snapshot.exists()) {
        callback(null);
        return;
      }
      const val = snapshot.val();
      callback({
        id: routeId,
        ...val,
        orderedStops: normalizeStops(val.stops),
      });
    },
    onError
  );
}

export function subscribeAllRoutesForDriver(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'routes'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, route]) => ({
        id,
        ...route,
        orderedStops: normalizeStops(route.stops),
      }));
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    onError
  );
}

export async function switchDriverActiveRoute(busId, routeId) {
  const database = ensureDb();
  if (!busId || !routeId) throw new Error('Bus ID and Route ID are required.');
  await update(ref(database), {
    [`buses/${busId}/routeId`]: routeId,
  });
}

export function subscribeLiveBusById(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `liveBuses/${busId}`),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    onError
  );
}

export function subscribeBusTrips(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `trips/${busId}`),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({ id, busId, ...item }));
      list.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      callback(list);
    },
    onError
  );
}

export function subscribeBusWaiting(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `waitingStatus/${busId}`),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

export function subscribeBusFeed(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `notifications/buses/${busId}`),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({
        id,
        busId,
        scope: 'bus',
        ...item,
      }));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    },
    onError
  );
}

export function subscribeCollegeForDriver(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'settings/college'),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : DEFAULT_COLLEGE_SETTINGS);
    },
    onError
  );
}

export async function startBusTrip({
  busId,
  driverId,
  routeId,
  latitude,
  longitude,
  trackingMode = TRACKING_MODE.SIMULATION,
  tripDirection = 'TO_CAMPUS',
}) {
  const database = ensureDb();
  const newTripRef = push(ref(database, `trips/${busId}`));
  const tripId = newTripRef.key;
  const cleanDirection = tripDirection === 'FROM_CAMPUS' ? 'FROM_CAMPUS' : 'TO_CAMPUS';

  const updates = {
    [`trips/${busId}/${tripId}`]: {
      driverId,
      routeId: routeId || 'unassigned',
      tripDirection: cleanDirection,
      startedAt: Date.now(),
      endedAt: null,
      status: TRIP_STATUS.ON_ROUTE,
    },
    [`liveBuses/${busId}`]: {
      latitude: Number(latitude),
      longitude: Number(longitude),
      speedKmh: trackingMode === TRACKING_MODE.SIMULATION ? 28 : 0,
      heading: 0,
      accuracy: trackingMode === TRACKING_MODE.SIMULATION ? 10 : 25,
      currentStopIndex: 0,
      completedStopIds: null,
      tripDirection: cleanDirection,
      tripId,
      status: TRIP_STATUS.ON_ROUTE,
      lastUpdated: serverTimestamp(),
      trackingMode,
    },
  };

  await update(ref(database), updates);
  // Purge previous days' daily bus notifications automatically when starting a new trip
  await cleanupDailyBusNotifications(busId, { clearTripUpdates: false }).catch(() => {});
  return tripId;
}

export async function cleanupDailyBusNotifications(
  busId,
  { clearTripUpdates = true } = {}
) {
  const database = ensureDb();
  if (!busId) return 0;

  const snap = await get(ref(database, `notifications/buses/${busId}`));
  if (!snap.exists()) return 0;

  const todayKey = getLocalDateKey(0);
  const updates = {};
  let count = 0;

  Object.entries(snap.val() || {}).forEach(([id, item]) => {
    const ts = Number(item?.timestamp || 0);
    const isPreviousDay = ts > 0 && getLocalDateKey(0, ts) !== todayKey;
    const isBusTripUpdate =
      clearTripUpdates && item?.type === NOTIFICATION_TYPE.TRIP_UPDATE;

    if (isPreviousDay || isBusTripUpdate) {
      updates[`notifications/buses/${busId}/${id}`] = null;
      count += 1;
    }
  });

  if (count > 0) {
    await update(ref(database), updates);
  }
  return count;
}

export async function updateLiveTelemetry(busId, payload) {
  const database = ensureDb();
  await update(ref(database, `liveBuses/${busId}`), {
    ...payload,
    lastUpdated: serverTimestamp(),
  });
}

export async function updateTripStatus({ busId, tripId, status, currentStopIndex }) {
  const database = ensureDb();
  const isTerminal =
    status === TRIP_STATUS.COMPLETED || status === TRIP_STATUS.CANCELLED;

  const updates = {
    [`liveBuses/${busId}/status`]: status,
    [`liveBuses/${busId}/lastUpdated`]: serverTimestamp(),
  };

  if (typeof currentStopIndex === 'number') {
    updates[`liveBuses/${busId}/currentStopIndex`] = currentStopIndex;
  }

  if (tripId) {
    updates[`trips/${busId}/${tripId}/status`] = status;
    if (isTerminal) {
      updates[`trips/${busId}/${tripId}/endedAt`] = Date.now();
    }
  }

  await update(ref(database), updates);

  if (status === TRIP_STATUS.COMPLETED) {
    await cleanupDailyBusNotifications(busId, { clearTripUpdates: true }).catch(() => {});
  }
}

export async function sendDriverBusAlert({
  busId,
  senderId,
  title,
  message,
  type = NOTIFICATION_TYPE.DELAY,
  stopId = null,
  tripId = null,
}) {
  const database = ensureDb();
  const newRef = push(ref(database, `notifications/buses/${busId}`));
  await set(newRef, {
    senderId,
    senderRole: ROLES.DRIVER,
    title: title.trim(),
    message: message.trim(),
    type,
    stopId: stopId || null,
    tripId: tripId || null,
    timestamp: serverTimestamp(),
  });
}

export async function deleteDriverBusAlert(busId, alertId) {
  const database = ensureDb();
  if (!busId || !alertId) throw new Error('Bus ID and Alert ID are required.');
  await remove(ref(database, `notifications/buses/${busId}/${alertId}`));
}

export async function deleteDriverTrip(busId, tripId) {
  const database = ensureDb();
  if (!busId || !tripId) throw new Error('Bus ID and Trip ID are required.');
  await remove(ref(database, `trips/${busId}/${tripId}`));
}

export async function clearLiveBusTelemetry(busId) {
  const database = ensureDb();
  if (!busId) throw new Error('Bus ID is required.');
  await remove(ref(database, `liveBuses/${busId}`));
}

export function subscribeBusDailyAttendance(busId, dateKey, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `dailyAttendance/${busId}/${dateKey}`),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

