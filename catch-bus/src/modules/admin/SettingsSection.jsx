import { useEffect, useMemo, useState } from 'react';
import { MapPin, Save, ShieldCheck, UserCog } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Map, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import { saveCollegeSettings, updateUserRoleAccess } from '../../services/settingsService';
import { ROLES, USER_STATUS } from '../../utils/constants';
import { reverseGeocodeLocation } from '../../utils/geocode';

export default function SettingsSection({ collegeSettings, users = [] }) {
  const { user: currentUser } = useAuth();
  const [form, setForm] = useState({
    name: collegeSettings?.name || '',
    latitude: collegeSettings?.latitude ?? 17.385044,
    longitude: collegeSettings?.longitude ?? 78.486671,
    address: collegeSettings?.address || '',
  });
  const [saving, setSaving] = useState(false);

  const [selectedUid, setSelectedUid] = useState('');
  const [grantingAdmin, setGrantingAdmin] = useState(false);

  useEffect(() => {
    if (collegeSettings) {
      setForm({
        name: collegeSettings.name || '',
        latitude: collegeSettings.latitude ?? 17.385044,
        longitude: collegeSettings.longitude ?? 78.486671,
        address: collegeSettings.address || '',
      });
    }
  }, [collegeSettings]);

  const adminUsers = useMemo(
    () => users.filter((u) => u.role === ROLES.ADMIN),
    [users]
  );

  const nonAdminUsers = useMemo(
    () => users.filter((u) => u.role !== ROLES.ADMIN),
    [users]
  );

  const handleMapClick = async ({ lat, lng }) => {
    setForm((prev) => ({
      ...prev,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    }));
    const { name: placeName, address: fullAddress } = await reverseGeocodeLocation(lat, lng);
    setForm((prev) => ({
      ...prev,
      name: !prev.name.trim() && placeName ? placeName : prev.name,
      address: fullAddress || prev.address,
    }));
    toast.success(
      placeName
        ? `Campus pin set near "${placeName}".`
        : 'Campus pin coordinates updated.'
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCollegeSettings(form);
      toast.success('College campus settings saved!');
    } catch (err) {
      toast.error(err?.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleGrantAdmin = async (e) => {
    e.preventDefault();
    if (!selectedUid) return;
    setGrantingAdmin(true);
    try {
      await updateUserRoleAccess(selectedUid, ROLES.ADMIN, USER_STATUS.ACTIVE);
      toast.success('Administrator role granted.');
      setSelectedUid('');
    } catch (err) {
      toast.error(err?.message || 'Failed to grant administrator access.');
    } finally {
      setGrantingAdmin(false);
    }
  };

  const handleRevokeAdmin = async (targetUser) => {
    if (targetUser.uid === currentUser?.uid) {
      toast.error('You cannot revoke your own administrator role while signed in.');
      return;
    }
    try {
      await updateUserRoleAccess(targetUser.uid, ROLES.STUDENT, USER_STATUS.ACTIVE);
      toast.success(`${targetUser.email} changed back to student role.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to update administrator access.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card
          className="xl:col-span-5"
          title="College Campus Destination"
          subtitle="All morning bus routes automatically terminate at this campus"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Campus Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="NEXATHON Institute of Technology"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Campus Address *
              </label>
              <textarea
                required
                rows={3}
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Main Campus Gate, University Road"
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Latitude *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.latitude}
                  onChange={(e) => setForm((p) => ({ ...p, latitude: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Longitude *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.longitude}
                  onChange={(e) => setForm((p) => ({ ...p, longitude: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Stored at <code className="font-mono">settings/college</code> in Firebase Realtime
                Database. Admin write access enforced by security rules.
              </span>
            </div>

            <Button type="submit" loading={saving} className="w-full" size="lg">
              <Save className="h-4 w-4" />
              Save Campus Configuration
            </Button>
          </form>
        </Card>

        <Card
          className="xl:col-span-7"
          title="Campus Location Pin"
          subtitle="Click anywhere on the map to relocate the college campus marker"
        >
          <div className="mb-3 flex items-center gap-2 text-xs text-slate-500">
            <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>
              Current pin: {Number(form.latitude).toFixed(5)},{' '}
              {Number(form.longitude).toFixed(5)}
            </span>
          </div>
          <Map
            heightClass="h-[460px]"
            center={[Number(form.latitude) || 17.385, Number(form.longitude) || 78.486]}
            zoom={14}
            college={{
              name: form.name || 'College Campus',
              address: form.address,
              latitude: Number(form.latitude),
              longitude: Number(form.longitude),
            }}
            onMapClick={handleMapClick}
          />
        </Card>
      </div>

      {/* Administrator Access Delegation */}
      <Card
        title="Administrator Access Management"
        subtitle="Grant admin privileges to other registered & email-verified Gmail accounts"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form onSubmit={handleGrantAdmin} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Select Registered Account to Promote to Admin
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                required
                value={selectedUid}
                onChange={(e) => setSelectedUid(e.target.value)}
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">-- Choose registered account --</option>
                {nonAdminUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.email}) — {u.role}
                  </option>
                ))}
              </select>
              <Button type="submit" loading={grantingAdmin}>
                <UserCog className="h-4 w-4" />
                Grant Admin
              </Button>
            </div>
            <p className="text-[11px] text-slate-500">
              The account owner must verify their email via <code>/verify-email</code> before
              accessing <code>/admin</code>. To authorize drivers, use the Driver Management tab.
            </p>
          </form>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Current Administrators ({adminUsers.length})
            </p>
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {adminUsers.map((admin) => (
                <div
                  key={admin.uid}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#0F172A]">
                      {admin.name}{' '}
                      {admin.uid === currentUser?.uid && (
                        <span className="text-[#2563EB]">(You)</span>
                      )}
                    </p>
                    <p className="truncate text-slate-500">{admin.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusIndicator status={admin.status || USER_STATUS.ACTIVE} />
                    {admin.uid !== currentUser?.uid && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRevokeAdmin(admin)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
