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
