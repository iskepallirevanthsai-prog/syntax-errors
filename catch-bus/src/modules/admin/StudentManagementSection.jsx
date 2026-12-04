import { useMemo, useState } from 'react';
import { Edit2, Search, Shield, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  StatusIndicator,
} from '../../components/shared';
import { deleteStudent, updateStudentAssignment } from '../../services/studentService';
import { USER_STATUS } from '../../utils/constants';

export default function StudentManagementSection({ students, buses, routes }) {
  const [search, setSearch] = useState('');
  const [editingStudent, setEditingStudent] = useState(null);
  const [form, setForm] = useState({
    name: '',
    rollNumber: '',
    passengerType: 'student',
    department: '',
    busId: '',
    stopId: '',
    status: USER_STATUS.ACTIVE,
  });
  const [saving, setSaving] = useState(false);

  const busMap = useMemo(
    () => Object.fromEntries(buses.map((b) => [b.id, b])),
    [buses]
  );
  const routeMap = useMemo(
    () => Object.fromEntries(routes.map((r) => [r.id, r])),
    [routes]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNumber || '').toLowerCase().includes(q)
    );
  }, [students, search]);

  const availableStopsForForm = useMemo(() => {
    if (!form.busId) return [];
    const bus = busMap[form.busId];
    if (!bus?.routeId) return [];
    return routeMap[bus.routeId]?.orderedStops || [];
  }, [form.busId, busMap, routeMap]);

  const openEdit = (student) => {
    setEditingStudent(student);
    setForm({
      name: student.name || '',
      rollNumber: student.rollNumber || '',
      passengerType: student.passengerType === 'faculty' ? 'faculty' : 'student',
      department: student.department || '',
      busId: student.busId || '',
      stopId: student.stopId || '',
      status: student.status || USER_STATUS.ACTIVE,
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSaving(true);
    try {
      await updateStudentAssignment(editingStudent.uid, form);
      toast.success(`Student ${form.rollNumber.toUpperCase()} updated.`);
      setEditingStudent(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to update student.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudent = async (student) => {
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student name or roll number..."
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
          <Shield className="h-4 w-4 text-[#16A34A]" />
          <span>Private student records are restricted to Admin &amp; the individual student.</span>
        </div>
      </div>

      <Card noPadding>
        {filteredStudents.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No registered students found"
              description="Students who register via /register appear here for bus and boarding stop assignment."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Roll Number</th>
                  <th className="px-5 py-3.5 font-semibold">Student Name</th>
                  <th className="px-5 py-3.5 font-semibold">Assigned Bus</th>
                  <th className="px-5 py-3.5 font-semibold">Boarding Stop</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => {
                  const bus = busMap[st.busId];
                  const route = bus?.routeId ? routeMap[bus.routeId] : null;
                  const stop = route?.orderedStops?.find((sp) => sp.id === st.stopId);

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
                        {bus ? (
                          <span className="inline-flex rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-[#2563EB]">
                            {bus.busNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {stop ? `${stop.name} (${stop.scheduledTime})` : 'Not assigned'}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusIndicator status={st.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(st)}>
                            <Edit2 className="h-3.5 w-3.5" />
                            Assign / Edit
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
        title={`Manage Student: ${editingStudent?.name || ''}`}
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
                onChange={(e) => setForm((p) => ({ ...p, stopId: e.target.value }))}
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
                    #{stop.order} {stop.name} ({stop.scheduledTime})
                  </option>
                ))}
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
            Save Student
          </Button>
        </div>
      </Modal>
    </div>
  );
}

