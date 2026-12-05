# Catch Bus — Shared Integration Contract (`CONTRACT.md`)

> **Project:** Catch Bus — *Track. Connect. Catch Your Bus.*  
> **Event:** NEXATHON 2026  
> **Database:** Firebase Realtime Database (RTDB) — Single Source of Truth  
> **Maintainer:** Member 1 (Architecture, Auth, Backend, Admin, Security, Integration)

All three team members MUST adhere strictly to the exact paths, field names, enums, exports, and security assumptions documented here. Do not rename keys without team consensus.

---

## 1. Git Branching & Module Ownership

| Branch | Owner | Scope |
| :--- | :--- | :--- |
| `main` | Member 1 (Maintainer) | Shared starter architecture, `src/config/firebase.js`, Auth, Shared UI components, `database.rules.json`, `docs/CONTRACT.md`, placeholder dashboards |
| `feature/admin-backend` | Member 1 | Complete Administrator module (`src/modules/admin/*`), admin Firebase services, fleet tracking, route editor, announcements, settings |
| `feature/driver-tracking` | Member 2 | `src/modules/driver/DriverDashboard.jsx` & driver subcomponents (GPS / Simulation broadcasting, trip lifecycle, stop progression, driver alerts) |
| `feature/student-interface` | Member 3 | `src/modules/student/StudentDashboard.jsx` & student subcomponents (live bus tracking, ETA, waiting status toggle, notifications feed) |

---

## 2. Core Constants & Enums (`src/utils/constants.js`)

### User Roles (lowercase strings)
- `admin` — Transportation Administrator (provisioned via Firebase Console / existing Admin)
- `driver` — Bus Driver (authorized by Admin from a registered & email-verified account)
- `student` — Student (self-registration allowed)

### Account / Resource Statuses
- User / Driver / Student status: `'active' | 'inactive' | 'suspended'`
- Bus status: `'active' | 'inactive' | 'maintenance'`
- Route status: `'active' | 'inactive'`
- Waiting status: `'WAITING' | 'BOARDED' | 'CANCELLED'`

### Standardized Trip Statuses (`TRIP_STATUS`)
- `NOT_STARTED`
- `ON_ROUTE`
- `DELAYED`
- `BREAKDOWN`
- `COMPLETED`
- `CANCELLED`

### Tracking Modes (`TRACKING_MODE`)
- `LIVE_GPS`
- `SIMULATION`

### Notification Types (`NOTIFICATION_TYPE`)
- `SCHEDULE_CHANGE`
- `DELAY`
- `CANCELLATION`
- `EMERGENCY`
- `GENERAL`
- `TRIP_UPDATE`

### Live Telemetry Freshness Thresholds
- **Live:** `now - lastUpdated <= 30_000` (<= 30 seconds)
- **Stale:** `30_000 < now - lastUpdated <= 120_000` (30s – 2 min)
- **Offline:** `now - lastUpdated > 120_000` or missing `liveBuses/{busId}`

### Timestamps & IDs
- All timestamps (`timestamp`, `lastUpdated`, `startedAt`, `endedAt`, `updatedAt`) MUST be **Unix timestamps in milliseconds** (`Date.now()` or Firebase RTDB `serverTimestamp()`).
- All entity IDs (`busId`, `routeId`, `stopId`, `tripId`, `notificationId`, `uid`) MUST be **strings**.
- All unassigned references (`assignedBusId`, `driverId`, `routeId`, `busId`, `stopId`, `tripId`, `endedAt`) MUST be **`null`** (never `""` or `undefined`).

---

## 3. Firebase Realtime Database Schema

