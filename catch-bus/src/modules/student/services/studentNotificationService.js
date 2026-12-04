import { onValue, ref } from 'firebase/database';
import { db } from '../../../config/firebase';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeGlobalStudentNotifications(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'notifications/global'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({
        id,
        scope: 'global',
        busId: null,
        ...item,
      }));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    },
    onError
  );
}

export function subscribeBusStudentNotifications(busId, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `notifications/buses/${busId}`),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({
        id,
        scope: 'bus',
        busId,
        ...item,
      }));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    },
    onError
  );
}

