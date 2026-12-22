import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Cctv,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Grid3x3,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CctvBridgeEvent, CctvCamera, CctvCameraStatus, CctvLocation, Language } from '../../core/types';
import { canAccessCctvModule, canManageCctvBridge, resolveCctvCameraHealth } from '../../core/cctvPolicy';
import { ErpBootstrapPayload, storageService } from '../../services/storageService';
import { TerminalPingBadge } from '../TerminalPingBadge';
import { CctvCameraTile } from './CctvCameraTile';
import { CctvBridgeWizardModal } from './CctvBridgeWizardModal';
import { CctvAccessModal } from './CctvAccessModal';

interface CctvMonitorViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdated?: (payload: ErpBootstrapPayload) => void;
}

type GridLayout = '1x1' | '2x2' | '3x2';

export const CctvMonitorView: React.FC<CctvMonitorViewProps> = ({ data, language, onUpdated }) => {
  const isBn = language === 'bn';
  const authorized = canAccessCctvModule(data.viewer);
  const canManage = canManageCctvBridge(data.viewer);

  const [cameras, setCameras] = useState<Array<CctvCamera & { healthState?: CctvCameraStatus }>>(
    () => (Array.isArray(data.cctvCameras) ? data.cctvCameras : [])
  );
  const [events, setEvents] = useState<CctvBridgeEvent[]>([]);
  const [connectedViewers, setConnectedViewers] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pingingId, setPingingId] = useState<string | null>(null);

  // Filters & view state
  const [siteFilter, setSiteFilter] = useState<'ALL' | CctvLocation>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CctvCameraStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [gridLayout, setGridLayout] = useState<GridLayout>('2x2');
  const [autoCycle, setAutoCycle] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingCamera, setEditingCamera] = useState<CctvCamera | null>(null);
  const [accessCamera, setAccessCamera] = useState<CctvCamera | null>(null);
  const [focusedCamera, setFocusedCamera] = useState<CctvCamera | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);

  const wsRef = useRef<WebSocket | null>(null);

  const showToast = useCallback((text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((prev) => (prev === text ? null : prev)), 3500);
  }, []);

  const loadData = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    try {
      const [camRes, evtRes] = await Promise.all([
        storageService.fetchCctvCameras(),
        storageService.fetchCctvEvents(),
      ]);
      setCameras(camRes.cameras);
      setConnectedViewers(camRes.connectedViewers || 1);
      setEvents(evtRes.events);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to refresh CCTV bridge feeds.');
    } finally {
      setLoading(false);
    }
  }, [authorized, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live 1s OSD clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Authenticated WebSocket listener for real-time bridge heartbeats & motion alerts
  useEffect(() => {
    if (!authorized) return;
    const wsUrl = storageService.getCctvWsUrl();
    if (!wsUrl) return;
    let active = true;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (active) setWsConnected(true);
    };
    ws.onmessage = (evt) => {
      if (!active) return;
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'cctv:connected' && typeof msg.connectedViewers === 'number') {
          setConnectedViewers(msg.connectedViewers);
        } else if (msg.type === 'cctv:event' && msg.event) {
          setEvents((prev) => [msg.event as CctvBridgeEvent, ...prev].slice(0, 80));
          if (msg.camera) {
            setCameras((prev) => {
              const exists = prev.some((c) => c.id === msg.camera.id);
              const nextCam = {
                ...msg.camera,
                healthState: resolveCctvCameraHealth(msg.camera).state,
              };
              return exists ? prev.map((c) => (c.id === msg.camera.id ? nextCam : c)) : [...prev, nextCam];
            });
          }
        }
      } catch {
        // ignore malformed frame
      }
    };
    ws.onclose = () => {
      if (active) setWsConnected(false);
    };
    ws.onerror = () => {
      if (active) setWsConnected(false);
    };

    return () => {
      active = false;
      ws.close();
      wsRef.current = null;
    };
  }, [authorized]);

  const enrichedCameras = useMemo(
    () =>
      cameras.map((cam) => ({
        ...cam,
        healthState: cam.healthState || resolveCctvCameraHealth(cam, nowTick).state,
      })),
    [cameras, nowTick]
  );

  const filteredCameras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCameras.filter((cam) => {
      if (siteFilter !== 'ALL' && cam.location !== siteFilter) return false;
      if (statusFilter !== 'ALL' && cam.healthState !== statusFilter) return false;
      if (
        q &&
        !`${cam.code} ${cam.name} ${cam.zoneLabel} ${cam.nvrBrand} ${cam.bridgeType}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedCameras, siteFilter, statusFilter, searchQuery]);

  // Control-room Auto-Cycle tour
  useEffect(() => {
    if (!autoCycle || filteredCameras.length <= 1) return;
    const id = window.setInterval(() => {
      setCycleIndex((idx) => (idx + 1) % filteredCameras.length);
    }, 10_000);
    return () => window.clearInterval(id);
  }, [autoCycle, filteredCameras.length]);

  const displayedCameras = useMemo(() => {
    if (gridLayout === '1x1' && filteredCameras.length > 0) {
      return [filteredCameras[cycleIndex % filteredCameras.length]];
    }
    return filteredCameras;
  }, [gridLayout, filteredCameras, cycleIndex]);

  const summary = useMemo(() => {
    const total = enrichedCameras.length;
    const online = enrichedCameras.filter((c) => c.healthState === 'online').length;
    const hq = enrichedCameras.filter((c) => c.location === 'HQ').length;
    const factory = enrichedCameras.filter((c) => c.location === 'FACTORY').length;
    const recording = enrichedCameras.filter((c) => c.recording && c.healthState !== 'offline').length;
    return { total, online, hq, factory, recording };
  }, [enrichedCameras]);

  const viewerLabel = `${data.viewer.nameEn} · ${data.viewer.role}`;

  const handleOpenFocus = async (camera: CctvCamera) => {
    setFocusedCamera(camera);
    setZoomLevel(1);
    try {
      await storageService.recordCctvViewAudit(camera.id, 'view_opened');
    } catch {
      // non-blocking audit call
    }
  };

  const handlePing = async (camera: CctvCamera) => {
    setPingingId(camera.id);
    try {
      const res = await storageService.pingCctvCamera(camera.id);
      setCameras((prev) =>
        prev.map((c) =>
          c.id === camera.id
            ? { ...res.camera, healthState: resolveCctvCameraHealth(res.camera).state }
            : c
        )
      );
      showToast(
        isBn
          ? `${camera.code} পিং সফল (${res.latencyMs}ms)।`
          : `${camera.code} bridge handshake OK (${res.latencyMs}ms).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ping failed.');
    } finally {
      setPingingId(null);
    }
  };

  const handleSnapshot = async (camera: CctvCamera) => {
    try {
      const src =
        camera.previewImageUrl ||
        (camera.location === 'FACTORY'
          ? '/src/assets/images/cctv_factory_floor_1797947265320.jpg'
          : '/src/assets/images/cctv_hq_entrance_1797947265449.jpg');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1280;
        canvas.height = img.naturalHeight || 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(0, canvas.height - 46, canvas.width, 46);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 18px monospace';
          ctx.fillText(
            `${camera.code} | ${camera.location} | ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC | Viewed by ${viewerLabel}`,
            18,
            canvas.height - 17
          );
          const link = document.createElement('a');
          link.download = `${camera.code}-snapshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();
        }
      };
      img.src = src;
      await storageService.recordCctvViewAudit(camera.id, 'snapshot');
      showToast(
        isBn
          ? `${camera.code} এর ওয়াটারমার্কযুক্ত স্ন্যাপশট সংরক্ষিত হয়েছে।`
          : `Watermarked snapshot saved for ${camera.code}.`
      );
    } catch {
      showToast(isBn ? 'স্ন্যাপশট নিতে সমস্যা হয়েছে।' : 'Could not capture snapshot.');
    }
  };

  const handleDelete = async (camera: CctvCamera) => {
    if (!canManage) return;
    try {
      const res = await storageService.deleteCctvCamera(camera.id);
      setCameras((prev) => prev.filter((c) => c.id !== camera.id));
      if (onUpdated) onUpdated(res.bootstrap);
      showToast(
        isBn ? `${camera.code} সরানো হয়েছে।` : `${camera.code} removed from CCTV bridge.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete camera.');
    }
  };

  if (!authorized) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-10 text-center space-y-3">
        <Lock className="w-8 h-8 mx-auto text-[var(--text-secondary)]" aria-hidden="true" />
        <h1 className="text-lg font-bold text-[var(--text-primary)]">
          {isBn ? 'অনুমোদিত অ্যাক্সেস প্রয়োজন' : 'Authorized Surveillance Access Required'}
        </h1>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          {isBn
            ? 'HQ এবং Factory লাইভ সিসিটিভি ব্রিজ শুধুমাত্র MD, Director, IT Admin, Internal Audit এবং অনুমোদিত বিভাগীয় প্রধানদের জন্য।'
            : 'Live HQ and Factory CCTV streams are restricted to Managing Director, Director, IT Admin, Internal Audit, and explicitly authorized department heads.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="cctv-monitor-view">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <Cctv className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>{isBn ? 'HQ ও ফ্যাক্টরি CC ক্যামেরা লাইভ ব্রিজ' : 'HQ & Factory CCTV Live Bridge'}</span>
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {isBn
              ? 'অনুমোদিত কর্মকর্তাদের জন্য নিরাপদ লাইভ স্ট্রিম, ওয়াটারমার্ক, অডিট লগ এবং NVR/RTSP রিলে ব্রিজ।'
              : 'Authorized live monitoring bridge connecting corporate HQ and Gazipur steel fabrication floor cameras via HLS, WebRTC, or MJPEG relays.'}
            <span className="ml-2 font-mono text-[11px] text-[var(--text-primary)]">
              {wsConnected ? '· Live WS Connected' : '· Reconnecting WS'} · {connectedViewers} viewer
              {connectedViewers === 1 ? '' : 's'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAutoCycle((prev) => !prev);
              if (!autoCycle && gridLayout !== '1x1') setGridLayout('1x1');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
              autoCycle
                ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/10 text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            {autoCycle ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isBn ? (autoCycle ? 'ট্যুর বন্ধ' : 'অটো-ট্যুর') : autoCycle ? 'Stop Tour' : 'Auto-Cycle'}</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-medium whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingCamera(null);
                setWizardOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold whitespace-nowrap"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'ক্যামেরা / ব্রিজ যুক্ত করুন' : 'Pair Camera / Bridge'}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--text-primary)]">
          {notice}
        </div>
      )}

      {/* Clean Single-Level Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-[var(--border-subtle)] rounded-xl bg-[var(--surface-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        {[
          { label: isBn ? 'অনুমোদিত ক্যামেরা' : 'Authorized Cameras', value: summary.total },
          { label: isBn ? 'অনলাইন' : 'Online Now', value: summary.online, accent: 'text-emerald-600 dark:text-emerald-400' },
          { label: isBn ? 'হেড অফিস (HQ)' : 'HQ Office', value: summary.hq },
          { label: isBn ? 'গাজীপুর ফ্যাক্টরি' : 'Gazipur Factory', value: summary.factory },
          { label: isBn ? 'রেকর্ডিং সচল' : 'Recording Active', value: summary.recording },
        ].map((stat) => (
          <div key={stat.label} className="px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">{stat.label}</div>
            <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${stat.accent || 'text-[var(--text-primary)]'}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Layout Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'ALL', label: isBn ? 'সব সাইট' : 'All Sites' },
                { id: 'HQ', label: isBn ? 'হেড অফিস (HQ)' : 'HQ Office' },
                { id: 'FACTORY', label: isBn ? 'ফ্যাক্টরি' : 'Gazipur Factory' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSiteFilter(tab.id);
                  setCycleIndex(0);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  siteFilter === tab.id
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter cameras by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CctvCameraStatus)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs"
          >
            <option value="ALL">{isBn ? 'সব স্ট্যাটাস' : 'All Statuses'}</option>
            <option value="online">{isBn ? 'অনলাইন' : 'Online'}</option>
            <option value="intermittent">{isBn ? 'অস্থির সংযোগ' : 'Intermittent'}</option>
            <option value="offline">{isBn ? 'অফলাইন' : 'Offline'}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-2.5" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBn ? 'ক্যামেরা খুঁজুন...' : 'Search camera or zone...'}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs"
            />
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
            {(
              [
                { id: '1x1', icon: Square, label: '1x1 Focus' },
                { id: '2x2', icon: Grid2x2, label: '2x2 Quad' },
                { id: '3x2', icon: Grid3x3, label: '3x2 Wall' },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  onClick={() => setGridLayout(opt.id)}
                  className={`p-1.5 rounded-md transition-colors ${
                    gridLayout === opt.id
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Camera Grid */}
      {displayedCameras.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {isBn ? 'কোনো ক্যামেরা পাওয়া যায়নি' : 'No Authorized Cameras Match This Filter'}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {isBn
              ? 'ফিল্টার পরিবর্তন করুন অথবা নতুন HQ/Factory ক্যামেরা যুক্ত করুন।'
              : 'Adjust the site or status filter, or pair a new HQ/Factory camera channel.'}
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            gridLayout === '1x1'
              ? 'grid-cols-1 max-w-5xl'
              : gridLayout === '3x2'
              ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
              : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {displayedCameras.map((cam) => (
            <CctvCameraTile
              key={cam.id}
              camera={cam}
              language={language}
              viewerLabel={viewerLabel}
              canManage={canManage}
              nowTick={nowTick}
              selected={focusedCamera?.id === cam.id}
              pinging={pingingId === cam.id}
              onExpand={handleOpenFocus}
              onPing={handlePing}
              onSnapshot={handleSnapshot}
              onEdit={
                canManage
                  ? (c) => {
                      setEditingCamera(c);
                      setWizardOpen(true);
                    }
                  : undefined
              }
              onAccess={canManage ? (c) => setAccessCamera(c) : undefined}
              onDelete={canManage ? handleDelete : undefined}
            />
          ))}
        </div>
      )}

      {/* Real-Time Bridge Heartbeat & Audit Feed */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {isBn ? 'ব্রিজ হার্টবিট ও অডিট লগ' : 'Live Bridge Heartbeat & View Audit Log'}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {isBn
                ? 'সকল ভিউ, স্ন্যাপশট এবং NVR হার্টবিট স্বয়ংক্রিয়ভাবে লগ হয়।'
                : 'Every live focus open, watermarked snapshot, ping, and NVR heartbeat is recorded.'}
            </p>
          </div>
          <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
            {events.length} {isBn ? 'টি ইভেন্ট' : 'events'}
          </span>
        </div>

        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)] sticky top-0">
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="py-2 px-3 font-semibold">Time</th>
                <th className="py-2 px-3 font-semibold">Camera</th>
                <th className="py-2 px-3 font-semibold">Event</th>
                <th className="py-2 px-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-4 text-center text-[var(--text-secondary)]">
                    {isBn
                      ? 'এখনো কোনো ব্রিজ ইভেন্ট আসেনি। কোনো ক্যামেরায় পিং বা লাইভ ফোকাস করে দেখুন।'
                      : 'No bridge events recorded yet. Run a camera ping or open a live focus view to verify telemetry.'}
                  </td>
                </tr>
              ) : (
                events.slice(0, 25).map((ev) => (
                  <tr key={ev.id} className="hover:bg-[var(--surface-elevated)]/50">
                    <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                      {ev.receivedAt.slice(11, 19)}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap font-semibold text-[var(--text-primary)]">
                      {ev.cameraCode} · {ev.location}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-[11px] font-medium">
                      <span
                        className={
                          ev.status === 'error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : ev.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {ev.eventType.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-[var(--text-primary)]">
                      {ev.message}
                      {typeof ev.latencyMs === 'number' && (
                        <span className="ml-2 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                          {ev.latencyMs}ms
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Focus Viewer Modal */}
      {focusedCamera && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Live focus viewer for ${focusedCamera.name}`}
        >
          <div className="w-full max-w-5xl rounded-2xl border border-white/15 bg-slate-950 text-white overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold">{focusedCamera.code}</span>
                  <span className="text-sm font-semibold truncate">{focusedCamera.name}</span>
                  <TerminalPingBadge
                    state={resolveCctvCameraHealth(focusedCamera, nowTick).state}
                    lastHeartbeatAt={focusedCamera.lastHeartbeatAt}
                    latencyMs={focusedCamera.lastLatencyMs}
                    isBn={isBn}
                    compact
                  />
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {focusedCamera.zoneLabel} · {focusedCamera.nvrBrand} · {focusedCamera.maskedRtspRef || 'Relay Bridge'}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  aria-label="Zoom out"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <ZoomOut className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="font-mono text-[11px] w-10 text-center tabular-nums">{zoomLevel.toFixed(1)}×</span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                  aria-label="Zoom in"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSnapshot(focusedCamera)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Snapshot</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFocusedCamera(null)}
                  aria-label="Close focus viewer"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative aspect-video bg-black overflow-hidden">
              {focusedCamera.playbackUrl &&
              (focusedCamera.protocol === 'hls' || focusedCamera.protocol === 'webrtc') ? (
                <video
                  src={focusedCamera.playbackUrl}
                  poster={
                    focusedCamera.previewImageUrl ||
                    (focusedCamera.location === 'FACTORY'
                      ? '/src/assets/images/cctv_factory_floor_1797947265320.jpg'
                      : '/src/assets/images/cctv_hq_entrance_1797947265449.jpg')
                  }
                  autoPlay
                  muted
                  playsInline
                  controls
                  className="w-full h-full object-contain transition-transform duration-200"
                  style={{ transform: `scale(${zoomLevel})` }}
                />
              ) : (
                <img
                  src={
                    focusedCamera.playbackUrl &&
                    (focusedCamera.protocol === 'mjpeg' || focusedCamera.protocol === 'snapshot')
                      ? focusedCamera.playbackUrl
                      : focusedCamera.previewImageUrl ||
                        (focusedCamera.location === 'FACTORY'
                          ? '/src/assets/images/cctv_factory_floor_1797947265320.jpg'
                          : '/src/assets/images/cctv_hq_entrance_1797947265449.jpg')
                  }
                  alt={focusedCamera.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain transition-transform duration-200"
                  style={{ transform: `scale(${zoomLevel})` }}
                />
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between text-[11px] font-mono text-white/85 tabular-nums">
                <span>
                  {new Date(nowTick).toISOString().slice(0, 19).replace('T', ' ')} UTC · {focusedCamera.resolution} ·{' '}
                  {focusedCamera.fps}fps
                </span>
                <span>Authorized: {viewerLabel}</span>
              </div>

              {filteredCameras.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous camera"
                    onClick={() => {
                      const idx = filteredCameras.findIndex((c) => c.id === focusedCamera.id);
                      const prev = filteredCameras[(idx - 1 + filteredCameras.length) % filteredCameras.length];
                      if (prev) handleOpenFocus(prev);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/85 border border-white/15"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next camera"
                    onClick={() => {
                      const idx = filteredCameras.findIndex((c) => c.id === focusedCamera.id);
                      const next = filteredCameras[(idx + 1) % filteredCameras.length];
                      if (next) handleOpenFocus(next);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/85 border border-white/15"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bridge Pairing Wizard */}
      <CctvBridgeWizardModal
        open={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setEditingCamera(null);
        }}
        language={language}
        initialCamera={editingCamera}
        onSaved={(cam, bootstrap) => {
          setCameras((prev) => {
            const exists = prev.some((c) => c.id === cam.id);
            const enriched = { ...cam, healthState: resolveCctvCameraHealth(cam).state };
            return exists ? prev.map((c) => (c.id === cam.id ? enriched : c)) : [...prev, enriched];
          });
          if (bootstrap && onUpdated) onUpdated(bootstrap);
        }}
      />

      {/* Per-camera RBAC Permissions Modal */}
      <CctvAccessModal
        open={Boolean(accessCamera)}
        camera={accessCamera}
        departments={data.departments}
        language={language}
        onClose={() => setAccessCamera(null)}
        onSaved={(cam, bootstrap) => {
          setCameras((prev) =>
            prev.map((c) => (c.id === cam.id ? { ...cam, healthState: resolveCctvCameraHealth(cam).state } : c))
          );
          if (bootstrap && onUpdated) onUpdated(bootstrap);
          showToast(
            isBn ? `${cam.code} এর অনুমতি আপডেট হয়েছে।` : `Access rules updated for ${cam.code}.`
          );
        }}
      />
    </div>
  );
};
