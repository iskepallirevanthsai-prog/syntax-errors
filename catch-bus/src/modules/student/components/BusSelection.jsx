import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Bus,
  Check,
  Clock,
  Compass,
  GraduationCap,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Send,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, EmptyState, Map, StatusIndicator } from '../../../components/shared';
import { useRoadRoute } from '../../../hooks/useRoadRoute';
import {
  cancelMyStopRequest,
  submitCustomStopRequest,
} from '../../../services/stopRequestService';
import { saveStudentSelection } from '../services/studentService';
import { STOP_REQUEST_STATUS } from '../../../utils/constants';
import { formatCurrencyINR } from '../../../utils/formatters';
import { reverseGeocodeLocation } from '../../../utils/geocode';
import { parseGoogleMapsInput } from '../../../utils/googleMaps';
import BoardingStopSelection from './BoardingStopSelection';

export default function BusSelection({
  uid,
  initialName = '',
  initialRollNumber = '',
  initialPassengerType = 'student',
  initialDepartment = '',
  initialBusId = '',
  initialStopId = '',
  initialMethod = 'location_first',
  existingStatus,
  buses = [],
  routes = [],
  college = null,
  stopRequest = null,
  onComplete,
  onCancel,
}) {
  const [method, setMethod] = useState(initialMethod); // 'location_first' | 'bus_first' | 'custom_stop'
  const [passengerType, setPassengerType] = useState(
    initialPassengerType === 'faculty' ? 'faculty' : 'student'
  );
  const [name, setName] = useState(initialName);
  const [rollNumber, setRollNumber] = useState(initialRollNumber);
  const [department, setDepartment] = useState(initialDepartment);
  const [selectedBusId, setSelectedBusId] = useState(initialBusId);
  const [selectedStopId, setSelectedStopId] = useState(initialStopId);
  const [busSearch, setBusSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Custom Stop Request ("I will stop here") state
  const [customStopName, setCustomStopName] = useState('');
  const [customLat, setCustomLat] = useState('');
  const [customLng, setCustomLng] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [customGmapsUrl, setCustomGmapsUrl] = useState('');
  const [customPickerCenter, setCustomPickerCenter] = useState(null);
  const [resolvingCustom, setResolvingCustom] = useState(false);
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const isFaculty = passengerType === 'faculty';

  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  // Include all active buses so newly added buses appear immediately in real time
  const busesWithRoutes = useMemo(() => {
    return buses.map((bus) => ({
      bus,
      route: routeMap[bus.routeId] || null,
    }));
  }, [buses, routeMap]);

  const filteredBuses = useMemo(() => {
    const q = busSearch.trim().toLowerCase();
    if (!q) return busesWithRoutes;
    return busesWithRoutes.filter(({ bus, route }) => {
      return (
        String(bus.busNumber || '').toLowerCase().includes(q) ||
        String(route?.name || '').toLowerCase().includes(q) ||
        String(route?.origin || '').toLowerCase().includes(q) ||
        route?.orderedStops?.some((s) =>
          String(s.name || '').toLowerCase().includes(q)
        )
      );
    });
  }, [busesWithRoutes, busSearch]);

  const selectedBusEntry = useMemo(
    () => busesWithRoutes.find((b) => b.bus.id === selectedBusId) || null,
    [busesWithRoutes, selectedBusId]
  );

  const customWaypoints = useMemo(() => {
    const stops = selectedBusEntry?.route?.orderedStops || [];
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
  }, [selectedBusEntry, college]);

  const customRoadRoute = useRoadRoute(method === 'custom_stop' ? customWaypoints : []);

  const customPolylines = useMemo(() => {
    if (customRoadRoute.positions.length < 2) return [];
    return [
      {
        id: 'custom-stop-preview-route',
        positions: customRoadRoute.positions,
        color: '#2563EB',
        dashed: !customRoadRoute.isRoadRouted,
        isRoadRouted: customRoadRoute.isRoadRouted,
      },
    ];
  }, [customRoadRoute.positions, customRoadRoute.isRoadRouted]);

  const customMapCenter = useMemo(() => {
    if (customPickerCenter) return customPickerCenter;
    const firstStop = selectedBusEntry?.route?.orderedStops?.[0];
    if (firstStop && Number.isFinite(Number(firstStop.latitude))) {
      return [Number(firstStop.latitude), Number(firstStop.longitude)];
    }
    return [college?.latitude || 17.385044, college?.longitude || 78.486671];
  }, [customPickerCenter, selectedBusEntry, college]);

  const handleCustomMapClick = async ({ lat, lng }) => {
    setCustomLat(lat.toFixed(6));
    setCustomLng(lng.toFixed(6));
    setResolvingCustom(true);
    const { name: placeName } = await reverseGeocodeLocation(lat, lng);
    setResolvingCustom(false);
    if (placeName) {
      setCustomStopName((prev) => prev.trim() || placeName);
      toast.success(`Location pinned near "${placeName}".`);
    } else {
      toast.success('Custom stop coordinates pinned.');
    }
  };

  const handleUseMyGpsForCustom = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCustomPickerCenter([coords.lat, coords.lng]);
        await handleCustomMapClick(coords);
      },
      (err) => {
        toast.error(`Unable to get GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleApplyCustomGoogleMaps = async () => {
    const parsed = parseGoogleMapsInput(customGmapsUrl);
    if (!parsed) {
      toast.error('Paste a valid Google Maps link (@lat,lng) or "lat, lng".');
      return;
    }
    setCustomGmapsUrl('');
    setCustomPickerCenter([parsed.lat, parsed.lng]);
    await handleCustomMapClick(parsed);
  };

  const handleSubmitCustomStop = async () => {
    if (!name.trim() || !rollNumber.trim()) {
      toast.error(
        isFaculty
          ? 'Enter your full name and Faculty / Staff ID above first.'
          : 'Enter your full name and Roll Number above first.'
      );
      return;
    }
    if (!selectedBusEntry) {
      toast.error('Select the bus you want to customize.');
      return;
    }
    if (!customStopName.trim()) {
      toast.error('Enter your custom boarding stop name.');
      return;
    }
    const lat = Number(customLat);
    const lng = Number(customLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || customLat === '') {
      toast.error('Click your boarding spot on the map first.');
      return;
    }

    setSubmittingCustom(true);
    try {
      await submitCustomStopRequest({
        uid,
        name,
        rollNumber,
        passengerType,
        department,
        busId: selectedBusEntry.bus.id,
        busNumber: selectedBusEntry.bus.busNumber,
        routeId: selectedBusEntry.route?.id || null,
        routeName: selectedBusEntry.route?.name || '',
        stopName: customStopName,
        latitude: lat,
        longitude: lng,
        note: customNote,
        existingStatus,
      });
      toast.success('Custom boarding stop request sent to Admin for approval!');
      if (onCancel) {
        onComplete?.();
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to submit custom stop request.');
    } finally {
      setSubmittingCustom(false);
    }
  };

  const handleCancelPendingRequest = async () => {
    try {
      await cancelMyStopRequest(uid);
      toast.success('Custom stop request cancelled.');
    } catch (err) {
      toast.error(err?.message || 'Unable to cancel request.');
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !rollNumber.trim()) {
      toast.error(
        isFaculty
          ? 'Enter your full name and Faculty / Staff ID.'
          : 'Enter your full name and roll number.'
      );
      return;
    }
    if (!selectedBusId || !selectedStopId) {
      toast.error('Please select both a bus and your boarding stop.');
      return;
    }

    setSaving(true);
    try {
      await saveStudentSelection({
        uid,
        name,
        rollNumber,
        passengerType,
        department,
        busId: selectedBusId,
        stopId: selectedStopId,
        existingStatus,
        buses,
        routes,
      });
      toast.success('Bus & boarding stop saved!');
      onComplete?.();
    } catch (err) {
      toast.error(err?.message || 'Unable to save selection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#2563EB]">
            <Navigation className="h-3.5 w-3.5" />
            Commuter Bus Setup
          </span>
          <h1 className="mt-2 text-xl font-bold text-[#0F172A] sm:text-2xl">
            Choose Your College Bus &amp; Stop
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Select Student or Faculty / Professor, then pick or detect your boarding location.
          </p>
        </div>

        {onCancel && (
          <Button variant="secondary" size="sm" onClick={onCancel}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        )}
      </div>

      {/* Commuter Designation + Identity Fields */}
      <Card title="Commuter Details (Student / Faculty)">
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPassengerType('student')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              !isFaculty
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Student
          </button>
          <button
            type="button"
            onClick={() => setPassengerType('faculty')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              isFaculty
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Faculty / Professor
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isFaculty ? 'Dr. Karuna Rao' : 'Your full name'}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {isFaculty ? 'Faculty / Staff ID *' : 'Roll Number *'}
            </label>
            <input
              type="text"
              required
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder={isFaculty ? 'FAC-204' : '24CSE104'}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Department {isFaculty ? '*' : '(Optional)'}
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="CSE / ECE / MBA"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* Custom Stop Request Live Status Banner */}
      {stopRequest && (
        <div
          className={`rounded-2xl border p-4 text-xs ${
            stopRequest.status === STOP_REQUEST_STATUS.PENDING
              ? 'border-amber-200 bg-amber-50/90 text-amber-950'
              : stopRequest.status === STOP_REQUEST_STATUS.REJECTED
              ? 'border-red-200 bg-red-50/90 text-red-950'
              : 'border-emerald-200 bg-emerald-50/90 text-emerald-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusIndicator status={stopRequest.status} />
              <span className="font-bold">
                Custom Stop: &ldquo;{stopRequest.stopName}&rdquo; (Bus {stopRequest.busNumber || '—'})
              </span>
            </div>
            {(stopRequest.status === STOP_REQUEST_STATUS.PENDING ||
              stopRequest.status === STOP_REQUEST_STATUS.REJECTED) && (
              <button
                type="button"
                onClick={handleCancelPendingRequest}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3 w-3" />
                {stopRequest.status === STOP_REQUEST_STATUS.PENDING ? 'Cancel Request' : 'Dismiss'}
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[11px] opacity-90">
            {stopRequest.status === STOP_REQUEST_STATUS.PENDING
              ? 'Notified Bus Driver & Admin — waiting for Driver or Admin acceptance. Once accepted, your main-road stop is added to the route automatically.'
              : stopRequest.status === STOP_REQUEST_STATUS.REJECTED
              ? `Reason: ${stopRequest.rejectionReason || 'Declined by Driver / Administrator.'} You can choose an existing stop or submit a different main-road spot below.`
              : `Approved by ${stopRequest.reviewedByRole === 'driver' ? 'Bus Driver' : 'Administrator'} and added to your bus route!`}
          </p>
        </div>
      )}

      {/* Three Selection Methods */}
      <Card>
        <div className="mb-5 grid grid-cols-1 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setMethod('location_first')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all ${method === 'location_first'
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
              }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            Select Location First
          </button>
          <button
            type="button"
            onClick={() => setMethod('bus_first')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all ${method === 'bus_first'
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
              }`}
          >
            <Bus className="h-3.5 w-3.5" />
            Select Bus First
          </button>
          <button
            type="button"
            onClick={() => setMethod('custom_stop')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all ${method === 'custom_stop'
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
              }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Custom Stop (&ldquo;Stop Here&rdquo;)
          </button>
        </div>

        {method === 'location_first' ? (
          <BoardingStopSelection
            buses={buses}
            routes={routes}
            selectedBusId={selectedBusId}
            selectedStopId={selectedStopId}
            onSelectPair={(bId, sId) => {
              setSelectedBusId(bId);
              setSelectedStopId(sId);
            }}
            saving={saving}
            onSave={handleSave}
          />
        ) : method === 'custom_stop' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-700">
              <p className="font-bold text-[#0F172A]">
                Request Your Own Custom Boarding Point
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Choose the bus below, click on the map where you want the bus to pick you up (&ldquo;I will stop here&rdquo;), and send it for Admin approval. When approved, the route updates automatically.
              </p>
            </div>

            {filteredBuses.length === 0 ? (
              <EmptyState
                icon={Bus}
                title="No active buses available"
                description="Ask your transportation administrator to activate buses first."
              />
            ) : (
              <>
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    1. Choose Bus for Custom Stop
                  </p>
                  <div className="grid max-h-48 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredBuses.map(({ bus, route }) => {
                      const isSelected = selectedBusId === bus.id;
                      return (
                        <button
                          key={bus.id}
                          type="button"
                          onClick={() => {
                            setSelectedBusId(bus.id);
                            setCustomPickerCenter(null);
                          }}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            isSelected
                              ? 'border-[#2563EB] bg-blue-50/60 ring-2 ring-[#2563EB]/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2 py-0.5 text-xs font-bold text-white">
                              {bus.busNumber}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Departs {bus.departureTime || '—'}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-[#0F172A]">
                            {route?.name || 'No route assigned'}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {route ? `${route.origin} → ${route.destination}` : 'Route pending'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      2. Click Map Where You Will Wait (&ldquo;I will stop here&rdquo;)
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleUseMyGpsForCustom}
                    >
                      <LocateFixed className="h-3.5 w-3.5 text-[#2563EB]" />
                      Use My GPS
                    </Button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customGmapsUrl}
                      onChange={(e) => setCustomGmapsUrl(e.target.value)}
                      placeholder="Or paste Google Maps link / 'lat, lng'..."
                      className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleApplyCustomGoogleMaps}
                    >
                      Pin
                    </Button>
                  </div>

                  <Map
                    key={`custom-picker-${selectedBusId || 'none'}`}
                    heightClass="h-[320px]"
                    center={customMapCenter}
                    zoom={13}
                    stops={selectedBusEntry?.route?.orderedStops || []}
                    polylines={customPolylines}
                    college={college}
                    selectedPoint={
                      customLat !== '' &&
                      customLng !== '' &&
                      Number.isFinite(Number(customLat)) &&
                      Number.isFinite(Number(customLng))
                        ? {
                            lat: Number(customLat),
                            lng: Number(customLng),
                            label: customStopName || 'My Requested Stop',
                          }
                        : null
                    }
                    onMapClick={handleCustomMapClick}
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Stop Name / Landmark * {resolvingCustom && <span className="text-[#2563EB]">(Detecting...)</span>}
                      </label>
                      <input
                        type="text"
                        value={customStopName}
                        onChange={(e) => setCustomStopName(e.target.value)}
                        placeholder="e.g. Near Reliance Mart Gate"
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Note to Admin (Optional)
                      </label>
                      <input
                        type="text"
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                        placeholder="e.g. Main road junction, 200m from signal"
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  </div>

                  {customLat !== '' && customLng !== '' && (
                    <p className="text-[11px] text-slate-600">
                      Pinned coordinates:{' '}
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {customLat}, {customLng}
                      </span>
                    </p>
                  )}

                  <Button
                    type="button"
                    onClick={handleSubmitCustomStop}
                    loading={submittingCustom}
                    disabled={!selectedBusEntry || !customLat || !customLng || !customStopName.trim()}
                    className="w-full"
                    size="lg"
                  >
                    <Send className="h-4 w-4" />
                    Submit Custom Stop for Admin Approval
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busSearch}
                onChange={(e) => setBusSearch(e.target.value)}
                placeholder="Search bus number, route, or stop..."
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>

            {filteredBuses.length === 0 ? (
              <EmptyState
                icon={Bus}
                title="No active buses available"
                description="Ask your transportation administrator to activate buses and assign routes."
              />
            ) : (
              <>
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    1. Choose an Active Bus ({filteredBuses.length})
                  </p>
                  <div className="grid max-h-60 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredBuses.map(({ bus, route }) => {
                      const isSelected = selectedBusId === bus.id;
                      const stopCount = route?.orderedStops?.length || 0;
                      return (
                        <button
                          key={bus.id}
                          type="button"
                          onClick={() => {
                            setSelectedBusId(bus.id);
                            setSelectedStopId('');
                          }}
                          className={`rounded-xl border p-3.5 text-left transition-all ${isSelected
                              ? 'border-[#2563EB] bg-blue-50/60 ring-2 ring-[#2563EB]/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-0.5 text-xs font-bold text-white">
                              {bus.busNumber}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              Departs {bus.departureTime || '—'}
                            </span>
                          </div>
                          <p className="mt-2 text-xs font-bold text-[#0F172A]">
                            {route?.name || 'Route not assigned yet'}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {route
                              ? `${route.origin} → ${route.destination}`
                              : 'Waiting for admin route assignment'}
                          </p>
                          <p
                            className={`mt-1 text-[11px] ${
                              stopCount > 0 ? 'text-[#2563EB]' : 'text-amber-600'
                            }`}
                          >
                            {stopCount > 0
                              ? `${stopCount} stops`
                              : 'No stops added yet'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedBusEntry && (
                  <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      2. Select Your Boarding Stop on Bus {selectedBusEntry.bus.busNumber}
                    </p>
                    {!selectedBusEntry.route?.orderedStops?.length ? (
                      <p className="text-xs text-amber-700">
                        This bus does not have route stops configured yet. Ask the admin to
                        link a route with stops.
                      </p>
                    ) : (
                      <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                        {selectedBusEntry.route.orderedStops.map((stop, idx) => {
                          const isStopSelected = selectedStopId === stop.id;
                          return (
                            <button
                              key={stop.id}
                              type="button"
                              onClick={() => setSelectedStopId(stop.id)}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all ${
                                isStopSelected
                                  ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/25'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#0F172A]">
                                  #{stop.order ?? idx + 1} {stop.name}
                                </p>
                                <p className="mt-0.5 flex items-center gap-2 text-[11px] text-[#16A34A]">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {stop.scheduledTime || '—'}
                                  </span>
                                  {Number(stop.annualFee) > 0 && (
                                    <span className="font-semibold text-[#0F172A]">
                                      • {formatCurrencyINR(stop.annualFee)}/yr
                                    </span>
                                  )}
                                </p>
                              </div>
                              {isStopSelected && (
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white">
                                  <Check className="h-3 w-3" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <Button
                  type="button"
                  onClick={handleSave}
                  loading={saving}
                  disabled={!selectedBusId || !selectedStopId}
                  className="w-full"
                  size="lg"
                >
                  Save Bus &amp; Boarding Stop
                </Button>
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
