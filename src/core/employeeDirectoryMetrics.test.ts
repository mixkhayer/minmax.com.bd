import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyDepartmentTier,
  computeHeadcountGrowthTrend,
  computeWeeklyAttendanceTrend,
  groupDepartmentsByTier,
} from './employeeDirectoryMetrics';

test('groupDepartmentsByTier groups active divisions by tier, orders operations ENG -> SCM -> PRD -> QC, and excludes obsolete units', () => {
  const departments = [
    { id: 'dept-qc', code: 'QC', nameEn: 'Quality Control', nameBn: 'মান নিয়ন্ত্রণ' },
    { id: 'dept-dummy-old', code: 'OLD', nameEn: 'Legacy Obsolete Unit', nameBn: 'পুরাতন' },
    { id: 'dept-prod', code: 'PRD', nameEn: 'Factory & Production', nameBn: 'কারখানা ও উৎপাদন' },
    { id: 'dept-sales', code: 'SLS', nameEn: 'Sales & Marketing', nameBn: 'বিক্রয় ও মার্কেটিং' },
    { id: 'dept-scm', code: 'SCM', nameEn: 'Supply Chain & Procurement', nameBn: 'সরবরাহ ও ক্রয়' },
    { id: 'dept-mgmt', code: 'MGT', nameEn: 'Management Office', nameBn: 'ব্যবস্থাপনা দপ্তর' },
    { id: 'dept-eng', code: 'ENG', nameEn: 'Engineering & Design', nameBn: 'ডিজাইন ও ইঞ্জিনিয়ারিং' },
    { id: 'dept-custom', code: 'RND', nameEn: 'Special Projects', nameBn: 'বিশেষ প্রকল্প' },
  ];

  const counts = new Map([
    ['dept-mgmt', 2],
    ['dept-sales', 3],
    ['dept-eng', 4],
    ['dept-scm', 2],
    ['dept-prod', 7],
    ['dept-qc', 1],
    ['dept-custom', 1],
    ['dept-dummy-old', 9],
  ]);

  const groups = groupDepartmentsByTier(departments, counts);
  assert.deepEqual(groups.map((g) => g.key), ['executive', 'commercial', 'operations', 'other']);
  assert.equal(groups.find((g) => g.key === 'operations')?.totalHeadcount, 14);
  assert.deepEqual(
    groups.find((g) => g.key === 'operations')?.items.map((i) => i.dept.id),
    ['dept-eng', 'dept-scm', 'dept-prod', 'dept-qc']
  );
  assert.equal(
    groups.flatMap((g) => g.items).some((i) => i.dept.id === 'dept-dummy-old'),
    false
  );
  assert.equal(classifyDepartmentTier({ id: 'dept-hr', code: 'HR' }), 'executive');
});

test('computeWeeklyAttendanceTrend calculates accurate per-day rates and leaves missing days null', () => {
  const records = [
    { date: '2026-12-28', status: 'Present' as const },
    { date: '2026-12-28', status: 'Absent' as const },
    { date: '2026-12-30', status: 'Present' as const },
    { date: '2026-12-30', status: 'Late' as const },
  ];

  const trend = computeWeeklyAttendanceTrend(records, '2026-12-30');
  assert.equal(trend.points.length, 7);
  assert.equal(trend.hasAnyData, true);
  assert.equal(trend.points[4].value, 50); // Dec 28: 1/2
  assert.equal(trend.points[5].value, null); // Dec 29: no logs
  assert.equal(trend.points[6].value, 100); // Dec 30: 2/2
  assert.equal(trend.deltaPct, 50);

  const empty = computeWeeklyAttendanceTrend([], '2026-12-30');
  assert.equal(empty.hasAnyData, false);
  assert.equal(empty.deltaPct, null);
});

test('computeHeadcountGrowthTrend computes cumulative active headcount by joinDate and excludes exited staff', () => {
  const employees = [
    { joinDate: '2025-01-01', status: 'active' as const },
    { joinDate: '2026-12-10', status: 'active' as const },
    { joinDate: '2026-12-28', status: 'on_leave' as const },
    { joinDate: '2026-01-01', status: 'exited' as const },
  ];

  const trend = computeHeadcountGrowthTrend(employees, 6, '2026-12-30');
  assert.equal(trend.points.length, 6);
  assert.equal(trend.points[0].value, 1); // ~Nov 25: only 2025-01-01 joined
  assert.equal(trend.points[5].value, 3); // Dec 30: 3 non-exited staff
  assert.equal(trend.delta, 2);
});
