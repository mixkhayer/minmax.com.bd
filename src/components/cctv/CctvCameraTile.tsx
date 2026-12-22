import React, { useEffect, useState } from 'react';
import {
  Camera,
  Lock,
  Maximize2,
  Move,
  Radio,
  RefreshCw,
  Shield,
  Trash2,
  Video,
  VideoOff,
} from 'lucide-react';
import { CctvCamera, CctvCameraStatus, Language } from '../../core/types';
import { TerminalPingBadge } from '../TerminalPingBadge';

interface CctvCameraTileProps {
  camera: CctvCamera & { healthState?: CctvCameraStatus };
  language: Language;
  viewerLabel: string;
  canManage: boolean;
  nowTick: number;
  selected?: boolean;
  onExpand: (camera: CctvCamera) => void;
  onPing: (camera: CctvCamera) => void;
  onSnapshot: (camera: CctvCamera) => void;
  onEdit?: (camera: CctvCamera) => void;
  onAccess?: (camera: CctvCamera) => void;
  onDelete?: (camera: CctvCamera) => void;
  pinging?: boolean;
}

export const CctvCameraTile: React.FC<CctvCameraTileProps> = ({
  camera,
  language,
  viewerLabel,
  canManage,
  nowTick,
  selected = false,
  onExpand,
  onPing,
  onSnapshot,
  onEdit,
  onAccess,
  onDelete,
  pinging = false,
}) => {
  const isBn = language === 'bn';
  const [streamError, setStreamError] = useState(false);
  const [snapshotBurst, setSnapshotBurst] = useState(0);

  const healthState: CctvCameraStatus = camera.healthState || camera.status;
  const hasLivePlayback = Boolean(camera.playbackUrl) && camera.protocol !== 'preview' && !streamError;

  useEffect(() => {
    setStreamError(false);
  }, [camera.playbackUrl, camera.protocol]);

  useEffect(() => {
    if (camera.protocol !== 'snapshot' || !camera.playbackUrl) return;
    const id = window.setInterval(() => setSnapshotBurst((n) => n + 1), 3000);
    return () => window.clearInterval(id);
  }, [camera.protocol, camera.playbackUrl]);

  const liveClock = new Date(nowTick).toLocaleTimeString('en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const liveSnapshotSrc = (() => {
    if (!camera.playbackUrl) return undefined;
    if (camera.protocol !== 'snapshot') return camera.playbackUrl;
    const sep = camera.playbackUrl.includes('?') ? '&' : '?';
    return `${camera.playbackUrl}${sep}_t=${snapshotBurst}`;
  })();

  const fallbackImg =
    camera.previewImageUrl ||
    (camera.location === 'FACTORY'
      ? '/src/assets/images/cctv_factory_floor_1797947265320.jpg'
      : '/src/assets/images/cctv_hq_entrance_1797947265449.jpg');

  return (
    <article
      className={`group rounded-xl border bg-[var(--surface-card)] overflow-hidden transition-colors ${
        selected
          ? 'border-[var(--brand-interactive)] ring-1 ring-[var(--brand-interactive)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--brand-interactive)]/60'
      }`}
    >
      {/* 16:9 Live Feed Viewport */}
      <div
        className="relative aspect-video bg-slate-950 overflow-hidden cursor-pointer"
        onClick={() => onExpand(camera)}
        role="button"
        tabIndex={0}
        aria-label={`Open live focus view for ${camera.name}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onExpand(camera);
          }
        }}
      >
        {hasLivePlayback && (camera.protocol === 'hls' || camera.protocol === 'webrtc') ? (
          <video
            src={camera.playbackUrl}
            poster={fallbackImg}
            autoPlay
            muted
            playsInline
            controls={false}
            onError={() => setStreamError(true)}
            className="w-full h-full object-cover"
          />
        ) : hasLivePlayback && (camera.protocol === 'mjpeg' || camera.protocol === 'snapshot') ? (
          <img
            src={liveSnapshotSrc}
            alt={camera.name}
            referrerPolicy="no-referrer"
            onError={() => setStreamError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={fallbackImg}
            alt={camera.name}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02] ${
              healthState === 'offline' ? 'grayscale opacity-45' : 'brightness-95 contrast-105'
            }`}
          />
        )}

        {/* Measured top & bottom contrast scrims for WCAG readability */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

        {/* Subtle watermark overlay identifying authorized viewer */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-[11px] font-mono tracking-wider text-white/30 uppercase select-none -rotate-12">
            {viewerLabel}
          </span>
        </div>

        {/* Top OSD Bar */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold tracking-wide text-white">
                {camera.code}
              </span>
              {camera.recording && healthState !== 'offline' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-rose-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                  REC
                </span>
              )}
              {camera.ptzSupported && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-sky-200">
                  <Move className="w-2.5 h-2.5" aria-hidden="true" />
                  PTZ
                </span>
              )}
            </div>
            <div className="text-[11px] text-white/80 truncate">{camera.location} · CH-{camera.channelNo}</div>
          </div>

          <TerminalPingBadge
            state={healthState}
            lastHeartbeatAt={camera.lastHeartbeatAt}
            latencyMs={camera.lastLatencyMs}
            isBn={isBn}
            compact
          />
        </div>

        {/* Offline / Stream fallback hint */}
        {(healthState === 'offline' || streamError) && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
            <div className="px-3 py-2 rounded-lg bg-black/80 border border-white/15 text-center text-white">
              <VideoOff className="w-5 h-5 mx-auto mb-1 text-rose-400" aria-hidden="true" />
              <div className="text-xs font-semibold">
                {streamError
                  ? isBn
                    ? 'রিলে স্ট্রিম পাওয়া যায়নি'
                    : 'Relay Stream Unreachable'
                  : isBn
                  ? 'ক্যামেরা অফলাইন'
                  : 'Camera Offline'}
              </div>
              <div className="text-[10px] text-white/70 mt-0.5">
                {isBn ? 'ব্রিজ সংযোগ পরীক্ষা করুন' : 'Verify NVR relay or ping bridge'}
              </div>
            </div>
          </div>
        )}

        {/* Bottom OSD Bar */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 text-white">
          <div className="min-w-0 text-[10px] font-mono text-white/90 tabular-nums">
            <div>{liveClock}</div>
            <div className="text-white/70 truncate">
              {hasLivePlayback
                ? `${camera.protocol.toUpperCase()} LIVE · ${camera.resolution}`
                : `${isBn ? 'রিলে প্রিভিউ' : 'Relay Ready'} · ${camera.resolution} · ${camera.fps}fps`}
            </div>
          </div>

          <div
            className="flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title={isBn ? 'স্ন্যাপশট নিন' : 'Capture snapshot'}
              aria-label={`Capture snapshot from ${camera.name}`}
              onClick={() => onSnapshot(camera)}
              className="p-1.5 rounded-md bg-black/60 hover:bg-black/85 border border-white/15 text-white transition-colors"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              title={isBn ? 'ফুলস্ক্রিন ফোকাস' : 'Open focus viewer'}
              aria-label={`Expand ${camera.name}`}
              onClick={() => onExpand(camera)}
              className="p-1.5 rounded-md bg-black/60 hover:bg-black/85 border border-white/15 text-white transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Metadata & Action Footer */}
      <div className="p-3.5 flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {camera.name}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
              {camera.zoneLabel} · {camera.nvrBrand}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-secondary)] whitespace-nowrap shrink-0 tabular-nums">
            {camera.bridgeType}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] min-w-0 truncate">
            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {camera.allowedRoles.length} {isBn ? 'টি রোল অনুমোদিত' : 'roles authorized'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onPing(camera)}
              disabled={pinging}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3 h-3 ${pinging ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isBn ? 'পিং' : 'Ping'}</span>
            </button>
            {canManage && onAccess && (
              <button
                type="button"
                title={isBn ? 'অ্যাক্সেস অনুমতি' : 'Access permissions'}
                aria-label={`Manage access for ${camera.name}`}
                onClick={() => onAccess(camera)}
                className="p-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {canManage && onEdit && (
              <button
                type="button"
                title={isBn ? 'ব্রিজ কনফিগ' : 'Edit camera bridge'}
                aria-label={`Edit bridge for ${camera.name}`}
                onClick={() => onEdit(camera)}
                className="p-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {hasLivePlayback ? (
                  <Radio className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
            {canManage && onDelete && (
              <button
                type="button"
                title={isBn ? 'মুছে ফেলুন' : 'Remove camera'}
                aria-label={`Remove ${camera.name}`}
                onClick={() => onDelete(camera)}
                className="p-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-rose-500/10 text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
