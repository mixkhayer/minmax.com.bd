import React, { useMemo, useState } from 'react';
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
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  FinanceEntry,
  FinanceEntryStatus,
  FinanceEntryType,
  Language,
  ThemeMode,
} from '../core/types';
import { formatMoney } from '../core/currency';
import { formatDateDDMMYYYY } from '../core/locale';
import {
  FinanceCostCenterGroupBy,
  buildCompanyFinanceBreakdown,
  computeFinanceSummary,
  deriveFinanceCostCenter,
  filterFinanceEntriesByDateRange,
  validateFinanceEntryDraft,
} from '../core/financeLogic';
import { logCommandFlow } from '../core/commandMonitor';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { generateAndDownloadFinanceLedgerPdf } from '../lib/financePdfExporter';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface FinanceModuleViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onToggleConsolidated?: (next: boolean) => void;
}

type FinanceTab = 'all' | FinanceEntryType | 'intercompany';

const TYPE_LABELS: Record<FinanceEntryType, string> = {
  invoice_ar: 'Receivable (AR)',
  collection: 'Collection',
  bill_ap: 'Payable (AP)',
  expense: 'Operating Expense',
  journal: 'Journal Entry',
};

const STATUS_CLASS: Record<FinanceEntryStatus, string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  posted: 'text-amber-600 dark:text-amber-400 font-semibold',
  settled: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  void: 'text-rose-600 dark:text-rose-400 line-through',
};

