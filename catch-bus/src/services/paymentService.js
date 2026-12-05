import { onValue, push, ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { getLocalDateKey } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function generateReceiptNumber() {
  const datePart = getLocalDateKey(0).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CB-RCP-${datePart}-${rand}`;
}

export function generateTransactionRef() {
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `TXN-${rand}`;
}

export function subscribeStudentPayments(uid, callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, `feePayments/${uid}`),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({ id, ...item }));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      callback(list);
    },
    onError
  );
}

export function subscribeAllFeePayments(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'feePayments'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const mapByStudent = {};
      Object.entries(val).forEach(([uid, entries]) => {
        const list = Object.entries(entries || {}).map(([id, item]) => ({ id, ...item }));
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        mapByStudent[uid] = list;
      });
      callback(mapByStudent);
    },
    onError
  );
}

/**
 * Process an in-portal bus fee payment for a student/faculty commuter.
 * Automatically creates an immutable receipt in `feePayments/{uid}/{paymentId}`
 * for BOTH `SUCCESS` and `FAILED` outcomes. Updates `paidAmount` & `feeStatus` ONLY on `SUCCESS`.
 */
export async function processStudentFeePayment({
  uid,
  studentRecord,
  bus = null,
  route = null,
  stop = null,
  amount,
  method = 'UPI',
  paymentDetail = '',
  simulateFailure = false,
  failureReason = '',
}) {
  const database = ensureDb();
  if (!uid) throw new Error('Authenticated user UID is required.');

  const payAmount = Math.round(Number(amount) || 0);
  if (payAmount <= 0) {
    throw new Error('Enter a payment amount greater than ₹0.');
  }

  const annualFee =
    studentRecord?.annualFee !== undefined && studentRecord?.annualFee !== null
      ? Math.max(0, Number(studentRecord.annualFee))
      : Math.max(0, Number(stop?.annualFee || 0));
  const paidBefore = Math.max(0, Number(studentRecord?.paidAmount || 0));

  const isFailed = Boolean(simulateFailure);
  const status = isFailed ? 'FAILED' : 'SUCCESS';
  const paidAfter = isFailed ? paidBefore : paidBefore + payAmount;
  const balanceAfter = Math.max(0, annualFee - paidAfter);
  const creditAfter = Math.max(0, paidAfter - annualFee);
  const nextFeeStatus =
    annualFee > 0 && paidAfter >= annualFee
      ? 'paid'
      : paidAfter > 0
      ? 'partial'
      : 'pending';

  const newPaymentRef = push(ref(database, `feePayments/${uid}`));
  const paymentId = newPaymentRef.key;
  const receiptNumber = generateReceiptNumber();
  const transactionRef = generateTransactionRef();

  const receipt = {
    id: paymentId,
    studentId: uid,
    studentName: studentRecord?.name || 'Commuter',
    rollNumber: studentRecord?.rollNumber || '—',
    passengerType: studentRecord?.passengerType === 'faculty' ? 'faculty' : 'student',
    busNumber: bus?.busNumber || '—',
    routeName: route?.name || '—',
    stopName: stop?.name || '—',
    amount: payAmount,
    method,
    paymentDetail: String(paymentDetail || '').trim() || null,
    receiptNumber,
    transactionRef,
    annualFee,
    paidBefore,
    paidAfter,
    balanceAfter,
    creditAfter,
    status,
    failureReason: isFailed
      ? String(failureReason || '').trim() ||
        'Payment declined by bank / gateway timeout. No amount was deducted.'
      : null,
    timestamp: Date.now(),
  };

  const updates = {
    [`feePayments/${uid}/${paymentId}`]: receipt,
  };

  if (!isFailed) {
    updates[`students/${uid}/paidAmount`] = paidAfter;
    updates[`students/${uid}/feeStatus`] = nextFeeStatus;
    updates[`students/${uid}/creditAmount`] = creditAfter > 0 ? creditAfter : null;
  }

  try {
    await update(ref(database), updates);
  } catch (err) {
    if (String(err?.message || '').toLowerCase().includes('permission')) {
      throw new Error(
        'Database permission denied for fee payment. Publish the latest database.rules.json in Firebase Console → Realtime Database → Rules.'
      );
    }
    throw err;
  }
  return receipt;
}

