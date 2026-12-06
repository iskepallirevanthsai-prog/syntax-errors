import { onValue, push, ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { ROUTE_STATUS } from '../utils/constants';
import { computeStopAnnualFee, normalizeStops, slugifyId } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeRoutes(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'routes'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, route]) => ({
        id,
        ...route,
        orderedStops: normalizeStops(route.stops),
      }));
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    onError
  );
}

export async function saveRoute(routeId, payload, collegeSettings, feeSettings = null) {
  const database = ensureDb();
  const targetId = routeId || push(ref(database, 'routes')).key;

  const stopsMap = {};
  (payload.stops || []).forEach((stop, index) => {
    const stopId = stop.id || slugifyId('stop', stop.name);
    const hasExplicitFee =
      stop.annualFee !== undefined &&
      stop.annualFee !== null &&
      stop.annualFee !== '' &&
      Number.isFinite(Number(stop.annualFee));
    const resolvedFee = hasExplicitFee
      ? Math.max(0, Number(stop.annualFee))
      : feeSettings
        ? computeStopAnnualFee(stop, collegeSettings, feeSettings)
        : 0;

    stopsMap[stopId] = {
      name: stop.name.trim(),
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
      order: index + 1,
      scheduledTime: stop.scheduledTime || '07:30',
      annualFee: resolvedFee,
      feeZone: stop.feeZone || null,
    };
  });

  // Morning routes must terminate at the configured college campus.
  const campusDestination = collegeSettings?.name || payload.destination || 'Main College Campus';

  const routeRecord = {
    name: payload.name.trim(),
    origin: payload.origin.trim(),
    destination: campusDestination,
    departureTime: payload.stops?.[0]?.scheduledTime || payload.departureTime || '07:15',
    status: payload.status || ROUTE_STATUS.ACTIVE,
    stops: stopsMap,
  };

  await update(ref(database), {
    [`routes/${targetId}`]: routeRecord,
  });

  return targetId;
}

export async function toggleRouteStatus(routeId, status) {
  const database = ensureDb();
  await update(ref(database), {
    [`routes/${routeId}/status`]: status,
  });
}

export async function deleteRoute(routeId, allBuses = []) {
  const database = ensureDb();
  const updates = {
    [`routes/${routeId}`]: null,
  };
  allBuses.forEach((bus) => {
    if (bus.routeId === routeId) {
      updates[`buses/${bus.id}/routeId`] = null;
    }
  });
  await update(ref(database), updates);
}

