import React, { useRef, useState } from 'react';
import { Download, Eye, FileDown, MessageSquareWarning, Plus, Trash2, Upload, UserCheck, Users } from 'lucide-react';
import { BrochureAsset, ComplaintStatus, CustomerComplaint } from '../../core/types';
import { ErpBootstrapPayload, OrgNodeSummary, storageService } from '../../services/storageService';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  readFileAsDataUrlWithProgress,
  runGuidedUpload,
  UploadValidationRules,
  validateActionExecutionContext,
  validateUploadFile,
} from '../../lib/actionStatus';
import { ActionStatusNotice } from '../ActionStatusNotice';
import { UploadProgressModal } from '../UploadProgressModal';

interface CmsComplaintsAndBrochuresProps {
  data: ErpBootstrapPayload;
  canEdit: boolean;
  onSaved: (payload: ErpBootstrapPayload, message: string) => void;
  onError: (msg: string) => void;
}

export const BrochuresManager: React.FC<CmsComplaintsAndBrochuresProps> = ({
  data,
  canEdit,
  onSaved,
  onError,
}) => {
  const brochures = data.brochures ?? [];
  const [draft, setDraft] = useState<BrochureAsset>(
    brochures[0] ?? {
      id: '',
      code: '',
      titleEn: '',
      titleBn: '',
      category: 'Product Catalog',
      summaryEn: '',
      summaryBn: '',
      technicalSpecsSummary: '',
      version: 'v1.0',
      fileSizeLabel: 'PDF Spec Sheet',
      fileDataUrl: null,
      fileName: null,
      downloadCount: 0,
      publishedToWeb: true,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [saveStatus, setSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const [brochureModalOpen, setBrochureModalOpen] = useState(false);
  const lastPdfRef = useRef<File | null>(null);
  const pdfAbortRef = useRef<AbortController | null>(null);

  const PDF_RULES: UploadValidationRules = {
    allowedExtensions: ['.pdf'],
    allowedMimePrefixesOrExact: ['application/pdf'],
    maxBytes: 4 * 1024 * 1024,
    minBytes: 1,
    label: 'Brochure PDF',
  };

  async function processBrochureFile(file: File | null) {
    lastPdfRef.current = file;
    setBrochureModalOpen(true);
    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;

    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canEdit,
      permissionReason: 'Website CMS permission is required to attach brochure PDFs.',
      activeCompanyId: storageService.getActiveCompanyContext().companyId,
    });
    if (!ctxCheck.ok) {
      setUploadStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      onError(ctxCheck.reason!);
      return;
    }

    const fileCheck = validateUploadFile(file, PDF_RULES);
    if (!fileCheck.ok || !file) {
      setUploadStatus(createFailedStatus(fileCheck.reason!, fileCheck.code, false));
      onError(fileCheck.reason!);
      return;
    }

    setUploadStatus(createProgressStatus(12, `Reading ${file.name}...`));
    try {
      const dataUrl = await readFileAsDataUrlWithProgress(
        file,
        (pct) =>
          setUploadStatus(createProgressStatus(15 + Math.round(pct * 0.8), `Preparing ${file.name} (${pct}%)...`)),
        controller.signal
      );
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      setDraft((prev) => ({
        ...prev,
        fileName: file.name,
        fileDataUrl: dataUrl,
        fileSizeLabel: sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB PDF` : `${sizeKb} KB PDF`,
      }));
      setUploadStatus(createDoneStatus(`${file.name} validated and staged for brochure save.`));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to read PDF file.');
      setUploadStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      onError(mapped.reason);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.currentTarget.value = '';
    processBrochureFile(file);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canEdit,
      permissionReason: 'Website CMS permission is required to publish brochures.',
      activeCompanyId: storageService.getActiveCompanyContext().companyId,
    });
    if (!ctxCheck.ok) {
      setSaveStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      onError(ctxCheck.reason!);
      return;
    }
    if (!draft.titleEn.trim() || !draft.code.trim()) {
      setSaveStatus(createFailedStatus('Document Code and English Title are required.', 'VALIDATION_ERROR', false));
      return;
    }

    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;
    setSaving(true);
    setBrochureModalOpen(true);
    setSaveStatus(createProgressStatus(18, 'Validating brochure & company binding...'));
    try {
      const updated = await storageService.saveBrochureAsset(draft, {
        onProgress: (pct) =>
          setSaveStatus(createProgressStatus(25 + Math.round(pct * 0.7), `Uploading brochure asset (${pct}%)...`)),
        signal: controller.signal,
      });
      setSaveStatus(createDoneStatus(`Saved brochure asset "${draft.titleEn}".`));
      onSaved(updated, `Saved brochure asset "${draft.titleEn}".`);
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to save brochure asset.');
      setSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      onError(mapped.reason);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <FileDown className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Published Brochures ({brochures.length})</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setDraft({
                  id: '',
                  code: `MM-DOC-${String(brochures.length + 1).padStart(2, '0')}`,
                  titleEn: '',
                  titleBn: '',
                  category: 'Product Catalog',
                  summaryEn: '',
                  summaryBn: '',
                  technicalSpecsSummary: '',
                  version: 'v1.0',
                  fileSizeLabel: 'Auto-Generated PDF',
                  fileDataUrl: null,
                  fileName: null,
                  downloadCount: 0,
                  publishedToWeb: true,
                  createdAt: '',
                  updatedAt: '',
                  syncStatus: 'synced',
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Brochure</span>
            </button>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
          {brochures.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setDraft(b)}
              className={`w-full text-left py-3 px-2 rounded flex items-center justify-between gap-3 transition-colors ${
                draft.id === b.id
                  ? 'bg-[#375F9C]/10 text-[var(--brand-interactive)] font-semibold'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
              }`}
            >
              <div className="min-w-0">
                <div className="font-mono text-[11px] text-zinc-500">
                  {b.code} · {b.version}
                </div>
                <div className="truncate">{b.titleEn}</div>
                <div className="text-[11px] text-zinc-500">
                  {b.category} · {b.publishedToWeb ? 'Live' : 'Hidden'}
                </div>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>{b.downloadCount}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="text-sm font-display font-semibold">
          {draft.id ? `Editing Brochure: ${draft.code}` : 'Create New Downloadable Brochure'}
        </div>

        <form onSubmit={save} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500">Document Code</span>
              <input
                required
                disabled={!canEdit}
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Category</span>
              <select
                disabled={!canEdit}
                value={draft.category}
                onChange={(e) =>
                  setDraft({ ...draft, category: e.target.value as BrochureAsset['category'] })
                }
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                <option value="Corporate Profile">Corporate Profile</option>
                <option value="Product Catalog">Product Catalog</option>
                <option value="Engineering Spec">Engineering Spec</option>
                <option value="Safety & QC">Safety &amp; QC</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Version</span>
              <input
                disabled={!canEdit}
                value={draft.version}
                onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500">Title (EN)</span>
              <input
                required
                disabled={!canEdit}
                value={draft.titleEn}
                onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Title (BN)</span>
              <input
                disabled={!canEdit}
                value={draft.titleBn}
                onChange={(e) => setDraft({ ...draft, titleBn: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-zinc-500">Summary (EN)</span>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draft.summaryEn}
                onChange={(e) => setDraft({ ...draft, summaryEn: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-zinc-500">Summary (BN)</span>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draft.summaryBn}
                onChange={(e) => setDraft({ ...draft, summaryBn: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-zinc-500">Technical Specifications Summary (EN 15512 / Steel Gauge / DFT Notes)</span>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={draft.technicalSpecsSummary || ''}
              onChange={(e) => setDraft({ ...draft, technicalSpecsSummary: e.target.value })}
              placeholder="e.g., Q355B upright 90×70mm, beam load 1,500–4,000 kg/level, 70-micron powder coat"
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>

          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Attach Custom PDF (optional — otherwise live spec PDF is generated automatically)
              </span>
              {draft.fileName && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, fileName: null, fileDataUrl: null })}
                  className="text-red-600 hover:underline"
                >
                  Clear File
                </button>
              )}
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 cursor-pointer">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{draft.fileName ? `Attached: ${draft.fileName}` : 'Upload PDF Brochure (Max 4 MB)'}</span>
              <input type="file" accept=".pdf,application/pdf" disabled={!canEdit} onChange={handleFileChange} className="sr-only" />
            </label>
            <ActionStatusNotice
              status={uploadStatus}
              onCancel={() => pdfAbortRef.current?.abort()}
              onRetry={() => processBrochureFile(lastPdfRef.current)}
              onDismiss={() => setUploadStatus(createIdleStatus())}
            />
          </div>

          <ActionStatusNotice
            status={saveStatus}
            onCancel={() => pdfAbortRef.current?.abort()}
            onDismiss={() => setSaveStatus(createIdleStatus())}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.publishedToWeb}
                onChange={(e) => setDraft({ ...draft, publishedToWeb: e.target.checked })}
              />
              <span>Published on /brochures</span>
            </label>
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                {draft.id &&
                  (confirmDeleteId === draft.id ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const updated = await storageService.deleteBrochureAsset(draft.id);
                            setConfirmDeleteId(null);
                            const remaining = updated.brochures || [];
                            if (remaining[0]) setDraft(remaining[0]);
                            onSaved(updated, `Removed brochure "${draft.code}".`);
                          } catch (err) {
                            onError((err as Error).message);
                          }
                        }}
                        className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(draft.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded border border-rose-500/40 text-rose-600 hover:bg-rose-500/10 font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  ))}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  {saving ? 'Saving...' : 'Save Brochure Asset'}
                </button>
              </div>
            )}
          </div>
        </form>
      </section>

      <UploadProgressModal
        isOpen={brochureModalOpen}
        title="Brochure PDF Upload & Publishing"
        subtitle="Public Download Center · Active Company & Audit Bound"
        filename={lastPdfRef.current?.name || draft.fileName || `${draft.code || 'brochure'}.pdf`}
        fileSizeBytes={lastPdfRef.current?.size}
        companyId={data.activeCompanyId}
        targetRecordLabel={draft.code || draft.titleEn || null}
        status={saveStatus.status !== 'idle' ? saveStatus : uploadStatus}
        onAbort={() => pdfAbortRef.current?.abort()}
        onRetry={
          lastPdfRef.current
            ? () => void processBrochureFile(lastPdfRef.current)
            : undefined
        }
        onClose={() => setBrochureModalOpen(false)}
      />
    </div>
  );
};

export const ComplaintsManager: React.FC<CmsComplaintsAndBrochuresProps> = ({
  data,
  canEdit,
  onSaved,
  onError,
}) => {
  const complaints = data.customerComplaints ?? [];
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'resolved'>('all');
  const [selected, setSelected] = useState<CustomerComplaint | null>(complaints[0] ?? null);
  const [status, setStatus] = useState<ComplaintStatus>(complaints[0]?.status ?? 'open');
  const [department, setDepartment] = useState(complaints[0]?.assignedDepartment ?? 'Quality Control (QC/QA)');
  const [resolutionNote, setResolutionNote] = useState(complaints[0]?.resolutionNote ?? '');
  const [saving, setSaving] = useState(false);

  const canResolve =
    canEdit ||
    data.roleCapabilities.canManageClientShowcase ||
    data.viewer.departmentId === 'dept-qc' ||
    data.viewer.role === 'MD' ||
    data.viewer.role === 'IT_ADMIN';

  const visibleList = complaints.filter((c) => {
    if (filterStatus === 'active') return c.status !== 'resolved' && c.status !== 'closed';
    if (filterStatus === 'resolved') return c.status === 'resolved' || c.status === 'closed';
    return true;
  });

  function selectTicket(c: CustomerComplaint) {
    setSelected(c);
    setStatus(c.status);
    setDepartment(c.assignedDepartment);
    setResolutionNote(c.resolutionNote);
  }

  async function saveResolution(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !canResolve) return;
    setSaving(true);
    try {
      const updated = await storageService.updateComplaintTicket(selected.id, {
        status,
        assignedDepartment: department,
        resolutionNote,
      });
      const refreshed = (updated.customerComplaints ?? []).find((c) => c.id === selected.id) ?? selected;
      selectTicket(refreshed);
      onSaved(updated, `Updated ticket ${selected.ticketNumber} to "${status}".`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <MessageSquareWarning className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>Customer Complaints ({complaints.length})</span>
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            {(['all', 'active', 'resolved'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`px-2 py-1 rounded border capitalize ${
                  filterStatus === tab
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white font-semibold'
                    : 'border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[420px] overflow-y-auto text-xs">
          {visibleList.length === 0 ? (
            <div className="py-6 text-center text-zinc-500">No complaints match this filter.</div>
          ) : (
            visibleList.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectTicket(c)}
                className={`w-full text-left py-3 px-2 rounded flex items-start justify-between gap-3 transition-colors ${
                  selected?.id === c.id
                    ? 'bg-[#375F9C]/10'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-mono text-[11px] font-semibold text-[var(--brand-interactive)]">
                    {c.ticketNumber} · {c.severity.toUpperCase()}
                  </div>
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{c.subject}</div>
                  <div className="text-zinc-500 truncate">
                    {c.customerName} ({c.companyName || 'Direct'})
                  </div>
                </div>
                <span className="font-mono text-[11px] capitalize shrink-0 text-zinc-600 dark:text-zinc-300">
                  {c.status.replace(/_/g, ' ')}
                </span>
              </button>
            ))
          )}
        </div>
      </section>

      <section className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        {selected ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <div className="font-mono text-xs font-semibold text-[var(--brand-interactive)]">
                  {selected.ticketNumber} · Ref: {selected.orderOrQuoteRef || 'N/A'}
                </div>
                <h2 className="text-base font-display font-bold mt-0.5">{selected.subject}</h2>
                <div className="text-xs text-zinc-500 mt-0.5">
                  {selected.customerName} · {selected.companyName} · {selected.phone} · {selected.email}
                </div>
              </div>
              <div className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-300">
                Severity: {selected.severity}
              </div>
            </div>

            <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-xs whitespace-pre-line">
              {selected.description}
            </div>

            <form onSubmit={saveResolution} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500">Ticket Status</span>
                  <select
                    disabled={!canResolve}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  >
                    <option value="open">Open</option>
                    <option value="investigating">Investigating</option>
                    <option value="action_in_progress">Action In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Assigned Department</span>
                  <input
                    disabled={!canResolve}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-zinc-500">Customer-Visible Resolution Note (Shown on /complaints Lookup)</span>
                <textarea
                  rows={3}
                  disabled={!canResolve}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>

              {canResolve && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  {saving ? 'Updating Ticket...' : 'Update Complaint Ticket'}
                </button>
              )}
            </form>
          </>
        ) : (
          <div className="text-xs text-zinc-500 py-8 text-center">Select a complaint ticket to review and resolve.</div>
        )}
      </section>
    </div>
  );
};

export const LeadershipSpotlightManager: React.FC<CmsComplaintsAndBrochuresProps> = ({
  data,
  canEdit,
  onSaved,
  onError,
}) => {
  const leaders = data.orgNodes.filter((n) => !n.isVacant);
  const [selectedId, setSelectedId] = useState<string>(leaders[0]?.id || '');
  const activeNode: OrgNodeSummary | undefined =
    leaders.find((l) => l.id === selectedId) || leaders[0];

  const [formState, setFormState] = useState<{
    employeeId: string;
    positionTitleEn: string;
    positionTitleBn: string;
    credentials: string;
    bioEn: string;
    bioBn: string;
    leadershipOrder: number;
    showOnWebsite: boolean;
  }>({
    employeeId: activeNode?.id || '',
    positionTitleEn: activeNode?.positionTitleEn || '',
    positionTitleBn: activeNode?.positionTitleBn || '',
    credentials: activeNode?.credentials || '',
    bioEn: activeNode?.bioEn || '',
    bioBn: activeNode?.bioBn || '',
    leadershipOrder: activeNode?.leadershipOrder ?? 10,
    showOnWebsite: Boolean(activeNode?.showOnWebsite),
  });

  const [profileSaveStatus, setProfileSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const [photoStatus, setPhotoStatus] = useState<ActionStatusState>(createIdleStatus());
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const photoFileRef = useRef<File | null>(null);
  const photoAbortRef = useRef<AbortController | null>(null);

  function selectLeaderForEdit(node: OrgNodeSummary) {
    setSelectedId(node.id);
    setFormState({
      employeeId: node.id,
      positionTitleEn: node.positionTitleEn,
      positionTitleBn: node.positionTitleBn || '',
      credentials: node.credentials || '',
      bioEn: node.bioEn || '',
      bioBn: node.bioBn || '',
      leadershipOrder: node.leadershipOrder ?? 10,
      showOnWebsite: Boolean(node.showOnWebsite),
    });
    setProfileSaveStatus(createIdleStatus());
    setPhotoStatus(createIdleStatus());
  }

  async function toggleNode(empId: string, nextVal: boolean, name: string) {
    try {
      const updated = await storageService.toggleWebsiteVisibility(empId, nextVal);
      if (formState.employeeId === empId) {
        setFormState((prev) => ({ ...prev, showOnWebsite: nextVal }));
      }
      onSaved(updated, `${name} is now ${nextVal ? 'visible' : 'hidden'} on public Leadership & Team pages.`);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function handleLeaderPhotoUpload(file: File | null) {
    if (!activeNode) return;
    photoFileRef.current = file;
    setPhotoModalOpen(true);
    photoAbortRef.current?.abort();
    const controller = new AbortController();
    photoAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp'],
      maxBytes: 4 * 1024 * 1024,
      minBytes: 1,
      label: 'Corporate Leadership Portrait',
    };

    await runGuidedUpload({
      file,
      rules,
      context: {
        authenticated: true,
        hasPermission: canEdit,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Website CMS permission is required to upload leadership team portraits.',
        activeCompanyId: data.activeCompanyId,
      },
      signal: controller.signal,
      onStatus: setPhotoStatus,
      transfer: async (dataUrl, reportPct) => {
        const res = await storageService.uploadMediaAsset(
          {
            targetType: 'team_photo',
            targetId: activeNode.id,
            companyId: data.activeCompanyId,
            base64Data: dataUrl,
            filename: file?.name || `${activeNode.id}-portrait.png`,
          },
          { onProgress: reportPct, signal: controller.signal }
        );
        onSaved(res.bootstrap, `Updated formal corporate portrait for ${activeNode.nameEn}.`);
        return res;
      },
    });
  }

  async function handleSaveLeaderProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !formState.employeeId) {
      setProfileSaveStatus(createFailedStatus('Website CMS permission required to update leadership profiles.', 'FORBIDDEN', false));
      return;
    }
    setProfileSaveStatus(createProgressStatus(35, 'Saving formal corporate leadership profile...'));
    try {
      const updated = await storageService.saveLeadershipProfile(formState);
      onSaved(updated, `Saved formal corporate leadership profile for ${activeNode?.nameEn || formState.employeeId}.`);
      setProfileSaveStatus(createDoneStatus('Formal corporate leadership profile synced to /leadership & /team.'));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to save leadership profile.');
      setProfileSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Users className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Formal Corporate Leadership Team Profiles ({leaders.length})</span>
        </div>
        <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          Controls /leadership &amp; /team directory + corporate bio cards
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-2 max-h-96 overflow-y-auto pr-1">
          {leaders.map((node) => {
            const isSelected = activeNode?.id === node.id;
            return (
              <div
                key={node.id}
                className={`p-2.5 rounded border flex items-center justify-between gap-2.5 transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectLeaderForEdit(node)}
                  className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                >
                  <div className="w-9 h-9 rounded-md overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-zinc-200 dark:bg-zinc-800 shrink-0 flex items-center justify-center font-mono font-bold text-[11px]">
                    {node.photoDataUrl ? (
                      <img
                        src={node.photoDataUrl}
                        alt={node.nameEn}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      node.nameEn
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join('')
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {node.nameEn}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">{node.positionTitleEn}</div>
                  </div>
                </button>
                <label
                  title="Visible on Website"
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-500 shrink-0 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={Boolean(node.showOnWebsite)}
                    onChange={(e) => toggleNode(node.id, e.target.checked, node.nameEn)}
                  />
                  <span>Web</span>
                </label>
              </div>
            );
          })}
        </div>

        {/* Right Formal Corporate Profile Editor */}
        {activeNode && (
          <form
            onSubmit={handleSaveLeaderProfile}
            className="lg:col-span-7 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-14 rounded border border-zinc-300 dark:border-zinc-700 overflow-hidden bg-[var(--surface-card)] flex items-center justify-center shrink-0">
                  {activeNode.photoDataUrl ? (
                    <img
                      src={activeNode.photoDataUrl}
                      alt={activeNode.nameEn}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <UserCheck className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <div className="font-display font-bold text-sm">{activeNode.nameEn}</div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    {data.departments.find((d) => d.id === activeNode.departmentId)?.nameEn || 'Executive'} · {activeNode.role}
                  </div>
                </div>
              </div>

              {canEdit && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload Corporate Portrait</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    data-testid="leader-portrait-upload-input"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = '';
                      handleLeaderPhotoUpload(f);
                    }}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <ActionStatusNotice
              status={photoStatus}
              onCancel={() => photoAbortRef.current?.abort()}
              onRetry={() => handleLeaderPhotoUpload(photoFileRef.current)}
              onDismiss={() => setPhotoStatus(createIdleStatus())}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-zinc-500">Corporate Designation (EN)</span>
                <input
                  disabled={!canEdit}
                  value={formState.positionTitleEn}
                  onChange={(e) => setFormState({ ...formState, positionTitleEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Corporate Designation (BN)</span>
                <input
                  disabled={!canEdit}
                  value={formState.positionTitleBn}
                  onChange={(e) => setFormState({ ...formState, positionTitleBn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Academic / Engineering Credentials</span>
                <input
                  disabled={!canEdit}
                  data-testid="leader-credentials-input"
                  value={formState.credentials}
                  onChange={(e) => setFormState({ ...formState, credentials: e.target.value })}
                  placeholder="e.g., B.Sc. Mechanical Eng (BUET) · 14 Yrs Industrial Racking"
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Corporate Display Order</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  disabled={!canEdit}
                  value={formState.leadershipOrder}
                  onChange={(e) => setFormState({ ...formState, leadershipOrder: Number(e.target.value || 10) })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-zinc-500">Formal Corporate Executive Bio (EN)</span>
              <textarea
                rows={2}
                disabled={!canEdit}
                data-testid="leader-bio-en-input"
                value={formState.bioEn}
                onChange={(e) => setFormState({ ...formState, bioEn: e.target.value })}
                placeholder="Leads Gazipur CNC roll forming, EN 15512 structural validation, and multi-tier racking turnkeys..."
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-zinc-500">Formal Corporate Executive Bio (BN)</span>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={formState.bioBn}
                onChange={(e) => setFormState({ ...formState, bioBn: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>

            <ActionStatusNotice
              status={profileSaveStatus}
              onDismiss={() => setProfileSaveStatus(createIdleStatus())}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={formState.showOnWebsite}
                  onChange={(e) => setFormState({ ...formState, showOnWebsite: e.target.checked })}
                />
                <span>Publish on Public /leadership &amp; /team</span>
              </label>
              {canEdit && (
                <button
                  type="submit"
                  data-testid="save-leadership-profile-btn"
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  Save Corporate Profile
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      <UploadProgressModal
        isOpen={photoModalOpen}
        title="Leadership Corporate Portrait Upload"
        subtitle="Public Leadership & Team Directory · Company & Audit Bound"
        filename={photoFileRef.current?.name}
        fileSizeBytes={photoFileRef.current?.size}
        companyId={data.activeCompanyId}
        targetRecordLabel={activeNode?.nameEn || 'Leadership Team'}
        status={photoStatus}
        onAbort={() => photoAbortRef.current?.abort()}
        onRetry={photoFileRef.current ? () => void handleLeaderPhotoUpload(photoFileRef.current) : undefined}
        onClose={() => setPhotoModalOpen(false)}
      />
    </section>
  );
};
