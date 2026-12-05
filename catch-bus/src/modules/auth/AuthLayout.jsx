import { Bus, GraduationCap, Navigation, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

export default function AuthLayout({ title, subtitle, children }) {
  const { isFirebaseConfigured } = useAuth();

  return (
    <div className="flex min-h-screen bg-transparent">
      {/* Left Brand Panel (hidden on small screens) */}
      <div className="relative hidden w-5/12 flex-col justify-between overflow-hidden bg-[#0F172A] p-10 text-white lg:flex">
        <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 -bottom-24 h-80 w-80 rounded-full bg-sky-500/15 blur-3xl" />

        <div className="relative z-10">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="glass-logo-3d h-12 w-12 rounded-2xl object-contain p-1"
            />
            <div>
              <h1 className="text-xl font-bold tracking-tight">Catch Bus</h1>
              <p className="text-xs text-slate-400">Track. Connect. Catch Your Bus.</p>
            </div>
          </div>

          <div className="mt-16 max-w-md space-y-6">
            <span className="glass-icon-3d-dark inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-blue-200">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-300" />
              Real-Time Campus Fleet Platform
            </span>
            <h2 className="text-3xl leading-tight font-bold tracking-tight">
              Real-time college bus tracking without the guesswork.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Centralized telemetry, verified driver dispatch, interactive road routing,
              custom stop requests, and instant campus alerts — all in one platform.
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
          <div>
            <div className="glass-icon-3d-dark mb-2 flex h-9 w-9 items-center justify-center rounded-xl text-blue-300">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <p className="font-semibold text-white">Administrators</p>
            <p className="mt-1">Fleet CRUD, routes &amp; live oversight</p>
          </div>
          <div>
            <div className="glass-icon-3d-dark mb-2 flex h-9 w-9 items-center justify-center rounded-xl text-emerald-300">
              <Navigation className="h-4 w-4" />
            </div>
            <p className="font-semibold text-white">Drivers</p>
            <p className="mt-1">One-tap trip &amp; GPS broadcasting</p>
          </div>
          <div>
            <div className="glass-icon-3d-dark mb-2 flex h-9 w-9 items-center justify-center rounded-xl text-sky-300">
              <GraduationCap className="h-4 w-4" />
            </div>
            <p className="font-semibold text-white">Students</p>
            <p className="mt-1">Live 3D bus map &amp; stop alerts</p>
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
              className="glass-logo-3d h-11 w-11 rounded-2xl object-contain p-0.5"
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

          <div className="rounded-2xl border border-white/80 bg-white/88 p-7 shadow-[0_18px_42px_-16px_rgba(15,23,42,0.16),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl">
            <div className="mb-6 flex items-start gap-3">
              <div className="glass-icon-3d-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                <Bus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0F172A]">{title}</h2>
                {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
              </div>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

