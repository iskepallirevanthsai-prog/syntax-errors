import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Share2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Modal, StatusIndicator } from '../../../components/shared';
import {
  createOrSyncParentShare,
  encodeStudentQrPayload,
  revokeParentShare,
  triggerSosAlert,
} from '../../../services/safetyService';
import { formatDateTime } from '../../../utils/formatters';

export default function SafetyPassModal({
  isOpen,
  onClose,
  initialTab = 'qr', // 'qr' | 'parent' | 'sos'
  uid,
  studentRecord,
  profile,
  bus,
  route,
  stop,
  liveBus,
  boardingLog = null,
  studentCoords = null,
}) {
  const [tab, setTab] = useState(initialTab);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [sosType, setSosType] = useState('SOS');
  const [sosMessage, setSosMessage] = useState('');
  const [sendingSos, setSendingSos] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const qrPayload = encodeStudentQrPayload({
    uid,
    name: studentRecord?.name || profile?.name || 'Commuter',
    rollNumber: studentRecord?.rollNumber || 'COMMUTER',
    busId: bus?.id || null,
    stopId: stop?.id || null,
    stopName: stop?.name || '',
  });

  useEffect(() => {
    if (!isOpen || !uid) return;
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, uid, qrPayload]);

  const shareToken = studentRecord?.parentShareToken || '';
  const shareUrl = shareToken ? `${window.location.origin}/track/${shareToken}` : '';

  const handleCreateOrRefreshShare = async () => {
    setShareLoading(true);
    try {
      const token = await createOrSyncParentShare({
        studentRecord,
        bus,
        route,
        stop,
        liveBus,
        boardingStatus: boardingLog?.status || null,
      });
      const nextUrl = `${window.location.origin}/track/${token}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(nextUrl).catch(() => {});
      }
      toast.success('Parent Live-Track link ready & copied to clipboard!');
    } catch (err) {
      toast.error(err?.message || 'Unable to generate parent link.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Parent Live-Track link copied!');
    } catch {
      toast.error('Copy failed — copy the link shown below.');
    }
  };

  const handleRevokeShare = async () => {
    if (!shareToken) return;
    setShareLoading(true);
    try {
      await revokeParentShare({
        uid,
        busId: bus?.id || null,
        shareToken,
      });
      toast.success('Parent share link revoked.');
    } catch (err) {
      toast.error(err?.message || 'Unable to revoke link.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleTriggerSos = async (e) => {
    e.preventDefault();
    setSendingSos(true);
    try {
      let lat = studentCoords?.latitude ?? null;
      let lng = studentCoords?.longitude ?? null;
      if (lat === null && navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              lat = pos.coords.latitude;
              lng = pos.coords.longitude;
              resolve();
            },
            () => resolve(),
            { enableHighAccuracy: true, timeout: 4000 }
          );
        });
      }

      await triggerSosAlert({
        reporterId: uid,
        reporterName: studentRecord?.name || profile?.name || 'Student',
        reporterRole: studentRecord?.passengerType === 'faculty' ? 'faculty' : 'student',
        busId: bus?.id || null,
        busNumber: bus?.busNumber || '',
        stopName: stop?.name || '',
        latitude: lat,
        longitude: lng,
        type: sosType,
        message: sosMessage,
      });
      setSosMessage('');
      toast.success('SOS Alert dispatched to Driver & Transport Admin immediately!');
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Failed to dispatch SOS alert.');
    } finally {
      setSendingSos(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Safety Pass, Parent Track & SOS"
      subtitle={`${studentRecord?.name || 'Commuter'} (${studentRecord?.rollNumber || '—'}) • Bus ${bus?.busNumber || '—'}`}
    >
      <div className="space-y-4">
        {/* Modal Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('qr')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
              tab === 'qr' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-500'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            QR Pass
          </button>
          <button
            type="button"
            onClick={() => setTab('parent')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
              tab === 'parent' ? 'bg-white text-[#2563EB] shadow-xs' : 'text-slate-500'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            Parent Link
          </button>
          <button
            type="button"
            onClick={() => setTab('sos')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
              tab === 'sos' ? 'bg-[#DC2626] text-white shadow-xs' : 'text-[#DC2626]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            SOS Alert
          </button>
        </div>

        {/* 1. Digital QR Boarding Pass */}
        {tab === 'qr' && (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex max-w-xs flex-col items-center rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 shadow-xs">
              <div className="mb-2 flex w-full items-center justify-between text-left">
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">
                    {studentRecord?.name || profile?.name}
                  </p>
                  <p className="font-mono text-[11px] font-semibold text-[#2563EB]">
                    {studentRecord?.rollNumber || 'PASS'}
                  </p>
                </div>
                <span className="rounded-lg bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-white">
                  Bus {bus?.busNumber || '—'}
                </span>
              </div>

              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Digital Bus Boarding QR Pass"
                  className="h-48 w-48 rounded-xl border border-slate-200 bg-white p-2"
                />
              ) : (
                <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                  Generating QR...
                </div>
              )}

              <p className="mt-2 text-xs font-semibold text-slate-700">
                Stop: {stop?.name || 'Not selected'}
              </p>

              <div className="mt-2">
                {boardingLog?.status === 'BOARDED' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-[#16A34A]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    BOARDED ({formatDateTime(boardingLog.updatedAt)})
                  </span>
                ) : boardingLog?.status === 'DROPPED' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-[11px] font-bold text-[#2563EB]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    DROPPED ({formatDateTime(boardingLog.updatedAt)})
                  </span>
                ) : (
                  <StatusIndicator status="inactive" label="Show to Driver to Scan & Board" />
                )}
              </div>
            </div>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`catch-bus-pass-${studentRecord?.rollNumber || 'qr'}.png`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                Save QR Pass Image
              </a>
            )}
          </div>
        )}

        {/* 2. Parent / Guardian Read-Only Live Track Link */}
        {tab === 'parent' && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-slate-700">
              <p className="font-bold text-[#0F172A]">Share Live Bus &amp; Boarding Status with Parents</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                Parents can open this read-only link on any phone (no login required) to see live bus
                location, trip status, scheduled pickup, and when you were scanned <strong>BOARDED</strong>{' '}
                or <strong>DROPPED</strong>. Private fee/account details stay hidden.
              </p>
            </div>

            {shareUrl ? (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <p className="text-[11px] font-bold text-[#16A34A]">Active Parent Live-Track Link</p>
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onClick={(e) => e.target.select()}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-[11px] text-[#0F172A]"
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={handleCopyShareUrl}>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </Button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Track my Catch Bus (${bus?.busNumber || ''}) & boarding status live: ${shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    WhatsApp Parent
                  </a>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    loading={shareLoading}
                    onClick={handleRevokeShare}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                    Revoke
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                className="w-full"
                loading={shareLoading}
                onClick={handleCreateOrRefreshShare}
              >
                <Share2 className="h-4 w-4" />
                Generate Parent Live-Track Link
              </Button>
            )}
          </div>
        )}

        {/* 3. One-Tap SOS Emergency Dispatch */}
        {tab === 'sos' && (
          <form onSubmit={handleTriggerSos} className="space-y-3 text-xs">
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <p className="text-[11px] leading-relaxed">
                Immediately sends your GPS location, bus details, and alert to the{' '}
                <strong>Bus Driver</strong> and <strong>Transport Admin</strong>.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSosType('SOS')}
                className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                  sosType === 'SOS'
                    ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Safety / Medical SOS
              </button>
              <button
                type="button"
                onClick={() => setSosType('BREAKDOWN')}
                className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                  sosType === 'BREAKDOWN'
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Bus Issue / Stranded
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Emergency Details (Optional)
              </label>
              <textarea
                rows={2}
                value={sosMessage}
                onChange={(e) => setSosMessage(e.target.value)}
                placeholder="e.g., Bus hasn't passed main road / need immediate assistance"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#DC2626] focus:outline-none"
              />
            </div>

            <Button type="submit" variant="danger" loading={sendingSos} className="w-full">
              <ShieldAlert className="h-4 w-4" />
              Send Immediate SOS Alert
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}

