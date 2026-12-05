import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Clock,
  Megaphone,
  Navigation,
  PowerOff,
  UserCheck,
  Users,
} from 'lucide-react';
import { Button, Card, EmptyState, Map, Skeleton, StatusIndicator } from '../../components/shared';
import { formatRelativeTime, getLiveFreshness } from '../../utils/formatters';

function StatCard({ title, value, icon: Icon, tone = 'blue', subtitle }) {
  const tones = {
    blue: 'glass-icon-3d-blue',
    green: 'glass-icon-3d-green',
    amber: 'glass-icon-3d-amber',
    red: 'glass-icon-3d-red',
    slate: 'glass-icon-3d-slate',
    indigo: 'glass-icon-3d-indigo',
  };

  return (
    <div className="rounded-2xl border border-white/80 bg-white/90 p-4 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{title}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A]">{value}</p>
          {subtitle && <p className="mt-1 text-[11px] text-slate-400">{subtitle}</p>}
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default function OverviewSection({
  stats,
  buses,
  drivers,
  routes,
  liveBuses,
  notifications,
  trips,
  collegeSettings,
  loading,
  onNavigate,
}) {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const driverMap = Object.fromEntries(drivers.map((d) => [d.uid, d]));
  const routeMap = Object.fromEntries(routes.map((r) => [r.id, r]));

  const mapBuses = buses
    .map((bus) => {
      const live = liveBuses[bus.id];
      if (!live || !Number.isFinite(Number(live.latitude)) || !Number.isFinite(Number(live.longitude))) {
        return null;
      }
      const driver = driverMap[bus.driverId];
      const route = routeMap[bus.routeId];
      const freshness = getLiveFreshness(live.lastUpdated);

      return {
        busId: bus.id,
        busNumber: bus.busNumber,
        latitude: Number(live.latitude),
        longitude: Number(live.longitude),
        freshness,
        tripStatus: live.status,
        popupContent: (
          <div className="min-w-[180px] space-y-1 text-xs">
            <p className="font-bold text-[#0F172A]">Bus {bus.busNumber}</p>
            <p className="text-slate-600">Driver: {driver?.name || 'Unassigned'}</p>
            <p className="text-slate-600">Route: {route?.name || 'No route'}</p>
            <p className="text-slate-500">Status: {live.status || 'UNKNOWN'}</p>
            <p className="text-slate-400">Updated {formatRelativeTime(live.lastUpdated)}</p>
          </div>
        ),
      };
    })
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* 8 Required Real-time KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Buses" value={stats.totalBuses} icon={Bus} tone="blue" subtitle="Registered fleet vehicles" />
        <StatCard title="Active Buses" value={stats.activeBuses} icon={Navigation} tone="green" subtitle="Live on route right now" />
        <StatCard title="Delayed Buses" value={stats.delayedBuses} icon={AlertTriangle} tone="amber" subtitle="Delayed or breakdown alerts" />
        <StatCard title="Inactive Buses" value={stats.inactiveBuses} icon={PowerOff} tone="slate" subtitle="Offline or maintenance" />
        <StatCard title="Registered Drivers" value={stats.registeredDrivers} icon={UserCheck} tone="indigo" subtitle="Authorized driver accounts" />
        <StatCard title="Registered Students" value={stats.registeredStudents} icon={Users} tone="blue" subtitle={`Coming Morning: ${stats.todayComing || 0} • Tomorrow: ${stats.tomorrowComing || 0}`} />
        <StatCard title="Completed Trips" value={stats.completedTrips} icon={CheckCircle2} tone="green" subtitle="Total logged completions" />
        <StatCard title="Students Waiting at Stops" value={stats.waitingStudents} icon={Clock} tone="amber" subtitle="Active boarding requests" />
      </div>

      {/* Live Map + Recent Notifications */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Live Campus Fleet Snapshot"
          subtitle="Real-time vehicle positions across active college routes"
          action={
            <Button size="sm" variant="secondary" onClick={() => onNavigate('live-fleet')}>
              Open Full Fleet Map
            </Button>
          }
        >
          <Map
            heightClass="h-[360px]"
            buses={mapBuses}
            college={collegeSettings}
            autoFit={mapBuses.length > 0}
            center={[collegeSettings.latitude, collegeSettings.longitude]}
          />
        </Card>

        <Card
          title="Recent Announcements"
          subtitle="Latest global & bus-specific dispatches"
          action={
            <Button size="sm" variant="ghost" onClick={() => onNavigate('announcements')}>
              Send Alert
            </Button>
          }
        >
          {notifications.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements yet"
              description="Broadcast schedule updates, delays, or emergency alerts to drivers and students."
            />
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusIndicator status={item.type} />
                    <span className="text-[11px] text-slate-400">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#0F172A]">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{item.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Trips Summary */}
      <Card
        title="Recent Trip Activity"
        subtitle="Latest trips recorded by drivers"
        action={
          <Button size="sm" variant="ghost" onClick={() => onNavigate('trips')}>
            View All Trips
          </Button>
        }
        noPadding
      >
        {trips.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Bus}
              title="No trips recorded yet"
              description="Once drivers start a trip from the Driver Dashboard, live and completed trips appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Bus</th>
                  <th className="px-5 py-3 font-semibold">Driver</th>
                  <th className="px-5 py-3 font-semibold">Route</th>
                  <th className="px-5 py-3 font-semibold">Started</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trips.slice(0, 5).map((trip) => {
                  const bus = buses.find((b) => b.id === trip.busId);
                  const driver = driverMap[trip.driverId];
                  const route = routeMap[trip.routeId];
                  return (
                    <tr key={`${trip.busId}-${trip.id}`} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3 font-semibold text-[#0F172A]">
                        {bus?.busNumber || trip.busId}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {driver?.name || trip.driverId}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {route?.name || trip.routeId}
                      </td>
                      <td className="px-5 py-3 text-slate-500">
                        {formatRelativeTime(trip.startedAt)}
                      </td>
                      <td className="px-5 py-3">
                        <StatusIndicator status={trip.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

