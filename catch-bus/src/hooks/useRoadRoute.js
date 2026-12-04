import { useEffect, useMemo, useState } from 'react';
import { fetchRoadRoute } from '../utils/roadRouting';

export function useRoadRoute(waypoints = []) {
  const waypointsKey = useMemo(
    () =>
      (waypoints || [])
        .map((p) => {
          const lat = Number(p.latitude ?? p[0]);
          const lng = Number(p.longitude ?? p[1]);
          return Number.isFinite(lat) && Number.isFinite(lng)
            ? `${lat.toFixed(5)},${lng.toFixed(5)}`
            : '';
        })
        .filter(Boolean)
        .join(';'),
    [waypoints]
  );

  const fallbackPositions = useMemo(
    () =>
      (waypoints || [])
        .map((p) => [Number(p.latitude ?? p[0]), Number(p.longitude ?? p[1])])
        .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng)),
    [waypointsKey]
  );

  const [routeState, setRouteState] = useState({
    positions: fallbackPositions,
    isRoadRouted: false,
  });

  useEffect(() => {
    let cancelled = false;
    if (fallbackPositions.length < 2) {
      setRouteState({ positions: fallbackPositions, isRoadRouted: false });
      return;
    }

    fetchRoadRoute(fallbackPositions).then((res) => {
      if (!cancelled) {
        setRouteState(res);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [waypointsKey, fallbackPositions]);

  return routeState;
}

