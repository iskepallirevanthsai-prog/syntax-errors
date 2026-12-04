import { get, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { getLocalDateKey } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

/**
 * Automatically delete any previous-day temporary chat buckets (`dateKey !== todayKey`)
 * so only today's messages remain in Firebase RTDB.
 */
export async function cleanupStaleBusChats(busId, todayKey = getLocalDateKey(0)) {
  if (!busId) return 0;
  try {
    const database = ensureDb();
    const snap = await get(ref(database, `busChats/${busId}`));
    if (!snap.exists()) return 0;

    const val = snap.val() || {};
    const updates = {};
    let removed = 0;

    Object.keys(val).forEach((dateKey) => {
      if (dateKey !== todayKey) {
        updates[`busChats/${busId}/${dateKey}`] = null;
        removed += 1;
      }
    });

    if (removed > 0) {
      await update(ref(database), updates);
    }
    return removed;
  } catch {
    return 0;
  }
}

/**
 * Subscribe to today's temporary bus chat between driver and bus commuters.
 */
export function subscribeDailyBusChat(busId, dateKey, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `busChats/${busId}/${dateKey}`),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, msg]) => ({
        id,
        ...msg,
      }));
      list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      callback(list);
    },
    onError
  );
}

/**
 * Send a temporary today-only message to `busChats/{busId}/{dateKey}/{messageId}`.
 */
export async function sendDailyBusChatMessage({
  busId,
  senderId,
  senderName,
  senderRole,
  text,
  dateKey = getLocalDateKey(0),
}) {
  const database = ensureDb();
  if (!busId || !senderId) {
    throw new Error('Bus and signed-in user are required to chat.');
  }
  const cleanText = String(text || '').trim().slice(0, 500);
  if (!cleanText) return;

  const msgRef = push(ref(database, `busChats/${busId}/${dateKey}`));
  await set(msgRef, {
    senderId,
    senderName: String(senderName || 'User').trim(),
    senderRole: senderRole || 'student',
    text: cleanText,
    chatDate: dateKey,
    timestamp: serverTimestamp(),
  });
}

/**
 * Clear all chat messages for today immediately.
 */
export async function clearTodayBusChat(busId, dateKey = getLocalDateKey(0)) {
  const database = ensureDb();
  if (!busId) return;
  await remove(ref(database, `busChats/${busId}/${dateKey}`));
}

