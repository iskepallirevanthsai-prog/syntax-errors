import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Bell,
  Bus,
  CheckCircle2,
  Compass,
  Home,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  QrCode,
  Share2,
  ShieldAlert,
  User,
} from 'lucide-react';
import { BusChatBox, Button, Card, Skeleton, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { subscribeMyBoardingLog } from '../../services/safetyService';
import { cancelMyStopRequest } from '../../services/stopRequestService';
import { STOP_REQUEST_STATUS } from '../../utils/constants';
import { getLocalDateKey } from '../../utils/formatters';
import { useStudentBus } from './hooks/useStudentBus';
import { useStudentGps } from './hooks/useStudentGps';
import { useLiveBus } from './hooks/useLiveBus';
import { useNotifications } from './hooks/useNotifications';
import { clearStudentSelection } from './services/studentService';
import BusSelection from './components/BusSelection';
import BusDetails from './components/BusDetails';
import StudentMap from './components/StudentMap';
import RouteTimeline from './components/RouteTimeline';
import WaitingStatus from './components/WaitingStatus';
import NotificationCenter from './components/NotificationCenter';
import StudentProfile from './components/StudentProfile';
import FeePaymentModal from './components/FeePaymentModal';
import SafetyPassModal from './components/SafetyPassModal';
import MainRoadStopModal from './components/MainRoadStopModal';

const NAV_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'track', label: 'Track Bus', icon: MapIcon },
  { id: 'chat', label: 'Bus Chat', icon: MessageSquare },
  { id: 'notifications', label: 'Alerts', icon: Bell },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function StudentDashboard() {
  const { user, profile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('home');
  const [isChangingSelection, setIsChangingSelection] = useState(false);
  const [selectionInitialMethod, setSelectionInitialMethod] = useState('location_first');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [safetyModalTab, setSafetyModalTab] = useState(null); // null | 'qr' | 'parent' | 'sos'
  const [mainRoadStopOpen, setMainRoadStopOpen] = useState(false);
  const [boardingLog, setBoardingLog] = useState(null);

  const {
    studentRecord,
    buses,
    routes,
    assignedBus,
    assignedRoute,
    assignedStop,
    assignedStopIndex,
    driverName,
    college,
    stopRequest,
    payments,
    isApproved,
    needsOnboarding,
    loading,
    error,
  } = useStudentBus();

  const { liveBus, freshness } = useLiveBus(assignedBus?.id || null);

  const studentGps = useStudentGps({
    route: assignedRoute,
    assignedStop,
  });

  const todayKey = getLocalDateKey(0);
  useEffect(() => {
    if (!assignedBus?.id || !user?.uid) {
      setBoardingLog(null);
      return;
    }
    const unsub = subscribeMyBoardingLog(
      assignedBus.id,
      todayKey,
      user.uid,
      setBoardingLog,
      () => setBoardingLog(null)
    );
    return () => unsub();
  }, [assignedBus?.id, todayKey, user?.uid]);

  const {
    notifications,
    readSet,
    unreadCount,
    markAsRead,
    markAllRead,
    dismissNotification,
    clearReadNotifications,
  } = useNotifications({
    uid: user?.uid,
    busId: assignedBus?.id || null,
    stopId: assignedStop?.id || null,
  });

  const handleClearBusSelection = async () => {
    if (
      !window.confirm(
        'Remove your assigned bus and boarding stop? You can select a new bus anytime.'
      )
    ) {
      return;
    }
    try {
      await clearStudentSelection({
        uid: user?.uid,
        busId: assignedBus?.id || null,
      });
      toast.success('Bus and boarding stop assignment removed.');
    } catch (err) {
      toast.error(err?.message || 'Unable to remove assignment.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (!isApproved) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <Card className="w-full max-w-md text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-[#F59E0B]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            Pending Administrator Approval
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Your account status is currently{' '}
            <strong>{studentRecord?.status || profile?.status || 'pending'}</strong>.
            Please contact your college transportation administrator to activate access.
          </p>
          <Button variant="secondary" onClick={logout} className="mt-5 w-full">
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </Card>
      </div>
    );
  }

  if (needsOnboarding || isChangingSelection) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3.5">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.jpg"
                alt="Catch Bus Logo"
                className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-xs"
              />
              <div>
                <p className="text-sm font-bold text-[#0F172A]">Catch Bus</p>
                <p className="text-[11px] text-slate-500">Commuter Bus Selection</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </header>

        {error && (
          <div className="mx-auto mt-4 max-w-3xl px-4">
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-[#DC2626]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        )}

        <BusSelection
          uid={user?.uid}
          initialName={studentRecord?.name || profile?.name || ''}
          initialRollNumber={studentRecord?.rollNumber || ''}
          initialPassengerType={studentRecord?.passengerType || 'student'}
          initialDepartment={studentRecord?.department || ''}
          initialBusId={studentRecord?.busId || ''}
          initialStopId={studentRecord?.stopId || ''}
          initialMethod={selectionInitialMethod}
          existingStatus={studentRecord?.status}
          buses={buses}
          routes={routes}
          college={college}
          stopRequest={stopRequest}
          onComplete={() => {
            setIsChangingSelection(false);
            setSelectionInitialMethod('location_first');
            setActiveTab('home');
          }}
          onCancel={
            !needsOnboarding
              ? () => {
                  setIsChangingSelection(false);
                  setSelectionInitialMethod('location_first');
                }
              : undefined
          }
        />
      </div>
    );
  }

  const displayName = studentRecord?.name || profile?.name || 'Student';
  const firstName = displayName.split(' ')[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      {/* Top Sticky App Bar */}
      <header className="sticky top-0 z-30 border-b border-white/75 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Catch Bus Logo"
              className="glass-logo-3d h-10 w-10 rounded-2xl object-contain p-0.5"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-[#0F172A] sm:text-base">
                  Hi, {firstName}
                </h1>
                {studentRecord?.passengerType === 'faculty' && (
                  <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                    Faculty
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Bus {assignedBus?.busNumber} • {assignedStop?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSafetyModalTab('qr')}
              className="glass-icon-3d-green inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
              aria-label="Digital QR Pass"
              title="Digital Boarding QR Pass"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">QR Pass</span>
            </button>
            <button
              type="button"
              onClick={() => setSafetyModalTab('sos')}
              className="glass-icon-3d-red inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold"
              aria-label="SOS Emergency"
              title="SOS Emergency Alert"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">SOS</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className="glass-icon-3d-blue inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              aria-label="Bus Chat"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Chat Driver</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="glass-icon-3d relative rounded-xl p-2 text-slate-700"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-[#DC2626]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {stopRequest && stopRequest.status !== STOP_REQUEST_STATUS.APPROVED && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 text-xs ${
              stopRequest.status === STOP_REQUEST_STATUS.PENDING
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-red-200 bg-red-50 text-red-950'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StatusIndicator status={stopRequest.status} />
              <span>
                Custom stop <strong>{stopRequest.stopName}</strong> (Bus {stopRequest.busNumber})
                {stopRequest.status === STOP_REQUEST_STATUS.PENDING
                  ? ' is awaiting Bus Driver or Admin acceptance.'
                  : ` was declined${stopRequest.rejectionReason ? `: ${stopRequest.rejectionReason}` : '.'}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => cancelMyStopRequest(user?.uid).catch(() => {})}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              {stopRequest.status === STOP_REQUEST_STATUS.PENDING ? 'Cancel Request' : 'Dismiss'}
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <div className="space-y-5">
            {/* Quick Safety, QR Pass, Parent Live Link & Main-Road Stop Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 shadow-xs">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {boardingLog?.status === 'BOARDED' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#16A34A]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Boarded Today ✓
                  </span>
                ) : boardingLog?.status === 'DROPPED' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-[#2563EB]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Dropped Today ✓
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500">
                    Digital Boarding Pass &amp; Main-Road Stop Request
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSafetyModalTab('qr')}
                >
                  <QrCode className="h-3.5 w-3.5 text-[#16A34A]" />
                  QR Pass
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSafetyModalTab('parent')}
                >
                  <Share2 className="h-3.5 w-3.5 text-[#2563EB]" />
                  Parent Link
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setMainRoadStopOpen(true)}
                >
                  <Compass className="h-3.5 w-3.5 text-[#2563EB]" />
                  Add Main-Road Stop
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setSafetyModalTab('sos')}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  SOS
                </Button>
              </div>
            </div>

            <BusDetails
              bus={assignedBus}
              route={assignedRoute}
              assignedStop={assignedStop}
              assignedStopIndex={assignedStopIndex}
              driverName={driverName}
              studentRecord={studentRecord}
              liveBus={liveBus}
              freshness={freshness}
              studentGps={studentGps}
              onPayFee={() => {
                setSelectedReceipt(null);
                setPaymentModalOpen(true);
              }}
            />

            <WaitingStatus
              uid={user?.uid}
              busId={assignedBus?.id}
              stopId={assignedStop?.id}
              stopName={assignedStop?.name}
              liveBus={liveBus}
              studentRecord={studentRecord}
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <Card
                className="lg:col-span-7"
                title="Live Bus Preview"
                subtitle="Real-time OpenStreetMap tracking"
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setActiveTab('track')}
                  >
                    Full Map
                  </Button>
                }
              >
                <StudentMap
                  bus={assignedBus}
                  route={assignedRoute}
                  assignedStop={assignedStop}
                  liveBus={liveBus}
                  freshness={freshness}
                  college={college}
                  studentGps={studentGps}
                  heightClass="h-[280px]"
                />
              </Card>

              <div className="lg:col-span-5">
                <RouteTimeline
                  route={assignedRoute}
                  assignedStopId={assignedStop?.id}
                  liveBus={liveBus}
                  college={college}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'track' && (
          <div className="space-y-5">
            <Card
              title={`Live Tracking — Bus ${assignedBus?.busNumber || ''}`}
              subtitle={`${assignedRoute?.origin || ''} → ${assignedRoute?.destination || ''}`}
            >
              <StudentMap
                bus={assignedBus}
                route={assignedRoute}
                assignedStop={assignedStop}
                liveBus={liveBus}
                freshness={freshness}
                college={college}
                studentGps={studentGps}
                heightClass="h-[420px] sm:h-[480px]"
              />
            </Card>

            <BusDetails
              bus={assignedBus}
              route={assignedRoute}
              assignedStop={assignedStop}
              assignedStopIndex={assignedStopIndex}
              driverName={driverName}
              studentRecord={studentRecord}
              liveBus={liveBus}
              freshness={freshness}
              studentGps={studentGps}
              onPayFee={() => {
                setSelectedReceipt(null);
                setPaymentModalOpen(true);
              }}
            />

            <RouteTimeline
              route={assignedRoute}
              assignedStopId={assignedStop?.id}
              liveBus={liveBus}
              college={college}
            />
          </div>
        )}

        {activeTab === 'chat' && (
          <BusChatBox
            busId={assignedBus?.id}
            busNumber={assignedBus?.busNumber}
            currentUserId={user?.uid}
            currentUserName={studentRecord?.name || profile?.name || 'Student'}
            currentUserRole={
              studentRecord?.passengerType === 'faculty' ? 'faculty' : 'student'
            }
            heightClass="h-80 sm:h-96"
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationCenter
            notifications={notifications}
            readSet={readSet}
            unreadCount={unreadCount}
            assignedBusNumber={assignedBus?.busNumber}
            assignedStopId={assignedStop?.id}
            onMarkAsRead={markAsRead}
            onMarkAllRead={markAllRead}
            onDismissNotification={dismissNotification}
            onClearRead={clearReadNotifications}
          />
        )}

        {activeTab === 'profile' && (
          <StudentProfile
            user={user}
            profile={profile}
            studentRecord={studentRecord}
            assignedBus={assignedBus}
            assignedRoute={assignedRoute}
            assignedStop={assignedStop}
            stopRequest={stopRequest}
            payments={payments}
            collegeName={college?.name}
            onPayFee={() => {
              setSelectedReceipt(null);
              setPaymentModalOpen(true);
            }}
            onViewReceipt={(rcp) => {
              setSelectedReceipt(rcp);
              setPaymentModalOpen(true);
            }}
            onOpenQrPass={() => setSafetyModalTab('qr')}
            onOpenParentLink={() => setSafetyModalTab('parent')}
            onChangeSelection={() => {
              setSelectionInitialMethod('location_first');
              setIsChangingSelection(true);
            }}
            onRequestCustomStop={() => setMainRoadStopOpen(true)}
            onClearSelection={handleClearBusSelection}
            onLogout={logout}
          />
        )}
      </main>

      <SafetyPassModal
        isOpen={Boolean(safetyModalTab)}
        onClose={() => setSafetyModalTab(null)}
        initialTab={safetyModalTab || 'qr'}
        uid={user?.uid}
        studentRecord={studentRecord}
        profile={profile}
        bus={assignedBus}
        route={assignedRoute}
        stop={assignedStop}
        liveBus={liveBus}
        boardingLog={boardingLog}
        studentCoords={studentGps?.myCoords || null}
      />

      <MainRoadStopModal
        isOpen={mainRoadStopOpen}
        onClose={() => setMainRoadStopOpen(false)}
        uid={user?.uid}
        studentRecord={studentRecord}
        profile={profile}
        assignedBus={assignedBus}
        buses={buses}
        routes={routes}
        college={college}
        studentCoords={studentGps?.myCoords || null}
      />

      <FeePaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedReceipt(null);
        }}
        uid={user?.uid}
        studentRecord={studentRecord}
        bus={assignedBus}
        route={assignedRoute}
        stop={assignedStop}
        collegeName={college?.name}
        initialReceipt={selectedReceipt}
      />

      {/* Mobile-First Bottom Navigation Bar */}
      <nav
        aria-label="Student Navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/80 bg-white/85 shadow-[0_-10px_30px_-10px_rgba(15,23,42,0.12)] backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 py-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-[#2563EB]'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                <span
                  className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                    isActive ? 'glass-icon-3d-blue -translate-y-0.5' : 'glass-icon-3d'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.id === 'notifications' && unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white shadow-xs">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute top-0 h-0.5 w-10 rounded-full bg-[#2563EB]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
