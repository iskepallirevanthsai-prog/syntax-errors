import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import {
  subscribeActiveBuses,
  subscribeActiveRoutes,
  subscribeCollegeSettingsForStudent,
  subscribeDriverPublicName,
  subscribeStudentRecord,
} from '../services/studentService';
import { subscribeMyStopRequest } from '../../../services/stopRequestService';
import { subscribeStudentPayments } from '../../../services/paymentService';
import { DEFAULT_COLLEGE_SETTINGS, USER_STATUS } from '../../../utils/constants';

export function useStudentBus() {
  const { user, profile } = useAuth();

  const [studentRecord, setStudentRecord] = useState(null);
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [driverName, setDriverName] = useState(null);
  const [college, setCollege] = useState(DEFAULT_COLLEGE_SETTINGS);
  const [stopRequest, setStopRequest] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 3) setLoading(false);
    };

    const handleErr = (err) => {
      console.error('[Student RTDB Error]', err);
      setError(err?.message || 'Unable to sync student transportation data.');
      setLoading(false);
    };

    const unsubs = [
      subscribeStudentRecord(
        user.uid,
        (data) => {
          setStudentRecord(data);
          markSettled();
        },
        handleErr
      ),
      subscribeActiveBuses((data) => {
        setBuses(data);
        markSettled();
      }, handleErr),
      subscribeActiveRoutes((data) => {
        setRoutes(data);
        markSettled();
      }, handleErr),
      subscribeCollegeSettingsForStudent(setCollege, handleErr),
      subscribeMyStopRequest(user.uid, setStopRequest, (err) => {
        console.warn('[Student StopRequest RTDB Notice]', err?.message || err);
        setStopRequest(null);
      }),
      subscribeStudentPayments(user.uid, setPayments, (err) => {
        console.warn('[Student Payments RTDB Notice]', err?.message || err);
        setPayments([]);
      }),
    ];

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, [user?.uid]);

  const assignedBus = useMemo(
    () => buses.find((b) => b.id === studentRecord?.busId) || null,
    [buses, studentRecord?.busId]
  );

  const assignedRoute = useMemo(
    () => routes.find((r) => r.id === assignedBus?.routeId) || null,
    [routes, assignedBus?.routeId]
  );

  const assignedStopIndex = useMemo(() => {
    if (!assignedRoute?.orderedStops || !studentRecord?.stopId) return -1;
    return assignedRoute.orderedStops.findIndex((s) => s.id === studentRecord.stopId);
  }, [assignedRoute?.orderedStops, studentRecord?.stopId]);

  const assignedStop = useMemo(() => {
    if (assignedStopIndex < 0) return null;
    return assignedRoute.orderedStops[assignedStopIndex];
  }, [assignedRoute?.orderedStops, assignedStopIndex]);

  useEffect(() => {
    if (!assignedBus?.driverId) {
      setDriverName(null);
      return;
    }
    const unsub = subscribeDriverPublicName(
      assignedBus.driverId,
      (name) => setDriverName(name),
      () => setDriverName(null)
    );
    return () => unsub();
  }, [assignedBus?.driverId]);

  const isApproved =
    profile?.status === USER_STATUS.ACTIVE &&
    (!studentRecord || studentRecord.status === USER_STATUS.ACTIVE);

  const needsOnboarding =
    Boolean(isApproved) &&
    (!studentRecord?.busId || !studentRecord?.stopId || !assignedBus || !assignedStop);

  return {
    studentRecord,
    buses,
    routes,
    assignedBus,
    assignedRoute,
    assignedStop,
    assignedStopIndex,
    driverName,
    college,
    stopRequest,
    payments,
    isApproved,
    needsOnboarding,
    loading,
    error,
  };
}

