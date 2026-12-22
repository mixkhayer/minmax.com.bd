import React, { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Factory,
  Fingerprint,
  KeyRound,
  Plug,
  ScanFace,
  ShieldCheck,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import {
  BiometricDevice,
  BiometricLocation,
  Language,
} from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { PasswordInput } from './PasswordInput';

interface BiometricConnectModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  devices: BiometricDevice[];
  initialDevice?: BiometricDevice | null;
  initialTab?: 'device' | 'webhook' | 'test';
  onUpdated: (payload: ErpBootstrapPayload, message: string) => void;
}

export const BiometricConnectModal: React.FC<BiometricConnectModalProps> = ({
  open,
  onClose,
  language,
  devices,
  initialDevice = null,
  initialTab = 'device',
  onUpdated,
}) => {
  const isBn = language === 'bn';
  const [tab, setTab] = useState<'device' | 'webhook' | 'test'>(initialTab);

  // Device form state
  const [editingId, setEditingId] = useState<string | undefined>(initialDevice?.id);
  const [code, setCode] = useState(initialDevice?.code || '');
  const [name, setName] = useState(initialDevice?.name || '');
  const [location, setLocation] = useState<BiometricLocation>(initialDevice?.location || 'HQ');
  const [zoneLabel, setZoneLabel] = useState(initialDevice?.zoneLabel || '');
  const [supportsFinger, setSupportsFinger] = useState(
    initialDevice ? initialDevice.supportedMethods.includes('fingerprint') : true
  );
  const [supportsFace, setSupportsFace] = useState(
    initialDevice ? initialDevice.supportedMethods.includes('face') : true
  );
  const [brandOrModel, setBrandOrModel] = useState(initialDevice?.brandOrModel || 'ZKTeco');
  const [ipOrHost, setIpOrHost] = useState(initialDevice?.ipOrHost || '');
  const [serialNumber, setSerialNumber] = useState(initialDevice?.serialNumber || '');
  const [protocol, setProtocol] = useState<'webhook_push' | 'zkteco_adms' | 'hikvision_isapi'>(
    initialDevice?.protocol || 'zkteco_adms'
  );
  const [shiftStart, setShiftStart] = useState(initialDevice?.shiftStart || '09:00');
  const [graceMinutes, setGraceMinutes] = useState(initialDevice?.graceMinutes ?? 15);
  const [status, setStatus] = useState<'online' | 'offline' | 'maintenance'>(
    initialDevice?.status || 'online'
  );

  // Gateway webhook state
  const [ingestUrl, setIngestUrl] = useState(
    `${typeof window !== 'undefined' ? window.location.origin : ''}/api/hr/biometric-ingest`
  );
  const [tokenConfigured, setTokenConfigured] = useState(false);
  const [tokenSource, setTokenSource] = useState<'env' | 'runtime' | 'none'>('none');
  const [maskedToken, setMaskedToken] = useState<string | null>(null);
  const [newToken, setNewToken] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Test ping state
  const [pingDeviceId, setPingDeviceId] = useState(initialDevice?.id || devices[0]?.id || '');
  const [pingResult, setPingResult] = useState<{ ok: boolean; text: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setErr(null);
    setMsg(null);
    setPingResult(null);
    if (initialDevice) {
      setEditingId(initialDevice.id);
      setCode(initialDevice.code);
      setName(initialDevice.name);
      setLocation(initialDevice.location);
      setZoneLabel(initialDevice.zoneLabel);
      setSupportsFinger(initialDevice.supportedMethods.includes('fingerprint'));
      setSupportsFace(initialDevice.supportedMethods.includes('face'));
      setBrandOrModel(initialDevice.brandOrModel || 'ZKTeco');
      setIpOrHost(initialDevice.ipOrHost || '');
      setSerialNumber(initialDevice.serialNumber || '');
      setProtocol(initialDevice.protocol || 'zkteco_adms');
      setShiftStart(initialDevice.shiftStart);
      setGraceMinutes(initialDevice.graceMinutes);
      setStatus(initialDevice.status);
      setPingDeviceId(initialDevice.id);
    } else {
      setEditingId(undefined);
      setCode('');
      setName('');
      setLocation('HQ');
      setZoneLabel('');
      setSupportsFinger(true);
      setSupportsFace(true);
      setBrandOrModel('ZKTeco');
      setIpOrHost('');
      setSerialNumber('');
      setProtocol('zkteco_adms');
      setShiftStart('09:00');
      setGraceMinutes(15);
      setStatus('online');
      setPingDeviceId(devices[0]?.id || '');
    }

    storageService
      .getBiometricGatewayConfig()
      .then((res) => {
        setIngestUrl(res.ingestUrl);
        setTokenConfigured(res.tokenConfigured);
        setTokenSource(res.tokenSource);
        setMaskedToken(res.maskedToken);
      })
      .catch(() => {
        // ignore config load error silently
      });
  }, [open, initialDevice, initialTab, devices]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (!code.trim() || !name.trim()) {
      setErr(isBn ? 'মেশিন কোড এবং নাম আবশ্যক।' : 'Machine code and name are required.');
      return;
    }
    const methods: Array<'fingerprint' | 'face'> = [];
    if (supportsFinger) methods.push('fingerprint');
    if (supportsFace) methods.push('face');
    if (methods.length === 0) {
      setErr(
        isBn
          ? 'অন্তত Fingerprint অথবা Face Scan নির্বাচন করুন।'
          : 'Select at least Fingerprint or Face Scan.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await storageService.saveBiometricDevice({
        id: editingId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location,
        zoneLabel: zoneLabel.trim() || (location === 'FACTORY' ? 'Gazipur Plant Gate' : 'Uttara HQ Gate'),
        supportedMethods: methods,
        brandOrModel: brandOrModel.trim(),
        ipOrHost: ipOrHost.trim(),
        serialNumber: serialNumber.trim(),
        protocol,
        shiftStart,
        graceMinutes,
        status,
      });
      setPingDeviceId(res.device.id);
      const text = isBn
        ? `মেশিন ${res.device.code} (${res.device.location}) সফলভাবে কানেক্ট ও সংরক্ষিত হয়েছে।`
        : `Machine ${res.device.code} (${res.device.location}) connected and saved.`;
      setMsg(text);
      onUpdated(res.bootstrap, text);
    } catch (e: any) {
      setErr(e?.message || 'Failed to save biometric machine.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDevice = async () => {
    if (!editingId) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await storageService.deleteBiometricDevice(editingId);
      const text = isBn ? `মেশিন ${code} তালিকা থেকে সরানো হয়েছে।` : `Removed biometric machine ${code}.`;
      onUpdated(res.bootstrap, text);
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Unable to remove machine.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (newToken.trim().length < 8) {
      setErr(
        isBn
          ? 'টোকেন কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : 'Device gateway token must be at least 8 characters.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await storageService.saveBiometricGatewayConfig({ token: newToken.trim() });
      setTokenConfigured(res.tokenConfigured);
      setTokenSource(res.tokenSource);
      setMaskedToken(res.maskedToken);
      setNewToken('');
      setMsg(
        isBn
          ? `গেটওয়ে টোকেন নিরাপদে সংরক্ষিত হয়েছে (${res.maskedToken})।`
          : `Gateway token securely saved (${res.maskedToken}).`
      );
    } catch (e: any) {
      setErr(e?.message || 'Unable to save gateway token.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunTestPing = async () => {
    if (!pingDeviceId) return;
    setBusy(true);
    setErr(null);
    setPingResult(null);
    try {
      const res = await storageService.testBiometricDevice(pingDeviceId);
      const text = isBn
        ? `কানেকশন টেস্ট সফল — ${res.device.code} (${res.latencyMs}ms)। লাইভ সিঙ্ক লগে টেস্ট ইভেন্ট পাঠানো হয়েছে!`
        : `Connection test succeeded — ${res.device.code} (${res.latencyMs}ms). Live event pushed to Real-Time Sync Log!`;
      setPingResult({ ok: true, text });
      onUpdated(res.bootstrap, text);
    } catch (e: any) {
      const text = e?.message || 'Terminal connection test failed.';
      setPingResult({ ok: false, text });
    } finally {
      setBusy(false);
    }
  };

  const samplePayload = JSON.stringify(
    {
      employeeCode: 'MMX-001',
      deviceId: (code || devices[0]?.code || 'HQ-BIO-01').toUpperCase(),
      location: location || 'HQ',
      method: supportsFace && !supportsFinger ? 'face' : 'fingerprint',
      date: new Date().toISOString().slice(0, 10),
      punchIn: '09:08 AM',
      punchOut: '05:30 PM',
    },
    null,
    2
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Connect Biometric Fingerprint and Face Scan Machines"
    >
      <div className="w-full max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-interactive)] mb-1">
              <Plug className="w-4 h-4" />
              {isBn ? 'HQ ও Factory হার্ডওয়্যার কানেকশন' : 'HQ & Factory Terminal Integration'}
            </div>
            <h2 className="text-xl font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'ফিঙ্গারপ্রিন্ট ও ফেস স্ক্যান মেশিন কানেক্ট করুন'
                : 'Connect Fingerprint & Face Scan Machines'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? 'নতুন মেশিন যোগ করুন, IP/Serial সেট করুন, সিকিউর Webhook টোকেন দিন এবং লাইভ কানেকশন টেস্ট করুন।'
                : 'Register ZKTeco, Hikvision, Dahua, or push-webhook terminals, configure the gateway token, and run a live test ping.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close connect machine modal"
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="px-6 pt-4 flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3 text-xs">
          {(
            [
              ['device', Plug, isBn ? 'মেশিন যোগ / এডিট' : 'Add / Edit Machine'],
              ['webhook', Webhook, isBn ? 'Webhook ও টোকেন সেটআপ' : 'Webhook & Token'],
              ['test', Activity, isBn ? 'কানেকশন টেস্ট পিং' : 'Test Connection'],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setErr(null);
                setMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold border transition ${
                tab === id
                  ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 space-y-4">
          {msg && (
            <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs">
              {err}
            </div>
          )}

          {/* TAB 1: Add / Edit Terminal */}
          {tab === 'device' && (
            <form onSubmit={(e) => void handleSaveDevice(e)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'টার্মিনাল / মেশিন কোড *' : 'Machine Code / Terminal ID *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HQ-BIO-02 or FAC-BIO-03"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'মেশিনের নাম *' : 'Machine Name *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Uttara HQ Floor 2 Gate"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'লোকেশন (HQ / Factory)' : 'Location'}
                  </span>
                  <select
                    value={location}
                    onChange={(e) => {
                      const loc = e.target.value as BiometricLocation;
                      setLocation(loc);
                      if (!editingId) setShiftStart(loc === 'FACTORY' ? '08:30' : '09:00');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    <option value="HQ">Uttara HQ</option>
                    <option value="FACTORY">Gazipur Factory</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'গেট / জোন' : 'Gate / Zone Label'}
                  </span>
                  <input
                    type="text"
                    value={zoneLabel}
                    onChange={(e) => setZoneLabel(e.target.value)}
                    placeholder="e.g. Main Security Entrance"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'ব্র্যান্ড / মডেল' : 'Brand / Model'}
                  </span>
                  <select
                    value={brandOrModel}
                    onChange={(e) => setBrandOrModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    <option value="ZKTeco">ZKTeco (Fingerprint / Face)</option>
                    <option value="Hikvision">Hikvision MinMoe Face</option>
                    <option value="Dahua">Dahua Biometric</option>
                    <option value="Suprema">Suprema BioStation</option>
                    <option value="Generic REST">Other (REST Push Webhook)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'সিঙ্ক প্রোটোকল' : 'Sync Protocol'}
                  </span>
                  <select
                    value={protocol}
                    onChange={(e) =>
                      setProtocol(e.target.value as 'webhook_push' | 'zkteco_adms' | 'hikvision_isapi')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  >
                    <option value="zkteco_adms">ZKTeco ADMS / Cloud Push</option>
                    <option value="hikvision_isapi">Hikvision ISAPI Event Push</option>
                    <option value="webhook_push">HTTPS JSON Webhook Push</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'মেশিন IP / Host:Port' : 'Device IP / Host:Port'}
                  </span>
                  <input
                    type="text"
                    value={ipOrHost}
                    onChange={(e) => setIpOrHost(e.target.value)}
                    placeholder="e.g. 192.168.1.201:4370"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isBn ? 'ডিভাইস সিরিয়াল নং' : 'Device Serial Number'}
                  </span>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="e.g. ZK829104432"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Shift Start</span>
                  <input
                    type="time"
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Grace (mins)</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={graceMinutes}
                      onChange={(e) => setGraceMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'online' | 'offline' | 'maintenance')}
                      className="w-full px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                    >
                      <option value="online">Online</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="offline">Offline</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Biometric Modes */}
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <span className="block font-semibold text-[var(--text-secondary)]">
                  {isBn ? 'সাপোর্টেড বায়োমেট্রিক মাধ্যম' : 'Supported Verification Modes'}
                </span>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supportsFinger}
                      onChange={(e) => setSupportsFinger(e.target.checked)}
                    />
                    <Fingerprint className="w-4 h-4 text-[var(--brand-interactive)]" />
                    <span>Fingerprint Scan</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={supportsFace}
                      onChange={(e) => setSupportsFace(e.target.checked)}
                    />
                    <ScanFace className="w-4 h-4 text-emerald-500" />
                    <span>Face Recognition Scan</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                {editingId ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteDevice()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isBn ? 'মেশিন সরান' : 'Remove Machine'}
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-lg font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
                  >
                    {busy
                      ? isBn
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : editingId
                      ? isBn
                        ? 'আপডেট করুন'
                        : 'Update Machine'
                      : isBn
                      ? 'মেশিন কানেক্ট ও সেভ'
                      : 'Connect & Save Machine'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: Webhook URL & Secure Gateway Token */}
          {tab === 'webhook' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {isBn ? 'মেশিন Push Webhook URL (HQ ও Factory)' : 'Biometric Push Endpoint URL'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('url', ingestUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold"
                  >
                    {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'url' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="block p-2.5 rounded-lg bg-slate-950 text-sky-300 font-mono text-[11px] break-all border border-slate-800">
                  POST {ingestUrl}
                </code>
              </div>

              <form
                onSubmit={(e) => void handleSaveToken(e)}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <KeyRound className="w-4 h-4 text-[var(--brand-interactive)]" />
                    {isBn ? 'ডিভাইস গেটওয়ে সিকিউরিটি টোকেন' : 'Device Gateway Token (x-biometric-token)'}
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                      tokenConfigured
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {tokenConfigured ? `Configured (${tokenSource})` : 'Not Set'}
                  </span>
                </div>
                {maskedToken && (
                  <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                    Active masked token: <strong className="text-[var(--text-primary)]">{maskedToken}</strong>
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <PasswordInput
                    value={newToken}
                    onChange={(e) => setNewToken(e.target.value)}
                    placeholder={
                      isBn
                        ? 'নতুন সিক্রেট টোকেন লিখুন (কমপক্ষে ৮ অক্ষর)...'
                        : 'Enter new secret device token (min 8 chars)...'
                    }
                    wrapperClassName="flex-1"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[var(--text-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 shrink-0"
                  >
                    {isBn ? 'টোকেন সেভ করুন' : 'Save Token'}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  {isBn
                    ? 'টোকেনটি সার্ভারে নিরাপদে থাকে এবং ব্রাউজারে কখনো পুরো দেখানো হয় না।'
                    : 'Token stays server-side only; machines send it in the x-biometric-token header.'}
                </p>
              </form>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {isBn ? 'উদাহরণ JSON পেলোড (Fingerprint / Face)' : 'Sample Device Push JSON Payload'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('payload', samplePayload)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold"
                  >
                    {copiedKey === 'payload' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'payload' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 text-emerald-200 font-mono text-[11px] overflow-x-auto border border-slate-800">
                  {samplePayload}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: Live Terminal Connection Test Ping */}
          {tab === 'test' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-3">
                <label className="block space-y-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {isBn ? 'কোন মেশিনটি টেস্ট করবেন?' : 'Select HQ or Factory Machine to Test'}
                  </span>
                  <select
                    value={pingDeviceId}
                    onChange={(e) => setPingDeviceId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name} ({d.location})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                  {devices.find((d) => d.id === pingDeviceId)?.location === 'FACTORY' ? (
                    <Factory className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-sky-500" />
                  )}
                  <span>
                    {isBn
                      ? 'টেস্ট পিং চালালে একটি আসল সিঙ্ক ইভেন্ট Real-Time Sync Log ও Audit Log-এ রেকর্ড হবে।'
                      : 'Running a test ping emits a live event to Real-Time Sync Log and records an immutable audit entry.'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={busy || !pingDeviceId}
                  onClick={() => void handleRunTestPing()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-sm"
                >
                  <Activity className="w-4 h-4" />
                  {busy
                    ? isBn
                      ? 'টেস্ট হচ্ছে...'
                      : 'Pinging Terminal...'
                    : isBn
                    ? 'কানেকশন টেস্ট পিং চালান'
                    : 'Run Connection Test Ping'}
                </button>
              </div>

              {pingResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium ${
                    pingResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {pingResult.text}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
