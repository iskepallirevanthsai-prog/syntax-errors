import { LIVE_THRESHOLDS } from './constants';

/**
 * Determine live telemetry freshness: 'live' | 'stale' | 'offline'
 */
export function getLiveFreshness(lastUpdated) {
  if (!lastUpdated || typeof lastUpdated !== 'number') {
    return 'offline';
  }
  const ageMs = Date.now() - lastUpdated;
  if (ageMs <= LIVE_THRESHOLDS.LIVE_MS) return 'live';
  if (ageMs <= LIVE_THRESHOLDS.STALE_MS) return 'stale';
  return 'offline';
}

/**
 * Format Unix ms timestamp into concise human-readable relative time.
 */
export function formatRelativeTime(timestamp) {
  if (!timestamp || typeof timestamp !== 'number') return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

/**
 * Format Unix ms timestamp into localized date + time string.
 */
export function formatDateTime(timestamp) {
  if (!timestamp || typeof timestamp !== 'number') return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

/**
 * Format duration between two Unix ms timestamps.
 */
export function formatDuration(startedAt, endedAt) {
  if (!startedAt) return '—';
  const end = endedAt || Date.now();
  const totalMinutes = Math.max(0, Math.round((end - startedAt) / 60_000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/**
 * Convert route stops object/map into an ordered array sorted by stop.order.
 */
export function normalizeStops(stopsObj) {
  if (!stopsObj || typeof stopsObj !== 'object') return [];
  return Object.entries(stopsObj)
    .map(([id, stop]) => ({
      id,
      ...stop,
      order: Number(stop?.order ?? 0),
      latitude: Number(stop?.latitude ?? 0),
      longitude: Number(stop?.longitude ?? 0),
    }))
    .sort((a, b) => a.order - b.order);
}

/**
 * Calculate Haversine distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Create a clean URL/RTDB-safe string ID prefix.
 */
export function slugifyId(prefix, label = '') {
  const clean = String(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const rand = Math.random().toString(36).slice(2, 6);
  return clean ? `${prefix}_${clean}_${rand}` : `${prefix}_${Date.now()}_${rand}`;
}

/**
 * Parse a 24h "HH:mm" string into total minutes since midnight, or null if invalid.
 */
export function parseTimeToMinutes(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(String(hhmm).trim())) return null;
  const [hRaw, mRaw] = String(hhmm).trim().split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

/**
 * Add minutes to a 24h "HH:mm" string, wrapping cleanly across midnight.
 */
export function addMinutesToTime(hhmm = '07:15', minutesToAdd = 0) {
  const [hRaw, mRaw] = String(hhmm || '07:15').split(':');
  const h = Number.isFinite(Number(hRaw)) ? Number(hRaw) : 7;
  const m = Number.isFinite(Number(mRaw)) ? Number(mRaw) : 15;
  const total = ((h * 60 + m + Math.round(minutesToAdd)) % 1440 + 1440) % 1440;
  const nextH = String(Math.floor(total / 60)).padStart(2, '0');
  const nextM = String(total % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

/**
 * Estimate travel minutes between two coordinates for a college bus (~28 km/h avg + 1.25x road factor + 2m stop dwell).
 */
export function estimateHopMinutes(lat1, lon1, lat2, lon2) {
  const distKm = calculateDistanceKm(lat1, lon1, lat2, lon2);
  if (!Number.isFinite(distKm)) return 5;
  return Math.max(2, Math.round(((distKm * 1.25) / 28) * 60) + 2);
}

/**
 * Recalculate all stop timings when the 1st stop's time changes:
 * preserves existing inter-stop time intervals via delta shift when stops are monotonically
 * ordered, and falls back to road/distance hop estimation for any stop without a valid forward time.
 */
export function recalculateStopTimesFromFirstStop(
  stops = [],
  nextFirstTime = '07:15',
  prevFirstTime = null
) {
  if (!Array.isArray(stops) || stops.length === 0) return [];

  const cleanNextFirst = parseTimeToMinutes(nextFirstTime) !== null
    ? nextFirstTime
    : stops[0]?.scheduledTime || '07:15';
  const baselinePrevFirst = prevFirstTime || stops[0]?.scheduledTime || cleanNextFirst;

  const nextFirstMins = parseTimeToMinutes(cleanNextFirst);
  const prevFirstMins = parseTimeToMinutes(baselinePrevFirst);
  const hasValidDelta = nextFirstMins !== null && prevFirstMins !== null;
  const deltaMinutes = hasValidDelta ? nextFirstMins - prevFirstMins : 0;

  const updated = [];
  for (let idx = 0; idx < stops.length; idx += 1) {
    const stop = stops[idx];
    if (idx === 0) {
      updated.push({
        ...stop,
        order: 1,
        scheduledTime: cleanNextFirst,
      });
      continue;
    }

    const prevUpdated = updated[idx - 1];
    const currentStopMins = parseTimeToMinutes(stop.scheduledTime);
    const prevOriginalStopMins =
      idx === 1
        ? prevFirstMins
        : parseTimeToMinutes(stops[idx - 1]?.scheduledTime);

    const hadReasonableGap =
      hasValidDelta &&
      currentStopMins !== null &&
      prevOriginalStopMins !== null &&
      currentStopMins > prevOriginalStopMins;

    let nextStopTime;
    if (hadReasonableGap) {
      nextStopTime = addMinutesToTime(stop.scheduledTime, deltaMinutes);
    } else {
      const hopMins = estimateHopMinutes(
        Number(prevUpdated.latitude),
        Number(prevUpdated.longitude),
        Number(stop.latitude),
        Number(stop.longitude)
      );
      nextStopTime = addMinutesToTime(prevUpdated.scheduledTime || cleanNextFirst, hopMins);
    }

    updated.push({
      ...stop,
      order: idx + 1,
      scheduledTime: nextStopTime,
    });
  }

  return updated;
}

/**
 * Recalculate scheduledTime for an ordered list of stops starting from origin departureTime.
 */
export function computeStopTimesFromOrigin(departureTime = '07:15', stops = []) {
  if (!Array.isArray(stops) || stops.length === 0) return [];
  let runningTime = departureTime || '07:15';

  return stops.map((stop, idx) => {
    if (idx === 0) {
      return {
        ...stop,
        order: 1,
        scheduledTime: runningTime,
      };
    }
    const prev = stops[idx - 1];
    const hopMins = estimateHopMinutes(
      Number(prev.latitude),
      Number(prev.longitude),
      Number(stop.latitude),
      Number(stop.longitude)
    );
    runningTime = addMinutesToTime(runningTime, hopMins);
    return {
      ...stop,
      order: idx + 1,
      scheduledTime: runningTime,
    };
  });
}

/**
 * Calculate annual transport fee for a stop based on distance to college & feeSettings.
 */
export function computeStopAnnualFee(stop, collegeSettings, feeSettings) {
  if (!stop || !collegeSettings || !feeSettings) return 10000;
  const distKm = calculateDistanceKm(
    Number(stop.latitude),
    Number(stop.longitude),
    Number(collegeSettings.latitude),
    Number(collegeSettings.longitude)
  );
  if (!Number.isFinite(distKm)) return Number(feeSettings.baseAnnualFee) || 10000;

  if (feeSettings.mode === 'location_zones' && Array.isArray(feeSettings.zones)) {
    const sorted = [...feeSettings.zones].sort((a, b) => Number(a.maxKm) - Number(b.maxKm));
    const matched = sorted.find((z) => distKm <= Number(z.maxKm)) || sorted[sorted.length - 1];
    return matched ? Math.round(Number(matched.annualFee) || 0) : 10000;
  }

  const base = Number(feeSettings.baseAnnualFee) || 0;
  const rate = Number(feeSettings.ratePerKmAnnual) || 0;
  return Math.round((base + distKm * rate) / 100) * 100;
}

export function formatCurrencyINR(amount) {
  const val = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);
}

/**
 * Local calendar date key ("YYYY-MM-DD") with optional day offset (e.g. 0 = today, 1 = tomorrow).
 */
export function getLocalDateKey(offsetDays = 0, baseTimestamp = Date.now()) {
  const date = new Date(baseTimestamp);
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/**
 * Estimate full 30-day months elapsed since a timestamp (clamped 0..11).
 */
export function estimateMonthsSince(timestampMs, nowMs = Date.now()) {
  const ts = Number(timestampMs);
  if (!Number.isFinite(ts) || ts <= 0 || ts > nowMs) return 0;
  return Math.max(0, Math.min(11, Math.floor((nowMs - ts) / (30 * 86_400_000))));
}

/**
 * Calculate pro-rata annual transport fee when a commuter switches to a nearer/farther stop mid-year.
 */
export function computeProRataAnnualFee({
  oldAnnualFee = 0,
  newAnnualFee = 0,
  monthsUsed = 0,
  totalMonths = 12,
  paidAmount = 0,
}) {
  const M = Math.max(1, Number(totalMonths) || 12);
  const m = Math.max(0, Math.min(M, Number(monthsUsed) || 0));
  const rem = M - m;
  const oldFee = Math.max(0, Number(oldAnnualFee) || 0);
  const newFee = Math.max(0, Number(newAnnualFee) || 0);
  const paid = Math.max(0, Number(paidAmount) || 0);

  const usedCharge = Math.round((oldFee * m) / M);
  const remainingCharge = Math.round((newFee * rem) / M);
  const adjustedAnnualFee = usedCharge + remainingCharge;
  const additionalDue = Math.max(0, adjustedAnnualFee - paid);
  const creditRefund = Math.max(0, paid - adjustedAnnualFee);

  const note =
    m > 0
      ? `Pro-rata (${m}/${M} mo @ ${formatCurrencyINR(oldFee)} + ${rem}/${M} mo @ ${formatCurrencyINR(
          newFee
        )}) = ${formatCurrencyINR(adjustedAnnualFee)}`
      : null;

  return {
    monthsUsed: m,
    remainingMonths: rem,
    totalMonths: M,
    oldAnnualFee: oldFee,
    newAnnualFee: newFee,
    usedCharge,
    remainingCharge,
    adjustedAnnualFee,
    paidAmount: paid,
    additionalDue,
    creditRefund,
    note,
  };
}

