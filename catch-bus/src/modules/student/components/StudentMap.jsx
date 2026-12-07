import { useEffect, useMemo, useState } from 'react';
import { Crosshair, ExternalLink, Footprints, LocateFixed, Radio } from 'lucide-react';
import toast from 'react-hot-toast';
import { Map, StatusIndicator } from '../../../components/shared';
import { useRoadRoute } from '../../../hooks/useRoadRoute';
import { TRACKING_MODE, TRIP_STATUS } from '../../../utils/constants';
import { formatRelativeTime } from '../../../utils/formatters';
import { calculateDistanceKm, formatDistance } from '../utils/calculateDistance';
import {
  getGoogleMapsDirectionsUrl,
  getGoogleMapsPinUrl,
} from '../../../utils/googleMaps';

export default function StudentMap({
  bus,
  route,
  assignedStop,
  liveBus,
  freshness,
  college,
  studentGps = null,
  heightClass = 'h-[360px] sm:h-[440px]',
}) {
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [focusTarget, setFocusTarget] = useState('auto'); // 'auto' | 'bus' | 'stop'
  const [localShareMyGps, setLocalShareMyGps] = useState(false);
  const [localMyCoords, setLocalMyCoords] = useState(null);

  const shareMyGps = studentGps ? studentGps.shareMyGps : localShareMyGps;
  const myCoords = studentGps ? studentGps.myCoords : localMyCoords;
  const handleToggleGps = () => {
    if (studentGps?.toggleMyGps) {
      studentGps.toggleMyGps();
    } else {
      setLocalShareMyGps((v) => !v);
    }
  };

  useEffect(() => {
    if (studentGps) return;
    if (!localShareMyGps) {
      setLocalMyCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      setLocalShareMyGps(false);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLocalMyCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: 'Your Live Location',
        });
      },
      (err) => {
        toast.error(`GPS unavailable: ${err.message}`);
        setLocalShareMyGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [studentGps, localShareMyGps]);

  const stops = useMemo(() => {
    const ordered = route?.orderedStops || [];
    const currentIdx = Number(liveBus?.currentStopIndex ?? -1);
    const active =
      liveBus &&
      (liveBus.status === TRIP_STATUS.ON_ROUTE ||
        liveBus.status === TRIP_STATUS.DELAYED ||
        liveBus.status === TRIP_STATUS.BREAKDOWN);

    return ordered.map((s, idx) => ({
      ...s,
      isHighlighted: assignedStop ? s.id === assignedStop.id : false,
      isCompleted: Boolean(
        liveBus?.completedStopIds?.[s.id] ||
          (active && liveBus?.tripDirection !== 'FROM_CAMPUS' && idx < currentIdx)
      ),
    }));
  }, [route?.orderedStops, assignedStop, liveBus]);

  const roadWaypoints = useMemo(() => {
    if (stops.length === 0) return [];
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
  }, [stops, college]);

  const roadRoute = useRoadRoute(roadWaypoints);

  const polylines = useMemo(() => {
    const lines = [];
    if (roadRoute.positions.length >= 2) {
      lines.push({
        id: `student-route-${route?.id || 'line'}`,
        positions: roadRoute.positions,
        color: '#2563EB',
        dashed: !roadRoute.isRoadRouted,
        isRoadRouted: roadRoute.isRoadRouted,
      });
    }
    if (myCoords && assignedStop) {
      lines.push({
        id: `student-walk-to-${assignedStop.id}`,
        positions: [
          [Number(myCoords.latitude), Number(myCoords.longitude)],
          [Number(assignedStop.latitude), Number(assignedStop.longitude)],
        ],
        color: '#16A34A',
        weight: 3,
        dashed: true,
        isRoadRouted: false,
      });
    }
    return lines;
  }, [roadRoute.positions, roadRoute.isRoadRouted, route?.id, myCoords, assignedStop]);

  const stopDistKm = useMemo(() => {
    if (studentGps?.distToAssignedStopKm !== undefined && studentGps?.distToAssignedStopKm !== null) {
      return studentGps.distToAssignedStopKm;
    }
    if (!myCoords || !assignedStop) return null;
    return calculateDistanceKm(
      myCoords.latitude,
      myCoords.longitude,
      assignedStop.latitude,
      assignedStop.longitude
    );
  }, [studentGps?.distToAssignedStopKm, myCoords, assignedStop]);

  const hasValidLiveCoords =
    liveBus &&
    Number.isFinite(Number(liveBus.latitude)) &&
    Number.isFinite(Number(liveBus.longitude));

  const mapBuses = useMemo(() => {
    if (!bus || !hasValidLiveCoords) return [];
    return [
      {
        busId: bus.id,
        busNumber: bus.busNumber,
        latitude: Number(liveBus.latitude),
        longitude: Number(liveBus.longitude),
        freshness,
        tripStatus: liveBus.status,
        heading: Number(liveBus.heading || 0),
        popupContent: (
          <div className="min-w-[180px] space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A]">Bus {bus.busNumber}</span>
              <StatusIndicator status={freshness} />
            </div>
            <p className="text-slate-600">Trip: {liveBus.status || 'NOT_STARTED'}</p>
            <p className="text-slate-600">
              Speed: {Math.round(liveBus.speedKmh || 0)} km/h
            </p>
            <p className="text-[11px] text-slate-400">
              Updated {formatRelativeTime(liveBus.lastUpdated)}
            </p>
          </div>
        ),
      },
    ];
  }, [bus, liveBus, hasValidLiveCoords, freshness]);

  const center = useMemo(() => {
    if (focusTarget === 'bus' && hasValidLiveCoords) {
      return [Number(liveBus.latitude), Number(liveBus.longitude)];
    }
    if (focusTarget === 'stop' && assignedStop) {
      return [Number(assignedStop.latitude), Number(assignedStop.longitude)];
    }
    if (hasValidLiveCoords) {
      return [Number(liveBus.latitude), Number(liveBus.longitude)];
    }
    if (assignedStop) {
      return [Number(assignedStop.latitude), Number(assignedStop.longitude)];
    }
    return [college.latitude, college.longitude];
  }, [focusTarget, hasValidLiveCoords, liveBus, assignedStop, college, recenterNonce]);

  const handleRecenter = () => {
    setFocusTarget(hasValidLiveCoords ? 'bus' : 'stop');
    setRecenterNonce((n) => n + 1);
  };

  const isSimulation = liveBus?.trackingMode === TRACKING_MODE.SIMULATION;
  const isTripStopped =
    !liveBus ||
    liveBus.status === TRIP_STATUS.NOT_STARTED ||
    liveBus.status === TRIP_STATUS.COMPLETED ||
    liveBus.status === TRIP_STATUS.CANCELLED;

  return (
    <div className="space-y-2.5">
      {/* Status & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {liveBus?.status && <StatusIndicator status={liveBus.status} />}
          {!isTripStopped && <StatusIndicator status={freshness} />}
          {isSimulation && !isTripStopped && (
            <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700">
              <Radio className="h-3 w-3" />
              Simulation Mode
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleGps}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-2xs transition-colors ${
              shareMyGps
                ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB]'
            }`}
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {shareMyGps ? 'My GPS On' : 'Show My GPS'}
          </button>

          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] shadow-2xs transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Recenter Map
          </button>

          {assignedStop && (
            <a
              href={getGoogleMapsDirectionsUrl({
                destinationLat: assignedStop.latitude,
                destinationLng: assignedStop.longitude,
                originLat: myCoords?.latitude,
                originLng: myCoords?.longitude,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Stop in Google Maps
            </a>
          )}

          {hasValidLiveCoords && (
            <a
              href={getGoogleMapsPinUrl(liveBus.latitude, liveBus.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#16A34A] hover:bg-emerald-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Bus Pin
            </a>
          )}
        </div>
      </div>

      {myCoords && assignedStop && stopDistKm !== null && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-950">
          <Footprints className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
          <span>
            You → <strong>{assignedStop.name}</strong>:{' '}
            <strong className="text-[#16A34A]">{formatDistance(stopDistKm)}</strong> (~
            {Math.max(1, Math.round((stopDistKm * 1000) / 75))} min walk)
          </span>
          {studentGps?.nearestRouteStop &&
            studentGps.nearestRouteStop.stop.id !== assignedStop.id && (
              <span className="text-[11px] text-slate-600">
                • Nearest stop: <strong>{studentGps.nearestRouteStop.stop.name}</strong> (
                {formatDistance(studentGps.nearestRouteStop.distanceKm)})
              </span>
            )}
        </div>
      )}

      {hasValidLiveCoords && (freshness === 'offline' || isTripStopped) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Showing last known position from{' '}
          <strong>{formatRelativeTime(liveBus.lastUpdated)}</strong> ({liveBus.status}).
        </div>
      )}

      <Map
        key={`map-${bus?.id || 'none'}-${recenterNonce}`}
        heightClass={heightClass}
        center={center}
        zoom={focusTarget === 'bus' || hasValidLiveCoords ? 16 : 13}
        autoFit={focusTarget === 'auto' && !hasValidLiveCoords}
        buses={mapBuses}
        stops={stops}
        polylines={polylines}
        college={college}
        studentLocation={myCoords}
        showSchematicBadge={polylines.length > 0}
      />

      {hasValidLiveCoords && (
        <p className="text-[11px] text-slate-500">
          Live bus coordinates:{' '}
          <span className="font-mono font-medium text-[#0F172A]">
            {Number(liveBus.latitude).toFixed(5)}, {Number(liveBus.longitude).toFixed(5)}
          </span>{' '}
          • Speed: {Math.round(liveBus.speedKmh || 0)} km/h • Updated{' '}
          {formatRelativeTime(liveBus.lastUpdated)}
        </p>
      )}
    </div>
  );
}
