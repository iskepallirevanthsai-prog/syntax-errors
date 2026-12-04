import {
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { onValue, ref, update } from 'firebase/database';
import { db, getProvisionerAuth } from '../config/firebase';
import { BUS_STATUS, ROLES, USER_STATUS } from '../utils/constants';
import { validateDriverAssignment } from './busService';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export const DRIVER_AUTH_DOMAIN = 'drivers.catchbus.app';

export function normalizeDriverId(rawDriverId) {
  return String(rawDriverId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function driverIdToAuthEmail(rawDriverId) {
  const cleanId = normalizeDriverId(rawDriverId);
  if (cleanId.length < 3) {
    throw new Error('Driver ID must be at least 3 characters (letters, numbers, -, _).');
  }
  return `${cleanId}@${DRIVER_AUTH_DOMAIN}`;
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
 * Provision a brand-new Driver account using a Driver ID + Password (no email needed by driver).
 * Uses a secondary Firebase Auth instance so the current Admin stays signed in.
 */
export async function createDriverWithId(
  {
    driverId,
    password,
    name,
    phone,
    assignedBusId = null,
    salary = 0,
    salaryStatus = 'pending',
  },
  allBuses = [],
  existingDrivers = []
) {
  const database = ensureDb();
  const cleanId = normalizeDriverId(driverId);
  const displayCode = cleanId.toUpperCase();
  const authEmail = driverIdToAuthEmail(cleanId);

  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const duplicate = existingDrivers.find(
    (d) => normalizeDriverId(d.driverCode) === cleanId
  );
  if (duplicate) {
    throw new Error(`Driver ID "${displayCode}" is already in use.`);
  }

  const targetBusId = assignedBusId || null;
  if (targetBusId) {
    const targetBus = allBuses.find((b) => b.id === targetBusId);
    if (!targetBus) throw new Error('Selected bus does not exist.');
    if (targetBus.driverId) {
      throw new Error(
        `Bus ${targetBus.busNumber} already has an assigned driver. Unassign that driver first.`
      );
    }
  }

  const secondaryAuth = getProvisionerAuth();
  let createdUid = null;

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    createdUid = cred.user.uid;
    await updateProfile(cred.user, { displayName: name.trim() });
  } catch (err) {
    if (err?.code === 'auth/email-already-in-use') {
      throw new Error(`Driver ID "${displayCode}" already exists in authentication.`);
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const updates = {
    [`users/${createdUid}`]: {
      name: name.trim(),
      email: authEmail,
      role: ROLES.DRIVER,
      status: USER_STATUS.ACTIVE,
      authType: 'driver_id',
      driverCode: displayCode,
    },
    [`drivers/${createdUid}`]: {
      name: name.trim(),
      email: authEmail,
      phone: phone.trim(),
      assignedBusId: targetBusId,
      status: USER_STATUS.ACTIVE,
      authType: 'driver_id',
      driverCode: displayCode,
      salary: Math.max(0, Number(salary) || 0),
      salaryStatus: salaryStatus === 'paid' ? 'paid' : 'pending',
    },
  };

  if (targetBusId) {
    updates[`buses/${targetBusId}/driverId`] = createdUid;
  }

  await update(ref(database), updates);
  return { uid: createdUid, driverCode: displayCode };
}

/**
 * Authorize an existing registered (and verified) user account as a Driver,
 * optionally assigning them to a bus atomically.
 */
export async function authorizeUserAsDriver(
  {
    uid,
    name,
    email,
    phone,
    assignedBusId = null,
    salary = 0,
    salaryStatus = 'pending',
  },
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
      authType: 'email',
      salary: Math.max(0, Number(salary) || 0),
      salaryStatus: salaryStatus === 'paid' ? 'paid' : 'pending',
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
    [`drivers/${uid}/salary`]: Math.max(0, Number(driverData.salary) || 0),
    [`drivers/${uid}/salaryStatus`]:
      driverData.salaryStatus === 'paid' ? 'paid' : 'pending',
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

/**
 * Re-issue a new Driver ID & password for an existing driver (if they forgot their password),
 * transferring salary, phone, and bus assignment atomically without storing plaintext passwords.
 */
export async function reissueDriverIdCredentials(
  existingDriver,
  { newDriverId, newPassword },
  allBuses = [],
  existingDrivers = []
) {
  const database = ensureDb();
  const cleanId = normalizeDriverId(newDriverId);
  const displayCode = cleanId.toUpperCase();
  const authEmail = driverIdToAuthEmail(cleanId);

  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }

  const dup = existingDrivers.find(
    (d) => d.uid !== existingDriver.uid && normalizeDriverId(d.driverCode) === cleanId
  );
  if (dup) {
    throw new Error(`Driver ID "${displayCode}" is already used by another driver.`);
  }

  const secondaryAuth = getProvisionerAuth();
  let newUid = null;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, newPassword);
    newUid = cred.user.uid;
    await updateProfile(cred.user, { displayName: existingDriver.name || displayCode });
  } catch (err) {
    if (err?.code === 'auth/email-already-in-use') {
      throw new Error(
        `Driver ID "${displayCode}" already exists in Auth. Use a fresh Driver ID (e.g. ${displayCode}-2).`
      );
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  const busId = existingDriver.assignedBusId || null;
  const updates = {
    [`users/${newUid}`]: {
      name: existingDriver.name || displayCode,
      email: authEmail,
      role: ROLES.DRIVER,
      status: existingDriver.status || USER_STATUS.ACTIVE,
      authType: 'driver_id',
      driverCode: displayCode,
    },
    [`drivers/${newUid}`]: {
      name: existingDriver.name || displayCode,
      email: authEmail,
      phone: existingDriver.phone || '',
      assignedBusId: busId,
      status: existingDriver.status || USER_STATUS.ACTIVE,
      authType: 'driver_id',
      driverCode: displayCode,
      salary: Math.max(0, Number(existingDriver.salary) || 0),
      salaryStatus: existingDriver.salaryStatus === 'paid' ? 'paid' : 'pending',
    },
    [`users/${existingDriver.uid}`]: null,
    [`drivers/${existingDriver.uid}`]: null,
  };

  if (busId) {
    updates[`buses/${busId}/driverId`] = newUid;
  }

  await update(ref(database), updates);
  return { uid: newUid, driverCode: displayCode };
}

export async function deleteDriver(driver, allBuses = []) {
  const database = ensureDb();
  if (!driver?.uid) throw new Error('Driver UID is required.');

  const updates = {
    [`drivers/${driver.uid}`]: null,
    [`users/${driver.uid}`]: null,
  };

  allBuses.forEach((bus) => {
    if (bus.driverId === driver.uid) {
      updates[`buses/${bus.id}/driverId`] = null;
    }
  });

  await update(ref(database), updates);
}
