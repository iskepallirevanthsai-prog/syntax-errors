import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAdminData } from '../../hooks/useAdminData';
import AdminLayout from './AdminLayout';
import OverviewSection from './OverviewSection';
import LiveFleetSection from './LiveFleetSection';
import BusManagementSection from './BusManagementSection';
import DriverManagementSection from './DriverManagementSection';
import RouteManagementSection from './RouteManagementSection';
import StudentManagementSection from './StudentManagementSection';
import AnnouncementsSection from './AnnouncementsSection';
import TripHistorySection from './TripHistorySection';
import SettingsSection from './SettingsSection';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const {
    buses,
    drivers,
    users,
    routes,
    students,
    liveBuses,
    trips,
    dailyAttendance,
    notifications,
    collegeSettings,
    feeSettings,
    stopRequests,
    feePayments,
    stats,
    loading,
    error,
  } = useAdminData();

  return (
    <AdminLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      collegeName={collegeSettings?.name}
      activeBusCount={stats.activeBuses}
      pendingStopRequestsCount={stats.pendingStopRequestsCount}
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-[#DC2626]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Database Synchronization Notice</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <OverviewSection
          stats={stats}
          buses={buses}
          drivers={drivers}
          routes={routes}
          liveBuses={liveBuses}
          notifications={notifications}
          trips={trips}
          collegeSettings={collegeSettings}
          loading={loading}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'live-fleet' && (
        <LiveFleetSection
          buses={buses}
          drivers={drivers}
          routes={routes}
          liveBuses={liveBuses}
          collegeSettings={collegeSettings}
        />
      )}

      {activeTab === 'buses' && (
        <BusManagementSection
          buses={buses}
          drivers={drivers}
          routes={routes}
          students={students}
          liveBuses={liveBuses}
        />
      )}

      {activeTab === 'drivers' && (
        <DriverManagementSection
          drivers={drivers}
          users={users}
          buses={buses}
        />
      )}

      {activeTab === 'routes' && (
        <RouteManagementSection
          routes={routes}
          buses={buses}
          students={students}
          collegeSettings={collegeSettings}
          feeSettings={feeSettings}
        />
      )}

      {activeTab === 'students' && (
        <StudentManagementSection
          students={students}
          users={users}
          buses={buses}
          routes={routes}
          stopRequests={stopRequests}
          feePayments={feePayments}
          dailyAttendance={dailyAttendance}
          collegeSettings={collegeSettings}
          feeSettings={feeSettings}
        />
      )}

      {activeTab === 'announcements' && (
        <AnnouncementsSection
          buses={buses}
          notifications={notifications}
        />
      )}

      {activeTab === 'trips' && (
        <TripHistorySection
          trips={trips}
          buses={buses}
          drivers={drivers}
          routes={routes}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsSection
          collegeSettings={collegeSettings}
          feeSettings={feeSettings}
          users={users}
        />
      )}
    </AdminLayout>
  );
}
