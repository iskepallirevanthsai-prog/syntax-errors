import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { onValue, ref, set } from 'firebase/database';
import { auth, db, isFirebaseConfigured } from '../config/firebase';
import { driverIdToAuthEmail } from '../services/driverService';
import { ROLES, USER_STATUS } from '../utils/constants';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setLoading(false);
      setAuthReady(true);
      return;
    }

    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setEmailVerified(false);
        setProfile(null);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser.emailVerified));
      setLoading(true);

      const userRef = ref(db, `users/${firebaseUser.uid}`);
      unsubscribeProfile = onValue(
        userRef,
        (snapshot) => {
          if (snapshot.exists()) {
            setProfile({ uid: firebaseUser.uid, ...snapshot.val() });
          } else {
            setProfile(null);
          }
          setLoading(false);
          setAuthReady(true);
        },
        (error) => {
          console.error('[Catch Bus] Failed to load user profile:', error);
          setProfile(null);
          setLoading(false);
          setAuthReady(true);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const login = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await reload(cred.user);
    if (cred.user.emailVerified) {
      await cred.user.getIdToken(true);
    }
    setUser(auth.currentUser);
    setEmailVerified(Boolean(auth.currentUser?.emailVerified));
    return cred;
  }, []);

  const loginWithDriverId = useCallback(async (driverId, password) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const authEmail = driverIdToAuthEmail(driverId);
    const cred = await signInWithEmailAndPassword(auth, authEmail, password);
    await reload(cred.user);
    setUser(auth.currentUser);
    setEmailVerified(Boolean(auth.currentUser?.emailVerified));
    return cred;
  }, []);

  const registerStudent = useCallback(
    async ({
      name,
      email,
      password,
      rollNumber,
      passengerType = 'student',
      department = '',
    }) => {
      if (!auth || !db) throw new Error('Firebase is not configured.');
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanRoll = rollNumber.trim().toUpperCase();
      const cleanType = passengerType === 'faculty' ? 'faculty' : 'student';
      const cleanDept = String(department || '').trim();

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName });

      // Security rules strictly enforce role === 'student' for self-registration.
      await set(ref(db, `users/${cred.user.uid}`), {
        name: cleanName,
        email: cleanEmail,
        role: ROLES.STUDENT,
        status: USER_STATUS.ACTIVE,
      });

      await set(ref(db, `students/${cred.user.uid}`), {
        name: cleanName,
        rollNumber: cleanRoll,
        passengerType: cleanType,
        department: cleanDept || null,
        busId: null,
        stopId: null,
        status: USER_STATUS.ACTIVE,
      });

      await sendEmailVerification(cred.user);
      return cred;
    },
    []
  );

  const logout = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    setUser(null);
    setEmailVerified(false);
    setProfile(null);
  }, []);

  const resetPassword = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('No signed-in user.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth?.currentUser) return false;
    await reload(auth.currentUser);
    const verified = Boolean(auth.currentUser?.emailVerified);
    if (verified) {
      // Force-refresh ID token so RTDB security rules immediately see email_verified === true.
      await auth.currentUser.getIdToken(true);
    }
    setUser(auth.currentUser);
    setEmailVerified(verified);
    return verified;
  }, []);

  const isDriverIdAccount =
    profile?.role === ROLES.DRIVER && profile?.authType === 'driver_id';
  const isVerifiedForAccess = Boolean(emailVerified || isDriverIdAccount);

  const value = useMemo(
    () => ({
      user,
      emailVerified,
      isVerifiedForAccess,
      profile,
      loading: loading || !authReady,
      isFirebaseConfigured,
      login,
      loginWithDriverId,
      registerStudent,
      logout,
      resetPassword,
      resendVerification,
      refreshAuthUser,
    }),
    [
      user,
      emailVerified,
      isVerifiedForAccess,
      profile,
      loading,
      authReady,
      login,
      loginWithDriverId,
      registerStudent,
      logout,
      resetPassword,
      resendVerification,
      refreshAuthUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

