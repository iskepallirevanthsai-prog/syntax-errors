import { get, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { NOTIFICATION_TYPE } from '../utils/constants';
import { getLocalDateKey } from '../utils/formatters';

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

export async function deleteAnnouncement({ id, scope, busId }) {
  const database = ensureDb();
  if (!id) throw new Error('Notification ID is required.');
  const path =
    scope === 'bus' && busId
      ? `notifications/buses/${busId}/${id}`
      : `notifications/global/${id}`;
  await remove(ref(database, path));
}

export async function purgePastDayBusNotifications() {
  const database = ensureDb();
  const snap = await get(ref(database, 'notifications/buses'));
  if (!snap.exists()) return 0;

  const todayKey = getLocalDateKey(0);
  const updates = {};
  let deleted = 0;

  Object.entries(snap.val() || {}).forEach(([busId, busItems]) => {
    if (!busItems || typeof busItems !== 'object') return;
    Object.entries(busItems).forEach(([id, item]) => {
      const ts = Number(item?.timestamp || 0);
      if (ts > 0 && getLocalDateKey(0, ts) !== todayKey) {
        updates[`notifications/buses/${busId}/${id}`] = null;
        deleted += 1;
      }
    });
  });

  if (deleted > 0) {
    await update(ref(database), updates);
  }
  return deleted;
}

