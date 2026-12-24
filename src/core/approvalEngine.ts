import { canActOnApprovalStep } from './rbac';
import {
  ApprovalRequest,
  ApprovalRule,
  ApprovalRuleStage,
  ApprovalStep,
  CurrencyCode,
  Department,
  Employee,
  RequestType,
} from './types';

export interface NewRequestInput {
  type: RequestType;
  title: string;
  description: string;
  requesterId: string;
  amount: number;
  currency: CurrencyCode;
  amountBdt: number;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  attachmentNames: string[];
  nowIso?: string;
}

export function selectMatchingRule(
  type: RequestType,
  amountBdt: number,
  rules: ApprovalRule[]
): ApprovalRule | undefined {
  const candidates = rules
    .filter((r) => r.active && r.requestType === type)
    .filter((r) => amountBdt >= r.minAmountBdt && (r.maxAmountBdt === null || amountBdt <= r.maxAmountBdt))
    .sort((a, b) => b.minAmountBdt - a.minAmountBdt);

  if (candidates.length > 0) return candidates[0];

  // Fallback to default rule for same type or generic supervisory rule
  return rules.find((r) => r.active && r.requestType === type) ?? rules[0];
}

function resolveStageApprover(
  stage: ApprovalRuleStage,
  requester: Employee,
  employees: Employee[],
  departments: Department[]
): { approver: Employee; delegatedFrom: Employee | null; roleLabel: string } | null {
  let candidate: Employee | undefined;
  let roleLabel = '';

  if (stage.approverType === 'DIRECT_SUPERVISOR') {
    candidate = employees.find((e) => e.id === requester.supervisorId);
    roleLabel = 'Direct Supervisor';
  } else if (stage.approverType === 'DEPT_HEAD') {
    const dept = departments.find((d) => d.id === requester.departmentId);
    candidate = employees.find((e) => e.id === dept?.headEmployeeId);
    roleLabel = `${dept?.nameEn ?? 'Department'} Head`;
  } else if (stage.approverType === 'ACCOUNTS_HEAD') {
    const dept = departments.find((d) => d.id === 'dept-accounts');
    candidate = employees.find((e) => e.id === dept?.headEmployeeId);
    roleLabel = 'Accounts & Finance Head';
  } else if (stage.approverType === 'HR_HEAD') {
    const dept = departments.find((d) => d.id === 'dept-hr');
    candidate = employees.find((e) => e.id === dept?.headEmployeeId);
    roleLabel = 'HR & Admin Head';
  } else if (stage.approverType === 'MD') {
    candidate = employees.find((e) => e.role === 'MD');
    roleLabel = 'Managing Director (MD)';
  }

  // Fallback to MD if no supervisor/head resolved, or skip if candidate IS the requester (SoD!)
  if (!candidate) {
    candidate = employees.find((e) => e.role === 'MD');
  }
  if (!candidate) return null;

  // If the requester IS that stage's approver (e.g. a Dept Head raising a claim), escalate that stage to their supervisor / MD
  if (candidate.id === requester.id) {
    const fallbackSup = employees.find((e) => e.id === requester.supervisorId) ?? employees.find((e) => e.role === 'MD');
    if (!fallbackSup || fallbackSup.id === requester.id) return null;
    candidate = fallbackSup;
    roleLabel = `${candidate.positionTitleEn} (Escalated SoD)`;
  }

  // Delegation when assigned approver is on leave
  if (candidate.onLeave && candidate.delegateEmployeeId) {
    const delegate = employees.find((e) => e.id === candidate!.delegateEmployeeId);
    if (delegate && delegate.id !== requester.id) {
      return { approver: delegate, delegatedFrom: candidate, roleLabel: `${roleLabel} (Delegated)` };
    }
  }

  return { approver: candidate, delegatedFrom: null, roleLabel };
}

