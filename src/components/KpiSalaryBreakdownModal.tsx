import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Factory,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  EmployeeAttendanceSummary,
  resolveEffectiveDecision,
} from '../core/attendancePolicy';
import {
  AttendanceDecision,
  AttendancePolicyConfig,
  AttendanceRecord,
  Language,
} from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface KpiSalaryBreakdownModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  data: ErpBootstrapPayload;
  policy: AttendancePolicyConfig;
  summaries: EmployeeAttendanceSummary[];
  records: AttendanceRecord[];
  initialEmployeeId?: string | null;
  isAuthorized: boolean;
  onQuickDecide: (record: AttendanceRecord, decision: Exclude<AttendanceDecision, 'none'>) => void;
  onApproved: (updated: ErpBootstrapPayload, message: string) => void;
}

function formatBdt(amount: number | null): string {
  if (amount === null) return 'Restricted';
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export const KpiSalaryBreakdownModal: React.FC<KpiSalaryBreakdownModalProps> = ({
  open,
  onClose,
  language,
  data,
  policy,
  summaries,
  records,
  initialEmployeeId = null,
  isAuthorized,
  onQuickDecide,
  onApproved,
}) => {
  const isBn = language === 'bn';
  const [selectedEmpId, setSelectedEmpId] = useState<string>(initialEmployeeId || 'ALL');
  const [approvalNote, setApprovalNote] = useState('');
  const [approving, setApproving] = useState(false);
  const [approvalErr, setApprovalErr] = useState<string | null>(null);

  const employeeMap = useMemo(
    () => new Map(data.employees.map((e) => [e.id, e])),
    [data.employees]
  );

  const scopedSummaries = useMemo(() => {
    if (selectedEmpId === 'ALL') return summaries;
    return summaries.filter((s) => s.employeeId === selectedEmpId);
  }, [summaries, selectedEmpId]);

  const scopedRecords = useMemo(() => {
    if (selectedEmpId === 'ALL') return records;
    return records.filter((r) => r.employeeId === selectedEmpId);
  }, [records, selectedEmpId]);

  const totals = useMemo(() => {
    const anyRedacted = scopedSummaries.some((s) => s.baseSalaryBdt === null);
    const totalBase = anyRedacted
      ? null
      : scopedSummaries.reduce((sum, s) => sum + (s.baseSalaryBdt || 0), 0);
    const totalDeduction = scopedSummaries.reduce((sum, s) => sum + s.salaryDeductionBdt, 0);
    const totalNet = totalBase !== null ? Math.max(0, totalBase - totalDeduction) : null;
    const warningsCount = scopedSummaries.reduce((sum, s) => sum + s.warningsCount, 0);
    const declinedCount = scopedSummaries.reduce((sum, s) => sum + s.declinedCount, 0);
    const approvedCount = scopedSummaries.reduce((sum, s) => sum + s.approvedExcuses, 0);
    const pendingLateCount = scopedRecords.filter(
      (r) =>
        (r.status === 'Late' || r.status === 'Absent' || r.status === 'Early Out') &&
        resolveEffectiveDecision(r) === 'none'
    ).length;
    return {
      totalBase,
      totalDeduction,
      totalNet,
      warningsCount,
      declinedCount,
      approvedCount,
      pendingLateCount,
    };
  }, [scopedSummaries, scopedRecords]);

  // Decision breakdown bar chart data
  const outcomeChartData = useMemo(
    () => [
      {
        label: isBn ? 'Approved (৳0)' : 'Approved (৳0)',
        count: totals.approvedCount,
        color: '#10b981',
      },
      {
        label: isBn ? 'Warning (৳0)' : 'Warning (৳0)',
        count: totals.warningsCount,
        color: '#f59e0b',
      },
      {
        label: isBn ? 'Pending' : 'Pending Late',
        count: totals.pendingLateCount,
        color: '#0ea5e9',
      },
      {
        label: isBn ? 'Declined (৳Cut)' : 'Declined (Deduct)',
        count: totals.declinedCount,
        color: '#e11d48',
      },
    ],
    [totals, isBn]
  );

  // KPI & Deduction comparison across staff with late/absent activity (top 8)
  const staffImpactChartData = useMemo(() => {
    const active = scopedSummaries
      .filter((s) => s.lateDays > 0 || s.absentDays > 0 || s.warningsCount > 0 || s.salaryDeductionBdt > 0)
      .slice(0, 8);
    const source = active.length > 0 ? active : scopedSummaries.slice(0, 6);
    return source.map((s) => ({
      name: s.nameEn.split(' ')[0],
      fullName: s.nameEn,
      baseKpi: s.baseKpiScore,
      effectiveKpi: s.effectiveKpiScore,
      deductionBdt: s.salaryDeductionBdt,
      warnings: s.warningsCount,
    }));
  }, [scopedSummaries]);

  // Unresolved late entries & issued warnings to review before payroll approval
  const reviewQueue = useMemo(
    () =>
      scopedRecords
        .filter((r) => {
          const dec = resolveEffectiveDecision(r);
          return (
            ((r.status === 'Late' || r.status === 'Absent' || r.status === 'Early Out') &&
              dec === 'none') ||
            dec === 'warning'
          );
        })
        .sort((a, b) => {
          const aPending = resolveEffectiveDecision(a) === 'none' ? 0 : 1;
          const bPending = resolveEffectiveDecision(b) === 'none' ? 0 : 1;
          return aPending - bPending || b.date.localeCompare(a.date);
        }),
    [scopedRecords]
  );

  const handleApprovePayrollReview = async () => {
    if (!isAuthorized || approving) return;
    setApproving(true);
    setApprovalErr(null);
    try {
      const monthLabel = new Date().toISOString().slice(0, 7);
      const res = await storageService.approvePayrollAttendanceReview({
        monthLabel,
        totalBasePayrollBdt: totals.totalBase || 0,
        totalDeductionBdt: totals.totalDeduction,
        warningsCount: totals.warningsCount,
        pendingCount: totals.pendingLateCount,
        note: approvalNote.trim(),
      });
      onApproved(
        res.bootstrap,
        isBn
          ? `${monthLabel} মাসের KPI ও বেতন কর্তন পর্যালোচনা অনুমোদিত হয়েছে (Warning: ${totals.warningsCount}টি — ৳০ কর্তন, Declined কর্তন: ৳${totals.totalDeduction})।`
          : `Payroll Attendance Review approved for ${monthLabel} — Warnings: ${totals.warningsCount} (৳0 cut), Declined Deductions: ৳${totals.totalDeduction}.`
      );
      setApprovalNote('');
      onClose();
    } catch (err: any) {
      setApprovalErr(err?.message || 'Unable to record payroll attendance approval.');
    } finally {
      setApproving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="KPI & Salary Deduction Breakdown"
    >
      <div className="w-full max-w-5xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-interactive)] mb-1">
              <Wallet className="w-4 h-4" />
              {isBn ? 'চূড়ান্ত বেতন অনুমোদনের পূর্বে পর্যালোচনা' : 'Pre-Payroll Approval Breakdown'}
            </div>
            <h2 className="text-xl font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'ভিজ্যুয়াল KPI ও বেতন কর্তন বিশ্লেষণ (Breakdown)'
                : 'Visual KPI & Salary Deduction Breakdown'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? `HQ শিফট ${policy.hqShiftStart} · Factory শিফট ${policy.factoryShiftStart} · Warning দিলে বেতন থেকে কোনো টাকা কাটা হয় না (৳০)।`
                : `HQ Shift ${policy.hqShiftStart} · Factory Shift ${policy.factoryShiftStart} · Warnings carry strictly ৳0 salary deduction.`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Filter breakdown by employee"
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs text-[var(--text-primary)]"
            >
              <option value="ALL">{isBn ? 'সকল কর্মী (Consolidated)' : 'All Staff (Consolidated)'}</option>
              {summaries.map((s) => (
                <option key={s.employeeId} value={s.employeeId}>
                  {s.nameEn} ({s.employeeCode})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close breakdown modal"
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Readiness Status Banner */}
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              totals.pendingLateCount > 0
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {totals.pendingLateCount > 0 ? (
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
              )}
              <div>
                <p className="font-bold">
                  {totals.pendingLateCount > 0
                    ? isBn
                      ? `${totals.pendingLateCount}টি দেরি এন্ট্রির সিদ্ধান্ত এখনো বাকি আছে`
                      : `${totals.pendingLateCount} Late Entries Pending Decision Before Payroll Lock`
                    : isBn
                    ? 'সকল দেরি এন্ট্রি নিষ্পত্তি হয়েছে — পেরোল অনুমোদনের জন্য প্রস্তুত'
                    : 'All Late Entries Resolved — Ready for Final Payroll Approval'}
                </p>
                <p className="opacity-85 mt-0.5">
                  {isBn
                    ? `মোট Warning: ${totals.warningsCount}টি (৳০ কর্তন) · Declined: ${totals.declinedCount}টি (${formatBdt(totals.totalDeduction)} কর্তন)`
                    : `Total Warnings: ${totals.warningsCount} (৳0 deducted) · Declined: ${totals.declinedCount} (${formatBdt(totals.totalDeduction)} deducted)`}
                </p>
              </div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60">
              <div className="text-[var(--text-secondary)]">{isBn ? 'মোট মূল বেতন' : 'Base Payroll'}</div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1 text-[var(--text-primary)]">
                {formatBdt(totals.totalBase)}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/10">
              <div className="text-amber-800 dark:text-amber-300 font-medium">
                {isBn ? 'Warning জারি (৳০)' : 'Warnings (৳0 Cut)'}
              </div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1 text-amber-700 dark:text-amber-200">
                {totals.warningsCount} <span className="text-xs font-normal">(৳0)</span>
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-rose-500/35 bg-rose-500/10">
              <div className="text-rose-700 dark:text-rose-300 font-medium">
                {isBn ? 'মোট কর্তন (Declined)' : 'Declined Deductions'}
              </div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1 text-rose-600 dark:text-rose-300">
                -{formatBdt(totals.totalDeduction)}
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10">
              <div className="text-emerald-800 dark:text-emerald-300 font-medium">
                {isBn ? 'প্রদেয় বেতন (Net)' : 'Net Payable Payroll'}
              </div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1 text-emerald-700 dark:text-emerald-200">
                {formatBdt(totals.totalNet)}
              </div>
            </div>
          </div>

          {/* Visual Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Outcome Distribution Chart */}
            <div className="lg:col-span-5 p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-2">
              <h3 className="text-sm font-display font-bold text-[var(--text-primary)]">
                {isBn ? 'সিদ্ধান্তের ধরন (Outcome Breakdown)' : 'Late Entry Decision Breakdown'}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {isBn
                  ? 'Approved ও Warning = ৳০ কর্তন · শুধু Declined = বেতন কর্তন।'
                  : 'Approved & Warning keep salary untouched (৳0).'}
              </p>
              <div className="w-full h-56">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={outcomeChartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Records" radius={[6, 6, 0, 0]}>
                      {outcomeChartData.map((item) => (
                        <Cell key={item.label} fill={item.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* KPI Impact Chart */}
            <div className="lg:col-span-7 p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-2">
              <h3 className="text-sm font-display font-bold text-[var(--text-primary)]">
                {isBn ? 'কর্মীভিত্তিক Base KPI বনাম Effective KPI' : 'Base KPI vs Attendance-Adjusted KPI'}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {isBn
                  ? 'শুধু Declined/Absent রেকর্ডগুলো KPI পয়েন্ট কমিয়েছে।'
                  : 'Only declined late entries & unexcused absences lower Effective KPI.'}
              </p>
              <div className="w-full h-56">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={staffImpactChartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="baseKpi" name="Base KPI %" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="effectiveKpi" name="Effective KPI %" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Pending Late Entries & Issued Warnings List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-[var(--text-primary)]">
                {isBn
                  ? `অনিষ্পন্ন দেরি এন্ট্রি ও সতর্কবার্তা তালিকা (${reviewQueue.length})`
                  : `Late Entries & Pending Warnings Review (${reviewQueue.length})`}
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
                {isBn ? 'Warning সর্বদা ৳০ কর্তন' : 'Warning always = ৳0 cut'}
              </span>
            </div>

            {reviewQueue.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)]">
                {isBn
                  ? 'কোনো অনিষ্পন্ন দেরি এন্ট্রি বা সতর্কবার্তা নেই।'
                  : 'No unresolved late entries or warnings in this scope.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {reviewQueue.slice(0, 12).map((rec) => {
                  const emp = employeeMap.get(rec.employeeId);
                  const dec = resolveEffectiveDecision(rec);
                  return (
                    <div
                      key={rec.id}
                      className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[var(--text-primary)]">
                            {emp?.nameEn || rec.employeeId}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {rec.date} · {rec.punchIn || '—'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                            {rec.location === 'FACTORY' ? (
                              <Factory className="w-3 h-3 text-amber-500" />
                            ) : (
                              <Building2 className="w-3 h-3 text-sky-500" />
                            )}
                            {rec.location || 'HQ'}
                          </span>
                          {dec === 'warning' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35">
                              <ShieldAlert className="w-3 h-3" />
                              Warning · ৳0 Cut
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35">
                              Pending Decision
                            </span>
                          )}
                        </div>
                        {rec.explanationText && (
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {isBn ? 'উত্তর:' : 'Answer:'} {rec.explanationText}
                          </p>
                        )}
                      </div>

                      {isAuthorized && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onQuickDecide(rec, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickDecide(rec, 'warning')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            Warning (৳0)
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickDecide(rec, 'declined')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                          >
                            <XCircle className="w-3 h-3" />
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Final Payroll Approval Sign-off */}
          {isAuthorized && (
            <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 space-y-3">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                {isBn
                  ? 'চূড়ান্ত পেরোল অনুমোদন নোট (ঐচ্ছিক)'
                  : 'Final Payroll Attendance Approval Remark (Optional)'}
              </label>
              <input
                type="text"
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder={
                  isBn
                    ? 'যেমন: সকল দেরি ও সতর্কবার্তা যাচাই করা হয়েছে...'
                    : 'e.g., Reviewed all late entries and confirmed warnings carry ৳0 deduction.'
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
              />
              {approvalErr && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{approvalErr}</p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-card)]"
                >
                  {isBn ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="button"
                  disabled={approving}
                  onClick={() => void handleApprovePayrollReview()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {approving
                    ? isBn
                      ? 'অনুমোদন হচ্ছে...'
                      : 'Approving...'
                    : isBn
                    ? 'পেরোল হাজিরা পর্যালোচনা অনুমোদন করুন'
                    : 'Approve Payroll Attendance Review'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
