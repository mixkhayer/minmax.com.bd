import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  Megaphone,
  Network,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Language, ModuleId } from '../core/types';
import { t } from '../core/i18n';
import { canActOnApprovalStep } from '../core/rbac';
import { formatMoney } from '../core/currency';
import { ErpBootstrapPayload } from '../services/storageService';
import { CurrencyCode } from '../core/types';
import { DailyScheduleCalendarPanel } from './DailyScheduleCalendarPanel';
import { ErrorBoundary } from './ErrorBoundary';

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
  const { viewer, requests, employees, notifications, announcements, departments } = data;

  const pendingMyApproval = requests.filter(
    (req) =>
      req.status === 'pending' &&
      req.steps.some((step) => canActOnApprovalStep(viewer as any, req, step, employees as any).allowed)
  );

  const mySubmitted = requests.filter((req) => req.requesterId === viewer.id);
  const myPendingSubmitted = mySubmitted.filter((r) => r.status === 'pending');
  const unreadNotifs = notifications.filter((n) => !n.read);

  const viewerDept = departments.find((d) => d.id === viewer.departmentId);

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
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>{language === 'bn' ? 'নতুন আবেদন' : 'New Request'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('org-chart')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap"
          >
            <Network className="w-4 h-4" aria-hidden="true" />
            <span>{copy.modules['org-chart']}</span>
          </button>
        </div>
      </div>

      {/* Read-only notice for Auditors */}
      {data.roleCapabilities.isReadOnly && (
        <div className="p-3.5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{copy.common.readOnlyNotice}</span>
        </div>
      )}

      {/* 4 Key KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('requests')}
          className="text-left p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-bright)]/60 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{language === 'bn' ? 'আমার অনুমোদনের অপেক্ষায়' : 'Pending My Approval'}</span>
            <Clock className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {pendingMyApproval.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {language === 'bn' ? 'আবেদন ইনবক্স দেখুন' : 'Open approval inbox'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('requests')}
          className="text-left p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-bright)]/60 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{language === 'bn' ? 'আমার দাখিলকৃত আবেদন' : 'My Active Requests'}</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {myPendingSubmitted.length} / {mySubmitted.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {language === 'bn' ? 'চলমান / মোট' : 'Pending / Total submitted'}
          </div>
        </button>

        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{language === 'bn' ? 'অবশিষ্ট ছুটি ও কেপিআই' : 'Leave Balance & KPI'}</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">KPI {viewer.kpiScore}%</span>
          </div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {viewer.leaveBalanceDays} {language === 'bn' ? 'দিন' : 'Days'}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {viewer.onLeave ? 'Delegation Active' : 'Active Duty Status'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('employees')}
          className="text-left p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-bright)]/60 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{language === 'bn' ? 'দৃশ্যমান কর্মী পরিধি' : 'Visible Org Scope'}</span>
            <Users className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {employees.length} / {data.orgNodes.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {unreadNotifs.length} {language === 'bn' ? 'টি অপঠিত বিজ্ঞপ্তি' : 'unread notifications'}
          </div>
        </button>
      </div>

      {/* Main Split: Action Queue + MD Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[var(--text-primary)]">
              {language === 'bn' ? 'অনুমোদন ও ট্র্যাকার সারসংক্ষেপ' : 'Priority Approval & Request Queue'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('requests')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-interactive)] hover:underline"
            >
              <span>{language === 'bn' ? 'সব দেখুন' : 'View All'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {requests.slice(0, 5).map((req) => {
              const requester = data.orgNodes.find((n) => n.id === req.requesterId);
              const needsMyAction =
                req.status === 'pending' &&
                req.steps.some((s) => canActOnApprovalStep(viewer as any, req, s, employees as any).allowed);

              return (
                <div key={req.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-elevated)]/60">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono text-[var(--text-primary)]">{req.requestNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{copy.requestTypes[req.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{requester?.nameEn ?? 'Staff'}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-[var(--text-primary)] truncate">
                      {req.title}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono tabular-nums text-[var(--text-primary)]">
                      {req.amountBdt > 0 ? formatMoney(req.amountBdt, currency, data.exchangeRates) : 'Non-Financial'}
                    </div>
                    <div className="mt-1 text-xs font-medium">
                      {needsMyAction ? (
                        <span className="text-[var(--brand-interactive)] font-semibold">Action Required</span>
                      ) : (
                        <span className="text-[var(--text-secondary)] capitalize">{req.status}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <h2 className="text-sm font-display font-semibold text-[var(--text-primary)]">
              {language === 'bn' ? 'ব্যবস্থাপনা পরিচালকের ঘোষণা' : 'Executive Announcements'}
            </h2>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {announcements.map((ann) => (
              <div key={ann.id} className="p-5">
                <div className="text-xs text-[var(--text-secondary)]">
                  {ann.pinned ? 'Pinned Directive · ' : ''}
                  {new Date(ann.createdAt).toLocaleDateString()}
                </div>
                <h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {language === 'bn' ? ann.titleBn : ann.titleEn}
                </h3>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {language === 'bn' ? ann.bodyBn : ann.bodyEn}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Today's Schedule Widget (Google Calendar + Internal ERP Task List) */}
      <ErrorBoundary fallbackTitle="Today's Schedule & Google Calendar Error">
        <DailyScheduleCalendarPanel
          data={data}
          compact
          onOpenWorkspaces={() => onNavigate('documents')}
          onOpenTaskModule={(source) => onNavigate(source === 'erp_dispatch' ? 'sales' : 'requests')}
        />
      </ErrorBoundary>
    </div>
  );
};
