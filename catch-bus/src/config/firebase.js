import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredKeys = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'];

export const isFirebaseConfigured = requiredKeys.every((key) => {
  const value = firebaseConfig[key];
  return Boolean(value && !String(value).includes('your_'));
});

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
} else {
  console.warn(
    '[Catch Bus] Firebase environment variables are missing or contain placeholders. Copy .env.example to .env.local and add your Firebase Web App config.'
  );
}

/**
 * Secondary Auth instance used by admins when provisioning Driver ID credentials
 * so the active admin session is never signed out.
 */
export function getProvisionerAuth() {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured.');
  }
  const secondaryApp =
    getApps().find((a) => a.name === 'catch-bus-provisioner') ||
    initializeApp(firebaseConfig, 'catch-bus-provisioner');
  return getAuth(secondaryApp);
}

export { app, auth, db };
