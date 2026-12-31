import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  ChevronRight,
  Download,
  Edit3,
  Search,
  Users,
  X,
} from 'lucide-react';
import { formatMoney } from '../core/currency';
import type { DepartmentTierGroup, SparklinePoint } from '../core/employeeDirectoryMetrics';
import type { SanitizedEmployee } from '../core/rbac';
import type { AttendanceRecord, CurrencyCode, Department, ExchangeRate, Language } from '../core/types';

export type EmployeeKpiDrilldown =
  | { kind: 'employees'; filter: 'active' | 'on_leave' | 'all' }
  | { kind: 'departments' }
  | { kind: 'department'; departmentId: string }
  | { kind: 'attendance' };

interface EmployeeKpiDrilldownModalProps {
  drilldown: EmployeeKpiDrilldown;
  onChangeDrilldown: (next: EmployeeKpiDrilldown) => void;
  onClose: () => void;
  language: Language;
  currency: CurrencyCode;
  exchangeRates: ExchangeRate[];
  employees: SanitizedEmployee[];
  departments: Department[];
  tieredDepartments: Array<DepartmentTierGroup<Department>>;
  attendanceRecords: AttendanceRecord[];
  attendanceTrendPoints: SparklinePoint[];
  canEditEmployees: boolean;
  canExportData: boolean;
  onInspectEmployee: (emp: SanitizedEmployee) => void;
  onEditEmployee: (emp: SanitizedEmployee) => void;
  onApplyDepartmentFilter: (departmentId: string) => void;
  onExportCsv: (rows: SanitizedEmployee[], fileTag: string) => void;
}

