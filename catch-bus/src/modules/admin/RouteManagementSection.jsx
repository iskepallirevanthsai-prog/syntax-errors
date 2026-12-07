import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bus,
  Check,
  Clock,
  Download,
  Edit2,
  Eye,
  IndianRupee,
  Info,
  MapPin,
  Plus,
  Power,
  PowerOff,
  Route as RouteIcon,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Map,
  Modal,
  StatusIndicator,
} from '../../components/shared';
import { deleteRoute, saveRoute, toggleRouteStatus } from '../../services/routeService';
import { useRoadRoute } from '../../hooks/useRoadRoute';
import { ROUTE_STATUS } from '../../utils/constants';
import {
  addMinutesToTime,
  computeStopAnnualFee,
  computeStopTimesFromOrigin,
  estimateHopMinutes,
  formatCurrencyINR,
  parseTimeToMinutes,
  recalculateStopTimesFromFirstStop,
  slugifyId,
} from '../../utils/formatters';
import { reverseGeocodeLocation } from '../../utils/geocode';
import { parseGoogleMapsInput } from '../../utils/googleMaps';
import { exportCommuterLogToExcel } from '../../utils/exportExcel';
import { computeEasyRouteCandidates } from '../../utils/routeOptimizer';

function createEmptyDraft(collegeSettings) {
  return {
    id: null,
    name: '',
    origin: '',
    departureTime: '07:15',
    destination: collegeSettings?.name || 'Main College Campus',
    status: ROUTE_STATUS.ACTIVE,
    stops: [],
  };
}

