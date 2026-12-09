import React, { useMemo, useState } from 'react';
import { Download, Lock, Search, X } from 'lucide-react';
import { CurrencyCode, Language, RoleLevel } from '../core/types';
import { t } from '../core/i18n';
import { formatMoney } from '../core/currency';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload } from '../services/storageService';

interface EmployeeDirectoryProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
}

export const EmployeeDirectory: React.FC<EmployeeDirectoryProps> = ({
  data,
  language,
  currency,
}) => {
  const copy = t(language);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [selectedEmp, setSelectedEmp] = useState<SanitizedEmployee | null>(null);
  const pageSize = 15;

  const deptMap = useMemo(() => new Map(data.departments.map((d) => [d.id, d])), [data.departments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.employees.filter((e) => {
      if (deptFilter !== 'ALL' && e.departmentId !== deptFilter) return false;
      if (roleFilter !== 'ALL' && e.role !== roleFilter) return false;
      if (!q) return true;
      return (
        e.nameEn.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.positionTitleEn.toLowerCase().includes(q)
      );
    });
  }, [data.employees, search, deptFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  function exportCsv() {
    const headers = ['Code', 'Name', 'Email', 'Department', 'Role', 'Position', 'Location', 'Status', 'SalaryBDT'];
    const rows = filtered.map((e) => [
      e.employeeCode,
      `"${e.nameEn}"`,
      e.email,
      deptMap.get(e.departmentId)?.code ?? '',
      e.role,
      `"${e.positionTitleEn}"`,
      e.location,
      e.status,
      e.salaryBdt === null ? 'RESTRICTED' : String(e.salaryBdt),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apexrack-employees-scoped.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules.employees}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Scope active: showing <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{data.employees.length}</span> of{' '}
            <span className="font-mono">{data.orgNodes.length}</span> company employees based on your role ({copy.roles[data.viewer.role]}).
          </p>
        </div>

        {data.roleCapabilities.canExportData && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{copy.common.exportCsv}</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search visible employees"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by code, name, title, or email..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
          />
        </div>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
        >
          <option value="ALL">All Visible Departments</option>
          {data.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {language === 'bn' ? d.nameBn : d.nameEn}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
        >
          <option value="ALL">All Roles</option>
          {(Object.keys(copy.roles) as RoleLevel[]).map((role) => (
            <option key={role} value={role}>
              {copy.roles[role]}
            </option>
          ))}
        </select>
      </div>

      {/* Data Grid */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-500 dark:text-zinc-400">
                <th className="py-2.5 px-4 font-semibold">Code</th>
                <th className="py-2.5 px-4 font-semibold">Employee</th>
                <th className="py-2.5 px-4 font-semibold">Department</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-4 font-semibold">Location</th>
                <th className="py-2.5 px-4 font-semibold text-right">KPI</th>
                <th className="py-2.5 px-4 font-semibold text-right">Compensation</th>
                <th className="py-2.5 px-4 font-semibold text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {paged.map((emp) => {
                const dept = deptMap.get(emp.departmentId);
                return (
                  <tr key={emp.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {emp.employeeCode}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {language === 'bn' ? emp.nameBn : emp.nameEn}
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-400">
                        {language === 'bn' ? emp.positionTitleBn : emp.positionTitleEn}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-zinc-700 dark:text-zinc-300">
                      {language === 'bn' ? dept?.nameBn : dept?.nameEn}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {emp.role}
                    </td>
                    <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {emp.location}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {emp.kpiScore}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {emp.compensationRedacted || emp.salaryBdt === null ? (
                        <span className="inline-flex items-center gap-1 text-zinc-400">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          <span>Restricted</span>
                        </span>
                      ) : (
                        <span className="text-zinc-900 dark:text-zinc-100">
                          {formatMoney(emp.salaryBdt, currency, data.exchangeRates)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEmp(emp)}
                        className="text-[var(--brand-interactive)] hover:underline font-medium"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}

              {paged.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    No employees match the current search or hierarchy filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            Showing {paged.length} of {filtered.length} visible records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Employee Detail Drawer */}
      {selectedEmp && (
        <div role="dialog" aria-modal="true" aria-label={`Profile ${selectedEmp.nameEn}`} className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#18181b] border-l border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-mono text-[var(--brand-interactive)]">
                  {selectedEmp.employeeCode}
                </div>
                <h2 className="text-lg font-display font-bold mt-0.5">{selectedEmp.nameEn}</h2>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">{selectedEmp.positionTitleEn}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmp(null)}
                aria-label="Close profile drawer"
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Email</dt>
                <dd className="font-mono">{selectedEmp.email}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Phone</dt>
                <dd className="font-mono">{selectedEmp.phone}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Department</dt>
                <dd>{deptMap.get(selectedEmp.departmentId)?.nameEn}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Join Date</dt>
                <dd className="font-mono">{selectedEmp.joinDate}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Leave Balance</dt>
                <dd className="font-mono tabular-nums">{selectedEmp.leaveBalanceDays} days</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Monthly Salary</dt>
                <dd className="font-mono tabular-nums">
                  {selectedEmp.salaryBdt === null
                    ? '•••• Restricted'
                    : formatMoney(selectedEmp.salaryBdt, currency, data.exchangeRates)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">Bank Account</dt>
                <dd className="font-mono">{selectedEmp.bankAccountMasked}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-zinc-500">National ID</dt>
                <dd className="font-mono">{selectedEmp.nidMasked}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
