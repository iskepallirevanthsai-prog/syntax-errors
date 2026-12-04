import { useMemo, useState } from 'react';
import { Bus, Check, Clock, LocateFixed, MapPin, Search, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, EmptyState } from '../../../components/shared';
import { calculateDistanceKm, formatDistance } from '../utils/calculateDistance';
import { formatCurrencyINR } from '../../../utils/formatters';
import { reverseGeocodeLocation } from '../../../utils/geocode';

export default function BoardingStopSelection({
  buses = [],
  routes = [],
  selectedBusId = '',
  selectedStopId = '',
  onSelectPair,
  saving = false,
  onSave,
}) {
  const [search, setSearch] = useState('');
  const [chosenLocationKey, setChosenLocationKey] = useState('');
  const [userCoords, setUserCoords] = useState(null);
  const [detectedPlace, setDetectedPlace] = useState('');
  const [locating, setLocating] = useState(false);

  // Build searchable locations across ALL active routes, linking any active buses serving each route
  const locationGroups = useMemo(() => {
    const groups = new Map();

    const busesByRouteId = new Map();
    buses.forEach((bus) => {
      if (!bus.routeId) return;
      if (!busesByRouteId.has(bus.routeId)) {
        busesByRouteId.set(bus.routeId, []);
      }
      busesByRouteId.get(bus.routeId).push(bus);
    });

    routes.forEach((route) => {
      if (!route?.orderedStops?.length) return;
      const servingBuses = busesByRouteId.get(route.id) || [];

      route.orderedStops.forEach((stop) => {
        const key = String(stop.name || '').trim().toLowerCase();
        if (!key) return;

        if (!groups.has(key)) {
          groups.set(key, {
            key,
            name: stop.name.trim(),
            latitude: Number(stop.latitude),
            longitude: Number(stop.longitude),
            options: [],
            pendingRoutes: [],
          });
        }

        const entry = groups.get(key);
        if (servingBuses.length > 0) {
          servingBuses.forEach((bus) => {
            entry.options.push({ bus, route, stop });
          });
        } else {
          entry.pendingRoutes.push({ route, stop });
        }
      });
    });

    const list = Array.from(groups.values()).map((grp) => {
      const distanceKm = userCoords
        ? calculateDistanceKm(
          userCoords.lat,
          userCoords.lng,
          grp.latitude,
          grp.longitude
        )
        : null;
      return { ...grp, distanceKm };
    });

    if (userCoords) {
      list.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    return list;
  }, [buses, routes, userCoords]);

  const nearestRecommendation = useMemo(() => {
    if (!userCoords || locationGroups.length === 0) return null;
    return locationGroups.find((g) => g.options.length > 0) || locationGroups[0];
  }, [userCoords, locationGroups]);

  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locationGroups;
    return locationGroups.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.options.some(
          (opt) =>
            String(opt.bus.busNumber || '').toLowerCase().includes(q) ||
            String(opt.route.name || '').toLowerCase().includes(q)
        ) ||
        loc.pendingRoutes.some((pr) =>
          String(pr.route.name || '').toLowerCase().includes(q)
        )
    );
  }, [locationGroups, search]);

  const activeGroup = useMemo(() => {
    if (chosenLocationKey) {
      return locationGroups.find((g) => g.key === chosenLocationKey) || null;
    }
    if (selectedStopId) {
      return (
        locationGroups.find(
          (g) =>
            g.options.some((o) => o.stop.id === selectedStopId) ||
            g.pendingRoutes.some((p) => p.stop.id === selectedStopId)
        ) || null
      );
    }
    return null;
  }, [chosenLocationKey, selectedStopId, locationGroups]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserCoords(coords);
        setLocating(false);

        // Compute nearest stop immediately without waiting for network reverse-geocode
        const busesByRouteId = new Map();
        buses.forEach((bus) => {
          if (!bus.routeId) return;
          if (!busesByRouteId.has(bus.routeId)) {
            busesByRouteId.set(bus.routeId, []);
          }
          busesByRouteId.get(bus.routeId).push(bus);
        });

        let closest = null;
        let closestDist = Infinity;

        routes.forEach((route) => {
          if (!route?.orderedStops?.length) return;
          const servingBuses = busesByRouteId.get(route.id) || [];
          route.orderedStops.forEach((stop) => {
            const dist = calculateDistanceKm(
              coords.lat,
              coords.lng,
              stop.latitude,
              stop.longitude
            );
            if (dist !== null && dist < closestDist) {
              closestDist = dist;
              closest = {
                key: String(stop.name || '').trim().toLowerCase(),
                busId: servingBuses[0]?.id || '',
                stopId: servingBuses[0] ? stop.id : '',
                stopName: stop.name,
                busNumber: servingBuses[0]?.busNumber || null,
              };
            }
          });
        });

        if (closest) {
          setChosenLocationKey(closest.key);
          onSelectPair(closest.busId, closest.stopId);
          toast.success(
            closest.busNumber
              ? `Nearest stop: "${closest.stopName}" (${formatDistance(closestDist)}) — Bus ${closest.busNumber}`
              : `Nearest stop: "${closest.stopName}" (${formatDistance(closestDist)}). Bus assignment pending.`
          );
        } else {
          toast('Location detected, but no route stops are configured yet.');
        }

        // Resolve friendly place name in background
        reverseGeocodeLocation(coords.lat, coords.lng).then(({ name }) => {
          if (name) setDetectedPlace(name);
        });
      },
      (err) => {
        setLocating(false);
        toast.error(`Unable to detect location: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  if (locationGroups.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="No boarding locations configured yet"
        description="Once the administrator creates routes with stops in Route Management, they appear here automatically in real time."
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* GPS Auto-Suggestion Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            Smart Bus &amp; Route Suggestion
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {userCoords
              ? `GPS active${detectedPlace ? ` near "${detectedPlace}"` : ''} (${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)}). Stops sorted nearest first.`
              : 'Allow GPS access to automatically detect your nearest stop and suggest matching buses.'}
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="primary"
          onClick={handleDetectLocation}
          loading={locating}
          className="shrink-0"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {userCoords ? 'Refresh My GPS' : 'Detect My Location'}
        </Button>
      </div>

      {nearestRecommendation && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
          <p className="font-semibold text-[#16A34A]">
            Recommended Nearest Stop: {nearestRecommendation.name} (
            {formatDistance(nearestRecommendation.distanceKm)} away)
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-900">
            {nearestRecommendation.options.length > 0
              ? `Suggested Buses: ${nearestRecommendation.options
                .map(
                  (o) =>
                    `${o.bus.busNumber} (${o.route.name} • ${o.stop.scheduledTime || o.bus.departureTime || '—'
                    })`
                )
                .join('  |  ')}`
              : 'Route configured, awaiting Admin bus assignment.'}
          </p>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your boarding stop, area, or route..."
          className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
        />
      </div>

      {/* Step 1: Pick Stop Location */}
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          1. Choose Boarding Location ({filteredLocations.length})
        </p>
        <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {filteredLocations.map((loc) => {
            const isSelected = activeGroup?.key === loc.key;
            return (
              <button
                key={loc.key}
                type="button"
                onClick={() => {
                  setChosenLocationKey(loc.key);
                  if (loc.options.length === 1) {
                    const only = loc.options[0];
                    onSelectPair(only.bus.id, only.stop.id);
                  } else {
                    onSelectPair('', '');
                  }
                }}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all ${isSelected
                  ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {loc.name}
                    </p>
                    {loc.distanceKm !== null && (
                      <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#16A34A]">
                        {formatDistance(loc.distanceKm)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {loc.options.length > 0
                      ? `${loc.options.length} ${loc.options.length === 1 ? 'bus serves' : 'buses serve'
                      } this stop`
                      : `On route (${loc.pendingRoutes[0]?.route?.name}) — bus pending`}
                  </p>
                </div>
                <MapPin
                  className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[#2563EB]' : 'text-slate-400'
                    }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Suggested Buses Serving Selected Location */}
      {activeGroup && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-semibold text-[#0F172A]">
            2. Suggested Buses Serving &ldquo;{activeGroup.name}&rdquo;
          </p>

          {activeGroup.options.length === 0 ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Route{' '}
              <strong>
                {activeGroup.pendingRoutes.map((p) => p.route.name).join(', ')}
              </strong>{' '}
              includes this stop, but an active bus has not been assigned to this route in
              Admin → Bus Management yet.
            </p>
          ) : (
            <div className="space-y-2">
              {activeGroup.options.map(({ bus, route, stop }) => {
                const isChosen =
                  selectedBusId === bus.id && selectedStopId === stop.id;
                return (
                  <button
                    key={`${bus.id}-${stop.id}`}
                    type="button"
                    onClick={() => onSelectPair(bus.id, stop.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${isChosen
                      ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/25'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2 py-0.5 text-xs font-bold text-white">
                          <Bus className="h-3 w-3" />
                          {bus.busNumber}
                        </span>
                        <span className="truncate text-xs font-semibold text-[#0F172A]">
                          {route.name}
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                          <Clock className="h-3 w-3" />
                          Pickup: {stop.scheduledTime || bus.departureTime || '—'}
                        </span>
                        {Number(stop.annualFee) > 0 && (
                          <>
                            <span>•</span>
                            <span className="font-semibold text-[#0F172A]">
                              Annual Fee: {formatCurrencyINR(stop.annualFee)}
                            </span>
                          </>
                        )}
                        <span>•</span>
                        <span className="truncate">
                          {route.origin} → {route.destination}
                        </span>
                      </p>
                    </div>

                    {isChosen && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white">
                        <Check className="h-3.5 w-3.5" />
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
        onClick={onSave}
        loading={saving}
        disabled={!selectedBusId || !selectedStopId}
        className="w-full"
        size="lg"
      >
        Confirm Boarding Stop &amp; Bus
      </Button>
    </div>
  );
}
