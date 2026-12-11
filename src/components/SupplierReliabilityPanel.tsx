import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Award, BellRing, CheckCircle2, ClipboardCheck, ShieldCheck, Truck } from 'lucide-react';
import { ThemeMode, VendorMaterialCategory } from '../core/types';
import {
  SLA_ON_TIME_THRESHOLD_PCT,
  VendorRankingFilter,
  VendorSortMode,
  buildVendorBreakdownRows,
  buildVendorReliabilityMetrics,
  computeSupplierQualityAndDeliveryRating,
  computeVendorBreakdownTotals,
  evaluateVendorSlaBreaches,
  filterVendorMetricsByRanking,
  isTopPerformerVendor,
  summarizeVendorReliability,
} from '../core/supplierReliability';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface SupplierReliabilityPanelProps {
  data: ErpBootstrapPayload;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onOpenNotifications?: () => void;
}

const VENDOR_CATEGORIES: Array<'all' | VendorMaterialCategory> = [
  'all',
  'Steel Coil & Sections',
  'Coatings & Consumables',
  'Fasteners & Mesh',
];

export const SupplierReliabilityPanel: React.FC<SupplierReliabilityPanelProps> = ({
  data,
  theme = 'light',
  onUpdated,
  onOpenNotifications,
}) => {
  const isDark = theme === 'dark';
  const isReadOnly = data.roleCapabilities.isReadOnly;
  const vendors = Array.isArray(data.vendorReliabilities) ? data.vendorReliabilities : [];
  const notifications = Array.isArray(data.notifications) ? data.notifications : [];

  const [categoryFilter, setCategoryFilter] = useState<'all' | VendorMaterialCategory>('all');
  const [rankingFilter, setRankingFilter] = useState<VendorRankingFilter>('all');
  const [sortBy, setSortBy] = useState<VendorSortMode>('reliability');
  const [showLogForm, setShowLogForm] = useState(false);

  const [selectedVendorId, setSelectedVendorId] = useState<string>(vendors[0]?.id || '');
  const [deliveredOnTime, setDeliveredOnTime] = useState<boolean>(true);
  const [unitsReceived, setUnitsReceived] = useState<number>(400);
  const [defectiveUnits, setDefectiveUnits] = useState<number>(2);
  const [submitting, setSubmitting] = useState(false);
  const [dispatchingAlerts, setDispatchingAlerts] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const categoryMetrics = useMemo(
    () => buildVendorReliabilityMetrics(vendors, categoryFilter, sortBy),
    [vendors, categoryFilter, sortBy]
  );

  const topPerformerCount = useMemo(
    () => categoryMetrics.filter(isTopPerformerVendor).length,
    [categoryMetrics]
  );

  const belowSlaInScopeCount = useMemo(
    () => categoryMetrics.filter((m) => m.onTimeDeliveryPct < SLA_ON_TIME_THRESHOLD_PCT).length,
    [categoryMetrics]
  );

  const metrics = useMemo(
    () => filterVendorMetricsByRanking(categoryMetrics, rankingFilter),
    [categoryMetrics, rankingFilter]
  );

  const summary = useMemo(() => summarizeVendorReliability(metrics), [metrics]);
  const complianceRatings = useMemo(
    () => computeSupplierQualityAndDeliveryRating(metrics),
    [metrics]
  );
  const complianceMap = useMemo(
    () => new Map(complianceRatings.map((row) => [row.id, row])),
    [complianceRatings]
  );
  const breakdownRows = useMemo(() => buildVendorBreakdownRows(metrics), [metrics]);
  const breakdownTotals = useMemo(
    () => computeVendorBreakdownTotals(breakdownRows),
    [breakdownRows]
  );
  const slaBreaches = useMemo(
    () => evaluateVendorSlaBreaches(vendors, SLA_ON_TIME_THRESHOLD_PCT),
    [vendors]
  );
  const unreadSlaNotifs = useMemo(
    () => notifications.filter((n) => n.category === 'sla_alert' && !n.read).length,
    [notifications]
  );

  const effectiveVendorId = selectedVendorId || metrics[0]?.id || vendors[0]?.id || '';

  const onTimeBarColor = isDark ? '#498FCC' : '#375F9C';
  const topPerformerBarColor = isDark ? '#34D399' : '#15803D';
  const defectLineColor = isDark ? '#FBBF24' : '#D97706';
  const targetLineColor = isDark ? '#9CD9E7' : '#282A75';
  const axisTickColor = isDark ? '#9EB1CF' : '#475E7C';

  async function handleLogDelivery(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveVendorId || isReadOnly) return;
    setSubmitting(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      const res = await storageService.recordVendorDelivery({
        vendorId: effectiveVendorId,
        deliveredOnTime,
        unitsReceived,
        defectiveUnits,
      });
      onUpdated(res.bootstrap);
      const alertSuffix =
        res.triggeredAlertsCount > 0
          ? ` Automated <${SLA_ON_TIME_THRESHOLD_PCT}% SLA alert sent to procurement manager(s): ${res.notifiedManagers.join(', ')}.`
          : '';
      setStatusMsg(
        `Logged QC delivery for ${res.vendor.vendorName}: On-Time ${res.vendor.onTimeDeliveryPct}% · Defect ${res.vendor.defectRatePct}%.${alertSuffix}`
      );
      setShowLogForm(false);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunSlaCheck() {
    if (isReadOnly) return;
    setDispatchingAlerts(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      const res = await storageService.runSupplyChainSlaCheck();
      onUpdated(res.bootstrap);
      setStatusMsg(
        res.triggeredAlertsCount > 0
          ? `Dispatched ${res.triggeredAlertsCount} automated <${SLA_ON_TIME_THRESHOLD_PCT}% SLA alert(s) to procurement managers (${res.notifiedManagers.join(', ')}).`
          : `All ${slaBreaches.length} breached vendor(s) already have active unread alerts in procurement manager inboxes (${res.notifiedManagers.join(', ')}).`
      );
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setDispatchingAlerts(false);
    }
  }

  return (
    <section
      aria-label="Supplier Reliability Breakdown"
      className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-5"
    >
      {/* Panel Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Vendor Quality &amp; SLA Analytics</span>
          </div>
          <h2 className="text-base font-display font-bold mt-0.5">
            Supplier Reliability Breakdown (On-Time Delivery vs. Defect Rate)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Track raw-steel coil, powder coating, and fastener supplier on-time delivery performance and incoming QC defect percentages.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs shrink-0">
          <select
            aria-label="Filter suppliers by material category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | VendorMaterialCategory)}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
          >
            {VENDOR_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort suppliers"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as VendorSortMode)}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
          >
            <option value="reliability">Top Reliability</option>
            <option value="lowest_on_time">Lowest On-Time %</option>
            <option value="highest_defect">Highest Defect %</option>
          </select>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setShowLogForm((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-white font-semibold whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log Delivery QC</span>
            </button>
          )}
        </div>
      </div>

      {/* Performance Ranking Filter Toolbar */}
      <div
        role="group"
        aria-label="Vendor Performance Ranking Filter"
        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="vendor-filter-all"
            onClick={() => setRankingFilter('all')}
            className={`px-3 py-1.5 rounded-md border font-semibold whitespace-nowrap shrink-0 transition-colors ${
              rankingFilter === 'all'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            All Ranked ({categoryMetrics.length})
          </button>
          <button
            type="button"
            data-testid="vendor-filter-top-performers"
            onClick={() => setRankingFilter('top_performers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-semibold whitespace-nowrap shrink-0 transition-colors ${
              rankingFilter === 'top_performers'
                ? 'border-emerald-600 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-emerald-500/50 hover:text-[var(--text-primary)]'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Top Tier (&gt;95% On-Time &amp; &lt;1% Defect) ({topPerformerCount})</span>
          </button>
          <button
            type="button"
            data-testid="vendor-filter-below-sla"
            onClick={() => setRankingFilter('below_sla')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-semibold whitespace-nowrap shrink-0 transition-colors ${
              rankingFilter === 'below_sla'
                ? 'border-amber-600 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-amber-500/50 hover:text-[var(--text-primary)]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Below 92% SLA ({belowSlaInScopeCount})</span>
          </button>
        </div>
        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          Highlighted green bars = &gt;95% On-Time &amp; &lt;1% Defect
        </span>
      </div>

      {/* Reliability Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)]">Evaluated Vendors</div>
          <div className="text-lg font-mono font-bold tabular-nums mt-0.5">{summary.vendorCount}</div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)]">Avg On-Time Delivery</div>
          <div className="text-lg font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-0.5">
            {summary.avgOnTimeDeliveryPct}%
          </div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)]">Weighted Defect Rate</div>
          <div className="text-lg font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {summary.weightedDefectRatePct}%
          </div>
        </div>
        <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <div className="text-[var(--text-secondary)] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            <span>Preferred Partners (&ge;92% SLA)</span>
          </div>
          <div className="text-lg font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.preferredVendorCount} / {summary.vendorCount}
          </div>
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errMsg && (
        <div role="alert" className="p-3 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs">
          {errMsg}
        </div>
      )}

      {/* Automated <92% On-Time SLA Threshold Alert Watchlist */}
      {slaBreaches.length > 0 && (
        <div
          data-testid="vendor-sla-breach-panel"
          className="p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-3 text-xs"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-display font-bold text-sm text-[var(--text-primary)]">
                  Automated SLA Threshold Alert: {slaBreaches.length} Vendor{slaBreaches.length === 1 ? '' : 's'} Below {SLA_ON_TIME_THRESHOLD_PCT}% On-Time Delivery
                </div>
                <p className="text-[var(--text-secondary)] mt-0.5">
                  Procurement managers are automatically notified whenever a supplier drops below {SLA_ON_TIME_THRESHOLD_PCT}% on-time delivery
                  {unreadSlaNotifs > 0 ? ` · ${unreadSlaNotifs} unread SLA alert(s) in your inbox` : ''}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={dispatchingAlerts}
                  onClick={handleRunSlaCheck}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-600/40 bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>{dispatchingAlerts ? 'Notifying...' : 'Notify Procurement'}</span>
                </button>
              )}
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-white font-semibold whitespace-nowrap shrink-0"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <span>Open Notifications</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {slaBreaches.map((b) => (
              <div
                key={b.vendorId}
                className="px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{b.vendorName}</div>
                  <div className="font-mono text-[10px] text-[var(--text-secondary)] truncate">
                    {b.vendorCode} · {b.materialCategory}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-mono font-bold tabular-nums ${
                      b.severity === 'critical'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {b.onTimeDeliveryPct}%
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                    -{b.deficitPct}% vs 92% SLA
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Optional Log Incoming Vendor Delivery QC Form */}
      {showLogForm && !isReadOnly && (
        <form
          onSubmit={handleLogDelivery}
          className="p-4 rounded-lg border border-[var(--brand-primary)] bg-[var(--surface-elevated)] space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">Record Incoming Vendor Delivery &amp; Defect Inspection</h3>
            <button
              type="button"
              onClick={() => setShowLogForm(false)}
              className="text-[var(--text-secondary)] hover:underline"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Vendor</span>
              <select
                aria-label="Select supplier for delivery inspection"
                value={effectiveVendorId}
                onChange={(e) => setSelectedVendorId(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vendorCode} · {v.vendorName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Schedule Adherence</span>
              <select
                aria-label="Delivery schedule adherence"
                value={deliveredOnTime ? 'on_time' : 'delayed'}
                onChange={(e) => setDeliveredOnTime(e.target.value === 'on_time')}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
              >
                <option value="on_time">On-Time Delivery</option>
                <option value="delayed">Delayed Delivery</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Units Received</span>
              <input
                type="number"
                min={1}
                value={unitsReceived}
                onChange={(e) => setUnitsReceived(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Defective Units Found</span>
              <input
                type="number"
                min={0}
                value={defectiveUnits}
                onChange={(e) => setDefectiveUnits(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md text-white font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Saving Inspection...' : 'Commit Vendor QC Log'}
            </button>
          </div>
        </form>
      )}

      {/* Charts + Table Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Dual-Axis Recharts ComposedChart */}
        <div className="xl:col-span-6 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold">On-Time Delivery (%) &amp; Defect Rate (%) per Vendor</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] shrink-0">SLA Target: 92%</span>
          </div>
          <div className="w-full h-72" data-testid="supplier-reliability-chart">
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={metrics} margin={{ top: 12, right: 8, left: -14, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  interval={0}
                  height={32}
                />
                <YAxis
                  yAxisId="left"
                  domain={[60, 100]}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  unit="%"
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 6]}
                  tick={{ fontSize: 11, fill: defectLineColor }}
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
                <ReferenceLine
                  yAxisId="left"
                  y={92}
                  stroke={targetLineColor}
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
                />
                <Bar
                  yAxisId="left"
                  dataKey="onTimeDeliveryPct"
                  name="On-Time Delivery (%)"
                  fill={onTimeBarColor}
                  barSize={26}
                  radius={[4, 4, 0, 0]}
                >
                  {metrics.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={isTopPerformerVendor(entry) ? topPerformerBarColor : onTimeBarColor}
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="defectRatePct"
                  name="Defect Rate (%)"
                  stroke={defectLineColor}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: defectLineColor }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Supplier Quality & Delivery Compliance Rating Chart */}
        <div className="xl:col-span-6 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold">Supplier Quality &amp; Delivery Compliance Rating</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] shrink-0">
              {complianceRatings.filter((r) => r.complianceGrade === 'A+ Compliant').length} A+ ·{' '}
              {complianceRatings.filter((r) => r.complianceGrade === 'B Standard').length} B ·{' '}
              {complianceRatings.filter((r) => r.complianceGrade === 'C Watchlist').length} C
            </span>
          </div>
          <div className="w-full h-72" data-testid="supplier-compliance-rating-chart">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={complianceRatings} margin={{ top: 12, right: 8, left: -14, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.22)" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  interval={0}
                  height={32}
                />
                <YAxis
                  domain={[60, 100]}
                  tick={{ fontSize: 11, fill: axisTickColor }}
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
                <ReferenceLine
                  y={92}
                  stroke={targetLineColor}
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
                />
                <Bar
                  dataKey="qualityScorePct"
                  name="Quality Score (%)"
                  fill={topPerformerBarColor}
                  barSize={14}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="onTimeDeliveryPct"
                  name="Delivery SLA (%)"
                  fill={onTimeBarColor}
                  barSize={14}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="compositeCompliancePct"
                  name="Compliance Rating (%)"
                  fill={isDark ? '#A78BFA' : '#282A75'}
                  barSize={14}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Supplier Scorecard Table */}
        <div className="xl:col-span-12 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] overflow-hidden text-xs">
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--surface-elevated)]">
            <span className="font-display font-bold">Vendor Scorecard, Compliance Grade &amp; Lead Time</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {metrics.length} suppliers
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="text-[11px] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2.5 px-3">Supplier</th>
                  <th className="py-2.5 px-3 text-right">Deliveries</th>
                  <th className="py-2.5 px-3 text-right">On-Time %</th>
                  <th className="py-2.5 px-3 text-right">Defect %</th>
                  <th className="py-2.5 px-3 text-right">Compliance %</th>
                  <th className="py-2.5 px-3 text-right">Lead</th>
                  <th className="py-2.5 px-3">Grade / Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {metrics.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-center text-[var(--text-secondary)]">
                      No vendors match the selected ranking &amp; category filter.
                    </td>
                  </tr>
                ) : (
                  metrics.map((m, idx) => {
                    const topTier = isTopPerformerVendor(m);
                    const rating = complianceMap.get(m.id);
                    return (
                      <tr
                        key={m.id}
                        data-top-performer={topTier ? 'true' : 'false'}
                        className={`transition-colors ${
                          topTier
                            ? 'bg-emerald-500/[0.08] hover:bg-emerald-500/[0.13]'
                            : 'hover:bg-[var(--surface-elevated)]/60'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">#{idx + 1}</span>
                            <span>{m.vendorName}</span>
                            {topTier && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                <Award className="w-3 h-3" aria-hidden="true" />
                                Top Tier
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {m.vendorCode} · {m.materialCategory}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {m.onTimeDeliveries}/{m.totalDeliveries}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                          <div
                            className={
                              m.onTimeDeliveryPct < SLA_ON_TIME_THRESHOLD_PCT
                                ? 'text-rose-600 dark:text-rose-400'
                                : topTier
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--brand-interactive)]'
                            }
                          >
                            {m.onTimeDeliveryPct}%
                          </div>
                          {m.onTimeDeliveryPct < SLA_ON_TIME_THRESHOLD_PCT && (
                            <div className="text-[10px] font-normal text-amber-600 dark:text-amber-400">
                              Below 92%
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                            m.defectRatePct > 2.5
                              ? 'text-rose-600 dark:text-rose-400'
                              : m.defectRatePct >= 1
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {m.defectRatePct}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[var(--text-primary)]">
                          {rating ? `${rating.compositeCompliancePct}%` : `${m.reliabilityScore}%`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {m.avgLeadTimeDays}d
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`text-[11px] font-semibold ${
                              m.tier === 'Preferred'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : m.tier === 'Watchlist'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {rating ? rating.complianceGrade : m.tier} · {topTier ? 'Elite' : m.tier}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detailed Vendor Defect Rate & On-Time Delivery Score Breakdown Table */}
        <div
          data-testid="vendor-defect-ontime-breakdown-table"
          className="xl:col-span-12 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] overflow-hidden text-xs"
        >
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-elevated)]">
            <div>
              <span className="font-display font-bold">
                Detailed Vendor Defect Rate &amp; On-Time Delivery Score Breakdown
              </span>
              <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                Unit inspection pass/reject counts · Delivery punctuality vs. {SLA_ON_TIME_THRESHOLD_PCT}% SLA target
              </span>
            </div>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
              {breakdownTotals.totalUnitsSupplied.toLocaleString()} units audited · {breakdownTotals.totalDefectiveUnits.toLocaleString()} defective
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="text-[11px] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2.5 px-3">Supplier &amp; Origin</th>
                  <th className="py-2.5 px-3 text-right">Total Deliv.</th>
                  <th className="py-2.5 px-3 text-right">On-Time</th>
                  <th className="py-2.5 px-3 text-right">Late</th>
                  <th className="py-2.5 px-3 text-right">On-Time Score</th>
                  <th className="py-2.5 px-3 text-right">SLA Δ (92%)</th>
                  <th className="py-2.5 px-3 text-right">Units Supplied</th>
                  <th className="py-2.5 px-3 text-right">Passed Units</th>
                  <th className="py-2.5 px-3 text-right">Defective Units</th>
                  <th className="py-2.5 px-3 text-right">Defect Rate</th>
                  <th className="py-2.5 px-3 text-right">Quality Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {breakdownRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-6 px-4 text-center text-[var(--text-secondary)]">
                      No vendor breakdown records match the current filter.
                    </td>
                  </tr>
                ) : (
                  breakdownRows.map((row) => (
                    <tr key={row.id} className="hover:bg-[var(--surface-elevated)]/60 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[var(--text-primary)]">{row.vendorName}</div>
                        <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {row.vendorCode} · {row.location} · {row.materialCategory}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.totalDeliveries}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {row.onTimeDeliveries}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          row.lateDeliveries > 0
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {row.lateDeliveries}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          row.onTimeDeliveryPct < SLA_ON_TIME_THRESHOLD_PCT
                            ? 'text-rose-600 dark:text-rose-400'
                            : row.onTimeDeliveryPct >= 95
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--brand-interactive)]'
                        }`}
                      >
                        {row.onTimeDeliveryPct}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          row.slaDeltaPct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                        }`}
                      >
                        {row.slaDeltaPct >= 0 ? `+${row.slaDeltaPct}%` : `${row.slaDeltaPct}%`}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.totalUnitsSupplied.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.passedUnits.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          row.defectiveUnits > 0
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {row.defectiveUnits.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          row.defectRatePct > 2.5
                            ? 'text-rose-600 dark:text-rose-400'
                            : row.defectRatePct >= 1
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {row.defectRatePct}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        {row.qualityScorePct}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {breakdownRows.length > 0 && (
                <tfoot className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-semibold">
                  <tr>
                    <td className="py-2.5 px-3">
                      Weighted / Scoped Total ({breakdownTotals.vendorCount} Vendors)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.totalDeliveries}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {breakdownTotals.totalOnTimeDeliveries}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {breakdownTotals.totalLateDeliveries}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.weightedOnTimePct}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {Number((breakdownTotals.weightedOnTimePct - SLA_ON_TIME_THRESHOLD_PCT).toFixed(1)) >= 0
                        ? `+${Number((breakdownTotals.weightedOnTimePct - SLA_ON_TIME_THRESHOLD_PCT).toFixed(1))}%`
                        : `${Number((breakdownTotals.weightedOnTimePct - SLA_ON_TIME_THRESHOLD_PCT).toFixed(1))}%`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.totalUnitsSupplied.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.totalPassedUnits.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {breakdownTotals.totalDefectiveUnits.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.weightedDefectRatePct}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {breakdownTotals.avgQualityScorePct}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
