import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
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

function createBusIcon(busNumber, freshness = 'live', tripStatus = '') {
  let bg = '#16A34A';
  if (tripStatus === 'BREAKDOWN') bg = '#DC2626';
  else if (tripStatus === 'DELAYED' || freshness === 'stale') bg = '#F59E0B';
  else if (freshness === 'offline') bg = '#64748B';

  return L.divIcon({
    className: 'catch-bus-marker',
    html: `<div style="display:flex;align-items:center;gap:4px;background:${bg};color:#fff;padding:4px 8px;border-radius:9999px;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 4px 10px rgba(15,23,42,0.28);white-space:nowrap;">
      <span style="display:inline-block;width:7px;height:7px;border-radius:9999px;background:#fff;"></span>
      <span>${busNumber || 'BUS'}</span>
    </div>`,
    iconSize: [72, 28],
    iconAnchor: [36, 14],
    popupAnchor: [0, -14],
  });
}

function createStopIcon(order, isHighlighted = false) {
  const bg = isHighlighted ? '#0F172A' : '#2563EB';
  return L.divIcon({
    className: 'catch-bus-stop-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.28);">${order}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });
}

function createCollegeIcon() {
  return L.divIcon({
    className: 'catch-bus-college-marker',
    html: `<div style="display:flex;align-items:center;gap:4px;background:#0F172A;color:#fff;padding:4px 9px;border-radius:8px;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 4px 10px rgba(15,23,42,0.35);white-space:nowrap;">
      <span>🎓 Campus</span>
    </div>`,
    iconSize: [86, 28],
    iconAnchor: [43, 14],
    popupAnchor: [0, -14],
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

  useEffect(() => {
    if (!autoFit) {
      hasFittedRef.current = false;
      return;
    }
    if (!hasFittedRef.current && fitPoints && fitPoints.length >= 2) {
      const bounds = L.latLngBounds(fitPoints);
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15 });
      hasFittedRef.current = true;
    } else if (!hasFittedRef.current && fitPoints && fitPoints.length === 1) {
      map.setView(fitPoints[0], zoom || 14);
      hasFittedRef.current = true;
    }
  }, [map, fitPoints, zoom, autoFit]);

  useEffect(() => {
    if (!autoFit && center) {
      map.setView(center, zoom);
    }
  }, [map, center, zoom, autoFit]);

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
  className = '',
}) {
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

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass} ${className}`}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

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
            pathOptions={{
              color: line.color || '#2563EB',
              weight: line.weight || 4,
              opacity: 0.8,
              dashArray: line.dashed !== false ? '8 6' : undefined,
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
                  <p className="font-bold text-[#0F172A]">{college.name || 'College Campus'}</p>
                  {college.address && <p className="mt-0.5 text-slate-600">{college.address}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">
                    {Number(college.latitude).toFixed(5)}, {Number(college.longitude).toFixed(5)}
                  </p>
                </div>
              </Popup>
            </Marker>
          )}

        {stops.map((stop, idx) => (
          <Marker
            key={stop.id || idx}
            position={[Number(stop.latitude), Number(stop.longitude)]}
            icon={createStopIcon(stop.order ?? idx + 1, stop.isHighlighted)}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-[#0F172A]">
                  Stop #{stop.order ?? idx + 1}: {stop.name}
                </p>
                {stop.scheduledTime && (
                  <p className="mt-0.5 text-slate-600">Pickup: {stop.scheduledTime}</p>
                )}
                <p className="mt-1 text-[11px] text-slate-400">
                  {Number(stop.latitude).toFixed(5)}, {Number(stop.longitude).toFixed(5)}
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
            icon={createBusIcon(bus.busNumber, bus.freshness, bus.tripStatus)}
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

      {showSchematicBadge && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs">
          Dashed line = Schematic stop-to-stop path (non-road)
        </div>
      )}
    </div>
  );
}

