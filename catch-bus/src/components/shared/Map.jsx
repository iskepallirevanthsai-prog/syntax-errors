import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Box, ExternalLink, Layers } from 'lucide-react';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { DEFAULT_COLLEGE_SETTINGS } from '../../utils/constants';
import { getGoogleMapsPinUrl } from '../../utils/googleMaps';

/**
 * 3D-shaded Bus SVG marker with heading orientation, roof AC pods,
 * headlights, shadow, live pulse halo, and floating bus number badge.
 */
function createBusIcon(busNumber, freshness = 'live', tripStatus = '', heading = 0) {
  let bodyColor = '#2563EB';
  let roofColor = '#1D4ED8';
  let badgeBg = '#16A34A';

  if (tripStatus === 'BREAKDOWN') {
    bodyColor = '#DC2626';
    roofColor = '#991B1B';
    badgeBg = '#DC2626';
  } else if (tripStatus === 'DELAYED' || freshness === 'stale') {
    bodyColor = '#D97706';
    roofColor = '#B45309';
    badgeBg = '#F59E0B';
  } else if (freshness === 'offline') {
    bodyColor = '#475569';
    roofColor = '#334155';
    badgeBg = '#64748B';
  }

  const angle = Number.isFinite(Number(heading)) ? Number(heading) : 0;
  const pulseRing =
    freshness === 'live'
      ? `<span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(37,99,235,0.22);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>`
      : '';

  return L.divIcon({
    className: 'catch-bus-3d-marker',
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
      <div style="background:linear-gradient(145deg,${badgeBg}ee,${badgeBg}cc);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;padding:2px 9px;border-radius:9999px;font-size:10px;font-weight:800;border:1.5px solid rgba(255,255,255,0.85);box-shadow:0 6px 14px rgba(15,23,42,0.34),inset 0 1px 1px rgba(255,255,255,0.45);white-space:nowrap;margin-bottom:2px;letter-spacing:0.3px;">
        ${busNumber || 'BUS'}
      </div>
      <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
        ${pulseRing}
        <svg viewBox="0 0 48 48" width="40" height="40" style="transform:rotate(${angle}deg);filter:drop-shadow(0 6px 6px rgba(15,23,42,0.45));">
          <!-- Ground 3D shadow -->
          <ellipse cx="26" cy="27" rx="14" ry="18" fill="rgba(15,23,42,0.25)" />
          <!-- Bus 3D side bevel -->
          <rect x="13" y="6" width="22" height="36" rx="6" fill="#0F172A" />
          <!-- Bus main chassis -->
          <rect x="14" y="4" width="20" height="35" rx="5.5" fill="${bodyColor}" stroke="#FFFFFF" stroke-width="1.5" />
          <!-- 3D Roof panel -->
          <rect x="16.5" y="12" width="15" height="22" rx="3" fill="${roofColor}" />
          <!-- Roof AC units -->
          <rect x="19" y="15" width="10" height="5" rx="1.5" fill="#E2E8F0" />
          <rect x="19" y="23" width="10" height="4.5" rx="1.5" fill="#CBD5E1" />
          <!-- Front panoramic windshield -->
          <path d="M16 7.5 C16 6 32 6 32 7.5 L31 11.5 L17 11.5 Z" fill="#0F172A" />
          <path d="M17.5 7.8 L22 7.8 L19.5 10.8 L17.5 10.8 Z" fill="rgba(255,255,255,0.35)" />
          <!-- Headlights -->
          <circle cx="17" cy="5" r="1.5" fill="#FDE047" />
          <circle cx="31" cy="5" r="1.5" fill="#FDE047" />
          <!-- Tail lights -->
          <rect x="16.5" y="37" width="3.5" height="1.8" rx="0.7" fill="#EF4444" />
          <rect x="28" y="37" width="3.5" height="1.8" rx="0.7" fill="#EF4444" />
        </svg>
      </div>
    </div>`,
    iconSize: [74, 62],
    iconAnchor: [37, 40],
    popupAnchor: [0, -34],
  });
}

function createStopIcon(order, isHighlighted = false, isCompleted = false) {
  const grad = isCompleted
    ? 'radial-gradient(circle at 30% 25%, #FCA5A5, #DC2626 65%, #991B1B)'
    : isHighlighted
    ? 'radial-gradient(circle at 30% 25%, #64748B, #0F172A 65%, #020617)'
    : 'radial-gradient(circle at 30% 25%, #93C5FD, #2563EB 65%, #1D4ED8)';
  const ring = isCompleted
    ? 'border:1.5px solid rgba(255,255,255,0.88);box-shadow:0 8px 16px -4px rgba(220,38,38,0.48),0 0 0 3px rgba(220,38,38,0.22),inset 0 2px 3px rgba(255,255,255,0.55);'
    : 'border:1.5px solid rgba(255,255,255,0.88);box-shadow:0 8px 16px -4px rgba(15,23,42,0.4),inset 0 2px 3px rgba(255,255,255,0.55);';
  const cornerCheck = isCompleted
    ? `<span style="position:absolute;top:-5px;right:-5px;width:14px;height:14px;border-radius:9999px;background:linear-gradient(145deg,#B91C1C,#7F1D1D);color:#fff;font-size:8px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid rgba(255,255,255,0.92);box-shadow:0 3px 6px rgba(0,0,0,0.3);">✓</span>`
    : '';
  return L.divIcon({
    className: 'catch-bus-stop-marker',
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${grad};backdrop-filter:blur(8px);color:#fff;font-size:11px;font-weight:800;${ring}">${order}${cornerCheck}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
}

function createCollegeIcon() {
  return L.divIcon({
    className: 'catch-bus-college-marker',
    html: `<div style="display:flex;align-items:center;gap:5px;background:linear-gradient(145deg,rgba(15,23,42,0.88),rgba(30,41,59,0.78));backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff;padding:5px 10px;border-radius:10px;font-size:11px;font-weight:700;border:1.5px solid rgba(255,255,255,0.65);box-shadow:0 10px 20px -5px rgba(15,23,42,0.45),inset 0 1px 1px rgba(255,255,255,0.35);white-space:nowrap;">
      <span>🎓 Campus</span>
    </div>`,
    iconSize: [90, 30],
    iconAnchor: [45, 15],
    popupAnchor: [0, -15],
  });
}

function createUserGpsIcon() {
  return L.divIcon({
    className: 'catch-bus-user-gps-marker',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563EB;border:3px solid #fff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8],
  });
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      if (onMapClick) {
        onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

function MapViewportUpdater({ center, zoom, fitPoints, autoFit }) {
  const map = useMap();
  const hasFittedRef = useRef(false);
  const lastViewRef = useRef({ lat: null, lng: null, zoom: null });

  const centerLat = Number(center?.[0]);
  const centerLng = Number(center?.[1]);

  useEffect(() => {
    if (!autoFit) {
      hasFittedRef.current = false;
      return;
    }
    if (!hasFittedRef.current && fitPoints && fitPoints.length >= 2) {
      const bounds = L.latLngBounds(fitPoints);
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16 });
      hasFittedRef.current = true;
    } else if (!hasFittedRef.current && fitPoints && fitPoints.length === 1) {
      map.setView(fitPoints[0], zoom || 15);
      hasFittedRef.current = true;
    }
  }, [map, fitPoints, zoom, autoFit]);

  // Only move the map when numeric coordinates or zoom actually change — prevents snapping back when clicking!
  useEffect(() => {
    if (autoFit) return;
    if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) return;

    const prev = lastViewRef.current;
    const changed =
      prev.lat === null ||
      Math.abs(centerLat - prev.lat) > 0.00001 ||
      Math.abs(centerLng - prev.lng) > 0.00001 ||
      zoom !== prev.zoom;

    if (changed) {
      map.setView([centerLat, centerLng], zoom);
      lastViewRef.current = { lat: centerLat, lng: centerLng, zoom };
    }
  }, [map, centerLat, centerLng, zoom, autoFit]);

  return null;
}

export default function Map({
  center = [DEFAULT_COLLEGE_SETTINGS.latitude, DEFAULT_COLLEGE_SETTINGS.longitude],
  zoom = 13,
  heightClass = 'h-[420px]',
  buses = [],
  stops = [],
  polylines = [],
  college = null,
  studentLocation = null,
  onMapClick = null,
  selectedPoint = null,
  autoFit = false,
  showSchematicBadge = false,
  allow3DToggle = true,
  className = '',
}) {
  const [tileMode, setTileMode] = useState('street'); // 'street' | 'satellite'
  const [is3DView, setIs3DView] = useState(false);

  // Never tilt the map while clicking to pick stop coordinates so clicks stay pixel-accurate
  const effective3D = is3DView && !onMapClick;

  const googleMapsUrl = useMemo(() => {
    if (selectedPoint && Number.isFinite(selectedPoint.lat)) {
      return getGoogleMapsPinUrl(selectedPoint.lat, selectedPoint.lng);
    }
    if (buses.length === 1) {
      return getGoogleMapsPinUrl(buses[0].latitude, buses[0].longitude);
    }
    if (center && center.length === 2) {
      return getGoogleMapsPinUrl(center[0], center[1]);
    }
    return null;
  }, [selectedPoint, buses, center]);

  const fitPoints = useMemo(() => {
    if (!autoFit) return null;
    const pts = [];
    buses.forEach((b) => {
      const lat = Number(b.latitude);
      const lng = Number(b.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push([lat, lng]);
      }
    });
    stops.forEach((s) => {
      const lat = Number(s.latitude);
      const lng = Number(s.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push([lat, lng]);
      }
    });
    if (college) {
      const lat = Number(college.latitude);
      const lng = Number(college.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push([lat, lng]);
      }
    }
    if (studentLocation) {
      const lat = Number(studentLocation.latitude);
      const lng = Number(studentLocation.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push([lat, lng]);
      }
    }
    return pts;
  }, [autoFit, buses, stops, college, studentLocation]);

  const hasRoadRoute = polylines.some((p) => p.isRoadRouted);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass} ${className}`}
    >
      <div
        className="h-full w-full transition-transform duration-300 ease-out"
        style={
          effective3D
            ? {
                transform: 'perspective(950px) rotateX(24deg) scale(1.06)',
                transformOrigin: 'center 60%',
              }
            : undefined
        }
      >
        <MapContainer
          center={center}
          zoom={zoom}
          scrollWheelZoom
          className="h-full w-full"
        >
          {tileMode === 'satellite' ? (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          ) : (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          <MapViewportUpdater
            center={center}
            zoom={zoom}
            fitPoints={fitPoints}
            autoFit={autoFit}
          />
          {onMapClick && <MapClickHandler onMapClick={onMapClick} />}

          {polylines.map((line) => (
            <Polyline
              key={line.id}
              positions={line.positions}
              eventHandlers={
                line.onClick ? { click: () => line.onClick(line) } : undefined
              }
              pathOptions={{
                color: line.color || '#2563EB',
                weight: line.weight || (line.isRoadRouted ? 5 : 4),
                opacity: line.opacity ?? 0.85,
                dashArray:
                  line.dashed === true
                    ? '8 6'
                    : line.isRoadRouted || line.dashed === false
                    ? undefined
                    : '8 6',
              }}
            />
          ))}

          {college &&
            Number.isFinite(Number(college.latitude)) &&
            Number.isFinite(Number(college.longitude)) && (
              <Marker
                position={[Number(college.latitude), Number(college.longitude)]}
                icon={createCollegeIcon()}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-[#0F172A]">
                      {college.name || 'College Campus'}
                    </p>
                    {college.address && (
                      <p className="mt-0.5 text-slate-600">{college.address}</p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {Number(college.latitude).toFixed(5)},{' '}
                      {Number(college.longitude).toFixed(5)}
                    </p>
                  </div>
                </Popup>
              </Marker>
            )}

          {stops.map((stop, idx) => (
            <Marker
              key={stop.id || idx}
              position={[Number(stop.latitude), Number(stop.longitude)]}
              icon={createStopIcon(
                stop.order ?? idx + 1,
                stop.isHighlighted,
                Boolean(stop.isCompleted)
              )}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold text-[#0F172A]">
                    Stop #{stop.order ?? idx + 1}: {stop.name}
                  </p>
                  {stop.isCompleted && (
                    <p className="mt-0.5 font-semibold text-[#DC2626]">
                      Status: Crossed / Completed
                    </p>
                  )}
                  {stop.scheduledTime && (
                    <p className="mt-0.5 text-slate-600">
                      Pickup: {stop.scheduledTime}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">
                    {Number(stop.latitude).toFixed(5)},{' '}
                    {Number(stop.longitude).toFixed(5)}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}

          {selectedPoint &&
            Number.isFinite(selectedPoint.lat) &&
            Number.isFinite(selectedPoint.lng) && (
              <Marker
                position={[selectedPoint.lat, selectedPoint.lng]}
                icon={createStopIcon('+', true)}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-semibold text-[#0F172A]">
                      {selectedPoint.label || 'Selected Coordinate'}
                    </p>
                    <p className="text-slate-600">
                      {selectedPoint.lat.toFixed(5)}, {selectedPoint.lng.toFixed(5)}
                    </p>
                  </div>
                </Popup>
              </Marker>
            )}

          {buses.map((bus) => (
            <Marker
              key={bus.busId}
              position={[Number(bus.latitude), Number(bus.longitude)]}
              icon={createBusIcon(
                bus.busNumber,
                bus.freshness,
                bus.tripStatus,
                bus.heading
              )}
            >
              <Popup>{bus.popupContent}</Popup>
            </Marker>
          ))}

          {studentLocation &&
            Number.isFinite(Number(studentLocation.latitude)) &&
            Number.isFinite(Number(studentLocation.longitude)) && (
              <Marker
                position={[
                  Number(studentLocation.latitude),
                  Number(studentLocation.longitude),
                ]}
                icon={createUserGpsIcon()}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-semibold text-[#2563EB]">
                      {studentLocation.label || 'Your Current Location'}
                    </p>
                    <p className="text-slate-500">
                      {Number(studentLocation.latitude).toFixed(5)},{' '}
                      {Number(studentLocation.longitude).toFixed(5)}
                    </p>
                  </div>
                </Popup>
              </Marker>
            )}
        </MapContainer>
      </div>

      {/* Top-Right Controls: 3D Tilt + Street/Satellite + Google Maps */}
      <div className="absolute top-3 right-3 z-[400] flex flex-wrap items-center gap-1.5">
        {allow3DToggle && !onMapClick && (
          <button
            type="button"
            onClick={() => setIs3DView((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-all ${
              effective3D
                ? 'bg-gradient-to-b from-[#3B82F6] to-[#2563EB] text-white border border-white/50 shadow-[0_8px_18px_-4px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.4)]'
                : 'glass-pill-3d text-[#0F172A] hover:text-[#2563EB]'
            }`}
            title="Toggle 3D Perspective View"
          >
            <Box className="h-3.5 w-3.5" />
            {effective3D ? '3D On' : '3D View'}
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            setTileMode((m) => (m === 'street' ? 'satellite' : 'street'))
          }
          className="glass-pill-3d inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:text-[#2563EB]"
          title="Switch Street / Satellite layer"
        >
          <Layers className="h-3.5 w-3.5" />
          {tileMode === 'street' ? 'Satellite' : 'Street Map'}
        </button>

        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-pill-3d inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-[#2563EB]"
            title="Open this view in Google Maps"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Google Maps
          </a>
        )}
      </div>

      {(showSchematicBadge || hasRoadRoute) && (
        <div className="glass-pill-3d pointer-events-none absolute bottom-3 left-3 z-[400] rounded-xl px-3 py-1 text-[11px] font-medium text-slate-700">
          {polylines.some((p) => p.isPreviewOption)
            ? 'Showing candidate easy routes — click a route line or option card to preview & select'
            : hasRoadRoute
            ? 'Solid blue line = Road route (OSRM / OpenStreetMap)'
            : 'Dashed line = Schematic stop-to-stop path (road routing unavailable)'}
        </div>
      )}
    </div>
  );
}