function getInitials(name: string): string {
  const parts = String(name || 'MM').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const EmployeeKpiDrilldownModal: React.FC<EmployeeKpiDrilldownModalProps> = ({
  drilldown,
  onChangeDrilldown,
  onClose,
  language,
  currency,
  exchangeRates,
  employees,
  departments,
  tieredDepartments,
  attendanceRecords,
  attendanceTrendPoints,
  canEditEmployees,
  canExportData,
  onInspectEmployee,
  onEditEmployee,
  onApplyDepartmentFilter,
  onExportCsv,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    setQuery('');
  }, [drilldown]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const empMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const visibleEmployeeRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let base: SanitizedEmployee[] = [];
    if (drilldown.kind === 'employees') {
      base = employees.filter((e) => {
        if (drilldown.filter === 'active') return e.status === 'active';
        if (drilldown.filter === 'on_leave') return e.status === 'on_leave' || e.onLeave;
        return e.status !== 'exited';
      });
    } else if (drilldown.kind === 'department') {
      base = employees.filter(
        (e) => e.departmentId === drilldown.departmentId && e.status !== 'exited'
      );
    }
    if (!q) return base;
    return base.filter(
      (e) =>
        e.nameEn.toLowerCase().includes(q) ||
        e.nameBn.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.positionTitleEn.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q)
    );
  }, [drilldown, employees, query]);

  const canSeeAnyCompensation = useMemo(
    () => visibleEmployeeRows.some((e) => !e.compensationRedacted && e.salaryBdt !== null),
    [visibleEmployeeRows]
  );

  const recentAttendanceRows = useMemo(() => {
    if (drilldown.kind !== 'attendance') return [];
    const allowedIds = new Set(employees.map((e) => e.id));
    const q = query.trim().toLowerCase();
    return attendanceRecords
      .filter((r) => allowedIds.has(r.employeeId))
      .filter((r) => {
        if (!q) return true;
        const emp = empMap.get(r.employeeId);
        return (
          r.date.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q) ||
          (emp?.nameEn.toLowerCase().includes(q) ?? false) ||
          (emp?.employeeCode.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);
  }, [drilldown.kind, attendanceRecords, employees, empMap, query]);

  const selectedDept = drilldown.kind === 'department' ? deptMap.get(drilldown.departmentId) : undefined;
  const selectedDeptTier =
    drilldown.kind === 'department'
      ? tieredDepartments.find((g) => g.items.some((i) => i.dept.id === drilldown.departmentId))
      : undefined;

  const activeCount = useMemo(
    () => employees.filter((e) => e.status === 'active').length,
    [employees]
  );
  const onLeaveCount = useMemo(
    () => employees.filter((e) => e.status === 'on_leave' || e.onLeave).length,
    [employees]
  );
  const allVisibleCount = useMemo(
    () => employees.filter((e) => e.status !== 'exited').length,
    [employees]
  );

  const headerTitle = (() => {
    if (drilldown.kind === 'employees') {
      return language === 'bn' ? 'কর্মী তালিকা বিস্তারিত' : 'Headcount Drill-Down';
    }
    if (drilldown.kind === 'departments') {
      return language === 'bn' ? 'বিভাগীয় কর্মী বণ্টন' : 'Department Headcount Breakdown';
    }
    if (drilldown.kind === 'department') {
      return selectedDept
        ? language === 'bn'
          ? selectedDept.nameBn
          : selectedDept.nameEn
        : drilldown.departmentId;
    }
    return language === 'bn' ? 'সাপ্তাহিক উপস্থিতি বিস্তারিত' : 'Weekly Attendance Drill-Down';
  })();

  const headerSubtitle = (() => {
    if (drilldown.kind === 'employees') {
      return language === 'bn'
        ? `আপনার অনুমোদিত স্কোপের ${visibleEmployeeRows.length} জন কর্মী`
        : `${visibleEmployeeRows.length} ${visibleEmployeeRows.length === 1 ? 'employee' : 'employees'} within your authorized scope`;
    }
    if (drilldown.kind === 'departments') {
      return language === 'bn'
        ? 'যেকোনো বিভাগে ক্লিক করে ওই বিভাগের কর্মী তালিকা দেখুন'
        : 'Select an accessible division to inspect its staff list';
    }
    if (drilldown.kind === 'department') {
      const tierName = selectedDeptTier
        ? language === 'bn'
          ? selectedDeptTier.labelBn
          : selectedDeptTier.labelEn
        : '';
      return [selectedDept?.code, tierName, `${visibleEmployeeRows.length} staff`]
        .filter(Boolean)
        .join(' · ');
    }
    return language === 'bn'
      ? `আপনার স্কোপের মোট ${recentAttendanceRows.length} টি সাম্প্রতিক হাজিরা লগ`
      : `Showing up to ${recentAttendanceRows.length} recent authorized attendance logs`;
  })();

  const HeaderIcon =
    drilldown.kind === 'attendance'
      ? Activity
      : drilldown.kind === 'departments' || drilldown.kind === 'department'
        ? Building2
        : Users;

  const statusBadgeClass = (status: string) => {
    if (status === 'Present') {
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    }
    if (status === 'Late' || status === 'Early Out') {
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-drilldown-title"
      data-testid="kpi-drilldown-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-tint)] text-[var(--brand-interactive)]">
              <HeaderIcon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="kpi-drilldown-title"
                className="text-base font-display font-bold text-[var(--text-primary)] truncate"
              >
                {headerTitle}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] font-mono tabular-nums mt-0.5">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canExportData &&
              (drilldown.kind === 'employees' || drilldown.kind === 'department') &&
              visibleEmployeeRows.length > 0 && (
                <button
                  type="button"
                  data-testid="drilldown-export-csv-btn"
                  onClick={() =>
                    onExportCsv(
                      visibleEmployeeRows,
                      drilldown.kind === 'department'
                        ? drilldown.departmentId
                        : `headcount-${drilldown.filter}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-bright)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">CSV ({visibleEmployeeRows.length})</span>
                </button>
              )}
            <button
              type="button"
              data-testid="drilldown-close-btn"
              onClick={onClose}
              aria-label="Close drill-down modal"
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter / Action Toolbar */}
        {drilldown.kind !== 'departments' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 px-5 py-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                type="text"
                data-testid="drilldown-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  drilldown.kind === 'attendance'
                    ? language === 'bn'
                      ? 'তারিখ, অবস্থা বা কর্মী খুঁজুন...'
                      : 'Filter by date, status, or employee...'
                    : language === 'bn'
                      ? 'কোড, নাম বা পদবি দিয়ে খুঁজুন...'
                      : 'Filter staff by code, name, or title...'
                }
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            {drilldown.kind === 'employees' && (
              <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5 text-[11px] shrink-0">
                {(
                  [
                    { key: 'active', label: language === 'bn' ? 'সক্রিয়' : 'Active', count: activeCount },
                    { key: 'on_leave', label: language === 'bn' ? 'ছুটিতে' : 'On Leave', count: onLeaveCount },
                    { key: 'all', label: language === 'bn' ? 'সব' : 'All', count: allVisibleCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    data-testid={`drilldown-tab-${tab.key}`}
                    onClick={() => onChangeDrilldown({ kind: 'employees', filter: tab.key })}
                    className={`rounded-md px-2.5 py-1 font-medium tabular-nums transition-colors ${
                      drilldown.filter === tab.key
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            )}

            {drilldown.kind === 'department' && (
              <div className="flex items-center gap-2 shrink-0">
                {tieredDepartments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onChangeDrilldown({ kind: 'departments' })}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {language === 'bn' ? 'সব বিভাগ' : 'All Divisions'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="drilldown-apply-dept-filter"
                  onClick={() => {
                    onApplyDepartmentFilter(drilldown.departmentId);
                    onClose();
                  }}
                  className="rounded-md bg-[var(--brand-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                >
                  {language === 'bn' ? 'ডিরেক্টরিতে ফিল্টার করুন' : 'Filter in Directory'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {drilldown.kind === 'departments' && (
            <div className="space-y-4">
              {tieredDepartments.map((tier) => (
                <div key={tier.key} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-interactive)]">
                      {language === 'bn' ? tier.labelBn : tier.labelEn}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                      {language === 'bn' ? `${tier.totalHeadcount} জন` : `${tier.totalHeadcount} staff`}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tier.items.map(({ dept, headcount }) => (
                      <button
                        key={dept.id}
                        type="button"
                        data-testid={`drilldown-dept-card-${dept.id}`}
                        onClick={() => onChangeDrilldown({ kind: 'department', departmentId: dept.id })}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 px-3.5 py-3 text-left transition-colors hover:border-[var(--brand-bright)] hover:bg-[var(--surface-elevated)]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {language === 'bn' ? dept.nameBn : dept.nameEn}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-0.5">
                            {dept.code}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-mono font-bold tabular-nums text-[var(--text-primary)]">
                            {headcount}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {tieredDepartments.length === 0 && (
                <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                  {language === 'bn' ? 'কোনো অনুমোদিত বিভাগ পাওয়া যায়নি।' : 'No accessible divisions available.'}
                </p>
              )}
            </div>
          )}

          {(drilldown.kind === 'employees' || drilldown.kind === 'department') && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-2 pr-3 font-semibold">Employee</th>
                    <th className="py-2 px-2 font-semibold">Dept</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 px-2 font-semibold text-right">KPI</th>
                    {canSeeAnyCompensation && (
                      <th className="py-2 px-2 font-semibold text-right">Salary</th>
                    )}
                    <th className="py-2 pl-2 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {visibleEmployeeRows.map((emp) => {
                    const dept = deptMap.get(emp.departmentId);
                    const hasComp = !emp.compensationRedacted && emp.salaryBdt !== null;
                    return (
                      <tr key={emp.id} className="hover:bg-[var(--surface-elevated)]/50">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {emp.photoDataUrl ? (
                              <img
                                src={emp.photoDataUrl}
                                alt={emp.nameEn}
                                className="h-8 w-8 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0"
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-[#375F9C]/15 text-[var(--brand-interactive)] border border-[#375F9C]/30 flex items-center justify-center font-display font-bold text-[10px] shrink-0">
                                {getInitials(emp.nameEn)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--text-primary)] truncate">
                                {language === 'bn' ? emp.nameBn : emp.nameEn}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                <span className="font-mono tabular-nums">{emp.employeeCode}</span>
                                {' · '}
                                {language === 'bn' ? emp.positionTitleBn : emp.positionTitleEn}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {dept?.code || '—'}
                        </td>
                        <td className="py-2.5 px-2 font-mono uppercase text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
                          {emp.status === 'on_leave' || emp.onLeave ? 'On Leave' : emp.status}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {emp.kpiScore}%
                        </td>
                        {canSeeAnyCompensation && (
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-[var(--text-primary)]">
                            {hasComp ? formatMoney(emp.salaryBdt!, currency, exchangeRates) : '—'}
                          </td>
                        )}
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap space-x-2">
                          {canEditEmployees && (
                            <button
                              type="button"
                              data-testid={`drilldown-edit-${emp.id}`}
                              onClick={() => {
                                onClose();
                                onEditEmployee(emp);
                              }}
                              className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--brand-interactive)]"
                            >
                              <Edit3 className="h-3 w-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid={`drilldown-inspect-${emp.id}`}
                            onClick={() => {
                              onClose();
                              onInspectEmployee(emp);
                            }}
                            className="font-medium text-[var(--brand-interactive)] hover:underline"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {visibleEmployeeRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={canSeeAnyCompensation ? 6 : 5}
                        className="py-8 text-center text-[var(--text-secondary)]"
                      >
                        {language === 'bn'
                          ? 'কোনো কর্মী পাওয়া যায়নি।'
                          : 'No matching employees in your authorized scope.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {drilldown.kind === 'attendance' && (
            <div className="space-y-5">
              {/* 7-day Summary Bars */}
              <div className="grid grid-cols-7 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 p-3">
                {attendanceTrendPoints.map((pt, idx) => (
                  <div
                    key={`${pt.label}-${idx}`}
                    title={pt.detail}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span className="text-[10px] font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {pt.value === null ? '—' : `${pt.value}%`}
                    </span>
                    <div className="h-14 w-full max-w-[28px] rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-end overflow-hidden p-0.5">
                      <div
                        className="w-full rounded-sm bg-emerald-600 dark:bg-emerald-500 transition-[height] duration-300"
                        style={{ height: pt.value === null ? '0%' : `${Math.max(6, pt.value)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                      {pt.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Recent Biometric Logs */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 px-2 font-semibold">Employee</th>
                      <th className="py-2 px-2 font-semibold">Dept</th>
                      <th className="py-2 pl-2 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {recentAttendanceRows.map((rec) => {
                      const emp = empMap.get(rec.employeeId);
                      const dept = emp ? deptMap.get(emp.departmentId) : undefined;
                      return (
                        <tr key={rec.id} className="hover:bg-[var(--surface-elevated)]/40">
                          <td className="py-2 pr-3 font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                            {rec.date}
                          </td>
                          <td className="py-2 px-2 font-medium text-[var(--text-primary)]">
                            {emp ? (language === 'bn' ? emp.nameBn : emp.nameEn) : rec.employeeId}
                            {emp?.employeeCode && (
                              <span className="ml-1.5 font-mono tabular-nums text-[10px] text-[var(--text-secondary)]">
                                {emp.employeeCode}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                            {dept?.code || '—'}
                          </td>
                          <td className="py-2 pl-2 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(rec.status)}`}
                            >
                              {rec.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {recentAttendanceRows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[var(--text-secondary)]">
                          {language === 'bn'
                            ? 'কোনো হাজিরা লগ পাওয়া যায়নি।'
                            : 'No attendance logs available in your authorized scope.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
