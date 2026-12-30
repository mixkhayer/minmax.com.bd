import React, { useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  GitBranch,
  Plus,
  Search,
  UserCog,
} from 'lucide-react';
import { Language } from '../core/types';
import { t } from '../core/i18n';
import {
  isObsoleteOrDummyUnit,
  partitionAssignableDepartments,
  validateDepartmentAssignment,
  validateDepartmentCreation,
} from '../core/orgValidation';
import {
  classifyDepartmentTier,
  groupDepartmentsByTier,
  type OrgTierKey,
} from '../core/employeeDirectoryMetrics';
import { ErpBootstrapPayload, OrgNodeSummary } from '../services/storageService';

interface OrgChartViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onCreateDepartment: (payload: {
    code: string;
    nameEn: string;
    nameBn: string;
    costCenterCode: string;
    annualBudgetBdt: number;
    headEmployeeId: string | null;
    descriptionEn: string;
  }) => Promise<void>;
  onCreateSubDepartment: (payload: {
    departmentId: string;
    code: string;
    nameEn: string;
    nameBn: string;
    leadEmployeeId: string | null;
  }) => Promise<void>;
  onReassignSupervisor: (payload: {
    employeeId: string;
    newSupervisorId: string | null;
    newDepartmentId?: string;
    newSubDepartmentId?: string | null;
  }) => Promise<void>;
  onToggleLeave: (payload: {
    employeeId: string;
    onLeave: boolean;
    delegateEmployeeId: string | null;
  }) => Promise<void>;
}

