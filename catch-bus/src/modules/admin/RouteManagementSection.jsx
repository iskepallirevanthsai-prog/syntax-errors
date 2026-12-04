import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Edit2,
  Info,
  MapPin,
  Plus,
  Power,
  PowerOff,
  Route as RouteIcon,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Map,
  StatusIndicator,
} from '../../components/shared';
import { deleteRoute, saveRoute, toggleRouteStatus } from '../../services/routeService';
import { ROUTE_STATUS } from '../../utils/constants';
import {
  addMinutesToTime,
  computeStopTimesFromOrigin,
  estimateHopMinutes,
  slugifyId,
} from '../../utils/formatters';
import { reverseGeocodeLocation } from '../../utils/geocode';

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

export default function RouteManagementSection({ routes, buses = [], collegeSettings }) {
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(() => createEmptyDraft(collegeSettings));
  const [stopDraft, setStopDraft] = useState({
    name: '',
    scheduledTime: '07:30',
    latitude: '',
    longitude: '',
  });
  const [resolvingStop, setResolvingStop] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId]
  );

  const startNewRoute = () => {
    setDraft(createEmptyDraft(collegeSettings));
    setStopDraft({ name: '', scheduledTime: '07:30', latitude: '', longitude: '' });
    setIsEditing(true);
  };

  const startEditRoute = (route) => {
    setDraft({
      id: route.id,
      name: route.name || '',
      origin: route.origin || '',
      departureTime: route.departureTime || '07:15',
      destination: collegeSettings?.name || route.destination || 'Main College Campus',
      status: route.status || ROUTE_STATUS.ACTIVE,
      stops: (route.orderedStops || []).map((s) => ({ ...s })),
    });
    setStopDraft({ name: '', scheduledTime: '07:30', latitude: '', longitude: '' });
    setIsEditing(true);
  };

  const handleMapClick = async ({ lat, lng }) => {
    if (!isEditing) return;

    // Auto-calculate estimated pickup time from origin / previous stop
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

    setStopDraft((prev) => ({
      ...prev,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
      scheduledTime: suggestedTime,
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
      toast.success(`Captured "${resolvedName}" (${suggestedTime} est.)`);
    } else {
      toast.success(`Map coordinates captured (${suggestedTime} est.)`);
    }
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

    const newStop = {
      id: slugifyId('stop', stopDraft.name),
      name: stopDraft.name.trim(),
      latitude: lat,
      longitude: lng,
      scheduledTime: computedTime,
      order: draft.stops.length + 1,
    };

    const nextStops = [...draft.stops, newStop];
    const nextPreviewTime = addMinutesToTime(computedTime, 5);

    setDraft((prev) => ({
      ...prev,
      stops: nextStops,
    }));
    setStopDraft({
      name: '',
      scheduledTime: nextPreviewTime,
      latitude: '',
      longitude: '',
    });
  };

  const moveStop = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= draft.stops.length) return;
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
    setDraft((prev) => ({
      ...prev,
      stops: computeStopTimesFromOrigin(
        prev.departureTime,
        prev.stops.filter((_, idx) => idx !== index)
      ),
    }));
  };

  const handleRecalculateTimes = () => {
    setDraft((prev) => ({
      ...prev,
      stops: computeStopTimesFromOrigin(prev.departureTime, prev.stops),
    }));
    toast.success('Stop pickup times recalculated from origin departure.');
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
      const savedId = await saveRoute(draft.id, draft, collegeSettings);
      toast.success(`Route "${draft.name}" saved.`);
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

  const activeStops = isEditing ? draft.stops : selectedRoute?.orderedStops || [];

  const polylines = useMemo(() => {
    if (activeStops.length === 0) return [];
    const pts = activeStops.map((s) => [Number(s.latitude), Number(s.longitude)]);
    if (
      collegeSettings &&
      Number.isFinite(Number(collegeSettings.latitude)) &&
      Number.isFinite(Number(collegeSettings.longitude))
    ) {
      pts.push([Number(collegeSettings.latitude), Number(collegeSettings.longitude)]);
    }
    return pts.length >= 2
      ? [
          {
            id: 'schematic-route',
            positions: pts,
            color: '#2563EB',
            dashed: true,
          },
        ]
      : [];
  }, [activeStops, collegeSettings]);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Info className="h-4 w-4 text-[#2563EB]" />
          <span>
            Morning routes terminate automatically at{' '}
            <strong className="text-[#0F172A]">
              {collegeSettings?.name || 'Main College Campus'}
            </strong>
            . Map polylines visualize schematic stop-to-stop paths, not road routing.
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
              subtitle="Click anywhere on the map to pick coordinates for each stop"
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
                      Departure Time
                    </label>
                    <input
                      type="time"
                      required
                      value={draft.departureTime}
                      onChange={(e) => {
                        const nextDep = e.target.value;
                        setDraft((p) => ({
                          ...p,
                          departureTime: nextDep,
                          stops: computeStopTimesFromOrigin(nextDep, p.stops),
                        }));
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

                {/* Add Intermediate Stop Box */}
                <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                      <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                      Add Stop (Click map to auto-fill name &amp; coords)
                    </p>
                    {resolvingStop && (
                      <span className="text-[11px] font-medium text-[#2563EB]">
                        Looking up location...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={stopDraft.name}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder="Stop name"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                    <input
                      type="time"
                      value={stopDraft.scheduledTime}
                      onChange={(e) =>
                        setStopDraft((p) => ({ ...p, scheduledTime: e.target.value }))
                      }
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

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleAddStop}
                    className="w-full"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Stop to Sequence
                  </Button>
                </div>

                {/* Ordered Stop Sequence */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Ordered Stops ({draft.stops.length})
                    </p>
                    {draft.stops.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRecalculateTimes}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                      >
                        <Clock className="h-3 w-3" />
                        Auto-calculate from {draft.departureTime}
                      </button>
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
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#0F172A]">
                              #{idx + 1} {stop.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {stop.scheduledTime} • {Number(stop.latitude).toFixed(4)},{' '}
                              {Number(stop.longitude).toFixed(4)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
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
              subtitle="Select a route to preview its stops on the map"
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
                    return (
                      <div
                        key={route.id}
                        onClick={() => setSelectedRouteId(route.id)}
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
            isEditing
              ? 'Interactive Stop Picker Map'
              : selectedRoute
              ? `Route Preview: ${selectedRoute.name}`
              : 'Campus Route Map'
          }
          subtitle={
            isEditing
              ? 'Click anywhere on the map to capture latitude/longitude for the next stop'
              : 'Showing ordered boarding stops and schematic termination at college campus'
          }
        >
          <Map
            heightClass="h-[560px]"
            center={[collegeSettings.latitude, collegeSettings.longitude]}
            zoom={13}
            autoFit={!isEditing && activeStops.length > 0}
            stops={activeStops}
            polylines={polylines}
            college={collegeSettings}
            selectedPoint={selectedPoint}
            onMapClick={isEditing ? handleMapClick : null}
            showSchematicBadge={polylines.length > 0}
          />
        </Card>
      </div>
    </div>
  );
}