export const FinanceModuleView: React.FC<FinanceModuleViewProps> = ({
  data,
  currency,
  theme = 'light',
  onUpdated,
  onToggleConsolidated,
}) => {
  const canEditFinance =
    !data.roleCapabilities.isReadOnly &&
    (data.viewer.role === 'MD' ||
      data.viewer.role === 'DIRECTOR' ||
      data.viewer.role === 'IT_ADMIN' ||
      data.viewer.departmentId === 'dept-accounts');

  const [tab, setTab] = useState<FinanceTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FinanceEntryStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pdfGroupBy, setPdfGroupBy] = useState<FinanceCostCenterGroupBy>('cost_center');
  const [actionStatus, setActionStatus] = useState<ActionStatusState>(createIdleStatus());
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);
  const [showInterCoModal, setShowInterCoModal] = useState(false);
  const [lastRetryAction, setLastRetryAction] = useState<(() => Promise<void>) | null>(null);

  const [draft, setDraft] = useState({
    type: 'invoice_ar' as FinanceEntryType,
    counterpartyName: '',
    category: 'Racking Project Billing',
    referenceNo: '',
    description: '',
    amount: 150000,
    currency: 'BDT' as CurrencyCode,
    vatBdt: 0,
    status: 'posted' as FinanceEntryStatus,
    dueDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
  });

  const [interCoDraft, setInterCoDraft] = useState({
    fromCompanyId: data.companies[0]?.id || 'comp-rack',
    toCompanyId: data.companies[1]?.id || 'comp-corp',
    amountBdt: 450000,
    description: 'Group steel fabrication & showroom racking transfer',
  });

  const entries = data.financeEntries || [];
  const interCompanyTxs = data.interCompanyTransactions || [];

  const summary = useMemo(
    () => computeFinanceSummary(entries, interCompanyTxs, data.consolidatedMode),
    [entries, interCompanyTxs, data.consolidatedMode]
  );

  const breakdownData = useMemo(
    () =>
      buildCompanyFinanceBreakdown(entries, data.companies).map((row) => ({
        name: row.companyCode,
        RevenueM: Number((row.revenueBdt / 1_000_000).toFixed(2)),
        OutflowM: Number((row.outflowBdt / 1_000_000).toFixed(2)),
      })),
    [entries, data.companies]
  );

  const companyNameMap = useMemo(
    () => new Map(data.companies.map((c) => [c.id, `${c.code} · ${c.nameEn}`])),
    [data.companies]
  );

  const dateFilterResult = useMemo(
    () => filterFinanceEntriesByDateRange(entries, dateFrom, dateTo),
    [entries, dateFrom, dateTo]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const dateScoped = dateFilterResult.ok ? dateFilterResult.entries : [];
    return dateScoped.filter((item) => {
      if (tab !== 'all' && tab !== 'intercompany' && item.type !== tab) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.entryNumber.toLowerCase().includes(q) ||
        item.counterpartyName.toLowerCase().includes(q) ||
        item.referenceNo.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        deriveFinanceCostCenter(item).toLowerCase().includes(q)
      );
    });
  }, [dateFilterResult, tab, statusFilter, search]);

  function openCreateModal() {
    setEditingEntry(null);
    setDraft({
      type: 'invoice_ar',
      counterpartyName: '',
      category: 'Racking Project Billing',
      referenceNo: `INV-MM-${new Date().getFullYear()}-${String(entries.length + 11).padStart(3, '0')}`,
      description: '',
      amount: 250000,
      currency: 'BDT',
      vatBdt: 0,
      status: 'posted',
      dueDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
    });
    setShowEntryModal(true);
  }

  function openEditModal(entry: FinanceEntry) {
    setEditingEntry(entry);
    setDraft({
      type: entry.type,
      counterpartyName: entry.counterpartyName,
      category: entry.category,
      referenceNo: entry.referenceNo,
      description: entry.description,
      amount: entry.amount,
      currency: entry.currency,
      vatBdt: entry.vatBdt,
      status: entry.status,
      dueDate: entry.dueDate,
    });
    setShowEntryModal(true);
  }

  async function runSaveEntry() {
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canEditFinance,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Accounts & Finance, Director, MD, or IT Admin permission required.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: editingEntry?.companyId ?? data.activeCompanyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    const validation = validateFinanceEntryDraft({
      companyId: editingEntry?.companyId ?? data.activeCompanyId,
      counterpartyName: draft.counterpartyName,
      description: draft.description,
      amount: Number(draft.amount),
      vatBdt: Number(draft.vatBdt || 0),
    });
    if (!validation.ok) {
      setActionStatus(createFailedStatus(validation.reason!, 'VALIDATION_ERROR', false));
      return;
    }

    setActionStatus(createProgressStatus(25, editingEntry ? 'Validating ledger update...' : 'Validating new ledger entry...'));
    try {
      setActionStatus(createProgressStatus(65, `Posting to ${data.activeCompanyId} general ledger...`));
      const res = await storageService.saveFinanceEntry({
        id: editingEntry?.id,
        companyId: editingEntry?.companyId ?? data.activeCompanyId,
        type: draft.type,
        counterpartyName: draft.counterpartyName.trim(),
        category: draft.category.trim(),
        referenceNo: draft.referenceNo.trim(),
        description: draft.description.trim(),
        amount: Number(draft.amount),
        currency: draft.currency,
        vatBdt: Number(draft.vatBdt || 0),
        status: draft.status,
        dueDate: draft.dueDate,
      });
      setActionStatus(createProgressStatus(92, 'Updating financial summary & audit trail...'));
      onUpdated(res.bootstrap);
      setShowEntryModal(false);
      setActionStatus(
        createDoneStatus(`${res.entry.entryNumber} saved to ${res.entry.companyId} ledger.`)
      );
      logCommandFlow({
        companyId: res.entry.companyId,
        module: 'Finance & Accounts',
        command: `${editingEntry ? 'Update' : 'Post'} ${TYPE_LABELS[res.entry.type]}: ${res.entry.counterpartyName}`,
        referenceNo: res.entry.entryNumber,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: `${deriveFinanceCostCenter(res.entry)}`,
        approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        actionTaken: editingEntry ? 'Updated Ledger Entry' : 'Posted Ledger Entry',
        nextUser: res.entry.status === 'settled' ? 'Reconciled (Closed)' : 'Accounts & Audit Review',
        status: 'Approved',
        progressPct: 100,
        reason: `${res.entry.entryNumber} saved cleanly (${res.entry.status}).`,
      });
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not save finance entry.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      logCommandFlow({
        companyId: editingEntry?.companyId ?? data.activeCompanyId,
        module: 'Finance & Accounts',
        command: `Post Finance Entry (${draft.counterpartyName || 'Draft'})`,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: 'General Ledger (Accounts)',
        approvedBy: 'System Validator',
        actionTaken: 'Failed',
        nextUser: `Returned to ${data.viewer.nameEn}`,
        status: 'Failed',
        reason: mapped.reason,
      });
    }
  }

  async function handleQuickEntryAction(entry: FinanceEntry, action: 'settle' | 'void' | 'post') {
    const exec = async () => {
      const ctxCheck = validateActionExecutionContext({
        authenticated: Boolean(data.viewer?.id),
        hasPermission: canEditFinance,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Accounts & Finance or Executive role required to change ledger status.',
        activeCompanyId: data.activeCompanyId,
        targetCompanyId: entry.companyId,
        consolidatedMode: data.consolidatedMode,
        allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
      });
      if (!ctxCheck.ok) {
        setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
        return;
      }

      setActionStatus(createProgressStatus(45, `Updating ${entry.entryNumber} -> ${action}...`));
      try {
        const res = await storageService.saveFinanceEntry({
          id: entry.id,
          companyId: entry.companyId,
          action,
        });
        onUpdated(res.bootstrap);
        setActionStatus(createDoneStatus(`${entry.entryNumber} updated to ${res.entry.status}.`));
        logCommandFlow({
          companyId: entry.companyId,
          module: 'Finance & Accounts',
          command: `${action.toUpperCase()} Finance Entry: ${entry.counterpartyName}`,
          referenceNo: entry.entryNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: deriveFinanceCostCenter(entry),
          approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          actionTaken: `Marked ${res.entry.status}`,
          nextUser: action === 'void' ? 'Void Audit Archive' : 'General Ledger Closed',
          status: action === 'void' ? 'Rejected' : 'Approved',
          progressPct: 100,
          reason: `${entry.entryNumber} transitioned to ${res.entry.status}.`,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, 'Ledger state change failed.');
        setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
        logCommandFlow({
          companyId: entry.companyId,
          module: 'Finance & Accounts',
          command: `${action.toUpperCase()} Finance Entry`,
          referenceNo: entry.entryNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: deriveFinanceCostCenter(entry),
          approvedBy: 'System',
          actionTaken: 'Failed',
          nextUser: `Returned to ${data.viewer.nameEn}`,
          status: 'Failed',
          reason: mapped.reason,
        });
      }
    };
    setLastRetryAction(() => exec);
    await exec();
  }

  async function handleSaveInterCompany(e: React.FormEvent) {
    e.preventDefault();
    const exec = async () => {
      setActionStatus(createProgressStatus(45, 'Recording inter-company elimination...'));
      try {
        const res = await storageService.saveInterCompanyTransaction(interCoDraft);
        onUpdated(res.bootstrap);
        setShowInterCoModal(false);
        setActionStatus(createDoneStatus(`Elimination ${res.transaction.referenceNumber} recorded.`));
        logCommandFlow({
          companyId: interCoDraft.fromCompanyId,
          module: 'Finance & Accounts',
          command: `Inter-Company Elimination (${interCoDraft.fromCompanyId} -> ${interCoDraft.toCompanyId})`,
          referenceNo: res.transaction.referenceNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: 'Consolidated Group Elimination Ledger',
          approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          actionTaken: 'Elimination Recorded',
          nextUser: 'Group Consolidation Schedule',
          status: 'Approved',
          progressPct: 100,
          reason: interCoDraft.description,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, 'Could not record inter-company elimination.');
        setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      }
    };
    setLastRetryAction(() => exec);
    await exec();
  }

  function exportCsv() {
    const headers = ['EntryNo', 'Company', 'Type', 'Counterparty', 'Reference', 'AmountBDT', 'VatBDT', 'Status', 'DueDate'];
    const rows = filteredEntries.map((f) => [
      f.entryNumber,
      f.companyId,
      f.type,
      `"${f.counterpartyName.replace(/"/g, '""')}"`,
      `"${f.referenceNo.replace(/"/g, '""')}"`,
      String(f.amountBdt),
      String(f.vatBdt),
      f.status,
      f.dueDate,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minmax-finance-ledger-${data.consolidatedMode ? 'consolidated' : data.activeCompanyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    if (!dateFilterResult.ok) {
      setActionStatus(
        createFailedStatus(
          dateFilterResult.error || 'Invalid date range selected.',
          'VALIDATION_ERROR',
          false
        )
      );
      return;
    }

    setActionStatus(createProgressStatus(35, 'Generating Finance Ledger PDF report...'));
    try {
      const companyRecord = data.companies.find((c) => c.id === data.activeCompanyId);
      const res = generateAndDownloadFinanceLedgerPdf({
        entries: filteredEntries,
        interCompanyTxs,
        consolidatedMode: data.consolidatedMode,
        activeCompanyId: data.activeCompanyId,
        companyName: companyRecord?.nameEn || data.activeCompanyId,
        companies: data.companies,
        currency,
        exchangeRates: data.exchangeRates,
        dateFrom,
        dateTo,
        groupBy: pdfGroupBy,
      });
      setActionStatus(
        createDoneStatus(
          `Downloaded ${res.fileName} (${res.entryCount} rows · ${res.groupCount} group${res.groupCount > 1 ? 's' : ''} · ${res.dateRangeLabel} · ${res.pageCount} page${res.pageCount > 1 ? 's' : ''}).`
        )
      );
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not export Finance Ledger PDF.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, false));
    }
  }

  const isDark = theme === 'dark';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-display font-bold flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Finance &amp; Consolidation</span>
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Multi-entity Receivables (AR), Payables (AP), Operating Expenses, VAT Ledger &amp; Group Inter-Company Eliminations across MinMax Family.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data.roleCapabilities.canViewConsolidatedGroup && onToggleConsolidated && (
            <button
              type="button"
              onClick={() => onToggleConsolidated(!data.consolidatedMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border ${
                data.consolidatedMode
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{data.consolidatedMode ? 'Consolidated Group: ON' : 'Consolidated View'}</span>
            </button>
          )}

          {data.roleCapabilities.canExportData && (
            <>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                data-testid="finance-export-pdf-btn"
                onClick={exportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Export PDF</span>
              </button>
            </>
          )}

          {canEditFinance && (
            <button
              type="button"
              data-testid="finance-new-entry-btn"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Post Ledger Entry</span>
            </button>
          )}
        </div>
      </div>

      <ActionStatusNotice
        status={actionStatus}
        onRetry={lastRetryAction ? () => void lastRetryAction() : undefined}
        onDismiss={() => setActionStatus(createIdleStatus())}
      />

      {/* Executive Finance KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Open Receivables (AR)</div>
          <div className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
            {formatMoney(summary.receivablesPostedBdt, currency, data.exchangeRates)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            Collected: {formatMoney(summary.receivablesCollectedBdt, currency, data.exchangeRates)}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">Payables &amp; OpEx</div>
          <div className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatMoney(summary.payablesOpenBdt + summary.operatingExpensesBdt, currency, data.exchangeRates)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            Unpaid AP: {formatMoney(summary.payablesOpenBdt, currency, data.exchangeRates)}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">VAT Provision</div>
          <div className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums">
            {formatMoney(summary.vatCollectedBdt, currency, data.exchangeRates)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Scoped: {data.consolidatedMode ? 'All Group Concerns' : companyNameMap.get(data.activeCompanyId)}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">
            {data.consolidatedMode ? 'Consolidated Net Position' : 'Entity Net Position'}
          </div>
          <div
            className={`mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums ${
              summary.netOperatingPositionBdt >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(summary.netOperatingPositionBdt, currency, data.exchangeRates)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {data.consolidatedMode
              ? `Eliminated: -${formatMoney(summary.eliminatedInterCompanyBdt, currency, data.exchangeRates)}`
              : `${summary.entryCount} ledger lines`}
          </div>
        </div>
      </div>

      {/* Concern Breakdown Chart */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-bold">
              Concern-Wise Revenue vs. Outflow (BDT Millions)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Toggle &ldquo;Consolidated&rdquo; in the top bar or above to inspect all 4 MinMax Family concerns together with inter-company eliminations.
            </p>
          </div>
          {canEditFinance && data.roleCapabilities.canViewConsolidatedGroup && (
            <button
              type="button"
              onClick={() => setShowInterCoModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Record Inter-Company Elimination</span>
            </button>
          )}
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={breakdownData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e2e8f0'} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#18181b' : '#ffffff',
                  borderColor: isDark ? '#27272a' : '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="RevenueM" name="Inflow / AR (M BDT)" fill="#375F9C" radius={[3, 3, 0, 0]} />
              <Bar dataKey="OutflowM" name="Payables & OpEx (M BDT)" fill="#F97316" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tabs & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: `All Entries (${entries.length})` },
              { id: 'invoice_ar', label: 'Receivables (AR)' },
              { id: 'collection', label: 'Collections' },
              { id: 'bill_ap', label: 'Payables (AP)' },
              { id: 'expense', label: 'Expenses' },
              { id: 'intercompany', label: `Eliminations (${interCompanyTxs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded border whitespace-nowrap ${
                tab === item.id
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'intercompany' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search finance ledger"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search entry, party, invoice..."
                className="pl-8 pr-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
              />
            </div>
            <select
              aria-label="Filter ledger status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | FinanceEntryStatus)}
              className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            >
              <option value="all">All Statuses</option>
              <option value="posted">Posted (Open)</option>
              <option value="settled">Settled</option>
              <option value="draft">Draft</option>
              <option value="void">Void</option>
            </select>
          </div>
        )}
      </div>

      {/* Custom PDF Export Date Range & Cost-Center Grouping Controls */}
      {tab !== 'intercompany' && (
        <div
          data-testid="finance-pdf-filter-bar"
          className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">From Date (Due / Ledger)</span>
              <input
                type="date"
                data-testid="finance-pdf-date-from"
                aria-label="Finance PDF From Date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">To Date</span>
              <input
                type="date"
                data-testid="finance-pdf-date-to"
                aria-label="Finance PDF To Date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">PDF Cost-Center Grouping</span>
              <select
                data-testid="finance-pdf-group-by"
                aria-label="PDF Cost-Center Grouping"
                value={pdfGroupBy}
                onChange={(e) => setPdfGroupBy(e.target.value as FinanceCostCenterGroupBy)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                <option value="cost_center">Group by Cost Center (CC-100..400)</option>
                <option value="company">Group by Entity / Concern</option>
                <option value="none">None (Chronological)</option>
              </select>
            </label>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[11px] whitespace-nowrap shrink-0"
              >
                Clear Dates
              </button>
            )}
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {dateFilterResult.ok ? (
              <span>
                PDF Scope: {filteredEntries.length} rows ·{' '}
                {pdfGroupBy === 'cost_center'
                  ? 'Grouped by Cost Center'
                  : pdfGroupBy === 'company'
                  ? 'Grouped by Entity'
                  : 'Ungrouped'}
              </span>
            ) : (
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {dateFilterResult.error}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Ledger Table OR Inter-Company Table */}
      {tab === 'intercompany' ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
          {!data.consolidatedMode ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)] space-y-3">
              <div>
                Inter-company elimination journal is active when <strong>Consolidated View</strong> is enabled (MD / Director / Internal Audit / IT Admin).
              </div>
              {data.roleCapabilities.canViewConsolidatedGroup && onToggleConsolidated && (
                <button
                  type="button"
                  onClick={() => onToggleConsolidated(true)}
                  className="px-3.5 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Enable Consolidated Group View
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                    <th className="py-2.5 px-4 font-semibold">Ref #</th>
                    <th className="py-2.5 px-4 font-semibold">Date</th>
                    <th className="py-2.5 px-4 font-semibold">From Entity</th>
                    <th className="py-2.5 px-4 font-semibold">To Entity</th>
                    <th className="py-2.5 px-4 font-semibold">Description</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Eliminated Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {interCompanyTxs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[var(--brand-interactive)]">
                        {tx.referenceNumber}
                      </td>
                      <td className="py-2.5 px-4 font-mono">{formatDateDDMMYYYY(tx.transactionDate)}</td>
                      <td className="py-2.5 px-4">{companyNameMap.get(tx.fromCompanyId) || tx.fromCompanyId}</td>
                      <td className="py-2.5 px-4">{companyNameMap.get(tx.toCompanyId) || tx.toCompanyId}</td>
                      <td className="py-2.5 px-4">{tx.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        -{formatMoney(tx.amountBdt, currency, data.exchangeRates)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                  <th className="py-2.5 px-4 font-semibold">Entry #</th>
                  <th className="py-2.5 px-4 font-semibold">Type &amp; Entity</th>
                  <th className="py-2.5 px-4 font-semibold">Counterparty &amp; Ref</th>
                  <th className="py-2.5 px-4 font-semibold">Due Date</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredEntries.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--surface-elevated)]/50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[var(--brand-interactive)] whitespace-nowrap">
                      {item.entryNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold">{TYPE_LABELS[item.type]}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] font-mono">
                        {item.companyId} · {item.category}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium">{item.counterpartyName}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate max-w-xs">
                        {item.referenceNo} · {item.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                      {formatDateDDMMYYYY(item.dueDate)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div>{formatMoney(item.amountBdt, currency, data.exchangeRates)}</div>
                      {item.vatBdt > 0 && (
                        <div className="text-[10px] text-[var(--text-secondary)]">
                          VAT: {formatMoney(item.vatBdt, currency, data.exchangeRates)}
                        </div>
                      )}
                    </td>
                    <td className={`py-2.5 px-4 font-mono uppercase whitespace-nowrap ${STATUS_CLASS[item.status]}`}>
                      {item.status}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                      {canEditFinance && item.status !== 'settled' && item.status !== 'void' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickEntryAction(item, 'settle')}
                          className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Settle</span>
                        </button>
                      )}
                      {canEditFinance && (
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-medium"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      {canEditFinance && item.status !== 'void' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickEntryAction(item, 'void')}
                          className="text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Void
                        </button>
                      )}
                    </td>
                  </tr>
                ))}

                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[var(--text-secondary)]">
                      No finance ledger entries match the current entity scope or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Entry Modal */}
      {showEntryModal && (
        <div role="dialog" aria-modal="true" aria-label="Finance Ledger Entry Form" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-base font-display font-bold">
                {editingEntry ? `Edit ${editingEntry.entryNumber}` : `Post Finance Entry (${data.activeCompanyId})`}
              </h2>
              <button type="button" onClick={() => setShowEntryModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLastRetryAction(() => runSaveEntry);
                void runSaveEntry();
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Entry Type</span>
                  <select
                    value={draft.type}
                    onChange={(e) => setDraft({ ...draft, type: e.target.value as FinanceEntryType })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="invoice_ar">Receivable Invoice (AR)</option>
                    <option value="collection">Customer Collection</option>
                    <option value="bill_ap">Vendor Payable (AP)</option>
                    <option value="expense">Operating Expense</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Status</span>
                  <select
                    value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as FinanceEntryStatus })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="posted">Posted (Active)</option>
                    <option value="settled">Settled / Paid</option>
                    <option value="draft">Draft</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Counterparty / Vendor / Client *</span>
                  <input
                    required
                    value={draft.counterpartyName}
                    onChange={(e) => setDraft({ ...draft, counterpartyName: e.target.value })}
                    placeholder="e.g., BSRM Steels Ltd. or Walton Hi-Tech"
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Reference / Invoice #</span>
                  <input
                    value={draft.referenceNo}
                    onChange={(e) => setDraft({ ...draft, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Amount *</span>
                  <input
                    required
                    type="number"
                    min={1}
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Currency</span>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value as CurrencyCode })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="BDT">BDT</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">VAT (BDT)</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.vatBdt}
                    onChange={(e) => setDraft({ ...draft, vatBdt: Number(e.target.value || 0) })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Cost / Revenue Category</span>
                  <input
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Due / Settlement Date</span>
                  <input
                    type="date"
                    value={draft.dueDate}
                    onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Audit Description *</span>
                <textarea
                  required
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Describe work order, coil batch, or service milestone..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {editingEntry ? 'Save Ledger Changes' : 'Post Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inter-Company Elimination Modal */}
      {showInterCoModal && (
        <div role="dialog" aria-modal="true" aria-label="Record Inter-Company Elimination" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-base font-display font-bold">Record Inter-Company Elimination</h2>
              <button type="button" onClick={() => setShowInterCoModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInterCompany} className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Billing Entity</span>
                <select
                  value={interCoDraft.fromCompanyId}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, fromCompanyId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  {data.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Counterparty MinMax Entity</span>
                <select
                  value={interCoDraft.toCompanyId}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, toCompanyId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  {data.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Elimination Amount (BDT)</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={interCoDraft.amountBdt}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, amountBdt: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Description</span>
                <textarea
                  required
                  rows={2}
                  value={interCoDraft.description}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, description: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInterCoModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Record Elimination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
