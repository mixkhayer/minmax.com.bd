import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Factory,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FlaskConical,
  Radio,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Search,
  ShieldAlert,
  Webhook,
  X,
  XCircle,
} from 'lucide-react';
import { AttendanceStatus, BiometricLocation, BiometricSyncLogEntry, Language } from '../core/types';
import { storageService } from '../services/storageService';
import {
  buildSyncDeduplicationReport,
  exportBiometricSyncCsv,
  exportBiometricSyncPdf,
} from '../lib/biometricExport';

interface BiometricSyncLogPanelProps {
  language: Language;
  isAuthorized: boolean;
  onOpenPairingWizard?: () => void;
  onOpenSimulator?: () => void;
}

export const BiometricSyncLogPanel: React.FC<BiometricSyncLogPanelProps> = ({
  language,
  isAuthorized,
  onOpenPairingWizard,
  onOpenSimulator,
}) => {
  const isBn = language === 'bn';
  const [logs, setLogs] = useState<BiometricSyncLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [wsState, setWsState] = useState<'connecting' | 'live' | 'reconnecting' | 'offline'>(
    'connecting'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [terminalFilter, setTerminalFilter] = useState<string>('ALL');
  const [locationFilter, setLocationFilter] = useState<'ALL' | BiometricLocation>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | 'fingerprint' | 'face'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'accepted' | 'rejected'>('ALL');
  const [scanStatusFilter, setScanStatusFilter] = useState<'ALL' | AttendanceStatus | 'Rejected'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [recentArrivalIds, setRecentArrivalIds] = useState<Record<string, boolean>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const glowTimersRef = useRef<Map<string, number>>(new Map());
  const mountedRef = useRef(true);

  const loadLogs = useCallback(async () => {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    try {
      setErr(null);
      const res = await storageService.fetchBiometricSyncLogs();
      if (mountedRef.current) {
        setLogs(Array.isArray(res.logs) ? res.logs : []);
      }
    } catch (e: any) {
      if (mountedRef.current) {
        setErr(e?.message || 'Unable to load biometric sync logs.');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [isAuthorized]);

  const connectStream = useCallback(() => {
    if (!isAuthorized) {
      setWsState('offline');
      return;
    }
    const token = storageService.getSessionToken() || '';
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}/ws/biometric?token=${encodeURIComponent(token)}`;
    setWsState((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      if (mountedRef.current) setWsState('live');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg?.type === 'biometric:sync' && msg.entry && mountedRef.current) {
          const incoming = msg.entry as BiometricSyncLogEntry;
          setLogs((prev) => {
            const deduped = prev.filter((item) => item.id !== incoming.id);
            return [incoming, ...deduped].slice(0, 150);
          });
          setRecentArrivalIds((prev) => ({ ...prev, [incoming.id]: true }));
          const prevTimer = glowTimersRef.current.get(incoming.id);
          if (prevTimer !== undefined) window.clearTimeout(prevTimer);
          const clearTimer = window.setTimeout(() => {
            glowTimersRef.current.delete(incoming.id);
            if (mountedRef.current) {
              setRecentArrivalIds((prev) => {
                if (!prev[incoming.id]) return prev;
                const copy = { ...prev };
                delete copy[incoming.id];
                return copy;
              });
            }
          }, 4500);
          glowTimersRef.current.set(incoming.id, clearTimer);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (!mountedRef.current) return;
      setWsState('reconnecting');
      retryTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) connectStream();
      }, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [isAuthorized]);

  useEffect(() => {
    mountedRef.current = true;
    void loadLogs();
    connectStream();
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      for (const timer of glowTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      glowTimersRef.current.clear();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [loadLogs, connectStream]);

  const terminalOptions = useMemo(() => {
    const codes = new Set<string>(['HQ-BIO-01', 'FAC-BIO-01', 'FAC-BIO-02']);
    for (const entry of logs) {
      if (entry.deviceCode) codes.add(entry.deviceCode);
    }
    return Array.from(codes).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (locationFilter !== 'ALL' && entry.location !== locationFilter) return false;
      if (terminalFilter !== 'ALL' && entry.deviceCode !== terminalFilter) return false;
      if (methodFilter !== 'ALL' && entry.method !== methodFilter) return false;
      if (statusFilter !== 'ALL' && entry.status !== statusFilter) return false;
      if (scanStatusFilter !== 'ALL' && entry.evaluatedStatus !== scanStatusFilter) return false;
      if (dateFrom && entry.date < dateFrom) return false;
      if (dateTo && entry.date > dateTo) return false;
      if (q) {
        const haystack = [
          entry.deviceCode,
          entry.deviceName,
          entry.employeeName,
          entry.employeeCode,
          entry.location,
          entry.method,
          entry.status,
          entry.evaluatedStatus,
          entry.reason || '',
          entry.date,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    logs,
    searchQuery,
    locationFilter,
    terminalFilter,
    methodFilter,
    statusFilter,
    scanStatusFilter,
    dateFrom,
    dateTo,
  ]);

  const activeFilterCount = [
    searchQuery.trim() !== '',
    terminalFilter !== 'ALL',
    locationFilter !== 'ALL',
    methodFilter !== 'ALL',
    statusFilter !== 'ALL',
    scanStatusFilter !== 'ALL',
    dateFrom !== '',
    dateTo !== '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearchQuery('');
    setTerminalFilter('ALL');
    setLocationFilter('ALL');
    setMethodFilter('ALL');
    setStatusFilter('ALL');
    setScanStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const dedupReport = useMemo(
    () => buildSyncDeduplicationReport(filteredLogs),
    [filteredLogs]
  );

  const dedupRowMap = useMemo(() => {
    const m = new Map<string, { isDuplicate: boolean; occurrence: number }>();
    for (const r of dedupReport.rows) {
      m.set(r.entry.id, { isDuplicate: r.isDuplicate, occurrence: r.occurrence });
    }
    return m;
  }, [dedupReport]);

  const filterSummaryText = [
    terminalFilter !== 'ALL' ? terminalFilter : null,
    locationFilter !== 'ALL' ? locationFilter : null,
    methodFilter !== 'ALL' ? methodFilter : null,
    statusFilter !== 'ALL' ? statusFilter : null,
    scanStatusFilter !== 'ALL' ? scanStatusFilter : null,
    dateFrom || dateTo ? `${dateFrom || '*'}..${dateTo || '*'}` : null,
    searchQuery.trim() ? `"${searchQuery.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(', ') || 'All';

  const handleExportCsv = () => {
    const { fileName, report } = exportBiometricSyncCsv(filteredLogs, filterSummaryText);
    setExportNotice(
      isBn
        ? `CSV ডাউনলোড হয়েছে: ${fileName} (${report.totalPayloads}টি পেলোড, ${report.duplicatePayloads}টি ডুপ্লিকেট ফ্ল্যাগড)`
        : `Exported ${fileName} — ${report.totalPayloads} payloads (${report.uniquePunches} unique, ${report.duplicatePayloads} duplicates flagged).`
    );
  };

  const handleExportPdf = () => {
    const { fileName, report, pageCount } = exportBiometricSyncPdf(filteredLogs, filterSummaryText);
    setExportNotice(
      isBn
        ? `PDF রিপোর্ট ডাউনলোড হয়েছে: ${fileName} (${pageCount} পৃষ্ঠা, ${report.duplicatePayloads}টি ডুপ্লিকেট)`
        : `Exported ${fileName} — ${pageCount} page(s), ${report.totalPayloads} payloads (${report.duplicatePayloads} duplicates flagged).`
    );
  };

  const stats = useMemo(() => {
    const hqCount = logs.filter((l) => l.location === 'HQ').length;
    const facCount = logs.filter((l) => l.location === 'FACTORY').length;
    const fingerCount = logs.filter((l) => l.method === 'fingerprint').length;
    const faceCount = logs.filter((l) => l.method === 'face').length;
    const rejectedCount = logs.filter((l) => l.status === 'rejected').length;
    return { hqCount, facCount, fingerCount, faceCount, rejectedCount };
  }, [logs]);

  if (!isAuthorized) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-8 text-center text-xs text-amber-800 dark:text-amber-200 space-y-2">
        <ShieldAlert className="w-8 h-8 mx-auto text-amber-500" />
        <p className="font-bold">
          {isBn
            ? 'বায়োমেট্রিক সিঙ্ক লগ শুধুমাত্র অনুমোদিত HR / MD / Director / IT Admin দেখতে পারবেন।'
            : 'Real-time biometric sync logs are restricted to authorized HR, MD, Director, and IT Admin roles.'}
        </p>
      </div>
    );
  }

  const displayedLogs = showAll ? filteredLogs : filteredLogs.slice(0, 12);

  return (
    <div className="space-y-5">
      {/* Live Stream Header */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                wsState === 'live'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
              }`}
            >
              <Radio className={`w-3 h-3 ${wsState === 'live' ? 'animate-pulse' : ''}`} />
              {wsState === 'live'
                ? isBn
                  ? 'লাইভ স্ট্রিম চালু'
                  : 'LIVE STREAM'
                : wsState === 'reconnecting'
                ? isBn
                  ? 'পুনঃসংযোগ হচ্ছে...'
                  : 'RECONNECTING'
                : isBn
                ? 'সংযোগ হচ্ছে...'
                : 'CONNECTING'}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-secondary)]">
              <Webhook className="w-3.5 h-3.5 text-[var(--brand-interactive)]" />
              POST /api/hr/biometric-ingest
            </span>
          </div>
          <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
            {isBn
              ? 'HQ ও Factory রিয়েল-টাইম ফিঙ্গারপ্রিন্ট ও ফেস স্ক্যান সিঙ্ক লগ'
              : 'Real-Time Biometric Sync Log (HQ & Factory Terminals)'}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {isBn
              ? 'HQ ও ফ্যাক্টরির মেশিন থেকে আসা প্রতিটি ফিঙ্গারপ্রিন্ট ও ফেস স্ক্যান পেলোড রিয়েল-টাইমে এখানে প্রদর্শিত হয় (সিকিউরিটি টোকেন স্বয়ংক্রিয়ভাবে গোপন রাখা হয়)।'
              : 'Displays live incoming fingerprint and face scan payloads pushed from Uttara HQ & Gazipur Factory terminals (device tokens are never exposed).'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPairingWizard && (
            <button
              type="button"
              onClick={onOpenPairingWizard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition shadow-sm"
            >
              <Radio className="w-3.5 h-3.5" />
              {isBn ? 'টার্মিনাল পেয়ার করুন' : 'Pair Terminal'}
            </button>
          )}
          {onOpenSimulator && (
            <button
              type="button"
              onClick={onOpenSimulator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 transition shadow-sm"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {isBn ? 'স্ক্যান সিমুলেট করুন' : 'Simulate Scan'}
            </button>
          )}
          <button
            type="button"
            disabled={filteredLogs.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 shrink-0"
            title="Download terminal payloads & deduplication report as CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            disabled={filteredLogs.length === 0}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 shrink-0"
            title="Download terminal payloads & deduplication report as PDF"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isBn ? 'রিফ্রেশ' : 'Refresh Logs'}
          </button>
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            {exportNotice}
          </span>
          <button type="button" onClick={() => setExportNotice(null)} aria-label="Dismiss export message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Counters */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Uttara HQ</div>
          <div className="text-xl font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
            {stats.hqCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Gazipur Factory</div>
          <div className="text-xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {stats.facCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Fingerprint</div>
          <div className="text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-0.5">
            {stats.fingerCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Face Scan</div>
          <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {stats.faceCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">{isBn ? 'প্রত্যাখ্যাত পেলোড' : 'Rejected Payloads'}</div>
          <div className="text-xl font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
            {stats.rejectedCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">{isBn ? 'ডুপ্লিকেট ফ্ল্যাগড' : 'Duplicates Flagged'}</div>
          <div className="text-xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {dedupReport.duplicatePayloads}
          </div>
        </div>
      </div>

      {/* Real-Time Search & Filter Controls */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3 text-xs">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'টার্মিনাল ID, কর্মীর নাম, কোড বা কারণ লিখে খুঁজুন...'
                  : 'Search terminal ID, employee name/code, status, or reason...'
              }
              aria-label="Search biometric sync logs"
              className="w-full pl-9 pr-8 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
              {isBn
                ? `দেখানো হচ্ছে: ${filteredLogs.length}/${logs.length}`
                : `Showing ${filteredLogs.length} of ${logs.length}`}
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] font-semibold transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isBn ? 'ফিল্টার মুছুন' : `Reset (${activeFilterCount})`}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'টার্মিনাল ID' : 'Terminal ID'}
            </span>
            <select
              aria-label="Filter sync log by terminal ID"
              value={terminalFilter}
              onChange={(e) => setTerminalFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
            >
              <option value="ALL">All Terminals</option>
              {terminalOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'লোকেশন' : 'Location'}
            </span>
            <select
              aria-label="Filter sync log location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as 'ALL' | BiometricLocation)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            >
              <option value="ALL">HQ + Factory</option>
              <option value="HQ">Uttara HQ</option>
              <option value="FACTORY">Gazipur Factory</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'পদ্ধতি' : 'Biometric Method'}
            </span>
            <select
              aria-label="Filter sync log method"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'ALL' | 'fingerprint' | 'face')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            >
              <option value="ALL">All Methods</option>
              <option value="fingerprint">Fingerprint</option>
              <option value="face">Face Scan</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'স্ক্যান স্ট্যাটাস' : 'Scan Status'}
            </span>
            <select
              aria-label="Filter sync log scan status"
              value={scanStatusFilter}
              onChange={(e) =>
                setScanStatusFilter(e.target.value as 'ALL' | AttendanceStatus | 'Rejected')
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            >
              <option value="ALL">All Punch States</option>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Early Out">Early Out</option>
              <option value="Absent">Absent</option>
              <option value="Rejected">Rejected</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'তারিখ হতে' : 'From Date'}
            </span>
            <input
              type="date"
              aria-label="Filter sync logs from date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {isBn ? 'তারিখ পর্যন্ত' : 'To Date'}
            </span>
            <input
              type="date"
              aria-label="Filter sync logs to date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
            />
          </label>
        </div>

        {/* Quick Ingest Status Toggle Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
            {isBn ? 'পেলোড গ্রহণ:' : 'Ingest Status:'}
          </span>
          {(
            [
              ['ALL', isBn ? 'সব' : 'All'],
              ['accepted', isBn ? 'গৃহীত (Accepted)' : 'Accepted'],
              ['rejected', isBn ? 'প্রত্যাখ্যাত (Rejected)' : 'Rejected'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition ${
                statusFilter === val
                  ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {err && (
        <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs">
          {err}
        </div>
      )}

      {/* Sync Payload Feed (Zero Nested Scrollbars) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[var(--text-secondary)]">
            {isBn ? 'সিঙ্ক লগ লোড হচ্ছে...' : 'Loading incoming biometric payloads...'}
          </div>
        ) : displayedLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--text-secondary)] space-y-2">
            <Activity className="w-8 h-8 mx-auto opacity-50" />
            <p className="font-semibold text-[var(--text-primary)]">
              {isBn ? 'কোনো সিঙ্ক পেলোড পাওয়া যায়নি' : 'No Matching Biometric Payloads'}
            </p>
            <p>
              {isBn
                ? 'HQ বা Factory টার্মিনাল থেকে পাঞ্চ এলেই তা রিয়েল-টাইমে এখানে দেখা যাবে।'
                : 'Incoming fingerprint and face scan pushes will appear here live.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {displayedLogs.map((entry) => {
              const isExpanded = expandedId === entry.id;
              const isFresh = Boolean(recentArrivalIds[entry.id]);
              const arrivalClass = isFresh
                ? entry.status === 'rejected'
                  ? 'mm-sync-arrive-rejected'
                  : entry.evaluatedStatus === 'Late'
                  ? 'mm-sync-arrive-late'
                  : 'mm-sync-arrive-accepted'
                : '';
              return (
                <div
                  key={entry.id}
                  className={`p-4 hover:bg-[var(--surface-elevated)]/40 transition-colors duration-300 ${arrivalClass}`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {isFresh && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500 text-white shadow-sm animate-pulse">
                            LIVE
                          </span>
                        )}
                        {entry.status === 'accepted' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                            <CheckCircle2 className="w-3 h-3" />
                            Accepted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35">
                            <XCircle className="w-3 h-3" />
                            Rejected
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                          {entry.location === 'FACTORY' ? (
                            <Factory className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Building2 className="w-3 h-3 text-sky-500" />
                          )}
                          {entry.deviceCode} ({entry.location})
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                          {entry.method === 'face' ? (
                            <ScanFace className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Fingerprint className="w-3 h-3 text-[var(--brand-interactive)]" />
                          )}
                          {entry.method === 'face' ? 'Face Scan' : 'Fingerprint'}
                        </span>
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-500/10 text-[var(--text-secondary)]">
                          {entry.source}
                        </span>
                        {entry.payloadPreview?.simulated === true && (
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35">
                            SIM
                          </span>
                        )}
                        {dedupRowMap.get(entry.id)?.isDuplicate && (
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/35">
                            DUP #{dedupRowMap.get(entry.id)?.occurrence}
                          </span>
                        )}
                      </div>

                      <div className="text-[var(--text-primary)]">
                        <strong>{entry.employeeName}</strong>{' '}
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          ({entry.employeeCode})
                        </span>{' '}
                        · {entry.date} @ <span className="font-mono">{entry.punchTime}</span> ·{' '}
                        <span
                          className={`font-semibold ${
                            entry.evaluatedStatus === 'Late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : entry.evaluatedStatus === 'Rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {entry.evaluatedStatus}
                          {entry.lateMinutes > 0 ? ` (${entry.lateMinutes}m late)` : ''}
                        </span>
                      </div>

                      {entry.reason && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">{entry.reason}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                        {new Date(entry.receivedAt).toLocaleTimeString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-primary)]"
                      >
                        {isBn ? 'পেলোড' : 'Payload'}
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <pre className="mt-3 p-3 rounded-xl bg-slate-950 text-sky-200 text-[11px] font-mono overflow-x-auto border border-slate-800">
                      {JSON.stringify(entry.payloadPreview, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {filteredLogs.length > 12 && (
          <div className="p-3 border-t border-[var(--border-subtle)] flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-primary)]"
            >
              {showAll
                ? isBn
                  ? 'কম দেখান'
                  : 'Show Less'
                : isBn
                ? `আরও দেখান (${filteredLogs.length - 12})`
                : `Show All (${filteredLogs.length})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
