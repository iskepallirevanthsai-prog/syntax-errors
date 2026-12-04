import { onValue, ref, remove } from 'firebase/database';
import { db } from '../config/firebase';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeLiveBuses(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'liveBuses'),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

export function subscribeTrips(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'trips'),
    (snapshot) => {
      const raw = snapshot.val() || {};
      const list = [];
      Object.entries(raw).forEach(([busId, busTrips]) => {
        if (!busTrips || typeof busTrips !== 'object') return;
        Object.entries(busTrips).forEach(([tripId, trip]) => {
          list.push({
            id: tripId,
            busId,
            ...trip,
          });
        });
      });
      list.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      callback(list);
    },
    onError
  );
}

export function subscribeWaitingStatus(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'waitingStatus'),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

export async function deleteTripRecord(busId, tripId) {
  const database = ensureDb();
  if (!busId || !tripId) throw new Error('Bus ID and Trip ID are required.');
  await remove(ref(database, `trips/${busId}/${tripId}`));
}

export function subscribeDailyAttendance(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'dailyAttendance'),
    (snapshot) => {
      callback(snapshot.val() || {});
    },
    onError
  );
}

