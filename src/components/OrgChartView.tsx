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

  const [showNewSub, setShowNewSub] = useState(false);
  const [subForm, setSubForm] = useState({
    departmentId: data.departments[0]?.id ?? '',
    code: '',
    nameEn: '',
    nameBn: '',
  });

  const [reassignTarget, setReassignTarget] = useState<OrgNodeSummary | null>(null);
  const [newSupId, setNewSupId] = useState<string>('');
  const [newDeptId, setNewDeptId] = useState<string>('');

  const [delegateIdInput, setDelegateIdInput] = useState<string>('');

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
      setSubForm({ departmentId: data.departments[0]?.id ?? '', code: '', nameEn: '', nameBn: '' });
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
    setBusy(true);
    try {
      await onReassignSupervisor({
        employeeId: reassignTarget.id,
        newSupervisorId: newSupId || null,
        newDepartmentId: newDeptId || undefined,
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
      <div key={node.id} className={depth > 0 ? 'ml-5 pl-4 border-l border-zinc-200 dark:border-zinc-800' : ''}>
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
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {children.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} team of ${node.nameEn}`}
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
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
              className="text-left min-w-0"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <span className="truncate">{language === 'bn' ? node.nameBn : node.nameEn}</span>
                {node.onLeave && (
                  <span className="text-xs font-normal text-amber-600 dark:text-amber-400">
                    (On Leave · Delegated)
                  </span>
                )}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                <span className="font-mono">{node.employeeCode}</span>
                <span aria-hidden="true"> · </span>
                <span>{language === 'bn' ? node.positionTitleBn : node.positionTitleEn}</span>
                <span aria-hidden="true"> · </span>
                <span>{dept?.code}</span>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
            {children.length > 0 && (
              <span className="font-mono tabular-nums">{children.length} reports</span>
            )}
            {canEdit && node.role !== 'MD' && (
              <button
                type="button"
                onClick={() => {
                  setReassignTarget(node);
                  setNewSupId(node.supervisorId ?? '');
                  setNewDeptId(node.departmentId);
                }}
                aria-label={`Reassign supervisor for ${node.nameEn}`}
                className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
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
    const chain: OrgNodeSummary[] = [];
    let cur: OrgNodeSummary | undefined = selectedNode;
    let safety = 0;
    while (cur && safety < 20) {
      chain.unshift(cur);
      cur = cur.supervisorId ? byId.get(cur.supervisorId) : undefined;
      safety++;
    }
    return chain;
  }, [selectedNode, data.orgNodes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules['org-chart']}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {data.departments.length} Departments · {data.subDepartments.length} Sub-Departments · {data.orgNodes.length} Single-Supervisor Reporting Nodes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseToHeads}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800"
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
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search org chart"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tree by employee name, code, or title..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#498FCC]"
            />
          </div>

          {canEdit && (
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Drag any employee node onto another supervisor to change reporting lines, or click Reassign.
            </div>
          )}

          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 max-h-[680px] overflow-y-auto">
            {rootNodes.map((root) => renderTreeBranch(root, 0))}
          </div>
        </div>

        {/* Right Inspector & Department Overview */}
        <div className="lg:col-span-4 space-y-4">
          {selectedNode && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-[var(--brand-interactive)]">
                    {selectedNode.employeeCode} · {copy.roles[selectedNode.role]}
                  </div>
                  <h2 className="mt-1 text-base font-display font-bold text-zinc-900 dark:text-zinc-50">
                    {language === 'bn' ? selectedNode.nameBn : selectedNode.nameEn}
                  </h2>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {language === 'bn' ? selectedNode.positionTitleBn : selectedNode.positionTitleEn}
                  </div>
                </div>
                <UserCog className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
              </div>

              {canEdit && selectedNode.isVacant && selectedNode.role === 'MD' && (
                <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 space-y-2 text-xs">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">
                    Vacant Managing Director Position
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-300">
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
                      className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
                    />
                    <input
                      name="mdEmail"
                      type="email"
                      defaultValue="md@minmaxbd.net"
                      className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
                    />
                    <button type="submit" className="w-full py-1.5 font-semibold rounded bg-[var(--brand-primary)] text-white">
                      Assign Managing Director
                    </button>
                  </form>
                </div>
              )}

              {canEdit && !selectedNode.isVacant && (
                <label className="flex items-center gap-2 pt-2 text-xs text-zinc-700 dark:text-zinc-300">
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

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs space-y-1.5">
                <div className="text-zinc-500 dark:text-zinc-400">
                  Department: <span className="text-zinc-900 dark:text-zinc-100 font-medium">{deptMap.get(selectedNode.departmentId)?.nameEn}</span>
                </div>
                {selectedNode.subDepartmentId && (
                  <div className="text-zinc-500 dark:text-zinc-400">
                    Section: <span className="text-zinc-900 dark:text-zinc-100 font-medium">{subDeptMap.get(selectedNode.subDepartmentId)?.nameEn}</span>
                  </div>
                )}
              </div>

              {/* Chain of Command Path */}
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>Chain of Command Path</span>
                </div>
                <ol className="space-y-1.5 text-xs">
                  {chainOfCommand.map((item, idx) => (
                    <li key={item.id} className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                      <span className="font-mono text-zinc-400">{idx + 1}.</span>
                      <span className={item.id === selectedNode.id ? 'font-semibold text-zinc-900 dark:text-zinc-100' : ''}>
                        {item.nameEn}
                      </span>
                      <span className="text-zinc-400">({item.role})</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Delegation Control (for MD/IT Admin or self) */}
              {(canEdit || data.viewer.id === selectedNode.id) && selectedNode.role !== 'STAFF' && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Leave Delegation Control
                  </div>
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                    Delegate approvals to:
                    <select
                      value={delegateIdInput}
                      onChange={(e) => setDelegateIdInput(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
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
                    className="w-full py-1.5 px-3 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    {selectedNode.onLeave ? 'Mark Back On Duty (Disable Delegation)' : 'Mark On Leave & Activate Delegate'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Department Summary List */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-zinc-50 mb-3">
              <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Departments ({data.departments.length})</span>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-64 overflow-y-auto text-xs">
              {data.departments.map((d) => {
                const count = data.orgNodes.filter((n) => n.departmentId === d.id).length;
                return (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {language === 'bn' ? d.nameBn : d.nameEn}
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-400 font-mono">
                        {d.code} · {d.costCenterCode}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300 shrink-0">
                      {count} staff
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Add Department Modal */}
      {showNewDept && (
        <div role="dialog" aria-modal="true" aria-label="Create Department" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitNewDept} className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Add New Department</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs">
                Code
                <input
                  required
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                  placeholder="EXP"
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </label>
              <label className="text-xs">
                Cost Center
                <input
                  required
                  value={deptForm.costCenterCode}
                  onChange={(e) => setDeptForm({ ...deptForm, costCenterCode: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </label>
            </div>
            <label className="block text-xs">
              Department Name (English)
              <input
                required
                value={deptForm.nameEn}
                onChange={(e) => setDeptForm({ ...deptForm, nameEn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>
            <label className="block text-xs">
              Department Name (Bangla)
              <input
                value={deptForm.nameBn}
                onChange={(e) => setDeptForm({ ...deptForm, nameBn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewDept(false)} className="px-4 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save Department
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Sub-Department Modal */}
      {showNewSub && (
        <div role="dialog" aria-modal="true" aria-label="Create Sub-Department" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitNewSub} className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Add Sub-Department / Section</h2>
            <label className="block text-xs">
              Parent Department
              <select
                value={subForm.departmentId}
                onChange={(e) => setSubForm({ ...subForm, departmentId: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.nameEn}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              Section Code
              <input
                required
                value={subForm.code}
                onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                placeholder="PRD-LASER"
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>
            <label className="block text-xs">
              Section Name (English)
              <input
                required
                value={subForm.nameEn}
                onChange={(e) => setSubForm({ ...subForm, nameEn: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewSub(false)} className="px-4 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save Section
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reassign Supervisor Modal */}
      {reassignTarget && (
        <div role="dialog" aria-modal="true" aria-label="Reassign Supervisor" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReassign} className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <h2 className="text-base font-display font-bold">Reassign Reporting Line</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Employee: <span className="font-semibold text-zinc-900 dark:text-zinc-100">{reassignTarget.nameEn}</span>
            </p>
            <label className="block text-xs">
              New Direct Supervisor
              <select
                value={newSupId}
                onChange={(e) => setNewSupId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                {data.orgNodes
                  .filter((n) => n.id !== reassignTarget.id && n.role !== 'EXTERNAL_AUDITOR')
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.nameEn} ({n.positionTitleEn})
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-xs">
              Department
              <select
                value={newDeptId}
                onChange={(e) => setNewDeptId(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.nameEn}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReassignTarget(null)} className="px-4 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white">
                Update Reporting Line
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
