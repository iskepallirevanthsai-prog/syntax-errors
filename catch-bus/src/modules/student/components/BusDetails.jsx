import {
  Bus,
  Clock,
  Footprints,
  IndianRupee,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  UserCheck,
} from 'lucide-react';
import { Card, StatusIndicator } from '../../../components/shared';
import { TRACKING_MODE, TRIP_STATUS } from '../../../utils/constants';
import { formatCurrencyINR, formatRelativeTime } from '../../../utils/formatters';
import {
  computeArrivalEstimate,
  formatDistance,
} from '../utils/calculateDistance';

export default function BusDetails({
  bus,
  route,
  assignedStop,
  assignedStopIndex,
  driverName,
  studentRecord,
  liveBus,
  freshness,
  studentGps = null,
  onPayFee = null,
}) {
  const orderedStops = route?.orderedStops || [];
  const arrival = computeArrivalEstimate({
    liveBus,
    targetStop: assignedStop,
    studentStopIndex: assignedStopIndex,
  });

  const currentIdx =
    typeof liveBus?.currentStopIndex === 'number' ? liveBus.currentStopIndex : 0;
  const nextStop =
    orderedStops[currentIdx] || orderedStops[0] || null;

  const isTripActive =
    liveBus &&
    (liveBus.status === TRIP_STATUS.ON_ROUTE ||
      liveBus.status === TRIP_STATUS.DELAYED ||
      liveBus.status === TRIP_STATUS.BREAKDOWN);

  const freshnessDisplay = !isTripActive
    ? { status: liveBus?.status || TRIP_STATUS.NOT_STARTED, label: undefined }
    : {
        status: freshness,
        label:
          freshness === 'live'
            ? 'LIVE GPS'
            : freshness === 'stale'
            ? 'STALE'
            : 'OFFLINE',
      };

  const isWithin500m =
    Boolean(isTripActive) &&
    arrival.distanceKm !== null &&
    arrival.distanceKm <= 0.5 &&
    arrival.status !== 'STOP_PASSED';

  return (
    <Card className="overflow-hidden">
      {isWithin500m && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-950">
          <Radio className="h-4 w-4 animate-pulse text-[#16A34A]" />
          <span>
            Bus {bus?.busNumber} is within 500m ({formatDistance(arrival.distanceKm)} away)!
            Please head to {assignedStop?.name} now.
          </span>
        </div>
      )}
      {/* Top Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="glass-icon-3d-blue flex h-12 w-12 items-center justify-center rounded-2xl">
            <Bus className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Bus {bus?.busNumber || '—'}
              </h2>
              {liveBus?.trackingMode === TRACKING_MODE.SIMULATION && isTripActive && (
                <StatusIndicator status={TRACKING_MODE.SIMULATION} />
              )}
            </div>
            <p className="text-xs text-slate-500">
              {route?.name || 'Assigned Route'} • {bus?.registrationNumber || ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusIndicator status={liveBus?.status || TRIP_STATUS.NOT_STARTED} />
          <StatusIndicator
            status={freshnessDisplay.status}
            label={freshnessDisplay.label}
          />
        </div>
      </div>

      {/* Primary ETA & Distance Callout */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
          <p className="text-[11px] font-medium text-blue-700">Approx. ETA</p>
          <p
            className={`mt-1 text-base font-bold ${
              arrival.status === 'STOP_PASSED'
                ? 'text-[#DC2626]'
                : 'text-[#0F172A]'
            }`}
          >
            {arrival.label}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">Straight-line estimate</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <p className="text-[11px] font-medium text-slate-500">Distance Left</p>
          <p className="mt-1 text-base font-bold text-[#0F172A]">
            {formatDistance(arrival.distanceKm)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">To your stop</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <p className="text-[11px] font-medium text-slate-500">Scheduled Pickup</p>
          <p className="mt-1 flex items-center gap-1 text-base font-bold text-[#0F172A]">
            <Clock className="h-4 w-4 text-[#16A34A]" />
            {assignedStop?.scheduledTime || bus?.departureTime || '—'}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-slate-400">
            {assignedStop?.name || 'Stop'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <p className="text-[11px] font-medium text-slate-500">Last GPS Update</p>
          <p className="mt-1 flex items-center gap-1 text-sm font-bold text-[#0F172A]">
            <Radio className="h-3.5 w-3.5 text-[#2563EB]" />
            {formatRelativeTime(liveBus?.lastUpdated)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {liveBus?.speedKmh ? `${Math.round(liveBus.speedKmh)} km/h` : 'Speed N/A'}
          </p>
        </div>
      </div>

      {/* Student's Own Live Distance to Boarding / Nearest Stop */}
      {assignedStop && studentGps && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
          {studentGps.myCoords && studentGps.distToAssignedStopKm !== null ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="glass-icon-3d-green flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                <Footprints className="h-4 w-4" />
              </span>
              <div>
                <p className="font-bold text-[#0F172A]">
                  Your Stop ({assignedStop.name}) is{' '}
                  <span className="text-[#16A34A]">
                    {formatDistance(studentGps.distToAssignedStopKm)} away
                  </span>{' '}
                  <span className="font-medium text-slate-600">
                    (~{studentGps.walkMinutesAssigned} min walk)
                  </span>
                </p>
                {studentGps.nearestRouteStop &&
                  (studentGps.nearestRouteStop.stop.id === assignedStop.id ? (
                    <p className="text-[11px] text-[#16A34A]">
                      Confirmed: {assignedStop.name} is the closest stop on this bus route to you.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-600">
                      Closest stop on route right now:{' '}
                      <strong>{studentGps.nearestRouteStop.stop.name}</strong> (
                      {formatDistance(studentGps.nearestRouteStop.distanceKm)} • ~
                      {studentGps.nearestRouteStop.walkMinutes} min walk)
                    </p>
                  ))}
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700">
                <span className="glass-icon-3d-blue flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
                  <LocateFixed className="h-3.5 w-3.5" />
                </span>
                <span>
                  See how far <strong>{assignedStop.name}</strong> is from your current location
                </span>
              </div>
              <button
                type="button"
                onClick={studentGps.toggleMyGps}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-blue-700"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Check My Distance
              </button>
            </div>
          )}
        </div>
      )}

      {/* Metadata Row */}
      <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-2">
          <span className="glass-icon-3d-blue flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
            <MapPin className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">
            <strong>Your Stop:</strong> {assignedStop?.name || 'Not selected'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="glass-icon-3d-green flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
            <Navigation className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">
            <strong>Next Stop:</strong>{' '}
            {isTripActive && nextStop ? nextStop.name : 'Trip not active'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="glass-icon-3d-slate flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
            <UserCheck className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">
            <strong>Driver:</strong> {driverName || 'Assigned'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="glass-icon-3d-amber flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
            <IndianRupee className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">
            <strong>Annual Fee:</strong>{' '}
            {(() => {
              const fee =
                studentRecord?.annualFee !== undefined && studentRecord?.annualFee !== null
                  ? Number(studentRecord.annualFee)
                  : Number(assignedStop?.annualFee || 0);
              const paid = Math.max(0, Number(studentRecord?.paidAmount || 0));
              const pending = Math.max(0, fee - paid);
              const credit = Math.max(0, paid - fee);
              return (
                <>
                  {credit > 0
                    ? `${formatCurrencyINR(fee)} (Paid • Credit: ${formatCurrencyINR(credit)})`
                    : pending > 0
                    ? `${formatCurrencyINR(fee)} (${formatCurrencyINR(pending)} pending)`
                    : `${formatCurrencyINR(fee)} (Paid)`}
                  {pending > 0 && onPayFee && (
                    <button
                      type="button"
                      onClick={onPayFee}
                      className="ml-2 inline-flex items-center rounded-md bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-blue-700"
                    >
                      Pay Fee
                    </button>
                  )}
                </>
              );
            })()}
          </span>
        </div>
      </div>
    </Card>
  );
}

