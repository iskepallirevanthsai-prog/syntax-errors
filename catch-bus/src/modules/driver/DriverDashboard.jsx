import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hand,
  IndianRupee,
  LogOut,
  MapPin,
  Navigation,
  PauseCircle,
  Play,
  Radio,
  Send,
  Square,
  Trash2,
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
import {
  cleanupDailyBusNotifications,
  clearLiveBusTelemetry,
  deleteDriverBusAlert,
  deleteDriverTrip,
  sendDriverBusAlert,
  startBusTrip,
  subscribeBusById,
  subscribeBusDailyAttendance,
  subscribeBusFeed,
  subscribeBusTrips,
  subscribeBusWaiting,
  subscribeCollegeForDriver,
  subscribeDriverProfile,
  subscribeLiveBusById,
  subscribeRouteById,
  updateLiveTelemetry,
  updateTripStatus,
} from '../../services/driverPortalService';
import {
  DEFAULT_COLLEGE_SETTINGS,
  NOTIFICATION_TYPE,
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
import { getGoogleMapsDirectionsUrl } from '../../utils/googleMaps';

function formatCountdown(msRemaining) {
  const sec = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function DriverDashboard() {
  const { user, profile, logout } = useAuth();

  const [driverRecord, setDriverRecord] = useState(null);
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [liveBus, setLiveBus] = useState(null);
  const [trips, setTrips] = useState([]);
  const [waitingMap, setWaitingMap] = useState({});
  const [todayAttendanceMap, setTodayAttendanceMap] = useState({});
  const [tomorrowAttendanceMap, setTomorrowAttendanceMap] = useState({});
  const [busAlerts, setBusAlerts] = useState([]);
  const [college, setCollege] = useState(DEFAULT_COLLEGE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [permError, setPermError] = useState('');

  const [trackingMode, setTrackingMode] = useState(TRACKING_MODE.SIMULATION);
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
  const notifiedProximityRef = useRef(new Set());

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

    return () => {
      unsubDriver();
      unsubCollege();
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
    ];

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, [assignedBusId, todayKey, tomorrowKey]);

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

  // Auto-release driver's manual hold if timer expires
  useEffect(() => {
    if (holdState && now >= holdState.until) {
      setHoldState(null);
      toast.success(`Hold at ${holdState.stopName} completed — resuming route.`);
    }
  }, [holdState, now]);

  const isHolding = Boolean(holdState && holdState.until > now);

  // Build simulation waypoints: add a ~400m approach point before each stop so 500m alerts trigger naturally
  const routeWaypoints = useMemo(() => {
    const stops = route?.orderedStops || [];
    const pts = [];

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
  }, [route?.orderedStops, college]);

  // Ordered stops + campus for road-following OSRM polyline
  const roadWaypoints = useMemo(() => {
    const stops = route?.orderedStops || [];
    const pts = stops.map((s) => ({
      latitude: Number(s.latitude),
      longitude: Number(s.longitude),
    }));
    if (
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
  }, [route?.orderedStops, college]);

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

      // Within 100 meters (0.1 km) -> auto-notify arrival
      if (distKm <= 0.1) {
        const arrivedKey = `${activeTrip.id}:${stop.id}:arrived`;
        if (!notifiedProximityRef.current.has(arrivedKey)) {
          notifiedProximityRef.current.add(arrivedKey);
          sendDriverBusAlert({
            busId: assignedBusId,
            senderId: user.uid,
            stopId: stop.id,
            tripId: activeTrip.id,
            type: NOTIFICATION_TYPE.TRIP_UPDATE,
            title: `Bus ${bus.busNumber} Arrived at ${stop.name}`,
            message: `Bus ${bus.busNumber} has reached ${stop.name}.`,
          }).catch((err) => console.error('Arrival alert error:', err));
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
      setHoldState(null);
      await startBusTrip({
        busId: assignedBusId,
        driverId: user.uid,
        routeId: bus?.routeId || null,
        latitude: startPt.latitude,
        longitude: startPt.longitude,
        trackingMode,
      });
      toast.success('Trip started! 500m stop alerts & live tracking active.');
    } catch (err) {
      toast.error(err?.message || 'Unable to start trip.');
    } finally {
      setBusyAction(false);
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
    <div className="min-h-screen bg-[#F8FAFC] p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-xs"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-[#0F172A]">
                  Catch Bus — Driver Portal
                </h1>
                {(driverRecord?.driverCode || profile?.driverCode) && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {driverRecord?.driverCode || profile?.driverCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Driver: {driverRecord?.name || profile?.name || user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusIndicator
              status={activeTrip?.status || liveBus?.status || TRIP_STATUS.NOT_STARTED}
            />
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </header>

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
            {/* Top Summary Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <p className="text-xs font-medium text-slate-500">Assigned Bus</p>
                <p className="mt-1 text-xl font-bold text-[#0F172A]">{bus.busNumber}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {bus.registrationNumber} • {bus.capacity} seats
                </p>
              </Card>

              <Card>
                <p className="text-xs font-medium text-slate-500">Assigned Route</p>
                <p className="mt-1 truncate text-base font-bold text-[#0F172A]">
                  {route?.name || 'No route assigned'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Departs: {bus.departureTime || '—'}
                </p>
              </Card>

              <Card>
                <p className="text-xs font-medium text-slate-500">Present / Daily Plan</p>
                <p className="mt-1 flex items-center gap-2 text-xl font-bold text-[#0F172A]">
                  <Users className="h-5 w-5 text-[#2563EB]" />
                  {totalWaitingCount}
                  <span className="text-xs font-medium text-slate-400">present now</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Morning: <strong>{dailyAttendanceSummary.today.coming}</strong> in /{' '}
                  {dailyAttendanceSummary.today.notComing} off
                </p>
                <p className="text-[11px] text-[#2563EB]">
                  Tomorrow ({formatShortDate(1)}):{' '}
                  <strong>{dailyAttendanceSummary.tomorrow.coming}</strong> coming
                </p>
              </Card>

              <Card>
                <p className="text-xs font-medium text-slate-500">Monthly Salary</p>
                <p className="mt-1 flex items-center gap-1.5 text-xl font-bold text-[#0F172A]">
                  <IndianRupee className="h-4 w-4 text-[#16A34A]" />
                  {formatCurrencyINR(driverRecord?.salary || 0)}
                </p>
                <span
                  className={`mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    driverRecord?.salaryStatus === 'paid'
                      ? 'bg-emerald-50 text-[#16A34A]'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {driverRecord?.salaryStatus === 'paid' ? 'Paid' : 'Pending'}
                </span>
              </Card>

              <Card>
                <p className="text-xs font-medium text-slate-500">Live Telemetry</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <StatusIndicator status={getLiveFreshness(liveBus?.lastUpdated)} />
                  <span className="text-xs text-slate-500">
                    {formatRelativeTime(liveBus?.lastUpdated)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Mode: {trackingMode === TRACKING_MODE.LIVE_GPS ? 'Live GPS' : 'Simulation'}
                </p>
              </Card>
            </div>

            {/* Active Bus Hold / 500m Proximity Banner */}
            {(isHolding || approachingStopInfo?.distanceKm <= 0.5 || activeHoldRequests.length > 0) && (
              <div className="space-y-3">
                {isHolding && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
                    <div className="flex items-center gap-2.5">
                      <PauseCircle className="h-5 w-5 text-[#F59E0B]" />
                      <div>
                        <p className="font-bold">
                          Bus Stopped &amp; Holding at {holdState.stopName}
                        </p>
                        <p className="mt-0.5 text-amber-800">
                          Countdown remaining:{' '}
                          <strong className="font-mono text-sm">
                            {formatCountdown(holdState.until - now)}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <Button size="sm" variant="primary" onClick={handleResumeFromHold}>
                      All Boarded — Resume Bus
                    </Button>
                  </div>
                )}

                {approachingStopInfo && approachingStopInfo.distanceKm <= 0.5 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-5 py-3 text-xs text-blue-950">
                    <div className="flex items-center gap-2">
                      <Radio className="h-4 w-4 animate-pulse text-[#2563EB]" />
                      <span>
                        <strong>
                          Within {Math.round(approachingStopInfo.distanceKm * 1000)}m of Stop #
                          {approachingStopInfo.index + 1}: {approachingStopInfo.stop.name}
                        </strong>{' '}
                        — students &amp; faculty automatically notified.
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
                        Stop &amp; Wait Here
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Main Controls + Map */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Controls */}
              <div className="space-y-6 lg:col-span-5">
                <Card
                  title="Trip & Tracking Controls"
                  subtitle="Broadcast live location & 500m stop alerts"
                >
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Location Source
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setTrackingMode(TRACKING_MODE.SIMULATION)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                            trackingMode === TRACKING_MODE.SIMULATION
                              ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Simulation Mode
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrackingMode(TRACKING_MODE.LIVE_GPS)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                            trackingMode === TRACKING_MODE.LIVE_GPS
                              ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Live Device GPS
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
                          Start Trip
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
                        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-900">
                          <Radio className="h-4 w-4 animate-pulse text-[#16A34A]" />
                          {isHolding
                            ? `Stopped / Holding (${formatCountdown(holdState.until - now)})`
                            : `Trip Active (${activeTrip.status}) — auto-notifying within 500m`}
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

                {/* Send Bus Alert */}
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
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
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
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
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
                      {busAlerts.slice(0, 4).map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600"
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

                {/* Driver Recent Trips */}
                {trips.length > 0 && (
                  <Card title={`Recent Trips (${trips.length})`}>
                    <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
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

              {/* Right Map & Per-Stop Present + Hold Controls */}
              <div className="space-y-6 lg:col-span-7">
                <Card
                  title="Live Route Map"
                  subtitle={
                    route
                      ? `${route.origin} → ${route.destination}`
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
                        Navigate in Google Maps
                      </a>
                    )
                  }
                >
                  <Map
                    heightClass="h-[420px]"
                    center={
                      mapBuses.length > 0
                        ? [mapBuses[0].latitude, mapBuses[0].longitude]
                        : [college.latitude, college.longitude]
                    }
                    zoom={mapBuses.length > 0 ? 16 : 13}
                    autoFit={mapBuses.length === 0 && routeWaypoints.length > 0}
                    buses={mapBuses}
                    stops={route?.orderedStops || []}
                    polylines={mapPolylines}
                    college={college}
                    showSchematicBadge={mapPolylines.length > 0}
                  />
                </Card>

                <Card
                  title={`Route Stops — Present & Hold Requests (${route?.orderedStops?.length || 0})`}
                  subtitle="See how many students/faculty are waiting at each point and hold the bus if requested"
                >
                  {!route?.orderedStops?.length ? (
                    <p className="text-xs text-slate-500">
                      No stops configured on this bus&apos;s route yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {route.orderedStops.map((stop, idx) => {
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
                        const isCurrentlyHeldHere =
                          isHolding && holdState?.stopId === stop.id;

                        return (
                          <div
                            key={stop.id}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                              isCurrentlyHeldHere
                                ? 'border-amber-300 bg-amber-50'
                                : hasHoldRequest
                                ? 'border-red-200 bg-red-50/50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
                                {stop.order ?? idx + 1}
                              </span>
                              <div>
                                <p className="font-semibold text-[#0F172A]">{stop.name}</p>
                                <p className="text-[11px] text-slate-400">
                                  Pickup: {stop.scheduledTime || '—'} • Morning:{' '}
                                  {todayStop.coming} • Tomorrow: {tomorrowStop.coming}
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
                                  Late Hold ({formatCountdown(info.maxHoldUntil - now)})
                                </span>
                              )}

                              {isTripActive && (
                                isCurrentlyHeldHere ? (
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
                                )
                              )}

                              <MapPin className="hidden h-3.5 w-3.5 text-slate-300 sm:inline" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                <BusChatBox
                  busId={assignedBusId}
                  busNumber={bus?.busNumber}
                  currentUserId={user?.uid}
                  currentUserName={driverRecord?.name || profile?.name || 'Driver'}
                  currentUserRole="driver"
                  canClearChat
                  heightClass="h-64"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
