import {
  CompanyEntity,
  FinanceAccount,
  FinanceAccountType,
  FinanceApprovalStatus,
  FinanceEntry,
  FinanceEntryStatus,
  FinanceEntryType,
  InterCompanyTransaction,
  RoleLevel,
} from './types';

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
  transfer: 'Internal Transfer',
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

export const FINANCE_ACCOUNT_TYPE_LABELS: Record<FinanceAccountType, string> = {
  bank: 'Bank Account',
  cash: 'Cash Account',
  petty_cash: 'Petty Cash',
};

export const FINANCE_ACCOUNT_TYPE_LABELS_BN: Record<FinanceAccountType, string> = {
  bank: 'ব্যাংক অ্যাকাউন্ট',
  cash: 'নগদ ক্যাশ',
  petty_cash: 'পেটি ক্যাশ',
};

export const RACK_INCOME_CATEGORIES = [
  'Rack Sales',
  'Client Advance',
  'Scrap / Wastage Sales',
  'Installation & Erection',
  'Other Income',
] as const;

export const RACK_EXPENSE_CATEGORIES = [
  'Steel / Raw Materials',
  'Coating / Hardware',
  'Transport / Delivery',
  'Factory Petty Expenses',
  'Labor & Overtime',
  'Utilities & Plant Overhead',
] as const;

export function isFinanceIncomeType(type: FinanceEntryType): boolean {
  return type === 'collection' || type === 'invoice_ar';
}

export function isFinanceOutflowType(type: FinanceEntryType): boolean {
  return type === 'expense' || type === 'bill_ap';
}

export function validateFinanceAccountDraft(draft: {
  companyId?: string;
  name?: string;
  type?: string;
  openingBalanceBdt?: number;
}): { ok: boolean; reason?: string } {
  if (!String(draft.companyId || '').trim()) {
    return { ok: false, reason: 'Select an active company entity before creating an account.' };
  }
  const cleanName = String(draft.name || '').trim();
  if (cleanName.length < 2) {
    return { ok: false, reason: 'Account Name must be at least 2 characters (e.g., Main Bank Account).' };
  }
  if (draft.type !== 'bank' && draft.type !== 'cash' && draft.type !== 'petty_cash') {
    return { ok: false, reason: 'Account Type must be Bank Account, Cash Account, or Petty Cash.' };
  }
  const opening = Number(draft.openingBalanceBdt ?? 0);
  if (!Number.isFinite(opening) || opening < 0) {
    return { ok: false, reason: 'Opening Balance cannot be negative.' };
  }
  return { ok: true };
}

export function validateFinanceAccountSelection(input: {
  companyId: string;
  type: FinanceEntryType;
  accountId?: string | null;
  accounts: FinanceAccount[];
}): { ok: boolean; account?: FinanceAccount; reason?: string } {
  if (input.type === 'journal') {
    const matched = input.accountId
      ? input.accounts.find((a) => a.id === input.accountId && a.companyId === input.companyId)
      : undefined;
    return { ok: true, account: matched };
  }

  const targetId = String(input.accountId || '').trim();
  if (!targetId) {
    return {
      ok: false,
      reason: isFinanceIncomeType(input.type)
        ? 'Please select which active account receives this money (Bank Account, Cash Account, or Petty Cash).'
        : 'Please select which active account pays this expense (Bank Account, Cash Account, or Petty Cash).',
    };
  }

  const account = input.accounts.find((a) => a.id === targetId && a.companyId === input.companyId);
  if (!account) {
    return {
      ok: false,
      reason: 'Selected account does not belong to the active company. Pick a valid account.',
    };
  }
  if (!account.active) {
    return {
      ok: false,
      reason: `Account "${account.name}" is disabled (Inactive). Activate it or choose another active account.`,
    };
  }
  return { ok: true, account };
}

