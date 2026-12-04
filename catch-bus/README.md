# Catch Bus

**Tagline:** *Track. Connect. Catch Your Bus.*  
**Event:** NEXATHON 2026 | **Version:** `v1.0.0`

Catch Bus is a centralized real-time college bus tracking, fee management, and fleet operations platform built with React, Vite, Tailwind CSS, Leaflet/OpenStreetMap, and Firebase (Authentication, Realtime Database, Hosting).

It eliminates missed college buses, unreliable WhatsApp location sharing, repeated phone calls to drivers, and manual fleet coordination across three distinct portals:

1. **Transportation Administrator** (`/admin`) — Live fleet map, bus & route CRUD (auto location lookup, origin-based stop times, location/zone annual fees, route rosters), Driver ID & salary management, pending fee reminders, trip history, and global/bus announcements.
2. **Bus Driver** (`/driver`) — Driver ID + password sign-in, Live GPS or Simulation tracking, automatic **500m** approaching & arrival alerts, per-stop Present counts, Late Hold (`1/2/5/custom` min) pause/resume controls, monthly salary view, and daily alert auto-cleanup.
3. **Student & Faculty / Professor** (`/student`) — Dual onboarding (Select Location First with GPS nearest-stop suggestion, or Select Bus First), live map tracking with `LIVE / STALE / OFFLINE` indicators, straight-line ETA & `STOP PASSED` detection, **Present / Coming** check-in, **Late Hold** requests, **This Morning & Tomorrow** daily travel plan, annual fee summary, and real-time notifications.

---

## Tech Stack

- **Frontend:** React 19, JavaScript, Vite, Tailwind CSS v4, React Router DOM, Lucide React, React Hot Toast
- **Maps & Geocoding:** Leaflet, React Leaflet, OpenStreetMap tiles & Nominatim reverse geocoding (zero paid APIs)
- **Backend & Hosting:** Firebase Authentication, Firebase Realtime Database, Firebase Hosting
- **PWA:** Vite PWA Plugin (`vite-plugin-pwa`)

---

## Project Structure

```text
catch-bus/
├── public/
├── docs/
│   ├── CONTRACT.md          # Single source of truth for RTDB paths, exports & roles
│   └── PRESENTATION.md      # 12-slide hackathon presentation deck & scripts
├── src/
│   ├── components/shared/   # Button, Card, StatusIndicator, Modal, LoadingSpinner, Map, ProtectedRoute
│   ├── config/firebase.js   # Exports { app, auth, db, getProvisionerAuth, isFirebaseConfigured }
│   ├── context/AuthContext.jsx
│   ├── hooks/
│   │   ├── useAuth.js
│   │   └── useAdminData.js
│   ├── modules/
│   │   ├── admin/           # Transportation Administrator suite
│   │   ├── auth/            # Login (Email + Driver ID), Commuter Registration, Verify Email, Forgot Password
│   │   ├── driver/          # DriverDashboard.jsx
│   │   └── student/         # StudentDashboard.jsx, components, hooks, services, distance utils
│   ├── services/            # Shared RTDB CRUD, driver portal, fleet, route, fee & notification services
│   └── utils/               # Constants, timestamps, route timing/fee helpers & reverse geocoding
├── database.rules.json      # Role-based RTDB security rules
├── firebase.json            # Firebase Hosting & RTDB config
├── .env.example             # Environment variable template
└── package.json
```

---

## How to Run the Web Application

### Prerequisites
- **Node.js 20+ (LTS)** and **npm**
- A **Firebase project** with Authentication (`Email/Password`) and `Realtime Database` enabled

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/iskepallirevanthsai-prog/syntax-errors.git
cd syntax-errors/catch-bus
npm install
```

*(On Windows PowerShell if `.ps1` scripts are restricted, use `npm.cmd install` and `npm.cmd run dev`.)*

### 2. Configure Firebase Environment (`.env.local`)

1. In [Firebase Console](https://console.firebase.google.com/), open **Project Settings → General → Your apps → Web app (`</>`)**.
2. Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:

```bash
cp .env.example .env.local
```

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://your_project-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=your_project
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

> **Security:** Never commit `.env`, `.env.local`, or service account JSON files.

### 3. Publish Realtime Database Security Rules

**Option A — Firebase Console (fastest):**
1. Open [database.rules.json](database.rules.json) and copy its entire contents.
2. Go to **Firebase Console → Realtime Database → Rules**, paste the rules, and click **Publish**.

**Option B — Firebase CLI:**
```bash
npm install -g firebase-tools
firebase login
firebase init database
firebase deploy --only database
```

### 4. Start the Web App Locally

```bash
npm run dev
# Windows PowerShell: npm.cmd run dev
```

Open **http://localhost:5173/** in your browser.

---

## Using the Three Portals

### 1. Initial Administrator Setup (`/admin`)
1. Open **http://localhost:5173/register**, sign up as a commuter, and click the email verification link sent to your inbox.
2. Copy your user **UID** from **Firebase Console → Authentication → Users** (or from the `/unauthorized` screen if visiting `/admin`).
3. In **Firebase Console → Realtime Database → Data**, under `users/<ADMIN_UID>`, set `"role": "admin"` and `"status": "active"`.
4. Sign in at **http://localhost:5173/login** → opens `/admin`.
5. Configure **Settings** (Campus Location Pin + Annual Fee Policy), **Route Management** (click map to drop stops with auto-naming, times & fees), **Bus Management**, and **Driver Management**.

### 2. Driver Portal (`/driver`)
1. In `/admin` → **Driver Management**, click **Create Driver ID** to issue a `Driver ID` (e.g., `DRV-101`), password, salary, and assigned bus.
2. The driver opens **http://localhost:5173/login**, chooses **Driver ID Login**, and enters their ID + password (no email needed).
3. Tap **Start Trip** (Simulation Mode or Live GPS) to stream coordinates, trigger automatic 500m stop alerts, see Present counts & Late Hold requests, and complete trips.

### 3. Student & Faculty Portal (`/student`)
1. Open **http://localhost:5173/register**, select **Student** or **Faculty / Professor**, verify your email, and sign in at `/login`.
2. Choose your bus & boarding stop using **Detect My Location (GPS)**, **Select Location First**, or **Select Bus First**.
3. Track live bus movement, view annual fee balance, mark **This Morning / Tomorrow** travel plans, tap **I Am Present / Coming**, or request a **Late Hold (`1/2/5/custom` min)**.

---

## Production Build & Firebase Hosting Deployment

```bash
npm run build      # Generates optimized dist/ + PWA service worker
npm run preview    # Preview production bundle locally
firebase deploy --only hosting,database
```

---

## Team Branching & Documentation

- `main` — Complete integrated release (`v1.0.0`)
- `feature/admin-backend` — Member 1 (Architecture, Auth, Rules, Admin & Driver integration)
- `feature/student-interface` — Member 3 (Student/Faculty portal & `docs/PRESENTATION.md`)
- Integration contract: [docs/CONTRACT.md](docs/CONTRACT.md)
- Hackathon deck: [docs/PRESENTATION.md](docs/PRESENTATION.md)