export default function RouteManagementSection({
  routes,
  buses = [],
  students = [],
  collegeSettings,
  feeSettings,
}) {
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(() => createEmptyDraft(collegeSettings));
  const [stopDraft, setStopDraft] = useState({
    name: '',
    scheduledTime: '07:30',
    annualFee: '',
    latitude: '',
    longitude: '',
  });
  const [editingStopIndex, setEditingStopIndex] = useState(null);
  const [googleMapsLink, setGoogleMapsLink] = useState('');
  const [resolvingStop, setResolvingStop] = useState(false);
  const [saving, setSaving] = useState(false);
  const [membersModalRoute, setMembersModalRoute] = useState(null);
  const [pickerCenter, setPickerCenter] = useState(null);
  const [easyRoutes, setEasyRoutes] = useState([]);
  const [calculatingEasyRoutes, setCalculatingEasyRoutes] = useState(false);
  const [previewRouteId, setPreviewRouteId] = useState(null);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId]
  );

  // Map each routeId to its buses & total registered members (students + faculty)
  const routeStatsMap = useMemo(() => {
    const map = {};
    routes.forEach((route) => {
      const servingBuses = buses.filter((b) => b.routeId === route.id);
      const busIds = new Set(servingBuses.map((b) => b.id));
      const members = students.filter((s) => s.busId && busIds.has(s.busId));
      const totalCapacity = servingBuses.reduce(
        (sum, b) => sum + (Number(b.capacity) || 0),
        0
      );
      map[route.id] = { servingBuses, members, totalCapacity };
    });
    return map;
  }, [routes, buses, students]);

  const clearEasyPreview = () => {
    setEasyRoutes([]);
    setPreviewRouteId(null);
  };

  const startNewRoute = () => {
    clearEasyPreview();
    setDraft(createEmptyDraft(collegeSettings));
    setStopDraft({
      name: '',
      scheduledTime: '07:15',
      annualFee: '',
      latitude: '',
      longitude: '',
    });
    setEditingStopIndex(null);
    setPickerCenter(null);
    setIsEditing(true);
  };

  const startEditRoute = (route) => {
    clearEasyPreview();
    setDraft({
      id: route.id,
      name: route.name || '',
      origin: route.origin || '',
      departureTime: route.departureTime || '07:15',
      destination: collegeSettings?.name || route.destination || 'Main College Campus',
      status: route.status || ROUTE_STATUS.ACTIVE,
      stops: (route.orderedStops || []).map((s) => ({ ...s })),
    });
    setStopDraft({
      name: '',
      scheduledTime: '07:30',
      annualFee: '',
      latitude: '',
      longitude: '',
    });
    setEditingStopIndex(null);
    const firstStop = route.orderedStops?.[0];
    setPickerCenter(
      firstStop && Number.isFinite(Number(firstStop.latitude)) && Number.isFinite(Number(firstStop.longitude))
        ? [Number(firstStop.latitude), Number(firstStop.longitude)]
        : null
    );
    setIsEditing(true);
  };

  const handleMapClick = async ({ lat, lng }) => {
    if (!isEditing) return;

    let suggestedTime = draft.departureTime || '07:15';
    if (draft.stops.length > 0) {
      const lastStop = draft.stops[draft.stops.length - 1];
      const hopMins = estimateHopMinutes(
        Number(lastStop.latitude),
        Number(lastStop.longitude),
        lat,
        lng
      );
      suggestedTime = addMinutesToTime(
        lastStop.scheduledTime || draft.departureTime || '07:15',
        hopMins
      );
    }

    const suggestedFee = computeStopAnnualFee(
      { latitude: lat, longitude: lng },
      collegeSettings,
      feeSettings
    );

    setStopDraft((prev) => ({
      ...prev,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
      scheduledTime: suggestedTime,
      annualFee: String(suggestedFee),
    }));
    setResolvingStop(true);
    const { name: resolvedName } = await reverseGeocodeLocation(lat, lng);
    setResolvingStop(false);
    setStopDraft((prev) => ({
      ...prev,
      name: resolvedName || prev.name,
    }));
    if (resolvedName) {
      setDraft((prev) => ({
        ...prev,
        origin: !prev.origin.trim() && prev.stops.length === 0 ? resolvedName : prev.origin,
      }));
      toast.success(
        `Captured "${resolvedName}" (${suggestedTime} • ${formatCurrencyINR(suggestedFee)}/yr)`
      );
    } else {
      toast.success(`Coordinates captured (${suggestedTime} est.)`);
    }
  };

  const handleApplyGoogleMapsLink = async () => {
    const parsed = parseGoogleMapsInput(googleMapsLink);
    if (!parsed) {
      toast.error('Paste a valid Google Maps link (with @lat,lng) or "lat, lng".');
      return;
    }
    setGoogleMapsLink('');
    setPickerCenter([parsed.lat, parsed.lng]);
    await handleMapClick(parsed);
  };

  const handleAddStop = () => {
    const lat = Number(stopDraft.latitude);
    const lng = Number(stopDraft.longitude);
    if (!stopDraft.name.trim()) {
      toast.error('Enter a stop name.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || stopDraft.latitude === '') {
      toast.error('Click on the map or enter valid latitude & longitude.');
      return;
    }

    let computedTime = stopDraft.scheduledTime;
    if (!computedTime) {
      if (draft.stops.length === 0) {
        computedTime = draft.departureTime || '07:15';
      } else {
        const last = draft.stops[draft.stops.length - 1];
        computedTime = addMinutesToTime(
          last.scheduledTime || draft.departureTime || '07:15',
          estimateHopMinutes(Number(last.latitude), Number(last.longitude), lat, lng)
        );
      }
    }

    const computedFee =
      stopDraft.annualFee !== '' && Number.isFinite(Number(stopDraft.annualFee))
        ? Math.max(0, Number(stopDraft.annualFee))
        : computeStopAnnualFee(
            { latitude: lat, longitude: lng },
            collegeSettings,
            feeSettings
          );

    const newStop = {
      id:
        editingStopIndex !== null && draft.stops[editingStopIndex]?.id
          ? draft.stops[editingStopIndex].id
          : slugifyId('stop', stopDraft.name),
      name: stopDraft.name.trim(),
      latitude: lat,
      longitude: lng,
      scheduledTime: computedTime,
      annualFee: computedFee,
      order: editingStopIndex !== null ? editingStopIndex + 1 : draft.stops.length + 1,
    };

    const isFirstStopEdit = editingStopIndex === 0;
    const isAddingFirstStop = editingStopIndex === null && draft.stops.length === 0;
    const prevFirstTime = draft.stops[0]?.scheduledTime || draft.departureTime || '07:15';

    const rawNextStops =
      editingStopIndex !== null
        ? draft.stops.map((s, idx) => (idx === editingStopIndex ? newStop : s))
        : [...draft.stops, newStop];

    const nextStops = isFirstStopEdit
      ? recalculateStopTimesFromFirstStop(rawNextStops, computedTime, prevFirstTime)
      : rawNextStops;

    const lastUpdatedTime =
      nextStops[nextStops.length - 1]?.scheduledTime || computedTime;
    const nextPreviewTime = addMinutesToTime(
      isFirstStopEdit ? lastUpdatedTime : computedTime,
      5
    );

    setDraft((prev) => ({
      ...prev,
      departureTime: isFirstStopEdit || isAddingFirstStop ? computedTime : prev.departureTime,
      stops: nextStops,
    }));
    clearEasyPreview();
    setEditingStopIndex(null);
    setStopDraft({
      name: '',
      scheduledTime: nextPreviewTime,
      annualFee: '',
      latitude: '',
      longitude: '',
    });
    if (isFirstStopEdit && nextStops.length > 1) {
      toast.success(
        `Updated Stop #1 (${computedTime}) & recalculated all ${nextStops.length - 1} following stop timings.`
      );
    } else if (editingStopIndex !== null) {
      toast.success(`Updated Stop #${editingStopIndex + 1}: ${newStop.name}`);
    }
  };

  const handleInlineStopTimeChange = (idx, nextTime) => {
    if (parseTimeToMinutes(nextTime) === null) return;

    setDraft((prev) => {
      if (idx === 0) {
        const prevFirstTime = prev.stops[0]?.scheduledTime || prev.departureTime || '07:15';
        return {
          ...prev,
          departureTime: nextTime,
          stops: recalculateStopTimesFromFirstStop(prev.stops, nextTime, prevFirstTime),
        };
      }

      return {
        ...prev,
        stops: prev.stops.map((s, sIdx) =>
          sIdx === idx ? { ...s, scheduledTime: nextTime } : s
        ),
      };
    });

    if (editingStopIndex === idx) {
      setStopDraft((prev) => ({ ...prev, scheduledTime: nextTime }));
    }
  };

  const startEditStop = (idx) => {
    const stop = draft.stops[idx];
    if (!stop) return;
    setEditingStopIndex(idx);
    setStopDraft({
      name: stop.name || '',
      scheduledTime: stop.scheduledTime || '07:30',
      annualFee: stop.annualFee !== undefined ? String(stop.annualFee) : '',
      latitude: String(stop.latitude ?? ''),
      longitude: String(stop.longitude ?? ''),
    });
  };

  const moveStop = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= draft.stops.length) return;
    clearEasyPreview();
    setDraft((prev) => {
      const copy = [...prev.stops];
      [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
      return {
        ...prev,
        stops: computeStopTimesFromOrigin(prev.departureTime, copy),
      };
    });
  };

  const removeStop = (index) => {
    clearEasyPreview();
    setDraft((prev) => ({
      ...prev,
      stops: computeStopTimesFromOrigin(
        prev.departureTime,
        prev.stops.filter((_, idx) => idx !== index)
      ),
    }));
  };

  const handleRecalculateTimes = () => {
    setDraft((prev) => {
      const firstTime = prev.stops[0]?.scheduledTime || prev.departureTime || '07:15';
      return {
        ...prev,
        departureTime: firstTime,
        stops: computeStopTimesFromOrigin(firstTime, prev.stops),
      };
    });
    toast.success('Stop pickup times recalculated by route distance from Stop #1.');
  };

  const handleRecalculateFees = () => {
    setDraft((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => ({
        ...s,
        annualFee: computeStopAnnualFee(s, collegeSettings, feeSettings),
      })),
    }));
    toast.success('Stop annual fees updated from fee policy.');
  };

  const handleSaveRoute = async (e) => {
    e.preventDefault();
    if (!draft.name.trim() || !draft.origin.trim()) {
      toast.error('Route name and origin are required.');
      return;
    }
    if (draft.stops.length === 0) {
      toast.error('Add at least one boarding stop on the map.');
      return;
    }

    setSaving(true);
    try {
      const savedId = await saveRoute(draft.id, draft, collegeSettings, feeSettings);
      toast.success(`Route "${draft.name}" saved.`);
      clearEasyPreview();
      setSelectedRouteId(savedId);
      setIsEditing(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to save route.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (route) => {
    const next =
      route.status === ROUTE_STATUS.INACTIVE
        ? ROUTE_STATUS.ACTIVE
        : ROUTE_STATUS.INACTIVE;
    try {
      await toggleRouteStatus(route.id, next);
      toast.success(`Route ${route.name} marked ${next}.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to update route status.');
    }
  };

  const handleDeleteRoute = async (route) => {
    if (
      !window.confirm(
        `Delete route "${route.name}"? Any bus assigned to this route will be unlinked.`
      )
    ) {
      return;
    }
    try {
      await deleteRoute(route.id, buses);
      if (selectedRouteId === route.id) setSelectedRouteId(null);
      toast.success(`Route "${route.name}" deleted.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete route.');
    }
  };

  const handleCalculateEasyRoutes = async () => {
    const sourceStops = isEditing
      ? draft.stops
      : selectedRoute?.orderedStops || [];
    const sourceDep = isEditing
      ? draft.departureTime || draft.stops[0]?.scheduledTime || '07:15'
      : selectedRoute?.departureTime || selectedRoute?.orderedStops?.[0]?.scheduledTime || '07:15';

    if (sourceStops.length === 0) {
      toast.error('Add at least one stop before calculating easy routes.');
      return;
    }

    setCalculatingEasyRoutes(true);
    try {
      const candidates = await computeEasyRouteCandidates({
        stops: sourceStops,
        campus: collegeSettings,
        departureTime: sourceDep,
      });
      setEasyRoutes(candidates);
      setPreviewRouteId(candidates[0]?.id || null);
      if (candidates.length > 0) {
        toast.success(
          `Found ${candidates.length} route option(s) — click any option or map line to preview & select.`
        );
      } else {
        toast.error('Unable to compute route options right now.');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to compute easy routes.');
    } finally {
      setCalculatingEasyRoutes(false);
    }
  };

  const handleSelectEasyCandidate = async (candidate) => {
    if (!candidate) return;
    const nextOrigin = candidate.stops[0]?.name || (isEditing ? draft.origin : selectedRoute?.origin) || '';
    const nextDep =
      candidate.stops[0]?.scheduledTime ||
      (isEditing ? draft.departureTime : selectedRoute?.departureTime) ||
      '07:15';

    if (isEditing) {
      setDraft((prev) => ({
        ...prev,
        origin: prev.origin.trim() ? prev.origin : nextOrigin,
        departureTime: nextDep,
        stops: candidate.stops.map((s, i) => ({ ...s, order: i + 1 })),
      }));
      clearEasyPreview();
      toast.success(
        `Applied "${candidate.title}" (${candidate.distanceKm} km • ${candidate.durationMin} min). Click Save to confirm.`
      );
      return;
    }

    if (!selectedRoute?.id) return;
    setSaving(true);
    try {
      await saveRoute(
        selectedRoute.id,
        {
          ...selectedRoute,
          origin: selectedRoute.origin || nextOrigin,
          departureTime: nextDep,
          stops: candidate.stops.map((s, i) => ({ ...s, order: i + 1 })),
        },
        collegeSettings,
        feeSettings
      );
      clearEasyPreview();
      toast.success(
        `Selected & saved "${candidate.title}" (${candidate.distanceKm} km • ${candidate.durationMin} min) for ${selectedRoute.name}.`
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to save selected route.');
    } finally {
      setSaving(false);
    }
  };

  const previewCandidate = useMemo(
    () => easyRoutes.find((r) => r.id === previewRouteId) || null,
    [easyRoutes, previewRouteId]
  );

  const activeStops = useMemo(() => {
    if (previewCandidate?.stops?.length) return previewCandidate.stops;
    return isEditing ? draft.stops : selectedRoute?.orderedStops || [];
  }, [previewCandidate, isEditing, draft.stops, selectedRoute?.orderedStops]);

  const routeWaypoints = useMemo(() => {
    if (easyRoutes.length > 0 || activeStops.length === 0) return [];
    const pts = activeStops.map((s) => ({
      latitude: Number(s.latitude),
      longitude: Number(s.longitude),
    }));
    if (
      collegeSettings &&
      Number.isFinite(Number(collegeSettings.latitude)) &&
      Number.isFinite(Number(collegeSettings.longitude))
    ) {
      pts.push({
        latitude: Number(collegeSettings.latitude),
        longitude: Number(collegeSettings.longitude),
      });
    }
    return pts;
  }, [easyRoutes.length, activeStops, collegeSettings]);

  const roadRoute = useRoadRoute(routeWaypoints);

  const polylines = useMemo(() => {
    if (easyRoutes.length > 0) {
      // Render non-selected paths first (subtle dashed), then active preview path bold on top
      const orderedPreview = [
        ...easyRoutes.filter((r) => r.id !== previewRouteId),
        ...easyRoutes.filter((r) => r.id === previewRouteId),
      ];
      return orderedPreview
        .filter((r) => Array.isArray(r.positions) && r.positions.length >= 2)
        .map((r) => {
          const isSelectedPreview = r.id === previewRouteId;
          return {
            id: `easy-preview-${r.id}`,
            positions: r.positions,
            color: r.color || '#2563EB',
            weight: isSelectedPreview ? 6 : 4,
            opacity: isSelectedPreview ? 0.95 : 0.42,
            dashed: !isSelectedPreview || !r.isRoadRouted,
            isRoadRouted: r.isRoadRouted,
            isPreviewOption: true,
            onClick: () => setPreviewRouteId(r.id),
          };
        });
    }

    if (roadRoute.positions.length < 2) return [];
    return [
      {
        id: 'route-road-line',
        positions: roadRoute.positions,
        color: '#2563EB',
        dashed: !roadRoute.isRoadRouted,
        isRoadRouted: roadRoute.isRoadRouted,
      },
    ];
  }, [easyRoutes, previewRouteId, roadRoute.positions, roadRoute.isRoadRouted]);

  const mapCenter = useMemo(() => {
    if (isEditing && pickerCenter) return pickerCenter;
    return [collegeSettings.latitude, collegeSettings.longitude];
  }, [isEditing, pickerCenter, collegeSettings.latitude, collegeSettings.longitude]);

  const selectedPoint =
    isEditing &&
    stopDraft.latitude !== '' &&
    stopDraft.longitude !== '' &&
    Number.isFinite(Number(stopDraft.latitude)) &&
    Number.isFinite(Number(stopDraft.longitude))
      ? {
          lat: Number(stopDraft.latitude),
          lng: Number(stopDraft.longitude),
          label: stopDraft.name || 'Selected Stop Coordinate',
        }
      : null;

  const modalStats = membersModalRoute ? routeStatsMap[membersModalRoute.id] : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Info className="h-4 w-4 text-[#2563EB]" />
          <span>
            Morning routes terminate at{' '}
            <strong className="text-[#0F172A]">
              {collegeSettings?.name || 'Main College Campus'}
            </strong>
            . Pickup times &amp; annual stop fees auto-calculate from origin &amp; fee settings.
          </span>
        </div>

        {!isEditing && (
          <Button onClick={startNewRoute}>
            <Plus className="h-4 w-4" />
            Create Route
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Panel: Route Directory OR Interactive Route Editor */}
        <div className="space-y-4 xl:col-span-5">
          {isEditing ? (
            <Card
              title={draft.id ? 'Edit Route & Stops' : 'New Route Builder'}
              subtitle="Click anywhere on the map to pick coordinates, auto-name, time & fee"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsEditing(false)}
                >
                  Cancel
                </Button>
              }
            >
              <form onSubmit={handleSaveRoute} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Route Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Route A — North Corridor"
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Origin *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.origin}
                      onChange={(e) => setDraft((p) => ({ ...p, origin: e.target.value }))}
                      placeholder="Central Junction"
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Origin Departure Time
                    </label>
                    <input
                      type="time"
                      required
                      value={draft.departureTime}
                      onChange={(e) => {
                        const nextDep = e.target.value;
                        setDraft((p) => {
                          if (parseTimeToMinutes(nextDep) === null) {
                            return { ...p, departureTime: nextDep };
                          }
                          const prevFirst = p.stops[0]?.scheduledTime || p.departureTime;
                          return {
                            ...p,
                            departureTime: nextDep,
                            stops: recalculateStopTimesFromFirstStop(p.stops, nextDep, prevFirst),
                          };
                        });
                        if (
                          parseTimeToMinutes(nextDep) !== null &&
                          ((draft.stops.length === 0 && editingStopIndex === null) ||
                            editingStopIndex === 0)
                        ) {
                          setStopDraft((p) => ({ ...p, scheduledTime: nextDep }));
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Destination (Configured Campus)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={collegeSettings?.name || draft.destination}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600"
                  />
                </div>

                {/* Add / Edit Intermediate Stop Box */}
                <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                      <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                      {editingStopIndex !== null
                        ? `Editing Stop #${editingStopIndex + 1} (or click map to move)`
                        : 'Add Stop (Click map to auto-fill)'}
                    </p>
                    {resolvingStop && (
                      <span className="text-[11px] font-medium text-[#2563EB]">
                        Looking up location...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={stopDraft.name}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder="Stop name"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none sm:col-span-1"
                    />
                    <input
                      type="time"
                      value={stopDraft.scheduledTime}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, scheduledTime: e.target.value }))
                      }
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      value={stopDraft.annualFee}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, annualFee: e.target.value }))
                      }
                      placeholder="Annual Fee ₹"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      value={stopDraft.latitude}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, latitude: e.target.value }))
                      }
                      placeholder="Latitude"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    <input
                      type="number"
                      step="any"
                      value={stopDraft.longitude}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, longitude: e.target.value }))
                      }
                      placeholder="Longitude"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={googleMapsLink}
                      onChange={(e) => setGoogleMapsLink(e.target.value)}
                      placeholder="Or paste Google Maps URL / lat, lng..."
                      className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] focus:border-[#2563EB] focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleApplyGoogleMapsLink}
                    >
                      Use Link
                    </Button>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleAddStop}
                      className="flex-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {editingStopIndex !== null
                        ? `Update Stop #${editingStopIndex + 1}`
                        : 'Add Stop to Sequence'}
                    </Button>
                    {editingStopIndex !== null && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingStopIndex(null);
                          setStopDraft({
                            name: '',
                            scheduledTime: '07:30',
                            annualFee: '',
                            latitude: '',
                            longitude: '',
                          });
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>

                {/* Ordered Stop Sequence */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Ordered Stops ({draft.stops.length})
                    </p>
                    {draft.stops.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleCalculateEasyRoutes}
                          disabled={calculatingEasyRoutes}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#16A34A] hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          {calculatingEasyRoutes ? 'Calculating...' : 'Easy Routes'}
                        </button>
                        <button
                          type="button"
                          onClick={handleRecalculateTimes}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                        >
                          <Clock className="h-3 w-3" />
                          Recalc Times
                        </button>
                        <button
                          type="button"
                          onClick={handleRecalculateFees}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] hover:underline"
                        >
                          <IndianRupee className="h-3 w-3" />
                          Recalc Fees
                        </button>
                      </div>
                    )}
                  </div>
                  {draft.stops.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-400">
                      No stops added yet. Click the map to place your first stop.
                    </p>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {draft.stops.map((stop, idx) => (
                        <div
                          key={stop.id || idx}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-semibold text-[#0F172A]">
                                #{idx + 1} {stop.name}
                              </p>
                              {idx === 0 && draft.stops.length > 1 && (
                                <span
                                  className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-semibold text-[#2563EB]"
                                  title="Changing Stop #1 time automatically shifts all following stops"
                                >
                                  Shifts all
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <input
                                type="time"
                                value={stop.scheduledTime || '07:15'}
                                onChange={(e) =>
                                  handleInlineStopTimeChange(idx, e.target.value)
                                }
                                title={
                                  idx === 0
                                    ? 'Change Stop #1 timing to recalculate all stops automatically'
                                    : 'Stop scheduled pickup time'
                                }
                                className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-semibold text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                              />
                              <span className="font-semibold text-[#16A34A]">
                                {formatCurrencyINR(stop.annualFee || 0)}/yr
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditStop(idx)}
                              className="rounded p-1 text-[#2563EB] hover:bg-blue-50"
                              title="Edit stop"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStop(idx, -1)}
                              disabled={idx === 0}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              title="Move up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStop(idx, 1)}
                              disabled={idx === draft.stops.length - 1}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              title="Move down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeStop(idx)}
                              className="rounded p-1 text-[#DC2626] hover:bg-red-50"
                              title="Remove stop"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button type="submit" loading={saving} className="w-full">
                  {draft.id ? 'Save Route Changes' : 'Save Route'}
                </Button>
              </form>
            </Card>
          ) : (
            <Card
              title={`Configured Routes (${routes.length})`}
              subtitle="Select a route to inspect stops, buses & enrolled members"
            >
              {routes.length === 0 ? (
                <EmptyState
                  icon={RouteIcon}
                  title="No routes created yet"
                  description="Create your first bus route with interactive stop placement."
                  action={
                    <Button onClick={startNewRoute}>
                      <Plus className="h-4 w-4" />
                      Create Route
                    </Button>
                  }
                />
              ) : (
                <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
                  {routes.map((route) => {
                    const isSelected = selectedRoute?.id === route.id;
                    const stat = routeStatsMap[route.id] || {
                      servingBuses: [],
                      members: [],
                      totalCapacity: 0,
                    };
                    return (
                      <div
                        key={route.id}
                        onClick={() => {
                          clearEasyPreview();
                          setSelectedRouteId(route.id);
                        }}
                        className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                          isSelected
                            ? 'border-[#2563EB] bg-blue-50/40 ring-2 ring-[#2563EB]/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#0F172A]">{route.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {route.origin} → {route.destination}
                            </p>
                          </div>
                          <StatusIndicator status={route.status || ROUTE_STATUS.ACTIVE} />
                        </div>

                        {/* Serving Buses & Member Count on Route */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                          {stat.servingBuses.length > 0 ? (
                            stat.servingBuses.map((b) => (
                              <span
                                key={b.id}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-[#2563EB]"
                              >
                                <Bus className="h-3 w-3" />
                                {b.busNumber}
                              </span>
                            ))
                          ) : (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                              No bus assigned
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMembersModalRoute(route);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB]"
                          >
                            <Users className="h-3 w-3" />
                            {stat.members.length}
                            {stat.totalCapacity > 0 ? ` / ${stat.totalCapacity}` : ''} members
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                          <span>
                            {route.orderedStops?.length || 0} stops • Departs{' '}
                            {route.departureTime || '—'}
                          </span>
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => startEditRoute(route)}
                              title="Edit route"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleToggleStatus(route)}
                              title="Toggle active status"
                            >
                              {route.status === ROUTE_STATUS.INACTIVE ? (
                                <Power className="h-3.5 w-3.5 text-[#16A34A]" />
                              ) : (
                                <PowerOff className="h-3.5 w-3.5 text-amber-600" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteRoute(route)}
                              title="Delete route"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Panel: Interactive Route Map */}
        <Card
          className="xl:col-span-7"
          title={
            previewCandidate
              ? `Previewing: ${previewCandidate.title}`
              : isEditing
              ? 'Interactive Stop Picker Map'
              : selectedRoute
              ? `Route Preview: ${selectedRoute.name}`
              : 'Campus Route Map'
          }
          subtitle={
            previewCandidate
              ? `${previewCandidate.distanceKm} km • ~${previewCandidate.durationMin} min (${previewCandidate.viaSummary})`
              : isEditing
              ? 'Click anywhere on the map to capture location name, coordinates, time & annual fee'
              : 'Showing ordered boarding stops along the road network to college campus'
          }
          action={
            (isEditing ? draft.stops.length > 0 : (selectedRoute?.orderedStops?.length || 0) > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {easyRoutes.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={clearEasyPreview}
                  >
                    <X className="h-3.5 w-3.5" />
                    Close Preview
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={easyRoutes.length > 0 ? 'secondary' : 'primary'}
                  loading={calculatingEasyRoutes}
                  onClick={handleCalculateEasyRoutes}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {easyRoutes.length > 0 ? 'Recalculate Options' : 'Find Easy Routes'}
                </Button>
              </div>
            )
          }
        >
          <Map
            key={
              easyRoutes.length > 0
                ? `easy-preview-${isEditing ? 'edit' : selectedRoute?.id || 'none'}`
                : isEditing
                ? 'route-picker-map'
                : `route-preview-${selectedRoute?.id || 'none'}`
            }
            heightClass="h-[520px]"
            center={mapCenter}
            zoom={13}
            autoFit={easyRoutes.length > 0 || (!isEditing && activeStops.length > 0)}
            stops={activeStops}
            polylines={polylines}
            college={collegeSettings}
            selectedPoint={selectedPoint}
            onMapClick={isEditing && easyRoutes.length === 0 ? handleMapClick : null}
            showSchematicBadge={polylines.length > 0}
          />

          {easyRoutes.length > 0 && (
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                    <Sparkles className="h-3.5 w-3.5 text-[#16A34A]" />
                    Calculated Easy Route Options ({easyRoutes.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Click any option card or colored path on the map to preview stop sequence &amp; travel roads, then select the route you want.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {easyRoutes.map((cand) => {
                  const isPreviewing = cand.id === previewRouteId;
                  return (
                    <div
                      key={cand.id}
                      onClick={() => setPreviewRouteId(cand.id)}
                      className={`cursor-pointer rounded-xl border p-3 text-xs transition-all ${
                        isPreviewing
                          ? 'border-[#2563EB] bg-blue-50/50 ring-2 ring-[#2563EB]/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-white shadow-xs"
                            style={{ backgroundColor: cand.color }}
                          />
                          <p className="truncate font-bold text-[#0F172A]">{cand.title}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {cand.badge}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="font-bold text-[#0F172A]">
                          {cand.distanceKm} km
                        </span>
                        <span>• ~{cand.durationMin} min</span>
                        {cand.savingsKm > 0 && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-[#16A34A]">
                            Saves {cand.savingsKm} km
                            {cand.savingsMin > 0 ? ` / ${cand.savingsMin}m` : ''}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        <strong>Path:</strong> {cand.viaSummary}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">
                        {cand.stops.map((s) => `${s.name} (${s.scheduledTime})`).join(' → ')} → Campus
                      </p>

                      <div
                        className="mt-2.5 flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          size="sm"
                          variant={isPreviewing ? 'secondary' : 'ghost'}
                          onClick={() => setPreviewRouteId(cand.id)}
                          className="flex-1"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {isPreviewing ? 'Previewing' : 'Preview'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={saving}
                          onClick={() => handleSelectEasyCandidate(cand)}
                          className="flex-1"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isEditing ? 'Select Route' : 'Select & Save'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Route Members & Buses Modal */}
      <Modal
        isOpen={Boolean(membersModalRoute)}
        onClose={() => setMembersModalRoute(null)}
        title={`Members on ${membersModalRoute?.name || ''}`}
        subtitle={`Serving Buses: ${
          modalStats?.servingBuses?.map((b) => b.busNumber).join(', ') || 'None'
        } • Total Riders: ${modalStats?.members?.length || 0}`}
        size="lg"
      >
        {!modalStats?.members?.length ? (
          <EmptyState
            icon={Users}
            title="No commuters assigned to this route yet"
            description="Students and faculty who select a bus on this route appear here."
          />
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const rows = modalStats.members.map((m) => {
                    const bus = modalStats.servingBuses.find((b) => b.id === m.busId) || null;
                    const stop =
                      membersModalRoute?.orderedStops?.find((sp) => sp.id === m.stopId) || null;
                    const annualFee =
                      m.annualFee !== undefined && m.annualFee !== null
                        ? Number(m.annualFee)
                        : Number(stop?.annualFee || 0);
                    const paidAmount = Math.max(0, Number(m.paidAmount || 0));
                    return {
                      ...m,
                      bus,
                      route: membersModalRoute,
                      stop,
                      resolvedAnnualFee: annualFee,
                      resolvedPaidAmount: paidAmount,
                      pendingAmount: Math.max(0, annualFee - paidAmount),
                    };
                  });
                  exportCommuterLogToExcel(
                    rows,
                    `catch-bus-route-${membersModalRoute?.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'members'}`
                  );
                  toast.success(`Downloaded Excel log sheet for ${membersModalRoute?.name}.`);
                }}
              >
                <Download className="h-3.5 w-3.5 text-[#16A34A]" />
                Download Route Excel (.xls)
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">ID / Roll</th>
                    <th className="px-4 py-2.5 font-semibold">Name</th>
                    <th className="px-4 py-2.5 font-semibold">Bus</th>
                    <th className="px-4 py-2.5 font-semibold">Boarding Stop</th>
                    <th className="px-4 py-2.5 font-semibold">Fee Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modalStats.members.map((m) => {
                    const bus = modalStats.servingBuses.find((b) => b.id === m.busId);
                    const stop = membersModalRoute?.orderedStops?.find(
                      (sp) => sp.id === m.stopId
                    );
                    return (
                      <tr key={m.uid}>
                        <td className="px-4 py-2.5 font-bold text-[#0F172A]">
                          {m.rollNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium">{m.name}</span>
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                            {m.passengerType === 'faculty' ? 'Faculty' : 'Student'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#2563EB]">
                          {bus?.busNumber || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {stop?.name || '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusIndicator
                            status={
                              m.feeStatus === 'paid'
                                ? 'active'
                                : m.feeStatus === 'partial'
                                ? 'DELAYED'
                                : 'BREAKDOWN'
                            }
                            label={m.feeStatus ? m.feeStatus.toUpperCase() : 'PENDING'}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
