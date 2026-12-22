import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Factory,
  Fingerprint,
  FlaskConical,
  Layers,
  ScanFace,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import {
  AttendanceStatus,
  BiometricDevice,
  BiometricLocation,
  BiometricMethod,
  Employee,
  Language,
} from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface BiometricSimulatorModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  devices: BiometricDevice[];
  employees: Array<Pick<Employee, 'id' | 'nameEn' | 'employeeCode'>>;
  initialDevice?: BiometricDevice | null;
  onUpdated: (payload: ErpBootstrapPayload, message: string) => void;
  onOpenSyncLog?: () => void;
}

interface SimDispatchResult {
  status: 'accepted' | 'rejected';
  deviceCode: string;
  location: BiometricLocation;
  method: BiometricMethod;
  employeeCode: string;
  employeeName: string;
  evaluatedStatus: AttendanceStatus | 'Rejected';
  lateMinutes: number;
  latencyMs: number;
  reason?: string;
  syncLogId: string;
}

export const BiometricSimulatorModal: React.FC<BiometricSimulatorModalProps> = ({
  open,
  onClose,
  language,
  devices,
  employees,
  initialDevice = null,
  onUpdated,
  onOpenSyncLog,
}) => {
  const isBn = language === 'bn';
  const [deviceId, setDeviceId] = useState(initialDevice?.id || devices[0]?.id || '');
  const [method, setMethod] = useState<BiometricMethod>('fingerprint');
  const [employeeId, setEmployeeId] = useState(employees[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [punchIn, setPunchIn] = useState('09:05 AM');
  const [punchOut, setPunchOut] = useState('05:30 PM');
  const [invalidEmployeeTest, setInvalidEmployeeTest] = useState(false);

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lastResults, setLastResults] = useState<SimDispatchResult[]>([]);
  const [connectedClients, setConnectedClients] = useState<number | null>(null);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === deviceId) || devices[0] || null,
    [devices, deviceId]
  );

  const selectedLocation: BiometricLocation = selectedDevice?.location || 'HQ';

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setLastResults([]);
    const startDev = initialDevice || devices[0];
    setDeviceId(startDev?.id || '');
    setMethod(
      startDev?.supportedMethods.includes('face') && !startDev?.supportedMethods.includes('fingerprint')
        ? 'face'
        : 'fingerprint'
    );
    setEmployeeId((prev) => prev || employees[0]?.id || '');
    setPunchIn(startDev?.location === 'FACTORY' ? '08:26 AM' : '09:05 AM');
    setInvalidEmployeeTest(false);
  }, [open, initialDevice, devices, employees]);

  const applyTimePreset = (preset: 'on_time' | 'late' | 'early_out') => {
    if (preset === 'on_time') {
      setPunchIn(selectedLocation === 'FACTORY' ? '08:25 AM' : '09:04 AM');
      setPunchOut(selectedLocation === 'FACTORY' ? '05:00 PM' : '05:30 PM');
    } else if (preset === 'late') {
      setPunchIn(selectedLocation === 'FACTORY' ? '09:05 AM' : '09:40 AM');
      setPunchOut('05:30 PM');
    } else {
      setPunchIn(selectedLocation === 'FACTORY' ? '08:28 AM' : '09:02 AM');
      setPunchOut('03:15 PM');
    }
  };

  const selectedEmployee = employees.find((e) => e.id === employeeId) || employees[0];

  const payloadPreview = useMemo(() => {
    return JSON.stringify(
      {
        simulated: true,
        deviceId: selectedDevice?.code || 'HQ-BIO-01',
        location: selectedLocation,
        method,
        employeeCode: invalidEmployeeTest
          ? 'INVALID-CODE-999'
          : selectedEmployee?.employeeCode || 'MMX-001',
        date,
        punchIn,
        punchOut,
      },
      null,
      2
    );
  }, [selectedDevice, selectedLocation, method, invalidEmployeeTest, selectedEmployee, date, punchIn, punchOut]);

  const dispatchScan = async (batchMode: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await storageService.simulateBiometricScan(
        batchMode
          ? { batchMode: true, date }
          : {
              deviceId: selectedDevice?.id,
              location: selectedLocation,
              employeeId,
              method,
              date,
              punchIn,
              punchOut,
              invalidEmployeeTest,
            }
      );
      setLastResults(res.results);
      setConnectedClients(res.connectedClients);
      const accepted = res.results.filter((r) => r.status === 'accepted').length;
      const rejected = res.results.length - accepted;
      onUpdated(
        res.bootstrap,
        isBn
          ? `সিমুলেটর থেকে ${res.dispatched}টি টেস্ট স্ক্যান পাঠানো হয়েছে (${accepted} গৃহীত, ${rejected} প্রত্যাখ্যাত)।`
          : `Dispatched ${res.dispatched} simulated scan payload(s) (${accepted} accepted, ${rejected} rejected) to live sync log.`
      );
    } catch (e: any) {
      setErr(e?.message || 'Unable to dispatch simulated biometric scan.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Biometric Fingerprint Scan Simulator"
    >
      <div className="w-full max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
              <FlaskConical className="w-4 h-4" />
              {isBn ? 'টার্মিনাল পেলোড সিমুলেটর টুল' : 'Biometric Scan Payload Simulator'}
            </div>
            <h2 className="text-xl font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'HQ ও Factory টেস্ট ফিঙ্গারপ্রিন্ট স্ক্যান ডিসপ্যাচ করুন'
                : 'Dispatch Test Fingerprint & Face Scan Payloads'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? 'Real-Time Sync Log ও WebSocket স্ট্রিম সঠিকভাবে কাজ করছে কি না তা যাচাই করতে সিমুলেটেড স্ক্যান পাঠান (প্রতিটি লগ "simulated: true" হিসেবে চিহ্নিত থাকে)।'
                : 'Verify live WebSocket sync log ingestion, late-entry evaluation, and rejection handling. Dispatched events are tagged simulated: true.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close biometric simulator"
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {err && (
            <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Controls */}
            <div className="space-y-3.5">
              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-secondary)]">
                  {isBn ? 'টার্গেট টার্মিনাল (HQ / Factory)' : 'Target Terminal'}
                </span>
                <select
                  value={deviceId}
                  onChange={(e) => {
                    setDeviceId(e.target.value);
                    const nextDev = devices.find((d) => d.id === e.target.value);
                    if (nextDev) {
                      setPunchIn(nextDev.location === 'FACTORY' ? '08:26 AM' : '09:05 AM');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name} ({d.location})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="block font-semibold text-[var(--text-secondary)]">
                  {isBn ? 'বায়োমেট্রিক মাধ্যম' : 'Scan Method'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMethod('fingerprint')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border font-semibold transition ${
                      method === 'fingerprint'
                        ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Fingerprint className="w-4 h-4" />
                    Fingerprint
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('face')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border font-semibold transition ${
                      method === 'face'
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <ScanFace className="w-4 h-4" />
                    Face Scan
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-secondary)]">
                  {isBn ? 'কর্মী নির্বাচন করুন' : 'Employee'}
                </span>
                <select
                  disabled={invalidEmployeeTest}
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] disabled:opacity-50"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nameEn} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer p-2.5 rounded-xl border border-rose-500/25 bg-rose-500/5 text-rose-700 dark:text-rose-300 w-full">
                <input
                  type="checkbox"
                  checked={invalidEmployeeTest}
                  onChange={(e) => setInvalidEmployeeTest(e.target.checked)}
                />
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="font-medium">
                  {isBn
                    ? 'অবৈধ কর্মী কোড টেস্ট (Rejected পাথ যাচাই)'
                    : 'Simulate Invalid Employee Code (Test Rejection Log)'}
                </span>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Date</span>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Punch In</span>
                  <input
                    type="text"
                    value={punchIn}
                    onChange={(e) => setPunchIn(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Punch Out</span>
                  <input
                    type="text"
                    value={punchOut}
                    onChange={(e) => setPunchOut(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                  Presets:
                </span>
                <button
                  type="button"
                  onClick={() => applyTimePreset('on_time')}
                  className="px-2.5 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                >
                  On Time
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset('late')}
                  className="px-2.5 py-1 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold"
                >
                  Late (+25m)
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset('early_out')}
                  className="px-2.5 py-1 rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold"
                >
                  Early Out
                </button>
              </div>
            </div>

            {/* Live JSON Payload Preview */}
            <div className="space-y-2 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isBn ? 'ডিসপ্যাচ পেলোড প্রিভিউ (JSON)' : 'Payload Preview (JSON)'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                  {selectedLocation === 'FACTORY' ? (
                    <Factory className="w-3 h-3 text-amber-500" />
                  ) : (
                    <Building2 className="w-3 h-3 text-sky-500" />
                  )}
                  {selectedLocation}
                </span>
              </div>
              <pre className="flex-1 p-3.5 rounded-2xl bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto border border-slate-800 leading-relaxed">
                {payloadPreview}
              </pre>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={busy}
              onClick={() => void dispatchScan(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
            >
              <Layers className="w-4 h-4" />
              {isBn
                ? 'ব্যাচ টেস্ট (HQ + Factory ৩টি স্ক্যান)'
                : 'Dispatch Batch Burst (HQ + Factory x3)'}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenSyncLog && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSyncLog();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Activity className="w-4 h-4" />
                  {isBn ? 'লাইভ সিঙ্ক লগ দেখুন' : 'View Live Sync Log'}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void dispatchScan(false)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 shadow-sm"
              >
                <Send className="w-4 h-4" />
                {busy
                  ? isBn
                    ? 'পাঠানো হচ্ছে...'
                    : 'Dispatching...'
                  : isBn
                  ? 'টেস্ট স্ক্যান পাঠান'
                  : 'Dispatch Test Scan'}
              </button>
            </div>
          </div>

          {/* Live Dispatch Results */}
          {lastResults.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isBn
                    ? `প্রসেসিং ফলাফল (${lastResults.length}টি পেলোড)`
                    : `Sync Log Processing Results (${lastResults.length})`}
                </span>
                {connectedClients !== null && (
                  <span className="font-mono">
                    WS listeners: <strong className="text-emerald-600 dark:text-emerald-400">{connectedClients}</strong>
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {lastResults.map((item) => (
                  <div
                    key={item.syncLogId}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      item.status === 'accepted'
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.status === 'accepted' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0" />
                      )}
                      <div>
                        <span className="font-mono font-bold">{item.deviceCode}</span> ({item.location} ·{' '}
                        {item.method}) — <strong>{item.employeeName}</strong> →{' '}
                        <span className="font-bold">{item.evaluatedStatus}</span>
                        {item.lateMinutes > 0 ? ` (${item.lateMinutes}m late)` : ''}
                        {item.reason && <p className="text-[11px] opacity-90">{item.reason}</p>}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] shrink-0">{item.latencyMs}ms</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
