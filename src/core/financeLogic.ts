import { CompanyEntity, FinanceEntry, InterCompanyTransaction } from './types';

export interface FinanceSummaryMetrics {
  receivablesPostedBdt: number;
  receivablesCollectedBdt: number;
  payablesOpenBdt: number;
  operatingExpensesBdt: number;
  vatCollectedBdt: number;
  eliminatedInterCompanyBdt: number;
  grossRevenueBdt: number;
  netOperatingPositionBdt: number;
  entryCount: number;
}

export interface CompanyFinanceBreakdownRow {
  companyId: string;
  companyCode: string;
  companyName: string;
  revenueBdt: number;
  outflowBdt: number;
  netBdt: number;
}

export function computeFinanceSummary(
  entries: FinanceEntry[],
  interCompanyTxs: InterCompanyTransaction[],
  consolidatedMode: boolean
): FinanceSummaryMetrics {
  let receivablesPostedBdt = 0;
  let receivablesCollectedBdt = 0;
  let payablesOpenBdt = 0;
  let operatingExpensesBdt = 0;
  let vatCollectedBdt = 0;

  for (const e of entries) {
    if (e.status === 'void' || e.status === 'draft') continue;
    if (e.type === 'invoice_ar') {
      vatCollectedBdt += Number(e.vatBdt || 0);
      if (e.status === 'settled') {
        receivablesCollectedBdt += Number(e.amountBdt || 0);
      } else {
        receivablesPostedBdt += Number(e.amountBdt || 0);
      }
    } else if (e.type === 'collection') {
      receivablesCollectedBdt += Number(e.amountBdt || 0);
    } else if (e.type === 'bill_ap') {
      if (e.status !== 'settled') {
        payablesOpenBdt += Number(e.amountBdt || 0);
      } else {
        operatingExpensesBdt += Number(e.amountBdt || 0);
      }
    } else if (e.type === 'expense') {
      operatingExpensesBdt += Number(e.amountBdt || 0);
    }
  }

  const eliminatedInterCompanyBdt = consolidatedMode
    ? interCompanyTxs
        .filter((tx) => tx.eliminatedInConsolidation)
        .reduce((sum, tx) => sum + Number(tx.amountBdt || 0), 0)
    : 0;

  const grossRevenueBdt = Math.max(0, receivablesPostedBdt + receivablesCollectedBdt - eliminatedInterCompanyBdt);
  const totalOutflow = payablesOpenBdt + operatingExpensesBdt;
  const netOperatingPositionBdt = grossRevenueBdt - totalOutflow;

  return {
    receivablesPostedBdt,
    receivablesCollectedBdt,
    payablesOpenBdt,
    operatingExpensesBdt,
    vatCollectedBdt,
    eliminatedInterCompanyBdt,
    grossRevenueBdt,
    netOperatingPositionBdt,
    entryCount: entries.length,
  };
}

export function buildCompanyFinanceBreakdown(
  entries: FinanceEntry[],
  companies: CompanyEntity[]
): CompanyFinanceBreakdownRow[] {
  return companies.map((comp) => {
    const scoped = entries.filter((e) => e.companyId === comp.id && e.status !== 'void' && e.status !== 'draft');
    const revenueBdt = scoped
      .filter((e) => e.type === 'invoice_ar' || e.type === 'collection')
      .reduce((sum, e) => sum + Number(e.amountBdt || 0), 0);
    const outflowBdt = scoped
      .filter((e) => e.type === 'bill_ap' || e.type === 'expense')
      .reduce((sum, e) => sum + Number(e.amountBdt || 0), 0);
    return {
      companyId: comp.id,
      companyCode: comp.code,
      companyName: comp.nameEn,
      revenueBdt,
      outflowBdt,
      netBdt: revenueBdt - outflowBdt,
    };
  });
}

