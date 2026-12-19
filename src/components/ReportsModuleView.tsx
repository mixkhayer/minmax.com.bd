import React, { useState } from 'react';
import { ErpBootstrapPayload } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { FileText, Download, Printer, Filter, Calendar, Building2, Layers, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';

interface ReportsModuleViewProps {
  data: ErpBootstrapPayload;
  onUpdate?: (updated: ErpBootstrapPayload) => void;
}

export const ReportsModuleView: React.FC<ReportsModuleViewProps> = ({ data }) => {
  const viewer = data.viewer;
  const isAuthorized = viewer.role === 'MD' || viewer.role === 'IT_ADMIN' || viewer.role === 'DEPT_HEAD' || viewer.role === 'SECTION_LEAD' || viewer.role === 'STAFF';

  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [unitFilter, setUnitFilter] = useState<'HQ' | 'Factory' | 'Consolidated All'>('Consolidated All');
  const [moduleFilter, setModuleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [actionStatus, setActionStatus] = useState<{ progress: number; state: 'idle' | 'done' | 'failed'; message: string }>({
    progress: 0,
    state: 'idle',
    message: '',
  });

  // Access Control Check
  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="bg-red-950/40 border border-red-800/80 rounded-2xl p-8 text-red-300">
          <ShieldAlert className="w-12 h-12 mx-auto mb-3 text-red-400" />
          <h2 className="text-xl font-bold text-white mb-2">Access Restricted</h2>
          <p className="text-sm">Failed + Reason: Insufficient permission to view enterprise audit & reporting modules.</p>
        </div>
      </div>
    );
  }

  // Aggregate dataset for reporting
  const allEntries = [
    ...(data.financeEntries || []).map((f) => ({
      id: f.id,
      date: f.dueDate || f.createdAt.slice(0, 10),
      module: 'Finance',
      unit: f.accountType === 'petty_cash' ? 'Factory' : 'HQ',
      title: `${f.entryNumber} · ${f.counterpartyName} (${f.type})`,
      amountBdt: f.amountBdt,
      status: f.approvalStatus === 'md_approved' ? 'Approved' : f.approvalStatus === 'pending_md' ? 'Pending MD' : f.status === 'void' ? 'Rejected' : 'Approved',
    })),
    ...(data.requests || []).map((r) => ({
      id: r.id,
      date: r.createdAt.slice(0, 10),
      module: 'Requests & Approvals',
      unit: 'HQ',
      title: `${r.requestNumber} · ${r.title} (${r.type})`,
      amountBdt: r.amountBdt,
      status: r.status === 'approved' ? 'Approved' : r.status === 'rejected' ? 'Rejected' : 'Pending MD',
    })),
    ...(data.qualityInspections || []).map((q) => ({
      id: q.id,
      date: q.createdAt.slice(0, 10),
      module: 'Quality Control',
      unit: 'Factory',
      title: `${q.inspectionNo} · ${q.componentSku} (${q.stage})`,
      amountBdt: 0,
      status: q.result === 'pass' ? 'Approved' : q.result === 'fail' ? 'Rejected' : 'Pending MD',
    })),
  ];

  // Apply filters
  const filtered = allEntries.filter((item) => {
    if (unitFilter !== 'Consolidated All' && item.unit !== unitFilter) return false;
    if (moduleFilter !== 'All' && item.module !== moduleFilter) return false;
    if (statusFilter !== 'All' && item.status !== statusFilter) return false;
    return true;
  });

  const totalDebitCredit = filtered.reduce((acc, cur) => acc + cur.amountBdt, 0);

  const handleExportCsv = () => {
    setActionStatus({ progress: 25, state: 'idle', message: 'Generating CSV...' });
    setTimeout(() => {
      try {
        const headers = ['ID', 'Date', 'Module', 'Unit', 'Title', 'Amount (BDT)', 'Status'];
        const rows = filtered.map((i) => [i.id, i.date, i.module, i.unit, `"${i.title.replace(/"/g, '""')}"`, i.amountBdt, i.status]);
        const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `MinMax_Enterprise_Report_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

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

        setActionStatus({ progress: 100, state: 'done', message: 'Done: CSV Export generated successfully.' });
      } catch (err: any) {
        setActionStatus({ progress: 100, state: 'failed', message: `Failed + Reason: ${err?.message || 'Export failed'}` });
      }
    }, 400);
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
      setActionStatus({ progress: 100, state: 'done', message: 'Done: Print preview triggered successfully.' });
    }, 400);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-800 to-indigo-950 border border-zinc-800 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold uppercase tracking-wider mb-1">
            <FileText className="w-4 h-4" />
            MinMax Executive Intelligence
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Multi-Filter Reporting & Export Engine</h1>
          <p className="text-zinc-400 text-sm mt-1 max-w-2xl">
            Audit-grade operational reporting across HQ and Factory wallets with instant CSV/Excel encoding and A4 print previews.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-white font-medium px-4 py-2.5 rounded-xl border border-zinc-700 shadow transition text-xs"
          >
            <Download className="w-4 h-4 text-indigo-400" />
            Export CSV / Excel
          </button>
          <button
            onClick={handlePrintPdf}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-4 py-2.5 rounded-xl shadow transition text-xs"
          >
            <Printer className="w-4 h-4" />
            Print / PDF View
          </button>
        </div>
      </div>

      {/* Status Protocol Feedback */}
      {actionStatus.state !== 'idle' && (
        <div
          className={`px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-medium print:hidden ${
            actionStatus.state === 'done'
              ? 'bg-emerald-950/40 border border-emerald-800/60 text-emerald-300'
              : 'bg-red-950/40 border border-red-800/60 text-red-300'
          }`}
        >
          {actionStatus.state === 'done' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <AlertTriangle className="w-5 h-5 text-red-400" />}
          <span>
            {actionStatus.progress}% {'->'} {actionStatus.message}
          </span>
        </div>
      )}

      {/* Filter Controls */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-md grid grid-cols-1 md:grid-cols-4 gap-4 print:hidden">
        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-indigo-400" /> Unit Scope
          </label>
          <select
            value={unitFilter}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setUnitFilter(e.target.value as any)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="Consolidated All">Consolidated All Units</option>
            <option value="HQ">HQ Wallet & Operations</option>
            <option value="Factory">Factory Wallet & Operations</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-400" /> Module
          </label>
          <select
            value={moduleFilter}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setModuleFilter(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Modules</option>
            <option value="Finance">Finance & Accounts</option>
            <option value="Requests & Approvals">Requests & Approvals</option>
            <option value="Quality Control">Quality Control</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-indigo-400" /> Status
          </label>
          <select
            value={statusFilter}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setStatusFilter(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="All">All Statuses</option>
            <option value="Approved">Approved</option>
            <option value="Pending MD">Pending MD</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-400 mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-indigo-400" /> Date Range
          </label>
          <select
            value={dateRange}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setDateRange(e.target.value as any)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Time Records</option>
            <option value="month">This Month</option>
            <option value="week">This Week</option>
            <option value="today">Today</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow">
          <span className="text-xs text-zinc-400">Filtered Record Count</span>
          <h3 className="text-2xl font-bold text-white mt-1">{filtered.length} Entries</h3>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow">
          <span className="text-xs text-zinc-400">Total Volume (BDT)</span>
          <h3 className="text-2xl font-bold text-indigo-400 mt-1">BDT {totalDebitCredit.toLocaleString()}</h3>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow">
          <span className="text-xs text-zinc-400">Active Scope</span>
          <h3 className="text-lg font-bold text-emerald-400 mt-1">{unitFilter} / {moduleFilter}</h3>
        </div>
      </div>

      {/* Data Table / Print-Ready A4 Preview */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl print:bg-white print:text-black print:border-none print:shadow-none">
        <div className="hidden print:block mb-6 border-b border-zinc-300 pb-4">
          <h2 className="text-2xl font-bold text-zinc-900">MinMax Rack Industry Ltd.</h2>
          <p className="text-sm text-zinc-600">Enterprise Operations & Financial Audit Report</p>
          <div className="text-xs text-zinc-500 mt-2 flex justify-between">
            <span>Generated By: {viewer.nameEn} ({viewer.role})</span>
            <span>Timestamp: {new Date().toLocaleString()}</span>
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            Filters: Unit [{unitFilter}], Module [{moduleFilter}], Status [{statusFilter}]
          </div>
        </div>

        <h3 className="text-lg font-bold text-white mb-4 print:text-zinc-900">Report Entries ({filtered.length})</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300 print:text-zinc-900">
            <thead className="bg-zinc-800 text-zinc-400 uppercase text-[10px] print:bg-zinc-200 print:text-zinc-800">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Title / Reference</th>
                <th className="px-4 py-3 text-right">Amount (BDT)</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 print:divide-zinc-300">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    No records match the selected multi-filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-800/40 print:hover:bg-transparent">
                    <td className="px-4 py-3 text-zinc-400 print:text-zinc-700">{item.date}</td>
                    <td className="px-4 py-3 font-medium text-white print:text-zinc-900">{item.module}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/60 print:bg-zinc-100 print:text-zinc-800">
                        {item.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3">{item.title}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {item.amountBdt > 0 ? `BDT ${item.amountBdt.toLocaleString()}` : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded font-medium ${item.status === 'Approved' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60' : item.status === 'Pending MD' ? 'bg-amber-950 text-amber-300 border border-amber-800/60' : 'bg-red-950 text-red-300 border border-red-800/60'}`}>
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
