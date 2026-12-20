import { ApprovalRequest, Department, Employee } from './types';

/**
 * Single master switch for the Command & Routing Monitor (testing audit trail).
 * Flip to `false` (or delete this file + CommandMonitorView.tsx) once testing is complete.
 */
export const ENABLE_COMMAND_MONITOR = true;

export const MONITOR_TARGET_COMPANY_ID = 'minmax-rack-industry';
const MONITOR_STORAGE_KEY = 'minmax_command_monitor_v1';
const MONITOR_EVENT_NAME = 'minmax-command-monitor-updated';
const MAX_MONITOR_ENTRIES = 200;

export type CommandMonitorModule =
  | 'Tender Submissions'
  | 'Special Discounts'
  | 'Client Credit Terms'
  | 'Urgent Operational & HR'
  | 'Finance & Accounts'
  | 'CMS Actions'
  | 'Requests & Approvals'
  | 'Antigravity & Policy Engine';

export type CommandMonitorStatus = 'Pending' | 'Approved' | 'Rejected' | 'Failed';

export interface CommandFlowEntry {
  id: string;
  timestamp: string;
  companyId: string;
  sourceCompanyId?: string;
  module: CommandMonitorModule;
  command: string;
  referenceNo?: string;
  initiatedBy: string;
  routedTo: string;
  approvedBy: string;
  actionTaken: string;
  nextUser: string;
  status: CommandMonitorStatus;
  progressPct: number;
  statusLabel: string;
  reason: string;
  correlationId?: string;
  version?: string;
  actorRole?: string;
  actorId?: string;
  rdrId?: string;
  oldStatus?: string;
  newStatus?: string;
  keyVersion?: string;
  history: string[];
}

export interface LogCommandFlowInput {
  companyId?: string | null;
  module: CommandMonitorModule;
  command: string;
  referenceNo?: string;
  initiatedBy: string;
  routedTo: string;
  approvedBy?: string;
  actionTaken: string;
  nextUser: string;
  status: CommandMonitorStatus;
  progressPct?: number;
  reason?: string;
  correlationId?: string;
  version?: string;
  actorRole?: string;
  actorId?: string;
  rdrId?: string;
  oldStatus?: string;
  newStatus?: string;
  keyVersion?: string;
  history?: string[];
  timestamp?: string;
}

export function isMinMaxRackCompany(companyId?: string | null): boolean {
  const norm = String(companyId || '').trim().toLowerCase();
  return (
    norm === 'minmax-rack-industry' ||
    norm === 'comp-rack' ||
    norm === 'mmri' ||
    norm === 'mmr'
  );
}

export function formatMonitorStatusLabel(
  status: CommandMonitorStatus,
  progressPct: number,
  reason?: string
): string {
  const clamped = Math.max(0, Math.min(100, Math.round(progressPct)));
  if (status === 'Approved') {
    return 'Done';
  }
  if (status === 'Failed' || status === 'Rejected') {
    const cleanReason = String(reason || '').trim();
    return cleanReason ? `Failed + Reason: ${cleanReason}` : 'Failed + Reason: Returned / Rejected';
  }
  return `Progress ${clamped}%`;
}

let inMemoryFallbackLogs: CommandFlowEntry[] = [];

function readRawMonitorStorage(): CommandFlowEntry[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(MONITOR_STORAGE_KEY);
      if (!raw) return inMemoryFallbackLogs;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore storage errors so ERP operations never break
  }
  return inMemoryFallbackLogs;
}

function writeRawMonitorStorage(entries: CommandFlowEntry[]): void {
  const trimmed = entries.slice(0, MAX_MONITOR_ENTRIES);
  inMemoryFallbackLogs = trimmed;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MONITOR_STORAGE_KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent(MONITOR_EVENT_NAME));
    }
  } catch {
    // non-blocking by design
  }
}

export function getCommandMonitorUpdateEventName(): string {
  return MONITOR_EVENT_NAME;
}

export function clearCommandMonitorLogs(): void {
  inMemoryFallbackLogs = [];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(MONITOR_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(MONITOR_EVENT_NAME));
    }
  } catch {
    // ignore
  }
}

/**
 * Safe, non-blocking logger for user commands, approval routing, and next-user handoffs.
 * Never throws and immediately no-ops if ENABLE_COMMAND_MONITOR is false.
 */
