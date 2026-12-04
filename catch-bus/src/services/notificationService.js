import { onValue, push, ref, serverTimestamp, set } from 'firebase/database';
import { db } from '../config/firebase';
import { NOTIFICATION_TYPE } from '../utils/constants';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeGlobalNotifications(callback, onError) {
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

export function subscribeAllBusNotifications(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'notifications/buses'),
    (snapshot) => {
      const raw = snapshot.val() || {};
      const list = [];
      Object.entries(raw).forEach(([busId, busNotifs]) => {
        if (!busNotifs || typeof busNotifs !== 'object') return;
        Object.entries(busNotifs).forEach(([id, item]) => {
          list.push({
            id,
            scope: 'bus',
            busId,
            ...item,
          });
        });
      });
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    },
    onError
  );
}

export async function publishAnnouncement({
  scope = 'global',
  busId = null,
  senderId,
  senderRole,
  title,
  message,
  type = NOTIFICATION_TYPE.GENERAL,
  stopId = null,
  tripId = null,
}) {
  const database = ensureDb();
  if (!senderId) throw new Error('Authenticated sender ID is required.');
  if (scope === 'bus' && !busId) throw new Error('Select a target bus for bus announcements.');

  const basePath =
    scope === 'bus' ? `notifications/buses/${busId}` : 'notifications/global';
  const newNotifRef = push(ref(database, basePath));

  await set(newNotifRef, {
    senderId,
    senderRole,
    title: title.trim(),
    message: message.trim(),
    type,
    stopId: stopId || null,
    tripId: tripId || null,
    timestamp: serverTimestamp(),
  });

  return newNotifRef.key;
}

