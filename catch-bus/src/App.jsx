import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { LoadingSpinner, ProtectedRoute } from './components/shared';
import LoginPage, { getDashboardPathByRole } from './modules/auth/LoginPage';
import RegisterPage from './modules/auth/RegisterPage';
import ForgotPasswordPage from './modules/auth/ForgotPasswordPage';
import VerifyEmailPage from './modules/auth/VerifyEmailPage';
import UnauthorizedPage from './modules/auth/UnauthorizedPage';
import { ROLES } from './utils/constants';

const AdminDashboard = lazy(() => import('./modules/admin/AdminDashboard'));
const DriverDashboard = lazy(() => import('./modules/driver/DriverDashboard'));
const StudentDashboard = lazy(() => import('./modules/student/StudentDashboard'));
const ParentTrackPage = lazy(() => import('./modules/student/ParentTrackPage'));

function RoleHomeRedirect() {
  const { user, isVerifiedForAccess, profile, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading Catch Bus..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isVerifiedForAccess) {
    return <Navigate to="/verify-email" replace />;
  }

  return <Navigate to={getDashboardPathByRole(profile?.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#0F172A',
              color: '#F8FAFC',
              fontSize: '13px',
              borderRadius: '10px',
            },
          }}
        />
        <Suspense fallback={<LoadingSpinner fullScreen label="Loading Catch Bus..." />}>
          <Routes>
            <Route path="/" element={<RoleHomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="/track/:shareToken" element={<ParentTrackPage />} />

            <Route
              path="/admin/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/driver/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.DRIVER]}>
                  <DriverDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/*"
              element={
                <ProtectedRoute allowedRoles={[ROLES.STUDENT]}>
                  <StudentDashboard />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

