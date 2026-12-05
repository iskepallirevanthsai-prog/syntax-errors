import { useEffect, useMemo, useState } from 'react';
import { IndianRupee, MapPin, Save, ShieldCheck, UserCog, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Map, StatusIndicator } from '../../components/shared';
import { useAuth } from '../../hooks/useAuth';
import {
  DEFAULT_FEE_SETTINGS,
  createAdminAccount,
  saveCollegeSettings,
  saveFeeSettings,
  updateUserRoleAccess,
} from '../../services/settingsService';
import { ROLES, USER_STATUS } from '../../utils/constants';
import { reverseGeocodeLocation } from '../../utils/geocode';
import { parseGoogleMapsInput } from '../../utils/googleMaps';

export default function SettingsSection({ collegeSettings, feeSettings, users = [] }) {
  const { user: currentUser } = useAuth();
  const [form, setForm] = useState({
    name: collegeSettings?.name || '',
    latitude: collegeSettings?.latitude ?? 17.385044,
    longitude: collegeSettings?.longitude ?? 78.486671,
    address: collegeSettings?.address || '',
  });
  const [saving, setSaving] = useState(false);
  const [gmapsUrl, setGmapsUrl] = useState('');
  const [mapCenter, setMapCenter] = useState([
    Number(collegeSettings?.latitude) || 17.385044,
    Number(collegeSettings?.longitude) || 78.486671,
  ]);

  const [feeForm, setFeeForm] = useState(feeSettings || DEFAULT_FEE_SETTINGS);
  const [savingFees, setSavingFees] = useState(false);

  const [selectedUid, setSelectedUid] = useState('');
  const [grantingAdmin, setGrantingAdmin] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  useEffect(() => {
    if (collegeSettings) {
      const nextLat = collegeSettings.latitude ?? 17.385044;
      const nextLng = collegeSettings.longitude ?? 78.486671;
      setForm({
        name: collegeSettings.name || '',
        latitude: nextLat,
        longitude: nextLng,
        address: collegeSettings.address || '',
      });
      setMapCenter([Number(nextLat), Number(nextLng)]);
    }
  }, [collegeSettings]);

  useEffect(() => {
    if (feeSettings) {
      setFeeForm(feeSettings);
    }
  }, [feeSettings]);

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

  const handleApplyCampusGoogleMaps = async () => {
    const parsed = parseGoogleMapsInput(gmapsUrl);
    if (!parsed) {
      toast.error('Paste a Google Maps link with @lat,lng or "lat, lng".');
      return;
    }
    setGmapsUrl('');
    setMapCenter([parsed.lat, parsed.lng]);
    await handleMapClick(parsed);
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

  const handleSaveFees = async (e) => {
    e.preventDefault();
    setSavingFees(true);
    try {
      await saveFeeSettings(feeForm);
      toast.success('Annual transport fee policy saved!');
    } catch (err) {
      toast.error(err?.message || 'Unable to save fee settings.');
    } finally {
      setSavingFees(false);
    }
  };

  const handleZoneChange = (idx, field, val) => {
    setFeeForm((prev) => ({
      ...prev,
      zones: (prev.zones || []).map((z, i) =>
        i === idx ? { ...z, [field]: val } : z
      ),
    }));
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

  const handleCreateAdminWithPassword = async (e) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const created = await createAdminAccount(newAdminForm);
      toast.success(
        created.verificationSent
          ? `Admin "${created.name}" created! Verification email sent to ${created.email}.`
          : `Admin "${created.name}" created! Ask them to verify email via /verify-email before opening /admin.`
      );
      setNewAdminForm({ name: '', email: '', password: '' });
    } catch (err) {
      toast.error(err?.message || 'Unable to create administrator account.');
    } finally {
      setCreatingAdmin(false);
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
                placeholder="Main College Campus"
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
                Database.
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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
              Current pin: {Number(form.latitude).toFixed(5)},{' '}
              {Number(form.longitude).toFixed(5)}
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={gmapsUrl}
                onChange={(e) => setGmapsUrl(e.target.value)}
                placeholder="Paste Google Maps link..."
                className="h-8 w-48 rounded-lg border border-slate-300 px-2.5 text-[11px] focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleApplyCampusGoogleMaps}
              >
                Locate
              </Button>
            </div>
          </div>
          <Map
            heightClass="h-[460px]"
            center={mapCenter}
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

      {/* Annual Bus Fee Policy (By Location Distance or Set of Locations / Zones) */}
      <Card
        title="Annual Transport Fee Policy"
        subtitle="Configure how annual student/faculty bus fees are calculated by boarding location"
      >
        <form onSubmit={handleSaveFees} className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                setFeeForm((p) => ({ ...p, mode: 'location_distance' }))
              }
              className={`rounded-xl border p-3.5 text-left transition-all ${feeForm.mode === 'location_distance'
                  ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
            >
              <p className="text-xs font-bold text-[#0F172A]">
                Option 1: Auto-Calculate by Stop Distance
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Base annual fee + per-km rate from boarding stop to college campus.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFeeForm((p) => ({ ...p, mode: 'location_zones' }))}
              className={`rounded-xl border p-3.5 text-left transition-all ${feeForm.mode === 'location_zones'
                  ? 'border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
            >
              <p className="text-xs font-bold text-[#0F172A]">
                Option 2: Set of Locations (Fee Zones / Slabs)
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Fixed annual fee slabs by distance zone (plus per-stop overrides in Route Editor).
              </p>
            </button>
          </div>

          {feeForm.mode === 'location_distance' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Base Annual Fee (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={feeForm.baseAnnualFee}
                  onChange={(e) =>
                    setFeeForm((p) => ({ ...p, baseAnnualFee: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rate per Km (₹ / year)
                </label>
                <input
                  type="number"
                  min={0}
                  value={feeForm.ratePerKmAnnual}
                  onChange={(e) =>
                    setFeeForm((p) => ({ ...p, ratePerKmAnnual: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(feeForm.zones || []).map((zone, idx) => (
                <div
                  key={zone.id || idx}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3"
                >
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Location Set / Zone Name
                    </label>
                    <input
                      type="text"
                      value={zone.name}
                      onChange={(e) => handleZoneChange(idx, 'name', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Max Radius (km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={zone.maxKm}
                      onChange={(e) => handleZoneChange(idx, 'maxKm', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Annual Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={zone.annualFee}
                      onChange={(e) => handleZoneChange(idx, 'annualFee', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" loading={savingFees}>
              <IndianRupee className="h-4 w-4" />
              Save Annual Fee Settings
            </Button>
          </div>
        </form>
      </Card>

      {/* Administrator Access Delegation */}
      <Card
        title="Administrator Access Management"
        subtitle="Create new admin credentials with Email + Password or promote existing verified accounts"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
            {/* Create New Admin with Email + Password */}
            <form
              onSubmit={handleCreateAdminWithPassword}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                <UserPlus className="h-3.5 w-3.5 text-[#2563EB]" />
                Create New Admin (Email &amp; Password)
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={newAdminForm.name}
                  onChange={(e) =>
                    setNewAdminForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Full Name *"
                  className="h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={newAdminForm.email}
                  onChange={(e) =>
                    setNewAdminForm((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="Admin Email *"
                  className="h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newAdminForm.password}
                  onChange={(e) =>
                    setNewAdminForm((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Password (6+ chars) *"
                  className="h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500">
                  A verification email is sent automatically for first-time `/admin` sign-in.
                </p>
                <Button
                  type="submit"
                  size="sm"
                  loading={creatingAdmin}
                  className="shrink-0 whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Admin
                </Button>
              </div>
            </form>

            {/* Promote Existing Registered Account */}
            <form onSubmit={handleGrantAdmin} className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700">
                Or Promote Registered Account to Admin
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  required
                  value={selectedUid}
                  onChange={(e) => setSelectedUid(e.target.value)}
                  className="h-10 w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">-- Choose registered account --</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  loading={grantingAdmin}
                  className="shrink-0 whitespace-nowrap"
                >
                  <UserCog className="h-4 w-4" />
                  Grant Admin
                </Button>
              </div>
              <p className="text-[11px] text-slate-500">
                The account owner must verify their email via <code>/verify-email</code> before
                accessing <code>/admin</code>.
              </p>
            </form>
          </div>

          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Current Administrators ({adminUsers.length})
            </p>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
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
