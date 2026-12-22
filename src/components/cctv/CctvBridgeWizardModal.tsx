import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Factory,
  KeyRound,
  Network,
  Radio,
  ShieldCheck,
  ShieldX,
  X,
} from 'lucide-react';
import {
  CctvBridgeConfigSummary,
  CctvBridgeType,
  CctvCamera,
  CctvLocation,
  CctvProtocol,
  Language,
} from '../../core/types';
import { buildRelayConfigSnippet, validateSafePlaybackUrl } from '../../core/cctvPolicy';
import { ErpBootstrapPayload, storageService } from '../../services/storageService';
import { PasswordInput } from '../PasswordInput';
import { TerminalPingBadge } from '../TerminalPingBadge';

interface CctvBridgeWizardModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  initialCamera?: CctvCamera | null;
  onSaved: (camera: CctvCamera, bootstrap?: ErpBootstrapPayload) => void;
}

type Step = 1 | 2 | 3 | 4;

const BRIDGE_OPTIONS: Array<{ id: CctvBridgeType; label: string; desc: string }> = [
  { id: 'mediamtx', label: 'MediaMTX Relay', desc: 'RTSP → Low-latency HLS & WebRTC (Recommended)' },
  { id: 'go2rtc', label: 'go2rtc Bridge', desc: 'Multi-camera Hikvision/Dahua WebRTC relay' },
  { id: 'ffmpeg_relay', label: 'FFmpeg HLS Worker', desc: 'Lightweight RTSP → .m3u8 segmenter' },
  { id: 'hikvision_nvr', label: 'Hikvision NVR', desc: 'Direct ISAPI / relay bridge channel' },
  { id: 'dahua_nvr', label: 'Dahua NVR', desc: 'Direct HTTP snapshot / relay bridge' },
];

