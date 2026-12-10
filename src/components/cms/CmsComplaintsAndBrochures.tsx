import React, { useRef, useState } from 'react';
import { Download, Eye, FileDown, MessageSquareWarning, Plus, Upload, Users } from 'lucide-react';
import { BrochureAsset, ComplaintStatus, CustomerComplaint } from '../../core/types';
import { ErpBootstrapPayload, storageService } from '../../services/storageService';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  readFileAsDataUrlWithProgress,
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
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
              >
                {saving ? 'Saving...' : 'Save Brochure Asset'}
              </button>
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

  async function toggleNode(empId: string, nextVal: boolean, name: string) {
    try {
      const updated = await storageService.toggleWebsiteVisibility(empId, nextVal);
      onSaved(updated, `${name} is now ${nextVal ? 'visible' : 'hidden'} on public Leadership & Team pages.`);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Users className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Leadership &amp; Team Public Visibility Control ({leaders.length})</span>
        </div>
        <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          Controls /leadership &amp; /team directory
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs max-h-72 overflow-y-auto pr-1">
        {leaders.map((node) => (
          <label
            key={node.id}
            className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{node.nameEn}</div>
              <div className="text-[11px] text-zinc-500 truncate">{node.positionTitleEn}</div>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={Boolean(node.showOnWebsite)}
              onChange={(e) => toggleNode(node.id, e.target.checked, node.nameEn)}
            />
          </label>
        ))}
      </div>
    </section>
  );
};
