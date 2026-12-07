import { useEffect, useMemo, useState } from 'react';
import { isFirebaseConfigured } from '../config/firebase';
import { subscribeBuses } from '../services/busService';
import { subscribeDrivers, subscribeUsers } from '../services/driverService';
import { subscribeRoutes } from '../services/routeService';
import { subscribeStudents } from '../services/studentService';
import {
  subscribeDailyAttendance,
  subscribeLiveBuses,
  subscribeTrips,
  subscribeWaitingStatus,
} from '../services/fleetService';
import {
  subscribeAllBusNotifications,
  subscribeGlobalNotifications,
} from '../services/notificationService';
import {
  DEFAULT_FEE_SETTINGS,
  subscribeCollegeSettings,
  subscribeFeeSettings,
} from '../services/settingsService';
import { subscribeAllStopRequests } from '../services/stopRequestService';
import { subscribeAllFeePayments } from '../services/paymentService';
import {
  BUS_STATUS,
  DEFAULT_COLLEGE_SETTINGS,
  STOP_REQUEST_STATUS,
  TRIP_STATUS,
  WAITING_STATUS,
} from '../utils/constants';
import {
  formatShortDate,
  getLiveFreshness,
  getLocalDateKey,
} from '../utils/formatters';

export function useAdminData() {
  const [buses, setBuses] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [users, setUsers] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [students, setStudents] = useState([]);
  const [liveBuses, setLiveBuses] = useState({});
  const [trips, setTrips] = useState([]);
  const [waitingStatus, setWaitingStatus] = useState({});
  const [dailyAttendance, setDailyAttendance] = useState({});
  const [globalNotifications, setGlobalNotifications] = useState([]);
  const [busNotifications, setBusNotifications] = useState([]);
  const [collegeSettings, setCollegeSettings] = useState(DEFAULT_COLLEGE_SETTINGS);
  const [feeSettings, setFeeSettings] = useState(DEFAULT_FEE_SETTINGS);
  const [stopRequests, setStopRequests] = useState([]);
  const [feePayments, setFeePayments] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    let settledCount = 0;
    const totalStreams = 10;
    const markSettled = () => {
      settledCount += 1;
      if (settledCount >= 3) {
        setLoading(false);
      }
    };

    const handleError = (err) => {
      console.error('[Admin RTDB Error]', err);
      setError(err?.message || 'Permission or network error loading fleet data.');
      setLoading(false);
    };

    const unsubs = [
      subscribeBuses((data) => {
        setBuses(data);
        markSettled();
      }, handleError),
      subscribeDrivers((data) => {
        setDrivers(data);
        markSettled();
      }, handleError),
      subscribeUsers((data) => {
        setUsers(data);
        markSettled();
      }, handleError),
      subscribeRoutes((data) => {
        setRoutes(data);
        markSettled();
      }, handleError),
      subscribeStudents((data) => {
        setStudents(data);
        markSettled();
      }, handleError),
      subscribeLiveBuses((data) => {
        setLiveBuses(data);
        markSettled();
      }, handleError),
      subscribeTrips((data) => {
        setTrips(data);
        markSettled();
      }, handleError),
      subscribeWaitingStatus((data) => {
        setWaitingStatus(data);
        markSettled();
      }, handleError),
      subscribeDailyAttendance(setDailyAttendance, (err) => {
        console.warn('[Admin DailyAttendance RTDB Notice]', err?.message || err);
        setDailyAttendance({});
      }),
      subscribeGlobalNotifications((data) => {
        setGlobalNotifications(data);
        markSettled();
      }, handleError),
      subscribeAllBusNotifications((data) => {
        setBusNotifications(data);
        markSettled();
      }, handleError),
      subscribeCollegeSettings((data) => {
        setCollegeSettings(data);
        if (settledCount < totalStreams) markSettled();
      }, handleError),
      subscribeFeeSettings(setFeeSettings, (err) => {
        console.warn('[Admin FeeSettings RTDB Notice]', err?.message || err);
      }),
      subscribeAllStopRequests(setStopRequests, (err) => {
        console.warn('[Admin StopRequests RTDB Notice]', err?.message || err);
        setStopRequests([]);
      }),
      subscribeAllFeePayments(setFeePayments, (err) => {
        console.warn('[Admin FeePayments RTDB Notice]', err?.message || err);
        setFeePayments({});
      }),
    ];

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, []);

  const stats = useMemo(() => {
    const totalBuses = buses.length;
    const inactiveBuses = buses.filter((b) => b.status !== BUS_STATUS.ACTIVE).length;

    let activeLiveBuses = 0;
    let delayedBuses = 0;

    buses.forEach((bus) => {
      const live = liveBuses[bus.id];
      const freshness = getLiveFreshness(live?.lastUpdated);
      const isOperational =
        bus.status === BUS_STATUS.ACTIVE &&
        live &&
        freshness !== 'offline' &&
        (live.status === TRIP_STATUS.ON_ROUTE || live.status === TRIP_STATUS.DELAYED || live.status === TRIP_STATUS.BREAKDOWN);

      if (isOperational) activeLiveBuses += 1;
      if (live && (live.status === TRIP_STATUS.DELAYED || live.status === TRIP_STATUS.BREAKDOWN)) {
        delayedBuses += 1;
      }
    });

    const completedTrips = trips.filter((t) => t.status === TRIP_STATUS.COMPLETED).length;

    let waitingStudentsCount = 0;
    Object.values(waitingStatus).forEach((busWaitingMap) => {
      if (!busWaitingMap || typeof busWaitingMap !== 'object') return;
      Object.values(busWaitingMap).forEach((entry) => {
        if (entry?.status === WAITING_STATUS.WAITING) {
          waitingStudentsCount += 1;
        }
      });
    });

    const todayKey = getLocalDateKey(0);
    const tomorrowKey = getLocalDateKey(1);
    let todayComing = 0;
    let tomorrowComing = 0;

    Object.values(dailyAttendance).forEach((busAttendance) => {
      if (!busAttendance || typeof busAttendance !== 'object') return;
      Object.values(busAttendance[todayKey] || {}).forEach((entry) => {
        if (entry?.status === 'COMING') todayComing += 1;
      });
      Object.values(busAttendance[tomorrowKey] || {}).forEach((entry) => {
        if (entry?.status === 'COMING') tomorrowComing += 1;
      });
    });

    return {
      totalBuses,
      activeBuses: activeLiveBuses,
      delayedBuses,
      inactiveBuses,
      registeredDrivers: drivers.length,
      registeredStudents: students.length,
      completedTrips,
      waitingStudents: waitingStudentsCount,
      todayComing,
      tomorrowComing,
      pendingStopRequestsCount: stopRequests.filter(
        (r) => r.status === STOP_REQUEST_STATUS.PENDING
      ).length,
      todayLabel: formatShortDate(0),
      tomorrowLabel: formatShortDate(1),
    };
  }, [buses, liveBuses, drivers, students, trips, waitingStatus, dailyAttendance, stopRequests]);

  const notifications = useMemo(() => {
    return [...globalNotifications, ...busNotifications].sort(
      (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
    );
  }, [globalNotifications, busNotifications]);

  return {
    buses,
    drivers,
    users,
    routes,
    students,
    liveBuses,
    trips,
    waitingStatus,
    dailyAttendance,
    notifications,
    collegeSettings,
    feeSettings,
    stopRequests,
    feePayments,
    stats,
    loading,
    error,
  };
}

