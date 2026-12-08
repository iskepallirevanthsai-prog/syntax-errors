import {
  Briefcase,
  Building2,
  Bus,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  GraduationCap,
  Hash,
  IndianRupee,
  LogOut,
  Mail,
  MapPin,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../../components/shared';
import { formatCurrencyINR, formatDateTime } from '../../../utils/formatters';
import {
  downloadReceiptDocument,
  printReceiptDocument,
} from '../../../utils/receiptGenerator';

export default function StudentProfile({
  user,
  profile,
  studentRecord,
  assignedBus,
  assignedRoute,
  assignedStop,
  stopRequest,
  payments = [],
  collegeName = 'Main College Campus',
  onPayFee,
  onViewReceipt,
  onOpenQrPass,
  onOpenParentLink,
  onChangeSelection,
  onRequestCustomStop,
  onClearSelection,
  onLogout,
}) {
  const isFaculty = studentRecord?.passengerType === 'faculty';
  const annualFee =
    studentRecord?.annualFee !== undefined && studentRecord?.annualFee !== null
      ? Number(studentRecord.annualFee)
      : Number(assignedStop?.annualFee || 0);
  const paidAmount = Math.max(0, Number(studentRecord?.paidAmount || 0));
  const pendingAmount = Math.max(0, annualFee - paidAmount);
  const creditAmount = Math.max(0, paidAmount - annualFee);

  return (
    <div className="space-y-4">
      <Card
        title={isFaculty ? 'Faculty / Professor Profile' : 'Student Profile'}
        subtitle="Account & assigned transportation details"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB] text-lg font-bold text-white">
              {(studentRecord?.name || profile?.name || 'C').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                {studentRecord?.name || profile?.name || 'Commuter'}
              </h3>
              <p className="text-xs text-slate-500">{user?.email}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <StatusIndicator status={studentRecord?.status || profile?.status || 'active'} />
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                  {isFaculty ? (
                    <>
                      <Briefcase className="h-3 w-3" /> Faculty / Professor
                    </>
                  ) : (
                    <>
                      <GraduationCap className="h-3 w-3" /> Student
                    </>
                  )}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  <ShieldCheck className="h-3 w-3 text-[#2563EB]" />
                  Access: {profile?.role || 'student'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <User className="h-3.5 w-3.5" /> Full Name
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {studentRecord?.name || profile?.name || '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Hash className="h-3.5 w-3.5" />{' '}
                {isFaculty ? 'Faculty / Staff ID' : 'Roll Number'}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {studentRecord?.rollNumber || '—'}
              </p>
            </div>

            {studentRecord?.department && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-slate-500">
                  <Building2 className="h-3.5 w-3.5" /> Department
                </p>
                <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {studentRecord.department}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Mail className="h-3.5 w-3.5" /> Verified Email
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-[#0F172A]">
                {user?.email || '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-slate-500">
                <Bus className="h-3.5 w-3.5" /> Selected Bus
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {assignedBus
                  ? `${assignedBus.busNumber} (${assignedRoute?.name || 'Route'})`
                  : 'Not selected'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> Boarding Location
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {assignedStop
                  ? `${assignedStop.name} (Scheduled pickup: ${assignedStop.scheduledTime || '—'})`
                  : 'Not selected'}
              </p>
              {stopRequest && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2">
                  <StatusIndicator status={stopRequest.status} />
                  <span className="text-[11px] text-slate-600">
                    Custom Stop: <strong>{stopRequest.stopName}</strong> (Bus {stopRequest.busNumber || '—'})
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-blue-800">
                <IndianRupee className="h-3.5 w-3.5" /> Annual Transport Fee Summary
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-500">Annual Fee</p>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {formatCurrencyINR(annualFee)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-500">Paid</p>
                  <p className="text-sm font-bold text-[#16A34A]">
                    {formatCurrencyINR(paidAmount)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2">
                  <p className="text-[10px] text-slate-500">
                    {creditAmount > 0 ? 'Credit / Refund' : 'Pending'}
                  </p>
                  <p
                    className={`text-sm font-bold ${
                      creditAmount > 0
                        ? 'text-[#2563EB]'
                        : pendingAmount > 0
                        ? 'text-[#DC2626]'
                        : 'text-[#16A34A]'
                    }`}
                  >
                    {formatCurrencyINR(creditAmount > 0 ? creditAmount : pendingAmount)}
                  </p>
                </div>
              </div>
              {studentRecord?.feeAdjustmentNote && (
                <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-600">
                  {studentRecord.feeAdjustmentNote}
                </p>
              )}
              {pendingAmount > 0 && onPayFee && (
                <div className="mt-3">
                  <Button type="button" size="sm" onClick={onPayFee} className="w-full">
                    <CreditCard className="h-4 w-4" />
                    Pay Bus Fee Now ({formatCurrencyINR(pendingAmount)} Pending)
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap">
            <Button
              variant="primary"
              onClick={onChangeSelection}
              className="flex-1"
            >
              <RefreshCw className="h-4 w-4" />
              Change Bus &amp; Stop
            </Button>
            {onOpenQrPass && (
              <Button
                variant="secondary"
                onClick={onOpenQrPass}
                className="flex-1 border-emerald-200 text-[#16A34A] hover:bg-emerald-50"
              >
                <QrCode className="h-4 w-4" />
                Digital QR Pass
              </Button>
            )}
            {onOpenParentLink && (
              <Button
                variant="secondary"
                onClick={onOpenParentLink}
                className="flex-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              >
                <Share2 className="h-4 w-4" />
                Parent Live Link
              </Button>
            )}
            {onRequestCustomStop && (
              <Button
                variant="secondary"
                onClick={onRequestCustomStop}
                className="flex-1 border-blue-200 text-[#2563EB] hover:bg-blue-50"
              >
                <Compass className="h-4 w-4" />
                Add Main-Road Stop
              </Button>
            )}
            {onClearSelection && (
              <Button
                variant="secondary"
                onClick={onClearSelection}
                className="flex-1 border-amber-200 text-amber-800 hover:bg-amber-50"
              >
                <Trash2 className="h-4 w-4" />
                Remove Bus Assignment
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={onLogout}
              className="flex-1 border-red-200 text-[#DC2626] hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </Card>

      {/* Portal Payments & Automatic Receipts (Paid + Failed) */}
      <Card
        title={`Fee Transactions & Receipts (${payments.length})`}
        subtitle="Automatic receipts generated for every successful or failed portal payment"
        action={
          pendingAmount > 0 &&
          onPayFee && (
            <Button size="sm" onClick={onPayFee}>
              <CreditCard className="h-3.5 w-3.5" />
              Pay Fee
            </Button>
          )
        }
      >
        {payments.length === 0 ? (
          <p className="text-xs text-slate-500">
            No portal payment attempts recorded yet. Click Pay Fee above to pay and auto-generate a receipt.
          </p>
        ) : (
          <div className="space-y-2.5">
            {payments.map((rcp) => {
              const isSuccess = rcp.status === 'SUCCESS';
              return (
                <div
                  key={rcp.id}
                  className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-3 text-xs ${
                    isSuccess
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-red-200 bg-red-50/50'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isSuccess
                            ? 'bg-emerald-100 text-[#16A34A]'
                            : 'bg-red-100 text-[#DC2626]'
                        }`}
                      >
                        {isSuccess ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> PAID
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" /> FAILED
                          </>
                        )}
                      </span>
                      <span className="font-mono font-bold text-[#0F172A]">
                        {rcp.receiptNumber}
                      </span>
                      <span className="font-bold text-[#0F172A]">
                        {formatCurrencyINR(rcp.amount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {rcp.method} • {formatDateTime(rcp.timestamp)}
                    </p>
                    {!isSuccess && rcp.failureReason && (
                      <p className="text-[11px] text-[#DC2626]">{rcp.failureReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onViewReceipt && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onViewReceipt(rcp)}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        View
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => downloadReceiptDocument(rcp, collegeName)}
                      title="Download Receipt"
                    >
                      <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => printReceiptDocument(rcp, collegeName)}
                      title="Print / Save PDF"
                    >
                      <Printer className="h-3.5 w-3.5 text-slate-600" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
