import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMapView,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  LocateFixed,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  canViewTrackedLocations,
  filterTrackedLocations,
  formatLocationsCsv,
  shouldTrackEmployeeLocation,
} from '../core/locationTracking';
import { formatDateTimeDhaka } from '../core/locale';
import { Language, UserLocationRecord } from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { AnimatedCounter } from './AnimatedCounter';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

interface EmployeeMarkerProps {
  record: UserLocationRecord;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
}

const EmployeeLocationMarker: React.FC<EmployeeMarkerProps> = ({
  record,
  isSelected,
  onSelect,
  onClose,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: record.latitude, lng: record.longitude }}
        title={`${record.employeeNameEn} (${record.departmentNameEn})`}
        onClick={() => onSelect(record.id)}
      >
        <Pin
          background={record.trackingMode === 'gps_auto' ? '#2E3094' : '#EA580C'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-1 text-xs">
            <div className="font-bold text-sm">{record.employeeNameEn}</div>
            <div className="text-[11px] font-medium text-slate-600">
              {record.employeeCode} · {record.departmentNameEn}
            </div>
            <div className="text-[11px] font-mono text-slate-700">
              {record.latitude.toFixed(5)}, {record.longitude.toFixed(5)}
              {record.accuracyMeters != null ? ` (±${record.accuracyMeters}m)` : ''}
            </div>
            {record.note && <div className="text-[11px] text-slate-700">Note: {record.note}</div>}
            <div className="text-[10px] text-slate-500">
              {formatDateTimeDhaka(record.capturedAt)}
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${record.latitude},${record.longitude}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline pt-0.5"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface LocationTrackerViewProps {
  data: ErpBootstrapPayload;
  language: Language;
}