export function buildApprovalSteps(
  input: NewRequestInput,
  rules: ApprovalRule[],
  employees: Employee[],
  departments: Department[]
): ApprovalStep[] {
  const requester = employees.find((e) => e.id === input.requesterId);
  if (!requester) throw new Error('Requester employee not found.');

  const now = new Date(input.nowIso ?? new Date().toISOString());
  const rule = selectMatchingRule(input.type, input.amountBdt, rules);

  const stages: ApprovalRuleStage[] = rule?.stages ?? [
    { stageOrder: 1, approverType: 'DEPT_HEAD', mode: 'sequential', slaHours: 24 },
  ];

  const resolvedSteps: ApprovalStep[] = [];
  const seenApproverPerStage = new Set<string>();

  for (const stage of stages) {
    const res = resolveStageApprover(stage, requester, employees, departments);
    if (!res) continue;

    // Avoid duplicate sequential approval by exact same person unless different stage
    const dedupeKey = `${stage.stageOrder}:${res.approver.id}`;
    if (seenApproverPerStage.has(dedupeKey)) continue;
    seenApproverPerStage.add(dedupeKey);

    const deadline = new Date(now.getTime() + stage.slaHours * 3600 * 1000).toISOString();
    resolvedSteps.push({
      id: `step-${stage.stageOrder}-${res.approver.id}`,
      stageOrder: stage.stageOrder,
      mode: stage.mode,
      roleLabel: res.roleLabel,
      assignedApproverId: res.approver.id,
      delegatedFromId: res.delegatedFrom ? res.delegatedFrom.id : null,
      status: 'waiting',
      slaDeadline: deadline,
      actedById: null,
      actedAt: null,
      comment: null,
    });
  }

  // Activate the lowest stageOrder steps
  if (resolvedSteps.length > 0) {
    const minStage = Math.min(...resolvedSteps.map((s) => s.stageOrder));
    for (const step of resolvedSteps) {
      if (step.stageOrder === minStage) {
        step.status = 'pending';
      }
    }
  }

  return resolvedSteps;
}

export function createApprovalRequest(
  input: NewRequestInput,
  existingRequests: ApprovalRequest[],
  rules: ApprovalRule[],
  employees: Employee[],
  departments: Department[]
): ApprovalRequest {
  const requester = employees.find((e) => e.id === input.requesterId);
  if (!requester) throw new Error('Requester not found.');
  if (!input.title.trim()) throw new Error('Request title is required.');

  const nowIso = input.nowIso ?? new Date().toISOString();
  const nextNum = existingRequests.length + 101;
  const steps = buildApprovalSteps(input, rules, employees, departments);
  const firstStage = steps.length > 0 ? Math.min(...steps.map((s) => s.stageOrder)) : 1;

  return {
    id: `req-${Date.now()}-${nextNum}`,
    companyId: requester.companyId || 'comp-rack',
    requestNumber: `REQ-2026-${String(nextNum).padStart(4, '0')}`,
    type: input.type,
    title: input.title.trim(),
    description: input.description.trim(),
    requesterId: requester.id,
    departmentId: requester.departmentId,
    amount: input.amount,
    currency: input.currency,
    amountBdt: input.amountBdt,
    priority: input.priority,
    status: steps.length === 0 ? 'approved' : 'pending',
    currentStageOrder: firstStage,
    steps,
    timeline: [
      {
        id: `tl-sub-${nowIso}-${nextNum}`,
        timestamp: nowIso,
        actorId: requester.id,
        actorName: requester.nameEn,
        actorRole: requester.role,
        action: 'submitted',
        comment: `Submitted ${input.type.replace('_', ' ')} request.`,
      },
    ],
    attachmentNames: input.attachmentNames,
    escalatedCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced',
  };
}