export interface FinanceAccountBalanceSummary {
  account: FinanceAccount;
  openingBalanceBdt: number;
  totalInflowBdt: number;
  totalOutflowBdt: number;
  pendingOutflowBdt: number;
  currentBalanceBdt: number;
  settledCount: number;
  pendingCount: number;
}

export interface FinanceLiquidBalancesSummary {
  accounts: FinanceAccountBalanceSummary[];
  bankBalanceBdt: number;
  cashBalanceBdt: number;
  pettyCashBalanceBdt: number;
  totalLiquidBalanceBdt: number;
  pendingMdApprovalOutflowBdt: number;
  pendingMdApprovalCount: number;
  pendingCustomerCollectionsBdt: number;
}

export function isFinanceOutflowDeductible(entry: Pick<FinanceEntry, 'type' | 'status' | 'approvalStatus'>): boolean {
  if (!isFinanceOutflowType(entry.type)) return false;
  if (entry.status !== 'settled') return false;
  if (entry.approvalStatus === 'pending_md' || entry.approvalStatus === 'rejected') return false;
  return true;
}

export function isFinanceEntryPendingMdApproval(
  entry: Pick<FinanceEntry, 'type' | 'status' | 'approvalStatus'>
): boolean {
  if (!isFinanceOutflowType(entry.type)) return false;
  if (entry.status === 'void' || entry.status === 'draft' || entry.status === 'settled') return false;
  return entry.approvalStatus !== 'md_approved' && entry.approvalStatus !== 'rejected';
}

export function computeAccountBalances(
  accounts: FinanceAccount[],
  entries: FinanceEntry[]
): FinanceLiquidBalancesSummary {
  const summaries: FinanceAccountBalanceSummary[] = accounts.map((account) => {
    const openingBalanceBdt = Math.max(0, Number(account.openingBalanceBdt || 0));
    let totalInflowBdt = 0;
    let totalOutflowBdt = 0;
    let pendingOutflowBdt = 0;
    let settledCount = 0;
    let pendingCount = 0;

    for (const e of entries) {
      if (e.status === 'void' || e.status === 'draft') continue;
      const amt = Number(e.amountBdt || 0);
      if (e.accountId === account.id) {
        if (isFinanceIncomeType(e.type)) {
          if (e.status === 'settled') {
            totalInflowBdt += amt;
            settledCount += 1;
          } else {
            pendingCount += 1;
          }
        } else if (isFinanceOutflowType(e.type)) {
          if (isFinanceOutflowDeductible(e)) {
            totalOutflowBdt += amt;
            settledCount += 1;
          } else if (e.status === 'posted') {
            pendingOutflowBdt += amt;
            pendingCount += 1;
          }
        } else if (e.type === 'transfer') {
          totalOutflowBdt += amt;
          settledCount += 1;
        }
      }
      if (e.type === 'transfer' && e.toAccountId === account.id) {
        totalInflowBdt += amt;
        settledCount += 1;
      }
    }

    return {
      account,
      openingBalanceBdt,
      totalInflowBdt,
      totalOutflowBdt,
      pendingOutflowBdt,
      currentBalanceBdt: openingBalanceBdt + totalInflowBdt - totalOutflowBdt,
      settledCount,
      pendingCount,
    };
  });

  let bankBalanceBdt = 0;
  let cashBalanceBdt = 0;
  let pettyCashBalanceBdt = 0;
  for (const s of summaries) {
    if (s.account.type === 'bank') bankBalanceBdt += s.currentBalanceBdt;
    else if (s.account.type === 'cash') cashBalanceBdt += s.currentBalanceBdt;
    else if (s.account.type === 'petty_cash') pettyCashBalanceBdt += s.currentBalanceBdt;
  }

  let pendingMdApprovalOutflowBdt = 0;
  let pendingMdApprovalCount = 0;
  let pendingCustomerCollectionsBdt = 0;

  for (const e of entries) {
    if (e.status === 'void' || e.status === 'draft') continue;
    const amt = Number(e.amountBdt || 0);
    if (isFinanceEntryPendingMdApproval(e)) {
      pendingMdApprovalOutflowBdt += amt;
      pendingMdApprovalCount += 1;
    } else if (e.type === 'invoice_ar' && e.status === 'posted') {
      pendingCustomerCollectionsBdt += amt;
    }
  }

  return {
    accounts: summaries,
    bankBalanceBdt,
    cashBalanceBdt,
    pettyCashBalanceBdt,
    totalLiquidBalanceBdt: bankBalanceBdt + cashBalanceBdt + pettyCashBalanceBdt,
    pendingMdApprovalOutflowBdt,
    pendingMdApprovalCount,
    pendingCustomerCollectionsBdt,
  };
}