export const LocationTrackerView: React.FC<LocationTrackerViewProps> = ({ data, language }) => {
  const isMd = canViewTrackedLocations(data.viewer);
  const isBn = language === 'bn';

  const [latest, setLatest] = useState<UserLocationRecord[]>(data.userLocations || []);
  const [history, setHistory] = useState<UserLocationRecord[]>(data.userLocations || []);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  const loadLocations = useCallback(async () => {
    if (!isMd) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storageService.fetchAllUserLocations();
      setLatest(res.latest);
      setHistory(res.history);
      if (res.latest[0] && !selectedMarkerId) {
        setSelectedMarkerId(res.latest[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch user location logs.');
    } finally {
      setLoading(false);
    }
  }, [isMd, selectedMarkerId]);

  useEffect(() => {
    if (isMd) {
      void loadLocations();
    }
  }, [isMd]);

  const filteredLatest = useMemo(
    () =>
      filterTrackedLocations(latest, {
        search,
        departmentId: deptFilter,
        trackingMode: modeFilter,
      }),
    [latest, search, deptFilter, modeFilter]
  );

  const filteredHistory = useMemo(
    () =>
      filterTrackedLocations(history, {
        search,
        departmentId: deptFilter,
        trackingMode: modeFilter,
      }),
    [history, search, deptFilter, modeFilter]
  );

  if (!isMd) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-500/40 bg-red-500/10 p-6 max-w-xl mx-auto text-center space-y-2"
      >
        <Lock className="w-6 h-6 text-red-500 mx-auto" aria-hidden="true" />
        <h1 className="text-base font-display font-bold text-red-700 dark:text-red-300">
          {isBn ? 'অ্যাক্সেস অনুমোদিত নয়' : 'Restricted: Managing Director (MD) Only'}
        </h1>
        <p className="text-xs text-red-600 dark:text-red-400">
          {isBn
            ? 'শুধুমাত্র ব্যবস্থাপনা পরিচালক (MD) কর্মীদের লোকেশন ডেটা দেখতে পারবেন।'
            : 'Only the Managing Director (MD) role is authorized to inspect employee location tracking data.'}
        </p>
      </div>
    );
  }

  const mapCenter = filteredLatest[0]
    ? { lat: filteredLatest[0].latitude, lng: filteredLatest[0].longitude }
    : { lat: 23.8759, lng: 90.3795 }; // Default Uttara / Dhaka corridor

  function handleExportCsv() {
    const csv = formatLocationsCsv(filteredHistory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `minmax-employee-locations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
              {isBn ? 'কর্মী লোকেশন ট্র্যাকার (শুধুমাত্র এমডি)' : 'Employee Location Tracker (MD Exclusive)'}
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono">
              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
              <span>MD Excluded From Tracking</span>
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {isBn
              ? 'ফিল্ড ও অফিস কর্মীদের লোকেশন ডেটা — শুধুমাত্র এমডি দেখতে পারবেন। আপনার নিজের লোকেশন কখনোই ট্র্যাক করা হয় না।'
              : 'Live & historical check-ins from team members across MinMax Family. Visible strictly to Managing Director (MD); MD location is never collected.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadLocations()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            disabled={filteredHistory.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isBn ? 'CSV ডাউনলোড' : 'Export Location CSV'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {errorMsg}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Tracked Employees</div>
          <div className="text-2xl font-display font-bold mt-1 tabular-nums">
            <AnimatedCounter value={latest.length} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Total Location Check-Ins</div>
          <div className="text-2xl font-display font-bold mt-1 tabular-nums">
            <AnimatedCounter value={history.length} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Latest Check-In</div>
          <div className="text-sm font-mono font-semibold mt-2 truncate">
            {history[0] ? formatDateTimeDhaka(history[0].capturedAt) : 'No pings recorded yet'}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">MD Privacy Safeguard</div>
          <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-2">
            Active · MD Never Tracked
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 text-xs">
        <input
          type="text"
          aria-label="Search tracked employees"
          placeholder="Search employee name, code, note..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
        />
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
        >
          <option value="all">All Departments</option>
          {data.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nameEn}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by capture mode"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
        >
          <option value="all">All Modes</option>
          <option value="gps_auto">Auto GPS</option>
          <option value="manual_checkin">Manual Check-In</option>
        </select>
      </div>

      {/* Interactive Google Map View (when Maps key is configured) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="font-semibold flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Tracked Team Locations Map ({filteredLatest.length})</span>
          </div>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            Strictly visible to MD role
          </span>
        </div>

        {MAPS_API_KEY ? (
          <div className="h-[340px] w-full rounded overflow-hidden border border-[var(--border-subtle)]">
            <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
              <GoogleMapView
                mapId="DEMO_MAP_ID"
                defaultCenter={mapCenter}
                defaultZoom={filteredLatest.length > 0 ? 12 : 11}
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                {filteredLatest.map((rec) => (
                  <EmployeeLocationMarker
                    key={rec.id}
                    record={rec}
                    isSelected={selectedMarkerId === rec.id}
                    onSelect={(id) => setSelectedMarkerId(id)}
                    onClose={() => setSelectedMarkerId(null)}
                  />
                ))}
              </GoogleMapView>
            </APIProvider>
          </div>
        ) : (
          <div className="p-4 rounded border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            Interactive map canvas activates when `VITE_GOOGLE_MAPS_API_KEY` is configured. All tracked coordinates &amp; Google Maps external links remain accessible in the tables below.
          </div>
        )}
      </div>

      {/* Latest Employee Positions Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-sm font-display font-bold">
          Latest Position Per Employee ({filteredLatest.length})
        </div>
        {filteredLatest.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
            No non-MD employee locations recorded yet. When any employee signs in and shares location, their coordinates appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-[var(--surface-canvas)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Employee</th>
                  <th className="px-4 py-2.5 font-semibold">Department</th>
                  <th className="px-4 py-2.5 font-semibold">Coordinates</th>
                  <th className="px-4 py-2.5 font-semibold">Mode / Accuracy</th>
                  <th className="px-4 py-2.5 font-semibold">Note</th>
                  <th className="px-4 py-2.5 font-semibold">Captured</th>
                  <th className="px-4 py-2.5 font-semibold">Map</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredLatest.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold">{rec.employeeNameEn}</div>
                      <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                        {rec.employeeCode} · {rec.employeeRole}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">{rec.departmentNameEn}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums">
                      {rec.latitude.toFixed(5)}, {rec.longitude.toFixed(5)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {rec.trackingMode === 'gps_auto' ? 'Auto GPS' : 'Check-In'}
                      {rec.accuracyMeters != null ? ` · ±${rec.accuracyMeters}m` : ''}
                    </td>
                    <td className="px-4 py-2.5 max-w-[200px] truncate">{rec.note || '—'}</td>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                      {formatDateTimeDhaka(rec.capturedAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${rec.latitude},${rec.longitude}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-medium"
                      >
                        <span>View</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Check-In Audit History */}
      {filteredHistory.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-sm font-display font-bold">
            Recent Location Check-In Log ({filteredHistory.length})
          </div>
          <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto no-scrollbar text-xs">
            {filteredHistory.slice(0, 50).map((item) => (
              <div key={item.id} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{item.employeeNameEn}</span>{' '}
                  <span className="font-mono text-[var(--text-secondary)]">
                    ({item.latitude.toFixed(4)}, {item.longitude.toFixed(4)})
                  </span>
                  {item.note && <span className="text-[var(--text-secondary)]"> — {item.note}</span>}
                </div>
                <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {formatDateTimeDhaka(item.capturedAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface NonMdLocationStatusBarProps {
  viewer: ErpBootstrapPayload['viewer'];
  language: Language;
  onUpdated: (bootstrap: ErpBootstrapPayload) => void;
}

export const NonMdLocationStatusBar: React.FC<NonMdLocationStatusBarProps> = ({
  viewer,
  language,
  onUpdated,
}) => {
  // CRITICAL: Never collect or transmit location for MD accounts.
  if (!shouldTrackEmployeeLocation(viewer)) {
    return null;
  }

  const isBn = language === 'bn';
  const [sending, setSending] = useState(false);
  const [lastPingAt, setLastPingAt] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [checkInNote, setCheckInNote] = useState('');
  const autoAttemptedForRef = useRef<string | null>(null);

  const captureAndSubmit = useCallback(
    (mode: 'gps_auto' | 'manual_checkin', note = '') => {
      if (!shouldTrackEmployeeLocation(viewer)) return;
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setStatusError('Geolocation is not supported in this browser.');
        return;
      }

      setSending(true);
      setStatusError(null);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await storageService.reportUserLocation({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyMeters: pos.coords.accuracy,
              trackingMode: mode,
              note,
            });
            setLastPingAt(res.entry.capturedAt);
            setCheckInNote('');
            setNoteOpen(false);
            onUpdated(res.bootstrap);
          } catch (err) {
            setStatusError(err instanceof Error ? err.message : 'Failed to save location.');
          } finally {
            setSending(false);
          }
        },
        (geoErr) => {
          setSending(false);
          if (mode === 'manual_checkin') {
            setStatusError(
              geoErr.message || 'Location permission denied. Allow browser location to check in.'
            );
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
      );
    },
    [viewer, onUpdated]
  );

  // Silent passive capture ONLY if browser permission is already granted (zero intrusive popups)
  useEffect(() => {
    if (!shouldTrackEmployeeLocation(viewer)) return;
    if (autoAttemptedForRef.current === viewer.id) return;
    autoAttemptedForRef.current = viewer.id;

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((perm) => {
          if (perm.state === 'granted') {
            captureAndSubmit('gps_auto');
          }
        })
        .catch(() => {
          // Ignore browsers without Permissions API geolocation support
        });
    }
  }, [viewer.id, viewer.role, captureAndSubmit]);

  return (
    <div className="mb-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 flex flex-col gap-2 text-xs no-print">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <LocateFixed className="w-4 h-4 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-semibold text-[var(--text-primary)]">
              {isBn ? 'ফিল্ড লোকেশন স্ট্যাটাস:' : 'Field Location Tracking:'}
            </span>{' '}
            {lastPingAt ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Synced at {formatDateTimeDhaka(lastPingAt)}</span>
              </span>
            ) : (
              <span className="text-[var(--text-secondary)]">
                {isBn
                  ? 'শেয়ার করলে শুধুমাত্র এমডি আপনার অবস্থান দেখতে পারবেন।'
                  : 'Shared location updates are visible strictly to Managing Director (MD).'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={sending}
            onClick={() => setNoteOpen((v) => !v)}
            className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium"
          >
            {noteOpen ? 'Close Note' : isBn ? 'নোট সহ চেক-ইন' : 'Check-In with Note'}
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => captureAndSubmit('gps_auto')}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-50"
          >
            <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{sending ? 'Locating...' : isBn ? 'লোকেশন শেয়ার করুন' : 'Share Live Location'}</span>
          </button>
        </div>
      </div>

      {noteOpen && (
        <div className="flex flex-wrap gap-2 pt-1 border-t border-[var(--border-subtle)]">
          <input
            type="text"
            placeholder="Site or task note (e.g. Gazipur Plant QA / Client Visit)..."
            value={checkInNote}
            onChange={(e) => setCheckInNote(e.target.value)}
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
          />
          <button
            type="button"
            disabled={sending}
            onClick={() => captureAndSubmit('manual_checkin', checkInNote)}
            className="px-3 py-1.5 rounded bg-[var(--brand-accent)] text-white font-semibold disabled:opacity-50"
          >
            Submit Check-In
          </button>
        </div>
      )}

      {statusError && (
        <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{statusError}</span>
        </div>
      )}
    </div>
  );
};
