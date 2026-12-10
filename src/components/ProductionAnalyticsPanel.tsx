import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import { ThemeMode } from '../core/types';
import {
  ProductionAnalyticsScope,
  buildDailyStampedAnalytics,
  summarizeProductionDailyAnalytics,
} from '../core/productionAnalytics';
import { ErpBootstrapPayload } from '../services/storageService';

interface ProductionAnalyticsPanelProps {
  data: ErpBootstrapPayload;
  theme?: ThemeMode;
}

export const ProductionAnalyticsPanel: React.FC<ProductionAnalyticsPanelProps> = ({
  data,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [scope, setScope] = useState<ProductionAnalyticsScope>('uprights');

  const orders = useMemo(
    () => (Array.isArray(data.productionOrders) ? data.productionOrders : []),
    [data.productionOrders]
  );
  const scanEvents = useMemo(
    () => (Array.isArray(data.qrScanEvents) ? data.qrScanEvents : []).filter((e) => e.module === 'production'),
    [data.qrScanEvents]
  );

  const series = useMemo(
    () => buildDailyStampedAnalytics(orders, scanEvents, scope),
    [orders, scanEvents, scope]
  );

  const summary = useMemo(
    () => summarizeProductionDailyAnalytics(series, orders, scope),
    [series, orders, scope]
  );

  const axisTickColor = isDark ? '#9EB1CF' : '#475E7C';
  const stampedBarColor = isDark ? '#498FCC' : '#375F9C';
  const rejectedBarColor = isDark ? '#F87171' : '#DC2626';
  const rejectRateLineColor = isDark ? '#FBBF24' : '#D97706';

  return (
    <section
      aria-label="Daily Stamped Uprights vs Rejected Batches Analytics"
      data-testid="production-analytics-panel"
      className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Real-Time Stamping Line Telemetry · Gazipur CNC Shop Floor</span>
          </div>
          <h2 className="text-base font-display font-bold mt-0.5">
            Daily Stamped Rack Upright Frames vs. Rejected Batches
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Live 7-day rolling breakdown updating automatically on every station QR scan, completed frame count, and QC reject entry.
          </p>
        </div>

        <div
          role="group"
          aria-label="Production Analytics Scope Filter"
          className="inline-flex items-center gap-1.5 text-xs shrink-0"
        >
          <button
            type="button"
            data-testid="production-scope-uprights"
            onClick={() => setScope('uprights')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors ${
              scope === 'uprights'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upright Frames (MM-UPR)</span>
          </button>
          <button
            type="button"
            data-testid="production-scope-all"
            onClick={() => setScope('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors ${
              scope === 'all'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            <span>All Stamped Batches</span>
          </button>
        </div>
      </div>

      {/* Real-Time Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)]">
            {scope === 'uprights' ? 'Stamped Upright Frames (7d)' : 'Stamped Component Units (7d)'}
          </div>
          <div
            data-testid="prod-analytics-stamped-total"
            className="text-lg font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-0.5"
          >
            {summary.totalStampedUnits.toLocaleString()}
          </div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)] flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
            <span>Rejected Batches (7d)</span>
          </div>
          <div
            data-testid="prod-analytics-rejected-batches"
            className="text-lg font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5"
          >
            {summary.totalRejectedBatches} batches ({summary.totalRejectedUnits} units)
          </div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            <span>First-Pass Yield</span>
          </div>
          <div className="text-lg font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.firstPassYieldPct}%
          </div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)]">Active Orders in Scope</div>
          <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
            {summary.activeOrderCount} · {summary.rejectionRatePct}% reject
          </div>
        </div>
      </div>

      {/* Recharts Real-Time ComposedChart */}
      <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-display font-bold">
            7-Day Daily Output: Stamped Units vs. Rejected Units &amp; Scrap Rate (%)
          </span>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            Scope: {scope === 'uprights' ? 'MM-UPR Upright Frames' : 'All Production Work Orders'}
          </span>
        </div>

        <div className="w-full h-64" data-testid="production-daily-chart">
          <ResponsiveContainer width="100%" height={256}>
            <ComposedChart data={series} margin={{ top: 10, right: 10, left: -12, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
              <XAxis
                dataKey="dayLabel"
                tick={{ fontSize: 11, fill: axisTickColor }}
                interval={0}
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: axisTickColor }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 15]}
                tick={{ fontSize: 11, fill: rejectRateLineColor }}
                unit="%"
              />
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
              <Bar
                yAxisId="left"
                dataKey="stampedUnits"
                name={scope === 'uprights' ? 'Stamped Upright Frames' : 'Stamped Units'}
                fill={stampedBarColor}
                barSize={24}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="rejectedUnits"
                name="Rejected / Scrap Units"
                fill={rejectedBarColor}
                barSize={14}
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="rejectionRatePct"
                name="Rejection Rate (%)"
                stroke={rejectRateLineColor}
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: rejectRateLineColor }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
