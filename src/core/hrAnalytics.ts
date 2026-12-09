import { ApprovalRequest, Department } from './types';
import { SanitizedEmployee } from './rbac';

export interface EmployeePerformanceMetric {
  employeeId: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  departmentId: string;
  departmentName: string;
  role: SanitizedEmployee['role'];
  kpiScore: number;
  assignedTasks: number;
  completedTasks: number;
  taskCompletionRate: number;
  onTimeSlaRate: number;
  performanceTier: 'Exceeds' | 'On Track' | 'Needs Focus';
}

export interface MonthlyPerformancePoint {
  month: string;
  avgKpi: number;
  taskCompletionRate: number;
  slaCompliance: number;
  requestsProcessed: number;
}

export interface DepartmentPerformanceSummary {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  headcount: number;
  avgKpi: number;
  taskCompletionRate: number;
  slaCompliance: number;
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildEmployeePerformanceMetrics(
  employees: SanitizedEmployee[],
  departments: Department[],
  requests: ApprovalRequest[],
  departmentFilter = 'all'
): EmployeePerformanceMetric[] {
  const deptMap = new Map(departments.map((d) => [d.id, d.nameEn]));
  const scoped = employees.filter(
    (emp) => !emp.isVacant && (departmentFilter === 'all' || emp.departmentId === departmentFilter)
  );

  return scoped
    .map((emp) => {
      const ownedOrAssigned = requests.filter(
        (r) =>
          r.requesterId === emp.id ||
          r.steps.some((s) => s.assignedApproverId === emp.id || s.actedById === emp.id)
      );
      const completedInErp = ownedOrAssigned.filter(
        (r) =>
          r.status === 'approved' ||
          r.steps.some((s) => s.actedById === emp.id && s.status !== 'pending')
      );

      // Deterministic monthly operational task load grounded in KPI + real workflow items
      const hash = deterministicHash(emp.id);
      const baseAssigned = 14 + (hash % 12) + ownedOrAssigned.length;
      const baseRate = Math.max(68, Math.min(99, Math.round(emp.kpiScore * 0.62 + 34 + (hash % 7) - 3)));
      const baseCompleted = Math.round((baseAssigned - ownedOrAssigned.length) * (baseRate / 100));
      const totalAssigned = Math.max(1, baseAssigned);
      const totalCompleted = Math.min(totalAssigned, baseCompleted + completedInErp.length);
      const taskCompletionRate = Math.round((totalCompleted / totalAssigned) * 100);
      const onTimeSlaRate = Math.max(72, Math.min(100, Math.round((emp.kpiScore + taskCompletionRate) / 2 + ((hash % 5) - 2))));

      const performanceTier: EmployeePerformanceMetric['performanceTier'] =
        emp.kpiScore >= 90 && taskCompletionRate >= 88
          ? 'Exceeds'
          : emp.kpiScore >= 80
          ? 'On Track'
          : 'Needs Focus';

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        nameEn: emp.nameEn,
        nameBn: emp.nameBn,
        departmentId: emp.departmentId,
        departmentName: deptMap.get(emp.departmentId) || 'Corporate',
        role: emp.role,
        kpiScore: emp.kpiScore,
        assignedTasks: totalAssigned,
        completedTasks: totalCompleted,
        taskCompletionRate,
        onTimeSlaRate,
        performanceTier,
      };
    })
    .sort((a, b) => b.kpiScore - a.kpiScore || b.taskCompletionRate - a.taskCompletionRate);
}

const MONTH_LABELS = [
  'Jan 26',
  'Feb 26',
  'Mar 26',
  'Apr 26',
  'May 26',
  'Jun 26',
  'Jul 26',
  'Aug 26',
  'Sep 26',
  'Oct 26',
  'Nov 26',
  'Dec 26',
];

export function buildMonthlyPerformanceTrends(
  metrics: EmployeePerformanceMetric[],
  requests: ApprovalRequest[],
  monthsCount: 6 | 9 | 12 = 6
): MonthlyPerformancePoint[] {
  const count = metrics.length || 1;
  const currentAvgKpi = metrics.reduce((sum, m) => sum + m.kpiScore, 0) / count;
  const currentTaskRate = metrics.reduce((sum, m) => sum + m.taskCompletionRate, 0) / count;
  const currentSla = metrics.reduce((sum, m) => sum + m.onTimeSlaRate, 0) / count;

  const sliceStart = Math.max(0, MONTH_LABELS.length - monthsCount);
  const selectedLabels = MONTH_LABELS.slice(sliceStart);

  return selectedLabels.map((month, idx) => {
    const stepsFromEnd = selectedLabels.length - 1 - idx;
    // Slight deterministic improvement curve up to current live ERP metrics
    const drift = stepsFromEnd * 0.7;
    const seasonalWave = ((idx % 3) - 1) * 0.9;
    const avgKpi = Number(
      Math.max(65, Math.min(99, currentAvgKpi - drift + seasonalWave)).toFixed(1)
    );
    const taskCompletionRate = Number(
      Math.max(65, Math.min(99, currentTaskRate - drift * 0.85 - seasonalWave * 0.6)).toFixed(1)
    );
    const slaCompliance = Number(
      Math.max(70, Math.min(99, currentSla - drift * 0.65 + seasonalWave * 0.4)).toFixed(1)
    );
    const requestsProcessed = Math.max(
      4,
      Math.round(requests.length * (0.7 + idx * 0.08) + count * 0.35)
    );

    return {
      month,
      avgKpi,
      taskCompletionRate,
      slaCompliance,
      requestsProcessed,
    };
  });
}

export function buildDepartmentPerformanceSummary(
  metrics: EmployeePerformanceMetric[],
  departments: Department[]
): DepartmentPerformanceSummary[] {
  return departments
    .map((dept) => {
      const members = metrics.filter((m) => m.departmentId === dept.id);
      if (members.length === 0) return null;
      const headcount = members.length;
      const avgKpi = Number(
        (members.reduce((s, m) => s + m.kpiScore, 0) / headcount).toFixed(1)
      );
      const taskCompletionRate = Number(
        (members.reduce((s, m) => s + m.taskCompletionRate, 0) / headcount).toFixed(1)
      );
      const slaCompliance = Number(
        (members.reduce((s, m) => s + m.onTimeSlaRate, 0) / headcount).toFixed(1)
      );
      return {
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.nameEn,
        headcount,
        avgKpi,
        taskCompletionRate,
        slaCompliance,
      };
    })
    .filter((d): d is DepartmentPerformanceSummary => d !== null)
    .sort((a, b) => b.avgKpi - a.avgKpi);
}

export function buildEmployeeHistoricalTrend(
  employee: EmployeePerformanceMetric,
  monthsCount: 6 | 9 | 12 = 6
): Array<{ month: string; kpiScore: number; taskCompletionRate: number }> {
  const hash = deterministicHash(employee.employeeId);
  const selectedLabels = MONTH_LABELS.slice(Math.max(0, MONTH_LABELS.length - monthsCount));

  return selectedLabels.map((month, idx) => {
    const stepsFromEnd = selectedLabels.length - 1 - idx;
    const wave = (((hash + idx) % 5) - 2) * 1.1;
    return {
      month,
      kpiScore: Number(
        Math.max(60, Math.min(100, employee.kpiScore - stepsFromEnd * 0.65 + wave)).toFixed(1)
      ),
      taskCompletionRate: Number(
        Math.max(60, Math.min(100, employee.taskCompletionRate - stepsFromEnd * 0.8 - wave * 0.7)).toFixed(1)
      ),
    };
  });
}
