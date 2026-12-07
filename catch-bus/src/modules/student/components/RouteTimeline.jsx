import { CheckCircle2, Flag, GraduationCap, MapPin } from 'lucide-react';
import { Card } from '../../../components/shared';
import { TRIP_STATUS } from '../../../utils/constants';

export default function RouteTimeline({
  route,
  assignedStopId,
  liveBus,
  college,
}) {
  const stops = route?.orderedStops || [];
  const isTripActive =
    liveBus &&
    (liveBus.status === TRIP_STATUS.ON_ROUTE ||
      liveBus.status === TRIP_STATUS.DELAYED ||
      liveBus.status === TRIP_STATUS.BREAKDOWN);
  const currentStopIndex =
    typeof liveBus?.currentStopIndex === 'number' ? liveBus.currentStopIndex : -1;

  return (
    <Card
      title="Route Progress"
      subtitle={
        route
          ? `${route.origin} → ${route.destination}`
          : 'Route schedule & stop sequence'
      }
    >
      {stops.length === 0 ? (
        <p className="text-xs text-slate-500">No stops configured for this route.</p>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
          {/* Origin */}
          <li className="relative">
            <span className="absolute -left-[27px] flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-600">
              <Flag className="h-3 w-3" />
            </span>
            <p className="text-xs font-semibold text-slate-500">
              Origin: {route?.origin}
            </p>
          </li>

          {stops.map((stop, idx) => {
            const isMyStop = stop.id === assignedStopId;
            const isPassed = Boolean(
              liveBus?.completedStopIds?.[stop.id] ||
                (isTripActive &&
                  liveBus?.tripDirection !== 'FROM_CAMPUS' &&
                  currentStopIndex > idx)
            );
            const isCurrent = isTripActive && !isPassed && currentStopIndex === idx;

            return (
              <li key={stop.id} className="relative">
                <span
                  className={`absolute -left-[27px] flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                    isCurrent
                      ? 'bg-[#16A34A] ring-4 ring-emerald-100'
                      : isPassed
                      ? 'bg-emerald-500'
                      : isMyStop
                      ? 'bg-[#2563EB] ring-4 ring-blue-100'
                      : 'bg-slate-400'
                  }`}
                >
                  {isPassed ? <CheckCircle2 className="h-3 w-3" /> : idx + 1}
                </span>

                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    isMyStop
                      ? 'border-[#2563EB] bg-blue-50/60'
                      : isCurrent
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-100 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0F172A]">{stop.name}</span>
                    {isMyStop && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-semibold text-white">
                        <MapPin className="h-2.5 w-2.5" />
                        Your Stop
                      </span>
                    )}
                    {isCurrent && (
                      <span className="rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-semibold text-white">
                        Bus Here
                      </span>
                    )}
                  </div>
                  <span className="font-medium text-slate-500">
                    {stop.scheduledTime || '—'}
                  </span>
                </div>
              </li>
            );
          })}

          {/* Destination: Campus */}
          <li className="relative">
            <span className="absolute -left-[27px] flex h-5 w-5 items-center justify-center rounded-full bg-[#0F172A] text-white">
              <GraduationCap className="h-3 w-3" />
            </span>
            <p className="text-xs font-bold text-[#0F172A]">
              Destination: {college?.name || route?.destination || 'College Campus'}
            </p>
          </li>
        </ol>
      )}
    </Card>
  );
}

