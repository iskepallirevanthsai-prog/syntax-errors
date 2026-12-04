import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, GraduationCap, Hash, Info, Lock, Mail, User, Briefcase } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';

export default function RegisterPage() {
  const { registerStudent, isFirebaseConfigured } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    passengerType: 'student', // 'student' | 'faculty'
    name: '',
    rollNumber: '',
    department: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isFaculty = form.passengerType === 'faculty';

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isFirebaseConfigured) {
      setError('Firebase environment variables are not configured yet.');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudent({
        name: form.name,
        email: form.email,
        password: form.password,
        rollNumber: form.rollNumber,
        passengerType: form.passengerType,
        department: form.department,
      });
      toast.success('Account created! Please verify your email address.');
      navigate('/verify-email', { replace: true });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setError('An account with this email already exists.');
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password (at least 6 characters).');
      } else {
        setError(err?.message || 'Registration failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Commuter Registration"
      subtitle="Register as a Student or Faculty / Professor to track your college bus."
    >
      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <p>
          Students and Faculty / Professors register here for bus tracking access. Bus drivers
          sign in with Driver IDs issued by the Transportation Administrator.
        </p>
      </div>

      {/* Designation Selector */}
      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setForm((p) => ({ ...p, passengerType: 'student' }))}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
            !isFaculty
              ? 'bg-white text-[#2563EB] shadow-xs'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          Student
        </button>
        <button
          type="button"
          onClick={() => setForm((p) => ({ ...p, passengerType: 'faculty' }))}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
            isFaculty
              ? 'bg-white text-[#2563EB] shadow-xs'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          Faculty / Professor
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="reg-name" className="mb-1 block text-xs font-semibold text-slate-700">
            Full Name
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="reg-name"
              type="text"
              required
              value={form.name}
              onChange={handleChange('name')}
              placeholder={isFaculty ? 'Dr. Karuna Rao' : 'Aarav Sharma'}
              className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-roll" className="mb-1 block text-xs font-semibold text-slate-700">
              {isFaculty ? 'Faculty / Staff ID' : 'Roll Number'}
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reg-roll"
                type="text"
                required
                value={form.rollNumber}
                onChange={handleChange('rollNumber')}
                placeholder={isFaculty ? 'FAC-204' : '24CSE104'}
                className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm uppercase focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-dept" className="mb-1 block text-xs font-semibold text-slate-700">
              Department {isFaculty ? '*' : '(Optional)'}
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reg-dept"
                type="text"
                required={isFaculty}
                value={form.department}
                onChange={handleChange('department')}
                placeholder="CSE / ECE / MBA"
                className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="mb-1 block text-xs font-semibold text-slate-700">
            College Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={handleChange('email')}
              placeholder="name@college.edu"
              className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-pass" className="mb-1 block text-xs font-semibold text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reg-pass"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={handleChange('password')}
                placeholder="Min 6 chars"
                className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm" className="mb-1 block text-xs font-semibold text-slate-700">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reg-confirm"
                type="password"
                required
                minLength={6}
                value={form.confirmPassword}
                onChange={handleChange('confirmPassword')}
                placeholder="Repeat password"
                className="h-10 w-full rounded-lg border border-slate-300 pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <Button type="submit" loading={submitting} className="mt-2 w-full" size="lg">
          Create {isFaculty ? 'Faculty' : 'Student'} Account
        </Button>
      </form>

      <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