```text
users/{uid}
  name: string
  email: string
  role: "admin" | "driver" | "student"
  status: "active" | "inactive" | "suspended"
  authType?: "email" | "driver_id"   // "driver_id" for admin-issued Driver ID credentials
  driverCode?: string                // e.g. "DRV-101" when authType === "driver_id"

drivers/{uid}
  name: string
  email: string
  phone: string
  assignedBusId: string | null
  status: "active" | "inactive"
  authType?: "email" | "driver_id"
  driverCode?: string
  salary?: number
  salaryStatus?: "paid" | "pending"

students/{uid}
  name: string
  rollNumber: string                 // Roll number (student) or Faculty/Staff ID (faculty)
  passengerType?: "student" | "faculty"
  department?: string | null
  busId: string | null
  stopId: string | null
  annualFee?: number
  paidAmount?: number                // Admin-writeable only (enforced in RTDB rules)
  feeStatus?: "paid" | "partial" | "pending"
  busJoinedDate?: string             // "YYYY-MM-DD"
  busStoppedDate?: string | null     // "YYYY-MM-DD" when stopped/paused
  busResumeDate?: string | null      // "YYYY-MM-DD" when restarting
  busServiceState?: "ACTIVE" | "PAUSED" | "STOPPED"
  busLifecycleLog?: Record<string, { action: "JOINED" | "STOPPED" | "RESUMED", date: string, resumeDate?: string | null, note?: string | null, updatedAt: number }>
  status: "active" | "inactive"

buses/{busId}
  busNumber: string
  registrationNumber: string
  driverId: string | null
  routeId: string | null
  routeIds?: string[]          // Multi-route coverage plan when bus alternates between 2+ routes
  capacity: number
  status: "active" | "inactive" | "maintenance"
  departureTime: string        // "HH:mm" e.g. "07:30"

routes/{routeId}
  name: string
  origin: string
  destination: string          // Must terminate at configured college campus for morning routes
  status?: "active" | "inactive"
  departureTime?: string       // Optional route departure "HH:mm"
  stops/{stopId}
    name: string
    latitude: number
    longitude: number
    order: number              // 1-based ascending stop sequence
    scheduledTime: string      // "HH:mm"
    annualFee?: number         // Annual transport fee (INR) for this boarding stop

liveBuses/{busId}
  latitude: number
  longitude: number
  speedKmh: number
  heading: number              // 0–359 degrees
  accuracy: number             // meters
  currentStopIndex: number     // 0-based index into ordered stops
  completedStopIds?: Record<string, boolean>
  tripId: string | null
  status: TripStatus           // NOT_STARTED | ON_ROUTE | DELAYED | BREAKDOWN | COMPLETED | CANCELLED
  lastUpdated: number          // Unix ms (serverTimestamp())
  trackingMode: "LIVE_GPS" | "SIMULATION"

trips/{busId}/{tripId}
  driverId: string
  routeId: string
  startedAt: number            // Unix ms
  endedAt: number | null       // Unix ms or null while active
  status: TripStatus

notifications/global/{notificationId}
notifications/buses/{busId}/{notificationId}
  senderId: string             // Must equal auth.uid
  senderRole: "admin" | "driver"
  title: string
  message: string
  type: NotificationType
  stopId: string | null
  tripId: string | null
  timestamp: number            // Unix ms (serverTimestamp())

waitingStatus/{busId}/{uid}
  stopId: string
  tripId: string | null
  status: "WAITING" | "BOARDED" | "CANCELLED"
  isLate?: boolean
  holdMinutes?: number               // 1, 2, 5, or custom minutes (1–15)
  holdUntil?: number | null          // Unix ms timestamp until hold expires
  updatedAt: number                  // Unix ms (serverTimestamp())

dailyAttendance/{busId}/{dateKey}/{uid}   // dateKey = "YYYY-MM-DD" (today morning or tomorrow)
  stopId: string
  status: "COMING" | "NOT_COMING"
  updatedAt: number                  // Unix ms (serverTimestamp())

settings/college
  name: string
  latitude: number
  longitude: number
  address: string

settings/fees
  mode: "location_distance" | "location_zones"
  baseAnnualFee: number
  ratePerKmAnnual: number
  zones: Array<{ id: string, name: string, maxKm: number, annualFee: number }>

stopRequests/{uid}
  studentId: string
  studentName: string
  rollNumber: string
  passengerType: "student" | "faculty"
  department?: string | null
  busId: string
  busNumber: string
  routeId: string | null
  routeName: string
  stopName: string
  latitude: number
  longitude: number
  note?: string | null
  status: "PENDING" | "APPROVED" | "REJECTED"
  approvedStopId?: string
  approvedAnnualFee?: number
  rejectionReason?: string | null
  createdAt: number                  // Unix ms (serverTimestamp())
  reviewedAt?: number

busChats/{busId}/{dateKey}/{messageId} // dateKey = "YYYY-MM-DD" (temporary daily chat, stale keys purged daily)
  senderId: string
  senderName: string
  senderRole: "driver" | "student" | "faculty"
  text: string
  chatDate: string                   // "YYYY-MM-DD"
  timestamp: number                  // Unix ms (serverTimestamp())

feePayments/{uid}/{paymentId}
  studentId: string
  studentName: string
  rollNumber: string
  busNumber: string
  routeName: string
  stopName: string
  amount: number
  method: string                     // "UPI" | "Card" | "NetBanking"
  receiptNumber: string              // "CB-RCP-YYYYMMDD-XXXX"
  transactionRef: string
  annualFee: number
  paidBefore: number
  paidAfter: number
  balanceAfter: number
  status: "SUCCESS" | "FAILED"
  failureReason?: string | null
  timestamp: number
```

---

## 4. Security Rules & Authorization Model (`database.rules.json`)

