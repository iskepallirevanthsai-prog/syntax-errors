import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut, ArrowLeft, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from './LoginPage';
import { USER_STATUS } from '../../utils/constants';

export default function UnauthorizedPage() {
  const { user, emailVerified, profile, logout } = useAuth();
  const navigate = useNavigate();

  const isSuspended = profile && profile.status !== USER_STATUS.ACTIVE;
  const isProfileMissing = Boolean(user && !profile);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const copyUid = () => {
    if (!user?.uid) return;
    navigator.clipboard.writeText(user.uid);
    toast.success('UID copied to clipboard');
  };

  return (
    <AuthLayout
      title={
        isSuspended
          ? 'Account Inactive'
          : isProfileMissing
          ? 'User Profile Missing in Database'
          : 'Access Restricted'
      }
      subtitle="You do not have permission to view the requested workspace."
    >
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          {isSuspended
            ? `Your account status is currently "${profile.status}". Contact the campus transportation administrator to reactivate your access.`
            : isProfileMissing
            ? 'Your Firebase Auth account signed in, but the users/{uid} profile node was deleted or not created in Realtime Database yet.'
            : 'Your current account role does not allow access to that page.'}
        </p>

        {user && (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs text-slate-600">
            <p>
              <strong>Signed in as:</strong> {user.email}
            </p>
            <p className="flex items-center justify-between gap-2">
              <span className="truncate">
                <strong>UID:</strong> <code className="font-mono">{user.uid}</code>
              </span>
              <button
                type="button"
                onClick={copyUid}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </p>
            <p>
              <strong>Current Role:</strong>{' '}
              <code className="font-mono">{profile?.role || 'missing in users/{uid}'}</code>
            </p>
            <p>
              <strong>Email Verified:</strong> {emailVerified ? 'Yes' : 'No'}
            </p>
          </div>
        )}

        {isProfileMissing && user && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-left text-[11px] text-blue-950">
            <p className="font-bold">To restore Admin in Firebase Console → Realtime Database:</p>
            <pre className="mt-1.5 overflow-x-auto rounded bg-white p-2 font-mono text-[10px] text-slate-800">
{`users/${user.uid}:
{
  "name": "${user.displayName || 'Transport Admin'}",
  "email": "${user.email}",
  "role": "admin",
  "status": "active"
}`}
            </pre>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          {user && profile?.role && !isSuspended && (
            <Link to={getDashboardPathByRole(profile.role)} className="flex-1">
              <Button variant="primary" className="w-full">
                <ArrowLeft className="h-4 w-4" />
                My Dashboard
              </Button>
            </Link>
          )}
          <Button variant="secondary" onClick={handleLogout} className="flex-1">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
