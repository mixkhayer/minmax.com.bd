import test from 'node:test';
import assert from 'node:assert/strict';
import {
  easeOutCubic,
  formatCounterDisplay,
  interpolateCounterValue,
} from './animatedCounter';
import {
  buildMonthlySalarySheetCsv,
  canExportCompanySalarySheet,
  isValidSalaryMonth,
  sanitizeCsvCell,
} from './payrollCsv';
import type { SanitizedEmployee } from './rbac';

function makeEmployee(overrides: Partial<SanitizedEmployee> = {}): SanitizedEmployee {
  return {
    id: 'emp-1',
    companyId: 'comp-rack',
    employeeCode: 'MM-001',
    nameEn: 'Tariqul Islam',
    nameBn: 'তারিকুল ইসলাম',
    positionTitleEn: 'Accounts Manager',
    positionTitleBn: 'হিসাব ব্যবস্থাপক',
    departmentId: 'dept-accounts',
    subDepartmentId: null,
    supervisorId: null,
    delegateEmployeeId: null,
    role: 'DEPT_HEAD',
    email: 'tariq@minmaxbd.net',
    phone: '+8801711000001',
    location: 'Dhaka HQ',
    joinDate: '2023-01-15',
    status: 'active',
    onLeave: false,
    kpiScore: 92,
    leaveBalanceDays: 12,
    salaryBdt: 85000,
    bankAccountMasked: '•••• 4821',
    nidMasked: '•••• 9012',
    compensationRedacted: false,
    showOnWebsite: false,
    syncStatus: 'synced',
    createdAt: '2023-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
    ...overrides,
  };
}

test('easeOutCubic clamps bounds and follows ease-out curve', () => {
  assert.equal(easeOutCubic(-0.5), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(1.5), 1);
  const mid = easeOutCubic(0.5);
  assert.equal(mid, 0.875);
});

test('interpolateCounterValue moves smoothly and guards invalid numbers', () => {
  assert.equal(interpolateCounterValue(0, 100, 0), 0);
  assert.equal(interpolateCounterValue(0, 100, 0.5), 87.5);
  assert.equal(interpolateCounterValue(0, 100, 1), 100);
  assert.equal(interpolateCounterValue(Number.NaN, 50, 1), 50);
  assert.equal(interpolateCounterValue(20, Number.POSITIVE_INFINITY, 1), 0);
});

test('formatCounterDisplay supports integers, decimals, prefixes and suffixes', () => {
  assert.equal(formatCounterDisplay(1234.6), '1,235');
  assert.equal(formatCounterDisplay(94.23, { decimals: 1, suffix: '%' }), '94.2%');
  assert.equal(formatCounterDisplay(125000, { prefix: '৳' }), '৳125,000');
  assert.equal(formatCounterDisplay(12, { useGrouping: false }), '12');
});

test('sanitizeCsvCell escapes quotes, commas, and guards formula injection', () => {
  assert.equal(sanitizeCsvCell('Plain Name'), 'Plain Name');
  assert.equal(sanitizeCsvCell('Rack, "Heavy"'), '"Rack, ""Heavy"""');
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('+8801711'), "'+8801711");
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvCell(45000), '45000');
  assert.equal(sanitizeCsvCell(null), '');
});

test('canExportCompanySalarySheet strictly enforces RBAC roles', () => {
  assert.equal(
    canExportCompanySalarySheet({ role: 'MD', departmentId: 'dept-mgmt' }, true),
    true
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'DEPT_HEAD', departmentId: 'dept-accounts' }, true),
    true
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'DEPT_HEAD', departmentId: 'dept-hr' }, true),
    true
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'INTERNAL_AUDIT', departmentId: 'dept-mgmt' }, true),
    true
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'DEPT_HEAD', departmentId: 'dept-prod' }, true),
    false
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'STAFF', departmentId: 'dept-accounts' }, true),
    false
  );
  assert.equal(
    canExportCompanySalarySheet({ role: 'MD', departmentId: 'dept-mgmt' }, false),
    false
  );
  assert.equal(
    canExportCompanySalarySheet(
      {
        role: 'EXTERNAL_AUDITOR',
        departmentId: 'dept-mgmt',
        accessExpiresAt: '2020-01-01T00:00:00.000Z',
      },
      true,
      '2026-05-01T00:00:00.000Z'
    ),
    false
  );
});

test('buildMonthlySalarySheetCsv omits redacted rows, counts attendance, and totals gross payroll', () => {
  const departments = [
    { id: 'dept-accounts', nameEn: 'Accounts & Finance', code: 'ACC' },
    { id: 'dept-prod', nameEn: 'Factory & Production', code: 'PRD' },
  ];
  const employees: SanitizedEmployee[] = [
    makeEmployee({ id: 'e1', employeeCode: 'MM-010', departmentId: 'dept-accounts', salaryBdt: 90000 }),
    makeEmployee({
      id: 'e2',
      employeeCode: 'MM-020',
      nameEn: 'Karim, Welder',
      departmentId: 'dept-prod',
      role: 'STAFF',
      salaryBdt: 32000,
      bankAccountMasked: '•••• Restricted',
    }),
    makeEmployee({
      id: 'e3',
      employeeCode: 'MM-030',
      departmentId: 'dept-prod',
      role: 'STAFF',
      salaryBdt: null,
      compensationRedacted: true,
    }),
    makeEmployee({
      id: 'e4',
      employeeCode: 'MM-040',
      status: 'exited',
      salaryBdt: 50000,
    }),
  ];
  const attendanceRecords = [
    { employeeId: 'e1', date: '2026-05-01', status: 'Present' as const },
    { employeeId: 'e1', date: '2026-05-02', status: 'Late' as const },
    { employeeId: 'e1', date: '2026-04-30', status: 'Absent' as const }, // different month ignored
    { employeeId: 'e2', date: '2026-05-01', status: 'Absent' as const },
  ];

  const result = buildMonthlySalarySheetCsv({
    month: '2026-05',
    employees,
    departments,
    attendanceRecords,
    companyLabel: 'MinMax Rack Industry Ltd.',
  });

  assert.equal(isValidSalaryMonth('2026-05'), true);
  assert.equal(isValidSalaryMonth('2026-13'), false);
  assert.equal(result.filename, 'minmax-salary-sheet-2026-05.csv');
  assert.equal(result.rowCount, 2);
  assert.equal(result.skippedRedactedCount, 1);
  assert.equal(result.totalGrossSalaryBdt, 122000);
  assert.ok(result.csv.startsWith('\uFEFFMonth,Company,'));
  assert.ok(result.csv.includes('"Karim, Welder"'));
  assert.ok(!result.csv.includes('MM-030'));
  assert.ok(!result.csv.includes('MM-040'));
  assert.ok(!result.csv.includes('Restricted'));
  assert.ok(result.csv.includes('TOTAL,2 authorized employees'));
  assert.ok(result.csv.includes(',122000,'));
  assert.ok(result.csv.includes('1 restricted record(s) omitted'));
});
