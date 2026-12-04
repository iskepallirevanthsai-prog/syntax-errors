import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

export default function AuthLayout({ title, subtitle, children }) {
  const { isFirebaseConfigured } = useAuth();

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Left Brand Panel (hidden on small screens) */}
      <div className="hidden w-5/12 flex-col justify-between bg-[#0F172A] p-10 text-white lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="h-12 w-12 rounded-xl bg-white object-contain p-1 shadow-lg"
            />
            <div>
              <h1 className="text-xl font-bold tracking-tight">Catch Bus</h1>
              <p className="text-xs text-slate-400">Track. Connect. Catch Your Bus.</p>
            </div>
          </div>

          <div className="mt-16 max-w-md space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              NEXATHON 2026 • Campus Fleet Platform
            </span>
            <h2 className="text-3xl font-bold leading-tight tracking-tight">
              Real-time college bus tracking without the guesswork.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Centralized telemetry, verified driver dispatch, interactive route management,
              and instant campus announcements — replacing ad-hoc WhatsApp updates and missed buses.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <div>
            <p className="font-semibold text-white">Administrators</p>
            <p className="mt-1">Fleet CRUD, routes & live oversight</p>
          </div>
          <div>
            <p className="font-semibold text-white">Drivers</p>
            <p className="mt-1">One-tap trip & GPS broadcasting</p>
          </div>
          <div>
            <p className="font-semibold text-white">Students</p>
            <p className="mt-1">Live bus map & stop alerts</p>
          </div>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-xs"
            />
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">Catch Bus</h1>
              <p className="text-xs text-slate-500">Track. Connect. Catch Your Bus.</p>
            </div>
          </div>

          {!isFirebaseConfigured && (
            <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-semibold">Firebase configuration required</p>
              <p className="mt-1 leading-relaxed">
                Copy <code className="rounded bg-amber-100 px-1 py-0.5">.env.example</code> to{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">.env.local</code> and add your
                Firebase Web App credentials to enable sign-in and Realtime Database sync.
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#0F172A]">{title}</h2>
              {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

