import { useEffect, useMemo, useState } from 'react';
import { Compass, LocateFixed, MapPin, Navigation, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Map, Modal } from '../../../components/shared';
import { useRoadRoute } from '../../../hooks/useRoadRoute';
import { submitCustomStopRequest } from '../../../services/stopRequestService';
import { calculateDistanceKm } from '../../../utils/formatters';
import { reverseGeocodeLocation } from '../../../utils/geocode';
import { parseGoogleMapsInput } from '../../../utils/googleMaps';

export default function MainRoadStopModal({
  isOpen,
  onClose,
  uid,
  studentRecord,
  profile,
  assignedBus = null,
  buses = [],
  routes = [],
  college = null,
  studentCoords = null,
}) {
  const [busId, setBusId] = useState(assignedBus?.id || buses[0]?.id || '');
  const [stopName, setStopName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [note, setNote] = useState('');
  const [gmapsUrl, setGmapsUrl] = useState('');
  const [pickerCenter, setPickerCenter] = useState(null);
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  useEffect(() => {
    if (isOpen) {
      setBusId(assignedBus?.id || buses[0]?.id || '');
      if (studentCoords && Number.isFinite(Number(studentCoords.latitude))) {
        const sLat = Number(studentCoords.latitude);
        const sLng = Number(studentCoords.longitude);
        setPickerCenter([sLat, sLng]);
      }
    }
  }, [isOpen, assignedBus?.id, buses, studentCoords]);

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === busId) || null,
    [buses, busId]
  );
  const selectedRoute = selectedBus?.routeId ? routeMap[selectedBus.routeId] || null : null;

  // Compute distance from pinned point to the nearest point along the chosen bus route
  const routeProximityKm = useMemo(() => {
    const pLat = Number(lat);
    const pLng = Number(lng);
    if (!Number.isFinite(pLat) || !Number.isFinite(pLng) || lat === '') return null;
    const stops = selectedRoute?.orderedStops || [];
    if (stops.length === 0) return null;
    let best = Infinity;
    stops.forEach((s) => {
      const d = calculateDistanceKm(pLat, pLng, Number(s.latitude), Number(s.longitude));
      if (Number.isFinite(d) && d < best) best = d;
    });
    return Number.isFinite(best) ? best : null;
  }, [lat, lng, selectedRoute]);

  const roadWaypoints = useMemo(() => {
    const stops = selectedRoute?.orderedStops || [];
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
  }, [selectedRoute, college]);

  const roadRoute = useRoadRoute(isOpen ? roadWaypoints : []);

  const polylines = useMemo(() => {
    if (roadRoute.positions.length < 2) return [];
    return [
      {
        id: 'main-road-stop-preview',
        positions: roadRoute.positions,
        color: '#2563EB',
        dashed: !roadRoute.isRoadRouted,
        isRoadRouted: roadRoute.isRoadRouted,
      },
    ];
  }, [roadRoute.positions, roadRoute.isRoadRouted]);

  const mapCenter = useMemo(() => {
    if (pickerCenter) return pickerCenter;
    const first = selectedRoute?.orderedStops?.[0];
    if (first && Number.isFinite(Number(first.latitude))) {
      return [Number(first.latitude), Number(first.longitude)];
    }
    return [college?.latitude || 17.385044, college?.longitude || 78.486671];
  }, [pickerCenter, selectedRoute, college]);

  const capturePoint = async (pLat, pLng) => {
    setLat(pLat.toFixed(6));
    setLng(pLng.toFixed(6));
    setResolving(true);
    const { name: resolved } = await reverseGeocodeLocation(pLat, pLng);
    setResolving(false);
    if (resolved) {
      setStopName((prev) => prev.trim() || resolved);
      toast.success(`Pinned "${resolved}".`);
    } else {
      toast.success('Main-road location pinned.');
    }

    // Suggest nearest bus whose route passes closest to this main-road spot
    if (buses.length > 1) {
      let closestBus = null;
      let minDist = Infinity;
      buses.forEach((b) => {
        const rt = routeMap[b.routeId];
        (rt?.orderedStops || []).forEach((st) => {
          const d = calculateDistanceKm(pLat, pLng, Number(st.latitude), Number(st.longitude));
          if (Number.isFinite(d) && d < minDist) {
            minDist = d;
            closestBus = b;
          }
        });
      });
      if (closestBus && !assignedBus?.id) {
        setBusId(closestBus.id);
      }
    }
  };

  const handleUseMyGps = () => {
    if (studentCoords && Number.isFinite(Number(studentCoords.latitude))) {
      const pLat = Number(studentCoords.latitude);
      const pLng = Number(studentCoords.longitude);
      setPickerCenter([pLat, pLng]);
      capturePoint(pLat, pLng);
      return;
    }
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setPickerCenter([pos.coords.latitude, pos.coords.longitude]);
        capturePoint(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setLocating(false);
        toast.error(`GPS unavailable: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleApplyLink = () => {
    const parsed = parseGoogleMapsInput(gmapsUrl);
    if (!parsed) {
      toast.error('Paste a Google Maps URL (@lat,lng) or "lat, lng".');
      return;
    }
    setGmapsUrl('');
    setPickerCenter([parsed.lat, parsed.lng]);
    capturePoint(parsed.lat, parsed.lng);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!busId) {
      toast.error('Select the bus that passes near your main road.');
      return;
    }
    if (!stopName.trim()) {
      toast.error('Enter the main-road stop name or landmark.');
      return;
    }
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || lat === '') {
      toast.error('Tap on the main road on the map or use GPS first.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCustomStopRequest({
        uid,
        name: studentRecord?.name || profile?.name || 'Commuter',
        rollNumber: studentRecord?.rollNumber || 'COMMUTER',
        passengerType: studentRecord?.passengerType || 'student',
        department: studentRecord?.department || '',
        busId,
        busNumber: selectedBus?.busNumber || '',
        routeId: selectedRoute?.id || null,
        routeName: selectedRoute?.name || '',
        stopName: stopName.trim(),
        latitude: Number(lat),
        longitude: Number(lng),
        note: note.trim(),
        existingStatus: studentRecord?.status,
      });
      toast.success(
        `Main-road stop "${stopName.trim()}" sent to Bus ${selectedBus?.busNumber || ''} Driver & Admin for acceptance!`
      );
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Unable to submit main-road stop request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Main-Road Boarding Stop"
      subtitle="No stop near you yet? Pin where the bus passes on the main road — notifies Driver & Admin for acceptance"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs text-blue-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <Compass className="h-3.5 w-3.5 text-[#2563EB]" />
            Driver &amp; Admin Instant Notification
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Tap your spot along the bus&apos;s main road on the map below. Both the{' '}
            <strong>Bus Driver</strong> and <strong>Transport Admin</strong> are notified immediately
            and either can accept and add your new stop to the route.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Passing Bus Route *
            </label>
            <select
              value={busId}
              onChange={(e) => setBusId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
            >
              {buses.map((b) => {
                const rt = routeMap[b.routeId];
                return (
                  <option key={b.id} value={b.id}>
                    Bus {b.busNumber} {rt ? `— ${rt.name}` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              New Stop Name / Main Road Landmark *
            </label>
            <input
              type="text"
              required
              value={stopName}
              onChange={(e) => setStopName(e.target.value)}
              placeholder={resolving ? 'Resolving road name...' : 'e.g., NH-65 Main Road Gate'}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={locating}
            onClick={handleUseMyGps}
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#2563EB]" />
            Pin Near My GPS Location
          </Button>

          <div className="flex flex-1 gap-1.5 min-w-[210px]">
            <input
              type="text"
              value={gmapsUrl}
              onChange={(e) => setGmapsUrl(e.target.value)}
              placeholder="Or paste Google Maps link / lat, lng..."
              className="h-8 flex-1 rounded-lg border border-slate-300 px-2.5 text-[11px] focus:border-[#2563EB] focus:outline-none"
            />
            <Button type="button" size="sm" variant="ghost" onClick={handleApplyLink}>
              Pin Link
            </Button>
          </div>
        </div>

        <Map
          key={`main-road-picker-${busId || 'none'}`}
          heightClass="h-[260px]"
          center={mapCenter}
          zoom={14}
          stops={selectedRoute?.orderedStops || []}
          polylines={polylines}
          college={college}
          selectedPoint={
            lat !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
              ? { lat: Number(lat), lng: Number(lng), label: stopName || 'New Main-Road Stop' }
              : null
          }
          onMapClick={({ lat: cLat, lng: cLng }) => {
            setPickerCenter([cLat, cLng]);
            capturePoint(cLat, cLng);
          }}
          showSchematicBadge={polylines.length > 0}
        />

        {lat !== '' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
              Pinned: {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
            </span>
            {routeProximityKm !== null && (
              <span className="flex items-center gap-1 text-slate-600">
                <Navigation className="h-3 w-3 text-[#2563EB]" />
                {routeProximityKm.toFixed(1)} km from nearest existing stop
              </span>
            )}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Landmark Note for Driver &amp; Admin (Optional)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Opp. Petrol Bunk on main highway — bus passes at 07:35 AM"
            className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <Send className="h-4 w-4" />
            Notify Driver &amp; Admin for Approval
          </Button>
        </div>
      </form>
    </Modal>
  );
}

