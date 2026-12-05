import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { calculateDistanceKm } from '../utils/calculateDistance';

/**
 * Tracks the student's device GPS (auto-enabled if geolocation permission was already granted)
 * and computes distance & walk time to both the student's assigned boarding stop
 * and the nearest stop on the assigned bus route.
 */
export function useStudentGps({ route = null, assignedStop = null } = {}) {
  const [shareMyGps, setShareMyGps] = useState(false);
  const [myCoords, setMyCoords] = useState(null);

  // Auto-enable silently when user has already granted geolocation permission previously
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    let active = true;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (active && status.state === 'granted') {
          setShareMyGps(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!shareMyGps) {
      setMyCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      setShareMyGps(false);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setMyCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: 'Your Live Location',
        });
      },
      (err) => {
        toast.error(`GPS unavailable: ${err.message}`);
        setShareMyGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [shareMyGps]);

  const stopDistanceInfo = useMemo(() => {
    if (!myCoords) {
      return {
        distToAssignedStopKm: null,
        walkMinutesAssigned: null,
        nearestRouteStop: null,
      };
    }

    const distToAssignedStopKm = assignedStop
      ? calculateDistanceKm(
          myCoords.latitude,
          myCoords.longitude,
          assignedStop.latitude,
          assignedStop.longitude
        )
      : null;

    const walkMinutesAssigned =
      Number.isFinite(distToAssignedStopKm)
        ? Math.max(1, Math.round((distToAssignedStopKm * 1000) / 75))
        : null;

    let nearestRouteStop = null;
    let minKm = Infinity;

    (route?.orderedStops || []).forEach((stop) => {
      const d = calculateDistanceKm(
        myCoords.latitude,
        myCoords.longitude,
        stop.latitude,
        stop.longitude
      );
      if (Number.isFinite(d) && d < minKm) {
        minKm = d;
        nearestRouteStop = {
          stop,
          distanceKm: d,
          walkMinutes: Math.max(1, Math.round((d * 1000) / 75)),
        };
      }
    });

    return {
      distToAssignedStopKm,
      walkMinutesAssigned,
      nearestRouteStop,
    };
  }, [myCoords, assignedStop, route?.orderedStops]);

  return {
    shareMyGps,
    setShareMyGps,
    toggleMyGps: () => setShareMyGps((v) => !v),
    myCoords,
    ...stopDistanceInfo,
  };
}

