import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from './LoginPage';

export default function VerifyEmailPage() {
  const { user, isVerifiedForAccess, profile, loading, resendVerification, refreshAuthUser, logout } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate('/login', { replace: true });
      return;
    }
    if (isVerifiedForAccess && profile?.role) {
      navigate(getDashboardPathByRole(profile.role), { replace: true });
    }
  }, [user, isVerifiedForAccess, profile, loading, navigate]);

  const handleCheck = async () => {
    setChecking(true);
    try {
      const verified = await refreshAuthUser();
      if (verified) {
        toast.success('Email verified! Redirecting...');
        navigate(getDashboardPathByRole(profile?.role), { replace: true });
      } else {
        toast('Email is not verified yet. Please click the link in your inbox.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not refresh verification status.');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await resendVerification();
      toast.success('Verification email sent!');
    } catch (err) {
      toast.error(err?.message || 'Unable to resend verification email right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Email verification is required before accessing operational bus data."
    >
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
          <MailCheck className="h-7 w-7" />
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          We sent a verification link to{' '}
          <strong className="text-[#0F172A]">{user?.email || 'your email'}</strong>.
          Open the link in your inbox, then click below to continue.
        </p>

        <div className="space-y-2.5">
          <Button onClick={handleCheck} loading={checking} className="w-full" size="lg">
            <RefreshCw className="h-4 w-4" />
            I&apos;ve Verified — Continue
          </Button>

          <Button
            variant="secondary"
            onClick={handleResend}
            loading={resending}
            className="w-full"
          >
            Resend Verification Email
          </Button>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#DC2626]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out and switch account
        </button>
      </div>
    </AuthLayout>
  );
}

