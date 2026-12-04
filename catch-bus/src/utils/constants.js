export const ROLES = {
  ADMIN: 'admin',
  DRIVER: 'driver',
  STUDENT: 'student',
};

export const USER_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  SUSPENDED: 'suspended',
};

export const BUS_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  MAINTENANCE: 'maintenance',
};

export const ROUTE_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
};

export const TRIP_STATUS = {
  NOT_STARTED: 'NOT_STARTED',
  ON_ROUTE: 'ON_ROUTE',
  DELAYED: 'DELAYED',
  BREAKDOWN: 'BREAKDOWN',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

export const TRACKING_MODE = {
  LIVE_GPS: 'LIVE_GPS',
  SIMULATION: 'SIMULATION',
};

export const NOTIFICATION_TYPE = {
  SCHEDULE_CHANGE: 'SCHEDULE_CHANGE',
  DELAY: 'DELAY',
  CANCELLATION: 'CANCELLATION',
  EMERGENCY: 'EMERGENCY',
  GENERAL: 'GENERAL',
  TRIP_UPDATE: 'TRIP_UPDATE',
};

export const WAITING_STATUS = {
  WAITING: 'WAITING',
  BOARDED: 'BOARDED',
  CANCELLED: 'CANCELLED',
};

export const STOP_REQUEST_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const LIVE_THRESHOLDS = {
  LIVE_MS: 30_000,
  STALE_MS: 120_000,
};

export const DEFAULT_COLLEGE_SETTINGS = {
  name: 'Main College Campus',
  latitude: 17.385044,
  longitude: 78.486671,
  address: 'Campus Transportation Gate, Main Campus Road',
};

export const TRIP_STATUS_LABELS = {
  [TRIP_STATUS.NOT_STARTED]: 'Not Started',
  [TRIP_STATUS.ON_ROUTE]: 'On Route',
  [TRIP_STATUS.DELAYED]: 'Delayed',
  [TRIP_STATUS.BREAKDOWN]: 'Breakdown',
  [TRIP_STATUS.COMPLETED]: 'Completed',
  [TRIP_STATUS.CANCELLED]: 'Cancelled',
};

export const NOTIFICATION_TYPE_LABELS = {
  [NOTIFICATION_TYPE.SCHEDULE_CHANGE]: 'Schedule Change',
  [NOTIFICATION_TYPE.DELAY]: 'Delay Alert',
  [NOTIFICATION_TYPE.CANCELLATION]: 'Cancellation',
  [NOTIFICATION_TYPE.EMERGENCY]: 'Emergency',
  [NOTIFICATION_TYPE.GENERAL]: 'General Update',
  [NOTIFICATION_TYPE.TRIP_UPDATE]: 'Trip Update',
};

