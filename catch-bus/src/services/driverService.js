import { onValue, ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { BUS_STATUS, ROLES, USER_STATUS } from '../utils/constants';
import { validateDriverAssignment } from './busService';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeDrivers(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'drivers'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([uid, driver]) => ({ uid, ...driver }));
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    onError
  );
}

export function subscribeUsers(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'users'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([uid, user]) => ({ uid, ...user }));
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    onError
  );
}

/**
 * Authorize an existing registered (and verified) user account as a Driver,
 * optionally assigning them to a bus atomically.
 */
export async function authorizeUserAsDriver(
  { uid, name, email, phone, assignedBusId = null },
  allBuses = []
) {
  const database = ensureDb();
  if (!uid) throw new Error('Target user UID is required.');

  const targetBusId = assignedBusId || null;
  if (targetBusId) {
    const targetBus = allBuses.find((b) => b.id === targetBusId);
    if (!targetBus) throw new Error('Selected bus does not exist.');
    if (targetBus.driverId && targetBus.driverId !== uid) {
      throw new Error(
        `Bus ${targetBus.busNumber} already has an assigned driver. Unassign that driver first.`
      );
    }
    validateDriverAssignment(uid, targetBusId, allBuses, targetBus.status);
  }

  const updates = {
    [`users/${uid}/name`]: name.trim(),
    [`users/${uid}/email`]: email.trim().toLowerCase(),
    [`users/${uid}/role`]: ROLES.DRIVER,
    [`users/${uid}/status`]: USER_STATUS.ACTIVE,
    [`drivers/${uid}`]: {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      assignedBusId: targetBusId,
      status: USER_STATUS.ACTIVE,
    },
  };

  if (targetBusId) {
    updates[`buses/${targetBusId}/driverId`] = uid;
  }

  await update(ref(database), updates);
}

export async function updateDriver(uid, driverData, existingDriver, allBuses = []) {
  const database = ensureDb();
  const nextBusId = driverData.assignedBusId || null;
  const prevBusId = existingDriver?.assignedBusId || null;
  const nextStatus = driverData.status || USER_STATUS.ACTIVE;

  if (nextBusId) {
    const targetBus = allBuses.find((b) => b.id === nextBusId);
    if (!targetBus) throw new Error('Selected bus not found.');
    if (targetBus.driverId && targetBus.driverId !== uid) {
      throw new Error(
        `Bus ${targetBus.busNumber} is already assigned to another driver.`
      );
    }
    if (nextStatus === USER_STATUS.ACTIVE) {
      validateDriverAssignment(uid, nextBusId, allBuses, targetBus.status || BUS_STATUS.ACTIVE);
    }
  }

  const updates = {
    [`drivers/${uid}/name`]: driverData.name.trim(),
    [`drivers/${uid}/phone`]: driverData.phone.trim(),
    [`drivers/${uid}/assignedBusId`]: nextStatus === USER_STATUS.ACTIVE ? nextBusId : null,
    [`drivers/${uid}/status`]: nextStatus,
    [`users/${uid}/name`]: driverData.name.trim(),
    [`users/${uid}/status`]: nextStatus,
  };

  if (prevBusId && (prevBusId !== nextBusId || nextStatus !== USER_STATUS.ACTIVE)) {
    updates[`buses/${prevBusId}/driverId`] = null;
  }
  if (nextBusId && nextStatus === USER_STATUS.ACTIVE) {
    updates[`buses/${nextBusId}/driverId`] = uid;
  }

  await update(ref(database), updates);
}