export interface FinancePaymentResolution {
  ok: boolean;
  code?: 'MD_APPROVAL_LOCKED' | 'INSUFFICIENT_BALANCE' | 'VALIDATION_ERROR';
  reason?: string;
  nextStatus?: FinanceEntryStatus;
  approvalStatus?: FinanceApprovalStatus;
  mdApprovalLockReason?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
}

export function resolveFinancePaymentExecution(input: {
  viewerRole: RoleLevel;
  viewerId: string;
  viewerName: string;
  entryType: FinanceEntryType;
  requestedStatus: FinanceEntryStatus;
  action?: 'settle' | 'void' | 'post' | 'md_approve_pay' | 'reject';
  amountBdt: number;
  accountId?: string | null;
  accounts: FinanceAccount[];
  entries: FinanceEntry[];
  existingEntry?: FinanceEntry;
  rejectionReason?: string;
  nowIso?: string;
}): FinancePaymentResolution {
  const now = input.nowIso || new Date().toISOString();
  const isMd = input.viewerRole === 'MD';

  // MD Reject flow for outgoing payments
  if (input.action === 'reject') {
    if (!isMd) {
      return {
        ok: false,
        code: 'MD_APPROVAL_LOCKED',
        reason: 'MD approval lock active: only Managing Director (MD) can reject or release pending payments.',
      };
    }
    const cleanReason = String(input.rejectionReason || '').trim() || 'Rejected by Managing Director.';
    return {
      ok: true,
      nextStatus: 'void',
      approvalStatus: 'rejected',
      mdApprovalLockReason: cleanReason,
      approvedById: input.viewerId,
      approvedByName: input.viewerName,
      approvedAt: now,
    };
  }

  // Incoming money (Receive Money Into / Customer Bills)
  if (isFinanceIncomeType(input.entryType)) {
    return {
      ok: true,
      nextStatus:
        input.action === 'settle'
          ? 'settled'
          : input.action === 'void'
          ? 'void'
          : input.action === 'post'
          ? 'posted'
          : input.requestedStatus,
      approvalStatus: 'not_required',
      mdApprovalLockReason: null,
      approvedById: input.existingEntry?.approvedById ?? null,
      approvedByName: input.existingEntry?.approvedByName ?? null,
      approvedAt: input.existingEntry?.approvedAt ?? null,
    };
  }

  if (!isFinanceOutflowType(input.entryType)) {
    return {
      ok: true,
      nextStatus: input.requestedStatus,
      approvalStatus: 'not_required',
      mdApprovalLockReason: null,
    };
  }

  if (input.action === 'void') {
    return {
      ok: true,
      nextStatus: 'void',
      approvalStatus: input.existingEntry?.approvalStatus || 'not_required',
      mdApprovalLockReason: input.existingEntry?.mdApprovalLockReason ?? null,
    };
  }

  const wantsDeduction =
    input.action === 'settle' ||
    input.action === 'md_approve_pay' ||
    input.requestedStatus === 'settled';

  if (wantsDeduction) {
    const alreadyMdApproved = input.existingEntry?.approvalStatus === 'md_approved';
    if (!isMd && !alreadyMdApproved) {
      return {
        ok: false,
        code: 'MD_APPROVAL_LOCKED',
        reason:
          'MD approval lock active: Managing Director approval is required before paying and deducting money from this account.',
      };
    }

    // Verify account exists, is active, and has enough balance
    const targetAccId = input.accountId ?? input.existingEntry?.accountId;
    const targetAccount = input.accounts.find((a) => a.id === targetAccId);
    if (!targetAccount) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'Select a valid Bank, Cash, or Petty Cash account to pay from.',
      };
    }
    if (!targetAccount.active) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: `Account "${targetAccount.name}" is inactive. Activate it before paying.`,
      };
    }

    const balances = computeAccountBalances(
      [targetAccount],
      input.existingEntry
        ? input.entries.filter((e) => e.id !== input.existingEntry!.id)
        : input.entries
    );
    const available = balances.accounts[0]?.currentBalanceBdt ?? 0;
    if (input.amountBdt > available) {
      return {
        ok: false,
        code: 'INSUFFICIENT_BALANCE',
        reason: `Insufficient balance in "${targetAccount.name}" (Available: BDT ${available.toLocaleString()}, Required: BDT ${input.amountBdt.toLocaleString()}).`,
      };
    }

    return {
      ok: true,
      nextStatus: 'settled',
      approvalStatus: 'md_approved',
      mdApprovalLockReason: null,
      approvedById: isMd ? input.viewerId : input.existingEntry?.approvedById || input.viewerId,
      approvedByName: isMd ? input.viewerName : input.existingEntry?.approvedByName || input.viewerName,
      approvedAt: isMd ? now : input.existingEntry?.approvedAt || now,
    };
  }

  // Creating/updating an outgoing expense/bill without immediate settlement
  if (input.requestedStatus === 'draft') {
    return {
      ok: true,
      nextStatus: 'draft',
      approvalStatus: 'pending_md',
      mdApprovalLockReason: 'Draft expense · requires MD approval before payment deduction.',
    };
  }

  return {
    ok: true,
    nextStatus: 'posted',
    approvalStatus: isMd && input.existingEntry?.approvalStatus === 'md_approved' ? 'md_approved' : 'pending_md',
    mdApprovalLockReason:
      isMd && input.existingEntry?.approvalStatus === 'md_approved'
        ? null
        : 'Locked for payment until Managing Director (MD) approves deduction.',
  };
}

