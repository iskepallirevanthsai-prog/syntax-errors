import { onValue, ref, set } from 'firebase/database';
import { db } from '../config/firebase';
import { DEFAULT_COLLEGE_SETTINGS } from '../utils/constants';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeCollegeSettings(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'settings/college'),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : DEFAULT_COLLEGE_SETTINGS);
    },
    onError
  );
}

export async function saveCollegeSettings({ name, latitude, longitude, address }) {
  const database = ensureDb();
  await set(ref(database, 'settings/college'), {
    name: name.trim(),
    latitude: Number(latitude),
    longitude: Number(longitude),
    address: address.trim(),
  });
}