export function validateFinanceEntryDraft(draft: {
  counterpartyName?: string;
  description?: string;
  amount?: number;
  vatBdt?: number;
  companyId?: string;
}): { ok: boolean; reason?: string } {
  if (!String(draft.companyId || '').trim()) {
    return { ok: false, reason: 'Select an active MinMax Family company entity first.' };
  }
  if (!String(draft.counterpartyName || '').trim()) {
    return { ok: false, reason: 'Counterparty / vendor / customer name is required.' };
  }
  if (!String(draft.description || '').trim()) {
    return { ok: false, reason: 'Ledger description is required for audit traceability.' };
  }
  const amt = Number(draft.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, reason: 'Entry amount must be greater than zero.' };
  }
  const vat = Number(draft.vatBdt || 0);
  if (!Number.isFinite(vat) || vat < 0) {
    return { ok: false, reason: 'VAT amount cannot be negative.' };
  }
  return { ok: true };
}

export type FinanceCostCenterGroupBy = 'none' | 'company' | 'cost_center';

export interface FinancePdfReportRow {
  entryNumber: string;
  typeLabel: string;
  companyId: string;
  costCenter: string;
  category: string;
  counterpartyName: string;
  referenceNo: string;
  dueDate: string;
  amountBdt: number;
  vatBdt: number;
  status: string;
}

export interface FinancePdfReportGroup {
  groupKey: string;
  groupLabel: string;
  rowCount: number;
  subtotalAmountBdt: number;
  subtotalVatBdt: number;
  rows: FinancePdfReportRow[];
}

export interface FinancePdfReportPayload {
  scopeLabel: string;
  dateRangeLabel: string;
  groupBy: FinanceCostCenterGroupBy;
  groupByLabel: string;
  generatedIso: string;
  summary: FinanceSummaryMetrics;
  rows: FinancePdfReportRow[];
  groups: FinancePdfReportGroup[];
  totalLedgerAmountBdt: number;
  totalVatBdt: number;
}

const FINANCE_TYPE_LABEL_MAP: Record<FinanceEntry['type'], string> = {
  invoice_ar: 'Receivable (AR)',
  collection: 'Collection',
  bill_ap: 'Payable (AP)',
  expense: 'OpEx',
  journal: 'Journal',
};

export function deriveFinanceCostCenter(
  entry: Pick<FinanceEntry, 'type' | 'category'>
): string {
  const cat = String(entry.category || '').toLowerCase();
  if (/steel|coil|coating|powder|oven|plant|manufacturing|fabrication|production/.test(cat)) {
    return 'CC-300 · Plant & Manufacturing';
  }
  if (/billing|supply|erection|collection|beftn|rack|sales|furniture|lab|handling/.test(cat)) {
    return 'CC-100 · Projects & Commercial';
  }
  if (entry.type === 'bill_ap') {
    return 'CC-200 · Procurement & Payables';
  }
  if (entry.type === 'invoice_ar' || entry.type === 'collection') {
    return 'CC-100 · Projects & Commercial';
  }
  if (entry.type === 'expense') {
    return 'CC-400 · Operating & Facilities';
  }
  return 'CC-500 · General Ledger & Journal';
}

