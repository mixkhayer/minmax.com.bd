import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  CheckSquare,
  Download,
  DraftingCompass,
  ExternalLink,
  Factory,
  FileText,
  Plus,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  Language,
  ModuleId,
  QcInspectionStage,
  QcResultStatus,
  QualityInspectionRecord,
  ThemeMode,
} from '../core/types';
import { AnimatedCounter } from './AnimatedCounter';
import { formatDateDDMMYYYY } from '../core/locale';
import {
  QC_MAX_COATING_MICRONS,
  QC_MIN_COATING_MICRONS,
  buildQcStageBreakdown,
  computeQualitySummary,
  evaluateBeamDeflectionLimit,
  evaluateCoatingDftSpec,
  suggestAutoQcVerdict,
} from '../core/qualityLogic';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  runGuidedUpload,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { UploadProgressModal } from './UploadProgressModal';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface QualityControlViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onNavigate?: (mod: ModuleId) => void;
}

const QC_STAGES: QcInspectionStage[] = [
  'Incoming Steel',
  'Roll Forming & Punch',
  'Welding & Fabrication',
  'Powder Coating DFT',
  'Load & Deflection Test',
  'Final Release',
];

const RESULT_CLASS: Record<QcResultStatus, string> = {
  pass: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  capa_closed: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  conditional: 'text-amber-600 dark:text-amber-400 font-semibold',
  fail: 'text-rose-600 dark:text-rose-400 font-semibold',
  ncr_open: 'text-rose-600 dark:text-rose-400 font-semibold',
};

const QC_EVIDENCE_RULES = {
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'],
  allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
  maxBytes: 4 * 1024 * 1024,
  label: 'QC lab photo or PDF report',
};

