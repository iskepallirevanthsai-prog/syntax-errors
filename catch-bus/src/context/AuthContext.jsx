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
import { ROLES, USER_STATUS } from '../utils/constants';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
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
        setProfile(null);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      setUser(firebaseUser);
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
    setUser(auth.currentUser);
    return cred;
  }, []);

  const registerStudent = useCallback(async ({ name, email, password, rollNumber }) => {
    if (!auth || !db) throw new Error('Firebase is not configured.');
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanRoll = rollNumber.trim().toUpperCase();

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
      busId: null,
      stopId: null,
      status: USER_STATUS.ACTIVE,
    });

    await sendEmailVerification(cred.user);
    return cred;
  }, []);

  const logout = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    setUser(null);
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
    const refreshed = auth.currentUser;
    setUser({ ...refreshed });
    return Boolean(refreshed?.emailVerified);
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile,
      loading: loading || !authReady,
      isFirebaseConfigured,
      login,
      registerStudent,
      logout,
      resetPassword,
      resendVerification,
      refreshAuthUser,
    }),
    [
      user,
      profile,
      loading,
      authReady,
      login,
      registerStudent,
      logout,
      resetPassword,
      resendVerification,
      refreshAuthUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

