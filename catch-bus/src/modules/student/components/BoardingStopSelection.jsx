import { useMemo, useState } from 'react';
import { Bus, Check, Clock, MapPin, Search } from 'lucide-react';
import { Button, EmptyState } from '../../../components/shared';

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

  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  // Build searchable locations grouped by stop name, tracking every active bus serving each stop
  const locationGroups = useMemo(() => {
    const groups = new Map();

    buses.forEach((bus) => {
      const route = routeMap[bus.routeId];
      if (!route?.orderedStops?.length) return;

      route.orderedStops.forEach((stop) => {
        const key = String(stop.name || '').trim().toLowerCase();
        if (!key) return;

        if (!groups.has(key)) {
          groups.set(key, {
            key,
            name: stop.name.trim(),
            options: [],
          });
        }

        groups.get(key).options.push({
          bus,
          route,
          stop,
        });
      });
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [buses, routeMap]);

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
        )
    );
  }, [locationGroups, search]);

  const activeGroup = useMemo(() => {
    if (chosenLocationKey) {
      return locationGroups.find((g) => g.key === chosenLocationKey) || null;
    }
    if (selectedStopId) {
      return (
        locationGroups.find((g) =>
          g.options.some((o) => o.stop.id === selectedStopId)
        ) || null
      );
    }
    return null;
  }, [chosenLocationKey, selectedStopId, locationGroups]);

  if (locationGroups.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="No active boarding stops available"
        description="Once the administrator configures routes and assigns active buses, boarding locations will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your boarding stop or area..."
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
                  // Auto-select if only 1 bus serves this stop; clear stale pair otherwise
                  if (loc.options.length === 1) {
                    const only = loc.options[0];
                    onSelectPair(only.bus.id, only.stop.id);
                  } else {
                    onSelectPair('', '');
                  }
                }}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">
                    {loc.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {loc.options.length}{' '}
                    {loc.options.length === 1 ? 'bus serves' : 'buses serve'} this stop
                  </p>
                </div>
                <MapPin
                  className={`h-4 w-4 shrink-0 ${
                    isSelected ? 'text-[#2563EB]' : 'text-slate-400'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Choose Serving Bus */}
      {activeGroup && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-semibold text-[#0F172A]">
            2. Select Bus Serving &ldquo;{activeGroup.name}&rdquo;
          </p>
          <div className="space-y-2">
            {activeGroup.options.map(({ bus, route, stop }) => {
              const isChosen =
                selectedBusId === bus.id && selectedStopId === stop.id;
              return (
                <button
                  key={`${bus.id}-${stop.id}`}
                  type="button"
                  onClick={() => onSelectPair(bus.id, stop.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                    isChosen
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
                    <p className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                        <Clock className="h-3 w-3" />
                        Pickup: {stop.scheduledTime || bus.departureTime || '—'}
                      </span>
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

