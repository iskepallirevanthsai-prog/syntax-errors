import { useMemo, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, EmptyState, StatusIndicator } from '../../components/shared';
import { deleteTripRecord } from '../../services/fleetService';
import { TRIP_STATUS, TRIP_STATUS_LABELS } from '../../utils/constants';
import { formatDateTime, formatDuration } from '../../utils/formatters';

export default function TripHistorySection({ trips, buses, drivers, routes }) {
  const [busFilter, setBusFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const busMap = useMemo(
    () => Object.fromEntries(buses.map((b) => [b.id, b])),
    [buses]
  );
  const driverMap = useMemo(
    () => Object.fromEntries(drivers.map((d) => [d.uid, d])),
    [drivers]
  );
  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (busFilter !== 'all' && t.busId !== busFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [trips, busFilter, statusFilter]);

  const handleDeleteTrip = async (trip) => {
    if (!window.confirm(`Delete trip record ${trip.id}?`)) return;
    try {
      await deleteTripRecord(trip.busId, trip.id);
      toast.success('Trip record deleted.');
    } catch (err) {
      toast.error(err?.message || 'Failed to delete trip record.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={busFilter}
          onChange={(e) => setBusFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
        >
          <option value="all">All Buses</option>
          {buses.map((b) => (
            <option key={b.id} value={b.id}>
              Bus {b.busNumber}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
        >
          <option value="all">All Trip Statuses</option>
          {Object.values(TRIP_STATUS).map((st) => (
            <option key={st} value={st}>
              {TRIP_STATUS_LABELS[st] || st}
            </option>
          ))}
        </select>
      </div>

      <Card noPadding>
        {filteredTrips.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={History}
              title="No trips match the selected filters"
              description="Trips started or completed by drivers will appear here in real time."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Trip ID</th>
                  <th className="px-5 py-3.5 font-semibold">Bus</th>
                  <th className="px-5 py-3.5 font-semibold">Driver</th>
                  <th className="px-5 py-3.5 font-semibold">Route</th>
                  <th className="px-5 py-3.5 font-semibold">Started At</th>
                  <th className="px-5 py-3.5 font-semibold">Ended At</th>
                  <th className="px-5 py-3.5 font-semibold">Duration</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTrips.map((trip) => {
                  const bus = busMap[trip.busId];
                  const driver = driverMap[trip.driverId];
                  const route = routeMap[trip.routeId];
                  return (
                    <tr key={`${trip.busId}-${trip.id}`} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500">
                        {trip.id}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#0F172A]">
                        {bus?.busNumber || trip.busId}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {driver?.name || trip.driverId}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {route?.name || trip.routeId}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {formatDateTime(trip.startedAt)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500">
                        {trip.endedAt ? formatDateTime(trip.endedAt) : 'In progress'}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {formatDuration(trip.startedAt, trip.endedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusIndicator status={trip.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteTrip(trip)}
                          title="Delete trip record"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                        </Button>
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