function generateBridgeToken(): string {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  return 'mmx_cctv_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const CctvBridgeWizardModal: React.FC<CctvBridgeWizardModalProps> = ({
  open,
  onClose,
  language,
  initialCamera = null,
  onSaved,
}) => {
  const isBn = language === 'bn';
  const [step, setStep] = useState<Step>(1);

  // Step 1
  const [location, setLocation] = useState<CctvLocation>('HQ');
  const [nvrBrand, setNvrBrand] = useState('Hikvision DS-7616NI');
  const [bridgeType, setBridgeType] = useState<CctvBridgeType>('mediamtx');

  // Step 2
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [zoneLabel, setZoneLabel] = useState('');
  const [channelNo, setChannelNo] = useState(1);
  const [protocol, setProtocol] = useState<CctvProtocol>('hls');
  const [playbackUrl, setPlaybackUrl] = useState('');
  const [rtspRef, setRtspRef] = useState('');
  const [resolution, setResolution] = useState('1920×1080 (FHD)');
  const [fps, setFps] = useState(25);
  const [ptzSupported, setPtzSupported] = useState(false);
  const [recording, setRecording] = useState(true);
  const [motionDetection, setMotionDetection] = useState(true);

  // Step 3: Server Bridge Config & Token
  const [config, setConfig] = useState<CctvBridgeConfigSummary | null>(null);
  const [relayBaseUrl, setRelayBaseUrl] = useState('');
  const [newToken, setNewToken] = useState('');
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ verified: boolean; reason: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Step 4: Save & Ping
  const [savedCam, setSavedCam] = useState<CctvCamera | null>(null);
  const [pingResult, setPingResult] = useState<{ ok: boolean; latencyMs?: number; text: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    setPingResult(null);
    setVerifyResult(null);
    setSavedCam(null);

    if (initialCamera) {
      setLocation(initialCamera.location);
      setNvrBrand(initialCamera.nvrBrand);
      setBridgeType(initialCamera.bridgeType);
      setCode(initialCamera.code);
      setName(initialCamera.name);
      setZoneLabel(initialCamera.zoneLabel);
      setChannelNo(initialCamera.channelNo);
      setProtocol(initialCamera.protocol);
      setPlaybackUrl(initialCamera.playbackUrl || '');
      setRtspRef(initialCamera.maskedRtspRef || '');
      setResolution(initialCamera.resolution);
      setFps(initialCamera.fps);
      setPtzSupported(initialCamera.ptzSupported);
      setRecording(initialCamera.recording);
      setMotionDetection(initialCamera.motionDetection);
    } else {
      setLocation('HQ');
      setNvrBrand('Hikvision DS-7616NI');
      setBridgeType('mediamtx');
      setCode('HQ-CAM-03');
      setName('');
      setZoneLabel('');
      setChannelNo(3);
      setProtocol('hls');
      setPlaybackUrl('');
      setRtspRef('');
      setResolution('1920×1080 (FHD)');
      setFps(25);
      setPtzSupported(false);
      setRecording(true);
      setMotionDetection(true);
    }

    storageService
      .fetchCctvBridgeConfig()
      .then((cfg) => {
        setConfig(cfg);
        setRelayBaseUrl(cfg.relayBaseUrl || '');
      })
      .catch(() => {
        // non-blocking for UI
      });
  }, [open, initialCamera]);

  const webhookUrl =
    config?.heartbeatWebhookUrl ||
    `${typeof window !== 'undefined' ? window.location.origin : ''}/api/cctv/bridge-heartbeat`;

  const relaySnippet = useMemo(
    () =>
      buildRelayConfigSnippet({
        bridgeType,
        cameraCode: code || (location === 'FACTORY' ? 'FAC-CAM-03' : 'HQ-CAM-03'),
        location,
        protocol,
        channelNo,
        heartbeatWebhookUrl: webhookUrl,
      }),
    [bridgeType, code, location, protocol, channelNo, webhookUrl]
  );

  if (!open) return null;

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleSaveTokenConfig = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await storageService.saveCctvBridgeConfig({
        relayBaseUrl: relayBaseUrl.trim(),
        bridgeType,
        ...(newToken.trim() ? { token: newToken.trim() } : {}),
      });
      setConfig(updated);
      if (newToken.trim()) {
        setVerifyTokenInput(newToken.trim());
        setNewToken('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save bridge configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyToken = async () => {
    if (!verifyTokenInput.trim()) {
      setErrorMsg(isBn ? 'যাচাই করতে ব্রিজ টোকেন দিন।' : 'Enter the bridge token to verify.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await storageService.verifyCctvBridgeToken(verifyTokenInput.trim());
      setVerifyResult({ verified: res.verified, reason: res.reason });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Token verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCamera = async () => {
    setErrorMsg(null);
    if (!code.trim() || !name.trim()) {
      setErrorMsg(isBn ? 'ক্যামেরা কোড এবং নাম দিন।' : 'Camera code and name are required.');
      return;
    }
    const urlCheck = validateSafePlaybackUrl(playbackUrl);
    if (!urlCheck.valid) {
      setErrorMsg(urlCheck.error || 'Invalid playback URL.');
      return;
    }

    setBusy(true);
    try {
      const res = await storageService.saveCctvCamera({
        id: initialCamera?.id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location,
        zoneLabel: zoneLabel.trim(),
        nvrBrand: nvrBrand.trim(),
        bridgeType,
        channelNo,
        protocol: playbackUrl.trim() ? protocol : 'preview',
        playbackUrl: playbackUrl.trim(),
        rtspRef: rtspRef.trim(),
        resolution: resolution.trim(),
        fps,
        ptzSupported,
        recording,
        motionDetection,
        status: 'online',
      });
      setSavedCam(res.camera);
      onSaved(res.camera, res.bootstrap);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save camera channel.');
    } finally {
      setBusy(false);
    }
  };

  const handlePingSaved = async () => {
    const target = savedCam || initialCamera;
    if (!target) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await storageService.pingCctvCamera(target.id);
      setSavedCam(res.camera);
      setPingResult({
        ok: true,
        latencyMs: res.latencyMs,
        text: isBn
          ? `ব্রিজ সংযোগ সফল (${res.latencyMs}ms)।`
          : `Bridge handshake OK (${res.latencyMs}ms).`,
      });
    } catch (err) {
      setPingResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Bridge ping failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const steps: Array<{ n: Step; label: string }> = [
    { n: 1, label: isBn ? 'সাইট ও NVR' : 'Site & Relay' },
    { n: 2, label: isBn ? 'ক্যামেরা চ্যানেল' : 'Camera Channel' },
    { n: 3, label: isBn ? 'টোকেন ও স্ক্রিপ্ট' : 'Token & Config' },
    { n: 4, label: isBn ? 'পিং ও লাইভ' : 'Handshake & Live' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="CCTV Bridge Pairing Wizard"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Radio className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>
                {initialCamera
                  ? isBn
                    ? `${initialCamera.code} ব্রিজ আপডেট করুন`
                    : `Configure Bridge · ${initialCamera.code}`
                  : isBn
                  ? 'নতুন CC ক্যামেরা ও ব্রিজ পেয়ারিং উইজার্ড'
                  : 'HQ & Factory CCTV Bridge Pairing Wizard'}
              </span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? 'RTSP ক্যামেরা সরাসরি ব্রাউজারে চলে না—HQ/Factory রিলে (MediaMTX / go2rtc) দিয়ে নিরাপদ HLS/WebRTC ব্রিজ যুক্ত করুন।'
                : 'Connect physical NVR/IP cameras securely via MediaMTX, go2rtc, or FFmpeg relay without exposing RTSP passwords.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wizard"
            className="p-2 rounded-lg hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          {steps.map((s) => {
            const active = step === s.n;
            const done = step > s.n;
            return (
              <button
                key={s.n}
                type="button"
                onClick={() => {
                  if (s.n < 4 || savedCam) setStep(s.n);
                }}
                className={`py-2.5 px-2 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[var(--brand-interactive)] text-[var(--text-primary)] font-semibold'
                    : done
                    ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-[var(--text-secondary)]'
                }`}
              >
                <span className="font-mono text-[11px]">{done ? '✓' : `${s.n}.`}</span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium">
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-2">
                  {isBn ? '১. ক্যামেরার অবস্থান নির্বাচন করুন' : '1. Select Camera Site'}
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(
                    [
                      { id: 'HQ', label: isBn ? 'হেড অফিস (HQ)' : 'Head Office (HQ)', sub: 'Corporate lobby, boardroom, server room' },
                      { id: 'FACTORY', label: isBn ? 'গাজীপুর ফ্যাক্টরি' : 'Gazipur Factory', sub: 'Fabrication bay, paint line, dispatch gate' },
                    ] as const
                  ).map((site) => (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => {
                        setLocation(site.id);
                        if (!initialCamera) {
                          setCode(site.id === 'FACTORY' ? 'FAC-CAM-03' : 'HQ-CAM-03');
                          setNvrBrand(site.id === 'FACTORY' ? 'Dahua NVR5216-4KS2' : 'Hikvision DS-7616NI');
                        }
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        location === site.id
                          ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/10'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text-primary)]">
                        {site.id === 'HQ' ? (
                          <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                        ) : (
                          <Factory className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                        )}
                        <span>{site.label}</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1">{site.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-2">
                  {isBn ? '২. ব্রিজ রিলে সফটওয়্যার / NVR নির্বাচন করুন' : '2. Select Relay Bridge / NVR Integration'}
                </label>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {BRIDGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBridgeType(opt.id)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        bridgeType === opt.id
                          ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/10'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]'
                      }`}
                    >
                      <div className="font-semibold text-[var(--text-primary)]">{opt.label}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isBn ? 'NVR / ক্যামেরা মডেল' : 'NVR / Camera Brand & Model'}
                </span>
                <input
                  type="text"
                  value={nvrBrand}
                  onChange={(e) => setNvrBrand(e.target.value)}
                  placeholder="e.g. Hikvision DS-7616NI / Dahua NVR5216"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">Camera Code *</span>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="HQ-CAM-03"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">Camera Display Name *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Factory Powder Coating Exit"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">Floor / Zone Label</span>
                  <input
                    type="text"
                    value={zoneLabel}
                    onChange={(e) => setZoneLabel(e.target.value)}
                    placeholder="e.g. Unit B · Oven Conveyor"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">NVR Channel #</span>
                  <input
                    type="number"
                    min={1}
                    max={128}
                    value={channelNo}
                    onChange={(e) => setChannelNo(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono tabular-nums"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">Stream Protocol</span>
                  <select
                    value={protocol}
                    onChange={(e) => setProtocol(e.target.value as CctvProtocol)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="hls">HLS (.m3u8)</option>
                    <option value="webrtc">WebRTC Stream URL</option>
                    <option value="mjpeg">MJPEG HTTP Stream</option>
                    <option value="snapshot">Periodic HTTP Snapshot</option>
                    <option value="preview">Relay Ready (Preview Only)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">Resolution</span>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="1280×720 (HD)">1280×720 (HD)</option>
                    <option value="1920×1080 (FHD)">1920×1080 (FHD)</option>
                    <option value="2560×1440 (2K)">2560×1440 (2K)</option>
                    <option value="3840×2160 (4K)">3840×2160 (4K)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">FPS</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={fps}
                    onChange={(e) => setFps(Math.max(1, Math.min(60, Number(e.target.value) || 25)))}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">
                  Browser Playback URL (optional — https:// or local http:// relay)
                </span>
                <input
                  type="url"
                  value={playbackUrl}
                  onChange={(e) => setPlaybackUrl(e.target.value)}
                  placeholder="https://cctv-relay.minmax.com.bd/fac_cam_03/index.m3u8"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono text-[11px]"
                />
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  Leave empty to keep the camera in Relay Ready preview mode until your NVR relay tunnel is online.
                </span>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">
                  Physical RTSP Reference (credentials automatically masked)
                </span>
                <input
                  type="text"
                  value={rtspRef}
                  onChange={(e) => setRtspRef(e.target.value)}
                  placeholder="rtsp://192.168.20.15:554/cam/realmonitor?channel=3&subtype=0"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono text-[11px]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={recording} onChange={(e) => setRecording(e.target.checked)} />
                  <span>NVR Recording Active</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={motionDetection} onChange={(e) => setMotionDetection(e.target.checked)} />
                  <span>Motion Alert Webhook</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={ptzSupported} onChange={(e) => setPtzSupported(e.target.checked)} />
                  <span>PTZ Camera</span>
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <KeyRound className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                    <span>{isBn ? 'সার্ভার ব্রিজ টোকেন' : 'Bridge Heartbeat Token'}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                    {config?.tokenConfigured
                      ? `Configured (${config.tokenSource}) · ${config.maskedToken}`
                      : 'Not configured yet'}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium">Relay Base URL (optional)</span>
                    <input
                      type="url"
                      value={relayBaseUrl}
                      onChange={(e) => setRelayBaseUrl(e.target.value)}
                      placeholder="https://cctv-relay.minmax.com.bd"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[11px]"
                    />
                  </label>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                      New / Rotate Token (min 8 chars)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <PasswordInput
                        value={newToken}
                        onChange={(e) => setNewToken(e.target.value)}
                        placeholder="mmx_cctv_..."
                        className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setNewToken(generateBridgeToken())}
                        className="px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[11px] font-medium whitespace-nowrap"
                      >
                        Generate
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveTokenConfig}
                    className="px-3 py-1.5 rounded-lg text-white text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    {isBn ? 'ব্রিজ কনফিগ সংরক্ষণ করুন' : 'Save Bridge Token & URL'}
                  </button>
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1">
                    <PasswordInput
                      value={verifyTokenInput}
                      onChange={(e) => setVerifyTokenInput(e.target.value)}
                      placeholder="Paste token to verify server constant-time match..."
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleVerifyToken}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-xs font-semibold whitespace-nowrap"
                  >
                    Verify Token
                  </button>
                </div>

                {verifyResult && (
                  <div
                    className={`flex items-center gap-2 text-[11px] font-medium ${
                      verifyResult.verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {verifyResult.verified ? (
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ShieldX className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{verifyResult.reason}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                    <span>
                      {isBn ? 'HQ/Factory রিলে কনফিগারেশন স্নিপেট' : 'Copyable Relay Bridge Configuration'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('snippet', relaySnippet)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[11px] font-medium"
                  >
                    {copiedKey === 'snippet' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy Config'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl border border-[var(--border-subtle)] bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {relaySnippet}
                </pre>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      {savedCam?.code || code} {isBn ? 'সফলভাবে যুক্ত হয়েছে' : 'Saved to CCTV Bridge'}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {savedCam?.location || location} · {savedCam?.bridgeType || bridgeType} ·{' '}
                      {(savedCam?.protocol || protocol).toUpperCase()}
                    </div>
                  </div>
                </div>
                <TerminalPingBadge
                  state={savedCam?.status || 'online'}
                  lastHeartbeatAt={savedCam?.lastHeartbeatAt || new Date().toISOString()}
                  latencyMs={savedCam?.lastLatencyMs}
                  isBn={isBn}
                  showHeartbeat
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePingSaved}
                  className="px-4 py-2 rounded-lg text-white text-xs font-semibold disabled:opacity-50"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {isBn ? 'লাইভ ব্রিজ পিং টেস্ট করুন' : 'Run Live Bridge Ping'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-xs font-semibold"
                >
                  {isBn ? 'লাইভ ওয়ালে ফিরে যান' : 'Return to Live Wall'}
                </button>
              </div>

              {pingResult && (
                <div
                  className={`p-3 rounded-lg border text-xs font-medium ${
                    pingResult.ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {pingResult.text}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as Step) : onClose())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{step === 1 ? (isBn ? 'বাতিল' : 'Cancel') : isBn ? 'পিছনে' : 'Back'}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                if (step === 2) {
                  if (!code.trim() || !name.trim()) {
                    setErrorMsg(isBn ? 'ক্যামেরা কোড ও নাম দিন।' : 'Camera code and display name are required.');
                    return;
                  }
                  const urlCheck = validateSafePlaybackUrl(playbackUrl);
                  if (!urlCheck.valid) {
                    setErrorMsg(urlCheck.error || 'Invalid playback URL.');
                    return;
                  }
                }
                setStep((step + 1) as Step);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-white text-xs font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <span>{isBn ? 'পরবর্তী' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : step === 3 ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveCamera}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-white text-xs font-semibold disabled:opacity-50"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <span>{busy ? 'Saving...' : isBn ? 'ক্যামেরা যুক্ত করুন' : 'Save & Test Handshake'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-white text-xs font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {isBn ? 'সম্পন্ন' : 'Done'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
