import { useEffect, useState } from 'react';
import { MapPin, Save, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Map } from '../../components/shared';
import { saveCollegeSettings } from '../../services/settingsService';

export default function SettingsSection({ collegeSettings }) {
  const [form, setForm] = useState({
    name: collegeSettings?.name || '',
    latitude: collegeSettings?.latitude ?? 17.385044,
    longitude: collegeSettings?.longitude ?? 78.486671,
    address: collegeSettings?.address || '',
  });
  const [saving, setSaving] = useState(false);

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

  const handleMapClick = ({ lat, lng }) => {
    setForm((prev) => ({
      ...prev,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    }));
    toast.success('Campus pin coordinates updated.');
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

  return (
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
  );
}