export function logCommandFlow(input: LogCommandFlowInput): CommandFlowEntry | null {
  if (!ENABLE_COMMAND_MONITOR) return null;
  try {
    if (input.companyId && !isMinMaxRackCompany(input.companyId)) {
      return null;
    }

    const timestamp = input.timestamp || new Date().toISOString();
    const defaultProgress =
      input.status === 'Approved'
        ? 100
        : input.status === 'Rejected' || input.status === 'Failed'
        ? 100
        : 50;
    const progressPct = input.progressPct ?? defaultProgress;
    const reason = String(input.reason || '').trim();
    const approvedBy = String(input.approvedBy || (input.status === 'Pending' ? 'Awaiting Action' : 'System')).trim();

    const stepSummary = `${input.initiatedBy} -> ${input.routedTo} -> ${approvedBy} (${input.actionTaken}) -> ${input.nextUser}`;
    const entry: CommandFlowEntry = {
      id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      companyId: MONITOR_TARGET_COMPANY_ID,
      sourceCompanyId: input.companyId || 'comp-rack',
      module: input.module,
      command: input.command.trim(),
      referenceNo: input.referenceNo,
      initiatedBy: input.initiatedBy.trim(),
      routedTo: input.routedTo.trim(),
      approvedBy,
      actionTaken: input.actionTaken.trim(),
      nextUser: input.nextUser.trim(),
      status: input.status,
      progressPct,
      statusLabel: formatMonitorStatusLabel(input.status, progressPct, reason),
      reason: reason || (input.status === 'Pending' ? 'Awaiting next approver action' : 'Processed cleanly'),
      correlationId: input.correlationId,
      version: input.version,
      actorRole: input.actorRole,
      actorId: input.actorId,
      rdrId: input.rdrId,
      oldStatus: input.oldStatus,
      newStatus: input.newStatus,
      keyVersion: input.keyVersion,
      history: input.history && input.history.length > 0 ? input.history : [stepSummary],
    };

    const existing = readRawMonitorStorage();
    writeRawMonitorStorage([entry, ...existing]);
    return entry;
  } catch {
    return null;
  }
}

export function inferCommandModuleFromRequest(
  req: Pick<ApprovalRequest, 'type' | 'title' | 'description' | 'priority'>
): CommandMonitorModule {
  const text = `${req.title} ${req.description}`.toLowerCase();
  if (/tender|bid|rfq|proposal/.test(text)) return 'Tender Submissions';
  if (/discount|rebate|price\s*waiver/.test(text)) return 'Special Discounts';
  if (/credit|overdue\s*limit|payment\s*term|receivable/.test(text)) return 'Client Credit Terms';
  if (req.priority === 'urgent' || req.type === 'leave' || req.type === 'overtime' || req.type === 'transfer') {
    return 'Urgent Operational & HR';
  }
  if (req.type === 'purchase_requisition' || req.type === 'expense_claim' || req.type === 'advance') {
    return 'Finance & Accounts';
  }
  return 'Requests & Approvals';
}

function formatPersonLabel(emp?: Pick<Employee, 'nameEn' | 'role' | 'positionTitleEn'> | null, fallback = 'Unassigned'): string {
  if (!emp) return fallback;
  return `${emp.nameEn} (${emp.role})`;
}