export function processApprovalAction(
  request: ApprovalRequest,
  actor: Employee,
  action: 'approve' | 'reject' | 'return' | 'comment',
  comment: string,
  allEmployees: Employee[],
  nowIso: string = new Date().toISOString()
): ApprovalRequest {
  const nextEventIdx = request.timeline.length + 1;
  if (action === 'comment') {
    if (!comment.trim()) throw new Error('Comment cannot be empty.');
    return {
      ...request,
      updatedAt: nowIso,
      timeline: [
        ...request.timeline,
        {
          id: `tl-${nextEventIdx}-${nowIso}`,
          timestamp: nowIso,
          actorId: actor.id,
          actorName: actor.nameEn,
          actorRole: actor.role,
          action: 'commented',
          comment: comment.trim(),
        },
      ],
    };
  }

  // Find active pending step for this actor (direct or delegated)
  const activeStepIndex = request.steps.findIndex((step) => {
    const check = canActOnApprovalStep(actor, request, step, allEmployees);
    return check.allowed;
  });

  if (activeStepIndex === -1) {
    // Check specific reason for better error message
    if (request.requesterId === actor.id) {
      throw new Error('Segregation of Duties violation: requester cannot approve own request.');
    }
    throw new Error('You are not authorized to act on the current pending stage.');
  }

  const targetStep = request.steps[activeStepIndex];
  const updatedSteps = request.steps.map((s) => ({ ...s }));
  const stepToUpdate = updatedSteps[activeStepIndex];

  if (action === 'reject' || action === 'return') {
    if (!comment.trim()) {
      throw new Error(`A reason comment is mandatory when ${action === 'reject' ? 'rejecting' : 'returning'} a request.`);
    }
    stepToUpdate.status = action === 'reject' ? 'rejected' : 'returned';
    stepToUpdate.actedById = actor.id;
    stepToUpdate.actedAt = nowIso;
    stepToUpdate.comment = comment.trim();

    for (const s of updatedSteps) {
      if (s.id !== stepToUpdate.id && (s.status === 'pending' || s.status === 'waiting')) {
        s.status = 'skipped';
      }
    }

    return {
      ...request,
      status: action === 'reject' ? 'rejected' : 'returned',
      updatedAt: nowIso,
      steps: updatedSteps,
      timeline: [
        ...request.timeline,
        {
          id: `tl-${nextEventIdx}-${nowIso}`,
          timestamp: nowIso,
          actorId: actor.id,
          actorName: actor.nameEn,
          actorRole: actor.role,
          action: action === 'reject' ? 'rejected' : 'returned',
          comment: comment.trim(),
        },
      ],
    };
  }

  // Approve action
  stepToUpdate.status = 'approved';
  stepToUpdate.actedById = actor.id;
  stepToUpdate.actedAt = nowIso;
  stepToUpdate.comment = comment.trim() || 'Approved';

  // Check if all steps in current stageOrder are approved (handles parallel stages!)
  const currentStageSteps = updatedSteps.filter((s) => s.stageOrder === targetStep.stageOrder);
  const currentStageComplete = currentStageSteps.every((s) => s.status === 'approved');

  let nextStatus: ApprovalRequest['status'] = request.status;
  let nextStageOrder = request.currentStageOrder;

  if (currentStageComplete) {
    const remainingStages = updatedSteps
      .filter((s) => s.stageOrder > targetStep.stageOrder && s.status === 'waiting')
      .map((s) => s.stageOrder);

    if (remainingStages.length === 0) {
      nextStatus = 'approved';
    } else {
      nextStageOrder = Math.min(...remainingStages);
      for (const s of updatedSteps) {
        if (s.stageOrder === nextStageOrder) {
          s.status = 'pending';
        }
      }
    }
  }

  return {
    ...request,
    status: nextStatus,
    currentStageOrder: nextStageOrder,
    updatedAt: nowIso,
    steps: updatedSteps,
    timeline: [
      ...request.timeline,
      {
        id: `tl-${nextEventIdx}-${nowIso}`,
        timestamp: nowIso,
        actorId: actor.id,
        actorName: actor.nameEn,
        actorRole: actor.role,
        action: 'approved',
        comment: comment.trim() || `Approved stage ${targetStep.stageOrder} (${targetStep.roleLabel}).`,
      },
    ],
  };
}

export function escalateOverdueRequests(
  requests: ApprovalRequest[],
  employees: Employee[],
  nowIso: string = new Date().toISOString()
): { updatedRequests: ApprovalRequest[]; escalatedIds: string[] } {
  const nowMs = new Date(nowIso).getTime();
  const md = employees.find((e) => e.role === 'MD');
  const escalatedIds: string[] = [];

  const updatedRequests = requests.map((req) => {
    if (req.status !== 'pending') return req;

    let changed = false;
    const newSteps = req.steps.map((step) => {
      if (step.status !== 'pending') return step;
      if (new Date(step.slaDeadline).getTime() >= nowMs) return step;

      // Escalate to current approver's supervisor, or MD
      const currentApprover = employees.find((e) => e.id === step.assignedApproverId);
      const escalationTarget =
        (currentApprover?.supervisorId
          ? employees.find((e) => e.id === currentApprover.supervisorId)
          : undefined) ?? md;

      if (!escalationTarget || escalationTarget.id === step.assignedApproverId || escalationTarget.id === req.requesterId) {
        return step;
      }

      changed = true;
      return {
        ...step,
        assignedApproverId: escalationTarget.id,
        roleLabel: `${step.roleLabel} (SLA Escalated)`,
        slaDeadline: new Date(nowMs + 24 * 3600 * 1000).toISOString(),
      };
    });

    if (!changed) return req;
    escalatedIds.push(req.id);

    return {
      ...req,
      escalatedCount: req.escalatedCount + 1,
      updatedAt: nowIso,
      steps: newSteps,
      timeline: [
        ...req.timeline,
        {
          id: `tl-esc-${Date.now()}-${req.id}`,
          timestamp: nowIso,
          actorId: 'system',
          actorName: 'SLA Escalation Engine',
          actorRole: 'IT_ADMIN' as const,
          action: 'escalated' as const,
          comment: 'SLA deadline exceeded. Auto-escalated to next authority in chain of command.',
        },
      ],
    };
  });

  return { updatedRequests, escalatedIds };
}
