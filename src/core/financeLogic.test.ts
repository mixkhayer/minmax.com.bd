import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompanyFinanceBreakdown,
  buildFinancePdfReportSummary,
  computeAccountBalances,
  computeFinanceSummary,
  filterFinanceEntriesByDateRange,
  resolveFinancePaymentExecution,
  validateFinanceAccountDraft,
  validateFinanceAccountSelection,
  validateFinanceEntryDraft,
} from './financeLogic';
import { CompanyEntity, FinanceAccount, FinanceEntry, InterCompanyTransaction } from './types';

const now = '2026-12-08T00:00:00.000Z';

const SAMPLE_ACCOUNTS: FinanceAccount[] = [
  {
    id: 'acc-bank',
    companyId: 'comp-rack',
    name: 'Main Bank Account',
    type: 'bank',
    openingBalanceBdt: 1000000,
    active: true,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
  {
    id: 'acc-petty',
    companyId: 'comp-rack',
    name: 'Factory Petty Cash',
    type: 'petty_cash',
    openingBalanceBdt: 50000,
    active: true,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
  {
    id: 'acc-old',
    companyId: 'comp-rack',
    name: 'Closed Cash Desk',
    type: 'cash',
    openingBalanceBdt: 0,
    active: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
];

const SAMPLE_ENTRIES: FinanceEntry[] = [
  {
    id: 'fin-1',
    entryNumber: 'INV-2026-101',
    companyId: 'comp-rack',
    type: 'invoice_ar',
    counterpartyName: 'Beximco Logistics',
    category: 'Rack Sales',
    referenceNo: 'QT-2026-1042',
    description: 'Selective pallet rack phase 1',
    amount: 1000000,
    currency: 'BDT',
    amountBdt: 1000000,
    vatBdt: 75000,
    status: 'posted',
    dueDate: '2026-12-20',
    settledAt: null,
    accountId: 'acc-bank',
    accountName: 'Main Bank Account',
    accountType: 'bank',
    createdById: 'emp-1',
    createdByName: 'Accounts Head',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
  {
    id: 'fin-2',
    entryNumber: 'BILL-2026-201',
    companyId: 'comp-rack',
    type: 'bill_ap',
    counterpartyName: 'Chattogram Steel Rolling',
    category: 'Steel / Raw Materials',
    referenceNo: 'PO-2026-88',
    description: '2.0mm CRCA coils',
    amount: 400000,
    currency: 'BDT',
    amountBdt: 400000,
    vatBdt: 0,
    status: 'posted',
    dueDate: '2026-12-18',
    settledAt: null,
    accountId: 'acc-bank',
    accountName: 'Main Bank Account',
    accountType: 'bank',
    approvalStatus: 'pending_md',
    createdById: 'emp-1',
    createdByName: 'Accounts Head',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
  {
    id: 'fin-3',
    entryNumber: 'INV-2026-102',
    companyId: 'comp-furn',
    type: 'invoice_ar',
    counterpartyName: 'Pharma Lab Ltd',
    category: 'Lab Furniture',
    referenceNo: 'QT-2026-2010',
    description: 'Cleanroom workbenches',
    amount: 300000,
    currency: 'BDT',
    amountBdt: 300000,
    vatBdt: 22500,
    status: 'settled',
    dueDate: '2026-12-10',
    settledAt: now,
    createdById: 'emp-2',
    createdByName: 'Director',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
];

const SAMPLE_IC: InterCompanyTransaction[] = [
  {
    id: 'ic-1',
    fromCompanyId: 'comp-rack',
    toCompanyId: 'comp-furn',
    referenceNumber: 'IC-001',
    description: 'Shared powder coating job',
    amountBdt: 150000,
    eliminatedInConsolidation: true,
    transactionDate: '2026-12-05',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  },
];

test('computeFinanceSummary calculates AR/AP/VAT and deducts inter-company eliminations in consolidated mode', () => {
  const single = computeFinanceSummary(SAMPLE_ENTRIES.slice(0, 2), SAMPLE_IC, false);
  assert.equal(single.receivablesPostedBdt, 1000000);
  assert.equal(single.payablesOpenBdt, 400000);
  assert.equal(single.eliminatedInterCompanyBdt, 0);
  assert.equal(single.netOperatingPositionBdt, 600000);

  const consolidated = computeFinanceSummary(SAMPLE_ENTRIES, SAMPLE_IC, true);
  assert.equal(consolidated.eliminatedInterCompanyBdt, 150000);
  assert.equal(consolidated.grossRevenueBdt, 1150000); // 1,000,000 + 300,000 - 150,000
  assert.equal(consolidated.netOperatingPositionBdt, 750000);
  assert.equal(consolidated.vatCollectedBdt, 97500);
});

test('buildCompanyFinanceBreakdown summarizes each MinMax Family entity cleanly', () => {
  const companies = [
    { id: 'comp-rack', code: 'MMR', nameEn: 'MinMax Rack Industry Ltd.' },
    { id: 'comp-furn', code: 'MMF', nameEn: 'MinMax Furniture' },
  ] as CompanyEntity[];
  const rows = buildCompanyFinanceBreakdown(SAMPLE_ENTRIES, companies);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].netBdt, 600000);
  assert.equal(rows[1].netBdt, 300000);
});

test('validateFinanceEntryDraft blocks zero amounts and missing fields', () => {
  assert.equal(validateFinanceEntryDraft({ companyId: 'comp-rack', counterpartyName: '', description: 'Test', amount: 100 }).ok, false);
  assert.equal(validateFinanceEntryDraft({ companyId: 'comp-rack', counterpartyName: 'Client', description: 'Rack', amount: 0 }).ok, false);
  assert.equal(validateFinanceEntryDraft({ companyId: 'comp-rack', counterpartyName: 'Client', description: 'Rack', amount: 50000 }).ok, true);
});

test('filterFinanceEntriesByDateRange filters inclusively and rejects inverted dates', () => {
  const inverted = filterFinanceEntriesByDateRange(SAMPLE_ENTRIES, '2026-12-22', '2026-12-10');
  assert.equal(inverted.ok, false);
  assert.match(inverted.error || '', /cannot be after/);

  const midDecember = filterFinanceEntriesByDateRange(SAMPLE_ENTRIES, '2026-12-15', '2026-12-20');
  assert.equal(midDecember.ok, true);
  assert.equal(midDecember.entries.length, 2);
});

test('buildFinancePdfReportSummary supports cost-center and company grouping with subtotals', () => {
  const costGrouped = buildFinancePdfReportSummary({
    entries: SAMPLE_ENTRIES,
    interCompanyTxs: SAMPLE_IC,
    consolidatedMode: true,
    activeCompanyId: 'comp-rack',
    dateFrom: '2026-12-01',
    dateTo: '2026-12-31',
    groupBy: 'cost_center',
  });
  assert.equal(costGrouped.dateRangeLabel, '2026-12-01 to 2026-12-31');
  assert.equal(costGrouped.groups.length, 2);
  assert.equal(costGrouped.groups[0].groupKey, 'CC-100 · Projects & Commercial');
  assert.equal(costGrouped.groups[0].subtotalAmountBdt, 1300000);
  assert.equal(costGrouped.groups[1].groupKey, 'CC-300 · Plant & Manufacturing');
  assert.equal(costGrouped.groups[1].subtotalAmountBdt, 400000);

  const entityGrouped = buildFinancePdfReportSummary({
    entries: SAMPLE_ENTRIES,
    interCompanyTxs: SAMPLE_IC,
    consolidatedMode: true,
    activeCompanyId: 'comp-rack',
    companyNameMap: {
      'comp-rack': 'MinMax Rack Industry Ltd.',
      'comp-furn': 'MinMax Furniture',
    },
    groupBy: 'company',
  });
  assert.equal(entityGrouped.groups.length, 2);
  assert.equal(entityGrouped.groups[0].groupLabel, 'MinMax Rack Industry Ltd.');
  assert.equal(entityGrouped.groups[0].subtotalAmountBdt, 1400000);
});

test('validateFinanceAccountDraft & validateFinanceAccountSelection enforce active accounts and positive opening balances', () => {
  assert.equal(validateFinanceAccountDraft({ companyId: 'comp-rack', name: '', type: 'bank', openingBalanceBdt: 0 }).ok, false);
  assert.equal(validateFinanceAccountDraft({ companyId: 'comp-rack', name: 'Office Cash', type: 'cash', openingBalanceBdt: -100 }).ok, false);
  assert.equal(validateFinanceAccountDraft({ companyId: 'comp-rack', name: 'Office Cash', type: 'cash', openingBalanceBdt: 25000 }).ok, true);

  assert.equal(
    validateFinanceAccountSelection({
      companyId: 'comp-rack',
      type: 'collection',
      accountId: '',
      accounts: SAMPLE_ACCOUNTS,
    }).ok,
    false
  );
  assert.equal(
    validateFinanceAccountSelection({
      companyId: 'comp-rack',
      type: 'expense',
      accountId: 'acc-old',
      accounts: SAMPLE_ACCOUNTS,
    }).ok,
    false
  );
  assert.equal(
    validateFinanceAccountSelection({
      companyId: 'comp-rack',
      type: 'collection',
      accountId: 'acc-bank',
      accounts: SAMPLE_ACCOUNTS,
    }).ok,
    true
  );
});

test('computeAccountBalances adds settled income and deducts only MD-approved outflows', () => {
  const colEntry: FinanceEntry = {
    ...SAMPLE_ENTRIES[0],
    id: 'fin-col-1',
    type: 'collection',
    status: 'settled',
    amount: 250000,
    amountBdt: 250000,
    accountId: 'acc-bank',
  };
  const approvedExp: FinanceEntry = {
    ...SAMPLE_ENTRIES[1],
    id: 'fin-exp-approved',
    type: 'expense',
    status: 'settled',
    approvalStatus: 'md_approved',
    amount: 10000,
    amountBdt: 10000,
    accountId: 'acc-petty',
  };
  // SAMPLE_ENTRIES[1] is pending_md (400,000 BDT) -> must NOT deduct from acc-bank!
  const summary = computeAccountBalances(SAMPLE_ACCOUNTS, [...SAMPLE_ENTRIES, colEntry, approvedExp]);

  const bank = summary.accounts.find((a) => a.account.id === 'acc-bank')!;
  assert.equal(bank.totalInflowBdt, 250000);
  assert.equal(bank.totalOutflowBdt, 0);
  assert.equal(bank.pendingOutflowBdt, 400000);
  assert.equal(bank.currentBalanceBdt, 1250000);

  const petty = summary.accounts.find((a) => a.account.id === 'acc-petty')!;
  assert.equal(petty.totalOutflowBdt, 10000);
  assert.equal(petty.currentBalanceBdt, 40000);
  assert.equal(summary.pendingMdApprovalCount, 1);
  assert.equal(summary.pendingMdApprovalOutflowBdt, 400000);
});

test('resolveFinancePaymentExecution enforces MD approval lock and guards against insufficient balance', () => {
  const nonMdAttempt = resolveFinancePaymentExecution({
    viewerRole: 'DEPT_HEAD',
    viewerId: 'emp-009',
    viewerName: 'Accounts Head',
    entryType: 'expense',
    requestedStatus: 'settled',
    action: 'settle',
    amountBdt: 20000,
    accountId: 'acc-petty',
    accounts: SAMPLE_ACCOUNTS,
    entries: SAMPLE_ENTRIES,
    existingEntry: SAMPLE_ENTRIES[1],
  });
  assert.equal(nonMdAttempt.ok, false);
  assert.equal(nonMdAttempt.code, 'MD_APPROVAL_LOCKED');

  const mdApproveOverdraft = resolveFinancePaymentExecution({
    viewerRole: 'MD',
    viewerId: 'emp-001',
    viewerName: 'Ruhul Amin Shoayeb',
    entryType: 'expense',
    requestedStatus: 'settled',
    action: 'md_approve_pay',
    amountBdt: 90000, // exceeds acc-petty 50,000 opening balance
    accountId: 'acc-petty',
    accounts: SAMPLE_ACCOUNTS,
    entries: SAMPLE_ENTRIES,
  });
  assert.equal(mdApproveOverdraft.ok, false);
  assert.equal(mdApproveOverdraft.code, 'INSUFFICIENT_BALANCE');

  const mdApproveValid = resolveFinancePaymentExecution({
    viewerRole: 'MD',
    viewerId: 'emp-001',
    viewerName: 'Ruhul Amin Shoayeb',
    entryType: 'bill_ap',
    requestedStatus: 'settled',
    action: 'md_approve_pay',
    amountBdt: 400000,
    accountId: 'acc-bank',
    accounts: SAMPLE_ACCOUNTS,
    entries: SAMPLE_ENTRIES,
    existingEntry: SAMPLE_ENTRIES[1],
  });
  assert.equal(mdApproveValid.ok, true);
  assert.equal(mdApproveValid.nextStatus, 'settled');
  assert.equal(mdApproveValid.approvalStatus, 'md_approved');
});


