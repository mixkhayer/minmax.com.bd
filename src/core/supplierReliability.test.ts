import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVendorBreakdownRows,
  buildVendorReliabilityMetrics,
  buildVendorThresholdNotifications,
  computeVendorBreakdownTotals,
  computeVendorTier,
  evaluateVendorSlaBreaches,
  filterVendorMetricsByRanking,
  isTopPerformerVendor,
  reconcileAllVendorSlaAlerts,
  recordVendorDeliveryInspection,
  selectProcurementManagers,
  summarizeVendorReliability,
} from './supplierReliability';
import { Employee, NotificationItem, VendorReliabilityRecord } from './types';

const SAMPLE_VENDORS: VendorReliabilityRecord[] = [
  {
    id: 'vnd-1',
    companyId: 'comp-rack',
    vendorCode: 'VND-STEEL-01',
    vendorName: 'BSRM Coil & Section Mill',
    materialCategory: 'Steel Coil & Sections',
    location: 'Chattogram',
    totalDeliveries: 50,
    onTimeDeliveries: 48,
    totalUnitsSupplied: 10000,
    defectiveUnits: 85,
    onTimeDeliveryPct: 96.0,
    defectRatePct: 0.85,
    avgLeadTimeDays: 4,
    lastDeliveryAt: '2026-12-08T10:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-12-08T10:00:00.000Z',
    syncStatus: 'synced',
  },
  {
    id: 'vnd-2',
    companyId: 'comp-rack',
    vendorCode: 'VND-COAT-02',
    vendorName: 'Jotun Powder Coatings BD',
    materialCategory: 'Coatings & Consumables',
    location: 'Gazipur',
    totalDeliveries: 20,
    onTimeDeliveries: 16,
    totalUnitsSupplied: 2000,
    defectiveUnits: 90,
    onTimeDeliveryPct: 80.0,
    defectRatePct: 4.5,
    avgLeadTimeDays: 6,
    lastDeliveryAt: '2026-12-05T10:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    syncStatus: 'synced',
  },
  {
    id: 'vnd-3',
    companyId: 'comp-rack',
    vendorCode: 'VND-EDGE-03',
    vendorName: 'Borderline Steel Mill',
    materialCategory: 'Steel Coil & Sections',
    location: 'Dhaka',
    totalDeliveries: 25,
    onTimeDeliveries: 23,
    totalUnitsSupplied: 5000,
    defectiveUnits: 40,
    onTimeDeliveryPct: 92.0,
    defectRatePct: 0.8,
    avgLeadTimeDays: 4,
    lastDeliveryAt: '2026-12-08T10:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-12-08T10:00:00.000Z',
    syncStatus: 'synced',
  },
];

