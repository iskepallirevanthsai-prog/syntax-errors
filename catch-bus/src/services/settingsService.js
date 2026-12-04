import { onValue, ref, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { DEFAULT_COLLEGE_SETTINGS, ROLES, USER_STATUS } from '../utils/constants';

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

export async function updateUserRoleAccess(uid, role, status = USER_STATUS.ACTIVE) {
  const database = ensureDb();
  if (!uid) throw new Error('User UID is required.');
  if (![ROLES.ADMIN, ROLES.DRIVER, ROLES.STUDENT].includes(role)) {
    throw new Error('Invalid role specified.');
  }

  await update(ref(database), {
    [`users/${uid}/role`]: role,
    [`users/${uid}/status`]: status,
  });
}

