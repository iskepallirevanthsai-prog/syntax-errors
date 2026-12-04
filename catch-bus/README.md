# Catch Bus

**Tagline:** *Track. Connect. Catch Your Bus.*  
**Event:** NEXATHON 2026

Catch Bus is a centralized real-time college bus tracking and transportation management platform built with React, Vite, Tailwind CSS, Leaflet/OpenStreetMap, and Firebase (Authentication, Realtime Database, Hosting).

It eliminates missed college buses, unreliable WhatsApp location sharing, repeated phone calls to drivers, and manual fleet coordination across three distinct roles:

1. **Transportation Administrator** (`/admin`)
2. **Bus Driver** (`/driver`)
3. **Student** (`/student`)

---

## Tech Stack

- **Frontend:** React 19, JavaScript, Vite, Tailwind CSS v4, React Router DOM, Lucide React, React Hot Toast
- **Maps:** Leaflet, React Leaflet, OpenStreetMap tiles (zero paid APIs)
- **Backend & Hosting:** Firebase Authentication, Firebase Realtime Database, Firebase Hosting
- **PWA:** Vite PWA Plugin (`vite-plugin-pwa`)

---

## Project Structure

```text
catch-bus/
├── public/
├── docs/
│   └── CONTRACT.md          # Single source of truth for RTDB paths, exports & roles
├── src/
│   ├── components/shared/   # Button, Card, StatusIndicator, Modal, LoadingSpinner, Map, ProtectedRoute
│   ├── config/firebase.js   # Exports { app, auth, db, isFirebaseConfigured }
│   ├── context/AuthContext.jsx
│   ├── hooks/useAuth.js
│   ├── modules/
│   │   ├── admin/           # Transportation Administrator suite (feature/admin-backend)
│   │   ├── auth/            # Login, Student Registration, Verify Email, Forgot Password, Unauthorized
│   │   ├── driver/          # DriverDashboard.jsx (Member 2 — feature/driver-tracking)
│   │   └── student/         # StudentDashboard.jsx (Member 3 — feature/student-interface)
│   ├── services/            # Shared RTDB CRUD & live subscription helpers
│   └── utils/               # Constants, timestamps, Haversine & route helpers
├── database.rules.json      # Role-based RTDB security rules
├── firebase.json            # Firebase Hosting & RTDB config
├── .env.example             # Environment variable template
└── package.json
```

---

## Quick Start

### 1. Install Dependencies

```bash
cd catch-bus
npm install
```

### 2. Configure Firebase Environment

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Realtime Database** instance.
4. Register a **Web App** in Project Settings and copy the config values.
5. Copy `.env.example` to `.env.local` and paste your credentials:

```bash
cp .env.example .env.local
```

> **Security:** Never commit `.env`, `.env.local`, or service account JSON files.

### 3. Deploy Database Security Rules

Install the Firebase CLI (`npm install -g firebase-tools`), log in, and deploy RTDB rules:

```bash
firebase login
firebase init database   # select your Firebase project when prompted
firebase deploy --only database
```

### 4. Secure Initial Administrator Setup (Firebase Console)

Self-registration (`/register`) strictly creates **student** accounts. To create the first Transportation Administrator:

1. In **Firebase Console → Authentication → Users**, add the administrator user (or register via `/register`) and ensure the user's **email is verified**.
2. Copy the administrator's **UID**.
3. In **Firebase Console → Realtime Database**, create the node `users/<ADMIN_UID>`:

```json
{
  "name": "Transport Administrator",
  "email": "admin@college.edu",
  "role": "admin",
  "status": "active"
}
```

4. Sign in at `/login` with those credentials. You will be routed automatically to `/admin`.
5. From `/admin`, you can authorize verified user accounts as **drivers** and assign them to buses.

---

## Development & Build

```bash
npm run dev      # Start Vite development server
npm run build    # Production build into dist/
npm run preview  # Preview production build locally
```

---

## Firebase Hosting Deployment

```bash
npm run build
firebase deploy --only hosting,database
```

---

## Team Branching Workflow

- `main` — Shared starter foundation, auth, security rules, `docs/CONTRACT.md`
- `feature/admin-backend` — Member 1 (Administrator suite & shared Firebase services)
- `feature/driver-tracking` — Member 2 (`src/modules/driver/DriverDashboard.jsx`)
- `feature/student-interface` — Member 3 (`src/modules/student/StudentDashboard.jsx`)

Refer to [docs/CONTRACT.md](docs/CONTRACT.md) before modifying any database paths or shared exports.