export const QualityControlView: React.FC<QualityControlViewProps> = ({
  data,
  theme = 'light',
  onUpdated,
  onNavigate,
}) => {
  const canManageQc =
    !data.roleCapabilities.isReadOnly &&
    (data.viewer.role === 'MD' ||
      data.viewer.role === 'DIRECTOR' ||
      data.viewer.role === 'IT_ADMIN' ||
      data.viewer.departmentId === 'dept-qc' ||
      data.viewer.departmentId === 'dept-prod' ||
      data.roleCapabilities.canManageWebsiteCms);

  const inspections = data.qualityInspections || [];
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | QcInspectionStage>('all');
  const [resultFilter, setResultFilter] = useState<'all' | QcResultStatus>('all');
  const [actionStatus, setActionStatus] = useState<ActionStatusState>(createIdleStatus());
  const [uploadStatus, setUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [selectedRecord, setSelectedRecord] = useState<QualityInspectionRecord | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<QualityInspectionRecord | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastUploadFileRef = useRef<{ file: File; targetId: string } | null>(null);

  const [draft, setDraft] = useState({
    workOrderId: '' as string,
    workOrderNo: '',
    complaintId: '' as string,
    componentSku: 'MM-UP-9070',
    batchNo: 'HB-2026-881',
    stage: 'Powder Coating DFT' as QcInspectionStage,
    coatingMicronAvg: '74',
    deflectionMm: '6.8',
    loadTestedKg: '2200',
    result: 'pass' as QcResultStatus,
    ncrSummary: '',
    capaAction: '',
    publishSummaryToWeb: false,
  });

  const summary = useMemo(() => computeQualitySummary(inspections), [inspections]);
  const stageBreakdown = useMemo(() => buildQcStageBreakdown(inspections), [inspections]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((rec) => {
      if (stageFilter !== 'all' && rec.stage !== stageFilter) return false;
      if (resultFilter !== 'all' && rec.result !== resultFilter) return false;
      if (!q) return true;
      return (
        rec.inspectionNo.toLowerCase().includes(q) ||
        rec.componentSku.toLowerCase().includes(q) ||
        rec.batchNo.toLowerCase().includes(q) ||
        rec.workOrderNo.toLowerCase().includes(q) ||
        rec.inspectorName.toLowerCase().includes(q)
      );
    });
  }, [inspections, stageFilter, resultFilter, search]);

  function openNewInspection() {
    setEditingRecord(null);
    const firstOrder = data.productionOrders[0];
    setDraft({
      workOrderId: firstOrder?.id || '',
      workOrderNo: firstOrder?.workOrderNo || '',
      complaintId: '',
      componentSku: firstOrder?.componentSku || 'MM-UP-9070',
      batchNo: `HB-2026-${800 + inspections.length + 1}`,
      stage: 'Powder Coating DFT',
      coatingMicronAvg: '75',
      deflectionMm: '6.4',
      loadTestedKg: '2200',
      result: 'pass',
      ncrSummary: '',
      capaAction: '',
      publishSummaryToWeb: false,
    });
    setShowModal(true);
  }

  function openEditInspection(rec: QualityInspectionRecord) {
    setEditingRecord(rec);
    setDraft({
      workOrderId: rec.workOrderId || '',
      workOrderNo: rec.workOrderNo || '',
      complaintId: rec.complaintId || '',
      componentSku: rec.componentSku,
      batchNo: rec.batchNo,
      stage: rec.stage,
      coatingMicronAvg: rec.coatingMicronAvg !== null ? String(rec.coatingMicronAvg) : '',
      deflectionMm: rec.deflectionMm !== null ? String(rec.deflectionMm) : '',
      loadTestedKg: rec.loadTestedKg !== null ? String(rec.loadTestedKg) : '',
      result: rec.result,
      ncrSummary: rec.ncrSummary || '',
      capaAction: rec.capaAction || '',
      publishSummaryToWeb: rec.publishSummaryToWeb,
    });
    setShowModal(true);
  }

  async function handleSaveInspection(e: React.FormEvent) {
    e.preventDefault();
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canManageQc,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Quality Control, Production, or Admin role required to log inspections.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: editingRecord?.companyId ?? data.activeCompanyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    setActionStatus(createProgressStatus(35, 'Validating DFT microns, deflection & batch SKU...'));
    try {
      const dftNum = draft.coatingMicronAvg.trim() ? Number(draft.coatingMicronAvg) : null;
      const deflNum = draft.deflectionMm.trim() ? Number(draft.deflectionMm) : null;
      const loadNum = draft.loadTestedKg.trim() ? Number(draft.loadTestedKg) : null;
      setActionStatus(createProgressStatus(70, 'Saving QC record & syncing NCR triggers...'));
      const res = await storageService.saveQualityInspection({
        id: editingRecord?.id,
        companyId: editingRecord?.companyId ?? data.activeCompanyId,
        workOrderId: draft.workOrderId || null,
        workOrderNo: draft.workOrderNo || 'N/A',
        complaintId: draft.complaintId || null,
        componentSku: draft.componentSku,
        batchNo: draft.batchNo,
        stage: draft.stage,
        coatingMicronAvg: dftNum,
        deflectionMm: deflNum,
        loadTestedKg: loadNum,
        result: draft.result,
        ncrSummary: draft.ncrSummary,
        capaAction: draft.capaAction,
        publishSummaryToWeb: draft.publishSummaryToWeb,
      });
      onUpdated(res.bootstrap);
      if (selectedRecord?.id === res.inspection.id) {
        setSelectedRecord(res.inspection);
      }
      setShowModal(false);
      setActionStatus(createDoneStatus(`Saved QC inspection ${res.inspection.inspectionNo}.`));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not save QC inspection.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function handlePublishCert(rec: QualityInspectionRecord) {
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canManageQc,
      isReadOnly: data.roleCapabilities.isReadOnly,
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: rec.companyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }
    setActionStatus(createProgressStatus(40, `Publishing ${rec.inspectionNo} certificate to /quality...`));
    try {
      const res = await storageService.publishQcCertificate(rec.id);
      onUpdated(res.bootstrap);
      setActionStatus(createDoneStatus(`Published ${rec.inspectionNo} verification certificate to /quality.`));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to publish QC certificate.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function uploadQcEvidence(file: File | null, target: QualityInspectionRecord) {
    setUploadModalOpen(true);
    if (!file) {
      setUploadStatus(createFailedStatus('No evidence file selected.', 'NO_FILE', false));
      return;
    }
    lastUploadFileRef.current = { file, targetId: target.id };
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const outcome = await runGuidedUpload({
      file,
      rules: QC_EVIDENCE_RULES,
      context: {
        authenticated: Boolean(data.viewer?.id),
        hasPermission: canManageQc,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Quality Control, Production, or Admin permission required to upload QC evidence.',
        activeCompanyId: data.activeCompanyId,
        targetCompanyId: target.companyId,
        consolidatedMode: data.consolidatedMode,
        allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
        requireRecordId: true,
        recordId: target.id,
      },
      signal: controller.signal,
      onStatus: setUploadStatus,
      transfer: (dataUrl, reportPct) =>
        storageService.uploadMediaAsset(
          {
            targetType: 'qc_attachment',
            targetId: target.id,
            companyId: target.companyId,
            base64Data: dataUrl,
            filename: file.name,
          },
          { onProgress: reportPct, signal: controller.signal }
        ),
    });

    if (outcome.ok && outcome.data) {
      onUpdated(outcome.data.bootstrap);
      const updatedRec = (outcome.data.bootstrap.qualityInspections || []).find((q) => q.id === target.id);
      if (updatedRec) setSelectedRecord(updatedRec);
    }
  }

  function exportCsv() {
    const headers = ['InspectionNo', 'Company', 'WorkOrder', 'SKU', 'Batch', 'Stage', 'DFT_um', 'Deflection_mm', 'Result', 'Inspector'];
    const rows = filtered.map((r) => [
      r.inspectionNo,
      r.companyId,
      r.workOrderNo,
      r.componentSku,
      r.batchNo,
      `"${r.stage}"`,
      r.coatingMicronAvg ?? '',
      r.deflectionMm ?? '',
      r.result,
      `"${r.inspectorName}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minmax-qc-inspections-${data.activeCompanyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const dftPreview = evaluateCoatingDftSpec(draft.coatingMicronAvg.trim() ? Number(draft.coatingMicronAvg) : null);
  const deflPreview = evaluateBeamDeflectionLimit(draft.deflectionMm.trim() ? Number(draft.deflectionMm) : null);
  const isDark = theme === 'dark';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Quality Control (QC/QA) · Gazipur ISO 9001:2015</span>
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Batch inspection log for incoming steel, CNC punching, 7-tank powder coating ({QC_MIN_COATING_MICRONS}–{QC_MAX_COATING_MICRONS} µm), EN 15512 beam deflection, NCR/CAPA closure &amp; public QC certificate publishing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data.roleCapabilities.canExportData && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export QC CSV</span>
            </button>
          )}
          {canManageQc && (
            <button
              type="button"
              data-testid="qc-new-inspection-btn"
              onClick={openNewInspection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log QC Inspection</span>
            </button>
          )}
        </div>
      </div>

      <ActionStatusNotice status={actionStatus} onDismiss={() => setActionStatus(createIdleStatus())} />

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">First-Pass Yield</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            <AnimatedCounter value={summary.firstPassYieldPct} suffix="%" />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {summary.totalInspections} inspections logged
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Avg Coating Thickness</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
            {summary.coatingAvgMicrons !== null ? (
              <AnimatedCounter value={summary.coatingAvgMicrons} suffix=" µm" />
            ) : (
              'N/A'
            )}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Target {QC_MIN_COATING_MICRONS}–{QC_MAX_COATING_MICRONS} µm ({summary.coatingSpecPassPct}% in spec)
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Open NCRs</div>
          <div
            className={`mt-1 text-2xl font-mono font-bold tabular-nums ${
              summary.openNcrCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <AnimatedCounter value={summary.openNcrCount} />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">Requires CAPA containment</div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">CAPA Closed</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            <AnimatedCounter value={summary.capaClosedCount} />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">Root-cause verified</div>
        </div>
      </div>

      {/* Stage Yield Chart */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
        <div className="text-sm font-display font-bold">Inspection Yield by Manufacturing Gate</div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height={224}>
            <BarChart data={stageBreakdown} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e2e8f0'} />
              <XAxis dataKey="stage" tick={{ fontSize: 10, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#18181b' : '#ffffff',
                  borderColor: isDark ? '#27272a' : '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="pass" name="Pass / CAPA Closed" stackId="a" fill="#10b981" />
              <Bar dataKey="conditional" name="Conditional" stackId="a" fill="#f59e0b" />
              <Bar dataKey="failOrNcr" name="Fail / Open NCR" stackId="a" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <div className="sm:col-span-2 relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search QC inspections"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search QC #, Work Order, SKU, Heat Batch..."
            className="w-full pl-8 pr-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
          />
        </div>
        <select
          aria-label="Filter by QC gate"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as 'all' | QcInspectionStage)}
          className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
        >
          <option value="all">All QC Stages</option>
          {QC_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by QC result"
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as 'all' | QcResultStatus)}
          className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
        >
          <option value="all">All Verdicts</option>
          <option value="pass">Pass</option>
          <option value="conditional">Conditional</option>
          <option value="ncr_open">Open NCR</option>
          <option value="fail">Fail</option>
          <option value="capa_closed">CAPA Closed</option>
        </select>
      </div>

      {/* Inspection Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                <th className="py-2.5 px-4 font-semibold">QC #</th>
                <th className="py-2.5 px-4 font-semibold">SKU · Batch · WO</th>
                <th className="py-2.5 px-4 font-semibold">Stage</th>
                <th className="py-2.5 px-4 font-semibold">Measurements</th>
                <th className="py-2.5 px-4 font-semibold">Verdict</th>
                <th className="py-2.5 px-4 font-semibold">Evidence</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--surface-elevated)]/50">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[var(--brand-interactive)] whitespace-nowrap">
                    <div>{rec.inspectionNo}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">{formatDateDDMMYYYY(rec.createdAt)}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-mono font-semibold">{rec.componentSku}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] font-mono flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>Batch: {rec.batchNo} · WO: {rec.workOrderNo}</span>
                      {(() => {
                        const matchedGrn = (data.goodsReceipts || []).find(
                          (g) => g.linkedQcInspectionIds.includes(rec.id) || g.heatBatchNumber === rec.batchNo
                        );
                        if (rec.stage === 'Incoming Steel' || matchedGrn) {
                          return (
                            <button
                              type="button"
                              onClick={() => onNavigate?.('procurement')}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-[10px] font-mono text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-500/20"
                            >
                              <span>{matchedGrn ? `${matchedGrn.grnCode} · ${matchedGrn.poCode}` : 'Procurement GRN'}</span>
                            </button>
                          );
                        }
                        const wo = data.productionOrders.find(
                          (o) => o.id === rec.workOrderId || o.workOrderNo === rec.workOrderNo
                        );
                        if (!wo) return null;
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => onNavigate?.('production')}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[10px] font-mono text-[var(--brand-interactive)] hover:bg-[var(--brand-tint)] cursor-pointer"
                            >
                              <Factory className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              <span>{wo.stage}</span>
                            </button>
                            {wo.quoteNumber.startsWith('RD-') && (
                              <button
                                type="button"
                                onClick={() => onNavigate?.('design-studio')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-[10px] font-mono text-amber-800 dark:text-amber-300 cursor-pointer hover:bg-amber-500/20"
                              >
                                <DraftingCompass className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                <span>{wo.quoteNumber}</span>
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">{rec.stage}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] tabular-nums">
                    {rec.coatingMicronAvg !== null && <div>DFT: {rec.coatingMicronAvg} µm</div>}
                    {rec.deflectionMm !== null && <div>Defl: {rec.deflectionMm} mm</div>}
                    {rec.loadTestedKg !== null && <div>Load: {rec.loadTestedKg} kg</div>}
                  </td>
                  <td className={`py-2.5 px-4 font-mono uppercase whitespace-nowrap ${RESULT_CLASS[rec.result]}`}>
                    {rec.result.replace('_', ' ')}
                  </td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRecord(rec);
                        setUploadStatus(createIdleStatus());
                      }}
                      className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{rec.attachmentName ? rec.attachmentName.slice(0, 18) : 'Inspect / Upload'}</span>
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                    {canManageQc && (
                      <button
                        type="button"
                        onClick={() => openEditInspection(rec)}
                        className="text-[var(--brand-interactive)] hover:underline font-medium"
                      >
                        Edit
                      </button>
                    )}
                    {canManageQc && (rec.result === 'pass' || rec.result === 'capa_closed') && (
                      <button
                        type="button"
                        onClick={() => void handlePublishCert(rec)}
                        className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        <span>{rec.publishSummaryToWeb ? 'Synced /quality' : 'Publish /quality'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--text-secondary)]">
                    No quality inspection records found for the current company or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspection Evidence & NCR Drawer */}
      {selectedRecord && (
        <div role="dialog" aria-modal="true" aria-label={`Inspect ${selectedRecord.inspectionNo}`} className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-md bg-[var(--surface-card)] border-l border-[var(--border-subtle)] h-full overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <div className="font-mono text-[var(--brand-interactive)] font-semibold">
                  {selectedRecord.inspectionNo} · {selectedRecord.companyId}
                </div>
                <h2 className="text-lg font-display font-bold mt-0.5">
                  {selectedRecord.componentSku} ({selectedRecord.batchNo})
                </h2>
                <div className="text-[var(--text-secondary)]">
                  Inspector: {selectedRecord.inspectorName} · Stage: {selectedRecord.stage}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedRecord(null)} aria-label="Close drawer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedRecord.ncrSummary && (
              <div className="p-3 rounded border border-rose-500/35 bg-rose-500/10 space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span>NCR Findings</span>
                </div>
                <div>{selectedRecord.ncrSummary}</div>
              </div>
            )}

            {selectedRecord.capaAction && (
              <div className="p-3 rounded border border-emerald-500/35 bg-emerald-500/10 space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>CAPA Corrective Action</span>
                </div>
                <div>{selectedRecord.capaAction}</div>
              </div>
            )}

            {/* Evidence Attachment Upload with Unified Status Protocol */}
            <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-3">
              <div className="font-semibold">Lab Certificate / Coating Photo Evidence</div>
              {selectedRecord.attachmentDataUrl && (
                <div className="space-y-2">
                  <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    Attached: {selectedRecord.attachmentName || 'QC Evidence'}
                  </div>
                  {selectedRecord.attachmentDataUrl.startsWith('data:image/') && (
                    <img
                      src={selectedRecord.attachmentDataUrl}
                      alt={selectedRecord.attachmentName || 'QC evidence'}
                      className="max-h-40 rounded border border-[var(--border-subtle)] object-contain bg-white"
                    />
                  )}
                </div>
              )}

              <ActionStatusNotice
                status={uploadStatus}
                onCancel={() => abortRef.current?.abort()}
                onRetry={
                  lastUploadFileRef.current
                    ? () => void uploadQcEvidence(lastUploadFileRef.current!.file, selectedRecord)
                    : undefined
                }
                onDismiss={() => setUploadStatus(createIdleStatus())}
              />

              {canManageQc && (
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] cursor-pointer font-semibold">
                  <Upload className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>Upload Lab Photo or PDF (Max 4 MB)</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      void uploadQcEvidence(e.target.files?.[0] ?? null, selectedRecord);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Inspection Modal */}
      {showModal && (
        <div role="dialog" aria-modal="true" aria-label="Log Quality Control Inspection" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-base font-display font-bold">
                {editingRecord ? `Update ${editingRecord.inspectionNo}` : `Log QC Inspection (${data.activeCompanyId})`}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInspection} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Linked Work Order</span>
                  <select
                    value={draft.workOrderId}
                    onChange={(e) => {
                      const wo = data.productionOrders.find((o) => o.id === e.target.value);
                      setDraft({
                        ...draft,
                        workOrderId: e.target.value,
                        workOrderNo: wo?.workOrderNo || '',
                        componentSku: wo?.componentSku || draft.componentSku,
                      });
                    }}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="">Standalone Batch Inspection</option>
                    {data.productionOrders.map((wo) => (
                      <option key={wo.id} value={wo.id}>
                        {wo.workOrderNo} · {wo.componentSku}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Inspection Gate</span>
                  <select
                    value={draft.stage}
                    onChange={(e) => setDraft({ ...draft, stage: e.target.value as QcInspectionStage })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    {QC_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Component SKU *</span>
                  <input
                    required
                    value={draft.componentSku}
                    onChange={(e) => setDraft({ ...draft, componentSku: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Heat / Production Batch # *</span>
                  <input
                    required
                    value={draft.batchNo}
                    onChange={(e) => setDraft({ ...draft, batchNo: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Coating DFT (µm)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={draft.coatingMicronAvg}
                    onChange={(e) => {
                      const val = e.target.value;
                      const suggested = suggestAutoQcVerdict({
                        coatingMicronAvg: val ? Number(val) : null,
                        deflectionMm: draft.deflectionMm ? Number(draft.deflectionMm) : null,
                        ncrSummary: draft.ncrSummary,
                      });
                      setDraft({ ...draft, coatingMicronAvg: val, result: suggested });
                    }}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                  <div className={`text-[10px] font-mono ${dftPreview.withinSpec ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {dftPreview.label}
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Deflection (mm)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={draft.deflectionMm}
                    onChange={(e) => {
                      const val = e.target.value;
                      const suggested = suggestAutoQcVerdict({
                        coatingMicronAvg: draft.coatingMicronAvg ? Number(draft.coatingMicronAvg) : null,
                        deflectionMm: val ? Number(val) : null,
                        ncrSummary: draft.ncrSummary,
                      });
                      setDraft({ ...draft, deflectionMm: val, result: suggested });
                    }}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                  <div className={`text-[10px] font-mono ${deflPreview.withinSpec ? 'text-emerald-600' : 'text-rose-500'}`}>
                    EN 15512 limit ≤ {deflPreview.maxAllowedMm} mm
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Load Test (kg)</span>
                  <input
                    type="number"
                    value={draft.loadTestedKg}
                    onChange={(e) => setDraft({ ...draft, loadTestedKg: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Inspection Verdict</span>
                  <select
                    value={draft.result}
                    onChange={(e) => setDraft({ ...draft, result: e.target.value as QcResultStatus })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="pass">Pass (Release)</option>
                    <option value="conditional">Conditional Pass</option>
                    <option value="ncr_open">Open NCR (Hold)</option>
                    <option value="fail">Fail / Reject Batch</option>
                    <option value="capa_closed">CAPA Closed</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Linked Customer Complaint (optional)</span>
                  <select
                    value={draft.complaintId}
                    onChange={(e) => setDraft({ ...draft, complaintId: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="">None</option>
                    {(data.customerComplaints || []).map((cmp) => (
                      <option key={cmp.id} value={cmp.id}>
                        {cmp.ticketNumber} · {cmp.subject.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">NCR Findings / Lab Notes</span>
                <textarea
                  rows={2}
                  value={draft.ncrSummary}
                  onChange={(e) => setDraft({ ...draft, ncrSummary: e.target.value })}
                  placeholder="Describe any deviation or inspection remarks..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">CAPA Corrective Action</span>
                <textarea
                  rows={2}
                  value={draft.capaAction}
                  onChange={(e) => setDraft({ ...draft, capaAction: e.target.value })}
                  placeholder="Corrective action to close NCR or prevent recurrence..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {editingRecord ? 'Update Inspection' : 'Save Inspection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <UploadProgressModal
        isOpen={uploadModalOpen}
        title="QC Lab Photo & Certificate Upload"
        subtitle="ISO 9001:2015 Evidence Attachment · Immutable Audit Bound"
        filename={lastUploadFileRef.current?.file.name}
        fileSizeBytes={lastUploadFileRef.current?.file.size}
        companyId={selectedRecord?.companyId || data.activeCompanyId}
        targetRecordLabel={selectedRecord?.inspectionNo || null}
        status={uploadStatus}
        onAbort={() => abortRef.current?.abort()}
        onRetry={
          lastUploadFileRef.current && selectedRecord
            ? () => void uploadQcEvidence(lastUploadFileRef.current!.file, selectedRecord)
            : undefined
        }
        onClose={() => setUploadModalOpen(false)}
      />
    </div>
  );
};
