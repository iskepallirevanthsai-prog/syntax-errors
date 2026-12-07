import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Modal } from '../../../components/shared';
import { processStudentFeePayment } from '../../../services/paymentService';
import { formatCurrencyINR, formatDateTime } from '../../../utils/formatters';
import {
  downloadReceiptDocument,
  printReceiptDocument,
} from '../../../utils/receiptGenerator';

const METHODS = [
  { id: 'UPI', label: 'UPI / QR', icon: Smartphone },
  { id: 'Card', label: 'Debit / Credit Card', icon: CreditCard },
  { id: 'NetBanking', label: 'NetBanking', icon: Building2 },
];

export function ReceiptPreviewCard({ receipt, collegeName = 'Main College Campus' }) {
  if (!receipt) return null;
  const isSuccess = receipt.status === 'SUCCESS';

  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        isSuccess ? 'border-emerald-200 bg-white' : 'border-red-200 bg-white'
      } shadow-xs`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-white ${
          isSuccess ? 'bg-[#0F172A]' : 'bg-[#7F1D1D]'
        }`}
      >
        <div>
          <p className="text-xs font-bold">Catch Bus Official Fee Receipt</p>
          <p className="font-mono text-[11px] text-slate-300">{receipt.receiptNumber}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            isSuccess ? 'bg-emerald-500 text-white' : 'bg-red-100 text-[#DC2626]'
          }`}
        >
          {isSuccess ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" /> PAID
            </>
          ) : (
            <>
              <XCircle className="h-3.5 w-3.5" /> FAILED
            </>
          )}
        </span>
      </div>

      <div className="space-y-2.5 p-4 text-xs">
        <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
          <span className="text-slate-500">Transaction Ref</span>
          <span className="text-right font-mono font-semibold text-[#0F172A]">
            {receipt.transactionRef}
          </span>
          <span className="text-slate-500">Date &amp; Time</span>
          <span className="text-right font-medium text-[#0F172A]">
            {formatDateTime(receipt.timestamp)}
          </span>
          <span className="text-slate-500">Student / ID</span>
          <span className="text-right font-semibold text-[#0F172A]">
            {receipt.studentName} ({receipt.rollNumber})
          </span>
          <span className="text-slate-500">Bus &amp; Stop</span>
          <span className="text-right font-medium text-[#0F172A]">
            Bus {receipt.busNumber} • {receipt.stopName}
          </span>
          <span className="text-slate-500">Payment Method</span>
          <span className="text-right font-medium text-[#0F172A]">
            {receipt.method}
            {receipt.paymentDetail ? ` (${receipt.paymentDetail})` : ''}
          </span>
          <span className="text-slate-500">Annual Fee / Total Paid</span>
          <span className="text-right font-semibold text-[#0F172A]">
            {formatCurrencyINR(receipt.annualFee)} / {formatCurrencyINR(receipt.paidAfter)}
          </span>
          <span className="text-slate-500">Remaining Balance</span>
          <span className="text-right font-bold text-[#0F172A]">
            {formatCurrencyINR(receipt.balanceAfter)}
          </span>
        </div>

        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
            isSuccess
              ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
              : 'border-red-200 bg-red-50 text-[#DC2626]'
          }`}
        >
          <span className="font-semibold">
            {isSuccess ? 'Paid Amount' : 'Attempted Amount (Not Charged)'}
          </span>
          <span className="text-base font-extrabold">
            {formatCurrencyINR(receipt.amount)}
          </span>
        </div>

        {!isSuccess && receipt.failureReason && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2 text-[11px] text-red-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
            <span>
              <strong>Reason:</strong> {receipt.failureReason}
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="primary"
            className="flex-1"
            onClick={() => downloadReceiptDocument(receipt, collegeName)}
          >
            <Download className="h-3.5 w-3.5" />
            Download Receipt
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() => printReceiptDocument(receipt, collegeName)}
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function FeePaymentModal({
  isOpen,
  onClose,
  uid,
  studentRecord,
  bus,
  route,
  stop,
  collegeName = 'Main College Campus',
  initialReceipt = null,
}) {
  const annualFee =
    studentRecord?.annualFee !== undefined && studentRecord?.annualFee !== null
      ? Math.max(0, Number(studentRecord.annualFee))
      : Math.max(0, Number(stop?.annualFee || 0));
  const paidAmount = Math.max(0, Number(studentRecord?.paidAmount || 0));
  const pendingAmount = Math.max(0, annualFee - paidAmount);

  const [amount, setAmount] = useState(pendingAmount || 0);
  const [method, setMethod] = useState('UPI');
  const [paymentDetail, setPaymentDetail] = useState('');
  const [failureReason, setFailureReason] = useState('Bank server timeout / UPI declined');
  const [showFailureTest, setShowFailureTest] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [generatedReceipt, setGeneratedReceipt] = useState(initialReceipt);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !prevOpenRef.current;
    prevOpenRef.current = isOpen;

    if (justOpened || (isOpen && initialReceipt)) {
      setGeneratedReceipt(initialReceipt);
      setAmount(pendingAmount || 0);
      setPaymentDetail('');
      setShowFailureTest(false);
    } else if (!isOpen) {
      setGeneratedReceipt(null);
    }
  }, [isOpen, initialReceipt, pendingAmount]);

  const handlePay = async (simulateFailure = false) => {
    const payVal = Math.round(Number(amount) || 0);
    if (payVal <= 0) {
      toast.error('Enter an amount greater than ₹0.');
      return;
    }

    setProcessing(true);
    try {
      const receipt = await processStudentFeePayment({
        uid,
        studentRecord,
        bus,
        route,
        stop,
        amount: payVal,
        method,
        paymentDetail:
          paymentDetail.trim() ||
          (method === 'UPI' ? 'student@upi' : method === 'Card' ? '**** 4242' : 'SBI NetBanking'),
        simulateFailure,
        failureReason,
      });
      setGeneratedReceipt(receipt);
      if (receipt.status === 'SUCCESS') {
        toast.success(`Payment successful! Receipt ${receipt.receiptNumber} generated.`);
      } else {
        toast.error(`Transaction failed! Failure receipt ${receipt.receiptNumber} generated.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to process fee payment.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        generatedReceipt
          ? generatedReceipt.status === 'SUCCESS'
            ? 'Payment Successful — Official Receipt'
            : 'Transaction Failed — Failure Receipt'
          : 'Pay Annual Bus Fee'
      }
      subtitle={
        generatedReceipt
          ? `Receipt #${generatedReceipt.receiptNumber}`
          : `Bus ${bus?.busNumber || '—'} • ${stop?.name || 'Boarding Stop'}`
      }
    >
      {generatedReceipt ? (
        <div className="space-y-4">
          <ReceiptPreviewCard receipt={generatedReceipt} collegeName={collegeName} />

          <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3">
            {generatedReceipt.status === 'FAILED' && pendingAmount > 0 && (
              <Button
                type="button"
                variant="primary"
                onClick={() => setGeneratedReceipt(null)}
              >
                <RefreshCw className="h-4 w-4" />
                Retry Payment
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onClose} className="ml-auto">
              Close
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-center text-xs">
            <div>
              <p className="text-[10px] text-slate-500">Annual Fee</p>
              <p className="mt-0.5 font-bold text-[#0F172A]">{formatCurrencyINR(annualFee)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500">Paid So Far</p>
              <p className="mt-0.5 font-bold text-[#16A34A]">{formatCurrencyINR(paidAmount)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500">Pending Due</p>
              <p className="mt-0.5 font-bold text-[#DC2626]">{formatCurrencyINR(pendingAmount)}</p>
            </div>
          </div>

          {pendingAmount <= 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs text-emerald-950">
              <CheckCircle2 className="mx-auto mb-1.5 h-6 w-6 text-[#16A34A]" />
              <p className="font-bold">Your annual bus fee is already fully paid!</p>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Amount to Pay (₹)
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAmount(pendingAmount)}
                      className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
                    >
                      Full ({formatCurrencyINR(pendingAmount)})
                    </button>
                    {pendingAmount >= 2 && (
                      <button
                        type="button"
                        onClick={() => setAmount(Math.round(pendingAmount / 2))}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        50% ({formatCurrencyINR(Math.round(pendingAmount / 2))})
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="number"
                  min={1}
                  max={pendingAmount}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => {
                    const Icon = m.icon;
                    const active = method === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMethod(m.id)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[11px] font-semibold transition-all ${
                          active
                            ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] ring-2 ring-[#2563EB]/20'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {method === 'UPI'
                    ? 'UPI ID (Optional)'
                    : method === 'Card'
                    ? 'Card Last 4 / Label (Optional)'
                    : 'Bank Name (Optional)'}
                </label>
                <input
                  type="text"
                  value={paymentDetail}
                  onChange={(e) => setPaymentDetail(e.target.value)}
                  placeholder={
                    method === 'UPI'
                      ? 'yourname@okaxis'
                      : method === 'Card'
                      ? 'Visa •••• 4242'
                      : 'SBI / HDFC NetBanking'
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[11px] text-slate-700">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <span>
                  Portal Checkout records your payment immediately in Catch Bus and generates an automatic downloadable receipt for both completed and failed attempts.
                </span>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={onClose}
                    disabled={processing}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    loading={processing}
                    onClick={() => handlePay(false)}
                    className="flex-1"
                  >
                    <Receipt className="h-4 w-4" />
                    Pay {formatCurrencyINR(amount)} Now
                  </Button>
                </div>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowFailureTest((v) => !v)}
                    className="text-[11px] font-medium text-slate-400 underline hover:text-slate-600"
                  >
                    {showFailureTest
                      ? 'Hide failure test tool'
                      : 'Need to test a Failed Transaction receipt?'}
                  </button>
                </div>

                {showFailureTest && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/60 p-2.5">
                    <input
                      type="text"
                      value={failureReason}
                      onChange={(e) => setFailureReason(e.target.value)}
                      placeholder="Failure reason..."
                      className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-600 focus:border-red-400 focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={processing}
                      onClick={() => handlePay(true)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Test Failed Receipt
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

