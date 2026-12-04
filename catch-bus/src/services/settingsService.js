import { onValue, ref, set, update } from 'firebase/database';
import { db } from '../config/firebase';
import { DEFAULT_COLLEGE_SETTINGS, ROLES, USER_STATUS } from '../utils/constants';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export const DEFAULT_FEE_SETTINGS = {
  mode: 'location_distance', // 'location_distance' | 'location_zones'
  baseAnnualFee: 5000,
  ratePerKmAnnual: 1000,
  zones: [
    { id: 'zone_near', name: 'Zone A (0–5 km)', maxKm: 5, annualFee: 10000 },
    { id: 'zone_mid', name: 'Zone B (5–12 km)', maxKm: 12, annualFee: 14000 },
    { id: 'zone_far', name: 'Zone C (12+ km)', maxKm: 999, annualFee: 18000 },
  ],
};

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

export function subscribeFeeSettings(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'settings/fees'),
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : DEFAULT_FEE_SETTINGS);
    },
    onError
  );
}

export async function saveFeeSettings(feeConfig) {
  const database = ensureDb();
  await set(ref(database, 'settings/fees'), {
    mode: feeConfig.mode === 'location_zones' ? 'location_zones' : 'location_distance',
    baseAnnualFee: Math.max(0, Number(feeConfig.baseAnnualFee) || 0),
    ratePerKmAnnual: Math.max(0, Number(feeConfig.ratePerKmAnnual) || 0),
    zones: Array.isArray(feeConfig.zones)
      ? feeConfig.zones.map((z) => ({
          id: z.id,
          name: String(z.name || '').trim(),
          maxKm: Math.max(0, Number(z.maxKm) || 0),
          annualFee: Math.max(0, Number(z.annualFee) || 0),
        }))
      : DEFAULT_FEE_SETTINGS.zones,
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

