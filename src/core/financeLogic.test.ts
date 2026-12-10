import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompanyFinanceBreakdown,
  computeFinanceSummary,
  validateFinanceEntryDraft,
} from './financeLogic';
import { CompanyEntity, FinanceEntry, InterCompanyTransaction } from './types';

const now = '2026-12-08T00:00:00.000Z';

const SAMPLE_ENTRIES: FinanceEntry[] = [
  {
    id: 'fin-1',
    entryNumber: 'INV-2026-101',
    companyId: 'comp-rack',
    type: 'invoice_ar',
    counterpartyName: 'Beximco Logistics',
    category: 'Pallet Rack Supply',
    referenceNo: 'QT-2026-1042',
    description: 'Selective pallet rack phase 1',
    amount: 1000000,
    currency: 'BDT',
    amountBdt: 1000000,
    vatBdt: 75000,
    status: 'posted',
    dueDate: '2026-12-20',
    settledAt: null,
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
    category: 'Raw Steel Coil',
    referenceNo: 'PO-2026-88',
    description: '2.0mm CRCA coils',
    amount: 400000,
    currency: 'BDT',
    amountBdt: 400000,
    vatBdt: 0,
    status: 'posted',
    dueDate: '2026-12-18',
    settledAt: null,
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
