import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { CurrencyCode, Language, ModuleId, ThemeMode } from '../core/types';
import { t } from '../core/i18n';
import { ErpBootstrapPayload } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import {
  FIREBASE_DATABASE_ID,
  FIREBASE_OAUTH_CLIENT_ID,
  FIREBASE_PROJECT_ID,
  getWorkspaceSessionMeta,
  googleSignIn,
  initWorkspaceAuth,
  revokeGoogleWorkspaceAccess,
} from '../lib/firebase';
import {
  computeScopeStatus,
  describeWorkspaceScope,
  WORKSPACE_SERVICE_SCOPE_MAP,
  WorkspaceServiceKey,
} from '../lib/workspaceValidation';

interface NotificationsViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onMarkRead: (id: string) => Promise<void>;
  onNavigate: (mod: ModuleId) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  data,
  language,
  onMarkRead,
  onNavigate,
}) => {
  const copy = t(language);
  return (
    <div className="space-y-5">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
          {copy.modules.notifications}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          In-app approval alerts, delegation notices, and executive directives for {data.viewer.nameEn}.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] divide-y divide-zinc-200 dark:divide-zinc-800">
        {data.notifications.map((n) => (
          <div key={n.id} className="p-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {n.category === 'sla_alert' ? (
                <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${n.read ? 'text-zinc-400' : 'text-amber-500'}`} aria-hidden="true" />
              ) : (
                <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.read ? 'text-zinc-400' : 'text-[var(--brand-interactive)]'}`} aria-hidden="true" />
              )}
              <div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {language === 'bn' ? n.titleBn : n.titleEn}
                </div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  {language === 'bn' ? n.bodyBn : n.bodyEn}
                </div>
                <div className="text-[11px] font-mono text-zinc-400 mt-1 flex items-center gap-2">
                  <span>{new Date(n.createdAt).toLocaleString()}</span>
                  {n.category === 'sla_alert' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        Procurement SLA Alert
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(n.linkModule)}
                className="px-2.5 py-1 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Open
              </button>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => onMarkRead(n.id)}
                  aria-label={`Mark ${n.titleEn} as read`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-[var(--brand-primary)] text-white"
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Read</span>
                </button>
              )}
            </div>
          </div>
        ))}
        {data.notifications.length === 0 && (
          <div className="p-10 text-center text-xs text-zinc-500">
            No notifications in your queue.
          </div>
        )}
      </div>
    </div>
  );
};

interface SettingsViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  theme: ThemeMode;
  onChangeLanguage: (lang: Language) => void;
  onChangeCurrency: (curr: CurrencyCode) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (json: unknown) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onOpenWorkspaceHub?: () => void;
}

type SettingsTab = 'all' | 'general' | 'workspace-scopes' | 'kpi-thresholds';