1. **Email Verification Mandatory (with Admin-Issued Driver ID Exception):** Admins, Students, and Email-based Drivers require `auth != null && auth.token.email_verified === true`. Admin-provisioned Driver ID accounts (`users/{uid}/role === "driver"` and `authType === "driver_id"`) can only be created by a verified `admin` and are permitted operational driver access when `status === "active"`.
2. **Self-Registration Restricted:** New users registering via `/register` can ONLY create `users/{uid}` with `role: "student"`, `status: "active"`, and no `authType` field. Role escalation in `users/{uid}` is rejected by RTDB rules.
3. **Admin Initialization:** The initial administrator account must be created in Firebase Auth (or registered normally), verified, and manually assigned `"role": "admin"` inside `users/{uid}` via the Firebase Console.
4. **Driver Authorization:** Drivers never self-register as drivers. An existing Admin promotes a verified user account to `role: "driver"`, creates `drivers/{uid}`, and assigns their UID to a bus.
5. **Driver Write Scoping:** A driver can ONLY write `liveBuses/{busId}`, `trips/{busId}/{tripId}`, and `notifications/buses/{busId}/{notificationId}` when `buses/{busId}/driverId === auth.uid`.
6. **Student Privacy:** `students/{uid}` can ONLY be read by the student (`auth.uid === $uid`) or an `admin`. Other students and drivers cannot read private student records (`rollNumber`, personal details). Drivers see only `waitingStatus/{busId}` counts/stops.

---

## 5. Shared Module Exports

### `src/config/firebase.js`
- `export const auth` — Firebase Auth instance (or `null` if env unconfigured)
- `export const db` — Firebase Realtime Database instance (or `null` if env unconfigured)
- `export const app` — Firebase App instance
- `export const isFirebaseConfigured` — `boolean`

### `src/hooks/useAuth.js` & `src/context/AuthContext.jsx`
```js
const {
  user,                // Firebase Auth User | null
  profile,             // users/{uid} object { uid, name, email, role, status } | null
  loading,             // boolean
  isFirebaseConfigured,// boolean
  login,               // (email, password) => Promise<UserCredential>
  loginWithDriverId,   // (driverId, password) => Promise<UserCredential>
  isVerifiedForAccess, // boolean (emailVerified || admin-issued driver_id)
  registerStudent,     // ({ name, email, password, rollNumber }) => Promise<UserCredential>
  logout,              // () => Promise<void>
  resetPassword,       // (email) => Promise<void>
  resendVerification,  // () => Promise<void>
  refreshAuthUser,     // () => Promise<boolean>
} = useAuth();
```

### `src/components/shared/`
- `Button`, `Card`, `StatusIndicator`, `Modal`, `LoadingSpinner`, `Map`, `ProtectedRoute`, `EmptyState`, `Skeleton`

### `src/services/` (Shared RTDB Service Helpers)
- `src/services/busService.js` — Bus CRUD, driver assignment validation, real-time bus subscriptions
- `src/services/routeService.js` — Route CRUD, stop ordering, college destination helper
- `src/services/driverService.js` — Driver authorization, promotion, profile & bus assignment sync
- `src/services/studentService.js` — Student listing (admin), bus/stop assignment, profile lookup
- `src/services/fleetService.js` — `liveBuses`, `trips`, `waitingStatus` real-time subscriptions & trip history
- `src/services/notificationService.js` — Global & bus-specific announcement publishing & real-time feeds
- `src/services/settingsService.js` — `settings/college` read/write

---

## 6. Map Visualization Guidelines

- **Tiles:** OpenStreetMap (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
- **Schematic Routes vs Road Routing:** Route polylines drawn directly between consecutive `stops` coordinates are **schematic route paths** (straight-line segments connecting ordered stop coordinates), NOT turn-by-turn road navigation. UI badges and tooltips MUST clearly label schematic polylines as *"Schematic stop-to-stop path"* so users do not confuse them with road-snapped navigation.

---

## 7. Application Routes

| Path | Access | Description |
| :--- | :--- | :--- |
| `/` | Authenticated | Redirects to `/admin`, `/driver`, or `/student` based on `profile.role` |
| `/login` | Public | Email & password sign-in |
| `/register` | Public | Student self-registration (`role: "student"` enforced) |
| `/forgot-password` | Public | Password reset email flow |
| `/verify-email` | Authenticated (Unverified) | Prompts email verification with resend & check buttons |
| `/admin` | `admin` (verified) | Transportation Administrator Dashboard |
| `/driver` | `driver` (verified) | Bus Driver Dashboard (Member 2) |
| `/student` | `student` (verified) | Student Tracking Dashboard (Member 3) |
| `/unauthorized` | Public / Auth | Access denied / inactive account screen |

