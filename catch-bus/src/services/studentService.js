import { onValue, ref, update } from 'firebase/database';
import { db } from '../config/firebase';
import { USER_STATUS } from '../utils/constants';
import { getLocalDateKey } from '../utils/formatters';

function ensureDb() {
  if (!db) throw new Error('Firebase Realtime Database is not configured.');
  return db;
}

export function subscribeStudents(callback, onError) {
  const database = ensureDb();
  return onValue(
    ref(database, 'students'),
    (snapshot) => {
      const val = snapshot.val() || {};
      const list = Object.entries(val).map(([uid, student]) => ({ uid, ...student }));
      list.sort((a, b) => String(a.rollNumber || '').localeCompare(String(b.rollNumber || '')));
      callback(list);
    },
    onError
  );
}

export async function updateStudentAssignment(uid, data) {
  const database = ensureDb();
  const nextStatus = data.status || USER_STATUS.ACTIVE;
  const annualFee = Math.max(0, Number(data.annualFee) || 0);
  const paidAmount = Math.max(0, Number(data.paidAmount) || 0);
  const creditAmount = Math.max(0, paidAmount - annualFee);
  const feeStatus =
    annualFee > 0 && paidAmount >= annualFee
      ? 'paid'
      : paidAmount > 0
      ? 'partial'
      : 'pending';

  const updates = {
    [`students/${uid}/name`]: data.name.trim(),
    [`students/${uid}/rollNumber`]: data.rollNumber.trim().toUpperCase(),
    [`students/${uid}/passengerType`]:
      data.passengerType === 'faculty' ? 'faculty' : 'student',
    [`students/${uid}/department`]: String(data.department || '').trim() || null,
    [`students/${uid}/busId`]: data.busId || null,
    [`students/${uid}/stopId`]: data.busId ? data.stopId || null : null,
    [`students/${uid}/annualFee`]: annualFee,
    [`students/${uid}/paidAmount`]: paidAmount,
    [`students/${uid}/creditAmount`]: creditAmount > 0 ? creditAmount : null,
    [`students/${uid}/feeStatus`]: feeStatus,
    [`students/${uid}/feeAdjustmentNote`]: data.feeAdjustmentNote || null,
    [`students/${uid}/stopAssignedAt`]:
      data.stopChanged || !data.existingStopAssignedAt
        ? Date.now()
        : data.existingStopAssignedAt,
    [`students/${uid}/busJoinedDate`]:
      data.busJoinedDate ||
      (data.busId ? getLocalDateKey(0) : null),
    [`students/${uid}/busStoppedDate`]: data.busStoppedDate || null,
    [`students/${uid}/busResumeDate`]: data.busResumeDate || null,
    [`students/${uid}/busServiceState`]:
      data.busServiceState || (data.busStoppedDate ? 'STOPPED' : 'ACTIVE'),
    [`students/${uid}/status`]: nextStatus,
    [`users/${uid}/name`]: data.name.trim(),
    [`users/${uid}/status`]: nextStatus,
  };

  await update(ref(database), updates);
}

export async function deleteStudent(student) {
  const database = ensureDb();
  if (!student?.uid) throw new Error('Student UID is required.');

  const updates = {
    [`students/${student.uid}`]: null,
    [`users/${student.uid}`]: null,
  };

  if (student.busId) {
    updates[`waitingStatus/${student.busId}/${student.uid}`] = null;
  }

  await update(ref(database), updates);
}