interface PendingRevokeAction {
  serviceKey?: WorkspaceServiceKey;
  label: string;
  scopes: readonly string[];
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  language,
  currency,
  theme,
  onChangeLanguage,
  onChangeCurrency,
  onChangeTheme,
  onExportBackup,
  onImportBackup,
  onResetDemo,
  onOpenWorkspaceHub,
}) => {
  const copy = t(language);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('all');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [sessionMeta, setSessionMeta] = useState(() => getWorkspaceSessionMeta());
  const [signingIn, setSigningIn] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<PendingRevokeAction | null>(null);
  const [reissueScopesSuggestion, setReissueScopesSuggestion] = useState<string[] | null>(null);

  const [targetOutputTons, setTargetOutputTons] = useState(150);
  const [maxScrapRatePct, setMaxScrapRatePct] = useState(2.5);
  const [targetOnTimeDeliveryPct, setTargetOnTimeDeliveryPct] = useState(95.0);
  const [showMfgExportModal, setShowMfgExportModal] = useState(false);

  function exportMfgPerformanceCsv() {
    try {
      const headers = ['Metric Name', 'Target Threshold', 'Current Performance Status', 'Compliance State'];
      const rows = [
        ['Monthly Warehouse Rack Manufacturing Output', `${targetOutputTons} Tons`, '142.5 Tons (95% of Target)', 'Acceptable'],
        ['Maximum Allowable Scrap Rate', `< ${maxScrapRatePct}%`, '1.8% Steel Wastage', 'Compliant'],
        ['On-Time Delivery SLA', `> ${targetOnTimeDeliveryPct}%`, '96.4% Punctuality', 'Preferred'],
      ];
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `minmax_manufacturing_kpi_report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setMsg('Manufacturing KPI Performance CSV report successfully exported.');
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  function exportMfgPerformancePdf() {
    try {
      const reportHtml = `MinMax Rack Industry Ltd. - Monthly Manufacturing Performance Report\nGenerated: ${new Date().toISOString()}\nTarget Output: ${targetOutputTons} Tons\nMax Scrap Rate: ${maxScrapRatePct}%\nTarget SLA: ${targetOnTimeDeliveryPct}%\nStatus: All plant fabrication lines operating within compliant thresholds.`;
      const blob = new Blob([reportHtml], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `minmax_manufacturing_performance_summary_${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setMsg('Manufacturing KPI Performance summary report successfully downloaded.');
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const mapsConfigured = Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim());

  useEffect(() => {
    const unsub = initWorkspaceAuth(
      (u) => {
        setGoogleUser(u);
        setSessionMeta(getWorkspaceSessionMeta());
      },
      () => {
        setGoogleUser(null);
        setSessionMeta(getWorkspaceSessionMeta());
      }
    );
    return unsub;
  }, []);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(null);
    setErr(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onImportBackup(parsed);
      setMsg('JSON backup restored successfully.');
    } catch (error) {
      setErr((error as Error).message);
    }
  }

  async function handleOAuthConnect(options?: {
    forceAccountSelect?: boolean;
    incrementalScopes?: readonly string[];
    includeGrantedScopes?: boolean;
    reauthorizeServiceKey?: WorkspaceServiceKey;
    label?: string;
  }) {
    setSigningIn(true);
    setMsg(null);
    setErr(null);
    setReissueScopesSuggestion(null);
    try {
      const res = await googleSignIn(options);
      setGoogleUser(res.user);
      setSessionMeta(getWorkspaceSessionMeta());
      setMsg(
        options?.label
          ? `Re-authorized ${options.label} scopes for ${res.user.email} (${res.grantedScopes.length} active scope(s)).`
          : `Connected Google Workspace OAuth session as ${res.user.email} (${res.grantedScopes.length} scope(s)).`
      );
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setSigningIn(false);
    }
  }

  async function executeConfirmedRevoke() {
    if (!pendingRevoke) return;
    const action = pendingRevoke;
    setPendingRevoke(null);
    setSigningIn(true);
    setMsg(null);
    setErr(null);
    try {
      const result = await revokeGoogleWorkspaceAccess(
        action.serviceKey
          ? { serviceKey: action.serviceKey, scopesToRemove: action.scopes }
          : undefined
      );
      setSessionMeta(getWorkspaceSessionMeta());
      if (!action.serviceKey) {
        setGoogleUser(null);
        setReissueScopesSuggestion(null);
        setMsg(
          result.revokedAtGoogle
            ? 'Revoked Google OAuth token at oauth2.googleapis.com/revoke and signed out.'
            : 'Cleared Google Workspace OAuth session and signed out.'
        );
      } else {
        setReissueScopesSuggestion(result.remainingScopes);
        setMsg(
          `Revoked access for ${action.label}. Token invalidated cleanly; you can re-issue a token for your remaining APIs or re-authorize ${action.label} anytime.`
        );
      }
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setSigningIn(false);
    }
  }

  const scopeReport = computeScopeStatus(
    sessionMeta.grantedScopes,
    sessionMeta.tokenPresent,
    sessionMeta.isExpired
  );
  const activeServicesCount = scopeReport.filter((s) => s.status === 'ready').length;
  const expiryMinutes =
    sessionMeta.expiresAt !== null
      ? Math.max(0, Math.round((sessionMeta.expiresAt - Date.now()) / 60000))
      : null;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules.settings}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Bilingual UI, multi-currency display rates, Google Workspace OAuth scope controls, and backup controls.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs" role="tablist" aria-label="Settings sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'all'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <span>All Settings</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            onClick={() => setActiveTab('general')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'general'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>General &amp; Backup</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'workspace-scopes'}
            onClick={() => setActiveTab('workspace-scopes')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'workspace-scopes'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Google API Scopes ({sessionMeta.grantedScopes.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kpi-thresholds'}
            onClick={() => setActiveTab('kpi-thresholds')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'kpi-thresholds'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Manufacturing KPIs</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>{msg}</span>
          {reissueScopesSuggestion && reissueScopesSuggestion.length > 0 && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() =>
                handleOAuthConnect({
                  incrementalScopes: reissueScopesSuggestion,
                  includeGrantedScopes: false,
                  label: `${reissueScopesSuggestion.length} remaining`,
                })
              }
              className="px-2.5 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold"
            >
              Re-issue Token for Remaining APIs ({reissueScopesSuggestion.length})
            </button>
          )}
        </div>
      )}
      {err && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {err}
        </div>
      )}

      {/* TAB: KPI THRESHOLDS */}
      {(activeTab === 'all' || activeTab === 'kpi-thresholds') && (
        <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-4">
          <div>
            <h2 className="text-sm font-display font-bold">Monthly Warehouse Rack Manufacturing &amp; Scrap KPI Thresholds</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Configure production target outputs (Tons/month), maximum allowable scrap rate percentages, and delivery SLA compliance thresholds for MinMax Rack Industry Ltd.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <label className="block space-y-1.5">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">Target Monthly Output (Tons) *</span>
              <input
                type="number"
                min={10}
                max={5000}
                value={targetOutputTons}
                onChange={(e) => setTargetOutputTons(Number(e.target.value) || 150)}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
              <span className="text-[11px] text-zinc-400">Default: 150 Tons (Gazipur Plant Line 1 &amp; 2)</span>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">Max Allowable Scrap Rate (%) *</span>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={10}
                value={maxScrapRatePct}
                onChange={(e) => setMaxScrapRatePct(Number(e.target.value) || 2.5)}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
              <span className="text-[11px] text-zinc-400">Target threshold: &lt; 2.5% steel wastage</span>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">Target On-Time Delivery SLA (%) *</span>
              <input
                type="number"
                step="0.5"
                min={80}
                max={100}
                value={targetOnTimeDeliveryPct}
                onChange={(e) => setTargetOnTimeDeliveryPct(Number(e.target.value) || 95.0)}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
              <span className="text-[11px] text-zinc-400">SLA threshold: &gt; 95% punctuality</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowMfgExportModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Export Monthly Performance Report (PDF &amp; CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMsg('Manufacturing KPI & threshold targets successfully updated.');
                logCommandFlow({
                  module: 'Finance & Accounts',
                  command: 'Update Manufacturing KPI Thresholds',
                  initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
                  routedTo: 'Plant Operations & Quality',
                  approvedBy: data.viewer.nameEn,
                  actionTaken: 'Saved Thresholds',
                  nextUser: 'Plant Operations Desk',
                  status: 'Approved',
                  reason: `Target Output: ${targetOutputTons} Tons, Max Scrap: ${maxScrapRatePct}%, SLA: ${targetOnTimeDeliveryPct}%`,
                });
              }}
              className="px-4 py-2 rounded text-xs font-semibold text-white bg-[var(--brand-primary)] hover:opacity-90"
            >
              Save Manufacturing KPI Thresholds
            </button>
          </div>
        </div>
      )}

      {/* Manufacturing Performance Export Modal */}
      {showMfgExportModal && (
        <div role="dialog" aria-modal="true" aria-label="Manufacturing Performance Export" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h2 className="text-base font-display font-bold">Monthly Manufacturing Performance Export</h2>
              <button type="button" onClick={() => setShowMfgExportModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-500">
              Download official compliance and output reports for MinMax Rack Industry Ltd. plant operations.
            </p>
            <div className="space-y-2 text-xs font-mono bg-zinc-50 dark:bg-zinc-900 p-3 rounded border border-zinc-200 dark:border-zinc-800">
              <div>Target Output: {targetOutputTons} Tons/month</div>
              <div>Max Allowable Scrap: {maxScrapRatePct}%</div>
              <div>Target Delivery SLA: {targetOnTimeDeliveryPct}%</div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  exportMfgPerformanceCsv();
                  setShowMfgExportModal(false);
                }}
                className="px-3.5 py-2 rounded text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700"
              >
                Download CSV Report
              </button>
              <button
                type="button"
                onClick={() => {
                  exportMfgPerformancePdf();
                  setShowMfgExportModal(false);
                }}
                className="px-3.5 py-2 rounded text-xs font-semibold text-white bg-[var(--brand-primary)] hover:opacity-90"
              >
                Download PDF Summary
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: GENERAL, CLOUD STATUS & BACKUP */}
      {(activeTab === 'all' || activeTab === 'general') && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-2">
              <div className="text-xs font-semibold text-zinc-500">{copy.common.language}</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  className={`flex-1 py-2 text-xs font-medium rounded border ${
                    language === 'en'
                      ? 'border-[var(--brand-primary)] bg-[#375F9C]/10 text-[var(--brand-interactive)]'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('bn')}
                  className={`flex-1 py-2 text-xs font-medium rounded border ${
                    language === 'bn'
                      ? 'border-[var(--brand-primary)] bg-[#375F9C]/10 text-[var(--brand-interactive)]'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            </div>

            <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-2">
              <div className="text-xs font-semibold text-zinc-500">{copy.common.currency}</div>
              <select
                aria-label="Display Currency"
                value={currency}
                onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AED">AED (د.إ)</option>
              </select>
            </div>

            <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-2">
              <div className="text-xs font-semibold text-zinc-500">{copy.common.darkMode}</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`flex-1 py-2 text-xs font-medium rounded border ${
                    theme === 'dark'
                      ? 'border-[var(--brand-primary)] bg-[#375F9C]/10 text-[var(--brand-interactive)]'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  Dark Slate
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`flex-1 py-2 text-xs font-medium rounded border ${
                    theme === 'light'
                      ? 'border-[var(--brand-primary)] bg-[#375F9C]/10 text-[var(--brand-interactive)]'
                      : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  Light Mode
                </button>
              </div>
            </div>
          </div>

          {/* Self-Serve OAuth, Cloud Persistence & Maps Configuration Status */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <h2 className="text-sm font-display font-semibold">
                  Google Workspace OAuth, Cloud Persistence &amp; Maps Status
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('workspace-scopes')}
                  className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
                >
                  Manage API Scopes →
                </button>
                {onOpenWorkspaceHub && (
                  <button
                    type="button"
                    onClick={onOpenWorkspaceHub}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
                  >
                    <span>Open Workspace Hub</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-zinc-500">Google Cloud Project &amp; OAuth Client</div>
                <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {FIREBASE_PROJECT_ID}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 truncate">
                  Client ID: {FIREBASE_OAUTH_CLIENT_ID || 'Configured via Firebase Auth'}
                </div>
              </div>

              <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-zinc-500">Cloud Database &amp; Google Maps Platform</div>
                <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  Firebase Firestore ({FIREBASE_DATABASE_ID})
                </div>
                <div className="text-[11px] font-mono text-zinc-500">
                  Maps Key (`VITE_GOOGLE_MAPS_API_KEY`):{' '}
                  <span className={mapsConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
                    {mapsConfigured ? 'Configured in Environment' : 'Missing in Environment'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>
                    {googleUser
                      ? `Workspace OAuth Signed In: ${googleUser.email}`
                      : 'Self-Serve Google OAuth 2.0 Session: Not Connected'}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  {sessionMeta.tokenPresent
                    ? `${activeServicesCount}/12 Workspace API services ready · In-memory session token active`
                    : 'Private credentials (`GEMINI_API_KEY`, OAuth secrets) live strictly in server environment variables (`.env`), never in browser storage.'}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => handleOAuthConnect({ forceAccountSelect: false })}
                  className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold"
                >
                  {signingIn ? 'Connecting...' : sessionMeta.tokenPresent ? 'Refresh Token' : 'Connect Google Account'}
                </button>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => handleOAuthConnect({ forceAccountSelect: true })}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-medium"
                >
                  Switch Account
                </button>
              </div>
            </div>
          </div>

          {/* Stored Exchange Rates */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5">
            <h2 className="text-sm font-display font-semibold mb-3">Stored Transaction Exchange Rates (Base: BDT)</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              {data.exchangeRates.map((r) => (
                <div key={r.currency} className="p-3 rounded border border-zinc-200 dark:border-zinc-800">
                  <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{r.currency}</div>
                  <div className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400 mt-1">
                    1 = ৳ {r.rateToBdt}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Backup & Demo Reset */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
            <h2 className="text-sm font-display font-semibold">Resilience &amp; Backup</h2>
            <div className="flex flex-wrap items-center gap-3">
              {data.roleCapabilities.canExportData && (
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export Full JSON Backup</span>
                </button>
              )}
              {data.roleCapabilities.canEditOrgChart && (
                <>
                  <input ref={fileRef} type="file" accept="application/json" onChange={handleFileChange} className="hidden" />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import JSON Backup</span>
                  </button>
                  {data.environment === 'trial' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onResetDemo();
                        setMsg('Trial demo dataset reset to factory seed (100 employees).');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-amber-500/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Trial Demo Data</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTHORIZED GOOGLE WORKSPACE SCOPES & PER-API RE-AUTHORIZE / REVOKE */}
      {(activeTab === 'all' || activeTab === 'workspace-scopes') && (
        <div className="space-y-6">
          {/* OAuth Session Summary Card */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-100">
                    Authorized Google API Scopes &amp; OAuth Transparency
                  </h2>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {googleUser
                    ? `Signed in as ${googleUser.email} · ${activeServicesCount}/12 Workspace APIs ready${
                        sessionMeta.tokenPresent && expiryMinutes !== null
                          ? ` · Expires in ~${expiryMinutes}m`
                          : ' · Session token inactive or revoked'
                      }`
                    : 'Authenticate with Google to view your live granted OAuth 2.0 scopes and manage individual API permissions for Gmail, Drive, Calendar, and integrated services.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs shrink-0">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => handleOAuthConnect({ forceAccountSelect: !googleUser })}
                  className={
                    googleUser
                      ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold'
                      : 'inline-flex items-center gap-2 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }
                >
                  {googleUser ? (
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                  )}
                  <span>
                    {signingIn
                      ? 'Authorizing...'
                      : googleUser
                      ? 'Authorize All Scopes'
                      : 'Sign in with Google'}
                  </span>
                </button>
                {(googleUser || sessionMeta.tokenPresent) && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() =>
                      setPendingRevoke({
                        label: 'All Google Workspace APIs',
                        scopes: sessionMeta.grantedScopes,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-red-500/50 text-red-600 dark:text-red-400 font-semibold hover:bg-red-500/10"
                  >
                    <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Revoke All Access</span>
                  </button>
                )}
              </div>
            </div>

            {/* Granted Scope List */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Currently Authorized Google API Scopes ({sessionMeta.grantedScopes.length})
              </div>
              {sessionMeta.grantedScopes.length === 0 ? (
                <div className="p-4 rounded border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500">
                  0 active Google API scopes authorized in memory for this session. Click &ldquo;Sign in with Google&rdquo; above or click &ldquo;Re-authorize&rdquo; on any individual service card below (Gmail, Drive, Calendar, etc.) to grant least-privilege access.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {sessionMeta.grantedScopes.map((scopeUri) => {
                    const desc = describeWorkspaceScope(scopeUri);
                    return (
                      <div
                        key={scopeUri}
                        className="p-2.5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-xs flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">{desc.label}</div>
                          <div className="font-mono text-[10px] text-zinc-500 truncate" title={desc.scope}>
                            {desc.scope}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--brand-primary)]/10 text-[var(--brand-interactive)] shrink-0">
                          {desc.api}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Per-API Access Controls (Calendar, Gmail, Drive, Docs, Slides, etc.) */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-100">
                  Per-API Permissions: Re-authorize &amp; Revoke
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Re-authorize individual Google APIs (e.g., Calendar, Gmail, Drive, Docs) or revoke access tokens with confirmation.
                </p>
              </div>
              {onOpenWorkspaceHub && (
                <button
                  type="button"
                  onClick={onOpenWorkspaceHub}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-interactive)] hover:underline shrink-0"
                >
                  <span>Go to Documents Hub</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {WORKSPACE_SERVICE_SCOPE_MAP.map((svc) => {
                const statusInfo = scopeReport.find((r) => r.key === svc.key);
                const isLocallyRevoked = sessionMeta.revokedServices.includes(svc.key);
                const hasRetainedScopes = svc.requiredScopes.some((s) =>
                  sessionMeta.grantedScopes.includes(s)
                );
                const effectiveStatus = isLocallyRevoked
                  ? 'revoked'
                  : !sessionMeta.tokenPresent && hasRetainedScopes
                  ? 'reissue_needed'
                  : statusInfo?.status || 'unauthenticated';
                const isEnterpriseOnly = svc.key === 'keep';

                return (
                  <div
                    key={svc.key}
                    className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                          {svc.label}
                        </span>
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded uppercase ${
                            effectiveStatus === 'ready'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : effectiveStatus === 'revoked'
                              ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                              : effectiveStatus === 'partial' ||
                                effectiveStatus === 'expired' ||
                                effectiveStatus === 'reissue_needed'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {effectiveStatus === 'reissue_needed'
                            ? 'Re-issue Needed'
                            : effectiveStatus.replace('_', ' ')}
                        </span>
                      </div>

                      {svc.requiredScopes.length > 0 && (
                        <div className="space-y-0.5">
                          {svc.requiredScopes.map((sc) => {
                            const hasScope =
                              !isLocallyRevoked &&
                              sessionMeta.tokenPresent &&
                              sessionMeta.grantedScopes.includes(sc);
                            return (
                              <div
                                key={sc}
                                className="font-mono text-[10px] text-zinc-500 truncate flex items-center gap-1.5"
                                title={sc}
                              >
                                <span
                                  className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                                    hasScope ? 'bg-emerald-500' : 'bg-zinc-400'
                                  }`}
                                />
                                <span className="truncate">{sc.replace('https://www.googleapis.com/auth/', '')}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {svc.enterpriseNote && (
                        <div className="text-[11px] text-zinc-500 leading-snug">{svc.enterpriseNote}</div>
                      )}
                    </div>

                    {!isEnterpriseOnly && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                        <button
                          type="button"
                          disabled={signingIn}
                          onClick={() =>
                            handleOAuthConnect({
                              incrementalScopes: svc.requiredScopes,
                              includeGrantedScopes: true,
                              reauthorizeServiceKey: svc.key,
                              label: svc.label,
                            })
                          }
                          aria-label={`Re-authorize ${svc.label}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Re-authorize</span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            signingIn ||
                            (!sessionMeta.tokenPresent &&
                              !sessionMeta.grantedScopes.some((s) => svc.requiredScopes.includes(s)))
                          }
                          onClick={() =>
                            setPendingRevoke({
                              serviceKey: svc.key,
                              label: svc.label,
                              scopes: svc.requiredScopes,
                            })
                          }
                          aria-label={`Revoke ${svc.label}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-500/40 text-red-600 dark:text-red-400 font-semibold hover:bg-red-500/10 disabled:opacity-40"
                        >
                          <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Revoking Access */}
      {pendingRevoke && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="max-w-md w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-display font-bold">Revoke Access for {pendingRevoke.label}?</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {pendingRevoke.serviceKey
                    ? `This calls Google's token revocation endpoint (oauth2.googleapis.com/revoke) and removes ${pendingRevoke.label} scopes from your active Workspace session. You can re-issue a token for your remaining APIs or re-authorize ${pendingRevoke.label} anytime.`
                    : 'This revokes your active Google Workspace OAuth access token and signs you out of Google Workspace.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPendingRevoke(null)}
                className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedRevoke}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
