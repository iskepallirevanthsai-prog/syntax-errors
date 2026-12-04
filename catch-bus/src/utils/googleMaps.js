/**
 * Free Google Maps URL helpers (no paid Google Maps JavaScript API key required).
 */
export function getGoogleMapsPinUrl(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  return `https://www.google.com/maps/search/?api=1&query=${nLat},${nLng}`;
}

export function getGoogleMapsDirectionsUrl({
  destinationLat,
  destinationLng,
  originLat = null,
  originLng = null,
  waypoints = [],
}) {
  const dLat = Number(destinationLat);
  const dLng = Number(destinationLng);
  if (!Number.isFinite(dLat) || !Number.isFinite(dLng)) return null;

  const params = new URLSearchParams({
    api: '1',
    destination: `${dLat},${dLng}`,
    travelmode: 'driving',
  });

  if (Number.isFinite(Number(originLat)) && Number.isFinite(Number(originLng))) {
    params.set('origin', `${Number(originLat)},${Number(originLng)}`);
  }

  const validWaypoints = (waypoints || [])
    .filter((w) => Number.isFinite(Number(w.latitude)) && Number.isFinite(Number(w.longitude)))
    .slice(0, 8)
    .map((w) => `${Number(w.latitude)},${Number(w.longitude)}`);

  if (validWaypoints.length > 0) {
    params.set('waypoints', validWaypoints.join('|'));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Extract { lat, lng } from a pasted Google Maps URL or "lat, lng" text.
 * Supports:
 * - https://www.google.com/maps/@17.4483,78.3915,17z
 * - https://www.google.com/maps/place/.../@17.4483,78.3915,...
 * - https://maps.google.com/?q=17.4483,78.3915
 * - !3d17.4483!4d78.3915
 * - 17.4483, 78.3915
 */
export function parseGoogleMapsInput(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

