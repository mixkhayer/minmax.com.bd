import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ATTENDANCE_POLICY,
  buildEmployeeAttendanceSummaries,
  computeAttendanceDeductionBdt,
  computeKpiImpactForDecision,
  evaluateAttendancePunctuality,
  parseTimeToMinutes,
} from './attendancePolicy';
import { AttendanceRecord, Department } from './types';
import { SanitizedEmployee } from './rbac';

test('parseTimeToMinutes parses both 12-hour AM/PM and 24-hour biometric timestamps', () => {
  assert.equal(parseTimeToMinutes('09:00 AM'), 540);
  assert.equal(parseTimeToMinutes('09:45 AM'), 585);
  assert.equal(parseTimeToMinutes('17:30'), 1050);
  assert.equal(parseTimeToMinutes('12:00 AM'), 0);
  assert.equal(parseTimeToMinutes('12:15 PM'), 735);
  assert.equal(parseTimeToMinutes('invalid'), null);
});

test('evaluateAttendancePunctuality separates HQ (09:00) and Factory (08:30) shifts with grace period', () => {
  // HQ shift: 09:00 + 15m grace => 09:15 on time, 09:20 late (20 mins)
  const hqOnTime = evaluateAttendancePunctuality({ punchIn: '09:15 AM', location: 'HQ' });
  assert.equal(hqOnTime.status, 'Present');
  assert.equal(hqOnTime.lateMinutes, 0);

  const hqLate = evaluateAttendancePunctuality({ punchIn: '09:35 AM', location: 'HQ' });
  assert.equal(hqLate.status, 'Late');
  assert.equal(hqLate.lateMinutes, 35);

  // Factory shift: 08:30 + 15m grace => 08:50 is Late (20 mins)
  const facLate = evaluateAttendancePunctuality({ punchIn: '08:50 AM', location: 'FACTORY' });
  assert.equal(facLate.status, 'Late');
  assert.equal(facLate.lateMinutes, 20);
});

test('computeAttendanceDeductionBdt enforces strictly ZERO deduction for approved and warning decisions', () => {
  // Approved excuse => 0 BDT
  assert.equal(
    computeAttendanceDeductionBdt({
      monthlySalaryBdt: 52000,
      status: 'Late',
      decision: 'approved',
      customDeductionBdt: 5000,
    }),
    0
  );

  // Official Warning => STRICTLY 0 BDT even if a custom deduction amount was passed
  assert.equal(
    computeAttendanceDeductionBdt({
      monthlySalaryBdt: 52000,
      status: 'Late',
      decision: 'warning',
      customDeductionBdt: 2500,
    }),
    0
  );

  // Declined Late => 0.5 day of (52000 / 26 = 2000) = 1000 BDT
  assert.equal(
    computeAttendanceDeductionBdt({
      monthlySalaryBdt: 52000,
      status: 'Late',
      decision: 'declined',
      policy: DEFAULT_ATTENDANCE_POLICY,
    }),
    1000
  );

  // Declined with custom authorized override => uses custom amount
  assert.equal(
    computeAttendanceDeductionBdt({
      monthlySalaryBdt: 52000,
      status: 'Late',
      decision: 'declined',
      customDeductionBdt: 400,
    }),
    400
  );
});

test('buildEmployeeAttendanceSummaries aggregates KPI delta and salary deduction without deducting warnings', () => {
  const depts: Department[] = [
    {
      id: 'dept-prod',
      companyId: 'minmax-rack-industry',
      code: 'PRD',
      nameEn: 'Production',
      nameBn: 'উৎপাদন',
      headEmployeeId: null,
      costCenterCode: 'CC-400',
      annualBudgetBdt: 100000,
      descriptionEn: 'Factory',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    },
  ];
  const employees: SanitizedEmployee[] = [
    {
      id: 'emp-1',
      companyId: 'minmax-rack-industry',
      employeeCode: 'MMX-101',
      nameEn: 'Test Worker',
      nameBn: 'টেস্ট কর্মী',
      email: 'worker@minmax.local',
      phone: '01700000000',
      departmentId: 'dept-prod',
      subDepartmentId: null,
      positionTitleEn: 'Operator',
      positionTitleBn: 'অপারেটর',
      role: 'STAFF',
      supervisorId: null,
      joinDate: '2024-01-01',
      status: 'active',
      onLeave: false,
      delegateEmployeeId: null,
      leaveBalanceDays: 10,
      salaryBdt: 26000,
      bankAccountMasked: '****1234',
      nidMasked: '****5678',
      compensationRedacted: false,
      location: 'Gazipur',
      unit: 'FACTORY',
      kpiScore: 90,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    },
  ];
  const records: AttendanceRecord[] = [
    {
      id: 'a1',
      employeeId: 'emp-1',
      companyId: 'minmax-rack-industry',
      date: '2026-12-20',
      status: 'Present',
      explanationStatus: 'none',
      location: 'FACTORY',
      verificationMethod: 'fingerprint',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    },
    {
      id: 'a2',
      employeeId: 'emp-1',
      companyId: 'minmax-rack-industry',
      date: '2026-12-21',
      status: 'Late',
      explanationStatus: 'warning',
      decision: 'warning',
      warningIssued: true,
      salaryDeductionBdt: 0,
      kpiImpact: 0,
      location: 'FACTORY',
      verificationMethod: 'face',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    },
    {
      id: 'a3',
      employeeId: 'emp-1',
      companyId: 'minmax-rack-industry',
      date: '2026-12-22',
      status: 'Late',
      explanationStatus: 'declined',
      decision: 'declined',
      salaryDeductionBdt: 500,
      kpiImpact: computeKpiImpactForDecision({ status: 'Late', decision: 'declined' }),
      location: 'FACTORY',
      verificationMethod: 'fingerprint',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    },
  ];

  const [summary] = buildEmployeeAttendanceSummaries(employees, depts, records);
  assert.equal(summary.warningsCount, 1);
  assert.equal(summary.declinedCount, 1);
  assert.equal(summary.salaryDeductionBdt, 500);
  assert.equal(summary.netPayableSalaryBdt, 25500);
  assert.equal(summary.kpiDelta, -2);
  assert.equal(summary.effectiveKpiScore, 88);
});
