import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  ChevronRight,
  Download,
  Edit3,
  GitBranch,
  Plus,
  Search,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { CurrencyCode, Employee, Language, RoleLevel } from '../core/types';
import { t } from '../core/i18n';
import { formatMoney } from '../core/currency';
import { SanitizedEmployee } from '../core/rbac';
import {
  isObsoleteOrDummyUnit,
  partitionAssignableDepartments,
  validateDepartmentAssignment,
} from '../core/orgValidation';
import {
  classifyDepartmentTier,
  computeHeadcountGrowthTrend,
  computeWeeklyAttendanceTrend,
  groupDepartmentsByTier,
  type OrgTierKey,
} from '../core/employeeDirectoryMetrics';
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
import { MiniSparkline } from './MiniSparkline';
import { AnimatedCounter } from './AnimatedCounter';
import {
  EmployeeKpiDrilldown,
  EmployeeKpiDrilldownModal,
} from './EmployeeKpiDrilldownModal';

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
  const [kpiDrilldown, setKpiDrilldown] = useState<EmployeeKpiDrilldown | null>(null);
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

  const deptPartition = useMemo(
    () => partitionAssignableDepartments(data.departments || []),
    [data.departments]
  );

  const assignableDeptIds = useMemo(
    () => new Set(deptPartition.assignable.map((d) => d.id)),
    [deptPartition.assignable]
  );

  const effectiveDeptFilter =
    deptFilter !== 'ALL' && assignableDeptIds.has(deptFilter) ? deptFilter : 'ALL';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.employees.filter((e) => {
      if (effectiveDeptFilter !== 'ALL' && e.departmentId !== effectiveDeptFilter) return false;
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
  }, [data.employees, search, effectiveDeptFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const departmentHeadcounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const emp of data.employees) {
      if (emp.status === 'exited') continue;
      counts.set(emp.departmentId, (counts.get(emp.departmentId) || 0) + 1);
    }
    return counts;
  }, [data.employees]);

  const canViewAllEmployees = data.roleCapabilities.canViewAllEmployees;

  const canSeeAnyCompensation = useMemo(
    () => data.employees.some((e) => !e.compensationRedacted && e.salaryBdt !== null),
    [data.employees]
  );

  const visibleDeptIds = useMemo(
    () => new Set(data.employees.map((e) => e.departmentId)),
    [data.employees]
  );

  const scopedAssignableDepartments = useMemo(() => {
    if (canViewAllEmployees) return deptPartition.assignable;
    return deptPartition.assignable.filter((d) => visibleDeptIds.has(d.id));
  }, [canViewAllEmployees, deptPartition.assignable, visibleDeptIds]);

  const tieredDepartments = useMemo(
    () => groupDepartmentsByTier(scopedAssignableDepartments, departmentHeadcounts),
    [scopedAssignableDepartments, departmentHeadcounts]
  );

  const tierLabelByKey = useMemo(() => {
    const map = new Map<OrgTierKey, { en: string; bn: string }>();
    for (const group of tieredDepartments) {
      map.set(group.key, { en: group.labelEn, bn: group.labelBn });
    }
    return map;
  }, [tieredDepartments]);

  const selectedEmpChain = useMemo(() => {
    if (!selectedEmp) return [];
    const byId = new Map(data.orgNodes.map((n) => [n.id, n]));
    const start = byId.get(selectedEmp.id);
    if (!start) return [];
    const visited = new Set<string>();
    const chain = [];
    let cur: typeof start | undefined = start;
    let safety = 0;
    while (cur && !visited.has(cur.id) && safety < 20) {
      visited.add(cur.id);
      chain.unshift(cur);
      cur = cur.supervisorId ? byId.get(cur.supervisorId) : undefined;
      safety += 1;
    }
    return chain;
  }, [selectedEmp, data.orgNodes]);

  const directoryKpis = useMemo(() => {
    const scopeEmps = filtered;
    const totalActive = scopeEmps.filter((e) => e.status === 'active').length;
    const onLeave = scopeEmps.filter((e) => e.status === 'on_leave' || e.onLeave).length;
    const totalAllActive = data.employees.filter((e) => e.status === 'active').length;

    const deptCounts = new Map<string, number>();
    for (const emp of scopeEmps) {
      if (emp.status === 'exited') continue;
      deptCounts.set(emp.departmentId, (deptCounts.get(emp.departmentId) || 0) + 1);
    }
    const breakdown = scopedAssignableDepartments
      .map((dept) => ({
        id: dept.id,
        code: dept.code,
        name: language === 'bn' ? dept.nameBn : dept.nameEn,
        count: deptCounts.get(dept.id) || 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
    const maxDeptCount = Math.max(1, ...breakdown.map((b) => b.count));

    const scopedIds = new Set(scopeEmps.map((e) => e.id));
    const records = (data.attendanceRecords || []).filter((r) => scopedIds.has(r.employeeId));
    const attendedCount = records.filter(
      (r) => r.status === 'Present' || r.status === 'Late' || r.status === 'Early Out'
    ).length;
    const attendanceRate =
      records.length > 0 ? Math.round((attendedCount / records.length) * 1000) / 10 : null;

    const headcountTrend = computeHeadcountGrowthTrend(scopeEmps, 6);
    const attendanceTrend = computeWeeklyAttendanceTrend(records);
    const deptSparkPoints = breakdown.map((item) => ({
      label: item.code,
      value: item.count,
      detail: `${item.code} · ${item.count} staff`,
    }));

    return {
      totalActive,
      onLeave,
      totalAllActive,
      breakdown,
      maxDeptCount,
      attendanceRate,
      attendanceTotalLogs: records.length,
      attendanceAttendedLogs: attendedCount,
      headcountTrend,
      attendanceTrend,
      deptSparkPoints,
    };
  }, [filtered, data.employees, data.attendanceRecords, scopedAssignableDepartments, language]);

  const filteredSubDepts = useMemo(() => {
    if (!editForm) return [];
    return (data.subDepartments || []).filter((sd) => sd.departmentId === editForm.departmentId);
  }, [data.subDepartments, editForm]);

  const assignmentValidation = useMemo(() => {
    if (!editForm) return { valid: true as const };
    return validateDepartmentAssignment({
      departmentId: editForm.departmentId,
      subDepartmentId: editForm.subDepartmentId || null,
      departments: data.departments || [],
      subDepartments: data.subDepartments || [],
    });
  }, [editForm, data.departments, data.subDepartments]);

  function openCreateModal() {
    if (!canEditEmployees) return;
    const defaultDept = deptPartition.assignable[0]?.id || '';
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

    const deptValidation = validateDepartmentAssignment({
      departmentId: editForm.departmentId,
      subDepartmentId: editForm.subDepartmentId || null,
      departments: data.departments || [],
      subDepartments: data.subDepartments || [],
    });
    if (!deptValidation.valid) {
      setSaveStatus(
        createFailedStatus(
          deptValidation.error || 'Selected department or sub-department is invalid.',
          deptValidation.code || 'INVALID_DEPARTMENT',
          false
        )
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

  function exportCsv(rowsToExport: SanitizedEmployee[] = filtered, fileTag?: string) {
    if (!data.roleCapabilities.canExportData || rowsToExport.length === 0) return;
    const csvEscape = (value: unknown): string => {
      const str = String(value ?? '');
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const includeSalary = rowsToExport.some((e) => !e.compensationRedacted && e.salaryBdt !== null);
    const headers = [
      'Code',
      'Name',
      'Email',
      'Phone',
      'Department',
      'Role',
      'Position',
      'Location',
      'Status',
      ...(includeSalary ? ['SalaryBDT'] : []),
    ];
    const rows = rowsToExport.map((e) => [
      csvEscape(e.employeeCode),
      csvEscape(e.nameEn),
      csvEscape(e.email),
      csvEscape(e.phone),
      csvEscape(deptMap.get(e.departmentId)?.code ?? ''),
      csvEscape(e.role),
      csvEscape(e.positionTitleEn),
      csvEscape(e.location),
      csvEscape(e.status),
      ...(includeSalary
        ? [csvEscape(!e.compensationRedacted && e.salaryBdt !== null ? String(e.salaryBdt) : '')]
        : []),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const resolvedTag = fileTag || (effectiveDeptFilter === 'ALL' ? 'all-active' : effectiveDeptFilter);
    a.download = `minmax-employees-${resolvedTag}.csv`;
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
            {canViewAllEmployees ? (
              <>
                Scope active: showing{' '}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {data.employees.length}
                </span>{' '}
                of{' '}
                <span className="font-mono tabular-nums">{data.orgNodes.length}</span> company employees based on your role (
                {copy.roles[data.viewer.role]}).
              </>
            ) : (
              <>
                Authorized scope:{' '}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {data.employees.length}
                </span>{' '}
                {data.employees.length === 1 ? 'record' : 'records'} visible for your role (
                {copy.roles[data.viewer.role]}).
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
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
              data-testid="export-filtered-csv-btn"
              disabled={filtered.length === 0}
              onClick={() => exportCsv()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-elevated)] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                {language === 'bn'
                  ? `CSV এক্সপোর্ট (${filtered.length})`
                  : `${copy.common.exportCsv} (${filtered.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards (Click-through Drill-Down Modals, strictly scoped to viewer role) */}
      <div
        data-testid="employee-directory-kpis"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* Total Active Employees */}
        <div
          role="button"
          tabIndex={0}
          data-testid="kpi-card-headcount"
          onClick={() => setKpiDrilldown({ kind: 'employees', filter: 'active' })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setKpiDrilldown({ kind: 'employees', filter: 'active' });
            }
          }}
          className="group cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--brand-bright)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bright)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {language === 'bn' ? 'মোট সক্রিয় কর্মী' : 'Total Active Employees'}
            </span>
            <Users className="w-4 h-4 text-[var(--brand-bright)] shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <span
                data-testid="kpi-active-employees"
                className="text-3xl font-display font-bold tracking-tight font-mono tabular-nums text-[var(--text-primary)]"
              >
                <AnimatedCounter value={directoryKpis.totalActive} />
              </span>
              <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                {language === 'bn'
                  ? `মোট ${directoryKpis.totalAllActive} সক্রিয়`
                  : `of ${directoryKpis.totalAllActive} active`}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <MiniSparkline
                points={directoryKpis.headcountTrend.points}
                stroke="#3B82F6"
                fill="#BAE6FD"
                width={96}
                height={30}
                testId="sparkline-headcount"
                ariaLabel={
                  language === 'bn'
                    ? 'গত ৬ সপ্তাহের কর্মী বৃদ্ধির ধারা'
                    : '6-week headcount growth trend'
                }
              />
              <span className="text-[10px] font-mono tabular-nums font-medium text-[var(--brand-interactive)]">
                {directoryKpis.headcountTrend.delta >= 0 ? '+' : ''}
                {directoryKpis.headcountTrend.delta}{' '}
                {language === 'bn' ? '৬ সপ্তাহে' : '6w trend'}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            <span>
              {directoryKpis.onLeave > 0
                ? language === 'bn'
                  ? `ছুটিতে: ${directoryKpis.onLeave} জন`
                  : `${directoryKpis.onLeave} currently on leave`
                : language === 'bn'
                  ? `ফিল্টারকৃত: ${filtered.length} জন`
                  : `${filtered.length} matching current filter`}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-[var(--brand-interactive)] opacity-80 group-hover:opacity-100">
              <span>{language === 'bn' ? 'বিস্তারিত' : 'Inspect list'}</span>
              <ChevronRight className="w-3 h-3" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* Department Breakdown */}
        <div
          role="button"
          tabIndex={0}
          data-testid="kpi-card-departments"
          onClick={() => setKpiDrilldown({ kind: 'departments' })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setKpiDrilldown({ kind: 'departments' });
            }
          }}
          className="group cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-2.5 transition-colors hover:border-[var(--brand-bright)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bright)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {language === 'bn' ? 'বিভাগীয় বণ্টন' : 'Department Breakdown'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <MiniSparkline
                points={directoryKpis.deptSparkPoints}
                mode="bar"
                stroke="#1E3A8A"
                fill="#BAE6FD"
                width={56}
                height={20}
                min={0}
                testId="sparkline-dept"
                ariaLabel={
                  language === 'bn'
                    ? 'বিভাগীয় কর্মী সংখ্যার চার্ট'
                    : 'Department headcount distribution sparkline'
                }
              />
              <Building2 className="w-4 h-4 text-[var(--brand-bright)] shrink-0" aria-hidden="true" />
            </div>
          </div>
          <div className="space-y-1.5" data-testid="kpi-dept-breakdown">
            {directoryKpis.breakdown.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`kpi-dept-row-${item.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setKpiDrilldown({ kind: 'department', departmentId: item.id });
                }}
                className="w-full text-left space-y-1 rounded-lg px-1.5 py-1 -mx-1.5 transition-colors hover:bg-[var(--surface-elevated)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bright)]"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-[var(--text-primary)] font-medium">
                    <span className="font-mono text-[var(--text-secondary)] mr-1">{item.code}</span>
                    {item.name}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)] shrink-0">
                    <AnimatedCounter value={item.count} durationMs={520} />
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--brand-bright)] transition-[width] duration-300 motion-reduce:transition-none"
                    style={{ width: `${Math.round((item.count / directoryKpis.maxDeptCount) * 100)}%` }}
                  />
                </div>
              </button>
            ))}
            {directoryKpis.breakdown.length === 0 && (
              <p className="text-[11px] text-[var(--text-secondary)]">
                {language === 'bn' ? 'কোনো অনুমোদিত বিভাগ নেই।' : 'No accessible divisions available.'}
              </p>
            )}
          </div>
        </div>

        {/* Attendance Rate */}
        <div
          role="button"
          tabIndex={0}
          data-testid="kpi-card-attendance"
          onClick={() => setKpiDrilldown({ kind: 'attendance' })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setKpiDrilldown({ kind: 'attendance' });
            }
          }}
          className="group cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--brand-bright)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bright)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {language === 'bn' ? 'উপস্থিতির হার' : 'Attendance Rate'}
            </span>
            <Activity className="w-4 h-4 text-[var(--brand-bright)] shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <span
                data-testid="kpi-attendance-rate"
                className="text-3xl font-display font-bold tracking-tight font-mono tabular-nums text-[var(--text-primary)]"
              >
                {directoryKpis.attendanceRate === null ? (
                  '—'
                ) : (
                  <AnimatedCounter value={directoryKpis.attendanceRate} decimals={1} suffix="%" />
                )}
              </span>
              <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                {directoryKpis.attendanceTotalLogs > 0
                  ? `${directoryKpis.attendanceAttendedLogs}/${directoryKpis.attendanceTotalLogs}`
                  : language === 'bn'
                    ? '০ লগ'
                    : '0 logs'}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <MiniSparkline
                points={directoryKpis.attendanceTrend.points}
                stroke="#059669"
                fill="#A7F3D0"
                width={96}
                height={30}
                min={0}
                max={100}
                testId="sparkline-attendance"
                ariaLabel={
                  language === 'bn'
                    ? 'গত ৭ দিনের উপস্থিতির ধারা'
                    : '7-day weekly attendance trend'
                }
              />
              <span className="text-[10px] font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                {directoryKpis.attendanceTrend.deltaPct !== null
                  ? `${directoryKpis.attendanceTrend.deltaPct >= 0 ? '+' : ''}${directoryKpis.attendanceTrend.deltaPct}pp · 7d`
                  : language === 'bn'
                    ? '৭ দিনের ধারা'
                    : '7d logs'}
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${directoryKpis.attendanceRate ?? 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="truncate">
                {directoryKpis.attendanceTotalLogs > 0
                  ? language === 'bn'
                    ? 'উপস্থিত, বিলম্ব ও আর্লি আউট লগ'
                    : 'Present, Late & Early Out logs'
                  : language === 'bn'
                    ? 'এখনো হাজিরা লগ নেই'
                    : 'No attendance logs yet'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 opacity-80 group-hover:opacity-100">
                <span>{language === 'bn' ? 'লগ দেখুন' : 'View logs'}</span>
                <ChevronRight className="w-3 h-3" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filters (hidden for single-record self-view roles) */}
      {(canViewAllEmployees || data.employees.length > 1) && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 print:hidden">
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
            data-testid="employee-dept-filter"
            aria-label="Filter by active division"
            value={effectiveDeptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] tabular-nums"
          >
            <option value="ALL">
              {language === 'bn'
                ? `সকল অনুমোদিত বিভাগ (${scopedAssignableDepartments.length}) · ${data.employees.filter((e) => e.status !== 'exited').length}`
                : `All Active Divisions (${scopedAssignableDepartments.length}) · ${data.employees.filter((e) => e.status !== 'exited').length}`}
            </option>
            {tieredDepartments.map((group) => (
              <optgroup
                key={group.key}
                label={`${language === 'bn' ? group.labelBn : group.labelEn} · ${group.totalHeadcount}`}
              >
                {group.items.map(({ dept, headcount }) => (
                  <option key={dept.id} value={dept.id}>
                    {`${language === 'bn' ? dept.nameBn : dept.nameEn} (${headcount})`}
                  </option>
                ))}
              </optgroup>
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
      )}

      {/* Data Grid */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                <th className="py-2.5 px-4 font-semibold">Code</th>
                <th className="py-2.5 px-4 font-semibold">Employee</th>
                <th className="py-2.5 px-4 font-semibold">Department</th>
                <th className="py-2.5 px-4 font-semibold">Phone</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-4 font-semibold">Location</th>
                <th className="py-2.5 px-4 font-semibold text-right">KPI</th>
                {canSeeAnyCompensation && (
                  <th className="py-2.5 px-4 font-semibold text-right">Compensation</th>
                )}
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
                      {(() => {
                        const unitCheck = dept
                          ? isObsoleteOrDummyUnit(dept)
                          : isObsoleteOrDummyUnit({ id: emp.departmentId });
                        return (
                          <div className="space-y-0.5">
                            <span>
                              {dept
                                ? language === 'bn'
                                  ? dept.nameBn
                                  : dept.nameEn
                                : emp.departmentId || 'Unassigned'}
                            </span>
                            {unitCheck.blocked && (
                              <div className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                {language === 'bn' ? 'সতর্কতা: অবৈধ/পুরাতন ইউনিট' : 'Reassign: Obsolete/invalid unit'}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {emp.phone || '—'}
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
                    {canSeeAnyCompensation && (
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {emp.compensationRedacted || emp.salaryBdt === null ? (
                          <span className="text-[var(--text-secondary)]">—</span>
                        ) : (
                          <span className="text-[var(--text-primary)]">
                            {formatMoney(emp.salaryBdt, currency, data.exchangeRates)}
                          </span>
                        )}
                      </td>
                    )}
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
                  <td
                    colSpan={canSeeAnyCompensation ? 9 : 8}
                    className="py-10 text-center text-[var(--text-secondary)]"
                  >
                    No employees match the current search or hierarchy filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] print:hidden">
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
                  <div className="text-xs font-mono tabular-nums text-[var(--brand-interactive)]">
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
                <dd className="font-mono tabular-nums">{selectedEmp.phone}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Department</dt>
                <dd className="text-right">
                  {(() => {
                    const dept = deptMap.get(selectedEmp.departmentId);
                    const unitCheck = dept
                      ? isObsoleteOrDummyUnit(dept)
                      : isObsoleteOrDummyUnit({ id: selectedEmp.departmentId });
                    return (
                      <div>
                        <span>{dept?.nameEn || selectedEmp.departmentId || 'Unassigned'}</span>
                        {unitCheck.blocked && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400">
                            {unitCheck.reason}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Location</dt>
                <dd>{selectedEmp.location}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[var(--text-secondary)]">Join Date</dt>
                <dd className="font-mono tabular-nums">{selectedEmp.joinDate}</dd>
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
              {!selectedEmp.compensationRedacted && selectedEmp.salaryBdt !== null && (
                <>
                  <div className="py-2.5 flex justify-between" data-testid="drawer-salary-row">
                    <dt className="text-[var(--text-secondary)]">Monthly Salary</dt>
                    <dd className="font-mono tabular-nums">
                      {formatMoney(selectedEmp.salaryBdt, currency, data.exchangeRates)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between" data-testid="drawer-bank-row">
                    <dt className="text-[var(--text-secondary)]">Bank Account</dt>
                    <dd className="font-mono tabular-nums">{selectedEmp.bankAccountMasked}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between" data-testid="drawer-nid-row">
                    <dt className="text-[var(--text-secondary)]">National ID</dt>
                    <dd className="font-mono tabular-nums">{selectedEmp.nidMasked}</dd>
                  </div>
                </>
              )}
            </dl>

            {/* Active-Tier Chain of Command */}
            {selectedEmpChain.length > 0 && (
              <div
                data-testid="employee-reporting-chain"
                className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                    <span>
                      {language === 'bn' ? 'রিপোর্টিং চেইন (সক্রিয় স্তর)' : 'Chain of Command (Active Tier)'}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-normal">
                    ({selectedEmpChain.length})
                  </span>
                </div>
                <ol className="space-y-1.5 text-xs pl-1">
                  {selectedEmpChain.map((node, idx) => {
                    const nodeDept = deptMap.get(node.departmentId);
                    const tierMeta = nodeDept
                      ? tierLabelByKey.get(classifyDepartmentTier(nodeDept))
                      : undefined;
                    return (
                      <li key={node.id} className="flex items-start gap-2 text-[var(--text-secondary)]">
                        <span className="font-mono tabular-nums text-zinc-400 w-4 shrink-0 pt-0.5">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`truncate ${
                              node.id === selectedEmp.id
                                ? 'font-semibold text-[var(--text-primary)]'
                                : ''
                            }`}
                          >
                            {language === 'bn' ? node.nameBn || node.nameEn : node.nameEn}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate">
                            {node.role}
                            {nodeDept?.code ? ` · ${nodeDept.code}` : ''}
                            {tierMeta ? ` · ${language === 'bn' ? tierMeta.bn : tierMeta.en}` : ''}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 px-2.5 py-1.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  {language === 'bn'
                    ? 'দৈনন্দিন রিপোর্টিং বিভাগীয় স্তর অনুযায়ী। ছুটি (HR), খরচ/ক্রয় ও অগ্রিম অনুমোদন (Accounts / MD) নিয়ম অনুযায়ী স্বয়ংক্রিয়ভাবে যায়।'
                    : 'Line reporting follows active departmental tiers. Leave (HR), PR/expense & advances auto-route to Accounts / MD via Approval Rules.'}
                </p>
              </div>
            )}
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
                  data-testid="employee-dept-select"
                  value={editForm.departmentId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, departmentId: e.target.value, subDepartmentId: '' })
                  }
                  aria-invalid={Boolean(assignmentValidation.departmentError)}
                  className={`w-full px-3 py-2 rounded border bg-[var(--surface-elevated)] ${
                    assignmentValidation.departmentError
                      ? 'border-red-500/70 text-red-600 dark:text-red-400'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {!editForm.departmentId && (
                    <option value="">Select a main department...</option>
                  )}
                  {editForm.departmentId && !deptMap.has(editForm.departmentId) && (
                    <option value={editForm.departmentId} disabled>
                      {editForm.departmentId} — Missing / Obsolete (Reassign Required)
                    </option>
                  )}
                  {tieredDepartments.map((tier) => (
                    <optgroup
                      key={tier.key}
                      label={`${language === 'bn' ? tier.labelBn : tier.labelEn} (${tier.totalHeadcount})`}
                    >
                      {tier.items.map(({ dept: d, headcount }) => (
                        <option key={d.id} value={d.id}>
                          {language === 'bn' ? d.nameBn : d.nameEn} ({d.code} · {headcount})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  {deptPartition.blocked.length > 0 && (
                    <optgroup label="Blocked (Obsolete / Dummy / Non-Dept)">
                      {deptPartition.blocked.map(({ unit }) => (
                        <option key={unit.id} value={unit.id} disabled>
                          {unit.nameEn} — Blocked
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {assignmentValidation.departmentError && (
                  <p
                    role="alert"
                    data-testid="dept-validation-error"
                    className="text-[11px] text-red-600 dark:text-red-400"
                  >
                    {assignmentValidation.departmentError}
                  </p>
                )}
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Sub-Department</span>
                <select
                  data-testid="employee-subdept-select"
                  value={editForm.subDepartmentId}
                  onChange={(e) => setEditForm({ ...editForm, subDepartmentId: e.target.value })}
                  aria-invalid={Boolean(assignmentValidation.subDepartmentError)}
                  className={`w-full px-3 py-2 rounded border bg-[var(--surface-elevated)] ${
                    assignmentValidation.subDepartmentError
                      ? 'border-red-500/70 text-red-600 dark:text-red-400'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <option value="">None / Direct Report</option>
                  {editForm.subDepartmentId &&
                    !filteredSubDepts.some((sd) => sd.id === editForm.subDepartmentId) && (
                      <option value={editForm.subDepartmentId} disabled>
                        {editForm.subDepartmentId} — Invalid / Mismatched
                      </option>
                    )}
                  {filteredSubDepts.map((sd) => {
                    const sdCheck = isObsoleteOrDummyUnit(sd);
                    return (
                      <option key={sd.id} value={sd.id} disabled={sdCheck.blocked}>
                        {sd.nameEn}
                        {sdCheck.blocked ? ' — Blocked' : ''}
                      </option>
                    );
                  })}
                </select>
                {assignmentValidation.subDepartmentError && (
                  <p
                    role="alert"
                    data-testid="subdept-validation-error"
                    className="text-[11px] text-red-600 dark:text-red-400"
                  >
                    {assignmentValidation.subDepartmentError}
                  </p>
                )}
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
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono tabular-nums"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Employee Code</span>
                <input
                  disabled={Boolean(editForm.id)}
                  value={editForm.employeeCode}
                  onChange={(e) => setEditForm({ ...editForm, employeeCode: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono tabular-nums disabled:opacity-60"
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
                disabled={saveStatus.status === 'in_progress' || !assignmentValidation.valid}
                data-testid="save-employee-btn"
                className="px-4 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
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

      {kpiDrilldown && (
        <EmployeeKpiDrilldownModal
          drilldown={kpiDrilldown}
          onChangeDrilldown={setKpiDrilldown}
          onClose={() => setKpiDrilldown(null)}
          language={language}
          currency={currency}
          exchangeRates={data.exchangeRates}
          employees={data.employees}
          departments={data.departments}
          tieredDepartments={tieredDepartments}
          attendanceRecords={data.attendanceRecords || []}
          attendanceTrendPoints={directoryKpis.attendanceTrend.points}
          canEditEmployees={canEditEmployees}
          canExportData={data.roleCapabilities.canExportData}
          onInspectEmployee={(emp) => setSelectedEmp(emp)}
          onEditEmployee={(emp) => openEditModal(emp)}
          onApplyDepartmentFilter={(departmentId) => {
            setDeptFilter(departmentId);
            setPage(1);
          }}
          onExportCsv={(rows, tag) => exportCsv(rows, tag)}
        />
      )}
    </div>
  );
};
