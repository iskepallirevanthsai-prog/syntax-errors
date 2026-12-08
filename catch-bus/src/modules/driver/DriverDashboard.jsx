import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  Bus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hand,
  IndianRupee,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Navigation,
  PauseCircle,
  Play,
  QrCode,
  Radio,
  Repeat,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  BusChatBox,
  Button,
  Card,
  EmptyState,
  LoadingSpinner,
  Map,
  StatusIndicator,
} from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { useRoadRoute } from '../../hooks/useRoadRoute';
import { normalizeRouteIds } from '../../services/busService';
import DriverQrScannerModal from './components/DriverQrScannerModal';
import {
  subscribeBusBoardingLogs,
  subscribeSosAlerts,
  syncActiveBusParentShares,
  triggerSosAlert,
} from '../../services/safetyService';
import {
  approveCustomStopRequest,
  rejectCustomStopRequest,
  subscribeBusStopRequests,
} from '../../services/stopRequestService';
import {
  cleanupDailyBusNotifications,
  clearLiveBusTelemetry,
  deleteDriverBusAlert,
  deleteDriverTrip,
  sendDriverBusAlert,
  startBusTrip,
  subscribeAllRoutesForDriver,
  subscribeBusById,
  subscribeBusDailyAttendance,
  subscribeBusFeed,
  subscribeBusTrips,
  subscribeBusWaiting,
  subscribeCollegeForDriver,
  subscribeDriverProfile,
  subscribeLiveBusById,
  subscribeRouteById,
  switchDriverActiveRoute,
  updateLiveTelemetry,
  updateTripStatus,
} from '../../services/driverPortalService';
import {
  acquireDriverWakeLock,
  getNotificationPermissionState,
  requestDriverNotificationPermission,
  showDriverSystemNotification,
} from '../../utils/driverNotifications';
import {
  DEFAULT_COLLEGE_SETTINGS,
  NOTIFICATION_TYPE,
  ROLES,
  STOP_REQUEST_STATUS,
  TRACKING_MODE,
  TRIP_STATUS,
  WAITING_STATUS,
} from '../../utils/constants';
import {
  calculateDistanceKm,
  formatCurrencyINR,
  formatRelativeTime,
  formatShortDate,
  getLiveFreshness,
  getLocalDateKey,
} from '../../utils/formatters';
import {
  getGoogleMapsDirectionsUrl,
  getGoogleMapsPinUrl,
} from '../../utils/googleMaps';

const DRIVER_TABS = [
  { id: 'trip', label: 'Trip', icon: Radio },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'stops', label: 'Stops', icon: MapPin },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: User },
];

