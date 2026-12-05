import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Compass,
  Download,
  Edit2,
  IndianRupee,
  MapPin,
  Receipt,
  Search,
  Shield,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Map,
  Modal,
  StatusIndicator,
} from '../../components/shared';
import { ReceiptPreviewCard } from '../student/components/FeePaymentModal';
import { useAuth } from '../../hooks/useAuth';
import { useRoadRoute } from '../../hooks/useRoadRoute';
import { publishAnnouncement } from '../../services/notificationService';
import {
  approveCustomStopRequest,
  findNearestRouteInsertIndex,
  rejectCustomStopRequest,
} from '../../services/stopRequestService';
import { deleteStudent, updateStudentAssignment } from '../../services/studentService';
import {
  NOTIFICATION_TYPE,
  ROLES,
  STOP_REQUEST_STATUS,
  USER_STATUS,
} from '../../utils/constants';
import {
  computeProRataAnnualFee,
  computeStopAnnualFee,
  estimateMonthsSince,
  formatCurrencyINR,
  formatRelativeTime,
  getLocalDateKey,
} from '../../utils/formatters';
import { exportCommuterLogToExcel } from '../../utils/exportExcel';

export default function StudentManagementSection({
  students,
  users = [],
  buses,
  routes,
  stopRequests = [],
  feePayments = {},
  dailyAttendance = {},
  collegeSettings,
  feeSettings,
}) {
  const { user, profile } = useAuth();
  const [search, setSearch] = useState('');
  const [busFilter, setBusFilter] = useState('all');
  const [routeFilter, setRouteFilter] = useState('all');
  const [attendanceDate, setAttendanceDate] = useState(() => getLocalDateKey(0));
  const [thresholdPct, setThresholdPct] = useState(50);
  const [sendingReminder, setSendingReminder] = useState(false);

  const [editingStudent, setEditingStudent] = useState(null);
  const [form, setForm] = useState({
    name: '',
    rollNumber: '',
    passengerType: 'student',
    department: '',
    busId: '',
    stopId: '',
    annualFee: 0,
    paidAmount: 0,
    feeAdjustmentNote: '',
    busJoinedDate: '',
    busStoppedDate: '',
    busResumeDate: '',
    busServiceState: 'ACTIVE',
    status: USER_STATUS.ACTIVE,
  });
  const [proRataForm, setProRataForm] = useState({
    enabled: false,
    oldAnnualFee: 0,
    newStopAnnualFee: 0,
    monthsUsed: 0,
    totalMonths: 12,
  });
  const [saving, setSaving] = useState(false);

  const [reviewingRequest, setReviewingRequest] = useState(null);
  const [reviewForm, setReviewForm] = useState({
    stopName: '',
    insertIndex: 0,
    annualFee: 0,
    monthsUsed: 0,
    totalMonths: 12,
    rejectionReason: '',
  });
  const [reviewBusy, setReviewBusy] = useState(false);
  const [receiptsModalStudent, setReceiptsModalStudent] = useState(null);

  const busMap = useMemo(
    () => Object.fromEntries(buses.map((b) => [b.id, b])),
    [buses]
  );
  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  const userMap = useMemo(
    () => Object.fromEntries(users.map((u) => [u.uid, u])),
    [users]
  );

  // Exclude admin/driver accounts from student management so an admin can never accidentally delete themselves
  const studentOnlyList = useMemo(() => {
    return students.filter((st) => {
      if (st.uid === user?.uid) return false;
      const u = userMap[st.uid];
      if (u && u.role && u.role !== ROLES.STUDENT) return false;
      return true;
    });
  }, [students, user?.uid, userMap]);

  // Enrich each student with resolved stop annual fee, paid amount, attendance & bus lifecycle dates
  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);

  const enrichedStudents = useMemo(() => {
    return studentOnlyList.map((st) => {
      const bus = busMap[st.busId] || null;
      const route = bus?.routeId ? routeMap[bus.routeId] || null : null;
      const stop = route?.orderedStops?.find((sp) => sp.id === st.stopId) || null;
      const annualFee =
        st.annualFee !== undefined && st.annualFee !== null
          ? Number(st.annualFee)
          : Number(stop?.annualFee || 0);
      const paidAmount = Math.max(0, Number(st.paidAmount || 0));
      const pendingAmount = Math.max(0, annualFee - paidAmount);
      const creditAmount = Math.max(0, paidAmount - annualFee);
      const pendingPct =
        annualFee > 0 ? Math.round((pendingAmount / annualFee) * 100) : 0;

      const busDaily = st.busId ? dailyAttendance?.[st.busId] || {} : {};
      const todayAttendanceStatus = busDaily?.[todayKey]?.[st.uid]?.status || 'Not Marked';
      const tomorrowAttendanceStatus = busDaily?.[tomorrowKey]?.[st.uid]?.status || 'Not Marked';
      const selectedDateAttendanceStatus =
        busDaily?.[attendanceDate]?.[st.uid]?.status || 'Not Marked';

      return {
        ...st,
        bus,
        route,
        stop,
        resolvedAnnualFee: annualFee,
        resolvedPaidAmount: paidAmount,
        pendingAmount,
        creditAmount,
        pendingPct,
        todayAttendanceStatus,
        tomorrowAttendanceStatus,
        selectedDateAttendanceStatus,
      };
    });
  }, [studentOnlyList, busMap, routeMap, dailyAttendance, todayKey, tomorrowKey, attendanceDate]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedStudents.filter((s) => {
      if (busFilter !== 'all' && s.busId !== busFilter) return false;
      if (routeFilter !== 'all' && s.route?.id !== routeFilter) return false;
      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNumber || '').toLowerCase().includes(q) ||
        String(s.department || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedStudents, search, busFilter, routeFilter]);

  const feeSummary = useMemo(() => {
    let totalExpected = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let commutersWithPending = 0;

    filteredStudents.forEach((s) => {
      totalExpected += s.resolvedAnnualFee;
      totalPaid += s.resolvedPaidAmount;
      totalPending += s.pendingAmount;
      if (s.pendingAmount > 0) commutersWithPending += 1;
    });

    const overallPendingPct =
      totalExpected > 0 ? Math.round((totalPending / totalExpected) * 100) : 0;
    const unpaidSharePct =
      filteredStudents.length > 0
        ? Math.round((commutersWithPending / filteredStudents.length) * 100)
        : 0;

    return {
      totalExpected,
      totalPaid,
      totalPending,
      commutersWithPending,
      overallPendingPct,
      unpaidSharePct,
    };
  }, [filteredStudents]);

  const availableStopsForForm = useMemo(() => {
    if (!form.busId) return [];
    const bus = busMap[form.busId];
    if (!bus?.routeId) return [];
    return routeMap[bus.routeId]?.orderedStops || [];
  }, [form.busId, busMap, routeMap]);

  const editProRataPreview = useMemo(() => {
    if (!proRataForm.enabled) return null;
    return computeProRataAnnualFee({
      oldAnnualFee: proRataForm.oldAnnualFee,
      newAnnualFee: proRataForm.newStopAnnualFee,
      monthsUsed: proRataForm.monthsUsed,
      totalMonths: proRataForm.totalMonths,
      paidAmount: form.paidAmount,
    });
  }, [proRataForm, form.paidAmount]);

  const openEdit = (student) => {
    const oldFee = student.resolvedAnnualFee ?? 0;
    const estMonths = student.stopAssignedAt
      ? estimateMonthsSince(student.stopAssignedAt)
      : 0;
    setEditingStudent(student);
    setForm({
      name: student.name || '',
      rollNumber: student.rollNumber || '',
      passengerType: student.passengerType === 'faculty' ? 'faculty' : 'student',
      department: student.department || '',
      busId: student.busId || '',
      stopId: student.stopId || '',
      annualFee: oldFee,
      paidAmount: student.resolvedPaidAmount ?? 0,
      feeAdjustmentNote: student.feeAdjustmentNote || '',
      busJoinedDate: student.busJoinedDate || '',
      busStoppedDate: student.busStoppedDate || '',
      busResumeDate: student.busResumeDate || '',
      busServiceState: student.busServiceState || 'ACTIVE',
      status: student.status || USER_STATUS.ACTIVE,
    });
    setProRataForm({
      enabled: false,
      oldAnnualFee: oldFee,
      newStopAnnualFee: oldFee,
      monthsUsed: estMonths,
      totalMonths: 12,
    });
  };

  const applyProRataValues = (nextProRata) => {
    const calc = computeProRataAnnualFee({
      oldAnnualFee: nextProRata.oldAnnualFee,
      newAnnualFee: nextProRata.newStopAnnualFee,
      monthsUsed: nextProRata.monthsUsed,
      totalMonths: nextProRata.totalMonths,
      paidAmount: form.paidAmount,
    });
    setForm((p) => ({
      ...p,
      annualFee: calc.adjustedAnnualFee,
      feeAdjustmentNote: calc.note || '',
    }));
  };

  const handleStopChangeInForm = (stopId) => {
    const chosenStop = availableStopsForForm.find((sp) => sp.id === stopId);
    const newStopFee =
      chosenStop?.annualFee !== undefined ? Number(chosenStop.annualFee) : Number(form.annualFee) || 0;
    const oldFee = editingStudent?.resolvedAnnualFee || 0;
    const changedFromPrevStop = Boolean(
      editingStudent?.stopId && editingStudent.stopId !== stopId && oldFee > 0
    );

    if (changedFromPrevStop) {
      const nextProRata = {
        ...proRataForm,
        enabled: true,
        oldAnnualFee: oldFee,
        newStopAnnualFee: newStopFee,
      };
      setProRataForm(nextProRata);
      const calc = computeProRataAnnualFee({
        oldAnnualFee: nextProRata.oldAnnualFee,
        newAnnualFee: newStopFee,
        monthsUsed: nextProRata.monthsUsed,
        totalMonths: nextProRata.totalMonths,
        paidAmount: form.paidAmount,
      });
      setForm((p) => ({
        ...p,
        stopId,
        annualFee: nextProRata.monthsUsed > 0 ? calc.adjustedAnnualFee : newStopFee,
        feeAdjustmentNote: nextProRata.monthsUsed > 0 ? calc.note || '' : '',
      }));
      return;
    }

    setForm((p) => ({
      ...p,
      stopId,
      annualFee: newStopFee,
      feeAdjustmentNote: '',
    }));
    setProRataForm((pr) => ({ ...pr, newStopAnnualFee: newStopFee }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSaving(true);
    try {
      const stopChanged =
        editingStudent.busId !== form.busId || editingStudent.stopId !== form.stopId;
      await updateStudentAssignment(editingStudent.uid, {
        ...form,
        stopChanged,
        existingStopAssignedAt: editingStudent.stopAssignedAt || null,
      });
      toast.success(`Commuter ${form.rollNumber.toUpperCase()} updated.`);
      setEditingStudent(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to update student.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMarkPaid = async (st) => {
    try {
      await updateStudentAssignment(st.uid, {
        name: st.name,
        rollNumber: st.rollNumber,
        passengerType: st.passengerType || 'student',
        department: st.department || '',
        busId: st.busId || null,
        stopId: st.stopId || null,
        annualFee: st.resolvedAnnualFee,
        paidAmount: st.resolvedAnnualFee,
        status: st.status || USER_STATUS.ACTIVE,
      });
      toast.success(`Marked ${st.name}'s annual fee as Paid.`);
    } catch (err) {
      toast.error(err?.message || 'Unable to record full payment.');
    }
  };

  const handleDeleteStudent = async (student) => {
    if (student.uid === user?.uid || userMap[student.uid]?.role === ROLES.ADMIN) {
      toast.error('Administrator accounts cannot be deleted from Student Management.');
      return;
    }
    if (
      !window.confirm(
        `Remove commuter "${student.name}" (${student.rollNumber}) from Catch Bus records?`
      )
    ) {
      return;
    }
    try {
      await deleteStudent(student);
      toast.success(`${student.name} removed.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete student.');
    }
  };

  const handleSendFeeReminder = async () => {
    if (!user?.uid) return;
    if (feeSummary.totalPending <= 0) {
      toast('No pending fees in the selected filter.');
      return;
    }

    const scope = busFilter !== 'all' ? 'bus' : 'global';
    const busObj = busFilter !== 'all' ? busMap[busFilter] : null;
    const title = busObj
      ? `Bus ${busObj.busNumber} Transport Fee Clearance Notice`
      : 'Annual College Bus Fee Clearance Reminder';

    const message = `Pending transport fees stand at ${formatCurrencyINR(
      feeSummary.totalPending
    )} (${feeSummary.overallPendingPct}% unpaid across ${
      feeSummary.commutersWithPending
    } commuters). All students/faculty with pending balances are requested to clear their annual bus fee immediately.`;

    setSendingReminder(true);
    try {
      await publishAnnouncement({
        scope,
        busId: scope === 'bus' ? busFilter : null,
        senderId: user.uid,
        senderRole: profile?.role || ROLES.ADMIN,
        title,
        message,
        type: NOTIFICATION_TYPE.GENERAL,
      });
      toast.success(
        scope === 'bus'
          ? `Fee clearance reminder sent to Bus ${busObj?.busNumber}!`
          : 'Fee clearance reminder broadcast to all students!'
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to send fee reminder.');
    } finally {
      setSendingReminder(false);
    }
  };

  const meetsThreshold = feeSummary.overallPendingPct >= Number(thresholdPct);

  const pendingStopRequests = useMemo(
    () => stopRequests.filter((r) => r.status === STOP_REQUEST_STATUS.PENDING),
    [stopRequests]
  );

  const reviewBus = reviewingRequest ? busMap[reviewingRequest.busId] || null : null;
  const reviewRoute = reviewBus?.routeId ? routeMap[reviewBus.routeId] || null : null;

  const reviewWaypoints = useMemo(() => {
    const stops = reviewRoute?.orderedStops || [];
    const pts = stops.map((s) => ({
      latitude: Number(s.latitude),
      longitude: Number(s.longitude),
    }));
    if (
      collegeSettings &&
      Number.isFinite(Number(collegeSettings.latitude)) &&
      Number.isFinite(Number(collegeSettings.longitude))
    ) {
      pts.push({
        latitude: Number(collegeSettings.latitude),
        longitude: Number(collegeSettings.longitude),
      });
    }
    return pts;
  }, [reviewRoute, collegeSettings]);

  const reviewRoadRoute = useRoadRoute(reviewingRequest ? reviewWaypoints : []);

  const reviewPolylines = useMemo(() => {
    if (reviewRoadRoute.positions.length < 2) return [];
    return [
      {
        id: 'admin-review-route-line',
        positions: reviewRoadRoute.positions,
        color: '#2563EB',
        dashed: !reviewRoadRoute.isRoadRouted,
        isRoadRouted: reviewRoadRoute.isRoadRouted,
      },
    ];
  }, [reviewRoadRoute.positions, reviewRoadRoute.isRoadRouted]);

  const reviewExistingStudent = reviewingRequest
    ? enrichedStudents.find((s) => s.uid === reviewingRequest.studentId) || null
    : null;

  const reviewProRataPreview = useMemo(() => {
    if (!reviewExistingStudent || Number(reviewExistingStudent.resolvedAnnualFee || 0) <= 0) {
      return null;
    }
    return computeProRataAnnualFee({
      oldAnnualFee: reviewExistingStudent.resolvedAnnualFee,
      newAnnualFee: reviewForm.annualFee,
      monthsUsed: reviewForm.monthsUsed,
      totalMonths: reviewForm.totalMonths,
      paidAmount: reviewExistingStudent.resolvedPaidAmount || 0,
    });
  }, [reviewExistingStudent, reviewForm.annualFee, reviewForm.monthsUsed, reviewForm.totalMonths]);

  const openRequestReview = (req) => {
    const bus = busMap[req.busId] || null;
    const route = bus?.routeId ? routeMap[bus.routeId] || null : null;
    const existingStops = route?.orderedStops || [];
    const existingSt = enrichedStudents.find((s) => s.uid === req.studentId) || null;
    const autoIndex = findNearestRouteInsertIndex(
      existingStops,
      collegeSettings,
      Number(req.latitude),
      Number(req.longitude)
    );
    const estFee = computeStopAnnualFee(
      { latitude: req.latitude, longitude: req.longitude },
      collegeSettings,
      feeSettings
    );
    const estMonths = existingSt?.stopAssignedAt
      ? estimateMonthsSince(existingSt.stopAssignedAt)
      : 0;
    setReviewingRequest(req);
    setReviewForm({
      stopName: req.stopName || '',
      insertIndex: autoIndex,
      annualFee: estFee,
      monthsUsed: estMonths,
      totalMonths: 12,
      rejectionReason: '',
    });
  };

  const handleApproveRequest = async () => {
    if (!reviewingRequest) return;
    if (!reviewRoute) {
      toast.error('Target bus has no linked route. Assign a route in Bus Management first.');
      return;
    }
    setReviewBusy(true);
    try {
      const existingStudent = students.find((s) => s.uid === reviewingRequest.studentId) || null;
      const shouldProRata = Boolean(
        reviewProRataPreview && Number(reviewForm.monthsUsed) > 0
      );
      await approveCustomStopRequest({
        request: reviewingRequest,
        route: reviewRoute,
        studentRecord: existingStudent,
        collegeSettings,
        feeSettings,
        adminUid: user?.uid,
        insertIndex: Number(reviewForm.insertIndex),
        customStopName: reviewForm.stopName,
        customFee: reviewForm.annualFee,
        adjustedAnnualFee: shouldProRata ? reviewProRataPreview.adjustedAnnualFee : reviewForm.annualFee,
        feeAdjustmentNote: shouldProRata ? reviewProRataPreview.note : null,
      });
      toast.success(
        `Approved "${reviewForm.stopName}"! Added to ${reviewRoute.name} and assigned to ${reviewingRequest.studentName}.`
      );
      setReviewingRequest(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to approve custom stop request.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleRejectRequest = async () => {
    if (!reviewingRequest) return;
    setReviewBusy(true);
    try {
      await rejectCustomStopRequest({
        requestUid: reviewingRequest.uid,
        adminUid: user?.uid,
        reason: reviewForm.rejectionReason,
      });
      toast.success(`Custom stop request from ${reviewingRequest.studentName} rejected.`);
      setReviewingRequest(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to reject custom stop request.');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Custom Stop Requests Pending Admin Approval */}
      {pendingStopRequests.length > 0 && (
        <Card
          title={
            <span className="inline-flex items-center gap-2 text-[#0F172A]">
              <Compass className="h-4 w-4 text-[#2563EB]" />
              Custom Boarding Stop Requests ({pendingStopRequests.length} Pending)
            </span>
          }
          subtitle="Students asking the bus to pick them up at a new custom stop — review location and approve to update the bus route automatically"
        >
          <div className="space-y-2.5">
            {pendingStopRequests.map((req) => {
              const b = busMap[req.busId] || null;
              const r = b?.routeId ? routeMap[b.routeId] || null : null;
              return (
                <div
                  key={req.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#0F172A]">{req.studentName}</span>
                      <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {req.rollNumber}
                      </span>
                      <StatusIndicator status={req.status} />
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(req.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#2563EB]" />
                      Requested Stop: <strong>{req.stopName}</strong> ({Number(req.latitude).toFixed(5)},{' '}
                      {Number(req.longitude).toFixed(5)})
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Bus: <strong>{b?.busNumber || req.busNumber || '—'}</strong> • Route:{' '}
                      <strong>{r?.name || req.routeName || 'No linked route'}</strong>
                      {req.note ? ` • Note: "${req.note}"` : ''}
                    </p>
                  </div>

                  <Button size="sm" onClick={() => openRequestReview(req)}>
                    Review on Map &amp; Approve
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Pending Money & Threshold Notification Center */}
      <Card
        title="Annual Transport Fee Collection & Pending Overview"
        subtitle="Track collected vs pending fees by route or bus and broadcast clearance notices"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Total Expected</p>
            <p className="mt-1 text-lg font-bold text-[#0F172A]">
              {formatCurrencyINR(feeSummary.totalExpected)}
            </p>
            <p className="text-[10px] text-slate-400">
              {filteredStudents.length} commuters in view
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-[11px] font-medium text-[#16A34A]">Collected</p>
            <p className="mt-1 text-lg font-bold text-[#16A34A]">
              {formatCurrencyINR(feeSummary.totalPaid)}
            </p>
            <p className="text-[10px] text-emerald-800">
              {100 - feeSummary.overallPendingPct}% cleared
            </p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
            <p className="text-[11px] font-medium text-[#DC2626]">Pending Money</p>
            <p className="mt-1 text-lg font-bold text-[#DC2626]">
              {formatCurrencyINR(feeSummary.totalPending)}
            </p>
            <p className="text-[10px] text-red-800">
              {feeSummary.commutersWithPending} commuters have pending fees
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="text-[11px] font-medium text-amber-800">Pending Share</p>
            <p className="mt-1 text-lg font-bold text-[#0F172A]">
              {feeSummary.overallPendingPct}% pending
            </p>
            <p className="text-[10px] text-amber-800">
              {feeSummary.unpaidSharePct}% of riders unpaid
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <IndianRupee className="h-4 w-4 text-[#2563EB]" />
            <span>Alert threshold:</span>
            <select
              value={thresholdPct}
              onChange={(e) => setThresholdPct(Number(e.target.value))}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
            >
              <option value={1}>Any pending (&gt;= 1%)</option>
              <option value={25}>&gt;= 25% pending</option>
              <option value={50}>&gt;= 50% pending</option>
              <option value={75}>&gt;= 75% pending</option>
            </select>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                meetsThreshold
                  ? 'bg-red-100 text-[#DC2626]'
                  : 'bg-emerald-100 text-[#16A34A]'
              }`}
            >
              {meetsThreshold
                ? `Threshold reached (${feeSummary.overallPendingPct}% >= ${thresholdPct}%)`
                : `Below threshold (${feeSummary.overallPendingPct}% < ${thresholdPct}%)`}
            </span>
          </div>

          <Button
            type="button"
            variant={meetsThreshold ? 'danger' : 'secondary'}
            size="sm"
            loading={sendingReminder}
            disabled={feeSummary.totalPending <= 0}
            onClick={handleSendFeeReminder}
          >
            <BellRing className="h-3.5 w-3.5" />
            {busFilter !== 'all'
              ? 'Send Fee Clearance Notice to Bus'
              : 'Send Fee Clearance Notice to All'}
          </Button>
        </div>
      </Card>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, or dept..."
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <select
            value={routeFilter}
            onChange={(e) => setRouteFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Routes</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            value={busFilter}
            onChange={(e) => setBusFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Buses</option>
            {buses.map((b) => (
              <option key={b.id} value={b.id}>
                Bus {b.busNumber}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1">
            <span className="text-[11px] font-semibold text-slate-500">Attendance:</span>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="h-7 text-xs font-medium text-[#0F172A] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={filteredStudents.length === 0}
            onClick={() => {
              exportCommuterLogToExcel(filteredStudents, 'catch-bus-student-log');
              toast.success(`Exported ${filteredStudents.length} commuter record(s) to Excel.`);
            }}
          >
            <Download className="h-4 w-4 text-[#16A34A]" />
            Download Excel (.xls)
          </Button>

          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
            <Shield className="h-4 w-4 text-[#16A34A]" />
            <span>Private records restricted to Admin &amp; the individual commuter.</span>
          </div>
        </div>
      </div>

      <Card noPadding>
        {filteredStudents.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No matching commuters found"
              description="Students and faculty who register via /register appear here for bus, stop, and fee management."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">ID / Roll</th>
                  <th className="px-5 py-3.5 font-semibold">Name &amp; Designation</th>
                  <th className="px-5 py-3.5 font-semibold">Bus &amp; Route</th>
                  <th className="px-5 py-3.5 font-semibold">Boarding Stop</th>
                  <th className="px-5 py-3.5 font-semibold">Annual Fee / Pending</th>
                  <th className="px-5 py-3.5 font-semibold">Attendance &amp; Bus Dates</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => {
                  return (
                    <tr key={st.uid} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-bold text-[#0F172A]">
                        {st.rollNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-700">{st.name}</p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              st.passengerType === 'faculty'
                                ? 'bg-purple-50 text-purple-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {st.passengerType === 'faculty' ? 'Faculty' : 'Student'}
                          </span>
                          {st.department && (
                            <span className="text-[10px] text-slate-400">
                              {st.department}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {st.bus ? (
                          <div>
                            <span className="inline-flex rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-[#2563EB]">
                              {st.bus.busNumber}
                            </span>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {st.route?.name || 'No route'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {st.stop
                          ? `${st.stop.name} (${st.stop.scheduledTime})`
                          : 'Not assigned'}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0F172A]">
                          {formatCurrencyINR(st.resolvedAnnualFee)}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            st.creditAmount > 0
                              ? 'text-[#2563EB]'
                              : st.pendingAmount > 0
                              ? 'text-[#DC2626]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {st.creditAmount > 0
                            ? `Paid • Credit: ${formatCurrencyINR(st.creditAmount)}`
                            : st.pendingAmount > 0
                            ? `Pending: ${formatCurrencyINR(st.pendingAmount)}`
                            : 'Fully Paid'}
                        </p>
                        {st.feeAdjustmentNote && (
                          <p className="mt-0.5 max-w-[200px] truncate text-[10px] text-slate-500" title={st.feeAdjustmentNote}>
                            {st.feeAdjustmentNote}
                          </p>
                        )}
                      </td>
                      <td className="space-y-1 px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusIndicator status={st.status} />
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              st.selectedDateAttendanceStatus === 'COMING'
                                ? 'bg-emerald-100 text-[#16A34A]'
                                : st.selectedDateAttendanceStatus === 'NOT_COMING'
                                ? 'bg-red-100 text-[#DC2626]'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {attendanceDate}: {st.selectedDateAttendanceStatus === 'COMING' ? 'Coming' : st.selectedDateAttendanceStatus === 'NOT_COMING' ? 'Off' : '—'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500">
                          Joined: {st.busJoinedDate || '—'}
                          {st.busStoppedDate ? ` • Stopped: ${st.busStoppedDate}` : ''}
                          {st.busResumeDate ? ` • Restart: ${st.busResumeDate}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(feePayments[st.uid]?.length || 0) > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setReceiptsModalStudent(st)}
                              title="View generated fee receipts"
                            >
                              <Receipt className="h-3.5 w-3.5 text-[#2563EB]" />
                              {feePayments[st.uid].length}
                            </Button>
                          )}
                          {st.pendingAmount > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleQuickMarkPaid(st)}
                              title="Mark annual fee fully paid"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => openEdit(st)}>
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteStudent(st)}
                            title="Delete commuter"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(editingStudent)}
        onClose={() => setEditingStudent(null)}
        title={`Manage Commuter: ${editingStudent?.name || ''}`}
        subtitle={`UID: ${editingStudent?.uid || ''}`}
      >
        <form id="student-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {form.passengerType === 'faculty' ? 'Faculty / Staff ID *' : 'Roll Number *'}
              </label>
              <input
                type="text"
                required
                value={form.rollNumber}
                onChange={(e) => setForm((p) => ({ ...p, rollNumber: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Designation
              </label>
              <select
                value={form.passengerType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, passengerType: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty / Professor</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                placeholder="CSE / ECE / MBA"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assigned Bus
              </label>
              <select
                value={form.busId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, busId: e.target.value, stopId: '' }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.busNumber} ({b.registrationNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Boarding Stop
              </label>
              <select
                value={form.stopId}
                onChange={(e) => handleStopChangeInForm(e.target.value)}
                disabled={!form.busId || availableStopsForForm.length === 0}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none disabled:bg-slate-100"
              >
                <option value="">
                  {!form.busId
                    ? 'Select a bus first'
                    : availableStopsForForm.length === 0
                    ? 'No stops on assigned route'
                    : 'Select boarding stop'}
                </option>
                {availableStopsForForm.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    #{stop.order} {stop.name} (
                    {formatCurrencyINR(stop.annualFee || 0)}/yr)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mid-Year Stop Transfer / Pro-Rata Calculator */}
          <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#0F172A]">
                  Mid-Year Stop Change / Pro-Rata Fee Transfer
                </p>
                <p className="text-[11px] text-slate-500">
                  Adjust annual fee fairly when a commuter moves to a nearer or farther stop after riding prior months.
                </p>
              </div>
              <input
                type="checkbox"
                checked={proRataForm.enabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  const next = { ...proRataForm, enabled };
                  setProRataForm(next);
                  if (enabled && next.monthsUsed > 0) applyProRataValues(next);
                }}
                className="h-4 w-4 rounded border-slate-300 text-[#2563EB]"
              />
            </label>

            {proRataForm.enabled && editProRataPreview && (
              <div className="space-y-3 border-t border-blue-200/80 pt-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Old Stop Fee (₹/yr)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={proRataForm.oldAnnualFee}
                      onChange={(e) => {
                        const next = { ...proRataForm, oldAnnualFee: e.target.value };
                        setProRataForm(next);
                        applyProRataValues(next);
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      New Stop Fee (₹/yr)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={proRataForm.newStopAnnualFee}
                      onChange={(e) => {
                        const next = { ...proRataForm, newStopAnnualFee: e.target.value };
                        setProRataForm(next);
                        applyProRataValues(next);
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Months Travelled
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={proRataForm.totalMonths}
                      value={proRataForm.monthsUsed}
                      onChange={(e) => {
                        const next = { ...proRataForm, monthsUsed: e.target.value };
                        setProRataForm(next);
                        applyProRataValues(next);
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Pass Duration
                    </label>
                    <select
                      value={proRataForm.totalMonths}
                      onChange={(e) => {
                        const next = { ...proRataForm, totalMonths: Number(e.target.value) };
                        setProRataForm(next);
                        applyProRataValues(next);
                      }}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
                    >
                      <option value={12}>12 Months</option>
                      <option value={10}>10 Months</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[0, 1, 2, 3, 4, 6].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        const next = { ...proRataForm, monthsUsed: m };
                        setProRataForm(next);
                        applyProRataValues(next);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        Number(proRataForm.monthsUsed) === m
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m} mo
                    </button>
                  ))}
                </div>

                <div className="rounded-lg border border-white bg-white/90 p-2.5 text-[11px] space-y-1">
                  <p className="text-slate-600">
                    Used ({editProRataPreview.monthsUsed}/{editProRataPreview.totalMonths} mo):{' '}
                    <strong>{formatCurrencyINR(editProRataPreview.usedCharge)}</strong> + Remaining (
                    {editProRataPreview.remainingMonths}/{editProRataPreview.totalMonths} mo):{' '}
                    <strong>{formatCurrencyINR(editProRataPreview.remainingCharge)}</strong>
                  </p>
                  <p className="font-bold text-[#0F172A]">
                    Adjusted Annual Total: {formatCurrencyINR(editProRataPreview.adjustedAnnualFee)}
                    {' • '}Paid: {formatCurrencyINR(editProRataPreview.paidAmount)}
                  </p>
                  {editProRataPreview.creditRefund > 0 ? (
                    <p className="font-bold text-[#16A34A]">
                      Excess Paid (Credit / Refundable): {formatCurrencyINR(editProRataPreview.creditRefund)}
                    </p>
                  ) : (
                    <p className="font-bold text-[#DC2626]">
                      Remaining / Extra Due: {formatCurrencyINR(editProRataPreview.additionalDue)}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Annual Bus Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.annualFee}
                onChange={(e) => setForm((p) => ({ ...p, annualFee: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Amount Paid (₹)
              </label>
              <input
                type="number"
                min={0}
                value={form.paidAmount}
                onChange={(e) => setForm((p) => ({ ...p, paidAmount: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Bus Membership Dates: Joined, Stopped, Restart */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Bus Joined Date
              </label>
              <input
                type="date"
                value={form.busJoinedDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, busJoinedDate: e.target.value }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Stopped Date
              </label>
              <input
                type="date"
                value={form.busStoppedDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, busStoppedDate: e.target.value }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Restart Date
              </label>
              <input
                type="date"
                value={form.busResumeDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, busResumeDate: e.target.value }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Bus Service State
              </label>
              <select
                value={form.busServiceState}
                onChange={(e) =>
                  setForm((p) => ({ ...p, busServiceState: e.target.value }))
                }
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAUSED">PAUSED</option>
                <option value="STOPPED">STOPPED</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Account Status
            </label>
            <select
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              <option value={USER_STATUS.ACTIVE}>Active</option>
              <option value={USER_STATUS.INACTIVE}>Inactive</option>
              <option value={USER_STATUS.SUSPENDED}>Suspended</option>
            </select>
          </div>
        </form>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => setEditingStudent(null)}>
            Cancel
          </Button>
          <Button type="submit" form="student-form" loading={saving}>
            Save Commuter
          </Button>
        </div>
      </Modal>

      {/* Custom Stop Request Review & Route Acceptance Modal */}
      <Modal
        isOpen={Boolean(reviewingRequest)}
        onClose={() => setReviewingRequest(null)}
        title={`Review Custom Stop: ${reviewingRequest?.stopName || ''}`}
        subtitle={`Requested by ${reviewingRequest?.studentName || ''} (${reviewingRequest?.rollNumber || ''}) • Bus ${reviewBus?.busNumber || reviewingRequest?.busNumber || ''}`}
        size="lg"
      >
        {reviewingRequest && (
          <div className="space-y-4">
            <Map
              key={`review-map-${reviewingRequest.uid}`}
              heightClass="h-[300px]"
              center={[Number(reviewingRequest.latitude), Number(reviewingRequest.longitude)]}
              zoom={14}
              stops={reviewRoute?.orderedStops || []}
              polylines={reviewPolylines}
              college={collegeSettings}
              selectedPoint={{
                lat: Number(reviewingRequest.latitude),
                lng: Number(reviewingRequest.longitude),
                label: `Requested: ${reviewingRequest.stopName}`,
              }}
            />

            {!reviewRoute && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
                Bus {reviewBus?.busNumber || ''} does not have a route linked yet. Please assign a route to this bus in Bus Management before approving.
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Approved Stop Name *
                </label>
                <input
                  type="text"
                  value={reviewForm.stopName}
                  onChange={(e) =>
                    setReviewForm((p) => ({ ...p, stopName: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Route Stop Position
                </label>
                <select
                  value={reviewForm.insertIndex}
                  onChange={(e) =>
                    setReviewForm((p) => ({ ...p, insertIndex: Number(e.target.value) }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                >
                  <option value={0}>Stop #1 (Start of Route)</option>
                  {(reviewRoute?.orderedStops || []).map((st, idx) => (
                    <option key={st.id} value={idx + 1}>
                      After #{st.order ?? idx + 1} ({st.name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Annual Stop Fee (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={reviewForm.annualFee}
                  onChange={(e) =>
                    setReviewForm((p) => ({ ...p, annualFee: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            {reviewExistingStudent && Number(reviewExistingStudent.resolvedAnnualFee || 0) > 0 && (
              <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      Commuter Stop Transfer — Pro-Rata Adjustment
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Previous Fee: <strong>{formatCurrencyINR(reviewExistingStudent.resolvedAnnualFee)}</strong>{' '}
                      • Already Paid: <strong>{formatCurrencyINR(reviewExistingStudent.resolvedPaidAmount)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Months travelled on old stop:
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={reviewForm.monthsUsed}
                      onChange={(e) =>
                        setReviewForm((p) => ({ ...p, monthsUsed: Number(e.target.value) }))
                      }
                      className="h-8 w-16 rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                {reviewProRataPreview && Number(reviewForm.monthsUsed) > 0 && (
                  <p className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                    {reviewProRataPreview.note} →{' '}
                    {reviewProRataPreview.creditRefund > 0 ? (
                      <strong className="text-[#16A34A]">
                        Credit / Refund: {formatCurrencyINR(reviewProRataPreview.creditRefund)}
                      </strong>
                    ) : (
                      <strong className="text-[#DC2626]">
                        Balance Due: {formatCurrencyINR(reviewProRataPreview.additionalDue)}
                      </strong>
                    )}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Rejection Reason (only if rejecting)
              </label>
              <input
                type="text"
                value={reviewForm.rejectionReason}
                onChange={(e) =>
                  setReviewForm((p) => ({ ...p, rejectionReason: e.target.value }))
                }
                placeholder="e.g. Narrow lane / off main highway, choose nearest junction"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="danger"
                onClick={handleRejectRequest}
                loading={reviewBusy}
              >
                <XCircle className="h-4 w-4" />
                Reject Request
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setReviewingRequest(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="success"
                  onClick={handleApproveRequest}
                  loading={reviewBusy}
                  disabled={!reviewRoute || !reviewForm.stopName.trim()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve &amp; Add Stop to Route
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Commuter Payment Receipts Modal */}
      <Modal
        isOpen={Boolean(receiptsModalStudent)}
        onClose={() => setReceiptsModalStudent(null)}
        title={`Payment Receipts — ${receiptsModalStudent?.name || ''}`}
        subtitle={`${receiptsModalStudent?.rollNumber || ''} • ${
          (feePayments[receiptsModalStudent?.uid] || []).length
        } recorded transaction(s)`}
        size="lg"
      >
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          {(feePayments[receiptsModalStudent?.uid] || []).map((rcp) => (
            <ReceiptPreviewCard
              key={rcp.id}
              receipt={rcp}
              collegeName={collegeSettings?.name || 'Main College Campus'}
            />
          ))}
        </div>
      </Modal>
    </div>
  );
}
