import { useState } from 'react';
import { AlertCircle, CheckCircle2, Compass, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { useAdminData } from '../../hooks/useAdminData';
import { resolveSosAlert } from '../../services/safetyService';
import { BUS_STATUS } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/formatters';
import { getGoogleMapsPinUrl } from '../../utils/googleMaps';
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
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [backupChoiceByAlert, setBackupChoiceByAlert] = useState({});
  const [resolvingSosId, setResolvingSosId] = useState('');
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
    sosAlerts,
    stats,
    loading,
    error,
  } = useAdminData();

  const openSosAlerts = (sosAlerts || []).filter((a) => a.status === 'OPEN');

  const handleResolveSos = async (alert) => {
    setResolvingSosId(alert.id);
    try {
      const backupNum = backupChoiceByAlert[alert.id] || '';
      await resolveSosAlert({
        alert,
        adminUid: user?.uid,
        backupBusNumber: backupNum,
      });
      toast.success(
        backupNum
          ? `Backup Bus ${backupNum} dispatched & SOS resolved!`
          : 'SOS Alert marked resolved.'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to resolve SOS alert.');
    } finally {
      setResolvingSosId('');
    }
  };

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

      {/* Live SOS & Breakdown Emergency Banner */}
      {openSosAlerts.length > 0 && (
        <div className="mb-5 space-y-2.5">
          {openSosAlerts.map((sos) => (
            <div
              key={sos.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50/90 p-4 text-xs text-red-950 shadow-xs"
            >
              <div className="min-w-0 space-y-1">
                <p className="flex items-center gap-1.5 font-bold text-[#DC2626]">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  ACTIVE {sos.type} ALERT — Bus {sos.busNumber || '—'} ({formatRelativeTime(sos.createdAt)})
                </p>
                <p className="font-semibold text-[#0F172A]">
                  Raised by: {sos.reporterName} ({sos.reporterRole})
                  {sos.stopName ? ` • Near ${sos.stopName}` : ''}
                </p>
                <p className="text-slate-700">{sos.message}</p>
                {sos.latitude && sos.longitude && (
                  <a
                    href={getGoogleMapsPinUrl(sos.latitude, sos.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block font-semibold text-[#2563EB] underline"
                  >
                    Open SOS GPS Location ({Number(sos.latitude).toFixed(5)},{' '}
                    {Number(sos.longitude).toFixed(5)})
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={backupChoiceByAlert[sos.id] || ''}
                  onChange={(e) =>
                    setBackupChoiceByAlert((prev) => ({
                      ...prev,
                      [sos.id]: e.target.value,
                    }))
                  }
                  className="h-9 rounded-xl border border-red-200 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">No backup bus needed</option>
                  {buses
                    .filter((b) => b.status === BUS_STATUS.ACTIVE && b.id !== sos.busId)
                    .map((b) => (
                      <option key={b.id} value={b.busNumber}>
                        Dispatch Backup: Bus {b.busNumber}
                      </option>
                    ))}
                </select>
                <Button
                  size="sm"
                  variant="danger"
                  loading={resolvingSosId === sos.id}
                  onClick={() => handleResolveSos(sos)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {backupChoiceByAlert[sos.id] ? 'Dispatch & Resolve' : 'Mark Resolved'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Main-Road Stop Notification Banner */}
      {stats.pendingStopRequestsCount > 0 && activeTab !== 'students' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              <strong>{stats.pendingStopRequestsCount} pending main-road boarding stop request(s)</strong>{' '}
              submitted by students — Driver or Admin can accept &amp; add them to the bus route.
            </span>
          </div>
          <Button size="sm" onClick={() => setActiveTab('students')}>
            Review &amp; Accept Stops
          </Button>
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
