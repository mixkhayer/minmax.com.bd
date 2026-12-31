import { SanitizedEmployee, isExternalAuditorExpired } from './rbac';
import { AttendanceRecord, Department, Employee } from './types';

const FORMULA_INJECTION_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection
 * by prefixing potentially executable leading characters with a single quote.
 */
export function sanitizeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(raw) : '';
  }
  let text = String(raw);
  if (text.length > 0 && FORMULA_INJECTION_PREFIXES.includes(text[0])) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Determines whether the signed-in user is permitted to export the
 * company/departmental monthly salary sheet from Finance & Payroll.
 * Matches server-side `canViewCompensation()` privilege tiers while
 * blocking single-record self-view roles from exporting payroll sheets.
 */
export function canExportCompanySalarySheet(
  viewer: Pick<Employee, 'role' | 'departmentId' | 'accessExpiresAt'>,
  roleCanExportData: boolean,
  nowIso?: string
): boolean {
  if (!roleCanExportData) return false;
  if (viewer.role === 'EXTERNAL_AUDITOR') {
    return !isExternalAuditorExpired(viewer as Employee, nowIso);
  }
  if (viewer.role === 'MD' || viewer.role === 'INTERNAL_AUDIT') {
    return true;
  }
  if (
    viewer.role === 'DEPT_HEAD' &&
    (viewer.departmentId === 'dept-accounts' || viewer.departmentId === 'dept-hr')
  ) {
    return true;
  }
  return false;
}

export function getAuthorizedSalaryEmployees(
  employees: SanitizedEmployee[]
): SanitizedEmployee[] {
  return employees.filter(
    (emp) =>
      emp.status !== 'exited' &&
      !emp.compensationRedacted &&
      typeof emp.salaryBdt === 'number' &&
      Number.isFinite(emp.salaryBdt)
  );
}

export interface BuildMonthlySalarySheetInput {
  month: string; // YYYY-MM
  employees: SanitizedEmployee[];
  departments: Pick<Department, 'id' | 'nameEn' | 'code'>[];
  attendanceRecords?: Pick<AttendanceRecord, 'employeeId' | 'date' | 'status'>[];
  companyLabel?: string;
}

export interface MonthlySalarySheetResult {
  csv: string;
  filename: string;
  rowCount: number;
  skippedRedactedCount: number;
  totalGrossSalaryBdt: number;
  month: string;
}

export function isValidSalaryMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month.trim());
}

export function normalizeSalaryMonth(month?: string, fallbackDate: Date = new Date()): string {
  const candidate = (month || '').trim();
  if (isValidSalaryMonth(candidate)) return candidate;
  const year = fallbackDate.getFullYear();
  const m = String(fallbackDate.getMonth() + 1).padStart(2, '0');
  return `${year}-${m}`;
}

export function buildMonthlySalarySheetCsv(
  input: BuildMonthlySalarySheetInput
): MonthlySalarySheetResult {
  const month = normalizeSalaryMonth(input.month);
  const deptMap = new Map(input.departments.map((d) => [d.id, d]));

  const attendanceByEmp = new Map<
    string,
    { present: number; late: number; earlyOut: number; absent: number }
  >();
  for (const rec of input.attendanceRecords || []) {
    if (!rec.date || !rec.date.startsWith(month)) continue;
    const stats = attendanceByEmp.get(rec.employeeId) || {
      present: 0,
      late: 0,
      earlyOut: 0,
      absent: 0,
    };
    if (rec.status === 'Present') stats.present += 1;
    else if (rec.status === 'Late') stats.late += 1;
    else if (rec.status === 'Early Out') stats.earlyOut += 1;
    else if (rec.status === 'Absent') stats.absent += 1;
    attendanceByEmp.set(rec.employeeId, stats);
  }

  const activeNonExited = input.employees.filter((e) => e.status !== 'exited');
  const authorized = getAuthorizedSalaryEmployees(input.employees).sort((a, b) => {
    const da = deptMap.get(a.departmentId)?.code || a.departmentId;
    const db = deptMap.get(b.departmentId)?.code || b.departmentId;
    if (da !== db) return da.localeCompare(db);
    return a.employeeCode.localeCompare(b.employeeCode);
  });
  const skippedRedactedCount = Math.max(0, activeNonExited.length - authorized.length);

  const headers = [
    'Month',
    'Company',
    'Employee Code',
    'Employee Name',
    'Department',
    'Role',
    'Position',
    'Join Date',
    'Status',
    'Present Days',
    'Late Days',
    'Early Out Days',
    'Absent Days',
    'KPI Score (%)',
    'Monthly Gross Salary (BDT)',
    'Bank Account',
    'Notes',
  ];

  let totalGrossSalaryBdt = 0;
  let totalPresent = 0;
  let totalLate = 0;
  let totalEarlyOut = 0;
  let totalAbsent = 0;

  const rows = authorized.map((emp) => {
    const dept = deptMap.get(emp.departmentId);
    const deptLabel = dept ? `${dept.code} - ${dept.nameEn}` : emp.departmentId;
    const att = attendanceByEmp.get(emp.id) || { present: 0, late: 0, earlyOut: 0, absent: 0 };
    const salary = Math.round(emp.salaryBdt ?? 0);
    totalGrossSalaryBdt += salary;
    totalPresent += att.present;
    totalLate += att.late;
    totalEarlyOut += att.earlyOut;
    totalAbsent += att.absent;

    const note =
      emp.status === 'on_leave' || emp.onLeave
        ? 'Currently on leave'
        : att.present + att.late + att.earlyOut + att.absent === 0
          ? 'No attendance logs for selected month'
          : '';

    return [
      month,
      input.companyLabel || emp.companyId,
      emp.employeeCode,
      emp.nameEn,
      deptLabel,
      emp.role,
      emp.positionTitleEn,
      emp.joinDate,
      emp.status,
      att.present,
      att.late,
      att.earlyOut,
      att.absent,
      emp.kpiScore,
      salary,
      emp.bankAccountMasked && !emp.bankAccountMasked.includes('Restricted')
        ? emp.bankAccountMasked
        : '',
      note,
    ].map(sanitizeCsvCell);
  });

  const totalsRow = [
    month,
    input.companyLabel || 'TOTAL',
    'TOTAL',
    `${authorized.length} authorized employee${authorized.length === 1 ? '' : 's'}`,
    '',
    '',
    '',
    '',
    '',
    totalPresent,
    totalLate,
    totalEarlyOut,
    totalAbsent,
    '',
    totalGrossSalaryBdt,
    '',
    skippedRedactedCount > 0 ? `${skippedRedactedCount} restricted record(s) omitted` : '',
  ].map(sanitizeCsvCell);

  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.join(',')),
    totalsRow.join(','),
  ];

  // UTF-8 BOM guarantees clean spreadsheet import for Bengali / Taka symbols.
  const csv = '\uFEFF' + lines.join('\r\n');
  const filename = `minmax-salary-sheet-${month}.csv`;

  return {
    csv,
    filename,
    rowCount: authorized.length,
    skippedRedactedCount,
    totalGrossSalaryBdt,
    month,
  };
}
