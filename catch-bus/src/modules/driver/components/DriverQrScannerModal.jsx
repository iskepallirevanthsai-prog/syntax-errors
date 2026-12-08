import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  QrCode,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Modal } from '../../../components/shared';
import {
  parseStudentQrPayload,
  recordStudentBoarding,
} from '../../../services/safetyService';
import { ROLES } from '../../../utils/constants';
import { formatDateTime, getLocalDateKey } from '../../../utils/formatters';

export default function DriverQrScannerModal({
  isOpen,
  onClose,
  bus,
  driverUid,
  boardingLogs = {},
}) {
  const [scanMode, setScanMode] = useState('BOARDED'); // 'BOARDED' | 'DROPPED'
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scannedStudent, setScannedStudent] = useState(null);
  const [manualInput, setManualInput] = useState('');
  const [saving, setSaving] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastScannedRawRef = useRef('');

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScannedStudent(null);
      setCameraError('');
      lastScannedRawRef.current = '';
    }
    return () => stopCamera();
  }, [isOpen]);

  const handleDecodedPayload = async (rawText) => {
    if (!rawText || rawText === lastScannedRawRef.current) return;
    const parsed = parseStudentQrPayload(rawText);
    if (!parsed || !parsed.uid) {
      toast.error('Unrecognized QR code. Ask the student to open their Catch Bus QR Pass.');
      return;
    }

    lastScannedRawRef.current = rawText;
    setScannedStudent(parsed);
    stopCamera();

    if (bus?.id && parsed.busId && parsed.busId !== bus.id) {
      toast.error(
        `Warning: ${parsed.name} (${parsed.rollNumber}) is assigned to another bus!`,
        { duration: 5000 }
      );
      return;
    }

    // Auto-record boarding/deboarding right away when matching bus QR scans!
    setSaving(true);
    try {
      await recordStudentBoarding({
        busId: bus.id,
        dateKey: getLocalDateKey(0),
        uid: parsed.uid,
        studentName: parsed.name,
        rollNumber: parsed.rollNumber,
        stopId: parsed.stopId,
        stopName: parsed.stopName,
        status: scanMode,
        verifiedBy: driverUid,
        verifiedByRole: ROLES.DRIVER,
        method: 'QR_SCAN',
      });
      toast.success(
        `${parsed.name} (${parsed.rollNumber}) marked ${scanMode}!`
      );
    } catch (err) {
      toast.error(err?.message || 'Unable to save boarding verification.');
    } finally {
      setSaving(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    setScannedStudent(null);
    lastScannedRawRef.current = '';

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (code?.data) {
            handleDecodedPayload(code.data);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setCameraError(err?.message || 'Camera permission denied.');
      stopCamera();
    }
  };

  const handleManualCheckIn = async (e) => {
    e.preventDefault();
    const val = manualInput.trim();
    if (!val) return;
    if (val.startsWith('{')) {
      await handleDecodedPayload(val);
      setManualInput('');
      return;
    }

    // Manual roll-number / UID match against existing today logs or quick entry
    const cleanRoll = val.toUpperCase();
    const existingEntry = Object.values(boardingLogs || {}).find(
      (entry) =>
        String(entry.rollNumber || '').toUpperCase() === cleanRoll ||
        String(entry.studentId || '') === val
    );
    const targetUid = existingEntry?.studentId || `manual_${cleanRoll}`;
    setSaving(true);
    try {
      await recordStudentBoarding({
        busId: bus.id,
        dateKey: getLocalDateKey(0),
        uid: targetUid,
        studentName: existingEntry?.studentName || `Roll ${cleanRoll}`,
        rollNumber: cleanRoll,
        stopId: existingEntry?.stopId || null,
        stopName: existingEntry?.stopName || 'Verified at Door',
        status: scanMode,
        verifiedBy: driverUid,
        verifiedByRole: ROLES.DRIVER,
        method: 'MANUAL_CODE',
      });
      setManualInput('');
      toast.success(`Roll ${cleanRoll} marked ${scanMode}!`);
    } catch (err) {
      toast.error(err?.message || 'Unable to record manual check-in.');
    } finally {
      setSaving(false);
    }
  };

  const todayLogs = Object.values(boardingLogs || {}).sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  );
  const boardedCount = todayLogs.filter((l) => l.status === 'BOARDED').length;
  const droppedCount = todayLogs.filter((l) => l.status === 'DROPPED').length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`QR Boarding & Deboarding Scanner — Bus ${bus?.busNumber || ''}`}
      subtitle={`Today: ${boardedCount} Boarded • ${droppedCount} Dropped`}
      size="lg"
    >
      <div className="space-y-4">
        {/* Scan Action Mode Toggle */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setScanMode('BOARDED')}
            className={`rounded-lg py-2 transition-all ${
              scanMode === 'BOARDED'
                ? 'bg-[#16A34A] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Boarding Check-In (BOARDED)
          </button>
          <button
            type="button"
            onClick={() => setScanMode('DROPPED')}
            className={`rounded-lg py-2 transition-all ${
              scanMode === 'DROPPED'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Drop-Off Verification (DROPPED)
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-center">
          <canvas ref={canvasRef} className="hidden" />
          {cameraActive ? (
            <div className="relative">
              <video
                ref={videoRef}
                muted
                playsInline
                className="mx-auto max-h-64 w-full object-cover"
              />
              <div className="flex items-center justify-between bg-slate-900 px-3 py-2 text-xs text-white">
                <span>Point camera at Student&apos;s QR Boarding Pass...</span>
                <Button type="button" size="sm" variant="danger" onClick={stopCamera}>
                  Stop Camera
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 p-6 text-slate-300">
              <QrCode className="h-10 w-10 text-emerald-400" />
              <p className="text-xs">
                {cameraError || 'Start rear camera to scan student Catch Bus QR Passes.'}
              </p>
              <Button type="button" size="sm" onClick={startCamera}>
                <Camera className="h-4 w-4" />
                {scannedStudent ? 'Scan Next Student' : 'Start QR Camera'}
              </Button>
            </div>
          )}
        </div>

        {/* Last Scanned Student Banner */}
        {scannedStudent && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
              bus?.id && scannedStudent.busId && scannedStudent.busId !== bus.id
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {bus?.id && scannedStudent.busId && scannedStudent.busId !== bus.id ? (
                <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              )}
              <div>
                <p className="font-bold">
                  {scannedStudent.name} ({scannedStudent.rollNumber})
                </p>
                <p className="text-[11px] opacity-80">
                  Stop: {scannedStudent.stopName || 'Assigned Stop'}
                  {bus?.id && scannedStudent.busId && scannedStudent.busId !== bus.id
                    ? ' • Assigned to a DIFFERENT bus!'
                    : ''}
                </p>
              </div>
            </div>
            {bus?.id && scannedStudent.busId && scannedStudent.busId !== bus.id && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={saving}
                onClick={async () => {
                  await recordStudentBoarding({
                    busId: bus.id,
                    dateKey: getLocalDateKey(0),
                    uid: scannedStudent.uid,
                    studentName: scannedStudent.name,
                    rollNumber: scannedStudent.rollNumber,
                    stopId: scannedStudent.stopId,
                    stopName: scannedStudent.stopName,
                    status: scanMode,
                    verifiedBy: driverUid,
                    verifiedByRole: ROLES.DRIVER,
                    method: 'QR_SCAN_OVERRIDE',
                  });
                  toast.success(`Override recorded: ${scannedStudent.name} (${scanMode})`);
                }}
              >
                Allow Override ({scanMode})
              </Button>
            )}
          </div>
        )}

        {/* Quick Roll / Code Fallback */}
        <form onSubmit={handleManualCheckIn} className="flex gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Or enter Student Roll Number (e.g. 24CSE104)..."
            className="h-9 flex-1 rounded-xl border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
          />
          <Button type="submit" size="sm" variant="secondary" loading={saving}>
            <UserCheck className="h-3.5 w-3.5" />
            Mark {scanMode}
          </Button>
        </form>

        {/* Verified Log List */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-bold text-[#0F172A]">
            Today&apos;s Verified Boarding Log ({todayLogs.length})
          </p>
          {todayLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No students scanned yet today.</p>
          ) : (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {todayLogs.map((log) => (
                <div
                  key={log.studentId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {log.studentName}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({log.rollNumber})
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {log.stopName || 'Boarding Stop'} • {formatDateTime(log.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        log.status === 'BOARDED'
                          ? 'bg-emerald-100 text-[#16A34A]'
                          : 'bg-blue-100 text-[#2563EB]'
                      }`}
                    >
                      {log.status}
                    </span>
                    {log.status === 'BOARDED' && (
                      <button
                        type="button"
                        onClick={() =>
                          recordStudentBoarding({
                            busId: bus.id,
                            dateKey: getLocalDateKey(0),
                            uid: log.studentId,
                            studentName: log.studentName,
                            rollNumber: log.rollNumber,
                            stopId: log.stopId,
                            stopName: log.stopName,
                            status: 'DROPPED',
                            verifiedBy: driverUid,
                            verifiedByRole: ROLES.DRIVER,
                            method: 'DRIVER_TAP',
                          })
                        }
                        className="rounded-lg border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] hover:bg-blue-50"
                      >
                        Drop
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

