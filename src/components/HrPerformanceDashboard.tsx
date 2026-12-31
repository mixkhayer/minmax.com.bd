import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CheckSquare, Search, TrendingUp, Users } from 'lucide-react';
import {
  EmployeePerformanceMetric,
  buildDepartmentPerformanceSummary,
  buildEmployeeHistoricalTrend,
  buildEmployeePerformanceMetrics,
  buildMonthlyPerformanceTrends,
} from '../core/hrAnalytics';
import { ErpBootstrapPayload } from '../services/storageService';
import { ThemeMode } from '../core/types';
import { AnimatedCounter } from './AnimatedCounter';

interface HrPerformanceDashboardProps {
  data: ErpBootstrapPayload;
  theme?: ThemeMode;
}

export const HrPerformanceDashboard: React.FC<HrPerformanceDashboardProps> = ({
  data,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const taskSeriesColor = isDark ? '#9CD9E7' : '#282A75';
  const axisTickColor = isDark ? '#9EB1CF' : '#475E7C';
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [monthsCount, setMonthsCount] = useState<6 | 9 | 12>(6);
  const [search, setSearch] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');

  const allMetrics = useMemo(
    () => buildEmployeePerformanceMetrics(data.employees, data.departments, data.requests, departmentFilter),
    [data.employees, data.departments, data.requests, departmentFilter]
  );

  const visibleMetrics = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allMetrics;
    return allMetrics.filter(
      (m) =>
        m.nameEn.toLowerCase().includes(q) ||
        m.employeeCode.toLowerCase().includes(q) ||
        m.departmentName.toLowerCase().includes(q)
    );
  }, [allMetrics, search]);

  const selectedEmployee: EmployeePerformanceMetric | null = useMemo(() => {
    if (visibleMetrics.length === 0) return null;
    return visibleMetrics.find((m) => m.employeeId === selectedEmployeeId) || visibleMetrics[0];
  }, [visibleMetrics, selectedEmployeeId]);

  const monthlyTrends = useMemo(
    () => buildMonthlyPerformanceTrends(allMetrics, data.requests, monthsCount),
    [allMetrics, data.requests, monthsCount]
  );

  const departmentComparison = useMemo(() => {
    const baseMetrics = buildEmployeePerformanceMetrics(data.employees, data.departments, data.requests, 'all');
    return buildDepartmentPerformanceSummary(baseMetrics, data.departments);
  }, [data.employees, data.departments, data.requests]);

  const employeeHistory = useMemo(
    () => (selectedEmployee ? buildEmployeeHistoricalTrend(selectedEmployee, monthsCount) : []),
    [selectedEmployee, monthsCount]
  );

  const avgKpiNum = allMetrics.length
    ? allMetrics.reduce((s, m) => s + m.kpiScore, 0) / allMetrics.length
    : 0;
  const avgTaskRate = allMetrics.length
    ? Math.round(allMetrics.reduce((s, m) => s + m.taskCompletionRate, 0) / allMetrics.length)
    : 0;
  const exceedsCount = allMetrics.filter((m) => m.performanceTier === 'Exceeds').length;
  const totalCompletedTasks = allMetrics.reduce((s, m) => s + m.completedTasks, 0);

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <label className="text-[var(--text-secondary)] font-semibold whitespace-nowrap shrink-0" htmlFor="hr-dept-filter">
            Department:
          </label>
          <select
            id="hr-dept-filter"
            aria-label="Filter performance by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] max-w-full"
          >
            <option value="all">All Departments ({data.departments.length})</option>
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameEn}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:flex-none min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search employee or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
            />
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] shrink-0 self-start lg:self-auto">
          {([6, 9, 12] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonthsCount(m)}
              className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                monthsCount === m ? 'text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              style={monthsCount === m ? { backgroundColor: 'var(--brand-primary)' } : undefined}
            >
              {m}M Trend
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Evaluated Workforce</span>
            <Users className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <AnimatedCounter value={allMetrics.length} />
          </div>
        </div>
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Average KPI Score</span>
            <TrendingUp className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
            <AnimatedCounter value={avgKpiNum} decimals={1} suffix="%" />
          </div>
        </div>
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Task Completion Rate</span>
            <CheckSquare className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            <AnimatedCounter value={avgTaskRate} suffix="%" />{' '}
            <span className="text-[11px] font-normal text-[var(--text-secondary)]">
              (<AnimatedCounter value={totalCompletedTasks} /> done)
            </span>
          </div>
        </div>
        <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Top Performers (&ge;90 KPI)</span>
            <Award className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <AnimatedCounter value={exceedsCount} />
          </div>
        </div>
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Historical KPI & Task Completion Trend */}
        <section className="lg:col-span-7 p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
          <div>
            <h2 className="text-sm font-display font-bold">
              Historical KPI &amp; Task Completion Trend ({monthsCount} Months)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Monthly workforce KPI average, task completion ratio, and SLA compliance rate.
            </p>
          </div>
          <div className="w-full h-72" data-testid="hr-historical-trend-chart">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={monthlyTrends} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="kpiGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#498FCC" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#498FCC" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="taskGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={taskSeriesColor} stopOpacity={isDark ? 0.28 : 0.16} />
                    <stop offset="95%" stopColor={taskSeriesColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: axisTickColor }} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="avgKpi"
                  name="Avg KPI (%)"
                  stroke="#498FCC"
                  strokeWidth={2.5}
                  fill="url(#kpiGradient)"
                />
                <Area
                  type="monotone"
                  dataKey="taskCompletionRate"
                  name="Task Completion (%)"
                  stroke={taskSeriesColor}
                  strokeWidth={2.25}
                  fill="url(#taskGradient)"
                />
                <Area
                  type="monotone"
                  dataKey="slaCompliance"
                  name="SLA On-Time (%)"
                  stroke="#15803D"
                  strokeWidth={1.8}
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Department Comparison Bar Chart */}
        <section className="lg:col-span-5 p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
          <div>
            <h2 className="text-sm font-display font-bold">
              Department KPI vs Task Completion
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Cross-department benchmark across MinMax engineering, factory, and corporate teams.
            </p>
          </div>
          <div className="w-full h-72" data-testid="hr-dept-comparison-chart">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={departmentComparison.slice(0, 7)} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis dataKey="departmentCode" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="avgKpi" name="Avg KPI" fill="#375F9C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="taskCompletionRate" name="Task Rate %" fill="#498FCC" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Employee Individual Drill-down & Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Employee KPI Table */}
        <section className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden text-xs">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold">Employee KPIs &amp; Task Completion Rates</h2>
            <span className="text-[var(--text-secondary)] whitespace-nowrap">Click any row to inspect history</span>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto no-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--surface-elevated)] text-[11px] text-[var(--text-secondary)] sticky top-0">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Employee</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Department</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">KPI</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Tasks</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Rate</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {visibleMetrics.slice(0, 25).map((row) => {
                  const isSelected = selectedEmployee?.employeeId === row.employeeId;
                  return (
                    <tr
                      key={row.employeeId}
                      onClick={() => setSelectedEmployeeId(row.employeeId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--brand-tint)]'
                          : 'hover:bg-[var(--surface-elevated)]/60'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{row.nameEn}</div>
                        <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {row.employeeCode}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">{row.departmentName}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.kpiScore}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.completedTasks}/{row.assignedTasks}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[var(--brand-interactive)]">
                        {row.taskCompletionRate}%
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            row.performanceTier === 'Exceeds'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.performanceTier === 'On Track'
                              ? 'text-[var(--brand-interactive)]'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {row.performanceTier}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Individual Historical Performance Card */}
        <section className="lg:col-span-5 p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
          {selectedEmployee ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] text-[var(--brand-interactive)]">
                    {selectedEmployee.employeeCode} · {selectedEmployee.departmentName}
                  </div>
                  <h2 className="text-base font-display font-bold">{selectedEmployee.nameEn}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    KPI Trajectory &amp; Monthly Task Completion
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
                    {selectedEmployee.kpiScore}%
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    SLA: <span className="font-mono">{selectedEmployee.onTimeSlaRate}%</span>
                  </div>
                </div>
              </div>

              <div className="w-full h-60" data-testid="hr-employee-history-chart">
                <ResponsiveContainer width="100%" height={230}>
                  <LineChart data={employeeHistory} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisTickColor }} />
                    <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: axisTickColor }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      type="monotone"
                      dataKey="kpiScore"
                      name="KPI Score"
                      stroke="#498FCC"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="taskCompletionRate"
                      name="Task Completion %"
                      stroke={taskSeriesColor}
                      strokeWidth={2.25}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
              No employees match the current filter.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
