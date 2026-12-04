import { useEffect, useState } from 'react';
import { CheckCircle2, Hand, Trash2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, StatusIndicator } from '../../../components/shared';
import { TRIP_STATUS, WAITING_STATUS } from '../../../utils/constants';
import { formatRelativeTime } from '../../../utils/formatters';
import {
  deleteMyWaitingStatus,
  subscribeMyWaitingStatus,
  updateMyWaitingStatus,
} from '../services/studentService';

export default function WaitingStatus({
  uid,
  busId,
  stopId,
  stopName,
  liveBus,
}) {
  const [record, setRecord] = useState(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!uid || !busId) {
      setRecord(null);
      return;
    }
    const unsub = subscribeMyWaitingStatus(
      busId,
      uid,
      (data) => setRecord(data),
      (err) => console.error('[WaitingStatus Error]', err)
    );
    return () => unsub();
  }, [uid, busId]);

  const currentTripId = liveBus?.tripId || null;
  const isTripFinished =
    liveBus?.status === TRIP_STATUS.COMPLETED ||
    liveBus?.status === TRIP_STATUS.CANCELLED;

  // Automatically ignore waiting records belonging to previous trips
  const belongsToCurrentTrip =
    !currentTripId || !record?.tripId || record.tripId === currentTripId;

  const isCurrentlyWaiting =
    !isTripFinished &&
    belongsToCurrentTrip &&
    record?.status === WAITING_STATUS.WAITING &&
    record?.stopId === stopId;

  const handleToggle = async (nextWaiting) => {
    setUpdating(true);
    try {
      await updateMyWaitingStatus({
        busId,
        uid,
        stopId,
        tripId: currentTripId,
        isWaiting: nextWaiting,
      });
      toast.success(
        nextWaiting
          ? 'Driver & Admin notified that you are waiting at your stop!'
          : 'Waiting status cancelled.'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to update waiting status.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteWaiting = async () => {
    setUpdating(true);
    try {
      await deleteMyWaitingStatus({ busId, uid });
      toast.success('Waiting check-in cleared.');
    } catch (err) {
      toast.error(err?.message || 'Unable to clear waiting record.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Boarding Check-In
            </h3>
            <StatusIndicator
              status={isCurrentlyWaiting ? 'active' : 'inactive'}
              label={isCurrentlyWaiting ? 'Waiting at Stop' : 'Not Waiting'}
            />
          </div>
          <p className="text-xs text-slate-500">
            Let your driver know you are ready at <strong>{stopName || 'your stop'}</strong>.
            {isCurrentlyWaiting && record?.updatedAt && (
              <span className="ml-1 text-slate-400">
                (Updated {formatRelativeTime(record.updatedAt)})
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isCurrentlyWaiting ? (
            <>
              <Button
                variant="secondary"
                onClick={() => handleToggle(false)}
                loading={updating}
                className="w-full border-red-200 text-[#DC2626] hover:bg-red-50 sm:w-auto"
              >
                <XCircle className="h-4 w-4" />
                Cancel Waiting
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDeleteWaiting}
                disabled={updating}
                title="Delete waiting check-in"
              >
                <Trash2 className="h-4 w-4 text-slate-500 hover:text-[#DC2626]" />
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="success"
                onClick={() => handleToggle(true)}
                loading={updating}
                disabled={!busId || !stopId || isTripFinished}
                className="w-full sm:w-auto"
              >
                {isTripFinished ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Trip Finished
                  </>
                ) : (
                  <>
                    <Hand className="h-4 w-4" />
                    I Am Waiting
                  </>
                )}
              </Button>
              {record && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDeleteWaiting}
                  disabled={updating}
                  title="Delete saved waiting status"
                >
                  <Trash2 className="h-4 w-4 text-slate-400 hover:text-[#DC2626]" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

