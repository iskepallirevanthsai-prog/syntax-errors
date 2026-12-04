import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Bus,
  Check,
  Clock,
  GraduationCap,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, EmptyState } from '../../../components/shared';
import { saveStudentSelection } from '../services/studentService';
import { formatCurrencyINR } from '../../../utils/formatters';
import BoardingStopSelection from './BoardingStopSelection';

export default function BusSelection({
  uid,
  initialName = '',
  initialRollNumber = '',
  initialPassengerType = 'student',
  initialDepartment = '',
  initialBusId = '',
  initialStopId = '',
  existingStatus,
  buses = [],
  routes = [],
  onComplete,
  onCancel,
}) {
  const [method, setMethod] = useState('location_first'); // 'location_first' | 'bus_first'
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

      {/* Two Selection Methods */}
      <Card>
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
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
