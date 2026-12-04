import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';

export default function ForgotPasswordPage() {
  const { resetPassword, isFirebaseConfigured } = useAuth();
  const location = useLocation();
  const initialMode = location.state?.mode === 'driver_id' ? 'driver_id' : 'email';

  const [mode, setMode] = useState(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [driverNotice, setDriverNotice] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setDriverNotice('');

    if (!isFirebaseConfigured) {
      toast.error('Firebase is not configured yet.');
      return;
    }

    const trimmed = identifier.trim();
    const looksLikeEmail = trimmed.includes('@');

    if (mode === 'driver_id' && !looksLikeEmail) {
      setDriverNotice(
        `Driver ID accounts (${trimmed.toUpperCase()}) do not use a personal email inbox. Ask your Transport Administrator to check or reissue your Driver ID credentials in Admin → Driver Management, or enter your registered Gmail below if your account was created with email.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(trimmed);
      setSent(true);
      toast.success('Password reset email sent!');
    } catch (err) {
      toast.error(err?.message || 'Unable to send password reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Recover access via email reset link or Driver ID recovery."
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-[#16A34A]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-slate-600">
            If an account exists for{' '}
            <strong className="text-[#0F172A]">{identifier.trim()}</strong>, a password
            reset link has been sent. Check your inbox and spam folder.
          </p>
          <Link to="/login" className="inline-block">
            <Button variant="primary">Return to Sign In</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setDriverNotice('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'email'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-500 hover:text-[#0F172A]'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              By Email
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('driver_id');
                setDriverNotice('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'driver_id'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-500 hover:text-[#0F172A]'
              }`}
            >
              <BadgeCheck className="h-3.5 w-3.5" />
              By Driver ID / Any
            </button>
          </div>

          {driverNotice && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <p className="leading-relaxed">{driverNotice}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-identifier"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {mode === 'driver_id'
                  ? 'Driver ID or Registered Email'
                  : 'Registered Email Address'}
              </label>
              <div className="relative">
                {mode === 'driver_id' ? (
                  <BadgeCheck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                ) : (
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                )}
                <input
                  id="reset-identifier"
                  type={mode === 'email' ? 'email' : 'text'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    mode === 'driver_id'
                      ? 'DRV-101 or driver@college.edu'
                      : 'you@college.edu'
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
                />
              </div>
            </div>

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              {mode === 'driver_id' && !identifier.includes('@')
                ? 'Check Recovery Options'
                : 'Send Reset Link'}
            </Button>
          </form>
        </div>
      )}

      <div className="mt-5 border-t border-slate-100 pt-4 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