export function getEffectiveFinanceEntryDate(
  entry: Pick<FinanceEntry, 'dueDate' | 'createdAt'>
): string {
  const due = String(entry.dueDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(due)) return due.slice(0, 10);
  const created = String(entry.createdAt || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(created) ? created.slice(0, 10) : '';
}

export function filterFinanceEntriesByDateRange(
  entries: FinanceEntry[],
  dateFrom?: string,
  dateTo?: string
): { ok: boolean; entries: FinanceEntry[]; error?: string } {
  const from = String(dateFrom || '').trim();
  const to = String(dateTo || '').trim();
  if (from && to && from > to) {
    return {
      ok: false,
      entries: [],
      error: `Invalid date range: From Date (${from}) cannot be after To Date (${to}).`,
    };
  }
  if (!from && !to) {
    return { ok: true, entries };
  }
  const filtered = entries.filter((entry) => {
    const d = getEffectiveFinanceEntryDate(entry);
    if (!d) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
  return { ok: true, entries: filtered };
}

export function buildFinancePdfReportSummary(input: {
  entries: FinanceEntry[];
  interCompanyTxs: InterCompanyTransaction[];
  consolidatedMode: boolean;
  activeCompanyId: string;
  companyName?: string;
  companyNameMap?: Record<string, string>;
  dateFrom?: string;
  dateTo?: string;
  groupBy?: FinanceCostCenterGroupBy;
  generatedIso?: string;
}): FinancePdfReportPayload {
  const dateFilter = filterFinanceEntriesByDateRange(input.entries, input.dateFrom, input.dateTo);
  if (!dateFilter.ok) {
    throw new Error(dateFilter.error || 'Invalid finance report date range.');
  }
  const scopedEntries = dateFilter.entries;
  const groupBy: FinanceCostCenterGroupBy = input.groupBy || 'none';

  const summary = computeFinanceSummary(
    scopedEntries,
    input.interCompanyTxs,
    input.consolidatedMode
  );
  const rows: FinancePdfReportRow[] = scopedEntries.map((item) => ({
    entryNumber: item.entryNumber,
    typeLabel: FINANCE_TYPE_LABEL_MAP[item.type] || item.type,
    companyId: item.companyId,
    costCenter: deriveFinanceCostCenter(item),
    category: item.category || 'General',
    counterpartyName: item.counterpartyName,
    referenceNo: item.referenceNo || '-',
    dueDate: item.dueDate,
    amountBdt: Number(item.amountBdt || 0),
    vatBdt: Number(item.vatBdt || 0),
    status: item.status.toUpperCase(),
  }));

  let groups: FinancePdfReportGroup[];
  if (groupBy === 'none') {
    groups = [
      {
        groupKey: 'all',
        groupLabel: 'All Filtered Ledger Entries',
        rowCount: rows.length,
        subtotalAmountBdt: rows.reduce((sum, r) => sum + r.amountBdt, 0),
        subtotalVatBdt: rows.reduce((sum, r) => sum + r.vatBdt, 0),
        rows,
      },
    ];
  } else {
    const bucket = new Map<string, { label: string; rows: FinancePdfReportRow[] }>();
    for (const r of rows) {
      const key = groupBy === 'company' ? r.companyId : r.costCenter;
      const label =
        groupBy === 'company'
          ? input.companyNameMap?.[r.companyId] || r.companyId
          : r.costCenter;
      const existing = bucket.get(key);
      if (existing) {
        existing.rows.push(r);
      } else {
        bucket.set(key, { label, rows: [r] });
      }
    }
    groups = Array.from(bucket.entries())
      .map(([groupKey, g]) => ({
        groupKey,
        groupLabel: g.label,
        rowCount: g.rows.length,
        subtotalAmountBdt: g.rows.reduce((sum, r) => sum + r.amountBdt, 0),
        subtotalVatBdt: g.rows.reduce((sum, r) => sum + r.vatBdt, 0),
        rows: g.rows,
      }))
      .sort((a, b) => b.subtotalAmountBdt - a.subtotalAmountBdt);
  }

  const totalLedgerAmountBdt = rows.reduce((sum, r) => sum + r.amountBdt, 0);
  const totalVatBdt = rows.reduce((sum, r) => sum + r.vatBdt, 0);

  const from = String(input.dateFrom || '').trim();
  const to = String(input.dateTo || '').trim();
  const dateRangeLabel =
    from && to
      ? `${from} to ${to}`
      : from
      ? `From ${from}`
      : to
      ? `Up to ${to}`
      : 'All Dates';

  const groupByLabel =
    groupBy === 'cost_center'
      ? 'Grouped by Cost Center'
      : groupBy === 'company'
      ? 'Grouped by Entity / Concern'
      : 'Chronological (Ungrouped)';

  return {
    scopeLabel: input.consolidatedMode
      ? 'Consolidated MinMax Group (All 4 Entities)'
      : `${input.companyName || input.activeCompanyId} (${input.activeCompanyId})`,
    dateRangeLabel,
    groupBy,
    groupByLabel,
    generatedIso: input.generatedIso || new Date().toISOString(),
    summary,
    rows,
    groups,
    totalLedgerAmountBdt,
    totalVatBdt,
  };
}


