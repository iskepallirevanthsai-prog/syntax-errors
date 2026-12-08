import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bus,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Radio,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Card, LoadingSpinner, Map, StatusIndicator } from '../../components/shared';
import { subscribeParentShare } from '../../services/safetyService';
import { formatDateTime, formatRelativeTime } from '../../utils/formatters';
import { getGoogleMapsPinUrl } from '../../utils/googleMaps';

export default function ParentTrackPage() {
  const { shareToken } = useParams();
  const [data, setData] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!shareToken) {
      setData(null);
      return;
    }
    const unsub = subscribeParentShare(
      shareToken,
      (val) => setData(val),
      (err) => {
        setError(err?.message || 'Unable to load shared tracking pass.');
        setData(null);
      }
    );
    return () => unsub();
  }, [shareToken]);

  if (data === undefined) {
    return <LoadingSpinner fullScreen label="Loading Parent Live Track..." />;
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <Card className="w-full max-w-md text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
            <XCircle className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-[#0F172A]">Tracking Link Unavailable</h1>
          <p className="mt-2 text-xs text-slate-600">
            {error ||
              'This parent live-tracking link has expired, been revoked, or is invalid.'}
          </p>
          <Link
            to="/login"
            className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Go to Catch Bus Login
          </Link>
        </Card>
      </div>
    );
  }

  const hasCoords =
    Number.isFinite(Number(data.busLat)) && Number.isFinite(Number(data.busLng));

  const mapBuses = hasCoords
    ? [
        {
          busId: data.busId,
          busNumber: data.busNumber,
          latitude: Number(data.busLat),
          longitude: Number(data.busLng),
          freshness: 'live',
          tripStatus: data.tripStatus,
          popupContent: (
            <div className="text-xs">
              <p className="font-bold text-[#0F172A]">Bus {data.busNumber}</p>
              <p className="text-slate-600">{data.routeName}</p>
              <p className="text-[11px] text-slate-400">
                Updated {formatRelativeTime(data.lastUpdated)}
              </p>
            </div>
          ),
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-10">
      <header className="border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="h-9 w-9 rounded-xl border border-slate-200 object-contain p-0.5"
            />
            <div>
              <h1 className="text-sm font-bold text-[#0F172A]">
                Catch Bus — Parent Live Track
              </h1>
              <p className="text-[11px] text-slate-500">
                Read-only student boarding &amp; bus location view
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A34A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Live Sync
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-5">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-base font-bold text-[#0F172A]">
                {data.studentName}{' '}
                <span className="font-mono text-xs font-semibold text-[#2563EB]">
                  ({data.rollNumber})
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Bus <strong>{data.busNumber}</strong> • {data.routeName}
              </p>
            </div>
            <StatusIndicator status={data.tripStatus || 'NOT_STARTED'} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="flex items-center gap-1 text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                Boarding Stop
              </p>
              <p className="mt-1 font-bold text-[#0F172A]">{data.stopName}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                <Clock className="h-3 w-3" />
                Scheduled: {data.scheduledTime}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="flex items-center gap-1 text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                QR Boarding Status
              </p>
              <p className="mt-1 font-bold text-[#0F172A]">
                {data.boardingStatus === 'BOARDED'
                  ? 'BOARDED ON BUS ✓'
                  : data.boardingStatus === 'DROPPED'
                  ? 'DROPPED OFF SAFELY ✓'
                  : 'Awaiting QR Boarding Scan'}
              </p>
              {data.boardingUpdatedAt && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Verified: {formatDateTime(data.boardingUpdatedAt)}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="flex items-center gap-1 text-slate-500">
                <Radio className="h-3.5 w-3.5 text-[#2563EB]" />
                Last Bus Update
              </p>
              <p className="mt-1 font-bold text-[#0F172A]">
                {formatRelativeTime(data.lastUpdated)}
              </p>
              {hasCoords && (
                <a
                  href={getGoogleMapsPinUrl(data.busLat, data.busLng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] underline"
                >
                  Open in Google Maps <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </Card>

        <Card
          title="Live Bus Position"
          subtitle={
            hasCoords
              ? `Real-time position of Bus ${data.busNumber}`
              : 'Bus has not started broadcasting GPS yet'
          }
        >
          {hasCoords ? (
            <Map
              heightClass="h-[360px]"
              center={[Number(data.busLat), Number(data.busLng)]}
              zoom={15}
              buses={mapBuses}
            />
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-xs text-slate-500">
              <Bus className="mb-2 h-8 w-8 text-slate-400" />
              Live GPS coordinates appear automatically once the driver starts the trip.
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}