const SAMPLE_EMPLOYEES: Employee[] = [
  {
    id: 'emp-scm-head',
    companyId: 'comp-rack',
    employeeCode: 'MM-007',
    nameEn: 'Md. Juel Hossain',
    nameBn: 'মোঃ জুয়েল হোসেন',
    email: 'scm@minmaxbd.net',
    phone: '+8801711000007',
    departmentId: 'dept-scm',
    subDepartmentId: null,
    positionTitleEn: 'Head of Supply Chain & Procurement',
    positionTitleBn: 'সাপ্লাই চেইন প্রধান',
    role: 'DEPT_HEAD',
    supervisorId: 'emp-002',
    location: 'Gazipur',
    joinDate: '2018-01-01',
    leaveBalanceDays: 14,
    salaryBdt: 120000,
    bankAccountMasked: '****1007',
    nidMasked: '****9007',
    kpiScore: 92,
    onLeave: false,
    delegateEmployeeId: null,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    syncStatus: 'synced',
  },
  {
    id: 'emp-prc-lead',
    companyId: 'comp-rack',
    employeeCode: 'MM-059',
    nameEn: 'Farhan Procurement Lead',
    nameBn: 'ফারহান',
    email: 'prc.lead@minmax.demo',
    phone: '+8801711000059',
    departmentId: 'dept-scm',
    subDepartmentId: 'sub-scm-prc',
    positionTitleEn: 'Procurement Lead',
    positionTitleBn: 'ক্রয় প্রধান',
    role: 'SECTION_LEAD',
    supervisorId: 'emp-scm-head',
    location: 'Gazipur',
    joinDate: '2020-01-01',
    leaveBalanceDays: 12,
    salaryBdt: 75000,
    bankAccountMasked: '****1059',
    nidMasked: '****9059',
    kpiScore: 89,
    onLeave: false,
    delegateEmployeeId: null,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    syncStatus: 'synced',
  },
  {
    id: 'emp-prc-staff',
    companyId: 'comp-rack',
    employeeCode: 'MM-060',
    nameEn: 'Jannat Procurement Officer',
    nameBn: 'জান্নাত',
    email: 'prc.staff@minmax.demo',
    phone: '+8801711000060',
    departmentId: 'dept-scm',
    subDepartmentId: 'sub-scm-prc',
    positionTitleEn: 'Procurement Officer',
    positionTitleBn: 'ক্রয় কর্মকর্তা',
    role: 'STAFF',
    supervisorId: 'emp-prc-lead',
    location: 'Gazipur',
    joinDate: '2022-01-01',
    leaveBalanceDays: 10,
    salaryBdt: 45000,
    bankAccountMasked: '****1060',
    nidMasked: '****9060',
    kpiScore: 85,
    onLeave: false,
    delegateEmployeeId: null,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    syncStatus: 'synced',
  },
];

test('computeVendorTier classifies Preferred, Watchlist, and Critical thresholds accurately', () => {
  assert.equal(computeVendorTier(96.0, 0.85), 'Preferred');
  assert.equal(computeVendorTier(88.0, 2.5), 'Watchlist');
  assert.equal(computeVendorTier(80.0, 4.5), 'Critical');
});

test('buildVendorReliabilityMetrics filters, sorts, and summarizes vendor reliability', () => {
  const sortedByDefect = buildVendorReliabilityMetrics(SAMPLE_VENDORS.slice(0, 2), 'all', 'highest_defect');
  assert.equal(sortedByDefect[0].vendorCode, 'VND-COAT-02');
  assert.equal(sortedByDefect[0].defectRatePct, 4.5);
  assert.equal(sortedByDefect[0].tier, 'Critical');

  const steelOnly = buildVendorReliabilityMetrics(SAMPLE_VENDORS.slice(0, 2), 'Steel Coil & Sections', 'reliability');
  assert.equal(steelOnly.length, 1);
  assert.equal(steelOnly[0].onTimeDeliveryPct, 96);

  const summary = summarizeVendorReliability(sortedByDefect);
  assert.equal(summary.vendorCount, 2);
  assert.equal(summary.totalDeliveries, 70);
  assert.equal(summary.avgOnTimeDeliveryPct, 91.4);
  assert.equal(summary.preferredVendorCount, 1);
});

test('recordVendorDeliveryInspection updates on-time and defect percentages monotonically', () => {
  const updated = recordVendorDeliveryInspection(SAMPLE_VENDORS[1], {
    deliveredOnTime: true,
    unitsReceived: 500,
    defectiveUnits: 0,
    nowIso: '2026-12-09T09:00:00.000Z',
  });
  assert.equal(updated.totalDeliveries, 21);
  assert.equal(updated.onTimeDeliveries, 17);
  assert.equal(updated.onTimeDeliveryPct, 81.0);
  assert.equal(updated.totalUnitsSupplied, 2500);
  assert.equal(updated.defectRatePct, 3.6);
});

test('selectProcurementManagers targets active SCM dept heads and procurement leads cleanly', () => {
  const managers = selectProcurementManagers(SAMPLE_EMPLOYEES);
  assert.deepEqual(
    managers.map((m) => m.id),
    ['emp-scm-head', 'emp-prc-lead']
  );
});

