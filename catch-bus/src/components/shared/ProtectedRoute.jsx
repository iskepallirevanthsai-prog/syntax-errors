import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';
import { USER_STATUS } from '../../utils/constants';

export default function ProtectedRoute({ allowedRoles = [], children }) {
  const { user, isVerifiedForAccess, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullScreen label="Verifying session and permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isVerifiedForAccess) {
    return <Navigate to="/verify-email" replace />;
  }

  if (!profile || profile.status !== USER_STATUS.ACTIVE) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(profile.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}

