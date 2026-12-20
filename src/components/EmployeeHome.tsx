import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  Megaphone,
  Network,
  TrendingUp,
  Building2,
  Factory,
  Wallet,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import { CurrencyCode, Language, ModuleId } from '../core/types';
import { t } from '../core/i18n';
import { canActOnApprovalStep } from '../core/rbac';
import { computeAccountBalances } from '../core/financeLogic';
import { formatMoney } from '../core/currency';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { DailyScheduleCalendarPanel } from './DailyScheduleCalendarPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { logCommandFlow } from '../core/commandMonitor';

interface EmployeeHomeProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  onNavigate: (mod: ModuleId) => void;
  onUpdated?: (updated: ErpBootstrapPayload) => void;
  onOpenNewRequest: () => void;
}

export const EmployeeHome: React.FC<EmployeeHomeProps> = ({
  data,
  language,
  currency,
  onNavigate,
  onUpdated,
  onOpenNewRequest,
}) => {
  const isBn = language === 'bn';
  const copy = t(language);
  const {
    viewer,
    requests,
    employees,
    notifications,
    announcements,
    departments,
    financeAccounts,
    financeEntries,
    productionOrders,
    qualityInspections,
    leads,
  } = data;

  const isMd = viewer.role === 'MD';

  const [actionNotice, setActionNotice] = useState<{
    progress: number;
    state: 'idle' | 'done' | 'failed';
    message: string;
  }>({
    progress: 0,
    state: 'idle',
    message: '',
  });

  const [rejectModalRequestId, setRejectModalRequestId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const deptNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments || []) {
      map.set(d.id, isBn ? d.nameBn || d.nameEn : d.nameEn);
    }
    return map;
  }, [departments, isBn]);

  // Pending approvals viewer can actively act on
  const pendingMyApproval = requests.filter(
    (req) =>
      req.status === 'pending' &&
      req.steps.some(
        (step) => canActOnApprovalStep(viewer as any, req, step, employees as any).allowed
      )
  );

  const mySubmitted = requests.filter((req) => req.requesterId === viewer.id);
  const myPendingSubmitted = mySubmitted.filter((r) => r.status === 'pending');
  const unreadNotifs = notifications.filter((n) => !n.read);
  const viewerDept = departments.find((d) => d.id === viewer.departmentId);

  // Live HQ vs Factory balances computed via shared finance logic
  const { totalHqBalance, totalFactoryBalance, consolidatedNet } = useMemo(() => {
    const accounts = financeAccounts || [];
    const entries = financeEntries || [];
    const summary = computeAccountBalances(accounts, entries);
    let hq = 0;
    let factory = 0;
    for (const accSummary of summary.accounts) {
      if (accSummary.account.type === 'petty_cash') {
        factory += accSummary.currentBalanceBdt;
      } else {
        hq += accSummary.currentBalanceBdt;
      }
    }
    return {
      totalHqBalance: hq,
      totalFactoryBalance: factory,
      consolidatedNet: hq + factory,
    };
  }, [financeAccounts, financeEntries]);

  const activeProductionCount = (productionOrders || []).filter(
    (p) => p.stage !== 'Completed'
  ).length;
  const openQcCount = (qualityInspections || []).filter(
    (q) => q.result === 'fail' || q.result === 'ncr_open'
  ).length;
  const activeLeadsCount = (leads || []).filter(
    (l) => l.status === 'new' || l.status === 'qualified'
  ).length;
  const pendingMdApprovals = requests.filter((r) => r.status === 'pending');

  const handleQuickActionApprove = async (requestId: string) => {
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Approval Gate...' });
    try {
      const updated = await storageService.actOnRequest(
        requestId,
        'approve',
        'MD Executive Command Fast-Track Approval'
      );
      onUpdated?.(updated);
      setActionNotice({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: আবেদনটি এমডি গেটে অনুমোদিত হয়েছে।'
          : 'Done: Request approved successfully at MD Gate.',
      });
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `MD Executive Approve Request (${requestId})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Workflow Engine',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: 'Fast-Track Approved',
        nextUser: 'Department Execution',
        status: 'Approved',
        progressPct: 100,
        reason: 'MD executive command fast-track approval.',
      });
    } catch (err: any) {
      setActionNotice({
        progress: 100,
        state: 'failed',
        message: `Failed + Reason: ${err?.message || 'Approval failed'}`,
      });
    }
  };

  const handleQuickActionReject = async (requestId: string) => {
    if (!overrideReason.trim()) {
      setRejectError(
        isBn
          ? 'প্রত্যাখ্যান বা ওভাররাইডের জন্য কারণ উল্লেখ করা বাধ্যতামূলক।'
          : 'Mandatory reason required for MD rejection/override.'
      );
      return;
    }
    setRejectError(null);
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Rejection...' });
    try {
      const updated = await storageService.actOnRequest(
        requestId,
        'reject',
        overrideReason.trim()
      );
      onUpdated?.(updated);
      setActionNotice({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: অডিট কারণসহ আবেদনটি প্রত্যাখ্যান করা হয়েছে।'
          : 'Done: Request rejected with audit reason.',
      });
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `MD Executive Reject Request (${requestId})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Requester',
        approvedBy: `${viewer.nameEn} (MD Override)`,
        actionTaken: 'Rejected with Reason',
        nextUser: 'Requester',
        status: 'Rejected',
        progressPct: 100,
        reason: overrideReason.trim(),
      });
      setRejectModalRequestId(null);
      setOverrideReason('');
    } catch (err: any) {
      setActionNotice({
        progress: 100,
        state: 'failed',
        message: `Failed + Reason: ${err?.message || 'Rejection failed'}`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs text-[var(--text-secondary)]">
            <span>{viewer.employeeCode}</span>
            <span aria-hidden="true"> · </span>
            <span>{isBn ? viewerDept?.nameBn : viewerDept?.nameEn}</span>
            <span aria-hidden="true"> · </span>
            <span>{copy.roles[viewer.role]}</span>
            {isMd && (
              <span className="ml-2 font-bold text-amber-600 dark:text-amber-400">
                👑 MD Executive Commander
              </span>
            )}
          </p>
          <h1 className="mt-1 text-2xl font-display font-bold text-[var(--text-primary)]">
            {isBn ? `স্বাগতম, ${viewer.nameBn}` : `Welcome back, ${viewer.nameEn}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!data.roleCapabilities.isReadOnly && (
            <button
              type="button"
              onClick={onOpenNewRequest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white transition-colors whitespace-nowrap shadow-sm"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>{isBn ? 'নতুন আবেদন' : 'New Request'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('org-chart')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap shadow-sm"
          >
            <Network className="w-4 h-4" aria-hidden="true" />
            <span>{copy.modules['org-chart']}</span>
          </button>
        </div>
      </div>

      {actionNotice.state !== 'idle' && (
        <div
          className={`p-3.5 rounded-md text-xs flex items-center gap-2.5 shadow-sm ${
            actionNotice.state === 'done'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {actionNotice.state === 'done' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
          )}
          <span>
            {actionNotice.progress}% {'->'} {actionNotice.message}
          </span>
        </div>
      )}

      {/* MD EXECUTIVE COMMAND VIEW (MD Role Only) */}
      {isMd && (
        <div className="space-y-6 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="text-lg font-display font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>
                  {isBn ? '👑 এমডি এক্সিকিউটিভ কমান্ড সেন্টার' : '👑 MD Executive Command Center'}
                </span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {isBn
                  ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড সমন্বিত আর্থিক ও অপারেশনাল ড্যাশবোর্ড।'
                  : 'MinMax Rack Industry Ltd. consolidated group intelligence and high-privilege oversight.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-4 py-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold rounded-lg shadow-sm transition shrink-0"
            >
              {isBn ? 'মাল্টি-ফিল্টার রিপোর্ট খুলুন' : 'Open Multi-Filter Reports'}
            </button>
          </div>

          {/* Top-Level KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'মোট HQ ব্যালেন্স' : 'Total HQ Balance'}</span>
                <Building2 className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] truncate">
                {formatMoney(totalHqBalance, currency)}
              </div>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 block">
                {isBn ? 'সক্রিয় HQ ওয়ালেট' : 'Active HQ Wallet'}
              </span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'মোট কারখানা ব্যালেন্স' : 'Total Factory Balance'}</span>
                <Factory className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] truncate">
                {formatMoney(totalFactoryBalance, currency)}
              </div>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 block">
                {isBn ? 'গাজীপুর প্ল্যান্ট পেটি ক্যাশ' : 'Gazipur Plant Petty Cash'}
              </span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'সমন্বিত নিট অবস্থান' : 'Consolidated Net Position'}</span>
                <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                {formatMoney(consolidatedNet, currency)}
              </div>
              <span className="text-[11px] text-[var(--text-secondary)] mt-1 block">
                {isBn ? 'HQ ও কারখানা সম্মিলিত' : 'HQ + Factory Combined'}
              </span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'সক্রিয় RDR ও জবস' : 'Active RDR & Jobs'}</span>
                <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {activeProductionCount} {isBn ? 'জব' : 'Jobs'}
              </div>
              <span className="text-[11px] text-[var(--text-secondary)] mt-1 block">
                {openQcCount} {isBn ? 'টি QC অ্যালার্ট' : 'QC Alerts'} · {activeLeadsCount}{' '}
                {isBn ? 'লিড' : 'Leads'}
              </span>
            </div>
          </div>

          {/* Quick Action Inbox for Pending MD Approvals */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3 flex items-center justify-between gap-2">
              <span>
                {isBn
                  ? `অপেক্ষমাণ এমডি অনুমোদন গেট (${pendingMdApprovals.length})`
                  : `Pending MD Approval Gates (${pendingMdApprovals.length})`}
              </span>
              <span className="text-xs text-[var(--brand-bright)] font-normal">
                {isBn ? 'এক-ক্লিক নির্বাহী পর্যালোচনা' : 'One-Click Executive Review'}
              </span>
            </h3>

            {pendingMdApprovals.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
                {isBn
                  ? 'এই মুহূর্তে কোনো অপেক্ষমাণ আবেদন নেই।'
                  : 'No pending requests requiring MD authorization at this time.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {pendingMdApprovals.map((req) => {
                  const deptLabel = deptNameMap.get(req.departmentId) || req.departmentId;
                  const canAct = req.steps.some(
                    (s) => canActOnApprovalStep(viewer as any, req, s, employees as any).allowed
                  );
                  return (
                    <div
                      key={req.id}
                      className="bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3.5 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[var(--text-primary)]">
                            {req.requestNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] font-medium border border-[var(--border-subtle)]">
                            {req.type}
                          </span>
                          <span className="text-[var(--text-secondary)] font-mono">
                            {formatMoney(req.amountBdt, currency)}
                          </span>
                        </div>
                        <p className="text-[var(--text-primary)] mt-1 truncate">
                          {req.title} — {deptLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canAct ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleQuickActionApprove(req.id)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md shadow-xs transition"
                            >
                              <Check className="w-3.5 h-3.5" /> {isBn ? 'অনুমোদন' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectError(null);
                                setOverrideReason('');
                                setRejectModalRequestId(req.id);
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-md shadow-xs transition"
                            >
                              <X className="w-3.5 h-3.5" /> {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('requests')}
                            className="px-3 py-1.5 bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium rounded-md transition"
                          >
                            {isBn ? 'পর্যালোচনা' : 'Review Stage'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Modal with Mandatory Reason */}
      {rejectModalRequestId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl w-full max-w-md p-6 shadow-2xl relative">
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">
              {isBn
                ? 'বাধ্যতামূলক প্রত্যাখ্যানের কারণ'
                : 'Mandatory Rejection / Override Reason'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              {isBn
                ? 'এই আবেদনটি প্রত্যাখ্যান করার স্পষ্ট কারণ লিখুন। এটি অডিট লগে স্থায়ীভাবে সংরক্ষিত থাকবে।'
                : 'Provide a detailed justification for rejecting or overriding this request. This will be recorded permanently in the Command & Routing Monitor.'}
            </p>
            {rejectError && (
              <div className="mb-3 px-3 py-2 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {rejectError}
              </div>
            )}
            <textarea
              rows={3}
              value={overrideReason}
              onChange={(e) => {
                setOverrideReason(e.target.value);
                if (rejectError) setRejectError(null);
              }}
              placeholder="e.g., Exceeds department budget allocation for Q1..."
              className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-3 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)] mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalRequestId(null);
                  setRejectError(null);
                }}
                className="px-4 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold rounded-lg"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleQuickActionReject(rejectModalRequestId)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg shadow-sm"
              >
                {isBn ? 'প্রত্যাখ্যান নিশ্চিত করুন' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Staff / Department Dashboard */}
      {!isMd && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="text-left p-5 rounded-xl transition-all duration-200 hover:shadow-md border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'আমার অনুমোদন অপেক্ষমাণ' : 'Pending My Approval'}</span>
              <Clock className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {pendingMyApproval.length}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {isBn ? 'ইনবক্স খুলুন' : 'Open approval inbox'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="text-left p-5 rounded-xl transition-all duration-200 hover:shadow-md border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'আমার সক্রিয় আবেদন' : 'My Active Requests'}</span>
              <CheckCircle2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {myPendingSubmitted.length} / {mySubmitted.length}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {unreadNotifs.length} {isBn ? 'টি অপঠিত বিজ্ঞপ্তি' : 'unread notifications'}
            </div>
          </button>

          <div className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'ছুটির ব্যালেন্স ও KPI' : 'Leave Balance & KPI'}</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                KPI {viewer.kpiScore}%
              </span>
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {viewer.leaveBalanceDays} {isBn ? 'দিন' : 'Days'}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {viewer.onLeave
                ? isBn
                  ? 'ডেলিগেশন সক্রিয়'
                  : 'Delegation Active'
                : isBn
                ? 'সক্রিয় দায়িত্বে'
                : 'Active Duty Status'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left p-5 rounded-xl transition-all duration-200 hover:shadow-md border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'রিপোর্ট ও বিশ্লেষণ' : 'Reports & Analytics'}</span>
              <TrendingUp className="w-4 h-4 text-[var(--brand-bright)]" />
            </div>
            <div className="mt-2 text-lg font-bold text-[var(--text-primary)]">
              {isBn ? 'মাল্টি-ফিল্টার ভিউ' : 'Multi-Filter View'}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {isBn ? 'CSV / PDF এক্সপোর্ট' : 'Export CSV / Print PDF'}
            </div>
          </button>
        </div>
      )}

      {/* Executive Announcements (Full-Width Clean Card) */}
      <div className="p-5 sm:p-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm">
        <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
          <span>{isBn ? 'ব্যবস্থাপনা পরিচালকের ঘোষণা' : 'Executive Announcements'}</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {announcements.map((ann) => (
            <div
              key={ann.id}
              className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            >
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {isBn ? ann.titleBn : ann.titleEn}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                {isBn ? ann.bodyBn : ann.bodyEn}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Daily Task Schedules & Google Calendar Agenda (Full Width — prevents squished columns) */}
      <ErrorBoundary fallbackTitle="Schedule Calendar Error">
        <DailyScheduleCalendarPanel data={data} />
      </ErrorBoundary>
    </div>
  );
};