export function validateFinanceTransferDraft(input: {
  companyId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  accounts: FinanceAccount[];
  currentBalances: Map<string, number>;
}): { ok: boolean; reason?: string } {
  if (!input.fromAccountId) {
    return { ok: false, reason: 'Select source account (From Account).' };
  }
  if (!input.toAccountId) {
    return { ok: false, reason: 'Select destination account (To Account).' };
  }
  if (input.fromAccountId === input.toAccountId) {
    return { ok: false, reason: 'From Account and To Account must be different accounts.' };
  }
  const amt = Number(input.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, reason: 'Transfer amount must be greater than zero.' };
  }
  const fromAcc = input.accounts.find((a) => a.id === input.fromAccountId && a.companyId === input.companyId);
  const toAcc = input.accounts.find((a) => a.id === input.toAccountId && a.companyId === input.companyId);
  if (!fromAcc || !toAcc) {
    return { ok: false, reason: 'Selected accounts do not belong to the active company.' };
  }
  if (!fromAcc.active || !toAcc.active) {
    return { ok: false, reason: 'Both accounts must be active to perform an internal transfer.' };
  }
  const available = input.currentBalances.get(fromAcc.id) ?? fromAcc.openingBalanceBdt;
  if (amt > available) {
    return {
      ok: false,
      reason: `Insufficient balance in source account "${fromAcc.name}" (Available: BDT ${available.toLocaleString()}, Required: BDT ${amt.toLocaleString()}).`,
    };
  }
  return { ok: true };
}



