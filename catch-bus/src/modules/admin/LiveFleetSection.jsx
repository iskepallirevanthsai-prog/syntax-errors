import { useEffect, useMemo, useState } from 'react';
import { Navigation, Radio, Gauge, Crosshair } from 'lucide-react';
import { Card, EmptyState, Map, StatusIndicator } from '../../components/shared';
import { useRoadRoute } from '../../hooks/useRoadRoute';
import { formatDateTime, formatRelativeTime, getLiveFreshness } from '../../utils/formatters';

export default function LiveFleetSection({
  buses,
  drivers,
  routes,
  liveBuses,
  collegeSettings,
}) {
  const [selectedBusId, setSelectedBusId] = useState(null);
  const [freshnessFilter, setFreshnessFilter] = useState('all');
  const [, setTick] = useState(0);

  // Refresh live/stale/offline indicators every 5 seconds
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  const driverMap = useMemo(
    () => Object.fromEntries(drivers.map((d) => [d.uid, d])),
    [drivers]
  );
  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  const fleetEntries = useMemo(() => {
    return buses.map((bus) => {
      const live = liveBuses[bus.id] || null;
      const freshness = getLiveFreshness(live?.lastUpdated);
      const driver = driverMap[bus.driverId] || null;
      const route = routeMap[bus.routeId] || null;
      return {
        bus,
        live,
        freshness,
        driver,
        route,
      };
    });
  }, [buses, liveBuses, driverMap, routeMap]);

  const filteredEntries = useMemo(() => {
    if (freshnessFilter === 'all') return fleetEntries;
    return fleetEntries.filter((entry) => entry.freshness === freshnessFilter);
  }, [fleetEntries, freshnessFilter]);

  const mapBuses = useMemo(() => {
    return filteredEntries
      .filter(
        ({ live }) =>
          live &&
          Number.isFinite(Number(live.latitude)) &&
          Number.isFinite(Number(live.longitude))
      )
      .map(({ bus, live, freshness, driver, route }) => ({
        busId: bus.id,
        busNumber: bus.busNumber,
        latitude: Number(live.latitude),
        longitude: Number(live.longitude),
        freshness,
        tripStatus: live.status,
        heading: Number(live.heading || 0),
        popupContent: (
          <div className="min-w-[210px] space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A]">Bus {bus.busNumber}</span>
              <StatusIndicator status={freshness} />
            </div>
            <p className="text-slate-600">
              <strong>Driver:</strong> {driver?.name || 'Unassigned'}
            </p>
            <p className="text-slate-600">
              <strong>Route:</strong> {route?.name || 'No route'}
            </p>
            <p className="text-slate-600">
              <strong>Trip Status:</strong> {live.status || 'NOT_STARTED'}
            </p>
            <p className="text-slate-600">
              <strong>Speed:</strong> {Math.round(live.speedKmh || 0)} km/h •{' '}
              <strong>Accuracy:</strong> ±{Math.round(live.accuracy || 0)}m
            </p>
            <p className="text-slate-500">
              <strong>Mode:</strong> {live.trackingMode || 'LIVE_GPS'}
            </p>
            <p className="text-[11px] text-slate-400">
              Updated {formatRelativeTime(live.lastUpdated)} ({formatDateTime(live.lastUpdated)})
            </p>
          </div>
        ),
      }));
  }, [filteredEntries]);

  const selectedEntry = fleetEntries.find((e) => e.bus.id === selectedBusId) || null;
  const selectedWaypoints = useMemo(() => {
    const stops = selectedEntry?.route?.orderedStops || [];
    if (stops.length === 0) return [];
    const pts = stops.map((s) => ({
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
  }, [selectedEntry, collegeSettings]);

  const roadRoute = useRoadRoute(selectedWaypoints);

  const selectedRoutePolylines = useMemo(() => {
    if (roadRoute.positions.length < 2) return [];
    return [
      {
        id: selectedEntry?.route?.id || 'selected-fleet-route',
        positions: roadRoute.positions,
        color: '#2563EB',
        dashed: !roadRoute.isRoadRouted,
        isRoadRouted: roadRoute.isRoadRouted,
      },
    ];
  }, [roadRoute.positions, roadRoute.isRoadRouted, selectedEntry?.route?.id]);

  const mapCenter =
    selectedEntry?.live &&
    Number.isFinite(Number(selectedEntry.live.latitude)) &&
    Number.isFinite(Number(selectedEntry.live.longitude))
      ? [Number(selectedEntry.live.latitude), Number(selectedEntry.live.longitude)]
      : [collegeSettings.latitude, collegeSettings.longitude];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      {/* Interactive Fleet Map */}
      <Card
        className="xl:col-span-2"
        title="All Active Buses — Live Map"
        subtitle="Real-time GPS & simulation telemetry via OpenStreetMap"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {['all', 'live', 'stale', 'offline'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFreshnessFilter(f)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  freshnessFilter === f
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        }
      >
        <Map
          heightClass="h-[540px]"
          center={mapCenter}
          zoom={selectedEntry?.live ? 16 : 13}
          autoFit={!selectedEntry && mapBuses.length > 0}
          buses={mapBuses}
          stops={(selectedEntry?.route?.orderedStops || []).map((s, idx) => ({
            ...s,
            isCompleted: Boolean(
              selectedEntry?.live?.completedStopIds?.[s.id] ||
                (selectedEntry?.live && idx < Number(selectedEntry.live.currentStopIndex ?? -1))
            ),
          }))}
          polylines={selectedRoutePolylines}
          college={collegeSettings}
          showSchematicBadge={selectedRoutePolylines.length > 0}
        />
      </Card>

      {/* Fleet Telemetry List */}
      <Card
        title={`Fleet Telemetry (${filteredEntries.length})`}
        subtitle="Click a bus to inspect route stops and center map"
      >
        {filteredEntries.length === 0 ? (
          <EmptyState
            icon={Navigation}
            title="No matching buses"
            description="Add buses in Bus Management or adjust the freshness filter."
          />
        ) : (
          <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
            {filteredEntries.map(({ bus, live, freshness, driver, route }) => {
              const isSelected = selectedBusId === bus.id;
              return (
                <button
                  key={bus.id}
                  type="button"
                  onClick={() => setSelectedBusId(isSelected ? null : bus.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                    isSelected
                      ? 'border-[#2563EB] bg-blue-50/50 ring-2 ring-[#2563EB]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">
                      Bus {bus.busNumber}
                    </span>
                    <StatusIndicator status={freshness} />
                  </div>

                  <p className="mt-1 text-xs text-slate-600">
                    Driver: <span className="font-medium">{driver?.name || 'Unassigned'}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Route: {route?.name || 'No route assigned'}
                  </p>

                  {live ? (
                    <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusIndicator status={live.status || 'NOT_STARTED'} />
                        {live.trackingMode && <StatusIndicator status={live.trackingMode} />}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3 w-3" />
                          {Math.round(live.speedKmh || 0)} km/h
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Crosshair className="h-3 w-3" />
                          ±{Math.round(live.accuracy || 0)}m GPS
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Radio className="h-3 w-3" />
                          {formatRelativeTime(live.lastUpdated)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-slate-400">
                      No telemetry received yet.
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

