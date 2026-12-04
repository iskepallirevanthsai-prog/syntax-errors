import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Copy,
  Edit2,
  IndianRupee,
  KeyRound,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  StatusIndicator,
} from '../../components/shared';
import {
  authorizeUserAsDriver,
  createDriverWithId,
  deleteDriver,
  reissueDriverIdCredentials,
  updateDriver,
} from '../../services/driverService';
import { BUS_STATUS, ROLES, USER_STATUS } from '../../utils/constants';
import { formatCurrencyINR } from '../../utils/formatters';

export default function DriverManagementSection({ drivers, users, buses }) {
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [issuedCreds, setIssuedCreds] = useState(null);
  const [reissueForm, setReissueForm] = useState({
    newDriverId: '',
    newPassword: '',
  });
  const [reissuing, setReissuing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [createForm, setCreateForm] = useState({
    driverId: '',
    password: '',
    name: '',
    phone: '',
    assignedBusId: '',
    salary: 18000,
    salaryStatus: 'pending',
  });

  const [authForm, setAuthForm] = useState({
    uid: '',
    name: '',
    email: '',
    phone: '',
    assignedBusId: '',
    salary: 18000,
    salaryStatus: 'pending',
  });

  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    assignedBusId: '',
    status: USER_STATUS.ACTIVE,
    salary: 18000,
    salaryStatus: 'pending',
  });

  const busMap = useMemo(
    () => Object.fromEntries(buses.map((b) => [b.id, b])),
    [buses]
  );

  const candidateUsers = useMemo(() => {
    return users.filter((u) => u.role !== ROLES.ADMIN && u.role !== ROLES.DRIVER);
  }, [users]);

  const getAssignableBuses = (currentDriverUid = null) => {
    return buses.filter(
      (b) =>
        b.status === BUS_STATUS.ACTIVE &&
        (!b.driverId || b.driverId === currentDriverUid)
    );
  };

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter(
      (d) =>
        String(d.name || '').toLowerCase().includes(q) ||
        String(d.driverCode || '').toLowerCase().includes(q) ||
        String(d.email || '').toLowerCase().includes(q) ||
        String(d.phone || '').toLowerCase().includes(q)
    );
  }, [drivers, search]);

  const handleSelectCandidate = (uid) => {
    const found = candidateUsers.find((u) => u.uid === uid);
    if (!found) {
      setAuthForm((p) => ({ ...p, uid: '', name: '', email: '' }));
      return;
    }
    setAuthForm((p) => ({
      ...p,
      uid: found.uid,
      name: found.name || '',
      email: found.email || '',
    }));
  };

  const handleCreateWithId = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await createDriverWithId(
        {
          driverId: createForm.driverId,
          password: createForm.password,
          name: createForm.name,
          phone: createForm.phone,
          assignedBusId: createForm.assignedBusId || null,
          salary: createForm.salary,
          salaryStatus: createForm.salaryStatus,
        },
        buses,
        drivers
      );
      setIssuedCreds({
        name: createForm.name.trim(),
        driverId: result.driverCode,
        password: createForm.password,
      });
      toast.success(`Driver ID ${result.driverCode} created!`);
      setCreateModalOpen(false);
      setCreateForm({
        driverId: '',
        password: '',
        name: '',
        phone: '',
        assignedBusId: '',
        salary: 18000,
        salaryStatus: 'pending',
      });
    } catch (err) {
      toast.error(err?.message || 'Unable to create driver credentials.');
    } finally {
      setSaving(false);
    }
  };

  const handleAuthorize = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authorizeUserAsDriver(
        {
          uid: authForm.uid,
          name: authForm.name,
          email: authForm.email,
          phone: authForm.phone,
          assignedBusId: authForm.assignedBusId || null,
          salary: authForm.salary,
          salaryStatus: authForm.salaryStatus,
        },
        buses
      );
      toast.success(`${authForm.name} authorized as driver.`);
      setAuthModalOpen(false);
      setAuthForm({
        uid: '',
        name: '',
        email: '',
        phone: '',
        assignedBusId: '',
        salary: 18000,
        salaryStatus: 'pending',
      });
    } catch (err) {
      toast.error(err?.message || 'Unable to authorize driver.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (driver) => {
    setEditingDriver(driver);
    setEditForm({
      name: driver.name || '',
      phone: driver.phone || '',
      assignedBusId: driver.assignedBusId || '',
      status: driver.status || USER_STATUS.ACTIVE,
      salary: driver.salary ?? 0,
      salaryStatus: driver.salaryStatus === 'paid' ? 'paid' : 'pending',
    });
    setReissueForm({
      newDriverId: driver.driverCode ? `${driver.driverCode}-R` : '',
      newPassword: '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingDriver) return;
    setSaving(true);
    try {
      await updateDriver(editingDriver.uid, editForm, editingDriver, buses);
      toast.success(`Driver ${editForm.name} updated.`);
      setEditingDriver(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to update driver.');
    } finally {
      setSaving(false);
    }
  };

  const handleReissueCredentials = async () => {
    if (!editingDriver) return;
    if (!reissueForm.newDriverId.trim() || reissueForm.newPassword.length < 6) {
      toast.error('Enter a new Driver ID and password (min 6 chars).');
      return;
    }
    setReissuing(true);
    try {
      const res = await reissueDriverIdCredentials(
        editingDriver,
        reissueForm,
        buses,
        drivers
      );
      setIssuedCreds({
        name: editingDriver.name,
        driverId: res.driverCode,
        password: reissueForm.newPassword,
      });
      toast.success(`Issued replacement Driver ID ${res.driverCode}.`);
      setEditingDriver(null);
    } catch (err) {
      toast.error(err?.message || 'Unable to reissue credentials.');
    } finally {
      setReissuing(false);
    }
  };

  const handleDeleteDriver = async (driver) => {
    if (
      !window.confirm(
        `Delete driver "${driver.name}"? Their bus assignment and profile record will be removed.`
      )
    ) {
      return;
    }
    try {
      await deleteDriver(driver, buses);
      toast.success(`Driver ${driver.name} removed.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete driver.');
    }
  };

  const copyIssuedCreds = () => {
    if (!issuedCreds) return;
    navigator.clipboard.writeText(
      `Catch Bus Driver Login\nName: ${issuedCreds.name}\nDriver ID: ${issuedCreds.driverId}\nPassword: ${issuedCreds.password}`
    );
    toast.success('Driver credentials copied to clipboard!');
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
            placeholder="Search driver ID, name, email, or phone..."
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setAuthModalOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Promote Verified Email
          </Button>
          <Button onClick={() => setCreateModalOpen(true)}>
            <KeyRound className="h-4 w-4" />
            Create Driver ID
          </Button>
        </div>
      </div>

      {/* One-time safe credential handoff banner */}
      {issuedCreds && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950">
          <div>
            <p className="font-bold text-[#16A34A]">
              One-Time Driver Login Credentials Ready (Share with {issuedCreds.name})
            </p>
            <p className="mt-1 font-mono text-xs">
              Driver ID: <strong>{issuedCreds.driverId}</strong> • Password:{' '}
              <strong>{issuedCreds.password}</strong>
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-800">
              For security, passwords are not stored in plaintext in the database. If forgotten
              later, use <em>Manage → Re-issue Credentials</em>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="success" onClick={copyIssuedCreds}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setIssuedCreds(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <p>
          <strong>Salary &amp; Credentials:</strong> Update monthly driver salary and payout
          status here so drivers see it live in `/driver`. Passwords are encrypted by Firebase
          Authentication; if a driver forgets theirs, click <strong>Manage</strong> to re-issue
          a replacement Driver ID &amp; password safely.
        </p>
      </div>

      <Card noPadding>
        {filteredDrivers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={UserCheck}
              title="No authorized drivers"
              description="Create a Driver ID & password or promote a verified user account."
              action={
                <Button onClick={() => setCreateModalOpen(true)}>
                  <KeyRound className="h-4 w-4" />
                  Create Driver ID
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Driver</th>
                  <th className="px-5 py-3.5 font-semibold">Login Credential</th>
                  <th className="px-5 py-3.5 font-semibold">Phone</th>
                  <th className="px-5 py-3.5 font-semibold">Assigned Bus</th>
                  <th className="px-5 py-3.5 font-semibold">Monthly Salary</th>
                  <th className="px-5 py-3.5 font-semibold">Access</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDrivers.map((driver) => {
                  const bus = busMap[driver.assignedBusId];
                  return (
                    <tr key={driver.uid} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#0F172A]">{driver.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">{driver.uid}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        {driver.driverCode ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                              <BadgeCheck className="h-3 w-3" />
                              {driver.driverCode}
                            </span>
                            <p className="text-[10px] text-slate-400">Driver ID Login</p>
                          </div>
                        ) : (
                          <div>
                            <p className="text-slate-600">{driver.email}</p>
                            <p className="text-[10px] text-slate-400">Verified Email</p>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {driver.phone || '—'}
                        </span>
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
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0F172A]">
                          {formatCurrencyINR(driver.salary || 0)}
                        </p>
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${driver.salaryStatus === 'paid'
                              ? 'bg-emerald-50 text-[#16A34A]'
                              : 'bg-amber-50 text-amber-700'
                            }`}
                        >
                          {driver.salaryStatus === 'paid' ? 'Paid' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusIndicator status={driver.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(driver)}>
                            <Edit2 className="h-3.5 w-3.5" />
                            Manage
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteDriver(driver)}
                            title="Delete driver"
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

      {/* Create Driver ID + Password Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create Driver ID Credentials"
        subtitle="Driver signs in at /login → Driver ID Login using this ID and password."
      >
        <form id="create-driver-id-form" onSubmit={handleCreateWithId} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver ID *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={createForm.driverId}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, driverId: e.target.value }))
                }
                placeholder="DRV-101"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, password: e.target.value }))
                }
                placeholder="Min 6 characters"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver Full Name *
              </label>
              <input
                type="text"
                required
                value={createForm.name}
                onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ramesh Kumar"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="+91 9876543210"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assign Bus
              </label>
              <select
                value={createForm.assignedBusId}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, assignedBusId: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {getAssignableBuses(null).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.busNumber}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Monthly Salary (₹)
              </label>
              <input
                type="number"
                min={0}
                value={createForm.salary}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, salary: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Salary Status
              </label>
              <select
                value={createForm.salaryStatus}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, salaryStatus: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>
        </form>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => setCreateModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-driver-id-form" loading={saving}>
            Create Driver ID
          </Button>
        </div>
      </Modal>

      {/* Authorize Existing Verified Email Modal */}
      <Modal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Promote Verified Account to Driver"
        subtitle="Select a registered user account (must have verified email to access /driver)."
      >
        <form id="auth-driver-form" onSubmit={handleAuthorize} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Select Registered Account *
            </label>
            <select
              required
              value={authForm.uid}
              onChange={(e) => handleSelectCandidate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">-- Choose registered user --</option>
              {candidateUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.name} ({u.email}) — currently {u.role}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver Full Name *
              </label>
              <input
                type="text"
                required
                value={authForm.name}
                onChange={(e) => setAuthForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={authForm.phone}
                onChange={(e) => setAuthForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 9876543210"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assign Bus
              </label>
              <select
                value={authForm.assignedBusId}
                onChange={(e) =>
                  setAuthForm((p) => ({ ...p, assignedBusId: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {getAssignableBuses(null).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.busNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Monthly Salary (₹)
              </label>
              <input
                type="number"
                min={0}
                value={authForm.salary}
                onChange={(e) =>
                  setAuthForm((p) => ({ ...p, salary: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Salary Status
              </label>
              <select
                value={authForm.salaryStatus}
                onChange={(e) =>
                  setAuthForm((p) => ({ ...p, salaryStatus: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>
        </form>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => setAuthModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="auth-driver-form" loading={saving}>
            Authorize Driver
          </Button>
        </div>
      </Modal>

      {/* Edit Driver + Salary + Reissue Credentials Modal */}
      <Modal
        isOpen={Boolean(editingDriver)}
        onClose={() => setEditingDriver(null)}
        title={`Manage Driver: ${editingDriver?.name || ''}`}
        subtitle={
          editingDriver?.driverCode
            ? `Driver ID: ${editingDriver.driverCode}`
            : editingDriver?.email
        }
        size="lg"
      >
        <form id="edit-driver-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver Name *
              </label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={editForm.phone}
                onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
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
                value={editForm.assignedBusId}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, assignedBusId: e.target.value }))
                }
                disabled={editForm.status !== USER_STATUS.ACTIVE}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none disabled:bg-slate-100"
              >
                <option value="">Unassigned</option>
                {getAssignableBuses(editingDriver?.uid).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.busNumber} ({b.registrationNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Access Status
              </label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value={USER_STATUS.ACTIVE}>Active</option>
                <option value={USER_STATUS.INACTIVE}>Inactive</option>
                <option value={USER_STATUS.SUSPENDED}>Suspended</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                <IndianRupee className="h-3.5 w-3.5 text-[#16A34A]" />
                Monthly Salary (₹)
              </label>
              <input
                type="number"
                min={0}
                value={editForm.salary}
                onChange={(e) => setEditForm((p) => ({ ...p, salary: e.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Salary Payout Status
              </label>
              <select
                value={editForm.salaryStatus}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, salaryStatus: e.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>
        </form>

        {/* Forgotten Password Recovery / Credential Re-issue */}
        <div className="mt-5 space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
            <RefreshCw className="h-3.5 w-3.5 text-[#F59E0B]" />
            Driver Forgot Password? Re-issue Fresh Driver ID &amp; Password
          </p>
          <p className="text-[11px] text-slate-600">
            Creates a new Driver ID credential and transfers their bus, phone, and salary
            automatically (old plaintext passwords are never stored or readable in Firebase).
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={reissueForm.newDriverId}
              onChange={(e) =>
                setReissueForm((p) => ({ ...p, newDriverId: e.target.value }))
              }
              placeholder="New Driver ID (e.g. DRV-101B)"
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs uppercase focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="password"
              value={reissueForm.newPassword}
              onChange={(e) =>
                setReissueForm((p) => ({ ...p, newPassword: e.target.value }))
              }
              placeholder="New Password (min 6)"
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={reissuing}
              onClick={handleReissueCredentials}
            >
              Re-issue ID &amp; Password
            </Button>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => setEditingDriver(null)}>
            Cancel
          </Button>
          <Button type="submit" form="edit-driver-form" loading={saving}>
            Save Changes
          </Button>
        </div>
      </Modal>
    </div>
  );
}
