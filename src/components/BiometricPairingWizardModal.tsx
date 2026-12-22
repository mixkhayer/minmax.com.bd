import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Factory,
  Fingerprint,
  FlaskConical,
  KeyRound,
  Network,
  Radio,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  ShieldX,
  Sparkles,
  X,
} from 'lucide-react';
import { BiometricDevice, BiometricLocation, Language } from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { PasswordInput } from './PasswordInput';
import { TerminalPingBadge } from './TerminalPingBadge';
import {
  TerminalHealthInfo,
  formatHeartbeatTimestamp,
  formatRelativeHeartbeat,
  resolveTerminalHealth,
} from '../lib/biometricExport';

interface BiometricPairingWizardModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  devices: BiometricDevice[];
  defaultLocation?: BiometricLocation;
  onUpdated: (payload: ErpBootstrapPayload, message: string) => void;
  onOpenSyncLog?: () => void;
  onOpenSimulator?: (device: BiometricDevice | null) => void;
}

type WizardStep = 1 | 2 | 3 | 4;

function generateSecureToken(): string {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  return (
    'mmx_bio_' +
    Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  );
}

export const BiometricPairingWizardModal: React.FC<BiometricPairingWizardModalProps> = ({
  open,
  onClose,
  language,
  devices,
  defaultLocation = 'HQ',
  onUpdated,
  onOpenSyncLog,
  onOpenSimulator,
}) => {
  const isBn = language === 'bn';
  const [step, setStep] = useState<WizardStep>(1);

  // Step 1: Floor & Hardware Profile
  const [location, setLocation] = useState<BiometricLocation>(defaultLocation);
  const [brandOrModel, setBrandOrModel] = useState('ZKTeco');
  const [protocol, setProtocol] = useState<'zkteco_adms' | 'hikvision_isapi' | 'webhook_push'>(
    'zkteco_adms'
  );
  const [supportsFinger, setSupportsFinger] = useState(true);
  const [supportsFace, setSupportsFace] = useState(true);

  // Step 2: Terminal Identity & Network
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [zoneLabel, setZoneLabel] = useState('');
  const [ipOrHost, setIpOrHost] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [shiftStart, setShiftStart] = useState(defaultLocation === 'FACTORY' ? '08:30' : '09:00');
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [pairedDevice, setPairedDevice] = useState<BiometricDevice | null>(null);

  // Step 3: API Token Setup & Constant-Time Verification
  const [ingestUrl, setIngestUrl] = useState(
    `${typeof window !== 'undefined' ? window.location.origin : ''}/api/hr/biometric-ingest`
  );
  const [tokenConfigured, setTokenConfigured] = useState(false);
  const [tokenSource, setTokenSource] = useState<'env' | 'runtime' | 'none'>('none');
  const [maskedToken, setMaskedToken] = useState<string | null>(null);
  const [setupToken, setSetupToken] = useState('');
  const [verifyCandidate, setVerifyCandidate] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    reason: string;
    verifiedAt: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Step 4: Final Handshake / Ping
  const [pingResult, setPingResult] = useState<{
    ok: boolean;
    latencyMs?: number;
    text: string;
  } | null>(null);

  // Real-time heartbeat & ping monitor
  const [healthMap, setHealthMap] = useState<Record<string, TerminalHealthInfo>>({});
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const suggestedCode = useMemo(() => {
    const prefix = location === 'FACTORY' ? 'FAC-BIO-' : 'HQ-BIO-';
    let maxNum = 0;
    for (const d of devices) {
      if (d.code.startsWith(prefix)) {
        const num = parseInt(d.code.slice(prefix.length), 10);
        if (Number.isFinite(num) && num > maxNum) maxNum = num;
      }
    }
    return `${prefix}${String(maxNum + 1).padStart(2, '0')}`;
  }, [devices, location]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setLocation(defaultLocation);
    setBrandOrModel('ZKTeco');
    setProtocol('zkteco_adms');
    setSupportsFinger(true);
    setSupportsFace(true);
    setCode('');
    setName('');
    setZoneLabel('');
    setIpOrHost('');
    setSerialNumber('');
    setShiftStart(defaultLocation === 'FACTORY' ? '08:30' : '09:00');
    setGraceMinutes(15);
    setPairedDevice(null);
    setSetupToken('');
    setVerifyCandidate('');
    setVerifyResult(null);
    setPingResult(null);
    setErrorMsg(null);
    setNotice(null);

    storageService
      .getBiometricGatewayConfig()
      .then((res) => {
        setIngestUrl(res.ingestUrl);
        setTokenConfigured(res.tokenConfigured);
        setTokenSource(res.tokenSource);
        setMaskedToken(res.maskedToken);
      })
      .catch(() => {
        // non-blocking
      });
  }, [open, defaultLocation]);

  const refreshHealth = useMemo(
    () => async () => {
      setHealthLoading(true);
      try {
        const res = await storageService.fetchBiometricHealth();
        const next: Record<string, TerminalHealthInfo> = {};
        for (const t of res.terminals) {
          next[t.deviceId] = t;
          next[t.deviceCode] = t;
        }
        setHealthMap(next);
        setHealthCheckedAt(res.checkedAt);
      } catch {
        // fallback cleanly to device-derived health
      } finally {
        setHealthLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    void refreshHealth();
    const timer = window.setInterval(() => {
      void refreshHealth();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [open, refreshHealth]);

  const getDeviceHealth = (dev: BiometricDevice): TerminalHealthInfo => {
    return (
      healthMap[dev.id] ||
      healthMap[dev.code] ||
      resolveTerminalHealth(dev)
    );
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleStep1Next = () => {
    setErrorMsg(null);
    if (!supportsFinger && !supportsFace) {
      setErrorMsg(
        isBn
          ? 'অন্তত Fingerprint অথবা Face Scan নির্বাচন করুন।'
          : 'Enable at least Fingerprint or Face Scan for this terminal.'
      );
      return;
    }
    if (!code) setCode(suggestedCode);
    if (!name) {
      setName(
        location === 'FACTORY'
          ? 'Gazipur Factory Floor Terminal'
          : 'Uttara HQ Entrance Terminal'
      );
    }
    if (!zoneLabel) {
      setZoneLabel(location === 'FACTORY' ? 'Assembly Floor Gate' : 'Main Reception Lobby');
    }
    setShiftStart(location === 'FACTORY' ? '08:30' : '09:00');
    setStep(2);
  };

  const handleRegisterAndContinue = async () => {
    setErrorMsg(null);
    setNotice(null);
    if (!code.trim() || !name.trim()) {
      setErrorMsg(isBn ? 'টার্মিনাল কোড ও নাম দিন।' : 'Terminal code and name are required.');
      return;
    }
    const methods: Array<'fingerprint' | 'face'> = [];
    if (supportsFinger) methods.push('fingerprint');
    if (supportsFace) methods.push('face');

    setBusy(true);
    try {
      const res = await storageService.saveBiometricDevice({
        id: pairedDevice?.id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location,
        zoneLabel: zoneLabel.trim() || (location === 'FACTORY' ? 'Gazipur Plant Gate' : 'Uttara HQ Gate'),
        supportedMethods: methods,
        brandOrModel,
        protocol,
        ipOrHost: ipOrHost.trim(),
        serialNumber: serialNumber.trim(),
        shiftStart,
        graceMinutes,
        status: 'online',
      });
      setPairedDevice(res.device);
      onUpdated(
        res.bootstrap,
        isBn
          ? `টার্মিনাল ${res.device.code} (${res.device.location}) নিবন্ধিত হয়েছে। এবার API টোকেন যাচাই করুন।`
          : `Terminal ${res.device.code} (${res.device.location}) registered. Proceed to API token verification.`
      );
      setNotice(
        isBn
          ? `${res.device.code} সংরক্ষিত — নিচে API টোকেন সেট ও যাচাই করুন।`
          : `${res.device.code} saved — configure and verify the API token below.`
      );
      setStep(3);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to register biometric terminal.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToken = async () => {
    setErrorMsg(null);
    setNotice(null);
    const trimmed = setupToken.trim();
    if (trimmed.length < 8) {
      setErrorMsg(
        isBn
          ? 'API টোকেন কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : 'API token must be at least 8 characters long.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await storageService.saveBiometricGatewayConfig({ token: trimmed });
      setTokenConfigured(res.tokenConfigured);
      setTokenSource(res.tokenSource);
      setMaskedToken(res.maskedToken);
      setVerifyCandidate(trimmed);
      setSetupToken('');
      setVerifyResult(null);
      setNotice(
        isBn
          ? `নতুন সিক্রেট টোকেন সেভ হয়েছে (${res.maskedToken})। এখন নিচের Verify বাটনে ক্লিক করে যাচাই করুন।`
          : `Secret API token saved (${res.maskedToken}). Click Verify Token below to confirm handshake.`
      );
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to save API token.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyToken = async () => {
    setErrorMsg(null);
    setVerifyResult(null);
    if (!verifyCandidate.trim()) {
      setErrorMsg(
        isBn
          ? 'যাচাই করতে API টোকেন লিখুন।'
          : 'Enter the API token configured on the terminal to verify.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await storageService.verifyBiometricGatewayToken({
        token: verifyCandidate.trim(),
      });
      setTokenConfigured(res.tokenConfigured);
      setTokenSource(res.tokenSource);
      setMaskedToken(res.maskedToken);
      setVerifyResult({
        verified: res.verified,
        reason: res.reason,
        verifiedAt: res.verifiedAt,
      });
    } catch (e: any) {
      setErrorMsg(e?.message || 'Token verification request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunHandshakePing = async () => {
    if (!pairedDevice) return;
    setBusy(true);
    setErrorMsg(null);
    setPingResult(null);
    try {
      const res = await storageService.testBiometricDevice(pairedDevice.id);
      const text = isBn
        ? `পেয়ারিং সম্পন্ন! ${res.device.code} (${res.latencyMs}ms) — Real-Time Sync Log-এ লাইভ টেস্ট ইভেন্ট পাঠানো হয়েছে।`
        : `Pairing complete! ${res.device.code} responded in ${res.latencyMs}ms — live event delivered to Real-Time Sync Log.`;
      setPingResult({ ok: true, latencyMs: res.latencyMs, text });
      setPairedDevice(res.device);
      onUpdated(res.bootstrap, text);
      void refreshHealth();
    } catch (e: any) {
      setPingResult({
        ok: false,
        text: e?.message || 'Terminal handshake ping failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const stepLabels: Array<[WizardStep, string]> = [
    [1, isBn ? 'ফ্লোর ও হার্ডওয়্যার' : 'Floor & Hardware'],
    [2, isBn ? 'নেটওয়ার্ক ও শিফট' : 'Network & Shift'],
    [3, isBn ? 'API টোকেন যাচাই' : 'API Token Verify'],
    [4, isBn ? 'টেস্ট ও গো-লাইভ' : 'Handshake & Go Live'],
  ];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Biometric Hardware Pairing Wizard"
    >
      <div className="w-full max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-interactive)] mb-1">
              <Radio className="w-4 h-4" />
              {isBn ? 'ধাপে ধাপে হার্ডওয়্যার পেয়ারিং উইজার্ড' : 'Guided Hardware Pairing Wizard'}
            </div>
            <h2 className="text-xl font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'HQ ও Factory বায়োমেট্রিক টার্মিনাল পেয়ার করুন'
                : 'Pair Physical Fingerprint & Face Scan Terminal'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? 'মেশিন নির্বাচন, নেটওয়ার্ক সেটআপ, API টোকেন ভেরিফিকেশন এবং লাইভ হ্যান্ডশেক পিং — সব এক জায়গায়।'
                : 'Connect HQ & Factory biometric hardware with constant-time API token verification and live WebSocket sync confirmation.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hardware pairing wizard"
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] grid grid-cols-2 sm:grid-cols-4 gap-2">
          {stepLabels.map(([num, label]) => {
            const active = step === num;
            const done = step > num || (num === 3 && verifyResult?.verified) || (num === 4 && pingResult?.ok);
            return (
              <div
                key={num}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[var(--brand-primary)]/10 border-[var(--brand-primary)] text-[var(--text-primary)]'
                    : done
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[var(--surface-elevated)]/50 border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                    done
                      ? 'bg-emerald-500 text-white'
                      : active
                      ? 'bg-[var(--brand-primary)] text-white'
                      : 'bg-[var(--surface-card)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : num}
                </span>
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>

        {/* Live Terminal Ping & Heartbeat Strip */}
        <div className="px-6 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              {isBn
                ? 'লাইভ টার্মিনাল পিং ও হার্টবিট মনিটর'
                : 'Live Terminal Ping & Heartbeat Monitor'}
            </span>
            <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-secondary)]">
              {healthCheckedAt && (
                <span>
                  {isBn ? 'আপডেট:' : 'Checked:'} {formatRelativeHeartbeat(healthCheckedAt, isBn)}
                </span>
              )}
              <button
                type="button"
                disabled={healthLoading}
                onClick={() => void refreshHealth()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] font-sans font-semibold"
              >
                <RefreshCw className={`w-3 h-3 ${healthLoading ? 'animate-spin' : ''}`} />
                {isBn ? 'পিং রিফ্রেশ' : 'Ping Check'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {devices.slice(0, 6).map((dev) => {
              const info = getDeviceHealth(dev);
              return (
                <div
                  key={dev.id}
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono font-bold text-[var(--text-primary)] truncate">
                      {dev.code}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)] truncate">
                      {dev.location} · {formatRelativeHeartbeat(info.lastHeartbeatAt, isBn)}
                    </p>
                  </div>
                  <TerminalPingBadge
                    state={info.state}
                    lastHeartbeatAt={info.lastHeartbeatAt}
                    latencyMs={info.lastLatencyMs}
                    isBn={isBn}
                    compact
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {notice && (
            <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="font-semibold text-[var(--text-primary)]">
                  {isBn ? '১. টার্মিনালটি কোথায় স্থাপন করা হবে?' : '1. Select Deployment Floor'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['HQ', Building2, 'Uttara Corporate HQ', isBn ? 'অফিস প্রবেশপথ / ফ্লোর (শিফট ০৯:০০)' : 'Reception / Floor Gates (Shift 09:00)'],
                      ['FACTORY', Factory, 'Gazipur Factory Floor', isBn ? 'প্রোডাকশন ও মেইন গেট (শিফট ০৮:৩০)' : 'Plant Gates & Lines (Shift 08:30)'],
                    ] as const
                  ).map(([val, Icon, title, desc]) => {
                    const selected = location === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setLocation(val)}
                        className={`p-4 rounded-2xl border text-left transition flex items-start gap-3 ${
                          selected
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/10 ring-1 ring-[var(--brand-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 hover:border-[var(--brand-primary)]/50'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            val === 'FACTORY'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-[var(--text-primary)]">{title}</div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'মেশিন ব্র্যান্ড / মডেল' : 'Hardware Brand / Model'}
                  </span>
                  <select
                    value={brandOrModel}
                    onChange={(e) => setBrandOrModel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    <option value="ZKTeco">ZKTeco (Fingerprint / SpeedFace)</option>
                    <option value="Hikvision">Hikvision MinMoe Face Terminal</option>
                    <option value="Dahua">Dahua Biometric Access</option>
                    <option value="Suprema">Suprema BioStation</option>
                    <option value="Generic REST">Other (HTTPS Push Gateway)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'সিঙ্ক প্রোটোকল' : 'Push Protocol'}
                  </span>
                  <select
                    value={protocol}
                    onChange={(e) =>
                      setProtocol(e.target.value as 'zkteco_adms' | 'hikvision_isapi' | 'webhook_push')
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    <option value="zkteco_adms">ZKTeco ADMS / Cloud Push</option>
                    <option value="hikvision_isapi">Hikvision ISAPI Event Push</option>
                    <option value="webhook_push">HTTPS JSON Webhook Push</option>
                  </select>
                </label>
              </div>

              <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isBn ? 'সাপোর্টেড বায়োমেট্রিক সেন্সর' : 'Enabled Biometric Sensors'}
                </span>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supportsFinger}
                      onChange={(e) => setSupportsFinger(e.target.checked)}
                    />
                    <Fingerprint className="w-4 h-4 text-[var(--brand-interactive)]" />
                    <span className="font-medium">Fingerprint Scanner</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supportsFace}
                      onChange={(e) => setSupportsFace(e.target.checked)}
                    />
                    <ScanFace className="w-4 h-4 text-emerald-500" />
                    <span className="font-medium">Face Recognition Camera</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleStep1Next}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  {isBn ? 'পরবর্তী ধাপ' : 'Next: Network'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
                <Network className="w-4 h-4 text-[var(--brand-interactive)]" />
                {isBn ? '২. টার্মিনাল আইডেন্টিটি ও নেটওয়ার্ক তথ্য' : '2. Terminal Identity, Network & Shift'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Terminal ID / Code *</span>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder={suggestedCode}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Machine Name *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Gazipur Line-2 Entrance"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Gate / Floor Zone</span>
                  <input
                    type="text"
                    value={zoneLabel}
                    onChange={(e) => setZoneLabel(e.target.value)}
                    placeholder="e.g. Main Security Lobby"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Device IP / Host:Port</span>
                  <input
                    type="text"
                    value={ipOrHost}
                    onChange={(e) => setIpOrHost(e.target.value)}
                    placeholder="e.g. 192.168.10.45:4370"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Hardware Serial Number</span>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="e.g. ZK994821004"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Shift Start</span>
                    <input
                      type="time"
                      value={shiftStart}
                      onChange={(e) => setShiftStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Grace (min)</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={graceMinutes}
                      onChange={(e) => setGraceMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {isBn ? 'পূর্ববর্তী' : 'Back'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRegisterAndContinue()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
                >
                  {busy
                    ? isBn
                      ? 'নিবন্ধন হচ্ছে...'
                      : 'Registering...'
                    : isBn
                    ? 'সেভ করুন ও টোকেন যাচাইয়ে যান'
                    : 'Register & Verify Token'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: API Token Setup & Verification */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {isBn ? 'টার্মিনাল Push Webhook Endpoint' : 'Terminal Push Endpoint URL'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('url', ingestUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold"
                  >
                    {copiedKey === 'url' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'url' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="block p-2.5 rounded-lg bg-slate-950 text-sky-300 font-mono text-[11px] break-all border border-slate-800">
                  POST {ingestUrl}
                </code>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span>
                    Header: <strong className="font-mono text-[var(--text-primary)]">x-biometric-token</strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] border ${
                      tokenConfigured
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {tokenConfigured ? `Active: ${maskedToken} (${tokenSource})` : 'No Token Set'}
                  </span>
                </div>
              </div>

              {/* Optional: Set or Rotate Token */}
              <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[var(--brand-interactive)]" />
                    {isBn
                      ? 'ধাপ A: নতুন গেটওয়ে টোকেন সেট / রোটেট করুন (প্রয়োজনে)'
                      : 'Step A: Configure or Rotate Gateway API Token'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSetupToken(generateSecureToken())}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold hover:border-[var(--brand-primary)]"
                  >
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    {isBn ? 'নতুন টোকেন তৈরি করুন' : 'Generate Strong Token'}
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <PasswordInput
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder="Enter or generate secret token (min 8 chars)..."
                    wrapperClassName="flex-1"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveToken()}
                    className="px-4 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 shrink-0"
                  >
                    {isBn ? 'টোকেন সেভ' : 'Save Token'}
                  </button>
                </div>
              </div>

              {/* Mandatory Verify Step */}
              <div className="p-4 rounded-2xl border border-sky-500/35 bg-sky-500/5 space-y-2.5">
                <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-sky-500" />
                  {isBn
                    ? 'ধাপ B: টার্মিনালে দেওয়া API টোকেন যাচাই করুন'
                    : 'Step B: Verify Physical Terminal API Token'}
                </span>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isBn
                    ? 'সার্ভার constant-time যাচাইয়ের মাধ্যমে নিশ্চিত করবে যে আপনার মেশিনের টোকেনটি সঠিক এবং নিরাপদ।'
                    : 'Runs a constant-time server verification check confirming the token configured on your hardware matches the ERP gateway.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <PasswordInput
                    value={verifyCandidate}
                    onChange={(e) => setVerifyCandidate(e.target.value)}
                    placeholder="Paste terminal API token to verify..."
                    wrapperClassName="flex-1"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyToken()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    {isBn ? 'টোকেন যাচাই করুন' : 'Verify Token'}
                  </button>
                </div>

                {verifyResult && (
                  <div
                    className={`p-3 rounded-xl border flex items-start gap-2 ${
                      verifyResult.verified
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {verifyResult.verified ? (
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldX className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold">
                        {verifyResult.verified
                          ? isBn
                            ? 'API টোকেন যাচাই সফল হয়েছে!'
                            : 'API Token Verified'
                          : isBn
                          ? 'API টোকেন মেলেনি'
                          : 'Verification Failed'}
                      </p>
                      <p className="text-[11px] opacity-90">{verifyResult.reason}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {isBn ? 'পূর্ববর্তী' : 'Back'}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]"
                >
                  {isBn ? 'পরবর্তী: হ্যান্ডশেক টেস্ট' : 'Next: Test & Go Live'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Handshake Test Ping & Go Live */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      {isBn ? 'পেয়ারকৃত টার্মিনাল' : 'Paired Terminal Summary'}
                    </p>
                    <p className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                      {pairedDevice?.code || code} — {pairedDevice?.name || name}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {pairedDevice?.location || location} · {pairedDevice?.protocol || protocol} ·{' '}
                      {pairedDevice?.ipOrHost || ipOrHost || 'Push Mode'}
                    </p>
                  </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase border ${
                        verifyResult?.verified
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                      }`}
                    >
                      {verifyResult?.verified ? 'Token Verified' : 'Token Pending'}
                    </span>
                  </div>
                  {pairedDevice && (() => {
                    const info = getDeviceHealth(pairedDevice);
                    return (
                      <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                        <TerminalPingBadge
                          state={info.state}
                          lastHeartbeatAt={info.lastHeartbeatAt}
                          latencyMs={pingResult?.latencyMs ?? info.lastLatencyMs}
                          isBn={isBn}
                          showHeartbeat
                        />
                        <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                          {info.lastHeartbeatAt
                            ? formatHeartbeatTimestamp(info.lastHeartbeatAt)
                            : 'Awaiting first heartbeat'}
                        </span>
                      </div>
                    );
                  })()}
                </div>

              <div className="p-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3 text-center">
                <Activity className="w-8 h-8 mx-auto text-emerald-500" />
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {isBn
                      ? 'লাইভ কানেকশন হ্যান্ডশেক পিং চালান'
                      : 'Run Live Handshake Ping'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] max-w-md mx-auto mt-1">
                    {isBn
                      ? 'এটি Real-Time Sync Log ও Audit Log-এ একটি লাইভ কানেকশন টেস্ট ইভেন্ট পাঠিয়ে মেশিনটি চালু হওয়া নিশ্চিত করবে।'
                      : 'Dispatches a real connection test event to the WebSocket Real-Time Sync Log and records an immutable audit trail.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || !pairedDevice}
                  onClick={() => void handleRunHandshakePing()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-sm"
                >
                  <Activity className="w-4 h-4" />
                  {busy
                    ? isBn
                      ? 'টেস্ট চলছে...'
                      : 'Running Handshake...'
                    : isBn
                    ? 'টেস্ট পিং চালান'
                    : 'Run Handshake Test Ping'}
                </button>
              </div>

              {pingResult && (
                <div
                  className={`p-3.5 rounded-xl border font-medium ${
                    pingResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {pingResult.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {isBn ? 'পূর্ববর্তী' : 'Back'}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenSimulator && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = pairedDevice;
                        onClose();
                        onOpenSimulator(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20"
                    >
                      <FlaskConical className="w-4 h-4" />
                      {isBn ? 'টেস্ট স্ক্যান সিমুলেটর' : 'Test in Simulator'}
                    </button>
                  )}
                  {onOpenSyncLog && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSyncLog();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <Activity className="w-4 h-4" />
                      {isBn ? 'লাইভ সিঙ্ক লগ দেখুন' : 'Open Live Sync Log'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2 rounded-xl font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)]"
                  >
                    {isBn ? 'সম্পন্ন' : 'Done'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
