import {
  AttendanceDecision,
  AttendancePolicyConfig,
  AttendanceRecord,
  AttendanceStatus,
  BiometricDevice,
  BiometricLocation,
  Department,
} from './types';
import { SanitizedEmployee } from './rbac';

export const DEFAULT_ATTENDANCE_POLICY: AttendancePolicyConfig = {
  hqShiftStart: '09:00',
  factoryShiftStart: '08:30',
  graceMinutes: 15,
  workingDaysPerMonth: 26,
  lateDeductionMode: 'per_day_fraction',
  lateDeductionDayFraction: 0.5,
  fixedLateDeductionBdt: 500,
  absentDeductionDays: 1,
  kpiPenaltyPerDeclinedLate: 2,
  kpiPenaltyPerAbsent: 4,
  kpiPenaltyPerWarning: 0,
};

export function createDefaultBiometricDevices(companyId: string, nowIso = new Date().toISOString()): BiometricDevice[] {
  return [
    {
      id: 'bio-hq-01',
      companyId,
      code: 'HQ-BIO-01',
      name: 'Uttara HQ Main Entrance',
      location: 'HQ',
      zoneLabel: 'Corporate HQ Reception Gate',
      supportedMethods: ['fingerprint', 'face'],
      endpointHint: '/api/hr/biometric-ingest (HQ-BIO-01)',
      status: 'online',
      shiftStart: DEFAULT_ATTENDANCE_POLICY.hqShiftStart,
      graceMinutes: DEFAULT_ATTENDANCE_POLICY.graceMinutes,
      lastSyncAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'bio-fac-01',
      companyId,
      code: 'FAC-BIO-01',
      name: 'Gazipur Plant Main Gate',
      location: 'FACTORY',
      zoneLabel: 'Factory Security Check-in',
      supportedMethods: ['fingerprint', 'face'],
      endpointHint: '/api/hr/biometric-ingest (FAC-BIO-01)',
      status: 'online',
      shiftStart: DEFAULT_ATTENDANCE_POLICY.factoryShiftStart,
      graceMinutes: DEFAULT_ATTENDANCE_POLICY.graceMinutes,
      lastSyncAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
    {
      id: 'bio-fac-02',
      companyId,
      code: 'FAC-BIO-02',
      name: 'Gazipur Fabrication Floor',
      location: 'FACTORY',
      zoneLabel: 'Production & Powder Coat Wing',
      supportedMethods: ['fingerprint', 'face'],
      endpointHint: '/api/hr/biometric-ingest (FAC-BIO-02)',
      status: 'online',
      shiftStart: DEFAULT_ATTENDANCE_POLICY.factoryShiftStart,
      graceMinutes: DEFAULT_ATTENDANCE_POLICY.graceMinutes,
      lastSyncAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    },
  ];
}

/**
 * Parses either 12-hour ("09:45 AM", "5:30 PM") or 24-hour ("09:45", "17:30") time strings
 * into minutes since midnight. Returns null if malformed.
 */
export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase();
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
  if (ampmMatch) {
    let hours = Number(ampmMatch[1]);
    const mins = Number(ampmMatch[2]);
    const meridiem = ampmMatch[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    return hours * 60 + mins;
  }
  const h24Match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (h24Match) {
    const hours = Number(h24Match[1]);
    const mins = Number(h24Match[2]);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }
  return null;
}

export function formatMinutesToDisplay(totalMinutes: number): string {
  const safe = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(safe / 60);
  const mins = safe % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${meridiem}`;
}

export function evaluateAttendancePunctuality(input: {
  punchIn?: string | null;
  location?: BiometricLocation;
  policy?: Partial<AttendancePolicyConfig>;
}): { status: AttendanceStatus; lateMinutes: number; graceMinutesApplied: number } {
  const policy: AttendancePolicyConfig = { ...DEFAULT_ATTENDANCE_POLICY, ...(input.policy || {}) };
  const shiftStr = input.location === 'FACTORY' ? policy.factoryShiftStart : policy.hqShiftStart;
  const shiftMins = parseTimeToMinutes(shiftStr) ?? (input.location === 'FACTORY' ? 510 : 540);
  const punchMins = parseTimeToMinutes(input.punchIn);

  if (punchMins === null) {
    return { status: 'Absent', lateMinutes: 0, graceMinutesApplied: policy.graceMinutes };
  }

  const deadline = shiftMins + Math.max(0, Number(policy.graceMinutes) || 0);
  if (punchMins <= deadline) {
    return { status: 'Present', lateMinutes: 0, graceMinutesApplied: policy.graceMinutes };
  }

  return {
    status: 'Late',
    lateMinutes: Math.max(1, punchMins - shiftMins),
    graceMinutesApplied: policy.graceMinutes,
  };
}

/**
 * Authoritative deduction calculator:
 * - 'approved'  => ALWAYS 0 BDT deduction
 * - 'warning'   => ALWAYS 0 BDT deduction (explicit business rule: warning = NO salary cut)
 * - 'declined'  => deducts per policy (or custom non-negative authorized override)
 */
export function computeAttendanceDeductionBdt(input: {
  monthlySalaryBdt: number;
  status: AttendanceStatus;
  decision: AttendanceDecision;
  policy?: Partial<AttendancePolicyConfig>;
  customDeductionBdt?: number | null;
}): number {
  if (input.decision === 'approved' || input.decision === 'warning') {
    return 0;
  }

  const salary = Math.max(0, Number(input.monthlySalaryBdt) || 0);
  const policy: AttendancePolicyConfig = { ...DEFAULT_ATTENDANCE_POLICY, ...(input.policy || {}) };

  if (
    input.decision === 'declined' &&
    typeof input.customDeductionBdt === 'number' &&
    Number.isFinite(input.customDeductionBdt) &&
    input.customDeductionBdt >= 0
  ) {
    return Math.round(input.customDeductionBdt);
  }

  const workingDays = Math.max(1, Number(policy.workingDaysPerMonth) || 26);
  const dailyRate = salary / workingDays;

  if (input.status === 'Absent') {
    if (input.decision === 'declined' || input.decision === 'none') {
      return Math.round(dailyRate * Math.max(0, Number(policy.absentDeductionDays) || 1));
    }
  }

  if (input.decision === 'declined' && (input.status === 'Late' || input.status === 'Early Out')) {
    if (policy.lateDeductionMode === 'fixed_bdt') {
      return Math.round(Math.max(0, Number(policy.fixedLateDeductionBdt) || 0));
    }
    return Math.round(dailyRate * Math.max(0, Number(policy.lateDeductionDayFraction) || 0.5));
  }

  return 0;
}

export function computeKpiImpactForDecision(input: {
  status: AttendanceStatus;
  decision: AttendanceDecision;
  policy?: Partial<AttendancePolicyConfig>;
}): number {
  const policy: AttendancePolicyConfig = { ...DEFAULT_ATTENDANCE_POLICY, ...(input.policy || {}) };
  if (input.decision === 'approved') return 0;
  if (input.decision === 'warning') return -Math.max(0, Number(policy.kpiPenaltyPerWarning) || 0);
  if (input.decision === 'declined') {
    if (input.status === 'Absent') {
      return -Math.max(0, Number(policy.kpiPenaltyPerAbsent) || 4);
    }
    return -Math.max(0, Number(policy.kpiPenaltyPerDeclinedLate) || 2);
  }
  return 0;
}

export function resolveEffectiveDecision(record: AttendanceRecord): AttendanceDecision {
  if (record.decision && record.decision !== 'none') return record.decision;
  if (record.explanationStatus === 'approved') return 'approved';
  if (record.explanationStatus === 'warning') return 'warning';
  if (record.explanationStatus === 'declined' || record.explanationStatus === 'rejected') {
    return 'declined';
  }
  return 'none';
}

export interface EmployeeAttendanceSummary {
  employeeId: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  departmentName: string;
  location: BiometricLocation;
  totalLogs: number;
  onTimeDays: number;
  lateDays: number;
  absentDays: number;
  pendingQueries: number;
  approvedExcuses: number;
  warningsCount: number;
  declinedCount: number;
  attendanceRatePct: number;
  baseKpiScore: number;
  kpiDelta: number;
  effectiveKpiScore: number;
  baseSalaryBdt: number | null;
  salaryDeductionBdt: number;
  netPayableSalaryBdt: number | null;
}

export function buildEmployeeAttendanceSummaries(
  employees: SanitizedEmployee[],
  departments: Department[],
  records: AttendanceRecord[],
  policy?: Partial<AttendancePolicyConfig>
): EmployeeAttendanceSummary[] {
  const effectivePolicy: AttendancePolicyConfig = { ...DEFAULT_ATTENDANCE_POLICY, ...(policy || {}) };
  const deptMap = new Map(departments.map((d) => [d.id, d.nameEn]));

  return employees
    .filter((emp) => !emp.isVacant && emp.status !== 'exited')
    .map((emp) => {
      const empRecords = records.filter((r) => r.employeeId === emp.id);
      let onTimeDays = 0;
      let lateDays = 0;
      let absentDays = 0;
      let pendingQueries = 0;
      let approvedExcuses = 0;
      let warningsCount = 0;
      let declinedCount = 0;
      let totalDeduction = 0;
      let totalKpiDelta = 0;

      for (const rec of empRecords) {
        if (rec.status === 'Present') onTimeDays += 1;
        else if (rec.status === 'Late' || rec.status === 'Early Out') lateDays += 1;
        else if (rec.status === 'Absent') absentDays += 1;

        const decision = resolveEffectiveDecision(rec);
        if (
          rec.explanationStatus === 'question_asked' ||
          rec.explanationStatus === 'pending' ||
          (rec.status === 'Late' && decision === 'none' && rec.explanationStatus !== 'none')
        ) {
          pendingQueries += 1;
        }

        if (decision === 'approved') {
          approvedExcuses += 1;
          // Explicitly zero deduction
        } else if (decision === 'warning') {
          warningsCount += 1;
          // Explicitly ZERO salary deduction on warning
          totalKpiDelta +=
            typeof rec.kpiImpact === 'number'
              ? rec.kpiImpact
              : computeKpiImpactForDecision({ status: rec.status, decision: 'warning', policy: effectivePolicy });
        } else if (decision === 'declined') {
          declinedCount += 1;
          if (typeof rec.salaryDeductionBdt === 'number' && rec.salaryDeductionBdt >= 0) {
            totalDeduction += rec.salaryDeductionBdt;
          } else if (emp.salaryBdt !== null) {
            totalDeduction += computeAttendanceDeductionBdt({
              monthlySalaryBdt: emp.salaryBdt,
              status: rec.status,
              decision: 'declined',
              policy: effectivePolicy,
            });
          }
          totalKpiDelta +=
            typeof rec.kpiImpact === 'number'
              ? rec.kpiImpact
              : computeKpiImpactForDecision({ status: rec.status, decision: 'declined', policy: effectivePolicy });
        } else if (rec.status === 'Absent' && rec.salaryDeductionBdt && rec.salaryDeductionBdt > 0) {
          totalDeduction += rec.salaryDeductionBdt;
        }
      }

      const totalLogs = empRecords.length;
      const attendanceRatePct =
        totalLogs > 0
          ? Math.round(((onTimeDays + approvedExcuses + warningsCount) / totalLogs) * 100)
          : 100;

      const baseKpiScore = Number(emp.kpiScore) || 0;
      const effectiveKpiScore = Math.max(0, Math.min(100, Number((baseKpiScore + totalKpiDelta).toFixed(1))));
      const baseSalaryBdt = typeof emp.salaryBdt === 'number' ? emp.salaryBdt : null;
      const roundedDeduction = Math.round(totalDeduction);
      const netPayableSalaryBdt =
        baseSalaryBdt !== null ? Math.max(0, Math.round(baseSalaryBdt - roundedDeduction)) : null;

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        nameEn: emp.nameEn,
        nameBn: emp.nameBn,
        departmentName: deptMap.get(emp.departmentId) || 'Corporate',
        location: (emp.unit === 'FACTORY' ? 'FACTORY' : 'HQ') as BiometricLocation,
        totalLogs,
        onTimeDays,
        lateDays,
        absentDays,
        pendingQueries,
        approvedExcuses,
        warningsCount,
        declinedCount,
        attendanceRatePct,
        baseKpiScore,
        kpiDelta: Number(totalKpiDelta.toFixed(1)),
        effectiveKpiScore,
        baseSalaryBdt,
        salaryDeductionBdt: roundedDeduction,
        netPayableSalaryBdt,
      };
    })
    .sort((a, b) => b.lateDays + b.absentDays - (a.lateDays + a.absentDays) || b.totalLogs - a.totalLogs);
}

export function isAttendanceAuthorizedRole(role?: string | null, departmentId?: string | null): boolean {
  return (
    role === 'MD' ||
    role === 'DIRECTOR' ||
    role === 'DEPT_HEAD' ||
    role === 'IT_ADMIN' ||
    departmentId === 'dept-hr'
  );
}
