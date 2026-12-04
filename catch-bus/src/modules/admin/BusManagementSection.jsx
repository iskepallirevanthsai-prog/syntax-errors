import { useMemo, useState } from 'react';
import { Bus, Edit2, Plus, Power, PowerOff, Search, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  StatusIndicator,
} from '../../components/shared';
import {
  createBus,
  deactivateBus,
  deleteBus,
  reactivateBus,
  updateBus,
} from '../../services/busService';
import { BUS_STATUS, USER_STATUS } from '../../utils/constants';
import { formatRelativeTime, getLiveFreshness } from '../../utils/formatters';

const INITIAL_FORM = {
  busNumber: '',
  registrationNumber: '',
  driverId: '',
  routeId: '',
  capacity: 40,
  status: BUS_STATUS.ACTIVE,
  departureTime: '07:30',
};

export default function BusManagementSection({
  buses,
  drivers,
  routes,
  students,
  liveBuses,
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBus, setEditingBus] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [studentsModalBus, setStudentsModalBus] = useState(null);

  const driverMap = useMemo(
    () => Object.fromEntries(drivers.map((d) => [d.uid, d])),
    [drivers]
  );
  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  const filteredBuses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buses;
    return buses.filter((b) => {
      const driverName = driverMap[b.driverId]?.name || '';
      const routeName = routeMap[b.routeId]?.name || '';
      return (
        String(b.busNumber || '').toLowerCase().includes(q) ||
        String(b.registrationNumber || '').toLowerCase().includes(q) ||
        driverName.toLowerCase().includes(q) ||
        routeName.toLowerCase().includes(q)
      );
    });
  }, [buses, search, driverMap, routeMap]);

  // Drivers eligible for assignment (active drivers not already driving a different active bus)
  const availableDrivers = useMemo(() => {
    return drivers.filter((driver) => {
      if (driver.status !== USER_STATUS.ACTIVE) return false;
      const conflict = buses.find(
        (b) =>
          b.id !== editingBus?.id &&
          b.driverId === driver.uid &&
          b.status === BUS_STATUS.ACTIVE
      );
      return !conflict || driver.uid === editingBus?.driverId;
    });
  }, [drivers, buses, editingBus]);

  const openAddModal = () => {
    setEditingBus(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEditModal = (bus) => {
    setEditingBus(bus);
    setForm({
      busNumber: bus.busNumber || '',
      registrationNumber: bus.registrationNumber || '',
      driverId: bus.driverId || '',
      routeId: bus.routeId || '',
      capacity: bus.capacity || 40,
      status: bus.status || BUS_STATUS.ACTIVE,
      departureTime: bus.departureTime || '07:30',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        driverId: form.driverId || null,
        routeId: form.routeId || null,
      };
      if (editingBus) {
        await updateBus(editingBus.id, payload, editingBus, buses);
        toast.success(`Bus ${form.busNumber.toUpperCase()} updated.`);
      } else {
        await createBus(payload, buses);
        toast.success(`Bus ${form.busNumber.toUpperCase()} added to fleet.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Unable to save bus.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (bus) => {
    try {
      if (bus.status === BUS_STATUS.ACTIVE) {
        await deactivateBus(bus);
        toast.success(`Bus ${bus.busNumber} deactivated and driver unassigned.`);
      } else {
        await reactivateBus(bus.id);
        toast.success(`Bus ${bus.busNumber} reactivated.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to update bus status.');
    }
  };

  const handleDelete = async (bus) => {
    if (!window.confirm(`Delete Bus ${bus.busNumber}? This removes it from the fleet.`)) {
      return;
    }
    try {
      await deleteBus(bus);
      toast.success(`Bus ${bus.busNumber} deleted.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete bus.');
    }
  };

  const studentsForModal = useMemo(() => {
    if (!studentsModalBus) return [];
    return students.filter((s) => s.busId === studentsModalBus.id);
  }, [studentsModalBus, students]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bus #, plate, driver, or route..."
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
          />
        </div>

        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" />
          Add Bus
        </Button>
      </div>

      {/* Fleet Table */}
      <Card noPadding>
        {filteredBuses.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Bus}
              title="No buses found"
              description="Add your college buses, assign authorized drivers, and link routes."
              action={
                <Button onClick={openAddModal}>
                  <Plus className="h-4 w-4" />
                  Add First Bus
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Bus</th>
                  <th className="px-5 py-3.5 font-semibold">Driver</th>
                  <th className="px-5 py-3.5 font-semibold">Route & Departure</th>
                  <th className="px-5 py-3.5 font-semibold">Capacity / Students</th>
                  <th className="px-5 py-3.5 font-semibold">Fleet Status</th>
                  <th className="px-5 py-3.5 font-semibold">Live Telemetry</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBuses.map((bus) => {
                  const driver = driverMap[bus.driverId];
                  const route = routeMap[bus.routeId];
                  const assignedCount = students.filter((s) => s.busId === bus.id).length;
                  const live = liveBuses[bus.id];
                  const freshness = getLiveFreshness(live?.lastUpdated);

                  return (
                    <tr key={bus.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0F172A]">{bus.busNumber}</p>
                        <p className="text-[11px] text-slate-500">{bus.registrationNumber}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        {driver ? (
                          <div>
                            <p className="font-medium text-[#0F172A]">{driver.name}</p>
                            <p className="text-[11px] text-slate-400">{driver.phone}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#0F172A]">
                          {route?.name || 'No route assigned'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Departs: {bus.departureTime || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => setStudentsModalBus(bus)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB]"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>
                            {assignedCount} / {bus.capacity || 0}
                          </span>
                        </button>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusIndicator status={bus.status} />
                      </td>
                      <td className="px-5 py-3.5">
                        {live ? (
                          <div className="space-y-1">
                            <StatusIndicator status={freshness} />
                            <p className="text-[11px] text-slate-400">
                              {live.status} • {formatRelativeTime(live.lastUpdated)}
                            </p>
                          </div>
                        ) : (
                          <StatusIndicator status="offline" />
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(bus)}
                            title="Edit bus"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleToggleActive(bus)}
                            title={
                              bus.status === BUS_STATUS.ACTIVE
                                ? 'Deactivate bus'
                                : 'Reactivate bus'
                            }
                          >
                            {bus.status === BUS_STATUS.ACTIVE ? (
                              <PowerOff className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <Power className="h-3.5 w-3.5 text-[#16A34A]" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(bus)}
                            title="Delete bus"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add / Edit Bus Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBus ? `Edit Bus ${editingBus.busNumber}` : 'Add New Bus'}
        subtitle="Configure vehicle details, seating capacity, driver, and route schedule."
      >
        <form id="bus-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bus Number *
              </label>
              <input
                type="text"
                required
                value={form.busNumber}
                onChange={(e) => setForm((p) => ({ ...p, busNumber: e.target.value }))}
                placeholder="CB-101"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Registration Number *
              </label>
              <input
                type="text"
                required
                value={form.registrationNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, registrationNumber: e.target.value }))
                }
                placeholder="TS09AB1234"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assign Driver
              </label>
              <select
                value={form.driverId}
                onChange={(e) => setForm((p) => ({ ...p, driverId: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {availableDrivers.map((d) => (
                  <option key={d.uid} value={d.uid}>
                    {d.name} ({d.email})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-400">
                Only active drivers without conflicting active buses are listed.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assign Route
              </label>
              <select
                value={form.routeId}
                onChange={(e) => setForm((p) => ({ ...p, routeId: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {routes
                  .filter((r) => r.status !== 'inactive' || r.id === form.routeId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.origin} → {r.destination})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Seating Capacity
              </label>
              <input
                type="number"
                min={10}
                max={90}
                required
                value={form.capacity}
                onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Departure Time
              </label>
              <input
                type="time"
                required
                value={form.departureTime}
                onChange={(e) => setForm((p) => ({ ...p, departureTime: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value={BUS_STATUS.ACTIVE}>Active</option>
                <option value={BUS_STATUS.MAINTENANCE}>Maintenance</option>
                <option value={BUS_STATUS.INACTIVE}>Inactive</option>
              </select>
            </div>
          </div>
        </form>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="bus-form" loading={saving}>
            {editingBus ? 'Save Changes' : 'Create Bus'}
          </Button>
        </div>
      </Modal>

      {/* Registered Students Modal */}
      <Modal
        isOpen={Boolean(studentsModalBus)}
        onClose={() => setStudentsModalBus(null)}
        title={`Students Assigned to ${studentsModalBus?.busNumber || ''}`}
        subtitle={`Capacity: ${studentsForModal.length} / ${studentsModalBus?.capacity || 0} seats`}
        size="lg"
      >
        {studentsForModal.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students assigned yet"
            description="Assign students to this bus from the Student Management tab."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Roll Number</th>
                  <th className="px-4 py-2.5 font-semibold">Student Name</th>
                  <th className="px-4 py-2.5 font-semibold">Boarding Stop</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentsForModal.map((st) => {
                  const route = routeMap[studentsModalBus?.routeId];
                  const stop = route?.orderedStops?.find((sp) => sp.id === st.stopId);
                  return (
                    <tr key={st.uid}>
                      <td className="px-4 py-2.5 font-semibold text-[#0F172A]">{st.rollNumber}</td>
                      <td className="px-4 py-2.5 text-slate-700">{st.name}</td>
                      <td className="px-4 py-2.5 text-slate-500">{stop?.name || 'Not set'}</td>
                      <td className="px-4 py-2.5">
                        <StatusIndicator status={st.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

