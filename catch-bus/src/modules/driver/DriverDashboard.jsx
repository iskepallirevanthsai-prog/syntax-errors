import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bus,
  CheckCircle2,
  Clock,
  IndianRupee,
  LogOut,
  MapPin,
  Navigation,
  Play,
  Radio,
  Send,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  LoadingSpinner,
  Map,
  StatusIndicator,
} from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import {
  clearLiveBusTelemetry,
  deleteDriverBusAlert,
  deleteDriverTrip,
  sendDriverBusAlert,
  startBusTrip,
  subscribeBusById,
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
import { formatCurrencyINR, formatRelativeTime, getLiveFreshness } from '../../utils/formatters';

export default function DriverDashboard() {
  const { user, profile, logout } = useAuth();

  const [driverRecord, setDriverRecord] = useState(null);
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [liveBus, setLiveBus] = useState(null);
  const [trips, setTrips] = useState([]);
  const [waitingMap, setWaitingMap] = useState({});
  const [busAlerts, setBusAlerts] = useState([]);
  const [college, setCollege] = useState(DEFAULT_COLLEGE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [permError, setPermError] = useState('');

  const [trackingMode, setTrackingMode] = useState(TRACKING_MODE.SIMULATION);
  const [busyAction, setBusyAction] = useState(false);
  const [alertForm, setAlertForm] = useState({
    type: NOTIFICATION_TYPE.DELAY,
    title: '',
    message: '',
  });
  const [sendingAlert, setSendingAlert] = useState(false);

  const simStepRef = useRef(0);
  const gpsWatchRef = useRef(null);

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

  useEffect(() => {
    if (!assignedBusId) {
      setBus(null);
      setRoute(null);
      setLiveBus(null);
      setTrips([]);
      setWaitingMap({});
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
      subscribeBusFeed(assignedBusId, setBusAlerts, handleErr),
    ];

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, [assignedBusId]);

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

  // Build ordered simulation waypoints (stops -> college campus)
  const routeWaypoints = useMemo(() => {
    const pts = (route?.orderedStops || []).map((s, idx) => ({
      latitude: Number(s.latitude),
      longitude: Number(s.longitude),
      stopIndex: idx,
      name: s.name,
    }));
    if (
      college &&
      Number.isFinite(Number(college.latitude)) &&
      Number.isFinite(Number(college.longitude))
    ) {
      pts.push({
        latitude: Number(college.latitude),
        longitude: Number(college.longitude),
        stopIndex: pts.length,
        name: college.name || 'College Campus',
      });
    }
    return pts;
  }, [route?.orderedStops, college]);

  // 4. Broadcast live location when trip is active
  useEffect(() => {
    if (!isTripActive || !assignedBusId) {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
        gpsWatchRef.current = null;
      }
      return;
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

    // SIMULATION mode: step smoothly between route waypoints every 3 seconds
    const timer = setInterval(() => {
      if (routeWaypoints.length === 0) return;
      simStepRef.current = (simStepRef.current + 1) % routeWaypoints.length;
      const wp = routeWaypoints[simStepRef.current];
      updateLiveTelemetry(assignedBusId, {
        latitude: wp.latitude,
        longitude: wp.longitude,
        speedKmh: 32,
        heading: 90,
        accuracy: 8,
        currentStopIndex: wp.stopIndex,
        trackingMode: TRACKING_MODE.SIMULATION,
      }).catch((err) => console.error('Simulation update failed:', err));
    }, 3000);

    return () => clearInterval(timer);
  }, [isTripActive, assignedBusId, trackingMode, routeWaypoints]);

  const waitingCount = useMemo(() => {
    return Object.values(waitingMap).filter(
      (w) => w?.status === WAITING_STATUS.WAITING
    ).length;
  }, [waitingMap]);

  const handleStartTrip = async () => {
    if (!assignedBusId || !user?.uid) return;
    setBusyAction(true);
    try {
      const startPt =
        routeWaypoints[0] || {
          latitude: college.latitude,
          longitude: college.longitude,
        };
      simStepRef.current = 0;
      await startBusTrip({
        busId: assignedBusId,
        driverId: user.uid,
        routeId: bus?.routeId || null,
        latitude: startPt.latitude,
        longitude: startPt.longitude,
        trackingMode,
      });
      toast.success('Trip started! Broadcasting live telemetry.');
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
      toast.success(`Trip status updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      toast.error(err?.message || 'Unable to update trip status.');
    } finally {
      setBusyAction(false);
    }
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
      toast.success('Alert sent to bus students & admin.');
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
    if (routeWaypoints.length < 2) return [];
    return [
      {
        id: 'driver-route-line',
        positions: routeWaypoints.map((p) => [p.latitude, p.longitude]),
        color: '#2563EB',
        dashed: true,
      },
    ];
  }, [routeWaypoints]);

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
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
              <Navigation className="h-5 w-5" />
            </div>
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
              description={`Your driver account (${driverRecord?.driverCode || profile?.driverCode || user?.email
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
                <p className="text-xs font-medium text-slate-500">Students Waiting</p>
                <p className="mt-1 flex items-center gap-2 text-xl font-bold text-[#0F172A]">
                  <Users className="h-5 w-5 text-[#2563EB]" />
                  {waitingCount}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">At stops along route</p>
              </Card>

              <Card>
                <p className="text-xs font-medium text-slate-500">Monthly Salary</p>
                <p className="mt-1 flex items-center gap-1.5 text-xl font-bold text-[#0F172A]">
                  <IndianRupee className="h-4 w-4 text-[#16A34A]" />
                  {formatCurrencyINR(driverRecord?.salary || 0)}
                </p>
                <span
                  className={`mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${driverRecord?.salaryStatus === 'paid'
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

            {/* Main Controls + Map */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Controls */}
              <div className="space-y-6 lg:col-span-5">
                <Card
                  title="Trip & Tracking Controls"
                  subtitle="Broadcast live location to students and admin"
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
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${trackingMode === TRACKING_MODE.SIMULATION
                              ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                          Simulation Mode
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrackingMode(TRACKING_MODE.LIVE_GPS)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${trackingMode === TRACKING_MODE.LIVE_GPS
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
                          Trip Active ({activeTrip.status}) — updating every few seconds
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
                  subtitle={`Broadcast to students riding Bus ${bus.busNumber}`}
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
                      <p className="text-[11px] font-semibold text-slate-500">
                        Recent Bus Alerts
                      </p>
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

                {/* Driver Recent Trips with Delete for Finished Trips */}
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
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <StatusIndicator status={trip.status} />
                                <span className="text-[11px] text-slate-400">
                                  {formatRelativeTime(trip.startedAt)}
                                </span>
                              </div>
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

              {/* Right Map & Stops */}
              <div className="space-y-6 lg:col-span-7">
                <Card
                  title="Live Route Map"
                  subtitle={
                    route
                      ? `${route.origin} → ${route.destination}`
                      : 'College campus destination'
                  }
                >
                  <Map
                    heightClass="h-[420px]"
                    center={[college.latitude, college.longitude]}
                    zoom={13}
                    autoFit={routeWaypoints.length > 0 || mapBuses.length > 0}
                    buses={mapBuses}
                    stops={route?.orderedStops || []}
                    polylines={mapPolylines}
                    college={college}
                    showSchematicBadge={mapPolylines.length > 0}
                  />
                </Card>

                <Card title={`Route Stops (${route?.orderedStops?.length || 0})`}>
                  {!route?.orderedStops?.length ? (
                    <p className="text-xs text-slate-500">
                      No stops configured on this bus&apos;s route yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {route.orderedStops.map((stop, idx) => (
                        <div
                          key={stop.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white">
                              {stop.order ?? idx + 1}
                            </span>
                            <div>
                              <p className="font-semibold text-[#0F172A]">{stop.name}</p>
                              <p className="text-[11px] text-slate-400">
                                Pickup: {stop.scheduledTime || '—'}
                              </p>
                            </div>
                          </div>
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
