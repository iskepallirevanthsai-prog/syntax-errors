const roadRouteCache = new Map();

/**
 * Fetch road-following driving geometry from OpenStreetMap's free public OSRM server.
 * Falls back cleanly to straight-line waypoints if offline or rate-limited.
 */
export async function fetchRoadRoute(waypoints = []) {
  const validPts = (waypoints || [])
    .map((pt) => ({
      lat: Number(pt.latitude ?? pt[0]),
      lng: Number(pt.longitude ?? pt[1]),
    }))
    .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng));

  if (validPts.length < 2) {
    return {
      positions: validPts.map((p) => [p.lat, p.lng]),
      isRoadRouted: false,
    };
  }

  const cacheKey = validPts
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join(';');

  if (roadRouteCache.has(cacheKey)) {
    return roadRouteCache.get(cacheKey);
  }

  const coordsParam = validPts.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates;

    if (!Array.isArray(coords) || coords.length < 2) {
      throw new Error('Empty OSRM geometry');
    }

    // GeoJSON coordinates are [lng, lat] -> Leaflet expects [lat, lng]
    const result = {
      positions: coords.map(([lng, lat]) => [lat, lng]),
      isRoadRouted: true,
    };
    roadRouteCache.set(cacheKey, result);
    return result;
  } catch {
    return {
      positions: validPts.map((p) => [p.lat, p.lng]),
      isRoadRouted: false,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