test('evaluateVendorSlaBreaches detects vendors strictly below 92% and triggers procurement alerts on threshold drop', () => {
  const breaches = evaluateVendorSlaBreaches(SAMPLE_VENDORS);
  assert.equal(breaches.length, 1);
  assert.equal(breaches[0].vendorId, 'vnd-2');
  assert.equal(breaches[0].severity, 'critical');
  assert.equal(breaches[0].deficitPct, 12.0);

  // Drop borderline vendor from 92.0% -> 88.5% via delayed delivery -> must alert both managers
  const dropped = recordVendorDeliveryInspection(SAMPLE_VENDORS[2], {
    deliveredOnTime: false,
    unitsReceived: 100,
    defectiveUnits: 2,
    nowIso: '2026-12-09T10:00:00.000Z',
  });
  assert.equal(dropped.onTimeDeliveryPct, 88.5);

  const notifs = buildVendorThresholdNotifications({
    vendor: dropped,
    previousOnTimePct: 92.0,
    deliveredOnTime: false,
    employees: SAMPLE_EMPLOYEES,
    existingNotifications: [],
    nowIso: '2026-12-09T10:00:00.000Z',
  });
  assert.equal(notifs.length, 2);
  assert.equal(notifs[0].category, 'sla_alert');
  assert.equal(notifs[0].linkModule, 'supply-chain');
  assert.equal(notifs[0].linkEntityId, 'vnd-3');
  assert.match(notifs[0].titleEn, /< 92%/);

  // Reconcile avoids duplicates once already alerted
  const existing: NotificationItem[] = [...notifs];
  const extra = reconcileAllVendorSlaAlerts({
    vendors: [SAMPLE_VENDORS[0], dropped],
    employees: SAMPLE_EMPLOYEES,
    existingNotifications: existing,
    forceNotifyUnread: true,
  });
  assert.equal(extra.length, 0);
});

test('isTopPerformerVendor and filterVendorMetricsByRanking enforce strict >95% on-time and <1% defect', () => {
  assert.equal(isTopPerformerVendor({ onTimeDeliveryPct: 95.1, defectRatePct: 0.99 }), true);
  assert.equal(isTopPerformerVendor({ onTimeDeliveryPct: 95.0, defectRatePct: 0.5 }), false);
  assert.equal(isTopPerformerVendor({ onTimeDeliveryPct: 98.0, defectRatePct: 1.0 }), false);

  const allMetrics = buildVendorReliabilityMetrics(SAMPLE_VENDORS, 'all', 'reliability');
  const top = filterVendorMetricsByRanking(allMetrics, 'top_performers');
  assert.equal(top.length, 1);
  assert.equal(top[0].vendorCode, 'VND-STEEL-01');

  const below = filterVendorMetricsByRanking(allMetrics, 'below_sla');
  assert.equal(below.length, 1);
  assert.equal(below[0].vendorCode, 'VND-COAT-02');
});

test('buildVendorBreakdownRows and computeVendorBreakdownTotals compute passed/defective units, late deliveries, and SLA delta', () => {
  const metrics = buildVendorReliabilityMetrics(SAMPLE_VENDORS, 'all', 'reliability');
  const rows = buildVendorBreakdownRows(metrics);
  assert.equal(rows.length, 3);

  const bsrm = rows.find((r) => r.vendorCode === 'VND-STEEL-01')!;
  assert.equal(bsrm.lateDeliveries, 2);
  assert.equal(bsrm.passedUnits, 9915);
  assert.equal(bsrm.defectiveUnits, 85);
  assert.equal(bsrm.slaDeltaPct, 4.0);

  const jotun = rows.find((r) => r.vendorCode === 'VND-COAT-02')!;
  assert.equal(jotun.lateDeliveries, 4);
  assert.equal(jotun.passedUnits, 1910);
  assert.equal(jotun.slaDeltaPct, -12.0);

  const totals = computeVendorBreakdownTotals(rows);
  assert.equal(totals.totalDeliveries, 95);
  assert.equal(totals.totalLateDeliveries, 8);
  assert.equal(totals.totalUnitsSupplied, 17000);
  assert.equal(totals.totalDefectiveUnits, 215);
  assert.equal(totals.totalPassedUnits, 16785);
});