export function buildApprovalRequestFlowEntry(
  req: ApprovalRequest,
  employees: Pick<Employee, 'id' | 'nameEn' | 'role' | 'positionTitleEn'>[],
  departments: Pick<Department, 'id' | 'nameEn'>[]
): CommandFlowEntry {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const deptMap = new Map(departments.map((d) => [d.id, d]));

  const requester = empMap.get(req.requesterId);
  const initiatedBy = formatPersonLabel(requester, req.requesterId);

  const pendingStep = req.steps.find((s) => s.status === 'pending');
  const lastActedStep = [...req.steps]
    .reverse()
    .find((s) => s.status === 'approved' || s.status === 'rejected' || s.status === 'returned');
  const lastEvent = req.timeline[req.timeline.length - 1];

  const currentApprover = pendingStep ? empMap.get(pendingStep.assignedApproverId) : undefined;
  const lastActor = lastActedStep?.actedById ? empMap.get(lastActedStep.actedById) : undefined;

  let routedTo = pendingStep
    ? `${pendingStep.roleLabel}: ${formatPersonLabel(currentApprover, pendingStep.assignedApproverId)}`
    : `${deptMap.get(req.departmentId)?.nameEn || 'Department'} Queue`;

  let status: CommandMonitorStatus = 'Pending';
  let progressPct = 25;
  let approvedBy = lastActor ? formatPersonLabel(lastActor) : 'Awaiting Approval';
  let actionTaken = 'Submitted';
  let nextUser = pendingStep
    ? formatPersonLabel(currentApprover, pendingStep.roleLabel)
    : 'Completed';
  let reason = lastEvent?.comment || 'In approval queue';

  if (req.steps.length > 0) {
    const doneSteps = req.steps.filter((s) => s.status === 'approved').length;
    progressPct = Math.round((doneSteps / req.steps.length) * 100);
    if (req.status === 'pending' && progressPct === 0) progressPct = 25;
  }

  if (req.status === 'approved') {
    status = 'Approved';
    progressPct = 100;
    actionTaken = 'Final Approval Granted';
    routedTo = lastActedStep?.roleLabel || routedTo;
    nextUser = 'Completed · Ready for Execution';
  } else if (req.status === 'rejected' || req.status === 'returned') {
    status = 'Rejected';
    progressPct = 100;
    actionTaken = req.status === 'rejected' ? 'Rejected' : 'Returned for Revision';
    routedTo = lastActedStep?.roleLabel || routedTo;
    nextUser = `Returned to ${initiatedBy}`;
    reason = lastActedStep?.comment || lastEvent?.comment || 'Returned by approver';
  } else if (lastActedStep?.status === 'approved' && pendingStep) {
    actionTaken = `Stage ${lastActedStep.stageOrder} Approved -> Forwarded`;
    nextUser = formatPersonLabel(currentApprover, pendingStep.roleLabel);
  }

  const history = req.timeline.map(
    (ev) => `${ev.timestamp.slice(0, 16).replace('T', ' ')} · ${ev.actorName} (${ev.actorRole}) [${ev.action}]: ${ev.comment}`
  );

  return {
    id: `req-flow-${req.id}`,
    timestamp: req.updatedAt || req.createdAt,
    companyId: MONITOR_TARGET_COMPANY_ID,
    sourceCompanyId: req.companyId,
    module: inferCommandModuleFromRequest(req),
    command: req.title,
    referenceNo: req.requestNumber,
    initiatedBy,
    routedTo,
    approvedBy,
    actionTaken,
    nextUser,
    status,
    progressPct,
    statusLabel: formatMonitorStatusLabel(status, progressPct, reason),
    reason,
    history,
  };
}

export function buildBaselineTestWorkflowEntries(): CommandFlowEntry[] {
  const baseTs = '2026-12-10T09:00:00.000Z';
  return [
    {
      id: 'seed-cmd-tender',
      timestamp: baseTs,
      companyId: MONITOR_TARGET_COMPANY_ID,
      sourceCompanyId: 'comp-rack',
      module: 'Tender Submissions',
      command: 'Submit Heavy-Duty Pallet Rack Tender · Chattogram Cold Depot (BDT 4.25M)',
      referenceNo: 'TND-MMRI-2026-14',
      initiatedBy: 'Sales & Marketing Head (DEPT_HEAD)',
      routedTo: 'Accounts & Finance Head (CC-100)',
      approvedBy: 'Head of Accounts (DEPT_HEAD)',
      actionTaken: 'Financial Margin Verified -> Forwarded',
      nextUser: 'Ruhul Amin Shoayeb (MD)',
      status: 'Pending',
      progressPct: 65,
      statusLabel: 'Progress 65%',
      reason: 'EMD security bank guarantee verified; awaiting final MD tender sign-off.',
      history: [
        'Sales & Marketing Head initiated Tender Package TND-MMRI-2026-14',
        'Accounts & Finance Head approved commercial margin -> Routed to Managing Director',
      ],
    },
    {
      id: 'seed-cmd-discount',
      timestamp: '2026-12-10T08:30:00.000Z',
      companyId: MONITOR_TARGET_COMPANY_ID,
      sourceCompanyId: 'comp-rack',
      module: 'Special Discounts',
      command: 'Approve 7.5% Volume Discount on 320 Selective Rack Bays',
      referenceNo: 'DISC-MMRI-2026-09',
      initiatedBy: 'Sales & Marketing Head (DEPT_HEAD)',
      routedTo: 'Managing Director (MD)',
      approvedBy: 'Ruhul Amin Shoayeb (MD)',
      actionTaken: 'Approved with Gross Margin Guard',
      nextUser: 'Accounts & Billing Desk (Closed)',
      status: 'Approved',
      progressPct: 100,
      statusLabel: 'Done',
      reason: 'Approved above 22% net floor; synced with Sales Quotation Desk.',
      history: [
        'Sales & Marketing Head requested 7.5% special volume discount',
        'Ruhul Amin Shoayeb (MD) approved -> Handed off to Accounts & Billing Desk',
      ],
    },
    {
      id: 'seed-cmd-credit',
      timestamp: '2026-12-10T08:10:00.000Z',
      companyId: MONITOR_TARGET_COMPANY_ID,
      sourceCompanyId: 'comp-rack',
      module: 'Client Credit Terms',
      command: 'Extend 45-Day Post-Delivery Credit Limit to BDT 1.8M',
      referenceNo: 'CRD-MMRI-2026-03',
      initiatedBy: 'Sales Executive (STAFF)',
      routedTo: 'Accounts & Finance Head (DEPT_HEAD)',
      approvedBy: 'Accounts & Finance Head (DEPT_HEAD)',
      actionTaken: 'Rejected & Returned',
      nextUser: 'Returned to Sales Executive (STAFF)',
      status: 'Rejected',
      progressPct: 100,
      statusLabel: 'Failed + Reason: Prior invoice QT-2026-0911 overdue > 30 days without PDC.',
      reason: 'Prior invoice QT-2026-0911 overdue > 30 days without PDC.',
      history: [
        'Sales Executive submitted 45-day credit override request',
        'Accounts & Finance Head rejected & bounced back to Sales Executive with PDC requirement',
      ],
    },
    {
      id: 'seed-cmd-hr-urgent',
      timestamp: '2026-12-10T07:50:00.000Z',
      companyId: MONITOR_TARGET_COMPANY_ID,
      sourceCompanyId: 'comp-rack',
      module: 'Urgent Operational & HR',
      command: 'Urgent Gazipur Dispatch Shift Overtime & Crane Gate Pass',
      referenceNo: 'OPS-MMRI-2026-52',
      initiatedBy: 'Gazipur Production Lead (SECTION_LEAD)',
      routedTo: 'Head of HR & Admin (DEPT_HEAD)',
      approvedBy: 'Head of HR & Admin (DEPT_HEAD)',
      actionTaken: 'Approved Urgent Dispatch',
      nextUser: 'Logistics & Dispatch Gate (Closed)',
      status: 'Approved',
      progressPct: 100,
      statusLabel: 'Done',
      reason: 'Approved under urgent delivery SLA via Head of HR & Admin.',
      history: [
        'Production Lead flagged urgent overnight truck dispatch gate pass',
        'Head of HR & Admin approved overtime & security gate pass -> Released to Logistics Gate',
      ],
    },
  ];
}

