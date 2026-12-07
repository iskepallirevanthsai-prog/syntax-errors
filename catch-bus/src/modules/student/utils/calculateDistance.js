import { TRIP_STATUS } from '../../../utils/constants';

export const STUDENT_GPS_THRESHOLDS = {
  LIVE_MS: 20_000,
  STALE_MS: 60_000,
};

/**
 * Haversine straight-line distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);

  if (
    !Number.isFinite(nLat1) ||
    !Number.isFinite(nLon1) ||
    !Number.isFinite(nLat2) ||
    !Number.isFinite(nLon2)
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(nLat2 - nLat1);
  const dLon = toRad(nLon2 - nLon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(nLat1)) *
      Math.cos(toRad(nLat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistance(distanceKm) {
  if (!Number.isFinite(distanceKm)) return '—';
  if (distanceKm < 1) {
    return `${Math.max(10, Math.round(distanceKm * 1000))} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

/**
 * Evaluate GPS freshness strictly using Section 7 thresholds:
 * - LIVE: <= 20s
 * - STALE: 20s–60s
 * - OFFLINE: > 60s or missing
 */
export function getStudentGpsFreshness(lastUpdated, now = Date.now()) {
  if (!lastUpdated || typeof lastUpdated !== 'number') {
    return 'offline';
  }
  const ageMs = Math.max(0, now - lastUpdated);
  if (ageMs <= STUDENT_GPS_THRESHOLDS.LIVE_MS) return 'live';
  if (ageMs <= STUDENT_GPS_THRESHOLDS.STALE_MS) return 'stale';
  return 'offline';
}

/**
 * Calculate approximate ETA to the student's boarding stop.
 * Never displays a misleading 0-minute arrival time when stationary.
 * Displays STOP PASSED when currentStopIndex has passed studentStopIndex.
 */
export function computeArrivalEstimate({ liveBus, targetStop, studentStopIndex }) {
  if (!targetStop) {
    return { status: 'UNAVAILABLE', label: 'No stop selected', distanceKm: null };
  }

  if (!liveBus) {
    return { status: 'UNAVAILABLE', label: 'Awaiting trip start', distanceKm: null };
  }

  const tripStatus = liveBus.status;
  if (
    tripStatus === TRIP_STATUS.NOT_STARTED ||
    tripStatus === TRIP_STATUS.COMPLETED ||
    tripStatus === TRIP_STATUS.CANCELLED
  ) {
    return {
      status: 'INACTIVE_TRIP',
      label:
        tripStatus === TRIP_STATUS.COMPLETED
          ? 'Trip completed'
          : tripStatus === TRIP_STATUS.CANCELLED
          ? 'Trip cancelled'
          : 'Trip not started',
      distanceKm: null,
    };
  }

  const distanceKm = calculateDistanceKm(
    liveBus.latitude,
    liveBus.longitude,
    targetStop.latitude,
    targetStop.longitude
  );

  if (
    Boolean(liveBus?.completedStopIds?.[targetStop.id]) ||
    (liveBus?.tripDirection !== 'FROM_CAMPUS' &&
      typeof studentStopIndex === 'number' &&
      studentStopIndex >= 0 &&
      typeof liveBus.currentStopIndex === 'number' &&
      liveBus.currentStopIndex > studentStopIndex)
  ) {
    return {
      status: 'STOP_PASSED',
      label: 'STOP PASSED',
      distanceKm,
    };
  }

  if (distanceKm === null) {
    return { status: 'UNAVAILABLE', label: 'GPS coordinates unavailable', distanceKm: null };
  }

  if (distanceKm <= 0.08) {
    return {
      status: 'ARRIVING',
      label: 'At Stop (< 1 min est.)',
      distanceKm,
    };
  }

  const speedKmh = Number(liveBus.speedKmh || 0);
  if (speedKmh < 3) {
    return {
      status: 'STATIONARY',
      label: 'Stationary (speed < 3 km/h)',
      distanceKm,
    };
  }

  const minutes = Math.max(1, Math.round((distanceKm / speedKmh) * 60));
  return {
    status: 'ESTIMATED',
    minutes,
    label: `~${minutes} min (est.)`,
    distanceKm,
  };
}

