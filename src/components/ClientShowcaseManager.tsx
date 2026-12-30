import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  DraftingCompass,
  ExternalLink,
  Layers,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ClientPermissionMethod,
  ClientShowcaseRecord,
  CrmLead,
  Language,
  QuoteStage,
} from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { formatDateDDMMYYYY, formatMoneyLocalized } from '../core/locale';
import { evaluateClientReadiness, isPermissionExpiringWithinDays } from '../core/logoPipeline';
import { ClientActivityTimeline } from './ClientActivityTimeline';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  runGuidedUpload,
  UploadValidationRules,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { UploadProgressModal } from './UploadProgressModal';

interface ClientShowcaseManagerProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onSendLeadToDesignStudio?: (leadId: string) => void;
}

const QUOTE_STAGES: QuoteStage[] = [
  'Received',
  'Engineering',
  'Quoted',
  'Order',
  'Production',
  'Delivery',
  'Installation',
];

export const ClientShowcaseManager: React.FC<ClientShowcaseManagerProps> = ({
  data,
  onUpdated,
  onSendLeadToDesignStudio,
}) => {
  const canManage = data.roleCapabilities.canManageClientShowcase;
  const [tab, setTab] = useState<'clients' | 'leads' | 'quotes'>('clients');
  const [selectedClient, setSelectedClient] = useState<ClientShowcaseRecord | null>(
    data.clients[0] ?? null
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchResults, setBatchResults] = useState<Array<{
    clientId: string;
    displayName: string;
    ok: boolean;
    error?: string;
    sharpnessScore?: number;
  }> | null>(null);
  const [previewGrayscale, setPreviewGrayscale] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [takedownReason, setTakedownReason] = useState('');
  const [takedownTargetId, setTakedownTargetId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoUploadStatus, setLogoUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [actionStatus, setActionStatus] = useState<ActionStatusState>(createIdleStatus());
  const lastLogoFileRef = useRef<File | null>(null);
  const logoAbortRef = useRef<AbortController | null>(null);

  // Sync selectedClient cleanly if data.clients changes (e.g. batch process updates variants)
  useEffect(() => {
    if (!selectedClient?.id) return;
    const updated = data.clients.find((c) => c.id === selectedClient.id);
    if (updated) {
      setSelectedClient(updated);
    }
  }, [data.clients, selectedClient?.id]);

  const [newQuoteForm, setNewQuoteForm] = useState({
    quoteNumber: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    projectTitle: '',
    currentStage: 'Received' as QuoteStage,
    estimatedDispatchDate: '2026-12-30',
    totalAmountBdt: '550000',
  });

  const stats = useMemo(() => {
    const nowIso = new Date().toISOString();
    const published = data.clients.filter((c) => c.status === 'published').length;
    const pending = data.clients.filter((c) => c.status === 'pending_review').length;
    const expiringSoon = data.clients.filter((c) => isPermissionExpiringWithinDays(c, 30, nowIso)).length;
    const totalClicks = data.clients.reduce((sum, c) => sum + c.clickCount, 0);
    return { total: data.clients.length, published, pending, expiringSoon, totalClicks };
  }, [data.clients]);

  function startNewClient() {
    const now = new Date().toISOString();
    setSelectedClient({
      id: '',
      companyId: data.activeCompanyId || 'comp-rack',
      customerCode: `CUST-${100 + data.clients.length + 1}`,
      internalAccountName: '',
      displayName: '',
      showOnWebsite: true,
      status: 'draft',
      isSampleDemo: false,
      logoDataUrl: null,
      logoFormat: null,
      logoWidth: null,
      logoHeight: null,
      logoSha256: null,
      logoContrastWarning: null,
      websiteUrl: '',
      country: 'Bangladesh',
      industry: 'Logistics & Warehousing',
      projectType: 'Selective Pallet Rack',
      firstProjectYear: 2026,
      featured: false,
      displayOrder: data.clients.length + 1,
      confidentialNda: false,
      linkedCaseStudyId: null,
      testimonial: null,
      permission: {
        granted: false,
        method: 'signed_form',
        grantedBy: '',
        grantedDate: now.slice(0, 10),
        attachmentRef: '',
        expiryDate: '2027-12-31',
      },
      clickCount: 0,
      takedownReason: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });
  }

  async function handleLogoUpload(file: File | null) {
    lastLogoFileRef.current = file;
    if (!selectedClient) return;
    setLogoModalOpen(true);
    setError(null);
    setStatusMessage(null);
    logoAbortRef.current?.abort();
    const controller = new AbortController();
    logoAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
      maxBytes: 5 * 1024 * 1024,
      minBytes: 1,
      label: 'Client Logo',
    };

    setBusy(true);
    try {
      const outcome = await runGuidedUpload({
        file,
        rules,
        context: {
          authenticated: true,
          hasPermission: canManage,
          isReadOnly: data.roleCapabilities.isReadOnly,
          permissionReason: 'Sales Manager, Website CMS, or MD permission is required to upload client logos.',
          activeCompanyId: data.activeCompanyId,
          targetCompanyId: selectedClient.companyId || data.activeCompanyId,
          consolidatedMode: data.consolidatedMode,
          allowCrossCompany: true,
        },
        signal: controller.signal,
        onStatus: setLogoUploadStatus,
        transfer: async (dataUrl, reportPct) => {
          const res = await storageService.uploadClientLogo(
            {
              clientId: selectedClient.id || undefined,
              companyId: selectedClient.companyId || data.activeCompanyId,
              base64Data: dataUrl,
              filename: file?.name || 'client-logo.png',
              mimeType: file?.type || undefined,
            },
            { onProgress: reportPct, signal: controller.signal }
          );
          setSelectedClient({
            ...selectedClient,
            logoDataUrl: res.sanitizedDataUrl,
            logoFormat: res.format ?? null,
            logoWidth: res.width ?? null,
            logoHeight: res.height ?? null,
            logoSha256: res.sha256 ?? null,
            logoContrastWarning: res.warnings[0] ?? null,
            logoVariants: res.variants ?? null,
          });
          onUpdated(res.bootstrap);
          setStatusMessage(
            `Logo processed (${res.format?.toUpperCase()} ${res.width}×${res.height}px · WebP & AVIF 160/320/640 + grayscale).${
              res.warnings.length ? ` Warning: ${res.warnings.join(' ')}` : ''
            }`
          );
          return res;
        },
      });
      if (!outcome.ok && outcome.reason) {
        setError(outcome.reason);
      }
    } finally {
      setBusy(false);
    }
  }

  function toggleBatchSelect(clientId: string) {
    setSelectedIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  }

  async function handleBatchProcess() {
    if (selectedIds.length === 0) return;
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canManage,
      isReadOnly: data.roleCapabilities.isReadOnly,
      activeCompanyId: data.activeCompanyId,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    setError(null);
    setStatusMessage(null);
    setBatchResults(null);
    setBatchBusy(true);
    setActionStatus(createProgressStatus(35, `Processing ${selectedIds.length} client logo(s)...`));
    try {
      const res = await storageService.batchProcessClientLogos(selectedIds);
      setBatchResults(res.results);
      onUpdated(res.bootstrap);
      const msg = `Batch image pipeline finished: ${res.processedCount} processed (WebP/AVIF 160/320/640px + grayscale), ${res.failedCount} skipped.`;
      setStatusMessage(msg);
      setActionStatus(createDoneStatus(msg));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Batch logo processing failed.');
      setError(mapped.reason);
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleSaveClient(targetStatus: ClientShowcaseRecord['status']) {
    if (!selectedClient) return;
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canManage,
      isReadOnly: data.roleCapabilities.isReadOnly,
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: selectedClient.companyId || data.activeCompanyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: true,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    setError(null);
    setStatusMessage(null);
    setBusy(true);
    setActionStatus(createProgressStatus(45, `Saving client "${selectedClient.displayName || 'Record'}"...`));
    try {
      const payload = { ...selectedClient, status: targetStatus };
      const res = await storageService.saveClientShowcase(payload);
      setSelectedClient(res.client);
      onUpdated(res.bootstrap);
      const msg = `Saved "${res.client.displayName}" as ${res.client.status}.`;
      setStatusMessage(msg);
      setActionStatus(createDoneStatus(msg));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to save client showcase record.');
      setError(mapped.reason);
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    } finally {
      setBusy(false);
    }
  }

  async function handleReorder(clientId: string, dir: -1 | 1) {
    const sorted = [...data.clients].sort((a, b) => a.displayOrder - b.displayOrder);
    const idx = sorted.findIndex((c) => c.id === clientId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const temp = sorted[idx];
    sorted[idx] = sorted[swapIdx];
    sorted[swapIdx] = temp;
    const res = await storageService.bulkClientsAction({ reorderIds: sorted.map((c) => c.id) });
    onUpdated(res);
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const bulkRows = lines.map((line) => {
      const [displayName, country, industry, projectType] = line.split(',').map((s) => s.trim());
      return {
        internalAccountName: displayName,
        displayName,
        country: country || 'Bangladesh',
        industry: industry || 'Logistics',
        projectType: projectType || 'Selective Pallet Rack',
      };
    });
    const res = await storageService.bulkClientsAction({ bulkRows });
    onUpdated(res);
    setShowBulkModal(false);
    setBulkText('');
    setStatusMessage(`Imported ${bulkRows.length} client records as Draft (awaiting logo & permission).`);
  }

  const readiness = selectedClient ? evaluateClientReadiness(selectedClient) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            CRM, Website Leads, Quote Tracker &amp; Client Showcase
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Connected sales &amp; marketing hub: strict client logo permission compliance, live website leads, and ERP-driven customer quote tracking.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('clients')}
            className={`px-3 py-1.5 rounded-md font-medium ${tab === 'clients' ? 'bg-[var(--brand-primary)] text-white' : 'border border-[var(--border-subtle)]'}`}
          >
            Clients Showcase ({data.clients.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('leads')}
            className={`px-3 py-1.5 rounded-md font-medium ${tab === 'leads' ? 'bg-[var(--brand-primary)] text-white' : 'border border-[var(--border-subtle)]'}`}
          >
            Website CRM Leads ({data.leads.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('quotes')}
            className={`px-3 py-1.5 rounded-md font-medium ${tab === 'quotes' ? 'bg-[var(--brand-primary)] text-white' : 'border border-[var(--border-subtle)]'}`}
          >
            Quote Tracker ({data.quoteTrackers.length})
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
          {statusMessage}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {error}
        </div>
      )}

      {tab === 'clients' && (
        <div className="space-y-6">
          {/* Marketing Dashboard Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Total Records</div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1">{stats.total}</div>
            </div>
            <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Live Published Logos</div>
              <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">{stats.published}</div>
            </div>
            <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Pending Marketing Review</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">{stats.pending}</div>
            </div>
            <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Expiring &lt; 30 Days</div>
              <div className="text-xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">{stats.expiringSoon}</div>
            </div>
            <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="text-[11px] text-[var(--text-secondary)]">Public Showcase Clicks</div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1">{stats.totalClicks}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Client List */}
            <div className="lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold">ERP Client Accounts</h2>
                {canManage && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowBulkModal(true)}
                      className="px-2.5 py-1 text-xs rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                    >
                      Bulk CSV
                    </button>
                    <button
                      type="button"
                      onClick={startNewClient}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>New Client</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Batch Image Pipeline Toolbar */}
              {canManage && data.clients.length > 0 && (
                <div className="p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.length === data.clients.length
                            ? []
                            : data.clients.map((c) => c.id)
                        )
                      }
                      className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium"
                    >
                      {selectedIds.length === data.clients.length ? 'Clear All' : 'Select All'}
                    </button>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {selectedIds.length} selected
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={batchBusy || selectedIds.length === 0}
                    onClick={handleBatchProcess}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--brand-interactive)] hover:opacity-95 disabled:opacity-40 text-white font-semibold"
                  >
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{batchBusy ? 'Processing...' : 'Batch Process Logos'}</span>
                  </button>
                </div>
              )}

              {batchResults && (
                <div className="p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-1 text-[11px]">
                  <div className="font-semibold text-zinc-700 dark:text-zinc-200">
                    Batch Processing Breakdown
                  </div>
                  {batchResults.map((item) => (
                    <div key={item.clientId} className="flex items-start justify-between gap-2">
                      <span className="truncate font-medium">{item.displayName}</span>
                      {item.ok ? (
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                          WebP/AVIF Ready
                        </span>
                      ) : (
                        <span className="font-mono text-amber-600 dark:text-amber-400 text-right max-w-[230px]">
                          {item.error}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-[var(--border-subtle)] max-h-[540px] overflow-y-auto">
                {[...data.clients]
                  .sort((a, b) => a.displayOrder - b.displayOrder)
                  .map((c) => {
                    const expiring = isPermissionExpiringWithinDays(c, 30);
                    const isChecked = selectedIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className={`py-3 px-2 rounded flex items-center justify-between gap-2 cursor-pointer ${
                          selectedClient?.id === c.id ? 'bg-[#375F9C]/10' : 'hover:bg-[var(--surface-elevated)]'
                        }`}
                        onClick={() => setSelectedClient(c)}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {canManage && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              aria-label={`Select ${c.displayName} for batch processing`}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleBatchSelect(c.id)}
                              className="shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {c.displayName}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-mono uppercase">{c.status}</span>
                              <span>· {c.industry}</span>
                              {c.logoVariants?.webp && (
                                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                  WebP/AVIF
                                </span>
                              )}
                              {c.confidentialNda && <span className="text-red-500 font-semibold">NDA BLOCKED</span>}
                              {expiring && <span className="text-amber-500 font-semibold">Expiring &lt; 30d</span>}
                            </div>
                          </div>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              aria-label="Move client up"
                              onClick={() => handleReorder(c.id, -1)}
                              className="p-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move client down"
                              onClick={() => handleReorder(c.id, 1)}
                              className="p-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Client Website Showcase Editor */}
            <div className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
              {!selectedClient ? (
                <div className="text-xs text-[var(--text-secondary)]">Select or create a client record to configure Website Showcase.</div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                    <div>
                      <h2 className="text-base font-display font-bold">
                        Customer “Website Showcase” Tab
                      </h2>
                      <div className="text-xs text-[var(--text-secondary)] font-mono">
                        Status: {selectedClient.status.toUpperCase()} · Clicks: {selectedClient.clickCount}
                      </div>
                    </div>
                    {canManage && selectedClient.id && selectedClient.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => setTakedownTargetId(selectedClient.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>1-Click Takedown</span>
                      </button>
                    )}
                  </div>

                  {/* Readiness Checklist */}
                  {readiness && (
                    <div
                      className={`p-3 rounded-md border text-xs ${
                        readiness.eligibleToPublish
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        {readiness.eligibleToPublish ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Website Showcase Readiness Passed — Eligible to Publish</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="w-4 h-4" />
                            <span>Blocked from Public Website ({readiness.reasons.length} issue{readiness.reasons.length > 1 ? 's' : ''}):</span>
                          </>
                        )}
                      </div>
                      {!readiness.eligibleToPublish && (
                        <ul className="mt-1 list-disc list-inside space-y-0.5">
                          {readiness.reasons.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Public Display Name *</span>
                      <input
                        disabled={!canManage}
                        value={selectedClient.displayName}
                        onChange={(e) => setSelectedClient({ ...selectedClient, displayName: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Client Website URL</span>
                      <input
                        disabled={!canManage}
                        value={selectedClient.websiteUrl}
                        onChange={(e) => setSelectedClient({ ...selectedClient, websiteUrl: e.target.value })}
                        placeholder="https://"
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Industry</span>
                      <input
                        disabled={!canManage}
                        value={selectedClient.industry}
                        onChange={(e) => setSelectedClient({ ...selectedClient, industry: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Project Type</span>
                      <input
                        disabled={!canManage}
                        value={selectedClient.projectType}
                        onChange={(e) => setSelectedClient({ ...selectedClient, projectType: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Country</span>
                      <input
                        disabled={!canManage}
                        value={selectedClient.country}
                        onChange={(e) => setSelectedClient({ ...selectedClient, country: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">First Project Year</span>
                      <input
                        type="number"
                        disabled={!canManage}
                        value={selectedClient.firstProjectYear}
                        onChange={(e) => setSelectedClient({ ...selectedClient, firstProjectYear: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm font-mono"
                      />
                    </label>
                  </div>

                  {/* Toggles */}
                  <div className="flex flex-wrap gap-4 text-xs pt-1">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={selectedClient.showOnWebsite}
                        onChange={(e) => setSelectedClient({ ...selectedClient, showOnWebsite: e.target.checked })}
                      />
                      <span>Show on Website</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={selectedClient.featured}
                        onChange={(e) => setSelectedClient({ ...selectedClient, featured: e.target.checked })}
                      />
                      <span>Featured on Home Marquee</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-red-600 dark:text-red-400 font-medium">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={selectedClient.confidentialNda}
                        onChange={(e) => setSelectedClient({ ...selectedClient, confidentialNda: e.target.checked })}
                      />
                      <span>Confidential / NDA (Hard Block Public Display)</span>
                    </label>
                  </div>

                  {/* Logo Upload & Validation Box */}
                  <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">Logo Asset (PNG/JPG/WebP/Sanitized SVG · min 200px wide · max 5MB)</span>
                      {canManage && (
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white cursor-pointer font-medium">
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Upload &amp; Validate</span>
                          <input
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.svg"
                            className="hidden"
                            onChange={(e) => {
                              const chosen = e.target.files?.[0] ?? null;
                              e.target.value = '';
                              handleLogoUpload(chosen);
                            }}
                          />
                        </label>
                      )}
                    </div>
                    <ActionStatusNotice
                      status={logoUploadStatus}
                      onCancel={() => logoAbortRef.current?.abort()}
                      onRetry={() => handleLogoUpload(lastLogoFileRef.current)}
                      onDismiss={() => setLogoUploadStatus(createIdleStatus())}
                    />
                    <ActionStatusNotice
                      status={actionStatus}
                      onDismiss={() => setActionStatus(createIdleStatus())}
                    />
                    {selectedClient.logoDataUrl ? (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="p-2 rounded bg-white border border-zinc-200">
                            <img
                              src={
                                previewGrayscale && selectedClient.logoVariants?.grayscaleUrl
                                  ? selectedClient.logoVariants.grayscaleUrl
                                  : selectedClient.logoDataUrl
                              }
                              alt={selectedClient.displayName}
                              className="h-12 max-w-[180px] object-contain"
                            />
                          </div>
                          <div className="text-[11px] font-mono text-[var(--text-secondary)] space-y-0.5">
                            <div>
                              Format: {selectedClient.logoFormat?.toUpperCase()} ({selectedClient.logoWidth}×{selectedClient.logoHeight})
                            </div>
                            <div>SHA-256: {selectedClient.logoSha256?.slice(0, 16)}...</div>
                            {selectedClient.logoContrastWarning && (
                              <div className="text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                <span>{selectedClient.logoContrastWarning}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {selectedClient.logoVariants && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] font-mono">
                            <div className="flex flex-wrap items-center gap-2 text-emerald-700 dark:text-emerald-400">
                              <span>WebP (160/320/640px)</span>
                              <span aria-hidden="true">·</span>
                              <span>AVIF (160/320/640px)</span>
                              {selectedClient.logoVariants.trimmed && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Margins Trimmed</span>
                                </>
                              )}
                              {typeof selectedClient.logoVariants.sharpnessScore === 'number' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Sharpness {selectedClient.logoVariants.sharpnessScore}</span>
                                </>
                              )}
                            </div>
                            {selectedClient.logoVariants.grayscaleUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewGrayscale((g) => !g)}
                                className="px-2 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-zinc-200/60 dark:hover:bg-[var(--surface-elevated)]"
                              >
                                {previewGrayscale ? 'Show Color' : 'Preview Grayscale'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--text-secondary)]">No logo uploaded yet.</div>
                    )}
                  </div>

                  {/* Mandatory Permission Compliance Section */}
                  <div className="p-3.5 rounded border border-[var(--border-subtle)] space-y-3 text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Mandatory Permission Compliance Record
                    </div>
                    <label className="inline-flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={selectedClient.permission.granted}
                        onChange={(e) =>
                          setSelectedClient({
                            ...selectedClient,
                            permission: { ...selectedClient.permission, granted: e.target.checked },
                          })
                        }
                      />
                      <span>Client Permission Granted for Public Logo Display</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)]">Permission Method *</span>
                        <select
                          disabled={!canManage}
                          value={selectedClient.permission.method ?? ''}
                          onChange={(e) =>
                            setSelectedClient({
                              ...selectedClient,
                              permission: {
                                ...selectedClient.permission,
                                method: (e.target.value || null) as ClientPermissionMethod | null,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                        >
                          <option value="">Select method...</option>
                          <option value="signed_form">Signed Release Form</option>
                          <option value="email">Written Email Approval</option>
                          <option value="contract_clause">Contract Clause</option>
                          <option value="verbal_confirmed">Verbal (Logged Confirmation)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)]">Granted By (Client Contact) *</span>
                        <input
                          disabled={!canManage}
                          value={selectedClient.permission.grantedBy}
                          onChange={(e) =>
                            setSelectedClient({
                              ...selectedClient,
                              permission: { ...selectedClient.permission, grantedBy: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)]">Granted Date *</span>
                        <input
                          type="date"
                          disabled={!canManage}
                          value={selectedClient.permission.grantedDate}
                          onChange={(e) =>
                            setSelectedClient({
                              ...selectedClient,
                              permission: { ...selectedClient.permission, grantedDate: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)]">Permission Expiry Date (Optional)</span>
                        <input
                          type="date"
                          disabled={!canManage}
                          value={selectedClient.permission.expiryDate ?? ''}
                          onChange={(e) =>
                            setSelectedClient({
                              ...selectedClient,
                              permission: { ...selectedClient.permission, expiryDate: e.target.value || null },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                        />
                      </label>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveClient('draft')}
                        className="px-4 py-2 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                      >
                        Save as Draft
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveClient('pending_review')}
                        className="px-4 py-2 text-xs font-medium rounded border border-[#375F9C]/40 text-[var(--brand-interactive)] hover:bg-[#375F9C]/10"
                      >
                        Submit for Marketing Review
                      </button>
                      <button
                        type="button"
                        disabled={busy || !readiness?.eligibleToPublish}
                        onClick={() => handleSaveClient('published')}
                        className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-40 text-white"
                      >
                        Publish to Website
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <ClientActivityTimeline
            auditLogs={data.auditLogs}
            selectedClientId={selectedClient?.id ?? null}
            selectedClientName={selectedClient?.displayName ?? null}
          />
        </div>
      )}

      {tab === 'leads' && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--surface-elevated)]/50">
              <tr>
                <th className="py-3 px-4">Lead # &amp; Source</th>
                <th className="py-3 px-4">Contact &amp; Company</th>
                <th className="py-3 px-4">Requirement Summary</th>
                <th className="py-3 px-4">Est. Value</th>
                <th className="py-3 px-4">Stage</th>
                {onSendLeadToDesignStudio && <th className="py-3 px-4 text-right">Design &amp; Release</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.leads.map((lead) => {
                const linkedJob = (data.rackDesignJobs || []).find((j) => j.sourceLeadId === lead.id);
                return (
                <tr key={lead.id}>
                  <td className="py-3 px-4 font-mono">
                    <div className="font-semibold text-[var(--text-primary)]">{lead.leadNumber}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] capitalize">{lead.source.replace(/_/g, ' ')}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold">{lead.companyName || lead.name}</div>
                    <div className="text-[var(--text-secondary)]">{lead.name} · {lead.phone} · {lead.email}</div>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-medium">{lead.productInterest}</div>
                    <div className="text-[var(--text-secondary)] truncate">{lead.configSummary || lead.notes}</div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {lead.estimatedValueBdt ? formatMoneyLocalized(lead.estimatedValueBdt, 'BDT') : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={!canManage}
                      value={lead.status}
                      onChange={async (e) => {
                        const res = await storageService.updateLeadStatus(
                          lead.id,
                          e.target.value as CrmLead['status']
                        );
                        onUpdated(res);
                      }}
                      className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    >
                      <option value="new">New</option>
                      <option value="qualified">Qualified</option>
                      <option value="quoted">Quoted</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                    </select>
                  </td>
                  {onSendLeadToDesignStudio && (
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        data-testid="lead-to-design-btn"
                        onClick={() => onSendLeadToDesignStudio(lead.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-mono text-[11px] font-semibold cursor-pointer ${
                          linkedJob
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                            : 'border-[var(--brand-interactive)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] hover:opacity-90'
                        }`}
                      >
                        <DraftingCompass className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{linkedJob ? linkedJob.jobCode : 'Create Job'}</span>
                      </button>
                    </td>
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'quotes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--surface-elevated)]/50">
                <tr>
                  <th className="py-3 px-4">Quote #</th>
                  <th className="py-3 px-4">Project &amp; Contact</th>
                  <th className="py-3 px-4">Dispatch Est.</th>
                  <th className="py-3 px-4">Public Tracker Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.quoteTrackers.map((q) => (
                  <tr key={q.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-[var(--brand-interactive)]">
                      {q.quoteNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--text-primary)]">{q.projectTitle}</div>
                      <div className="text-[var(--text-secondary)]">{q.customerEmail} · {q.customerPhone}</div>
                    </td>
                    <td className="py-3 px-4 font-mono">{formatDateDDMMYYYY(q.estimatedDispatchDate)}</td>
                    <td className="py-3 px-4">
                      <select
                        disabled={!canManage}
                        value={q.currentStage}
                        onChange={async (e) => {
                          const res = await storageService.saveQuoteTracker({
                            id: q.id,
                            currentStage: e.target.value as QuoteStage,
                          });
                          onUpdated(res);
                        }}
                        className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      >
                        {QUOTE_STAGES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canManage && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await storageService.saveQuoteTracker({
                  ...newQuoteForm,
                  totalAmountBdt: Number(newQuoteForm.totalAmountBdt || 0),
                });
                onUpdated(res);
                setNewQuoteForm({
                  quoteNumber: '',
                  customerName: '',
                  customerEmail: '',
                  customerPhone: '',
                  projectTitle: '',
                  currentStage: 'Received',
                  estimatedDispatchDate: '2026-12-30',
                  totalAmountBdt: '550000',
                });
              }}
              className="lg:col-span-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 text-xs"
            >
              <h2 className="text-sm font-display font-semibold flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Add Trackable Quote</span>
              </h2>
              <input
                required
                placeholder="Quote # (e.g. QT-2026-1095)"
                value={newQuoteForm.quoteNumber}
                onChange={(e) => setNewQuoteForm({ ...newQuoteForm, quoteNumber: e.target.value })}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
              />
              <input
                required
                placeholder="Customer Email"
                value={newQuoteForm.customerEmail}
                onChange={(e) => setNewQuoteForm({ ...newQuoteForm, customerEmail: e.target.value })}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
              <input
                required
                placeholder="Customer Phone"
                value={newQuoteForm.customerPhone}
                onChange={(e) => setNewQuoteForm({ ...newQuoteForm, customerPhone: e.target.value })}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
              <input
                required
                placeholder="Project Title"
                value={newQuoteForm.projectTitle}
                onChange={(e) => setNewQuoteForm({ ...newQuoteForm, projectTitle: e.target.value })}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
              <button type="submit" className="w-full py-2 font-semibold rounded bg-[var(--brand-primary)] text-white">
                Publish to Quote Tracker
              </button>
            </form>
          )}
        </div>
      )}

      {/* 1-Click Takedown Modal */}
      {takedownTargetId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <h2 className="text-base font-display font-bold text-red-600">Confirm 1-Click Logo Takedown</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              This immediately removes the client logo from the public website and records an immutable audit log entry.
            </p>
            <textarea
              rows={3}
              required
              placeholder="Mandatory audit reason (e.g., Client requested removal / NDA update)..."
              value={takedownReason}
              onChange={(e) => setTakedownReason(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTakedownTargetId(null)} className="px-3 py-1.5 text-xs rounded border border-[var(--border-subtle)]">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await storageService.takedownClientLogo(takedownTargetId, takedownReason);
                  onUpdated(res);
                  setTakedownTargetId(null);
                  setTakedownReason('');
                }}
                className="px-4 py-1.5 text-xs font-semibold rounded bg-red-600 text-white"
              >
                Confirm Takedown
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showBulkModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleBulkImport} className="w-full max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Bulk Import Client Records (Draft)</h2>
            <p className="text-xs text-[var(--text-secondary)]">One per line: <code className="font-mono">Display Name, Country, Industry, Project Type</code></p>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Sample Logistics Ltd, Bangladesh, 3PL, Selective Pallet Rack"
              className="w-full px-3 py-2 text-xs font-mono rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowBulkModal(false)} className="px-3 py-1.5 text-xs rounded border border-[var(--border-subtle)]">Cancel</button>
              <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white">Import Drafts</button>
            </div>
          </form>
        </div>
      )}

      <UploadProgressModal
        isOpen={logoModalOpen}
        title="Client Partner Logo Upload"
        subtitle="Sharp Optimization (160/320/640 WebP & AVIF) · Audit Verified"
        filename={lastLogoFileRef.current?.name}
        fileSizeBytes={lastLogoFileRef.current?.size}
        companyId={selectedClient?.companyId || data.activeCompanyId}
        targetRecordLabel={selectedClient?.displayName || 'Client Logo Draft'}
        status={logoUploadStatus}
        onAbort={() => logoAbortRef.current?.abort()}
        onRetry={
          lastLogoFileRef.current
            ? () => void handleLogoUpload(lastLogoFileRef.current)
            : undefined
        }
        onClose={() => setLogoModalOpen(false)}
      />
    </div>
  );
};