export function loadCombinedCommandFlows(
  requests: ApprovalRequest[] = [],
  employees: Pick<Employee, 'id' | 'nameEn' | 'role' | 'positionTitleEn'>[] = [],
  departments: Pick<Department, 'id' | 'nameEn'>[] = []
): CommandFlowEntry[] {
  if (!ENABLE_COMMAND_MONITOR) return [];
  const stored = readRawMonitorStorage().filter((e) => isMinMaxRackCompany(e.companyId));
  const storedRefs = new Set(
    stored
      .map((e) => String(e.referenceNo || '').trim())
      .filter(Boolean)
  );
  const requestDerived = requests
    .filter((r) => isMinMaxRackCompany(r.companyId))
    .map((r) => buildApprovalRequestFlowEntry(r, employees, departments))
    .filter((entry) => !entry.referenceNo || !storedRefs.has(entry.referenceNo.trim()));

  const coveredRefs = new Set<string>([
    ...storedRefs,
    ...requestDerived
      .map((e) => String(e.referenceNo || '').trim())
      .filter(Boolean),
  ]);
  const baseline = buildBaselineTestWorkflowEntries().filter(
    (entry) => !entry.referenceNo || !coveredRefs.has(entry.referenceNo.trim())
  );

  const seenIds = new Set<string>();
  const combined: CommandFlowEntry[] = [];
  for (const item of [...stored, ...requestDerived, ...baseline]) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combined.push(item);
  }
  return combined.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
}

export function filterCommandFlows(
  entries: CommandFlowEntry[],
  filters: {
    userQuery?: string;
    selectedUser?: string;
    module?: 'All' | CommandMonitorModule;
    status?: 'All' | CommandMonitorStatus;
  }
): CommandFlowEntry[] {
  const q = String(filters.userQuery || '').trim().toLowerCase();
  const selUser = String(filters.selectedUser || '').trim();
  const mod = filters.module || 'All';
  const status = filters.status || 'All';

  return entries.filter((item) => {
    if (mod !== 'All' && item.module !== mod) return false;
    if (status !== 'All' && item.status !== status) return false;
    if (selUser && selUser !== 'All') {
      const participants = `${item.initiatedBy} | ${item.routedTo} | ${item.approvedBy} | ${item.nextUser}`;
      if (!participants.includes(selUser)) return false;
    }
    if (q) {
      const hay = `${item.command} ${item.referenceNo || ''} ${item.initiatedBy} ${item.routedTo} ${item.approvedBy} ${item.nextUser} ${item.reason}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
