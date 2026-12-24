import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_POLICY,
  buildEmployeeAttendanceSummaries,
} from '../core/attendancePolicy';
import { AttendancePolicyConfig, Language, ThemeMode } from '../core/types';
import { ErpBootstrapPayload } from '../services/storageService';

interface DepartmentKpiDeductionChartProps {
  data: ErpBootstrapPayload;
  theme?: ThemeMode;
  language?: Language;
}

interface DeptChartDatum {
  deptId: string;
  department: string;
  shortName: string;
  avgKpi: number;
  deductionBdt: number;
  warningCount: number;
  lateCount: number;
  staffCount: number;
}

function formatBdt(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export const DepartmentKpiDeductionChart: React.FC<DepartmentKpiDeductionChartProps> = ({
  data,
  theme = 'light',
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const isDark = theme === 'dark';

  const policy: AttendancePolicyConfig = useMemo(
    () => ({ ...DEFAULT_ATTENDANCE_POLICY, ...(data.attendancePolicy || {}) }),
    [data.attendancePolicy]
  );

  const chartData: DeptChartDatum[] = useMemo(() => {
    const summaries = buildEmployeeAttendanceSummaries(
      data.employees,
      data.departments,
      Array.isArray(data.attendanceRecords) ? data.attendanceRecords : [],
      policy
    );

    const grouped = new Map<
      string,
      {
        name: string;
        kpiSum: number;
        deductionBdt: number;
        warningCount: number;
        lateCount: number;
        staffCount: number;
      }
    >();

    for (const d of data.departments) {
      grouped.set(d.id, {
        name: d.nameEn,
        kpiSum: 0,
        deductionBdt: 0,
        warningCount: 0,
        lateCount: 0,
        staffCount: 0,
      });
    }

    for (const emp of data.employees) {
      const deptId = emp.departmentId || 'general';
      const existing = grouped.get(deptId) || {
        name: data.departments.find((d) => d.id === deptId)?.nameEn || deptId,
        kpiSum: 0,
        deductionBdt: 0,
        warningCount: 0,
        lateCount: 0,
        staffCount: 0,
      };
      const summary = summaries.find((s) => s.employeeId === emp.id);
      const baseKpi = typeof emp.kpiScore === 'number' && Number.isFinite(emp.kpiScore) ? emp.kpiScore : 86;
      const effectiveKpi = summary
        ? Math.max(0, Math.min(100, summary.effectiveKpiScore))
        : baseKpi;

      existing.kpiSum += effectiveKpi;
      existing.deductionBdt += summary ? Math.max(0, summary.salaryDeductionBdt) : 0;
      existing.warningCount += summary ? summary.warningsCount : 0;
      existing.lateCount += summary ? summary.lateDays : 0;
      existing.staffCount += 1;
      grouped.set(deptId, existing);
    }

    return Array.from(grouped.entries())
      .filter(([, v]) => v.staffCount > 0)
      .map(([deptId, v]) => {
        const words = v.name.replace(/&/g, '').split(/\s+/).filter(Boolean);
        const shortName =
          words.length > 2 ? `${words[0]} ${words[1]}` : v.name.length > 16 ? `${v.name.slice(0, 15)}…` : v.name;
        return {
          deptId,
          department: v.name,
          shortName,
          avgKpi: Number((v.kpiSum / v.staffCount).toFixed(1)),
          deductionBdt: Math.round(v.deductionBdt),
          warningCount: v.warningCount,
          lateCount: v.lateCount,
          staffCount: v.staffCount,
        };
      })
      .sort((a, b) => b.avgKpi - a.avgKpi);
  }, [data.employees, data.departments, data.attendanceRecords, policy]);

  const totals = useMemo(() => {
    const totalDeduction = chartData.reduce((s, d) => s + d.deductionBdt, 0);
    const totalWarnings = chartData.reduce((s, d) => s + d.warningCount, 0);
    const weightedKpi = chartData.length
      ? chartData.reduce((s, d) => s + d.avgKpi * d.staffCount, 0) /
        Math.max(1, chartData.reduce((s, d) => s + d.staffCount, 0))
      : 0;
    const topDept = chartData[0] || null;
    return { totalDeduction, totalWarnings, weightedKpi, topDept };
  }, [chartData]);

  const kpiBarColor = isDark ? '#9CD9E7' : '#375F9C';
  const deductionBarColor = isDark ? '#FB7185' : '#E11D48';
  const axisTickColor = isDark ? '#9EB1CF' : '#475E7C';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';

  return (
    <section
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4"
      aria-label="Average KPI Performance vs Salary Deductions by Department"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-interactive)] mb-1">
            <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{isBn ? 'বিভাগভিত্তিক KPI ও বেতন কর্তন বিশ্লেষণ' : 'Payroll & Performance Analytics'}</span>
          </div>
          <h3 className="text-base font-display font-bold text-[var(--text-primary)] leading-snug">
            {isBn
              ? 'গড় KPI পারফরম্যান্স বনাম বেতন কর্তন (ডিপার্টমেন্ট অনুযায়ী)'
              : 'Average KPI Performance vs. Salary Deductions by Department'}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            {isBn
              ? 'শুধুমাত্র Declined দেরির জন্য বেতন কর্তন দেখানো হয়েছে; Warning ও Approved ক্ষেত্রে কর্তন ৳০।'
              : 'Only declined late entries incur salary deductions; Warnings and Approved explanations strictly equal ৳0 deduction.'}
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] xl:shrink-0">
          <div className="min-w-0 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
            <div className="text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap">
              <TrendingUp className="w-3 h-3 text-sky-500 shrink-0" aria-hidden="true" />
              <span>{isBn ? 'গড় KPI' : 'Org Avg KPI'}</span>
            </div>
            <div className="font-mono font-bold text-sm tabular-nums text-[var(--brand-interactive)] mt-0.5">
              {totals.weightedKpi.toFixed(1)}
            </div>
          </div>
          <div className="min-w-0 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
            <div className="text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap">
              <Wallet className="w-3 h-3 text-rose-500 shrink-0" aria-hidden="true" />
              <span>{isBn ? 'মোট কর্তন' : 'Deductions'}</span>
            </div>
            <div className="font-mono font-bold text-sm tabular-nums text-rose-600 dark:text-rose-400 mt-0.5 whitespace-nowrap">
              {formatBdt(totals.totalDeduction)}
            </div>
          </div>
          <div className="min-w-0 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
            <div className="text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap">
              <ShieldAlert className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
              <span>{isBn ? 'Warning (৳০)' : 'Warnings (৳0)'}</span>
            </div>
            <div className="font-mono font-bold text-sm tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {totals.totalWarnings}
            </div>
          </div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="h-64 rounded-xl border border-dashed border-[var(--border-subtle)] flex items-center justify-center text-xs text-[var(--text-secondary)]">
          {isBn
            ? 'চার্ট দেখানোর জন্য কোনো ডিপার্টমেন্ট ডাটা নেই।'
            : 'No department employee records available for chart rendering.'}
        </div>
      ) : (
        <div className="w-full h-72 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 18, left: 4, bottom: 18 }}
              barGap={6}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fill: axisTickColor, fontSize: 11 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
                interval={0}
                angle={chartData.length > 6 ? -18 : 0}
                textAnchor={chartData.length > 6 ? 'end' : 'middle'}
                height={chartData.length > 6 ? 48 : 28}
              />
              <YAxis
                yAxisId="kpi"
                domain={[0, 100]}
                tick={{ fill: kpiBarColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={36}
                label={{
                  value: 'KPI Score',
                  angle: -90,
                  position: 'insideLeft',
                  offset: 10,
                  style: { fill: axisTickColor, fontSize: 10 },
                }}
              />
              <YAxis
                yAxisId="bdt"
                orientation="right"
                tick={{ fill: deductionBarColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v) => `৳${Number(v).toLocaleString('en-US')}`}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(55,95,156,0.06)' }}
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#CBD5E1',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: isDark ? '#F8FAFC' : '#0F172A',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.18)',
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as DeptChartDatum | undefined;
                  if (!row) return String(_label);
                  return `${row.department} (${row.staffCount} staff · ${row.lateCount} late · ${row.warningCount} warning ৳0)`;
                }}
                formatter={(value, name) => {
                  if (name === 'Salary Deductions (৳)') {
                    return [formatBdt(Number(value) || 0), name];
                  }
                  return [`${Number(value).toFixed(1)} / 100`, name];
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                iconType="circle"
              />
              <Bar
                yAxisId="kpi"
                dataKey="avgKpi"
                name="Avg KPI Score"
                fill={kpiBarColor}
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
              <Bar
                yAxisId="bdt"
                dataKey="deductionBdt"
                name="Salary Deductions (৳)"
                fill={deductionBarColor}
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {totals.topDept && (
        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            {isBn ? 'সর্বোচ্চ KPI বিভাগ:' : 'Top KPI Department:'}{' '}
            <strong className="text-[var(--text-primary)]">{totals.topDept.department}</strong> (
            <span className="font-mono">{totals.topDept.avgKpi.toFixed(1)}/100</span>)
          </span>
          <span className="font-mono">
            {chartData.length} {isBn ? 'টি সক্রিয় বিভাগ' : 'departments analyzed'}
          </span>
        </div>
      )}
    </section>
  );
};
