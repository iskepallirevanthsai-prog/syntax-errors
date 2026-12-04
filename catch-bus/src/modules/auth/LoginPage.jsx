import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Lock, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../utils/constants';

export function getDashboardPathByRole(role) {
  switch (role) {
    case ROLES.ADMIN:
      return '/admin';
    case ROLES.DRIVER:
      return '/driver';
    case ROLES.STUDENT:
      return '/student';
    default:
      return '/unauthorized';
  }
}

export default function LoginPage() {
  const {
    user,
    isVerifiedForAccess,
    profile,
    loading,
    login,
    loginWithDriverId,
    isFirebaseConfigured,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('email'); // 'email' | 'driver_id'
  const [email, setEmail] = useState('');
  const [driverId, setDriverId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading || !user) return;
    if (!isVerifiedForAccess) {
      navigate('/verify-email', { replace: true });
      return;
    }
    if (profile?.role) {
      navigate(getDashboardPathByRole(profile.role), { replace: true });
    } else {
      // User is authenticated & verified, but users/{uid} node is missing in RTDB
      navigate('/unauthorized', { replace: true });
    }
  }, [user, isVerifiedForAccess, profile, loading, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isFirebaseConfigured) {
      setError('Firebase environment variables are not configured yet.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'driver_id') {
        await loginWithDriverId(driverId, password);
      } else {
        await login(email, password);
      }
      toast.success('Signed in successfully');
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError(
          mode === 'driver_id'
            ? 'Invalid Driver ID or password. Check with your transport administrator.'
            : 'Invalid email or password. Please check your credentials.'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.');
      } else {
        setError(err?.message || 'Unable to sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle={
        mode === 'driver_id'
          ? 'Sign in with the Driver ID and password issued by your administrator.'
          : 'Sign in with your verified college transport account.'
      }
    >
      {/* Mode Switcher */}
      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('email');
            setError('');
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
            mode === 'email'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-slate-500 hover:text-[#0F172A]'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          Email Login
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('driver_id');
            setError('');
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
            mode === 'driver_id'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-slate-500 hover:text-[#0F172A]'
          }`}
        >
          <BadgeCheck className="h-3.5 w-3.5" />
          Driver ID Login
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
            {error}
          </div>
        )}

        {mode === 'driver_id' ? (
          <div>
            <label
              htmlFor="login-driver-id"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Driver ID
            </label>
            <div className="relative">
              <BadgeCheck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-driver-id"
                type="text"
                required
                autoComplete="username"
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                placeholder="DRV-101"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm uppercase text-[#0F172A] placeholder:normal-case placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="text-xs font-semibold text-slate-700"
            >
              Password
            </label>
            <Link
              to="/forgot-password"
              state={{ mode }}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
            />
          </div>
        </div>

        <Button type="submit" loading={submitting} className="w-full" size="lg">
          {mode === 'driver_id' ? 'Sign In to Driver Portal' : 'Sign In'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
        {mode === 'driver_id' ? (
          <span>Driver ID credentials are issued by the Transport Administrator.</span>
        ) : (
          <>
            New student rider?{' '}
            <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
              Create a student account
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
