import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Lock,
  Plus,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { CurrencyCode, Employee, Language, RoleLevel } from '../core/types';
import { t } from '../core/i18n';
import { formatMoney } from '../core/currency';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  readFileAsDataUrlWithProgress,
  runGuidedUpload,
  UploadValidationRules,
  validateActionExecutionContext,
  validateUploadFile,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { UploadProgressModal } from './UploadProgressModal';

interface EmployeeDirectoryProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  onUpdated?: (payload: ErpBootstrapPayload) => void;
}

interface EmployeeFormState {
  id?: string;
  companyId: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  positionTitleEn: string;
  positionTitleBn: string;
  departmentId: string;
  subDepartmentId: string;
  role: RoleLevel;
  email: string;
  phone: string;
  location: string;
  status: Employee['status'];
  kpiScore: number;
  leaveBalanceDays: number;
  salaryBdt: string;
  showOnWebsite: boolean;
  photoDataUrl: string | null;
}

const PHOTO_UPLOAD_RULES: UploadValidationRules = {
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
  allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp'],
  maxBytes: 4 * 1024 * 1024,
  minBytes: 1,
  label: 'Employee Photo',
};

function getInitials(name: string): string {
  const parts = String(name || 'MM').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const EmployeeDirectory: React.FC<EmployeeDirectoryProps> = ({
  data,
  language,
  currency,
  onUpdated,
}) => {
  const copy = t(language);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [selectedEmp, setSelectedEmp] = useState<SanitizedEmployee | null>(null);
  const [editingModalOpen, setEditingModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<EmployeeFormState | null>(null);
  const [canEditSalaryField, setCanEditSalaryField] = useState(false);

  const [photoStatus, setPhotoStatus] = useState<ActionStatusState>(createIdleStatus());
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const lastPhotoFileRef = useRef<File | null>(null);
  const photoAbortRef = useRef<AbortController | null>(null);

  const pageSize = 15;

  const canEditEmployees =
    !data.roleCapabilities.isReadOnly &&
    (data.viewer.role === 'MD' ||
      data.viewer.role === 'IT_ADMIN' ||
      data.viewer.role === 'DIRECTOR' ||
      (data.viewer.departmentId === 'dept-hr' && data.viewer.role === 'DEPT_HEAD'));

  const canAssignRole = data.viewer.role === 'MD' || data.viewer.role === 'IT_ADMIN';

  const deptMap = useMemo(() => new Map(data.departments.map((d) => [d.id, d])), [data.departments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.employees.filter((e) => {
      if (deptFilter !== 'ALL' && e.departmentId !== deptFilter) return false;
      if (roleFilter !== 'ALL' && e.role !== roleFilter) return false;
      if (!q) return true;
      return (
        e.nameEn.toLowerCase().includes(q) ||
        e.nameBn.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.positionTitleEn.toLowerCase().includes(q)
      );
    });
  }, [data.employees, search, deptFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filteredSubDepts = useMemo(() => {
    if (!editForm) return [];
    return (data.subDepartments || []).filter((sd) => sd.departmentId === editForm.departmentId);
  }, [data.subDepartments, editForm]);

  function openCreateModal() {
    if (!canEditEmployees) return;
    const defaultDept = data.departments[0]?.id || 'dept-prod';
    setEditForm({
      companyId: data.activeCompanyId || 'comp-rack',
      employeeCode: `MM-${String(data.employees.length + 101).padStart(3, '0')}`,
      nameEn: '',
      nameBn: '',
      positionTitleEn: '',
      positionTitleBn: '',
      departmentId: defaultDept,
      subDepartmentId: '',
      role: 'STAFF',
      email: '',
      phone: '+880 17',
      location: 'Dhaka HQ',
      status: 'active',
      kpiScore: 88,
      leaveBalanceDays: 14,
      salaryBdt: '40000',
      showOnWebsite: false,
      photoDataUrl: null,
    });
    setCanEditSalaryField(
      data.viewer.role === 'MD' ||
        data.viewer.role === 'DIRECTOR' ||
        (data.viewer.departmentId === 'dept-hr' && data.viewer.role === 'DEPT_HEAD')
    );
    setPhotoStatus(createIdleStatus());
    setSaveStatus(createIdleStatus());
    lastPhotoFileRef.current = null;
    setEditingModalOpen(true);
  }

  function openEditModal(emp: SanitizedEmployee) {
    if (!canEditEmployees) return;
    setEditForm({
      id: emp.id,
      companyId: emp.companyId,
      employeeCode: emp.employeeCode,
      nameEn: emp.nameEn,
      nameBn: emp.nameBn,
      positionTitleEn: emp.positionTitleEn,
      positionTitleBn: emp.positionTitleBn,
      departmentId: emp.departmentId,
      subDepartmentId: emp.subDepartmentId || '',
      role: emp.role,
      email: emp.email,
      phone: emp.phone,
      location: emp.location,
      status: emp.status,
      kpiScore: emp.kpiScore,
      leaveBalanceDays: emp.leaveBalanceDays,
      salaryBdt: emp.salaryBdt !== null ? String(emp.salaryBdt) : '',
      showOnWebsite: Boolean(emp.showOnWebsite),
      photoDataUrl: emp.photoDataUrl ?? null,
    });
    setCanEditSalaryField(!emp.compensationRedacted && emp.salaryBdt !== null);
    setPhotoStatus(createIdleStatus());
    setSaveStatus(createIdleStatus());
    lastPhotoFileRef.current = null;
    setEditingModalOpen(true);
  }

  async function handlePhotoUpload(file: File | null) {
    lastPhotoFileRef.current = file;
    if (!editForm) return;
    setPhotoModalOpen(true);
    photoAbortRef.current?.abort();
    const controller = new AbortController();
    photoAbortRef.current = controller;

    if (editForm.id) {
      const outcome = await runGuidedUpload({
        file,
        rules: PHOTO_UPLOAD_RULES,
        context: {
          authenticated: true,
          hasPermission: canEditEmployees,
          isReadOnly: data.roleCapabilities.isReadOnly,
          permissionReason:
            'Only HR Department Head, Director, MD, or IT Admin can upload employee profile photos.',
          activeCompanyId: data.activeCompanyId,
          targetCompanyId: editForm.companyId,
          consolidatedMode: data.consolidatedMode,
          allowCrossCompany: true,
          requireRecordId: true,
          recordId: editForm.id,
        },
        signal: controller.signal,
        onStatus: setPhotoStatus,
        transfer: async (dataUrl, reportPct) => {
          const res = await storageService.uploadMediaAsset(
            {
              targetType: 'employee_photo',
              targetId: editForm.id,
              companyId: editForm.companyId,
              base64Data: dataUrl,
              filename: file?.name || 'employee-photo.png',
            },
            { onProgress: reportPct, signal: controller.signal }
          );
          setEditForm((prev) => (prev ? { ...prev, photoDataUrl: res.sanitizedDataUrl } : prev));
          onUpdated?.(res.bootstrap);
          const refreshed = res.bootstrap.employees.find((e) => e.id === editForm.id);
          if (refreshed && selectedEmp?.id === refreshed.id) {
            setSelectedEmp(refreshed);
          }
          return res;
        },
      });
      if (outcome.ok) return;
      return;
    }

    // Staged photo read for unsaved new employee draft
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canEditEmployees,
      isReadOnly: data.roleCapabilities.isReadOnly,
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: editForm.companyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: true,
    });
    if (!ctxCheck.ok) {
      setPhotoStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }
    const fileCheck = validateUploadFile(file, PHOTO_UPLOAD_RULES);
    if (!fileCheck.ok || !file) {
      setPhotoStatus(createFailedStatus(fileCheck.reason!, fileCheck.code, false));
      return;
    }
    setPhotoStatus(createProgressStatus(15, `Reading ${file.name}...`));
    try {
      const dataUrl = await readFileAsDataUrlWithProgress(
        file,
        (pct) => setPhotoStatus(createProgressStatus(20 + Math.round(pct * 0.75), `Preparing photo (${pct}%)...`)),
        controller.signal
      );
      setEditForm((prev) => (prev ? { ...prev, photoDataUrl: dataUrl } : prev));
      setPhotoStatus(createDoneStatus(`${file.name} staged for employee record.`));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not process profile photo.');
      setPhotoStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function handleSaveEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!editForm) return;
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canEditEmployees,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Only HR Department Head, Director, MD, or IT Admin can modify employee profiles.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: editForm.companyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: true,
    });
    if (!ctxCheck.ok) {
      setSaveStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }
    if (!editForm.nameEn.trim() || !editForm.email.trim() || !editForm.positionTitleEn.trim()) {
      setSaveStatus(
        createFailedStatus('Full Name, Work Email, and Designation are required.', 'VALIDATION_ERROR', false)
      );
      return;
    }

    setSaveStatus(createProgressStatus(35, 'Validating HR & company context...'));
    try {
      const payload: Partial<Employee> = {
        id: editForm.id,
        companyId: editForm.companyId,
        employeeCode: editForm.employeeCode,
        nameEn: editForm.nameEn.trim(),
        nameBn: editForm.nameBn.trim() || editForm.nameEn.trim(),
        positionTitleEn: editForm.positionTitleEn.trim(),
        positionTitleBn: editForm.positionTitleBn.trim() || editForm.positionTitleEn.trim(),
        departmentId: editForm.departmentId,
        subDepartmentId: editForm.subDepartmentId || null,
        role: canAssignRole ? editForm.role : undefined,
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        location: editForm.location.trim(),
        status: editForm.status,
        kpiScore: Number(editForm.kpiScore) || 0,
        leaveBalanceDays: Number(editForm.leaveBalanceDays) || 0,
        showOnWebsite: editForm.showOnWebsite,
        photoDataUrl: editForm.photoDataUrl,
      };
      if (canEditSalaryField && editForm.salaryBdt !== '') {
        payload.salaryBdt = Number(editForm.salaryBdt) || 0;
      }

      setSaveStatus(createProgressStatus(72, 'Saving employee record & audit trail...'));
      const res = await storageService.saveEmployeeProfile(payload);
      onUpdated?.(res.bootstrap);
      const updatedEmp = res.bootstrap.employees.find((emp) => emp.id === res.employee.id) || res.employee;
      if (selectedEmp?.id === updatedEmp.id) {
        setSelectedEmp(updatedEmp);
      }
      setSaveStatus(
        createDoneStatus(
          `${editForm.id ? 'Updated' : 'Created'} ${res.employee.nameEn} (${res.employee.employeeCode}).`
        )
      );
      window.setTimeout(() => {
        setEditingModalOpen(false);
      }, 600);
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to save employee record.');
      setSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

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
    a.download = `minmax-employees-scoped.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {copy.modules.employees}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Scope active: showing{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">{data.employees.length}</span> of{' '}
            <span className="font-mono">{data.orgNodes.length}</span> company employees based on your role (
            {copy.roles[data.viewer.role]}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEditEmployees && (
            <button
              type="button"
              data-testid="add-employee-btn"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Employee</span>
            </button>
          )}
          {data.roleCapabilities.canExportData && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-elevated)] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.common.exportCsv}</span>
            </button>
          )}
        </div>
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
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
          />
        </div>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
          className="px-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                <th className="py-2.5 px-4 font-semibold">Code</th>
                <th className="py-2.5 px-4 font-semibold">Employee</th>
                <th className="py-2.5 px-4 font-semibold">Department</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-4 font-semibold">Location</th>
                <th className="py-2.5 px-4 font-semibold text-right">KPI</th>
                <th className="py-2.5 px-4 font-semibold text-right">Compensation</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {paged.map((emp) => {
                const dept = deptMap.get(emp.departmentId);
                return (
                  <tr key={emp.id} className="hover:bg-[var(--surface-elevated)]/60">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {emp.employeeCode}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {emp.photoDataUrl ? (
                          <img
                            src={emp.photoDataUrl}
                            alt={emp.nameEn}
                            className="w-8 h-8 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#375F9C]/15 text-[var(--brand-interactive)] border border-[#375F9C]/30 flex items-center justify-center font-display font-bold text-[11px] shrink-0">
                            {getInitials(emp.nameEn)}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {language === 'bn' ? emp.nameBn : emp.nameEn}
                          </div>
                          <div className="text-[var(--text-secondary)]">
                            {language === 'bn' ? emp.positionTitleBn : emp.positionTitleEn}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-secondary)]">
                      {language === 'bn' ? dept?.nameBn : dept?.nameEn}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                      {emp.role}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">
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
                        <span className="text-[var(--text-primary)]">
                          {formatMoney(emp.salaryBdt, currency, data.exchangeRates)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                      {canEditEmployees && (
                        <button
                          type="button"
                          data-testid={`edit-emp-${emp.id}`}
                          onClick={() => openEditModal(emp)}
                          className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--brand-interactive)] font-medium"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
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
                  <td colSpan={8} className="py-10 text-center text-[var(--text-secondary)]">
                    No employees match the current search or hierarchy filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>
            Showing {paged.length} of {filtered.length} visible records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-[var(--border-subtle)] disabled:opacity-40"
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
              className="px-2.5 py-1 rounded border border-[var(--border-subtle)] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Employee Detail Drawer */}
      {selectedEmp && (
        <div role="dialog" aria-modal="true" aria-label={`Profile ${selectedEmp.nameEn}`} className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-md bg-[var(--surface-card)] border-l border-[var(--border-subtle)] h-full overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {selectedEmp.photoDataUrl ? (
                  <img
                    src={selectedEmp.photoDataUrl}
                    alt={selectedEmp.nameEn}
                    className="w-12 h-12 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#375F9C]/15 text-[var(--brand-interactive)] border border-[#375F9C]/30 flex items-center justify-center font-display font-bold text-sm shrink-0">
                    {getInitials(selectedEmp.nameEn)}
                  </div>
                )}
                <div>
                  <div className="text-xs font-mono text-[var(--brand-interactive)]">
                    {selectedEmp.employeeCode}
                  </div>
                  <h2 className="text-lg font-display font-bold mt-0.5">{selectedEmp.nameEn}</h2>
                  <div className="text-xs text-[var(--text-secondary)]">{selectedEmp.positionTitleEn}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {canEditEmployees && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedEmp)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEmp(null)}
                  aria-label="Close profile drawer"
                  className="p-1.5 rounded hover:bg-[var(--surface-elevated)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <dl className="divide-y divide-[var(--border-subtle)] text-xs">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Name (BN)</dt>
                <dd>{selectedEmp.nameBn}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Email</dt>
                <dd className="font-mono">{selectedEmp.email}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Phone</dt>
                <dd className="font-mono">{selectedEmp.phone}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Department</dt>
                <dd>{deptMap.get(selectedEmp.departmentId)?.nameEn}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Location</dt>
                <dd>{selectedEmp.location}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Join Date</dt>
                <dd className="font-mono">{selectedEmp.joinDate}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Status</dt>
                <dd className="font-mono uppercase">{selectedEmp.status}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Public Team Spotlight</dt>
                <dd>{selectedEmp.showOnWebsite ? 'Shown on /leadership' : 'Internal ERP Only'}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Leave Balance</dt>
                <dd className="font-mono tabular-nums">{selectedEmp.leaveBalanceDays} days</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Monthly Salary</dt>
                <dd className="font-mono tabular-nums">
                  {selectedEmp.salaryBdt === null
                    ? '•••• Restricted'
                    : formatMoney(selectedEmp.salaryBdt, currency, data.exchangeRates)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Bank Account</dt>
                <dd className="font-mono">{selectedEmp.bankAccountMasked}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">National ID</dt>
                <dd className="font-mono">{selectedEmp.nidMasked}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Employee Create / Edit Modal */}
      {editingModalOpen && editForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editForm.id ? 'Edit Employee Profile' : 'Add New Employee'}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveEmployee}
            className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4 text-xs my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-base font-display font-bold flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>{editForm.id ? `Edit Employee · ${editForm.employeeCode}` : 'Add New Employee'}</span>
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Bound to company <span className="font-mono">{editForm.companyId}</span> · Logged in immutable audit trail.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close employee editor"
                onClick={() => {
                  photoAbortRef.current?.abort();
                  setEditingModalOpen(false);
                }}
                className="p-1 rounded hover:bg-[var(--surface-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Profile Photo Guided Upload */}
            <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {editForm.photoDataUrl ? (
                    <img
                      src={editForm.photoDataUrl}
                      alt="Employee avatar preview"
                      className="w-14 h-14 rounded-full object-cover border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-[#375F9C]/15 text-[var(--brand-interactive)] border border-[#375F9C]/30 flex items-center justify-center font-display font-bold text-base">
                      {getInitials(editForm.nameEn || 'MM')}
                    </div>
                  )}
                  <div>
                    <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                      Employee Profile Photo
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      PNG, JPG, or WebP up to 4 MB · Progress &amp; audit verified
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium cursor-pointer hover:bg-[var(--surface-elevated)]">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      data-testid="employee-photo-input"
                      onChange={(e) => {
                        const chosen = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        handlePhotoUpload(chosen);
                      }}
                      className="sr-only"
                    />
                  </label>
                  {editForm.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setEditForm({ ...editForm, photoDataUrl: null })}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] text-red-600 hover:bg-red-500/10"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <ActionStatusNotice
                status={photoStatus}
                onCancel={() => photoAbortRef.current?.abort()}
                onRetry={() => handlePhotoUpload(lastPhotoFileRef.current)}
                onDismiss={() => setPhotoStatus(createIdleStatus())}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Full Name (English) *</span>
                <input
                  required
                  value={editForm.nameEn}
                  onChange={(e) => setEditForm({ ...editForm, nameEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Full Name (Bengali)</span>
                <input
                  value={editForm.nameBn}
                  onChange={(e) => setEditForm({ ...editForm, nameBn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Designation / Title (English) *</span>
                <input
                  required
                  value={editForm.positionTitleEn}
                  onChange={(e) => setEditForm({ ...editForm, positionTitleEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Designation / Title (Bengali)</span>
                <input
                  value={editForm.positionTitleBn}
                  onChange={(e) => setEditForm({ ...editForm, positionTitleBn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Department *</span>
                <select
                  value={editForm.departmentId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, departmentId: e.target.value, subDepartmentId: '' })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Sub-Department</span>
                <select
                  value={editForm.subDepartmentId}
                  onChange={(e) => setEditForm({ ...editForm, subDepartmentId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <option value="">None / Direct Report</option>
                  {filteredSubDepts.map((sd) => (
                    <option key={sd.id} value={sd.id}>
                      {sd.nameEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Work Email *</span>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Phone Number</span>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Employee Code</span>
                <input
                  disabled={Boolean(editForm.id)}
                  value={editForm.employeeCode}
                  onChange={(e) => setEditForm({ ...editForm, employeeCode: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Work Location</span>
                <input
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Access Role</span>
                <select
                  disabled={!canAssignRole}
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as RoleLevel })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] disabled:opacity-60"
                >
                  {(Object.keys(copy.roles) as RoleLevel[]).map((role) => (
                    <option key={role} value={role}>
                      {copy.roles[role]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Employment Status</span>
                <select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm({ ...editForm, status: e.target.value as Employee['status'] })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="exited">Exited</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">KPI Score (0–100)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editForm.kpiScore}
                  onChange={(e) => setEditForm({ ...editForm, kpiScore: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Leave Balance (Days)</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={editForm.leaveBalanceDays}
                  onChange={(e) => setEditForm({ ...editForm, leaveBalanceDays: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                />
              </label>

              {canEditSalaryField && (
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[var(--text-secondary)]">Monthly Gross Salary (BDT)</span>
                  <input
                    type="number"
                    min={0}
                    value={editForm.salaryBdt}
                    onChange={(e) => setEditForm({ ...editForm, salaryBdt: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
              )}
            </div>

            <label className="inline-flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={editForm.showOnWebsite}
                onChange={(e) => setEditForm({ ...editForm, showOnWebsite: e.target.checked })}
              />
              <span>Display in public Leadership &amp; Engineering Team Spotlight</span>
            </label>

            <ActionStatusNotice
              status={saveStatus}
              onDismiss={() => setSaveStatus(createIdleStatus())}
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  photoAbortRef.current?.abort();
                  setEditingModalOpen(false);
                }}
                className="px-4 py-2 rounded border border-[var(--border-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveStatus.status === 'in_progress'}
                data-testid="save-employee-btn"
                className="px-4 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold disabled:opacity-50"
              >
                {saveStatus.status === 'in_progress' ? 'Saving...' : 'Save Employee Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      <UploadProgressModal
        isOpen={photoModalOpen}
        title="Employee Profile Photo Upload"
        subtitle="HR Directory Portrait · Company & Audit Verified"
        filename={lastPhotoFileRef.current?.name}
        fileSizeBytes={lastPhotoFileRef.current?.size}
        companyId={editForm?.companyId || data.activeCompanyId}
        targetRecordLabel={editForm?.employeeCode || editForm?.nameEn || null}
        status={photoStatus}
        onAbort={() => photoAbortRef.current?.abort()}
        onRetry={
          lastPhotoFileRef.current
            ? () => void handlePhotoUpload(lastPhotoFileRef.current)
            : undefined
        }
        onClose={() => setPhotoModalOpen(false)}
      />
    </div>
  );
};
