import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut, ArrowLeft } from 'lucide-react';
import AuthLayout from './AuthLayout';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { getDashboardPathByRole } from './LoginPage';
import { USER_STATUS } from '../../utils/constants';

export default function UnauthorizedPage() {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();

  const isSuspended = profile && profile.status !== USER_STATUS.ACTIVE;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout
      title={isSuspended ? 'Account Inactive' : 'Access Restricted'}
      subtitle="You do not have permission to view the requested workspace."
    >
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-[#DC2626]">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          {isSuspended
            ? `Your account status is currently "${profile.status}". Contact the campus transportation administrator to reactivate your access.`
            : 'Your role does not permit access to this route, or your user profile has not been initialized yet.'}
        </p>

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