export const OrgChartView: React.FC<OrgChartViewProps> = ({
  data,
  language,
  onCreateDepartment,
  onCreateSubDepartment,
  onReassignSupervisor,
  onToggleLeave,
}) => {
  const copy = t(language);
  const canEdit = data.roleCapabilities.canEditOrgChart;

  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    const md = data.orgNodes.find((n) => n.role === 'MD');
    if (md) initial.add(md.id);
    const dir = data.orgNodes.find((n) => n.role === 'DIRECTOR');
    if (dir) initial.add(dir.id);
    return initial;
  });
  const [selectedNode, setSelectedNode] = useState<OrgNodeSummary | null>(
    data.orgNodes.find((n) => n.role === 'MD') ?? null
  );
  const [draggedEmployeeId, setDraggedEmployeeId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Modals
  const [showNewDept, setShowNewDept] = useState(false);
  const [deptForm, setDeptForm] = useState({
    code: '',
    nameEn: '',
    nameBn: '',
    costCenterCode: 'CC-980',
    annualBudgetBdt: '6000000',
    descriptionEn: '',
  });

  const deptPartition = useMemo(
    () => partitionAssignableDepartments(data.departments || []),
    [data.departments]
  );

  const orgDeptHeadcounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of data.orgNodes) {
      counts.set(node.departmentId, (counts.get(node.departmentId) || 0) + 1);
    }
    return counts;
  }, [data.orgNodes]);

  const tieredDepartments = useMemo(
    () => groupDepartmentsByTier(data.departments || [], orgDeptHeadcounts),
    [data.departments, orgDeptHeadcounts]
  );

  const tierLabelMap = useMemo(() => {
    const map = new Map<OrgTierKey, { en: string; bn: string }>();
    for (const group of tieredDepartments) {
      map.set(group.key, { en: group.labelEn, bn: group.labelBn });
    }
    return map;
  }, [tieredDepartments]);

  const totalActiveTierDepts = useMemo(
    () => tieredDepartments.reduce((sum, g) => sum + g.items.length, 0),
    [tieredDepartments]
  );

  const supervisorTierGroups = useMemo(() => {
    const eligible = data.orgNodes.filter((n) => n.role !== 'EXTERNAL_AUDITOR');
    const byDept = new Map<string, OrgNodeSummary[]>();
    for (const node of eligible) {
      const list = byDept.get(node.departmentId) || [];
      list.push(node);
      byDept.set(node.departmentId, list);
    }
    const groups = tieredDepartments
      .map((tier) => ({
        key: tier.key,
        label: language === 'bn' ? tier.labelBn : tier.labelEn,
        nodes: tier.items.flatMap(({ dept }) => byDept.get(dept.id) || []),
      }))
      .filter((g) => g.nodes.length > 0);
    return groups;
  }, [data.orgNodes, tieredDepartments, language]);

  const [showNewSub, setShowNewSub] = useState(false);
  const [subForm, setSubForm] = useState({
    departmentId: deptPartition.assignable[0]?.id ?? '',
    code: '',
    nameEn: '',
    nameBn: '',
  });

  const [reassignTarget, setReassignTarget] = useState<OrgNodeSummary | null>(null);
  const [newSupId, setNewSupId] = useState<string>('');
  const [newDeptId, setNewDeptId] = useState<string>('');
  const [newSubDeptId, setNewSubDeptId] = useState<string>('');

  const [delegateIdInput, setDelegateIdInput] = useState<string>('');
  const [reportingChainOpen, setReportingChainOpen] = useState<boolean>(true);

  const newDeptValidation = useMemo(
    () =>
      validateDepartmentCreation({
        code: deptForm.code,
        nameEn: deptForm.nameEn,
        nameBn: deptForm.nameBn,
        descriptionEn: deptForm.descriptionEn,
      }),
    [deptForm]
  );

  const newSubParentCheck = useMemo(() => {
    const parent = data.departments.find((d) => d.id === subForm.departmentId);
    return parent ? isObsoleteOrDummyUnit(parent) : isObsoleteOrDummyUnit({ id: subForm.departmentId });
  }, [data.departments, subForm.departmentId]);

  const newSubValidation = useMemo(
    () =>
      validateDepartmentCreation({
        code: subForm.code,
        nameEn: subForm.nameEn,
        nameBn: subForm.nameBn,
      }),
    [subForm]
  );

  const reassignValidation = useMemo(() => {
    if (!reassignTarget) return { valid: true as const };
    return validateDepartmentAssignment({
      departmentId: newDeptId,
      subDepartmentId: newSubDeptId || null,
      departments: data.departments || [],
      subDepartments: data.subDepartments || [],
    });
  }, [reassignTarget, newDeptId, newSubDeptId, data.departments, data.subDepartments]);

  const reassignSubOptions = useMemo(
    () => (data.subDepartments || []).filter((sd) => sd.departmentId === newDeptId),
    [data.subDepartments, newDeptId]
  );

  const childrenMap = useMemo(() => {
    const map = new Map<string, OrgNodeSummary[]>();
    for (const node of data.orgNodes) {
      const key = node.supervisorId ?? 'ROOT';
      const list = map.get(key) ?? [];
      list.push(node);
      map.set(key, list);
    }
    return map;
  }, [data.orgNodes]);

  const deptMap = useMemo(() => new Map(data.departments.map((d) => [d.id, d])), [data.departments]);
  const subDeptMap = useMemo(() => new Map(data.subDepartments.map((s) => [s.id, s])), [data.subDepartments]);

  const searchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return new Set<string>();
    return new Set(
      data.orgNodes
        .filter(
          (n) =>
            n.nameEn.toLowerCase().includes(q) ||
            n.employeeCode.toLowerCase().includes(q) ||
            n.positionTitleEn.toLowerCase().includes(q)
        )
        .map((n) => n.id)
    );
  }, [search, data.orgNodes]);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setExpandedIds(new Set(data.orgNodes.map((n) => n.id)));
  }

  function collapseToHeads() {
    const heads = data.orgNodes.filter((n) => n.role === 'MD' || n.role === 'DIRECTOR').map((n) => n.id);
    setExpandedIds(new Set(heads));
  }

  async function handleDropOnNode(targetSupervisorId: string) {
    if (!canEdit || !draggedEmployeeId || draggedEmployeeId === targetSupervisorId) return;
    setStatusError(null);
    setBusy(true);
    try {
      await onReassignSupervisor({
        employeeId: draggedEmployeeId,
        newSupervisorId: targetSupervisorId,
      });
    } catch (err) {
      setStatusError((err as Error).message);
    } finally {
      setDraggedEmployeeId(null);
      setBusy(false);
    }
  }

  async function handleSubmitNewDept(e: React.FormEvent) {
    e.preventDefault();
    setStatusError(null);
    const check = validateDepartmentCreation({
      code: deptForm.code,
      nameEn: deptForm.nameEn,
      nameBn: deptForm.nameBn,
      descriptionEn: deptForm.descriptionEn,
    });
    if (!check.valid) {
      setStatusError(check.error || 'Cannot create an obsolete, dummy, or non-department unit.');
      return;
    }
    setBusy(true);
    try {
      await onCreateDepartment({
        code: deptForm.code,
        nameEn: deptForm.nameEn,
        nameBn: deptForm.nameBn || deptForm.nameEn,
        costCenterCode: deptForm.costCenterCode,
        annualBudgetBdt: Number(deptForm.annualBudgetBdt || 5000000),
        headEmployeeId: null,
        descriptionEn: deptForm.descriptionEn,
      });
      setShowNewDept(false);
      setDeptForm({ code: '', nameEn: '', nameBn: '', costCenterCode: 'CC-980', annualBudgetBdt: '6000000', descriptionEn: '' });
    } catch (err) {
      setStatusError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitNewSub(e: React.FormEvent) {
    e.preventDefault();
    setStatusError(null);
    const parentDept = data.departments.find((d) => d.id === subForm.departmentId);
    const parentCheck = parentDept
      ? isObsoleteOrDummyUnit(parentDept)
      : isObsoleteOrDummyUnit({ id: subForm.departmentId });
    if (parentCheck.blocked) {
      setStatusError(parentCheck.reason || 'Select a valid active parent department.');
      return;
    }
    const subCheck = validateDepartmentCreation({
      code: subForm.code,
      nameEn: subForm.nameEn,
      nameBn: subForm.nameBn,
    });
    if (!subCheck.valid) {
      setStatusError(subCheck.error || 'Invalid sub-department name or code.');
      return;
    }
    setBusy(true);
    try {
      await onCreateSubDepartment({
        departmentId: subForm.departmentId,
        code: subForm.code,
        nameEn: subForm.nameEn,
        nameBn: subForm.nameBn || subForm.nameEn,
        leadEmployeeId: null,
      });
      setShowNewSub(false);
      setSubForm({ departmentId: deptPartition.assignable[0]?.id ?? '', code: '', nameEn: '', nameBn: '' });
    } catch (err) {
      setStatusError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTarget) return;
    setStatusError(null);
    const check = validateDepartmentAssignment({
      departmentId: newDeptId,
      subDepartmentId: newSubDeptId || null,
      departments: data.departments || [],
      subDepartments: data.subDepartments || [],
    });
    if (!check.valid) {
      setStatusError(check.error || 'Cannot assign employee to an obsolete, dummy, or invalid unit.');
      return;
    }
    setBusy(true);
    try {
      await onReassignSupervisor({
        employeeId: reassignTarget.id,
        newSupervisorId: newSupId || null,
        newDepartmentId: newDeptId,
        newSubDepartmentId: newSubDeptId || null,
      });
      setReassignTarget(null);
    } catch (err) {
      setStatusError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function renderTreeBranch(node: OrgNodeSummary, depth: number): React.ReactNode {
    const children = childrenMap.get(node.id) ?? [];
    const isExpanded = expandedIds.has(node.id) || searchMatches.size > 0;
    const isSelected = selectedNode?.id === node.id;
    const isMatch = searchMatches.has(node.id);
    const dept = deptMap.get(node.departmentId);

    return (
      <div key={node.id} className={depth > 0 ? 'ml-5 pl-4 border-l border-[var(--border-subtle)]' : ''}>
        <div
          draggable={canEdit && node.role !== 'MD'}
          onDragStart={() => setDraggedEmployeeId(node.id)}
          onDragOver={(e) => {
            if (canEdit) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            handleDropOnNode(node.id);
          }}
          className={`my-1.5 p-2.5 rounded-md border transition-colors flex items-center justify-between gap-3 ${
            isSelected
              ? 'border-[var(--brand-primary)] bg-[#375F9C]/10'
              : isMatch
              ? 'border-amber-500 bg-amber-500/10'
              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {children.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} team of ${node.nameEn}`}
                className="p-1 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-6 shrink-0" />
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedNode(node);
                setDelegateIdInput(node.delegateEmployeeId ?? '');
              }}
              className="text-left min-w-0 flex items-center gap-2.5"
            >
              {(node.photoDataUrl || (node.role === 'MD' && data.siteSettings?.commanderProfile?.photoDataUrl)) && (
                <img
                  src={node.photoDataUrl || data.siteSettings?.commanderProfile?.photoDataUrl || ''}
                  alt={node.nameEn}
                  className="w-9 h-9 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0"
                />
              )}
              <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <span className="truncate">{language === 'bn' ? node.nameBn : node.nameEn}</span>
                {node.onLeave && (
                  <span className="text-xs font-normal text-amber-600 dark:text-amber-400">
                    (On Leave · Delegated)
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                <span className="font-mono">{node.employeeCode}</span>
                <span aria-hidden="true"> · </span>
                <span>{language === 'bn' ? node.positionTitleBn : node.positionTitleEn}</span>
                <span aria-hidden="true"> · </span>
                <span>{dept?.code}</span>
              </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs text-[var(--text-secondary)]">
            {children.length > 0 && (
              <span className="font-mono tabular-nums">{children.length} reports</span>
            )}
            {canEdit && node.role !== 'MD' && (
              <button
                type="button"
                onClick={() => {
                  setStatusError(null);
                  setReassignTarget(node);
                  setNewSupId(node.supervisorId ?? '');
                  setNewDeptId(node.departmentId);
                  setNewSubDeptId(node.subDepartmentId ?? '');
                }}
                aria-label={`Reassign supervisor for ${node.nameEn}`}
                className="px-2 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
              >
                Reassign
              </button>
            )}
          </div>
        </div>

        {isExpanded && children.length > 0 && (
          <div>{children.map((child) => renderTreeBranch(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  const rootNodes = childrenMap.get('ROOT') ?? [];

  // Reporting path from selectedNode up to MD
  const chainOfCommand = useMemo(() => {
    if (!selectedNode) return [];
    const byId = new Map(data.orgNodes.map((n) => [n.id, n]));
    const visited = new Set<string>();
    const chain: OrgNodeSummary[] = [];
    let cur: OrgNodeSummary | undefined = selectedNode;
    let safety = 0;
    while (cur && !visited.has(cur.id) && safety < 20) {
      visited.add(cur.id);
      chain.unshift(cur);
      cur = cur.supervisorId ? byId.get(cur.supervisorId) : undefined;
      safety++;
    }
    return chain;
  }, [selectedNode, data.orgNodes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {copy.modules['org-chart']}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {data.departments.length} Departments · {data.subDepartments.length} Sub-Departments · {data.orgNodes.length} Single-Supervisor Reporting Nodes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-elevated)]"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseToHeads}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-elevated)]"
          >
            Collapse Tree
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setShowNewDept(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Department</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewSub(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-elevated)]"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Section</span>
              </button>
            </>
          )}
        </div>
      </div>

      {statusError && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Tree */}
        <div className="lg:col-span-8 space-y-3">
          <div className="relative print:hidden">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search org chart"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tree by employee name, code, or title..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#498FCC]"
            />
          </div>

          {canEdit && (
            <div className="text-xs text-[var(--text-secondary)] print:hidden">
              Drag any employee node onto another supervisor to change reporting lines, or click Reassign.
            </div>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 p-4 max-h-[680px] overflow-y-auto no-scrollbar">
            {rootNodes.map((root) => renderTreeBranch(root, 0))}
          </div>
        </div>

        {/* Right Inspector & Department Overview */}
        <div className="lg:col-span-4 space-y-4">
          {selectedNode && (
            <div
              key={selectedNode.id}
              data-testid="org-inspector-drawer"
              className="mm-view-enter rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  {(selectedNode.photoDataUrl ||
                    (selectedNode.role === 'MD' && data.siteSettings?.commanderProfile?.photoDataUrl)) && (
                    <img
                      src={selectedNode.photoDataUrl || data.siteSettings?.commanderProfile?.photoDataUrl || ''}
                      alt={selectedNode.nameEn}
                      className="w-14 h-14 rounded-xl object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0 shadow-sm"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-[var(--brand-interactive)]">
                      {selectedNode.employeeCode} · {copy.roles[selectedNode.role]}
                    </div>
                    <h2 className="mt-1 text-base font-display font-bold text-[var(--text-primary)]">
                      {language === 'bn' ? selectedNode.nameBn : selectedNode.nameEn}
                    </h2>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {language === 'bn' ? selectedNode.positionTitleBn : selectedNode.positionTitleEn}
                    </div>
                  </div>
                </div>
                <UserCog className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
              </div>

              {canEdit && selectedNode.isVacant && selectedNode.role === 'MD' && (
                <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 space-y-2 text-xs">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">
                    Vacant Managing Director Position
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    Assign the Managing Director name to replace the placeholder top node.
                  </p>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const nameEl = form.elements.namedItem('mdName') as HTMLInputElement;
                      const emailEl = form.elements.namedItem('mdEmail') as HTMLInputElement;
                      if (!nameEl.value.trim()) return;
                      const { storageService } = await import('../services/storageService');
                      await storageService.assignMd({
                        nameEn: nameEl.value.trim(),
                        nameBn: nameEl.value.trim(),
                        email: emailEl.value.trim() || 'md@minmaxbd.net',
                      });
                      window.location.reload();
                    }}
                    className="space-y-2"
                  >
                    <input
                      name="mdName"
                      required
                      placeholder="Full Name of Managing Director"
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs"
                    />
                    <input
                      name="mdEmail"
                      type="email"
                      defaultValue="md@minmaxbd.net"
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs"
                    />
                    <button type="submit" className="w-full py-1.5 font-semibold rounded bg-[var(--brand-primary)] text-white">
                      Assign Managing Director
                    </button>
                  </form>
                </div>
              )}

              {canEdit && !selectedNode.isVacant && (
                <label className="flex items-center gap-2 pt-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedNode.showOnWebsite)}
                    onChange={async (e) => {
                      const { storageService } = await import('../services/storageService');
                      await storageService.toggleWebsiteVisibility(selectedNode.id, e.target.checked);
                      window.location.reload();
                    }}
                  />
                  <span>Show in Public Website Leadership Spotlight</span>
                </label>
              )}

              <div className="pt-3 border-t border-[var(--border-subtle)] text-xs space-y-1.5">
                <div className="text-[var(--text-secondary)]">
                  Department: <span className="text-[var(--text-primary)] font-medium">{deptMap.get(selectedNode.departmentId)?.nameEn}</span>
                </div>
                {selectedNode.subDepartmentId && (
                  <div className="text-[var(--text-secondary)]">
                    Section: <span className="text-[var(--text-primary)] font-medium">{subDeptMap.get(selectedNode.subDepartmentId)?.nameEn}</span>
                  </div>
                )}
              </div>

              {/* Reporting-Chain Drawer (Smooth Expand / Collapse) */}
              <div className="pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  data-testid="reporting-chain-toggle"
                  aria-expanded={reportingChainOpen}
                  aria-controls="org-reporting-chain-panel"
                  onClick={() => setReportingChainOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-bright)]"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <GitBranch className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {language === 'bn' ? 'রিপোর্টিং চেইন' : 'Chain of Command Path'}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-normal text-[var(--text-secondary)] shrink-0">
                      ({chainOfCommand.length})
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-4 h-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      reportingChainOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>
                <div
                  id="org-reporting-chain-panel"
                  data-testid="reporting-chain-panel"
                  aria-hidden={!reportingChainOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    reportingChainOpen
                      ? 'grid-rows-[1fr] opacity-100 mt-2'
                      : 'grid-rows-[0fr] opacity-0 mt-0 pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden">
                    <ol className="space-y-1.5 text-xs pl-1 pb-1">
                      {chainOfCommand.map((item, idx) => {
                        const nodeDept = deptMap.get(item.departmentId);
                        const nodeTierKey = nodeDept
                          ? classifyDepartmentTier(nodeDept)
                          : 'other';
                        const nodeTier = tierLabelMap.get(nodeTierKey);
                        const isBlockedDept = nodeDept
                          ? isObsoleteOrDummyUnit(nodeDept).blocked
                          : false;
                        return (
                          <li
                            key={item.id}
                            style={{
                              transitionDelay: reportingChainOpen ? `${Math.min(idx * 35, 175)}ms` : '0ms',
                            }}
                            className={`flex items-start justify-between gap-2 text-[var(--text-secondary)] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                              reportingChainOpen
                                ? 'translate-y-0 opacity-100'
                                : '-translate-y-1.5 opacity-0'
                            }`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="font-mono tabular-nums text-zinc-400 w-4 shrink-0 pt-0.5">
                                {idx + 1}.
                              </span>
                              <div className="min-w-0">
                                <div
                                  className={`truncate ${
                                    item.id === selectedNode.id
                                      ? 'font-semibold text-[var(--text-primary)]'
                                      : ''
                                  }`}
                                >
                                  {language === 'bn' ? item.nameBn || item.nameEn : item.nameEn}
                                </div>
                                <div className="text-[10px] font-mono text-zinc-400 truncate">
                                  {item.role}
                                  {nodeDept?.code ? ` · ${nodeDept.code}` : ''}
                                  {nodeTier ? ` · ${language === 'bn' ? nodeTier.bn : nodeTier.en}` : ''}
                                  {isBlockedDept ? ' · Blocked Unit' : ''}
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                    <p className="mt-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 px-2.5 py-1.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                      {language === 'bn'
                        ? 'টিম রিপোর্টিং সক্রিয় বিভাগীয় স্তর অনুযায়ী। ছুটি (HR), বিল/খরচ ও অগ্রিম (Accounts/MD) অনুমোদন রুল ইঞ্জিন দিয়ে স্বয়ংক্রিয়ভাবে রাউট হয়।'
                        : 'Line reporting follows active departmental tiers. Leave (HR), PR/expense & advances (Accounts/MD) auto-route via Approval Rules.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Delegation Control (for MD/IT Admin or self) */}
              {(canEdit || data.viewer.id === selectedNode.id) && selectedNode.role !== 'STAFF' && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Leave Delegation Control
                  </div>
                  <label className="block text-xs text-[var(--text-secondary)]">
                    Delegate approvals to:
                    <select
                      value={delegateIdInput}
                      onChange={(e) => setDelegateIdInput(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                    >
                      <option value="">Select delegate employee...</option>
                      {data.orgNodes
                        .filter((n) => n.id !== selectedNode.id && n.role !== 'EXTERNAL_AUDITOR')
                        .slice(0, 40)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.nameEn} ({n.positionTitleEn})
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onToggleLeave({
                        employeeId: selectedNode.id,
                        onLeave: !selectedNode.onLeave,
                        delegateEmployeeId: !selectedNode.onLeave ? delegateIdInput || null : null,
                      })
                    }
                    className="w-full py-1.5 px-3 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
                  >
                    {selectedNode.onLeave ? 'Mark Back On Duty (Disable Delegation)' : 'Mark On Leave & Activate Delegate'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Department Summary List (Strictly Aligned to Active Organizational Tiers) */}
          <div
            data-testid="org-active-tiers-summary"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-[var(--text-primary)]">
                <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? `সক্রিয় বিভাগীয় স্তর (${totalActiveTierDepts})`
                    : `Main Departments (${totalActiveTierDepts})`}
                </span>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                {data.subDepartments.length} {language === 'bn' ? 'সাব-বিভাগ' : 'sub-depts'}
              </span>
            </div>
            <div className="space-y-4 max-h-96 overflow-y-auto no-scrollbar text-xs">
              {tieredDepartments.map((tier) => (
                <div
                  key={tier.key}
                  data-testid={`org-tier-${tier.key}`}
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-interactive)]">
                      {language === 'bn' ? tier.labelBn : tier.labelEn}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                      {language === 'bn' ? `${tier.totalHeadcount} জন` : `${tier.totalHeadcount} staff`}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]/70">
                    {tier.items.map(({ dept: d, headcount }) => {
                      const deptStaff = data.orgNodes.filter((n) => n.departmentId === d.id);
                      const headNode = d.headEmployeeId
                        ? data.orgNodes.find((n) => n.id === d.headEmployeeId)
                        : undefined;
                      const subs = data.subDepartments.filter((s) => s.departmentId === d.id);
                      return (
                        <div key={d.id} className="py-2 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--text-primary)] truncate">
                                {language === 'bn' ? d.nameBn : d.nameEn}
                              </div>
                              <div className="text-[var(--text-secondary)] font-mono text-[11px]">
                                {d.code} · {d.costCenterCode}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {headNode
                                  ? `${language === 'bn' ? 'প্রধান:' : 'Head:'} ${language === 'bn' ? headNode.nameBn || headNode.nameEn : headNode.nameEn}`
                                  : language === 'bn'
                                    ? 'প্রধান: নির্ধারিত হয়নি'
                                    : 'Head: Unassigned'}
                              </div>
                            </div>
                            <span className="font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                              {language === 'bn' ? `${headcount} জন` : `${headcount} staff`}
                            </span>
                          </div>
                          {subs.length > 0 && (
                            <ul className="pl-3 border-l border-[var(--border-subtle)] space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                              {subs.map((sd) => {
                                const sdCount = deptStaff.filter((n) => n.subDepartmentId === sd.id).length;
                                return (
                                  <li key={sd.id} className="flex items-center justify-between gap-2">
                                    <span className="truncate">{language === 'bn' ? sd.nameBn || sd.nameEn : sd.nameEn}</span>
                                    {sdCount > 0 && (
                                      <span className="font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                                        {sdCount}
                                      </span>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {deptPartition.blocked.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                  {language === 'bn'
                    ? `${deptPartition.blocked.length}টি অব্যবহৃত/ব্লকড ইউনিট সক্রিয় স্তর থেকে বাদ দেওয়া হয়েছে।`
                    : `${deptPartition.blocked.length} obsolete/blocked unit(s) excluded from active tiers.`}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Department Modal */}
      {showNewDept && (
        <div role="dialog" aria-modal="true" aria-label="Create Department" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitNewDept} className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Add New Department</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs">
                Code
                <input
                  required
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                  placeholder="EXP"
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="text-xs">
                Cost Center
                <input
                  required
                  value={deptForm.costCenterCode}
                  onChange={(e) => setDeptForm({ ...deptForm, costCenterCode: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
            </div>
            <label className="block text-xs">
              Department Name (English)
              <input
                required
                value={deptForm.nameEn}
                onChange={(e) => setDeptForm({ ...deptForm, nameEn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
            </label>
            <label className="block text-xs">
              Department Name (Bangla)
              <input
                value={deptForm.nameBn}
                onChange={(e) => setDeptForm({ ...deptForm, nameBn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
            </label>
            {(statusError || ((deptForm.code.trim() || deptForm.nameEn.trim()) && !newDeptValidation.valid)) && (
              <div
                role="alert"
                data-testid="new-dept-validation-error"
                className="p-2.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs"
              >
                {statusError || newDeptValidation.error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setStatusError(null); setShowNewDept(false); }} className="px-4 py-2 text-xs rounded border border-[var(--border-subtle)]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !newDeptValidation.valid}
                className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Department
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Sub-Department Modal */}
      {showNewSub && (
        <div role="dialog" aria-modal="true" aria-label="Create Sub-Department" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitNewSub} className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Add Sub-Department / Section</h2>
            <label className="block text-xs">
              Parent Department
              <select
                data-testid="new-sub-dept-select"
                value={subForm.departmentId}
                onChange={(e) => setSubForm({ ...subForm, departmentId: e.target.value })}
                aria-invalid={newSubParentCheck.blocked}
                className={`mt-1 w-full px-3 py-2 text-sm rounded border bg-[var(--surface-elevated)] ${
                  newSubParentCheck.blocked ? 'border-red-500/70 text-red-600 dark:text-red-400' : 'border-[var(--border-subtle)]'
                }`}
              >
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
                      <option key={unit.id} value={unit.id} disabled>{unit.nameEn} — Blocked</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="block text-xs">
              Section Code
              <input
                required
                value={subForm.code}
                onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                placeholder="PRD-LASER"
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
            </label>
            <label className="block text-xs">
              Section Name (English)
              <input
                required
                value={subForm.nameEn}
                onChange={(e) => setSubForm({ ...subForm, nameEn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              />
            </label>
            {(statusError || newSubParentCheck.blocked || ((subForm.code.trim() || subForm.nameEn.trim()) && !newSubValidation.valid)) && (
              <div
                role="alert"
                data-testid="new-sub-validation-error"
                className="p-2.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs"
              >
                {statusError || newSubParentCheck.reason || newSubValidation.error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setStatusError(null); setShowNewSub(false); }} className="px-4 py-2 text-xs rounded border border-[var(--border-subtle)]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || newSubParentCheck.blocked || !newSubValidation.valid}
                className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Section
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reassign Supervisor Modal */}
      {reassignTarget && (
        <div role="dialog" aria-modal="true" aria-label="Reassign Supervisor" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReassign} className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Reassign Reporting Line</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Employee: <span className="font-semibold text-[var(--text-primary)]">{reassignTarget.nameEn}</span>
            </p>
            <label className="block text-xs">
              New Direct Supervisor
              <select
                value={newSupId}
                onChange={(e) => setNewSupId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                {supervisorTierGroups.map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {group.nodes
                      .filter((n) => n.id !== reassignTarget.id)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          [{deptMap.get(n.departmentId)?.code || '—'}] {n.nameEn} ({n.positionTitleEn})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              Department
              <select
                data-testid="reassign-dept-select"
                value={newDeptId}
                onChange={(e) => {
                  setNewDeptId(e.target.value);
                  setNewSubDeptId('');
                }}
                aria-invalid={Boolean(reassignValidation.departmentError)}
                className={`mt-1 w-full px-3 py-2 text-sm rounded border bg-[var(--surface-elevated)] ${
                  reassignValidation.departmentError
                    ? 'border-red-500/70 text-red-600 dark:text-red-400'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                {!newDeptId && <option value="">Select a main department...</option>}
                {newDeptId && !deptMap.has(newDeptId) && (
                  <option value={newDeptId} disabled>
                    {newDeptId} — Missing / Obsolete (Reassign Required)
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
                      <option key={unit.id} value={unit.id} disabled>{unit.nameEn} — Blocked</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="block text-xs">
              Sub-Department / Section
              <select
                data-testid="reassign-subdept-select"
                value={newSubDeptId}
                onChange={(e) => setNewSubDeptId(e.target.value)}
                aria-invalid={Boolean(reassignValidation.subDepartmentError)}
                className={`mt-1 w-full px-3 py-2 text-sm rounded border bg-[var(--surface-elevated)] ${
                  reassignValidation.subDepartmentError
                    ? 'border-red-500/70 text-red-600 dark:text-red-400'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <option value="">None / Direct Report</option>
                {newSubDeptId && !reassignSubOptions.some((sd) => sd.id === newSubDeptId) && (
                  <option value={newSubDeptId} disabled>
                    {newSubDeptId} — Invalid / Mismatched
                  </option>
                )}
                {reassignSubOptions.map((sd) => {
                  const sdCheck = isObsoleteOrDummyUnit(sd);
                  return (
                    <option key={sd.id} value={sd.id} disabled={sdCheck.blocked}>
                      {sd.nameEn}{sdCheck.blocked ? ' — Blocked' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
            {(statusError || !reassignValidation.valid) && (
              <div
                role="alert"
                data-testid="reassign-validation-error"
                className="p-2.5 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs"
              >
                {statusError || reassignValidation.error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setStatusError(null); setReassignTarget(null); }} className="px-4 py-2 text-xs rounded border border-[var(--border-subtle)]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !reassignValidation.valid}
                data-testid="confirm-reassign-btn"
                className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Update Reporting Line
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
