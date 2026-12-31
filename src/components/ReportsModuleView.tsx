import React, { useMemo, useState } from 'react';
import { Language } from '../core/types';
import { ErpBootstrapPayload } from '../services/storageService';
import { AnimatedCounter } from './AnimatedCounter';
import { logCommandFlow } from '../core/commandMonitor';
import {
  FileText,
  Download,
  Printer,
  Filter,
  Calendar,
  Building2,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';

interface ReportsModuleViewProps {
  data: ErpBootstrapPayload;
  language?: Language;
  onUpdate?: (updated: ErpBootstrapPayload) => void;
}

export const ReportsModuleView: React.FC<ReportsModuleViewProps> = ({
  data,
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;
  const isAuthorized = [
    'MD',
    'DIRECTOR',
    'IT_ADMIN',
    'INTERNAL_AUDIT',
    'EXTERNAL_AUDITOR',
    'DEPT_HEAD',
    'SECTION_LEAD',
    'STAFF',
  ].includes(viewer.role);

  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'custom' | 'all'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [unitFilter, setUnitFilter] = useState<'HQ' | 'Factory' | 'Consolidated All'>('Consolidated All');
  const [moduleFilter, setModuleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [actionStatus, setActionStatus] = useState<{
    progress: number;
    state: 'idle' | 'done' | 'failed';
    message: string;
  }>({
    progress: 0,
    state: 'idle',
    message: '',
  });

  const isExecutiveOrAuditor = [
    'MD',
    'DIRECTOR',
    'IT_ADMIN',
    'INTERNAL_AUDIT',
    'EXTERNAL_AUDITOR',
  ].includes(viewer.role);

  const allEntries = useMemo(() => {
    const financeRows = isExecutiveOrAuditor
      ? (data.financeEntries || []).map((f) => ({
          id: f.id,
          date: (f.dueDate || f.createdAt || '').slice(0, 10),
          module: 'Finance',
          unit: f.accountType === 'petty_cash' ? 'Factory' : 'HQ',
          title: `${f.entryNumber} · ${f.counterpartyName} (${f.type})`,
          amountBdt: f.amountBdt,
          status:
            f.approvalStatus === 'md_approved'
              ? 'Approved'
              : f.approvalStatus === 'pending_md'
              ? 'Pending MD'
              : f.status === 'void'
              ? 'Rejected'
              : f.status === 'draft'
              ? 'Draft'
              : 'Approved',
        }))
      : [];

    const requestRows = (data.requests || [])
      .filter((r) => isExecutiveOrAuditor || r.requesterId === viewer.id || r.departmentId === viewer.departmentId)
      .map((r) => ({
        id: r.id,
        date: (r.createdAt || '').slice(0, 10),
        module: 'Requests & Approvals',
        unit: 'HQ',
        title: `${r.requestNumber} · ${r.title} (${r.type})`,
        amountBdt: r.amountBdt,
        status:
          r.status === 'approved'
            ? 'Approved'
            : r.status === 'rejected'
            ? 'Rejected'
            : 'Pending MD',
      }));

    const qcRows = (data.qualityInspections || []).map((q) => ({
      id: q.id,
      date: (q.createdAt || '').slice(0, 10),
      module: 'Quality Control',
      unit: 'Factory',
      title: `${q.inspectionNo} · ${q.componentSku} (${q.stage})`,
      amountBdt: 0,
      status:
        q.result === 'pass'
          ? 'Approved'
          : q.result === 'fail'
          ? 'Rejected'
          : 'Pending MD',
    }));

    return [...financeRows, ...requestRows, ...qcRows];
  }, [data.financeEntries, data.requests, data.qualityInspections, isExecutiveOrAuditor, viewer.id, viewer.departmentId]);

  const filtered = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const monthStart = `${todayIso.slice(0, 7)}-01`;

    return allEntries.filter((item) => {
      if (unitFilter !== 'Consolidated All' && item.unit !== unitFilter) return false;
      if (moduleFilter !== 'All' && item.module !== moduleFilter) return false;
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (dateRange === 'today' && item.date !== todayIso) return false;
      if (dateRange === 'week' && item.date < weekAgo) return false;
      if (dateRange === 'month' && item.date < monthStart) return false;
      if (dateRange === 'custom') {
        if (customFrom && item.date < customFrom) return false;
        if (customTo && item.date > customTo) return false;
      }
      return true;
    });
  }, [allEntries, unitFilter, moduleFilter, statusFilter, dateRange, customFrom, customTo]);

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-8 text-red-700 dark:text-red-300">
          <ShieldAlert className="w-10 h-10 mx-auto mb-3 text-red-500" />
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">
            {isBn ? 'প্রবেশাধিকার সংরক্ষিত' : 'Access Restricted'}
          </h2>
          <p className="text-sm">
            Failed + Reason: Insufficient permission to view enterprise audit & reporting modules.
          </p>
        </div>
      </div>
    );
  }

  const totalDebitCredit = filtered.reduce((acc, cur) => acc + cur.amountBdt, 0);

  const handleExportCsv = () => {
    setActionStatus({ progress: 25, state: 'idle', message: 'Generating CSV...' });
    setTimeout(() => {
      try {
        const headers = ['ID', 'Date', 'Module', 'Unit', 'Title', 'Amount (BDT)', 'Status'];
        const rows = filtered.map((i) => [
          i.id,
          i.date,
          i.module,
          i.unit,
          `"${String(i.title).replace(/"/g, '""')}"`,
          i.amountBdt,
          i.status,
        ]);
        const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute(
          'download',
          `MinMax_Enterprise_Report_${new Date().toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        logCommandFlow({
          companyId: data.activeCompanyId,
          module: 'Finance & Accounts',
          command: `Export CSV Report (${unitFilter} / ${moduleFilter})`,
          initiatedBy: `${viewer.nameEn} (${viewer.role})`,
          routedTo: 'Local Download',
          approvedBy: `${viewer.nameEn} (${viewer.role})`,
          actionTaken: 'CSV Export Generated',
          nextUser: 'Auditor / Management',
          status: 'Approved',
          progressPct: 100,
          reason: `Exported ${filtered.length} rows successfully with UTF-8 BOM encoding.`,
        });

        setActionStatus({
          progress: 100,
          state: 'done',
          message: isBn
            ? 'সম্পন্ন: CSV এক্সপোর্ট সফলভাবে তৈরি হয়েছে।'
            : 'Done: CSV Export generated successfully.',
        });
      } catch (err: any) {
        setActionStatus({
          progress: 100,
          state: 'failed',
          message: `Failed + Reason: ${err?.message || 'Export failed'}`,
        });
      }
    }, 300);
  };

  const handlePrintPdf = () => {
    setActionStatus({ progress: 50, state: 'idle', message: 'Preparing A4 Print Preview...' });
    setTimeout(() => {
      window.print();
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Finance & Accounts',
        command: `Print A4 PDF Report (${unitFilter} / ${moduleFilter})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'A4 Printer / PDF Generator',
        approvedBy: `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Printed A4 Report',
        nextUser: 'Executive Board',
        status: 'Approved',
        progressPct: 100,
        reason: `Generated print-ready A4 report with ${filtered.length} entries.`,
      });
      setActionStatus({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: প্রিন্ট প্রিভিউ চালু হয়েছে।'
          : 'Done: Print preview triggered successfully.',
      });
    }, 300);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 print:hidden">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[var(--brand-bright)] text-xs font-semibold tracking-wide">
            <FileText className="w-4 h-4" />
            {isBn ? 'মিনম্যাক্স এক্সিকিউটিভ রিপোর্টিং' : 'MinMax Executive Intelligence'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {isBn ? 'মাল্টি-ফিল্টার রিপোর্টিং ও এক্সপোর্ট ইঞ্জিন' : 'Multi-Filter Reporting & Export Engine'}
          </h1>
          <p className="text-[var(--text-secondary)] text-sm max-w-2xl leading-relaxed">
            {isBn
              ? 'সদর দপ্তর ও কারখানা ওয়ালেটের অডিট-মানসম্পন্ন রিপোর্ট, বাংলা-সমর্থিত CSV ও A4 প্রিন্ট প্রিভিউ।'
              : 'Audit-grade operational reporting across HQ and Factory wallets with UTF-8 BOM CSV/Excel exports and A4 print-ready previews.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-2 bg-[var(--surface-elevated)] hover:bg-[var(--surface-canvas)] text-[var(--text-primary)] font-semibold px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] transition text-xs"
          >
            <Download className="w-4 h-4 text-[var(--brand-bright)]" />
            {isBn ? 'CSV / এক্সেল এক্সপোর্ট' : 'Export CSV / Excel'}
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="flex items-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold px-4 py-2.5 rounded-xl transition text-xs"
          >
            <Printer className="w-4 h-4" />
            {isBn ? 'প্রিন্ট / PDF ভিউ' : 'Print / PDF View'}
          </button>
        </div>
      </div>

      {/* Status Protocol Feedback */}
      {actionStatus.state !== 'idle' && (
        <div
          className={`px-4 py-3 rounded-lg flex items-center gap-3 text-xs font-medium print:hidden ${
            actionStatus.state === 'done'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {actionStatus.state === 'done' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
          )}
          <span>
            {actionStatus.progress}% {'->'} {actionStatus.message}
          </span>
        </div>
      )}

      {/* Filter Controls */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div>
          <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            {isBn ? 'ইউনিট স্কোপ' : 'Unit Scope'}
          </label>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value as any)}
            className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
          >
            <option value="Consolidated All">
              {isBn ? 'সমন্বিত সকল ইউনিট' : 'Consolidated All Units'}
            </option>
            <option value="HQ">{isBn ? 'সদর দপ্তর (HQ)' : 'HQ Wallet & Operations'}</option>
            <option value="Factory">
              {isBn ? 'কারখানা (Factory)' : 'Factory Wallet & Operations'}
            </option>
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            {isBn ? 'মডিউল / বিভাগ' : 'Module / Department'}
          </label>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
          >
            <option value="All">{isBn ? 'সকল মডিউল' : 'All Modules'}</option>
            {isExecutiveOrAuditor && (
              <option value="Finance">{isBn ? 'অর্থ ও হিসাব' : 'Finance & Accounts'}</option>
            )}
            <option value="Requests & Approvals">
              {isBn ? 'আবেদন ও অনুমোদন' : 'Requests & Approvals'}
            </option>
            <option value="Quality Control">{isBn ? 'মান নিয়ন্ত্রণ (QC)' : 'Quality Control'}</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            {isBn ? 'অবস্থা (Status)' : 'Status'}
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
          >
            <option value="All">{isBn ? 'সকল অবস্থা' : 'All Statuses'}</option>
            <option value="Draft">{isBn ? 'খসড়া' : 'Draft'}</option>
            <option value="Pending MD">{isBn ? 'এমডি অপেক্ষমাণ' : 'Pending MD'}</option>
            <option value="Approved">{isBn ? 'অনুমোদিত' : 'Approved'}</option>
            <option value="Rejected">{isBn ? 'প্রত্যাখ্যাত' : 'Rejected'}</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            {isBn ? 'তারিখের সীমা' : 'Date Range'}
          </label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
          >
            <option value="all">{isBn ? 'সকল সময়ের রেকর্ড' : 'All Time Records'}</option>
            <option value="today">{isBn ? 'আজ' : 'Today'}</option>
            <option value="week">{isBn ? 'এই সপ্তাহ' : 'This Week'}</option>
            <option value="month">{isBn ? 'এই মাস' : 'This Month'}</option>
            <option value="custom">{isBn ? 'কাস্টম তারিখ' : 'Custom Range'}</option>
          </select>
        </div>

        {dateRange === 'custom' && (
          <>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 block">
                {isBn ? 'শুরুর তারিখ' : 'From Date'}
              </label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] mb-1 block">
                {isBn ? 'শেষ তারিখ' : 'To Date'}
              </label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs"
              />
            </div>
          </>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm">
          <span className="text-xs text-[var(--text-secondary)]">
            {isBn ? 'ফিল্টারকৃত রেকর্ড সংখ্যা' : 'Filtered Record Count'}
          </span>
          <h3 className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-1">
            <AnimatedCounter value={filtered.length} /> {isBn ? 'টি এন্ট্রি' : 'Entries'}
          </h3>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm">
          <span className="text-xs text-[var(--text-secondary)]">
            {isBn ? 'মোট ভলিউম (BDT)' : 'Total Volume (BDT)'}
          </span>
          <h3 className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-bright)] mt-1">
            <AnimatedCounter value={totalDebitCredit} prefix="BDT " />
          </h3>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm">
          <span className="text-xs text-[var(--text-secondary)]">
            {isBn ? 'সক্রিয় স্কোপ' : 'Active Scope'}
          </span>
          <h3 className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {unitFilter} / {moduleFilter}
          </h3>
        </div>
      </div>

      {/* Data Table / Print-Ready A4 Preview */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-sm print:bg-white print:text-black print:border-none print:shadow-none">
        <div className="hidden print:block mb-6 border-b border-zinc-300 pb-4">
          <h2 className="text-2xl font-bold text-zinc-900">MinMax Rack Industry Ltd.</h2>
          <p className="text-sm text-zinc-600">Enterprise Operations & Financial Audit Report</p>
          <div className="text-xs text-[var(--text-secondary)] mt-2 flex justify-between">
            <span>
              Generated By: {viewer.nameEn} ({viewer.role})
            </span>
            <span>Timestamp: {new Date().toLocaleString()}</span>
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-1">
            Filters: Unit [{unitFilter}], Module [{moduleFilter}], Status [{statusFilter}], Date [{dateRange}]
          </div>
        </div>

        <h3 className="text-base font-bold text-[var(--text-primary)] mb-4 print:text-zinc-900">
          {isBn ? `রিপোর্ট এন্ট্রি (${filtered.length})` : `Report Entries (${filtered.length})`}
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[var(--text-primary)] print:text-zinc-900">
            <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)] uppercase text-[10px] print:bg-zinc-200 print:text-zinc-800">
              <tr>
                <th className="px-4 py-3">{isBn ? 'তারিখ' : 'Date'}</th>
                <th className="px-4 py-3">{isBn ? 'মডিউল' : 'Module'}</th>
                <th className="px-4 py-3">{isBn ? 'ইউনিট' : 'Unit'}</th>
                <th className="px-4 py-3">{isBn ? 'শিরোনাম / রেফারেন্স' : 'Title / Reference'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'পরিমাণ (BDT)' : 'Amount (BDT)'}</th>
                <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] print:divide-zinc-300">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[var(--text-secondary)]"
                  >
                    {isBn
                      ? 'নির্বাচিত ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি।'
                      : 'No records match the selected multi-filter criteria.'}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--surface-elevated)]/60 print:hover:bg-transparent"
                  >
                    <td className="px-4 py-3 text-[var(--text-secondary)] whitespace-nowrap print:text-zinc-700">
                      {item.date}
                    </td>
                    <td className="px-4 py-3 font-medium whitespace-nowrap print:text-zinc-900">
                      {item.module}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] border border-[var(--border-subtle)] print:bg-zinc-100 print:text-zinc-800">
                        {item.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3">{item.title}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold whitespace-nowrap">
                      {item.amountBdt > 0 ? `BDT ${item.amountBdt.toLocaleString()}` : '-'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`gap-1.5 px-2 py-0.5 rounded font-medium border mm-approval-badge-hover ${
                          item.status === 'Approved'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 mm-approval-badge-emerald'
                            : item.status === 'Pending MD'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 mm-pending-badge-pulse mm-approval-badge-amber'
                            : item.status === 'Draft'
                            ? 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] mm-approval-badge-slate'
                            : 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 mm-approval-badge-rose'
                        }`}
                      >
                        {item.status === 'Pending MD' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mm-pending-dot-pulse shrink-0" aria-hidden="true" />
                        )}
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
