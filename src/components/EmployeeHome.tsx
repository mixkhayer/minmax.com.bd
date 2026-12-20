import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  Megaphone,
  Network,
  ShieldAlert,
  Users,
  TrendingUp,
  Building2,
  Factory,
  Wallet,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import { Language, ModuleId } from '../core/types';
import { t } from '../core/i18n';
import { canActOnApprovalStep } from '../core/rbac';
import { formatMoney } from '../core/currency';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { CurrencyCode } from '../core/types';
import { DailyScheduleCalendarPanel } from './DailyScheduleCalendarPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { logCommandFlow } from '../core/commandMonitor';

interface EmployeeHomeProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  onNavigate: (mod: ModuleId) => void;
  onOpenNewRequest: () => void;
}

export const EmployeeHome: React.FC<EmployeeHomeProps> = ({
  data,
  language,
  currency,
  onNavigate,
  onOpenNewRequest,
}) => {
  const copy = t(language);
  const { viewer, requests, employees, notifications, announcements, departments, financeAccounts, productionOrders, qualityInspections, leads } = data;

  const isMd = viewer.role === 'MD';

  const [actionNotice, setActionNotice] = useState<{ progress: number; state: 'idle' | 'done' | 'failed'; message: string }>({
    progress: 0,
    state: 'idle',
    message: '',
  });

  const [rejectModalRequestId, setRejectModalRequestId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  // Pending approvals for viewer
  const pendingMyApproval = requests.filter(
    (req) =>
      req.status === 'pending' &&
      req.steps.some((step) => canActOnApprovalStep(viewer as any, req, step, employees as any).allowed)
  );

  const mySubmitted = requests.filter((req) => req.requesterId === viewer.id);
  const myPendingSubmitted = mySubmitted.filter((r) => r.status === 'pending');
  const unreadNotifs = notifications.filter((n) => !n.read);
  const viewerDept = departments.find((d) => d.id === viewer.departmentId);

  // MD Executive calculations
  const hqAccounts = (financeAccounts || []).filter((a) => a.type !== 'petty_cash');
  const factoryAccounts = (financeAccounts || []).filter((a) => a.type === 'petty_cash');
  const totalHqBalance = hqAccounts.reduce((sum, a) => sum + a.openingBalanceBdt, 0);
  const totalFactoryBalance = factoryAccounts.reduce((sum, a) => sum + a.openingBalanceBdt, 0);
  const consolidatedNet = totalHqBalance + totalFactoryBalance;

  const activeProductionCount = (productionOrders || []).filter((p) => p.stage !== 'Completed').length;
  const openQcCount = (qualityInspections || []).filter((q) => q.result === 'fail' || q.result === 'ncr_open').length;
  const activeLeadsCount = (leads || []).filter((l) => l.status === 'new' || l.status === 'qualified').length;
  const pendingMdApprovals = requests.filter((r) => r.status === 'pending');

  const handleQuickActionApprove = async (requestId: string) => {
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Approval Gate...' });
    try {
      await storageService.actOnRequest(requestId, 'approve', 'MD Executive Command Fast-Track Approval');
      setActionNotice({ progress: 100, state: 'done', message: 'Done: Request approved successfully at MD Gate.' });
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
      setActionNotice({ progress: 100, state: 'failed', message: `Failed + Reason: ${err?.message || 'Approval failed'}` });
    }
  };

  const handleQuickActionReject = async (requestId: string) => {
    if (!overrideReason.trim()) {
      alert('Mandatory reason required for MD rejection/override.');
      return;
    }
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Rejection...' });
    try {
      await storageService.actOnRequest(requestId, 'reject', overrideReason);
      setActionNotice({ progress: 100, state: 'done', message: 'Done: Request rejected with audit reason.' });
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
        reason: overrideReason,
      });
      setRejectModalRequestId(null);
      setOverrideReason('');
    } catch (err: any) {
      setActionNotice({ progress: 100, state: 'failed', message: `Failed + Reason: ${err?.message || 'Rejection failed'}` });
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
            <span>{language === 'bn' ? viewerDept?.nameBn : viewerDept?.nameEn}</span>
            <span aria-hidden="true"> · </span>
            <span>{copy.roles[viewer.role]}</span>
            {isMd && <span className="ml-2 font-bold text-amber-500 dark:text-amber-400">👑 MD Executive Commander</span>}
          </p>
          <h1 className="mt-1 text-2xl font-display font-bold text-[var(--text-primary)]">
            {language === 'bn' ? `স্বাগতম, ${viewer.nameBn}` : `Welcome back, ${viewer.nameEn}`}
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
              <span>{language === 'bn' ? 'নতুন আবেদন' : 'New Request'}</span>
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
            actionNotice.state === 'done' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {actionNotice.state === 'done' ? <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" /> : <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />}
          <span>
            {actionNotice.progress}% {'->'} {actionNotice.message}
          </span>
        </div>
      )}

      {/* MD EXECUTIVE COMMAND VIEW (MD Role Only) */}
      {isMd && (
        <div className="space-y-6 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-md">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>👑 MD Executive Command Center</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">MinMax Rack Industry Ltd. consolidated group intelligence and high-privilege oversight.</p>
            </div>
            <button
              onClick={() => onNavigate('reports')}
              className="px-4 py-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold rounded-lg shadow-sm transition"
            >
              Open Multi-Filter Reports
            </button>
          </div>

          {/* Top-Level KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Total HQ Balance</span>
                <Building2 className="w-4 h-4 text-[var(--brand-bright)]" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold text-[var(--text-primary)]">BDT {totalHqBalance.toLocaleString()}</div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 block">Active HQ Wallet</span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Total Factory Balance</span>
                <Factory className="w-4 h-4 text-[var(--brand-bright)]" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold text-[var(--text-primary)]">BDT {totalFactoryBalance.toLocaleString()}</div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 block">Gazipur Plant Petty Cash</span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Consolidated Net Position</span>
                <Wallet className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400">BDT {consolidatedNet.toLocaleString()}</div>
              <span className="text-[10px] text-[var(--text-secondary)] mt-1 block">HQ + Factory Combined</span>
            </div>

            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Active RDR & Jobs</span>
                <TrendingUp className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">{activeProductionCount} Jobs ({openQcCount} QC Alerts)</div>
              <span className="text-[10px] text-[var(--text-secondary)] mt-1 block">{activeLeadsCount} Marketing Leads</span>
            </div>
          </div>

          {/* Quick Action Inbox for Pending MD Approvals */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3 flex items-center justify-between">
              <span>Pending MD Approval Gates ({pendingMdApprovals.length})</span>
              <span className="text-xs text-[var(--brand-bright)] font-normal">One-Click Executive Review</span>
            </h3>

            {pendingMdApprovals.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">No pending requests requiring MD authorization at this time.</p>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto">
                {pendingMdApprovals.map((req) => (
                  <div key={req.id} className="bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3.5 rounded-lg flex items-center justify-between gap-4 text-xs shadow-sm">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{req.requestNumber}</span>
                        <span className="px-2 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] font-medium border border-[var(--border-subtle)]">{req.type}</span>
                        <span className="text-[var(--text-secondary)]">BDT {req.amountBdt.toLocaleString()}</span>
                      </div>
                      <p className="text-[var(--text-primary)] mt-1">{req.title} — Req by {req.departmentId}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleQuickActionApprove(req.id)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md shadow-sm transition"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => setRejectModalRequestId(req.id)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-md shadow-sm transition"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Modal with Mandatory Reason */}
      {rejectModalRequestId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl w-full max-w-md p-6 shadow-2xl relative">
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">Mandatory Rejection / Override Reason</h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">Provide a detailed justification for rejecting or overriding this request. This will be recorded permanently in the Command & Routing Monitor.</p>
            <textarea
              rows={3}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g., Exceeds department budget allocation for Q1..."
              className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-3 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)] mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectModalRequestId(null)}
                className="px-4 py-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => handleQuickActionReject(rejectModalRequestId)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg shadow-sm"
              >
                Confirm Rejection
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
            className="text-left p-5 rounded-lg transition-all duration-300 ease-out hover:shadow-lg hover:-translate-y-1 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Pending My Approval</span>
              <Clock className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {pendingMyApproval.length}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Open approval inbox</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="text-left p-5 rounded-lg transition-all duration-300 ease-out hover:shadow-lg hover:-translate-y-1 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>My Active Requests</span>
              <CheckCircle2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {myPendingSubmitted.length} / {mySubmitted.length}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Pending / Total submitted</div>
          </button>

          <div className="p-5 rounded-lg transition-all duration-300 ease-out hover:shadow-lg hover:-translate-y-1 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Leave Balance &amp; KPI</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400">KPI {viewer.kpiScore}%</span>
            </div>
            <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {viewer.leaveBalanceDays} Days
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">{viewer.onLeave ? 'Delegation Active' : 'Active Duty Status'}</div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left p-5 rounded-lg transition-all duration-300 ease-out hover:shadow-lg hover:-translate-y-1 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)] shadow-sm"
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Reports & Analytics</span>
              <TrendingUp className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 text-lg font-bold text-[var(--text-primary)]">Multi-Filter View</div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Export CSV / Print PDF</div>
          </button>
        </div>
      )}

      {/* Bottom Grid: Announcements & Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
              <span>{language === 'bn' ? 'ব্যবস্থাপনা পরিচালকের ঘোষণা' : 'Executive Announcements'}</span>
            </h2>
            <div className="space-y-4">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">{language === 'bn' ? ann.titleBn : ann.titleEn}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">{language === 'bn' ? ann.bodyBn : ann.bodyEn}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <ErrorBoundary fallbackTitle="Schedule Calendar Error">
            <DailyScheduleCalendarPanel data={data} />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};
