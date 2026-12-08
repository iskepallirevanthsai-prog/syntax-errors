import { get, onValue, push, ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { BUS_STATUS } from '../utils/constants';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function normalizeRouteIds(primaryRouteId, rawRouteIds = []) {
  const list = Array.isArray(rawRouteIds)
    ? rawRouteIds
    : rawRouteIds && typeof rawRouteIds === 'object'
    ? Object.values(rawRouteIds)
    : [];
  const set = new Set();
  if (primaryRouteId) set.add(primaryRouteId);
  list.forEach((id) => {
    if (typeof id === 'string' && id.trim()) set.add(id.trim());
  });
  return Array.from(set);
}

export function subscribeBuses(callback, onError) {
  const database = ensureDb();
  const busesRef = ref(database, 'buses');
  return onValue(
    busesRef,
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, bus]) => ({
        id,
        ...bus,
        routeIds: normalizeRouteIds(bus.routeId, bus.routeIds),
      }));
      list.sort((a, b) => String(a.busNumber || '').localeCompare(String(b.busNumber || '')));
      callback(list);
    },
    onError
  );
}

/**
 * Validate that a driver is not already assigned to another active bus.
 */
export function validateDriverAssignment(driverId, targetBusId, allBuses = [], targetBusStatus = BUS_STATUS.ACTIVE) {
  if (!driverId) return;
  if (targetBusStatus !== BUS_STATUS.ACTIVE) return;

  const conflict = allBuses.find(
    (b) =>
      b.id !== targetBusId &&
      b.driverId === driverId &&
      b.status === BUS_STATUS.ACTIVE
  );

  if (conflict) {
    throw new Error(
      `Driver is already assigned to active bus ${conflict.busNumber}. Reassign or deactivate that bus first.`
    );
  }
}

export async function createBus(busData, allBuses = []) {
  const database = ensureDb();
  const cleanBusNumber = busData.busNumber.trim().toUpperCase();
  const cleanReg = busData.registrationNumber.trim().toUpperCase();
  const driverId = busData.driverId || null;
  const routeId = busData.routeId || null;
  const status = busData.status || BUS_STATUS.ACTIVE;

  const dup = allBuses.find(
    (b) =>
      String(b.busNumber || '').toUpperCase() === cleanBusNumber ||
      String(b.registrationNumber || '').toUpperCase() === cleanReg
  );
  if (dup) {
    throw new Error(`A bus with number ${cleanBusNumber} or registration ${cleanReg} already exists.`);
  }

  validateDriverAssignment(driverId, null, allBuses, status);

  const newBusRef = push(ref(database, 'buses'));
  const busId = newBusRef.key;

  const updates = {
    [`buses/${busId}`]: {
      busNumber: cleanBusNumber,
      registrationNumber: cleanReg,
      driverId,
      routeId,
      routeIds: normalizeRouteIds(routeId, busData.routeIds),
      capacity: Number(busData.capacity) || 40,
      status,
      departureTime: busData.departureTime || '07:30',
    },
  };

  if (driverId) {
    updates[`drivers/${driverId}/assignedBusId`] = busId;
  }

  await update(ref(database), updates);
  return busId;
}

export async function updateBus(busId, busData, existingBus, allBuses = []) {
  const database = ensureDb();
  const cleanBusNumber = busData.busNumber.trim().toUpperCase();
  const cleanReg = busData.registrationNumber.trim().toUpperCase();
  const nextDriverId = busData.driverId || null;
  const prevDriverId = existingBus?.driverId || null;
  const nextStatus = busData.status || BUS_STATUS.ACTIVE;

  const dup = allBuses.find(
    (b) =>
      b.id !== busId &&
      (String(b.busNumber || '').toUpperCase() === cleanBusNumber ||
        String(b.registrationNumber || '').toUpperCase() === cleanReg)
  );
  if (dup) {
    throw new Error(`Bus number ${cleanBusNumber} or registration ${cleanReg} conflicts with another bus.`);
  }

  validateDriverAssignment(nextDriverId, busId, allBuses, nextStatus);

  const updates = {
    [`buses/${busId}/busNumber`]: cleanBusNumber,
    [`buses/${busId}/registrationNumber`]: cleanReg,
    [`buses/${busId}/driverId`]: nextDriverId,
    [`buses/${busId}/routeId`]: busData.routeId || null,
    [`buses/${busId}/routeIds`]: normalizeRouteIds(busData.routeId || null, busData.routeIds),
    [`buses/${busId}/capacity`]: Number(busData.capacity) || 40,
    [`buses/${busId}/status`]: nextStatus,
    [`buses/${busId}/departureTime`]: busData.departureTime || '07:30',
  };

  if (prevDriverId && prevDriverId !== nextDriverId) {
    updates[`drivers/${prevDriverId}/assignedBusId`] = null;
  }
  if (nextDriverId) {
    updates[`drivers/${nextDriverId}/assignedBusId`] = busId;
  }

  await update(ref(database), updates);
}

export async function switchBusActiveRoute(busId, nextRouteId, existingRouteIds = []) {
  const database = ensureDb();
  if (!busId) throw new Error('Bus ID is required.');
  const routeIds = normalizeRouteIds(nextRouteId || null, existingRouteIds);
  await update(ref(database), {
    [`buses/${busId}/routeId`]: nextRouteId || null,
    [`buses/${busId}/routeIds`]: routeIds,
  });
}

export async function deactivateBus(bus) {
  const database = ensureDb();
  const updates = {
    [`buses/${bus.id}/status`]: BUS_STATUS.INACTIVE,
    [`buses/${bus.id}/driverId`]: null,
  };
  if (bus.driverId) {
    updates[`drivers/${bus.driverId}/assignedBusId`] = null;
  }
  await update(ref(database), updates);
}

export async function reactivateBus(busId) {
  const database = ensureDb();
  await update(ref(database), {
    [`buses/${busId}/status`]: BUS_STATUS.ACTIVE,
  });
}

export async function deleteBus(bus) {
  const database = ensureDb();
  if (!bus?.id) throw new Error('Bus ID is required.');

  const updates = {
    [`buses/${bus.id}`]: null,
    [`liveBuses/${bus.id}`]: null,
  };
  if (bus.driverId) {
    updates[`drivers/${bus.driverId}/assignedBusId`] = null;
  }

  // Delete waitingStatus leaf entries individually so deletion succeeds even if
  // parent waitingStatus/$busId write rules haven't been republished yet.
  try {
    const waitingSnap = await get(ref(database, `waitingStatus/${bus.id}`));
    if (waitingSnap.exists()) {
      Object.keys(waitingSnap.val() || {}).forEach((uid) => {
        updates[`waitingStatus/${bus.id}/${uid}`] = null;
      });
    }
  } catch {
    // Non-fatal: proceed with bus removal even if waitingStatus read is unavailable
  }

  await update(ref(database), updates);
}