function formatCountdown(msRemaining) {
  const sec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function DriverDashboard() {
  const { user, profile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('trip');

  const [driverRecord, setDriverRecord] = useState(null);
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [allRoutes, setAllRoutes] = useState([]);
  const [liveBus, setLiveBus] = useState(null);
  const [trips, setTrips] = useState([]);
  const [waitingMap, setWaitingMap] = useState({});
  const [todayAttendanceMap, setTodayAttendanceMap] = useState({});
  const [tomorrowAttendanceMap, setTomorrowAttendanceMap] = useState({});
  const [busAlerts, setBusAlerts] = useState([]);
  const [busStopRequests, setBusStopRequests] = useState([]);
  const [boardingLogs, setBoardingLogs] = useState({});
  const [sosAlerts, setSosAlerts] = useState([]);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [reviewingStopId, setReviewingStopId] = useState('');
  const [triggeringSos, setTriggeringSos] = useState(false);
  const [college, setCollege] = useState(DEFAULT_COLLEGE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [permError, setPermError] = useState('');

  const [trackingMode, setTrackingMode] = useState(TRACKING_MODE.LIVE_GPS);
  const [tripDirection, setTripDirection] = useState('TO_CAMPUS'); // 'TO_CAMPUS' | 'FROM_CAMPUS'
  const [sendingStartNotify, setSendingStartNotify] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermissionState());
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [switchingRoute, setSwitchingRoute] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [holdState, setHoldState] = useState(null); // { stopId, stopName, until }
  const [now, setNow] = useState(() => Date.now());
  const [alertForm, setAlertForm] = useState({
    type: NOTIFICATION_TYPE.DELAY,
    title: '',
    message: '',
  });
  const [sendingAlert, setSendingAlert] = useState(false);

  const simStepRef = useRef(0);
  const gpsWatchRef = useRef(null);
  const wakeLockRef = useRef(null);
  const notifiedProximityRef = useRef(new Set());
  const notifiedHoldRef = useRef(new Set());
  const notifiedNextStopRef = useRef('');
  const seenStopReqIdsRef = useRef(new Set());
  const stopReqHydratedRef = useRef(false);
  const seenSosIdsRef = useRef(new Set());
  const sosHydratedRef = useRef(false);
  const lastShareSyncRef = useRef(0);

  // 1-second tick for active hold countdowns
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. Subscribe to driver record & college settings
  useEffect(() => {
    if (!user?.uid) return;
    setLoading(true);
    setPermError('');

    const handleErr = (err) => {
      console.error('[Driver Portal Error]', err);
      setPermError(
        err?.message ||
          'Permission denied reading driver data. Ensure database.rules.json is published in Firebase Console.'
      );
      setLoading(false);
    };

    const unsubDriver = subscribeDriverProfile(
      user.uid,
      (data) => {
        setDriverRecord(data);
        setLoading(false);
      },
      handleErr
    );

    const unsubCollege = subscribeCollegeForDriver(setCollege, handleErr);
    const unsubAllRoutes = subscribeAllRoutesForDriver(setAllRoutes, () => {});

    return () => {
      unsubDriver();
      unsubCollege();
      unsubAllRoutes();
    };
  }, [user?.uid]);

  // 2. Subscribe to assigned bus, live telemetry, trips, waiting counts, and alerts
  const assignedBusId = driverRecord?.assignedBusId || null;

  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);

  useEffect(() => {
    if (!assignedBusId) {
      setBus(null);
      setRoute(null);
      setLiveBus(null);
      setTrips([]);
      setWaitingMap({});
      setTodayAttendanceMap({});
      setTomorrowAttendanceMap({});
      setBusAlerts([]);
      return;
    }

    const handleErr = (err) => {
      console.error('[Driver Bus Error]', err);
      setPermError(err?.message || 'Unable to sync assigned bus telemetry.');
    };

    const unsubs = [
      subscribeBusById(assignedBusId, setBus, handleErr),
      subscribeLiveBusById(assignedBusId, setLiveBus, handleErr),
      subscribeBusTrips(assignedBusId, setTrips, handleErr),
      subscribeBusWaiting(assignedBusId, setWaitingMap, handleErr),
      subscribeBusDailyAttendance(assignedBusId, todayKey, setTodayAttendanceMap, handleErr),
      subscribeBusDailyAttendance(assignedBusId, tomorrowKey, setTomorrowAttendanceMap, handleErr),
      subscribeBusFeed(assignedBusId, setBusAlerts, handleErr),
      subscribeBusBoardingLogs(assignedBusId, todayKey, setBoardingLogs, () => {}),
      subscribeBusStopRequests(
        assignedBusId,
        (items) => {
          setBusStopRequests(items);
          const pending = items.filter((r) => r.status === STOP_REQUEST_STATUS.PENDING);
          if (!stopReqHydratedRef.current) {
            pending.forEach((r) => seenStopReqIdsRef.current.add(r.uid));
            stopReqHydratedRef.current = true;
            return;
          }
          pending.forEach((r) => {
            if (seenStopReqIdsRef.current.has(r.uid)) return;
            seenStopReqIdsRef.current.add(r.uid);
            toast(`New Stop Request: ${r.stopName} (${r.studentName})`, {
              icon: '📍',
              duration: 6000,
            });
            showDriverSystemNotification({
              title: `New Stop Request: ${r.stopName}`,
              body: `${r.studentName} (${r.rollNumber}) requested to add "${r.stopName}" on your bus route.`,
              tag: `stop-req-${r.uid}`,
            });
          });
        },
        () => {}
      ),
      subscribeSosAlerts(
        (allSos) => {
          const relevant = allSos.filter(
            (s) => s.status === 'OPEN' && (!s.busId || s.busId === assignedBusId)
          );
          setSosAlerts(relevant);
          if (!sosHydratedRef.current) {
            relevant.forEach((s) => seenSosIdsRef.current.add(s.id));
            sosHydratedRef.current = true;
            return;
          }
          relevant.forEach((s) => {
            if (seenSosIdsRef.current.has(s.id)) return;
            seenSosIdsRef.current.add(s.id);
            toast.error(`SOS Alert: ${s.reporterName} — ${s.message}`, { duration: 7000 });
            showDriverSystemNotification({
              title: `SOS Alert (${s.reporterName})`,
              body: s.message,
              tag: `sos-${s.id}`,
            });
          });
        },
        () => {}
      ),
    ];

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, [assignedBusId, todayKey, tomorrowKey]);

  // Throttled live sync to active Parent Live-Track share links
  useEffect(() => {
    if (!assignedBusId || !liveBus) return;
    const nowTs = Date.now();
    if (nowTs - lastShareSyncRef.current < 8000) return;
    lastShareSyncRef.current = nowTs;
    syncActiveBusParentShares({ busId: assignedBusId, liveBus });
  }, [assignedBusId, liveBus]);

  // 3. Subscribe to bus's assigned route
  useEffect(() => {
    if (!bus?.routeId) {
      setRoute(null);
      return;
    }
    const unsub = subscribeRouteById(bus.routeId, setRoute, (err) => {
      console.error('[Driver Route Error]', err);
    });
    return () => unsub();
  }, [bus?.routeId]);

  const activeTrip = useMemo(() => {
    if (liveBus?.tripId) {
      const matched = trips.find((t) => t.id === liveBus.tripId);
      if (
        matched &&
        matched.status !== TRIP_STATUS.COMPLETED &&
        matched.status !== TRIP_STATUS.CANCELLED
      ) {
        return matched;
      }
    }
    return (
      trips.find(
        (t) =>
          t.status === TRIP_STATUS.ON_ROUTE ||
          t.status === TRIP_STATUS.DELAYED ||
          t.status === TRIP_STATUS.BREAKDOWN
      ) || null
    );
  }, [trips, liveBus?.tripId]);

  const isTripActive = Boolean(activeTrip);
  const activeDirection = liveBus?.tripDirection || tripDirection;

  // Keep Screen Wake Lock & immediate GPS sync active while trip runs (works cleanly alongside music apps)
  useEffect(() => {
    let active = true;
    const syncWakeLock = async () => {
      if (!isTripActive) {
        if (wakeLockRef.current) {
          wakeLockRef.current.release?.().catch(() => {});
          wakeLockRef.current = null;
        }
        if (active) setWakeLockActive(false);
        return;
      }
      const lock = await acquireDriverWakeLock();
      if (active && lock) {
        wakeLockRef.current = lock;
        setWakeLockActive(true);
        lock.addEventListener?.('release', () => {
          if (active) setWakeLockActive(false);
        });
      }
    };

    syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isTripActive) {
        syncWakeLock();
        if (trackingMode === TRACKING_MODE.LIVE_GPS && navigator.geolocation && assignedBusId) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              updateLiveTelemetry(assignedBusId, {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                speedKmh: pos.coords.speed ? Math.max(0, Math.round(pos.coords.speed * 3.6)) : 0,
                heading: Math.round(pos.coords.heading || 0),
                accuracy: Math.round(pos.coords.accuracy || 15),
                trackingMode: TRACKING_MODE.LIVE_GPS,
              }).catch(() => {});
            },
            () => {},
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 8000 }
          );
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isTripActive, trackingMode, assignedBusId]);

  // Auto-release driver's manual hold if timer expires
  useEffect(() => {
    if (holdState && now >= holdState.until) {
      setHoldState(null);
      toast.success(`Hold at ${holdState.stopName} completed — resuming route.`);
    }
  }, [holdState, now]);

  const isHolding = Boolean(holdState && holdState.until > now);

  // Build simulation waypoints: supports Morning (Stops -> Campus) and Return (From Campus -> Stops)
  const routeWaypoints = useMemo(() => {
    const rawStops = route?.orderedStops || [];
    const stops = tripDirection === 'FROM_CAMPUS' ? [...rawStops].reverse() : rawStops;
    const pts = [];

    if (
      tripDirection === 'FROM_CAMPUS' &&
      college &&
      Number.isFinite(Number(college.latitude)) &&
      Number.isFinite(Number(college.longitude))
    ) {
      pts.push({
        latitude: Number(college.latitude),
        longitude: Number(college.longitude),
        stopIndex: 0,
        name: college.name || 'College Campus',
      });
    }

    stops.forEach((s, idx) => {
      const lat = Number(s.latitude);
      const lng = Number(s.longitude);
      if (idx > 0) {
        const prev = stops[idx - 1];
        const midLat = (Number(prev.latitude) + lat) / 2;
        const midLng = (Number(prev.longitude) + lng) / 2;
        pts.push({
          latitude: midLat,
          longitude: midLng,
          stopIndex: idx,
          name: `Approaching ${s.name}`,
        });
      }
      pts.push({
        latitude: lat,
        longitude: lng,
        stopIndex: idx,
        name: s.name,
      });
    });

    if (
      tripDirection !== 'FROM_CAMPUS' &&
      college &&
      Number.isFinite(Number(college.latitude)) &&
      Number.isFinite(Number(college.longitude))
    ) {
      pts.push({
        latitude: Number(college.latitude),
        longitude: Number(college.longitude),
        stopIndex: stops.length,
        name: college.name || 'College Campus',
      });
    }
    return pts;
  }, [route?.orderedStops, college, tripDirection]);

  // Ordered stops + campus for road-following OSRM polyline
  const roadWaypoints = useMemo(() => {
    const rawStops = route?.orderedStops || [];
    const stops = tripDirection === 'FROM_CAMPUS' ? [...rawStops].reverse() : rawStops;
    const pts = [];
    if (
      tripDirection === 'FROM_CAMPUS' &&
      college &&
      Number.isFinite(Number(college.latitude)) &&
      Number.isFinite(Number(college.longitude))
    ) {
      pts.push({
        latitude: Number(college.latitude),
        longitude: Number(college.longitude),
      });
    }
    stops.forEach((s) => {
      pts.push({
        latitude: Number(s.latitude),
        longitude: Number(s.longitude),
      });
    });
    if (
      tripDirection !== 'FROM_CAMPUS' &&
      college &&
      Number.isFinite(Number(college.latitude)) &&
      Number.isFinite(Number(college.longitude))
    ) {
      pts.push({
        latitude: Number(college.latitude),
        longitude: Number(college.longitude),
      });
    }
    return pts;
  }, [route?.orderedStops, college, tripDirection]);

  const roadRoute = useRoadRoute(roadWaypoints);

  // Build simulation track along real road geometry when available, falling back to routeWaypoints
  const simTrack = useMemo(() => {
    const stops = route?.orderedStops || [];
    const rawPts =
      roadRoute.isRoadRouted && roadRoute.positions.length >= 2
        ? roadRoute.positions
        : routeWaypoints.map((p) => [p.latitude, p.longitude]);

    if (rawPts.length === 0) return [];
    const maxSamples = 36;
    const stride = Math.max(1, Math.floor(rawPts.length / maxSamples));
    const sampled = rawPts.filter((_, idx) => idx % stride === 0 || idx === rawPts.length - 1);

    return sampled.map(([lat, lng], idx) => {
      const next = sampled[idx + 1] || sampled[idx];
      const prev = sampled[Math.max(0, idx - 1)];
      const refFrom = idx + 1 < sampled.length ? [lat, lng] : prev;
      const refTo = idx + 1 < sampled.length ? next : [lat, lng];
      const dLat = refTo[0] - refFrom[0];
      const dLng = (refTo[1] - refFrom[1]) * Math.cos((lat * Math.PI) / 180);
      const heading =
        Math.abs(dLat) > 1e-7 || Math.abs(dLng) > 1e-7
          ? Math.round(((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360)
          : 0;

      let nearestStopIndex = 0;
      let bestDist = Infinity;
      stops.forEach((s, sIdx) => {
        const d = calculateDistanceKm(lat, lng, Number(s.latitude), Number(s.longitude));
        if (Number.isFinite(d) && d < bestDist) {
          bestDist = d;
          nearestStopIndex = sIdx;
        }
      });

      return {
        latitude: lat,
        longitude: lng,
        heading,
        stopIndex: nearestStopIndex,
      };
    });
  }, [roadRoute.isRoadRouted, roadRoute.positions, routeWaypoints, route?.orderedStops]);

  // 4. Broadcast live location when trip is active (paused when holding at a stop!)
  useEffect(() => {
    if (!isTripActive || !assignedBusId) {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
        gpsWatchRef.current = null;
      }
      return;
    }

    if (isHolding) {
      // Keep live heartbeat stationary while driver holds at the stop
      const holdTimer = setInterval(() => {
        updateLiveTelemetry(assignedBusId, {
          speedKmh: 0,
        }).catch(() => {});
      }, 3000);
      return () => clearInterval(holdTimer);
    }

    if (trackingMode === TRACKING_MODE.LIVE_GPS) {
      if (!navigator.geolocation) {
        toast.error('Geolocation is not supported in this browser. Switching to Simulation.');
        setTrackingMode(TRACKING_MODE.SIMULATION);
        return;
      }

      gpsWatchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const speedKmh = pos.coords.speed
            ? Math.max(0, Math.round(pos.coords.speed * 3.6))
            : 0;
          updateLiveTelemetry(assignedBusId, {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            speedKmh,
            heading: Math.round(pos.coords.heading || 0),
            accuracy: Math.round(pos.coords.accuracy || 15),
            trackingMode: TRACKING_MODE.LIVE_GPS,
          }).catch((err) => console.error('GPS update failed:', err));
        },
        (err) => {
          toast.error(`GPS error: ${err.message}`);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
      );

      return () => {
        if (gpsWatchRef.current !== null) {
          navigator.geolocation.clearWatch(gpsWatchRef.current);
          gpsWatchRef.current = null;
        }
      };
    }

    // SIMULATION mode: step along road polyline (or waypoints) every 3.5 seconds
    const timer = setInterval(() => {
      const track = simTrack.length > 0 ? simTrack : routeWaypoints;
      if (track.length === 0) return;
      simStepRef.current = (simStepRef.current + 1) % track.length;
      const wp = track[simStepRef.current];
      updateLiveTelemetry(assignedBusId, {
        latitude: wp.latitude,
        longitude: wp.longitude,
        speedKmh: 30,
        heading: Number.isFinite(wp.heading) ? wp.heading : 90,
        accuracy: 8,
        currentStopIndex: wp.stopIndex ?? 0,
        trackingMode: TRACKING_MODE.SIMULATION,
      }).catch((err) => console.error('Simulation update failed:', err));
    }, 3500);

    return () => clearInterval(timer);
  }, [isTripActive, isHolding, assignedBusId, trackingMode, simTrack, routeWaypoints]);

  // 5. Automatic 500m Proximity & Arrival Notification Engine (works in LIVE_GPS & SIMULATION)
  const approachingStopInfo = useMemo(() => {
    if (
      !isTripActive ||
      !liveBus ||
      !Number.isFinite(Number(liveBus.latitude)) ||
      !Number.isFinite(Number(liveBus.longitude))
    ) {
      return null;
    }

    const stops = route?.orderedStops || [];
    let nearest = null;
    let minKm = Infinity;

    stops.forEach((stop, idx) => {
      const d = calculateDistanceKm(
        Number(liveBus.latitude),
        Number(liveBus.longitude),
        Number(stop.latitude),
        Number(stop.longitude)
      );
      if (Number.isFinite(d) && d < minKm) {
        minKm = d;
        nearest = { stop, index: idx, distanceKm: d };
      }
    });

    return nearest;
  }, [isTripActive, liveBus, route?.orderedStops]);

  useEffect(() => {
    if (
      !isTripActive ||
      !activeTrip?.id ||
      !assignedBusId ||
      !user?.uid ||
      !bus ||
      !liveBus ||
      !Number.isFinite(Number(liveBus.latitude)) ||
      !Number.isFinite(Number(liveBus.longitude))
    ) {
      return;
    }

    const stops = route?.orderedStops || [];
    stops.forEach((stop, idx) => {
      const distKm = calculateDistanceKm(
        Number(liveBus.latitude),
        Number(liveBus.longitude),
        Number(stop.latitude),
        Number(stop.longitude)
      );

      if (!Number.isFinite(distKm)) return;

      // Within 500 meters (0.5 km) -> auto-notify students & faculty at this stop + update currentStopIndex
      if (distKm <= 0.5) {
        const approachKey = `${activeTrip.id}:${stop.id}:500m`;
        if (!notifiedProximityRef.current.has(approachKey)) {
          notifiedProximityRef.current.add(approachKey);
          if (liveBus.currentStopIndex !== idx) {
            updateLiveTelemetry(assignedBusId, { currentStopIndex: idx }).catch(() => {});
          }
          sendDriverBusAlert({
            busId: assignedBusId,
            senderId: user.uid,
            stopId: stop.id,
            tripId: activeTrip.id,
            type: NOTIFICATION_TYPE.TRIP_UPDATE,
            title: `Bus ${bus.busNumber} Approaching (500m): ${stop.name}`,
            message: `Your bus is within 500m of ${stop.name}. Please be ready at your boarding stop.`,
          }).catch((err) => console.error('500m alert error:', err));
          toast.success(`Within 500m of ${stop.name} — commuters notified automatically!`);
        }
      }

      // Within 120 meters (0.12 km) -> auto-notify arrival, mark stop RED (completed), advance currentStopIndex
      if (distKm <= 0.12) {
        const arrivedKey = `${activeTrip.id}:${stop.id}:arrived`;
        if (!notifiedProximityRef.current.has(arrivedKey)) {
          notifiedProximityRef.current.add(arrivedKey);
          const nextIdx =
            activeDirection === 'FROM_CAMPUS'
              ? Math.max(0, idx - 1)
              : Math.min(stops.length, idx + 1);
          updateLiveTelemetry(assignedBusId, {
            [`completedStopIds/${stop.id}`]: true,
            currentStopIndex: nextIdx,
          }).catch(() => {});
          sendDriverBusAlert({
            busId: assignedBusId,
            senderId: user.uid,
            stopId: stop.id,
            tripId: activeTrip.id,
            type: NOTIFICATION_TYPE.TRIP_UPDATE,
            title: `Bus ${bus.busNumber} Arrived at ${stop.name}`,
            message: `Bus ${bus.busNumber} has reached ${stop.name}.`,
          }).catch((err) => console.error('Arrival alert error:', err));
          toast.success(`Crossed "${stop.name}" — marked completed (Red) on route map.`);
        }
      }
    });
  }, [
    isTripActive,
    activeTrip?.id,
    assignedBusId,
    user?.uid,
    bus,
    liveBus,
    route?.orderedStops,
  ]);

  // 6. Aggregate "Present / Coming" counts & Late Hold requests per stop
  const { totalWaitingCount, waitingByStop, activeHoldRequests } = useMemo(() => {
    const byStop = {};
    const holds = [];
    let total = 0;

    Object.entries(waitingMap).forEach(([studentUid, w]) => {
      if (!w || w.status !== WAITING_STATUS.WAITING) return;
      if (activeTrip?.id && w.tripId && w.tripId !== activeTrip.id) return;

      total += 1;
      const sId = w.stopId || 'unknown';
      if (!byStop[sId]) {
        byStop[sId] = { presentCount: 0, maxHoldUntil: 0, holdCount: 0 };
      }
      byStop[sId].presentCount += 1;

      if (w.isLate && w.holdUntil && w.holdUntil > now) {
        byStop[sId].holdCount += 1;
        byStop[sId].maxHoldUntil = Math.max(byStop[sId].maxHoldUntil, w.holdUntil);
        holds.push({
          uid: studentUid,
          stopId: sId,
          holdUntil: w.holdUntil,
          holdMinutes: w.holdMinutes || 1,
        });
      }
    });

    return {
      totalWaitingCount: total,
      waitingByStop: byStop,
      activeHoldRequests: holds,
    };
  }, [waitingMap, activeTrip?.id, now]);

  const dailyAttendanceSummary = useMemo(() => {
    const summarize = (mapObj) => {
      let coming = 0;
      let notComing = 0;
      const byStop = {};
      Object.values(mapObj || {}).forEach((entry) => {
        if (!entry) return;
        const sId = entry.stopId || 'unknown';
        if (!byStop[sId]) byStop[sId] = { coming: 0, notComing: 0 };
        if (entry.status === 'COMING') {
          coming += 1;
          byStop[sId].coming += 1;
        } else if (entry.status === 'NOT_COMING') {
          notComing += 1;
          byStop[sId].notComing += 1;
        }
      });
      return { coming, notComing, byStop };
    };

    return {
      today: summarize(todayAttendanceMap),
      tomorrow: summarize(tomorrowAttendanceMap),
    };
  }, [todayAttendanceMap, tomorrowAttendanceMap]);

  // Planned multi-route list for this bus
  const plannedRoutes = useMemo(() => {
    const ids = normalizeRouteIds(bus?.routeId, bus?.routeIds);
    const byId = Object.fromEntries(allRoutes.map((r) => [r.id, r]));
    return ids.map((id) => byId[id] || (route?.id === id ? route : null)).filter(Boolean);
  }, [bus?.routeId, bus?.routeIds, allRoutes, route]);

  // Enrich stops with crossed/completed state + live Next Stop pointer
  const enrichedStops = useMemo(() => {
    const ordered = route?.orderedStops || [];
    const currentIdx = Number(liveBus?.currentStopIndex ?? 0);
    return ordered.map((s, idx) => ({
      ...s,
      isCompleted: Boolean(
        liveBus?.completedStopIds?.[s.id] ||
          (isTripActive && activeDirection !== 'FROM_CAMPUS' && idx < currentIdx)
      ),
    }));
  }, [route?.orderedStops, liveBus?.completedStopIds, liveBus?.currentStopIndex, isTripActive, activeDirection]);

  const nextStopInfo = useMemo(() => {
    const traversal =
      activeDirection === 'FROM_CAMPUS'
        ? [...enrichedStops].map((s, i) => ({ s, i })).reverse()
        : enrichedStops.map((s, i) => ({ s, i }));
    const found = traversal.find(({ s }) => !s.isCompleted);
    if (!found) return null;
    const { s: stop, i: nextIdx } = found;
    const waitInfo = waitingByStop[stop.id] || { presentCount: 0, holdCount: 0, maxHoldUntil: 0 };
    const todayStop = dailyAttendanceSummary.today.byStop[stop.id] || { coming: 0, notComing: 0 };
    return {
      stop,
      index: nextIdx,
      presentCount: waitInfo.presentCount,
      holdCount: waitInfo.holdCount,
      comingToday: todayStop.coming,
    };
  }, [enrichedStops, waitingByStop, dailyAttendanceSummary.today.byStop]);

  // Background OS Notifications: Hold / Wait Requests (pops up even while playing Music or in other apps)
  useEffect(() => {
    if (!isTripActive || !bus) return;
    const stopMap = Object.fromEntries((route?.orderedStops || []).map((s) => [s.id, s]));

    activeHoldRequests.forEach((req) => {
      const key = `${req.uid}:${req.holdUntil}`;
      if (notifiedHoldRef.current.has(key)) return;
      notifiedHoldRef.current.add(key);

      const stopObj = stopMap[req.stopId];
      const stopName = stopObj?.name || 'Stop';
      const present = waitingByStop[req.stopId]?.presentCount || 1;
      const body = `Commuter requested ${req.holdMinutes} min hold at ${stopName} (${present} present now).`;
      toast(`⏳ Hold request at ${stopName} (${req.holdMinutes}m)`, { duration: 5000 });
      showDriverSystemNotification({
        title: `Bus ${bus.busNumber} — Wait Request (${stopName})`,
        body,
        tag: `hold-${req.stopId}`,
      });
    });
  }, [isTripActive, bus, activeHoldRequests, route?.orderedStops, waitingByStop]);

  // Background OS Notifications: Next Stop Commuter Count whenever Next Stop advances
  useEffect(() => {
    if (!isTripActive || !activeTrip?.id || !bus || !nextStopInfo) return;
    const key = `${activeTrip.id}:next:${nextStopInfo.stop.id}`;
    if (notifiedNextStopRef.current === key) return;
    notifiedNextStopRef.current = key;

    const { stop, index, presentCount, holdCount, comingToday } = nextStopInfo;
    const holdText = holdCount > 0 ? ` • ${holdCount} Hold Request(s)` : '';
    showDriverSystemNotification({
      title: `Next Stop #${index + 1}: ${stop.name}`,
      body: `${presentCount} waiting/present • ${comingToday} coming today${holdText}`,
      tag: `next-stop-${bus.id}`,
    });
  }, [isTripActive, activeTrip?.id, bus, nextStopInfo]);

  const handleEnableNotifications = async () => {
    const result = await requestDriverNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      toast.success('Background OS notifications enabled! Alerts will show even over Music/other apps.');
    } else if (result === 'denied') {
      toast.error('Notifications blocked in browser settings. Enable them in Site Settings.');
    } else {
      toast('System notifications are not supported on this browser.');
    }
  };

  const handleSwitchPlannedRoute = async (nextRouteId) => {
    if (!assignedBusId || !nextRouteId || nextRouteId === bus?.routeId) return;
    setSwitchingRoute(true);
    try {
      await switchDriverActiveRoute(assignedBusId, nextRouteId);
      const nextR = plannedRoutes.find((r) => r.id === nextRouteId);
      toast.success(`Switched active route to "${nextR?.name || 'Selected Route'}".`);
    } catch (err) {
      toast.error(err?.message || 'Unable to switch route.');
    } finally {
      setSwitchingRoute(false);
    }
  };

  const handleMarkStopCompleted = async (stop, idx) => {
    if (!assignedBusId) return;
    try {
      const nextIdx =
        activeDirection === 'FROM_CAMPUS'
          ? Math.max(0, idx - 1)
          : Math.min(enrichedStops.length, idx + 1);
      await updateLiveTelemetry(assignedBusId, {
        [`completedStopIds/${stop.id}`]: true,
        currentStopIndex: nextIdx,
      });
      toast.success(`Marked "${stop.name}" crossed (Red).`);
    } catch (err) {
      toast.error(err?.message || 'Unable to mark stop completed.');
    }
  };

  const handleClearDailyTripAlerts = async () => {
    if (!assignedBusId) return;
    try {
      const removed = await cleanupDailyBusNotifications(assignedBusId, {
        clearTripUpdates: true,
      });
      toast.success(
        removed > 0
          ? `Cleared ${removed} daily trip alert(s).`
          : 'No trip alerts to clear.'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to clear daily trip alerts.');
    }
  };

  const handleStartTrip = async () => {
    if (!assignedBusId || !user?.uid) return;
    setBusyAction(true);
    try {
      const startPt =
        simTrack[0] ||
        routeWaypoints[0] || {
          latitude: college.latitude,
          longitude: college.longitude,
        };
      simStepRef.current = 0;
      notifiedProximityRef.current = new Set();
      notifiedHoldRef.current = new Set();
      notifiedNextStopRef.current = '';
      setHoldState(null);
      if (notifPerm === 'default') {
        requestDriverNotificationPermission().then(setNotifPerm).catch(() => {});
      }
      const tripId = await startBusTrip({
        busId: assignedBusId,
        driverId: user.uid,
        routeId: bus?.routeId || null,
        latitude: startPt.latitude,
        longitude: startPt.longitude,
        trackingMode,
        tripDirection,
      });
      const isFromCampus = tripDirection === 'FROM_CAMPUS';
      await sendDriverBusAlert({
        busId: assignedBusId,
        senderId: user.uid,
        tripId,
        type: NOTIFICATION_TYPE.TRIP_UPDATE,
        title: isFromCampus
          ? `Bus ${bus?.busNumber || ''} Has Started from ${college?.name || 'College Campus'}`
          : `Bus ${bus?.busNumber || ''} Has Started (${route?.name || 'Morning Trip'})`,
        message: isFromCampus
          ? `Bus ${bus?.busNumber || ''} has departed from ${college?.name || 'College Campus'}. Track live location on Catch Bus.`
          : `Bus ${bus?.busNumber || ''} has started its trip along ${route?.name || 'the assigned route'}.`,
      }).catch(() => {});
      toast.success(
        isFromCampus
          ? 'Trip started from campus — "Bus Has Started" notification sent!'
          : 'Trip started — "Bus Has Started" notification & 500m alerts active!'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to start trip.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleNotifyBusStartedFromCampus = async () => {
    if (!assignedBusId || !user?.uid || !bus) return;
    setSendingStartNotify(true);
    try {
      await sendDriverBusAlert({
        busId: assignedBusId,
        senderId: user.uid,
        tripId: activeTrip?.id || null,
        type: NOTIFICATION_TYPE.TRIP_UPDATE,
        title: `Bus ${bus.busNumber} Has Started from ${college?.name || 'College Campus'}`,
        message: `Bus ${bus.busNumber} has left ${college?.name || 'College Campus'} on ${route?.name || 'its route'}. Track live location & arrival updates now.`,
      });
      toast.success('"Bus Has Started from Campus" notification sent to commuters!');
    } catch (err) {
      toast.error(err?.message || 'Unable to send departure notification.');
    } finally {
      setSendingStartNotify(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!assignedBusId || !activeTrip) return;
    setBusyAction(true);
    try {
      await updateTripStatus({
        busId: assignedBusId,
        tripId: activeTrip.id,
        status: nextStatus,
      });
      if (nextStatus === TRIP_STATUS.COMPLETED || nextStatus === TRIP_STATUS.CANCELLED) {
        setHoldState(null);
      }
      toast.success(`Trip status updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      toast.error(err?.message || 'Unable to update trip status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleHoldBusAtStop = (stop, holdUntilMs) => {
    const targetUntil = holdUntilMs > now ? holdUntilMs : now + 2 * 60_000;
    setHoldState({
      stopId: stop.id,
      stopName: stop.name,
      until: targetUntil,
    });
    if (assignedBusId) {
      updateLiveTelemetry(assignedBusId, { speedKmh: 0 }).catch(() => {});
    }
    toast.success(`Bus stopped & holding at ${stop.name}.`);
  };

  const handleResumeFromHold = () => {
    setHoldState(null);
    toast.success('Hold released — resuming route.');
  };

  const handleSendAlert = async (e) => {
    e.preventDefault();
    if (!assignedBusId || !user?.uid) return;
    setSendingAlert(true);
    try {
      await sendDriverBusAlert({
        busId: assignedBusId,
        senderId: user.uid,
        title: alertForm.title,
        message: alertForm.message,
        type: alertForm.type,
        tripId: activeTrip?.id || null,
      });
      toast.success('Alert sent to bus commuters & admin.');
      setAlertForm((p) => ({ ...p, title: '', message: '' }));
    } catch (err) {
      toast.error(err?.message || 'Unable to send alert.');
    } finally {
      setSendingAlert(false);
    }
  };

  const handleDeleteAlert = async (alertId) => {
    if (!assignedBusId || !window.confirm('Delete this bus alert?')) return;
    try {
      await deleteDriverBusAlert(assignedBusId, alertId);
      toast.success('Bus alert deleted.');
    } catch (err) {
      toast.error(err?.message || 'Unable to delete alert.');
    }
  };

  const handleDeleteTrip = async (tripId) => {
    if (!assignedBusId || !window.confirm('Delete this completed trip log?')) return;
    try {
      await deleteDriverTrip(assignedBusId, tripId);
      toast.success('Trip log deleted.');
    } catch (err) {
      toast.error(err?.message || 'Unable to delete trip log.');
    }
  };

  const pendingStopRequests = useMemo(
    () => busStopRequests.filter((r) => r.status === STOP_REQUEST_STATUS.PENDING),
    [busStopRequests]
  );

  const boardedCount = useMemo(
    () => Object.values(boardingLogs || {}).filter((l) => l.status === 'BOARDED').length,
    [boardingLogs]
  );

  const handleAcceptStopRequest = async (req) => {
    if (!route?.id || !user?.uid) {
      toast.error('Active route must be loaded before accepting a stop.');
      return;
    }
    setReviewingStopId(req.uid);
    try {
      await approveCustomStopRequest({
        request: req,
        route,
        collegeSettings: college,
        adminUid: user.uid,
        reviewerRole: ROLES.DRIVER,
      });
      toast.success(
        `Accepted "${req.stopName}"! Added to ${route.name} and notified Admin & ${req.studentName}.`
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to accept stop request.');
    } finally {
      setReviewingStopId('');
    }
  };

  const handleDeclineStopRequest = async (req) => {
    if (!user?.uid) return;
    const reason = window.prompt(
      `Optional reason for declining "${req.stopName}":`,
      'Main road location is outside safe route turn'
    );
    if (reason === null) return;
    setReviewingStopId(req.uid);
    try {
      await rejectCustomStopRequest({
        requestUid: req.uid,
        adminUid: user.uid,
        reviewerRole: ROLES.DRIVER,
        reason,
      });
      toast.success(`Declined stop request "${req.stopName}".`);
    } catch (err) {
      toast.error(err?.message || 'Unable to decline stop request.');
    } finally {
      setReviewingStopId('');
    }
  };

  const handleDriverSos = async () => {
    if (!user?.uid || !bus) return;
    if (
      !window.confirm(
        `Send emergency SOS / Breakdown alert for Bus ${bus.busNumber} to Admin & Commuters?`
      )
    ) {
      return;
    }
    setTriggeringSos(true);
    try {
      await triggerSosAlert({
        reporterId: user.uid,
        reporterName: driverRecord?.name || profile?.name || 'Driver',
        reporterRole: ROLES.DRIVER,
        busId: assignedBusId,
        busNumber: bus.busNumber,
        stopName: nextStopInfo?.stop?.name || '',
        latitude: liveBus?.latitude,
        longitude: liveBus?.longitude,
        type: 'BREAKDOWN',
      });
      toast.success('Emergency Breakdown / SOS sent to Admin & Bus Commuters!');
    } catch (err) {
      toast.error(err?.message || 'Unable to send SOS alert.');
    } finally {
      setTriggeringSos(false);
    }
  };

  const handleClearLivePin = async () => {
    if (!assignedBusId) return;
    try {
      await clearLiveBusTelemetry(assignedBusId);
      toast.success('Cleared last live GPS marker.');
    } catch (err) {
      toast.error(err?.message || 'Unable to clear live telemetry.');
    }
  };

  const mapPolylines = useMemo(() => {
    if (roadRoute.positions.length < 2) return [];
    return [
      {
        id: 'driver-route-line',
        positions: roadRoute.positions,
        color: '#2563EB',
        dashed: !roadRoute.isRoadRouted,
        isRoadRouted: roadRoute.isRoadRouted,
      },
    ];
  }, [roadRoute.positions, roadRoute.isRoadRouted]);

  const mapBuses = useMemo(() => {
    if (
      !bus ||
      !liveBus ||
      !Number.isFinite(Number(liveBus.latitude)) ||
      !Number.isFinite(Number(liveBus.longitude))
    ) {
      return [];
    }
    return [
      {
        busId: bus.id,
        busNumber: bus.busNumber,
        latitude: Number(liveBus.latitude),
        longitude: Number(liveBus.longitude),
        freshness: getLiveFreshness(liveBus.lastUpdated),
        tripStatus: liveBus.status,
        heading: Number(liveBus.heading || 0),
        popupContent: (
          <div className="text-xs">
            <p className="font-bold text-[#0F172A]">Bus {bus.busNumber}</p>
            <p className="text-slate-600">Status: {liveBus.status}</p>
            <p className="text-slate-400">
              Updated {formatRelativeTime(liveBus.lastUpdated)}
            </p>
          </div>
        ),
      },
    ];
  }, [bus, liveBus]);

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading Driver Portal..." />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 sm:pb-8">
      {/* Top Sticky Driver App Bar */}
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="glass-logo-3d h-10 w-10 shrink-0 rounded-2xl object-contain p-0.5"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="truncate text-sm font-bold text-[#0F172A] sm:text-base">
                  {bus ? `Bus ${bus.busNumber}` : 'Catch Bus — Driver'}
                </h1>
                {(driverRecord?.driverCode || profile?.driverCode) && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                    <BadgeCheck className="h-3 w-3" />
                    {driverRecord?.driverCode || profile?.driverCode}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {driverRecord?.name || profile?.name || user?.email}
                {route ? ` • ${route.name}` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {assignedBusId && bus && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setQrModalOpen(true)}
                  title="Scan Student QR Pass"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span className="hidden sm:inline">Scan QR</span>
                  {boardedCount > 0 && (
                    <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-bold text-[#16A34A]">
                      {boardedCount}
                    </span>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  loading={triggeringSos}
                  onClick={handleDriverSos}
                  title="Send Breakdown / SOS Alert"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">SOS</span>
                </Button>
              </>
            )}
            <StatusIndicator
              status={activeTrip?.status || liveBus?.status || TRIP_STATUS.NOT_STARTED}
            />
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Top Navigation Pills */}
        {assignedBusId && bus && (
          <div className="mx-auto hidden max-w-6xl items-center gap-2 border-t border-slate-100 px-6 py-2 sm:flex">
            {DRIVER_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === 'stops' &&
                    (activeHoldRequests.length > 0 || pendingStopRequests.length > 0) && (
                    <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                      {activeHoldRequests.length + pendingStopRequests.length}
                    </span>
                  )}
                </button>
              );
            })}
            <div className="ml-auto flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium">
                <Users className="h-3 w-3 text-[#2563EB]" />
                {totalWaitingCount} present
              </span>
              {notifPerm === 'granted' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-[#16A34A]">
                  <BellRing className="h-3 w-3" />
                  BG Alerts On
                </span>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {permError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-[#DC2626]">
            <p className="font-semibold">Database Permission Notice</p>
            <p className="mt-1">{permError}</p>
          </div>
        )}

        {!assignedBusId || !bus ? (
          <Card>
            <EmptyState
              icon={Bus}
              title="No Bus Assigned Yet"
              description={`Your driver account (${
                driverRecord?.driverCode || profile?.driverCode || user?.email
              }) is active, but the Transport Administrator has not assigned a bus to you yet.`}
            />
          </Card>
        ) : (
          <>
            {/* Incoming Main-Road Stop Requests (Notified to Driver for Immediate Acceptance) */}
            {pendingStopRequests.length > 0 && (
              <div className="space-y-2.5">
                {pendingStopRequests.map((req) => (
                  <div
                    key={req.uid}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                        <MapPin className="h-4 w-4 shrink-0 text-[#16A34A]" />
                        New Main-Road Stop Request: &ldquo;{req.stopName}&rdquo;
                      </p>
                      <p className="text-[11px] text-slate-700">
                        From <strong>{req.studentName}</strong> ({req.rollNumber})
                        {req.note ? ` • Note: ${req.note}` : ''}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {Number(req.latitude).toFixed(5)}, {Number(req.longitude).toFixed(5)}
                        {' • '}
                        <a
                          href={getGoogleMapsPinUrl(req.latitude, req.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-sans font-semibold text-[#2563EB] underline"
                        >
                          View on Map
                        </a>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="success"
                        loading={reviewingStopId === req.uid}
                        onClick={() => handleAcceptStopRequest(req)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept &amp; Add Stop
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={reviewingStopId === req.uid}
                        onClick={() => handleDeclineStopRequest(req)}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Incoming Open SOS Alerts for this Bus */}
            {sosAlerts.length > 0 && (
              <div className="space-y-2">
                {sosAlerts.map((sos) => (
                  <div
                    key={sos.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-950"
                  >
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                      <div>
                        <p className="font-bold">
                          SOS ({sos.type}) — {sos.reporterName}
                          {sos.stopName ? ` @ ${sos.stopName}` : ''}
                        </p>
                        <p className="text-[11px]">{sos.message}</p>
                      </div>
                    </div>
                    {sos.latitude && sos.longitude && (
                      <a
                        href={getGoogleMapsPinUrl(sos.latitude, sos.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#DC2626] hover:bg-red-50"
                      >
                        Open SOS GPS
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Live Hold / 500m Proximity Banners (always visible at top on active alerts) */}
            {(isHolding || (approachingStopInfo && approachingStopInfo.distanceKm <= 0.5)) && (
              <div className="space-y-2.5">
                {isHolding && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                    <div className="flex items-center gap-2.5">
                      <PauseCircle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
                      <div>
                        <p className="font-bold">Holding at {holdState.stopName}</p>
                        <p className="mt-0.5 text-amber-800">
                          Remaining:{' '}
                          <strong className="font-mono text-sm">
                            {formatCountdown(holdState.until - now)}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <Button size="sm" variant="primary" onClick={handleResumeFromHold}>
                      All Boarded — Resume
                    </Button>
                  </div>
                )}

                {approachingStopInfo && approachingStopInfo.distanceKm <= 0.5 && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950">
                    <div className="flex items-center gap-2">
                      <Radio className="h-4 w-4 shrink-0 animate-pulse text-[#2563EB]" />
                      <span>
                        <strong>
                          {Math.round(approachingStopInfo.distanceKm * 1000)}m to Stop #
                          {approachingStopInfo.index + 1}: {approachingStopInfo.stop.name}
                        </strong>{' '}
                        ({waitingByStop[approachingStopInfo.stop.id]?.presentCount || 0} present)
                      </span>
                    </div>
                    {!isHolding && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          handleHoldBusAtStop(
                            approachingStopInfo.stop,
                            waitingByStop[approachingStopInfo.stop.id]?.maxHoldUntil ||
                              now + 2 * 60_000
                          )
                        }
                      >
                        <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                        Hold Bus
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 1: TRIP & CONTROLS */}
            {activeTab === 'trip' && (
              <div className="space-y-4">
                {/* Mobile-Friendly Quick Summary Cards */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card>
                    <p className="text-[11px] font-medium text-slate-500">Next Upcoming Stop</p>
                    <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                      {nextStopInfo
                        ? `#${nextStopInfo.index + 1} ${nextStopInfo.stop.name}`
                        : enrichedStops.length > 0
                        ? 'All Stops Completed'
                        : 'No Stops Set'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#2563EB]">
                      {nextStopInfo
                        ? `${nextStopInfo.presentCount} present • ${nextStopInfo.comingToday} coming${
                            nextStopInfo.holdCount > 0 ? ` • ${nextStopInfo.holdCount} hold` : ''
                          }`
                        : 'Destination: College Campus'}
                    </p>
                  </Card>

                  <Card>
                    <p className="text-[11px] font-medium text-slate-500">Wait &amp; Daily Plan</p>
                    <p className="mt-1 flex items-center gap-1.5 text-base font-bold text-[#0F172A]">
                      <Users className="h-4 w-4 text-[#2563EB]" />
                      {totalWaitingCount}
                      <span className="text-[11px] font-medium text-slate-400">waiting now</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Morning: <strong>{dailyAttendanceSummary.today.coming}</strong> in • Tomorrow:{' '}
                      <strong>{dailyAttendanceSummary.tomorrow.coming}</strong>
                    </p>
                  </Card>

                  <Card>
                    <p className="text-[11px] font-medium text-slate-500">Active Route</p>
                    <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                      {route?.name || 'No route assigned'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Departs: {bus.departureTime || '—'} • {enrichedStops.filter((s) => s.isCompleted).length}/
                      {enrichedStops.length} crossed
                    </p>
                  </Card>

                  <Card>
                    <p className="text-[11px] font-medium text-slate-500">Telemetry &amp; BG</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <StatusIndicator status={getLiveFreshness(liveBus?.lastUpdated)} />
                      <span className="text-[11px] text-slate-500">
                        {formatRelativeTime(liveBus?.lastUpdated)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {trackingMode === TRACKING_MODE.LIVE_GPS ? 'Live GPS' : 'Simulation'}
                      {wakeLockActive ? ' • Wake Lock' : ''}
                    </p>
                  </Card>
                </div>

                {/* Multi-Route Switcher when Bus covers 2+ routes */}
                {plannedRoutes.length >= 2 && (
                  <Card
                    title={
                      <span className="inline-flex items-center gap-2">
                        <Repeat className="h-4 w-4 text-[#2563EB]" />
                        Multi-Route Plan ({plannedRoutes.length} Routes Assigned)
                      </span>
                    }
                    subtitle="Switch active route anytime when this bus covers a different route"
                  >
                    <div className="flex flex-wrap gap-2">
                      {plannedRoutes.map((r) => {
                        const isActiveRoute = r.id === bus.routeId;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={switchingRoute}
                            onClick={() => handleSwitchPlannedRoute(r.id)}
                            className={`rounded-xl border px-3.5 py-2 text-left text-xs transition-all ${
                              isActiveRoute
                                ? 'border-[#2563EB] bg-blue-50 font-bold text-[#2563EB] ring-2 ring-[#2563EB]/20'
                                : 'border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <p>{r.name}</p>
                            <p className="text-[10px] font-normal text-slate-500">
                              {r.orderedStops?.length || 0} stops • {r.origin}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Left: Start/End Trip + Background Music Mode */}
                  <div className="space-y-4 lg:col-span-6">
                    <Card
                      title="Trip &amp; Background Tracking"
                      subtitle="Turn on Net + GPS, start trip, and freely play music or use other apps"
                    >
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A]">
                              Background Pop-up Alerts (Works Over Music)
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {notifPerm === 'granted'
                                ? 'Active — Next Stop waiting counts & Wait Requests pop up in notification tray.'
                                : 'Allow notifications so Hold requests & Next Stop counts notify you in background.'}
                            </p>
                          </div>
                          {notifPerm !== 'granted' ? (
                            <Button size="sm" variant="secondary" onClick={handleEnableNotifications}>
                              <BellRing className="h-3.5 w-3.5 text-[#2563EB]" />
                              Enable Alerts
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-[#16A34A]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Ready
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                            Trip Direction
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setTripDirection('TO_CAMPUS')}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                tripDirection === 'TO_CAMPUS'
                                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              To Campus (Morning)
                            </button>
                            <button
                              type="button"
                              onClick={() => setTripDirection('FROM_CAMPUS')}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                tripDirection === 'FROM_CAMPUS'
                                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              From Campus (Return)
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                            Location Source
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setTrackingMode(TRACKING_MODE.LIVE_GPS)}
                              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                                trackingMode === TRACKING_MODE.LIVE_GPS
                                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              Live Device GPS
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrackingMode(TRACKING_MODE.SIMULATION)}
                              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                                trackingMode === TRACKING_MODE.SIMULATION
                                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              Simulation Mode
                            </button>
                          </div>
                        </div>

                        {!isTripActive ? (
                          <div className="space-y-2">
                            <Button
                              onClick={handleStartTrip}
                              loading={busyAction}
                              className="w-full"
                              size="lg"
                            >
                              <Play className="h-4 w-4" />
                              {tripDirection === 'FROM_CAMPUS'
                                ? 'Start Trip & Notify Left Campus'
                                : 'Start Trip Automatically'}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={handleNotifyBusStartedFromCampus}
                              loading={sendingStartNotify}
                              className="w-full border-blue-200 text-[#2563EB] hover:bg-blue-50"
                            >
                              <BellRing className="h-3.5 w-3.5" />
                              Send &ldquo;Bus Started from Campus&rdquo; Alert
                            </Button>
                            {liveBus && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleClearLivePin}
                                className="w-full text-slate-500 hover:text-[#DC2626]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Clear Last GPS Marker
                              </Button>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs font-medium text-emerald-900">
                              <Radio className="h-4 w-4 shrink-0 animate-pulse text-[#16A34A]" />
                              <span>
                                {isHolding
                                  ? `Stopped / Holding (${formatCountdown(holdState.until - now)})`
                                  : `Trip Running (${activeTrip.status}) — GPS & BG Alerts Active`}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {activeTrip.status !== TRIP_STATUS.ON_ROUTE && (
                                <Button
                                  variant="success"
                                  onClick={() => handleStatusChange(TRIP_STATUS.ON_ROUTE)}
                                  loading={busyAction}
                                >
                                  Resume On Route
                                </Button>
                              )}
                              {activeTrip.status !== TRIP_STATUS.DELAYED && (
                                <Button
                                  variant="secondary"
                                  onClick={() => handleStatusChange(TRIP_STATUS.DELAYED)}
                                  loading={busyAction}
                                >
                                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                                  Mark Delayed
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                onClick={() => handleStatusChange(TRIP_STATUS.BREAKDOWN)}
                                loading={busyAction}
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Breakdown
                              </Button>
                              <Button
                                variant="primary"
                                onClick={() => handleStatusChange(TRIP_STATUS.COMPLETED)}
                                loading={busyAction}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Complete Trip
                              </Button>
                            </div>

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={handleNotifyBusStartedFromCampus}
                              loading={sendingStartNotify}
                              className="w-full border-blue-200 text-[#2563EB] hover:bg-blue-50"
                            >
                              <BellRing className="h-3.5 w-3.5" />
                              Notify: Bus Started from Campus
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleStatusChange(TRIP_STATUS.CANCELLED)}
                              className="w-full text-[#DC2626]"
                            >
                              <Square className="h-3.5 w-3.5" />
                              Cancel Trip
                            </Button>
                          </div>
                        )}
                      </div>
                    </Card>

                    {trips.length > 0 && (
                      <Card title={`Recent Trips (${trips.length})`}>
                        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                          {trips.slice(0, 6).map((trip) => {
                            const canDelete =
                              trip.status === TRIP_STATUS.COMPLETED ||
                              trip.status === TRIP_STATUS.CANCELLED;
                            return (
                              <div
                                key={trip.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  <StatusIndicator status={trip.status} />
                                  <span className="text-[11px] text-slate-400">
                                    {formatRelativeTime(trip.startedAt)}
                                  </span>
                                </div>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTrip(trip.id)}
                                    title="Delete trip record"
                                    className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    )}
                  </div>

                  {/* Right: Broadcast Alert + Recent Bus Alerts */}
                  <div className="space-y-4 lg:col-span-6">
                    <Card
                      title="Send Bus Alert"
                      subtitle={`Broadcast to commuters riding Bus ${bus.busNumber}`}
                    >
                      <form onSubmit={handleSendAlert} className="space-y-3">
                        <select
                          value={alertForm.type}
                          onChange={(e) =>
                            setAlertForm((p) => ({ ...p, type: e.target.value }))
                          }
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                        >
                          <option value={NOTIFICATION_TYPE.DELAY}>Delay Alert</option>
                          <option value={NOTIFICATION_TYPE.EMERGENCY}>Emergency</option>
                          <option value={NOTIFICATION_TYPE.TRIP_UPDATE}>Trip Update</option>
                        </select>
                        <input
                          type="text"
                          required
                          value={alertForm.title}
                          onChange={(e) =>
                            setAlertForm((p) => ({ ...p, title: e.target.value }))
                          }
                          placeholder="e.g., Traffic delay near Main Circle"
                          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                        />
                        <textarea
                          required
                          rows={2}
                          value={alertForm.message}
                          onChange={(e) =>
                            setAlertForm((p) => ({ ...p, message: e.target.value }))
                          }
                          placeholder="Running 10 minutes behind schedule."
                          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                        />
                        <Button type="submit" loading={sendingAlert} className="w-full" size="sm">
                          <Send className="h-3.5 w-3.5" />
                          Send Bus Alert
                        </Button>
                      </form>

                      {busAlerts.length > 0 && (
                        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-slate-500">
                              Today&apos;s Bus Alerts ({busAlerts.length})
                            </p>
                            <button
                              type="button"
                              onClick={handleClearDailyTripAlerts}
                              className="text-[11px] font-semibold text-[#DC2626] hover:underline"
                            >
                              Clear Trip Alerts
                            </button>
                          </div>
                          {busAlerts.slice(0, 5).map((a) => (
                            <div
                              key={a.id}
                              className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#0F172A]">{a.title}</span>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-slate-400">
                                    {formatRelativeTime(a.timestamp)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAlert(a.id)}
                                    title="Delete alert"
                                    className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              <p className="mt-0.5 text-[11px]">{a.message}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LIVE ROUTE MAP (Red Completed Stops + 3D Bus + Road Route) */}
            {activeTab === 'map' && (
              <div className="space-y-3">
                {nextStopInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-white px-4 py-3 text-xs shadow-2xs">
                    <div>
                      <p className="text-[10px] font-bold tracking-wide text-[#2563EB] uppercase">
                        Next Stop • #{nextStopInfo.index + 1}
                      </p>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {nextStopInfo.stop.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {nextStopInfo.presentCount} waiting now • {nextStopInfo.comingToday} coming today
                        {nextStopInfo.holdCount > 0
                          ? ` • ${nextStopInfo.holdCount} Hold Request`
                          : ''}
                      </p>
                    </div>
                    {isTripActive && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          handleMarkStopCompleted(nextStopInfo.stop, nextStopInfo.index)
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#DC2626]" />
                        Mark Crossed (Red)
                      </Button>
                    )}
                  </div>
                )}

                <Card
                  title="Live Route Map"
                  subtitle={
                    route
                      ? `${route.origin} → ${route.destination} (Red = Crossed stops)`
                      : 'College campus destination'
                  }
                  action={
                    college?.latitude && (
                      <a
                        href={getGoogleMapsDirectionsUrl({
                          destinationLat: college.latitude,
                          destinationLng: college.longitude,
                          originLat: liveBus?.latitude,
                          originLng: liveBus?.longitude,
                          waypoints: route?.orderedStops || [],
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Google Maps
                      </a>
                    )
                  }
                >
                  <Map
                    heightClass="h-[58vh] min-h-[380px]"
                    center={
                      mapBuses.length > 0
                        ? [mapBuses[0].latitude, mapBuses[0].longitude]
                        : [college.latitude, college.longitude]
                    }
                    zoom={mapBuses.length > 0 ? 16 : 13}
                    autoFit={mapBuses.length === 0 && routeWaypoints.length > 0}
                    buses={mapBuses}
                    stops={enrichedStops}
                    polylines={mapPolylines}
                    college={college}
                    showSchematicBadge={mapPolylines.length > 0}
                  />
                </Card>
              </div>
            )}

            {/* TAB 3: ROUTE STOPS + PRESENT + RED COMPLETED MARKS + HOLD */}
            {activeTab === 'stops' && (
              <Card
                title={`Route Stops (${enrichedStops.length})`}
                subtitle="Red = Completed / Crossed • Tap Stop & Hold if commuter asked to wait"
              >
                {!enrichedStops.length ? (
                  <p className="text-xs text-slate-500">
                    No stops configured on this bus&apos;s route yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {enrichedStops.map((stop, idx) => {
                      const info = waitingByStop[stop.id] || {
                        presentCount: 0,
                        holdCount: 0,
                        maxHoldUntil: 0,
                      };
                      const todayStop = dailyAttendanceSummary.today.byStop[stop.id] || {
                        coming: 0,
                        notComing: 0,
                      };
                      const tomorrowStop = dailyAttendanceSummary.tomorrow.byStop[
                        stop.id
                      ] || { coming: 0, notComing: 0 };
                      const hasHoldRequest = info.holdCount > 0 && info.maxHoldUntil > now;
                      const isCurrentlyHeldHere = isHolding && holdState?.stopId === stop.id;
                      const isNextStop = nextStopInfo?.stop?.id === stop.id;

                      return (
                        <div
                          key={stop.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs ${
                            isCurrentlyHeldHere
                              ? 'border-amber-300 bg-amber-50'
                              : stop.isCompleted
                              ? 'border-red-200 bg-red-50/40'
                              : hasHoldRequest
                              ? 'border-red-300 bg-red-50/60'
                              : isNextStop
                              ? 'border-blue-300 bg-blue-50/50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                                stop.isCompleted
                                  ? 'bg-[#DC2626]'
                                  : isNextStop
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#2563EB]'
                              }`}
                            >
                              {stop.isCompleted ? '✓' : stop.order ?? idx + 1}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-[#0F172A]">{stop.name}</p>
                                {stop.isCompleted && (
                                  <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                                    Crossed
                                  </span>
                                )}
                                {isNextStop && !stop.isCompleted && (
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#16A34A]">
                                    Next Stop
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Pickup: {stop.scheduledTime || '—'} • Morning: {todayStop.coming} •
                                Tomorrow: {tomorrowStop.coming}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                info.presentCount > 0
                                  ? 'bg-emerald-50 text-[#16A34A]'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <Hand className="h-3 w-3" />
                              {info.presentCount} Present
                            </span>

                            {hasHoldRequest && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                                <Clock className="h-3 w-3" />
                                Hold ({formatCountdown(info.maxHoldUntil - now)})
                              </span>
                            )}

                            {isTripActive && !stop.isCompleted && (
                              <>
                                {isCurrentlyHeldHere ? (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onClick={handleResumeFromHold}
                                  >
                                    Resume
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant={hasHoldRequest ? 'danger' : 'secondary'}
                                    onClick={() =>
                                      handleHoldBusAtStop(
                                        stop,
                                        hasHoldRequest
                                          ? info.maxHoldUntil
                                          : now + 2 * 60_000
                                      )
                                    }
                                  >
                                    <PauseCircle className="h-3.5 w-3.5" />
                                    {hasHoldRequest ? 'Stop & Hold' : 'Stop Here'}
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleMarkStopCompleted(stop, idx)}
                                  title="Mark stop crossed (Red)"
                                  className="text-[#DC2626] hover:bg-red-50"
                                >
                                  Crossed
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {/* TAB 4: TEMPORARY DAILY CHAT WITH STUDENTS */}
            {activeTab === 'chat' && (
              <BusChatBox
                busId={assignedBusId}
                busNumber={bus?.busNumber}
                currentUserId={user?.uid}
                currentUserName={driverRecord?.name || profile?.name || 'Driver'}
                currentUserRole="driver"
                canClearChat
                heightClass="h-[55vh] min-h-[280px]"
              />
            )}

            {/* TAB 5: DRIVER PROFILE, SALARY, ROUTE PLAN & BACKGROUND SETTINGS */}
            {activeTab === 'profile' && (
              <div className="space-y-4">
                <Card
                  title="Driver Profile &amp; Salary"
                  subtitle="Assigned vehicle, Driver ID credentials &amp; monthly pay"
                >
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-slate-500">Driver Name</p>
                      <p className="mt-1 text-sm font-bold text-[#0F172A]">
                        {driverRecord?.name || profile?.name || '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-slate-500">Driver ID / Login</p>
                      <p className="mt-1 font-mono text-sm font-bold text-indigo-700">
                        {driverRecord?.driverCode || profile?.driverCode || user?.email}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-slate-500">Assigned Bus</p>
                      <p className="mt-1 text-sm font-bold text-[#0F172A]">
                        {bus.busNumber} ({bus.registrationNumber})
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                      <p className="text-slate-500">Monthly Salary</p>
                      <div className="mt-1 flex items-center gap-2">
                        <p className="text-sm font-bold text-[#0F172A]">
                          {formatCurrencyINR(driverRecord?.salary || 0)}
                        </p>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            driverRecord?.salaryStatus === 'paid'
                              ? 'bg-emerald-100 text-[#16A34A]'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {driverRecord?.salaryStatus === 'paid' ? 'Paid' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  </div>
                </Card>

                {plannedRoutes.length >= 2 && (
                  <Card
                    title={`Switch Planned Route (${plannedRoutes.length} Routes)`}
                    subtitle="Select which route this bus is operating right now"
                  >
                    <div className="flex flex-wrap gap-2">
                      {plannedRoutes.map((r) => {
                        const isActiveRoute = r.id === bus.routeId;
                        return (
                          <Button
                            key={r.id}
                            size="sm"
                            variant={isActiveRoute ? 'primary' : 'secondary'}
                            loading={switchingRoute}
                            onClick={() => handleSwitchPlannedRoute(r.id)}
                          >
                            <Repeat className="h-3.5 w-3.5" />
                            {r.name}
                          </Button>
                        );
                      })}
                    </div>
                  </Card>
                )}

                <Card
                  title="Background Run &amp; Music Playback Mode"
                  subtitle="Run GPS &amp; receive Next Stop + Wait Request alerts while listening to music"
                >
                  <div className="space-y-3 text-xs text-slate-600">
                    <p>
                      1. Turn ON mobile internet &amp; <strong>Device GPS</strong>, tap{' '}
                      <strong>Start Trip Automatically</strong> in the Trip tab, and enable notifications below.
                    </p>
                    <p>
                      2. Catch Bus uses non-audio system notifications so you can minimize the browser and play Spotify / YouTube Music or open Maps without audio pausing.
                    </p>
                    <p>
                      3. Tip on Android: open browser menu → <strong>Add to Home screen / Install App</strong> and set Battery usage to <strong>Unrestricted</strong> so background GPS stays active.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button
                        size="sm"
                        variant={notifPerm === 'granted' ? 'secondary' : 'primary'}
                        onClick={handleEnableNotifications}
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        {notifPerm === 'granted'
                          ? 'Background Notifications Enabled'
                          : 'Allow Background Notifications'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={logout}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile-First Bottom Navigation Bar */}
      {assignedBusId && bus && (
        <nav
          aria-label="Driver Navigation"
          className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/80 bg-white/85 shadow-[0_-10px_30px_-10px_rgba(15,23,42,0.12)] backdrop-blur-xl sm:hidden"
        >
          <div className="mx-auto grid max-w-xl grid-cols-5 py-1">
            {DRIVER_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'text-[#2563EB]'
                      : 'text-slate-500 hover:text-[#0F172A]'
                  }`}
                >
                  <span
                    className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                      isActive ? 'glass-icon-3d-blue -translate-y-0.5' : 'glass-icon-3d'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.id === 'stops' &&
                      (activeHoldRequests.length > 0 || pendingStopRequests.length > 0) && (
                      <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white shadow-xs">
                        {activeHoldRequests.length + pendingStopRequests.length}
                      </span>
                    )}
                  </span>
                  <span>{tab.label}</span>
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-10 rounded-full bg-[#2563EB]" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
      <DriverQrScannerModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        bus={bus}
        driverUid={user?.uid}
        boardingLogs={boardingLogs}
      />
    </div>
  );
}
