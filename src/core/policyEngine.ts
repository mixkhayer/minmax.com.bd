import {
  AntigravityAiDraftCallbackPayload,
  DraftBriefInput,
  RdrActorRole,
  SanitizedAiDraftView,
  StepUpAuthMethod,
  sanitizeAiDraftForRole,
} from './antigravityBridge';

export const MAX_FREE_REVISIONS = 3;

export type RdrWorkflowState =
  | 'DRAFT_BRIEF'
  | 'AI_DRAFT_READY'
  | 'INTERNAL_REVIEW'
  | 'CLIENT_REVIEW'
  | 'REVISION_REQUESTED'
  | 'REVISION_LIMIT_REACHED'
  | 'MD_OVERRIDE_REQUIRED'
  | 'FROZEN_FOR_PRODUCTION';

export const RDR_STATE_SEQUENCE: RdrWorkflowState[] = [
  'DRAFT_BRIEF',
  'AI_DRAFT_READY',
  'INTERNAL_REVIEW',
  'CLIENT_REVIEW',
  'REVISION_REQUESTED',
  'REVISION_LIMIT_REACHED',
  'MD_OVERRIDE_REQUIRED',
  'FROZEN_FOR_PRODUCTION',
];

export interface RdrRevisionRecord {
  versionNumber: number;
  versionLabel: string;
  hasBomEstimate: boolean;
  bomAttached: boolean;
  aiAssisted: boolean;
  summary: string;
  changeNotes: string;
  requestedBy: string;
  requestedByRole: RdrActorRole;
  createdAtIso: string;
}

export interface RdrChangeOrder {
  id: string;
  linkedRdrId: string;
  type: 'PAID_CHANGE_ORDER' | 'MD_FREE_OVERRIDE' | 'POST_FREEZE_CHANGE_ORDER';
  approvedBy: string;
  approvedByRole: RdrActorRole;
  stepUpMethod: StepUpAuthMethod;
  reason: string;
  additionalFeeBdt: number;
  createdAtIso: string;
}

export interface RdrPolicyAuditEvent {
  id: string;
  actorId: string;
  role: RdrActorRole;
  rdrId: string;
  correlationId: string;
  version: string;
  oldStatus: RdrWorkflowState | null;
  newStatus: RdrWorkflowState;
  keyVersion: string;
  event: string;
  reason: string;
  timestamp: string;
}

export interface RdrWorkflowRecord {
  id: string;
  rdrCode: string;
  companyId: string;
  correlationId: string;
  state: RdrWorkflowState;
  revisionCount: number;
  maxFreeRevisions: number;
  hasBomEstimate: boolean;
  bomVerified: boolean;
  brief: DraftBriefInput;
  aiDraft: AntigravityAiDraftCallbackPayload | null;
  revisions: RdrRevisionRecord[];
  changeOrders: RdrChangeOrder[];
  factoryJobCardUnlocked: boolean;
  auditEvents: RdrPolicyAuditEvent[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface SanitizedRdrWorkflowView extends Omit<RdrWorkflowRecord, 'aiDraft'> {
  aiDraft: SanitizedAiDraftView | null;
}

export type PolicyBlockCode =
  | 'INVALID_STATE'
  | 'BOM_REQUIRED'
  | 'REVISION_LIMIT_EXCEEDED'
  | 'MD_ROLE_REQUIRED'
  | 'STEP_UP_REQUIRED'
  | 'NOT_FROZEN'
  | 'FROZEN_IMMUTABLE'
  | 'VALIDATION_ERROR';

export interface PolicyTransitionResult {
  ok: boolean;
  record: RdrWorkflowRecord;
  blockedCode?: PolicyBlockCode;
  reason?: string;
}

function appendAudit(
  record: RdrWorkflowRecord,
  params: {
    event: string;
    oldStatus: RdrWorkflowState | null;
    newStatus: RdrWorkflowState;
    actorId: string;
    role: RdrActorRole;
    version: string;
    reason: string;
    keyVersion?: string;
    timestamp?: string;
  }
): RdrPolicyAuditEvent[] {
  const entry: RdrPolicyAuditEvent = {
    id: `pol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: params.actorId,
    role: params.role,
    rdrId: record.rdrCode,
    correlationId: record.correlationId,
    version: params.version,
    oldStatus: params.oldStatus,
    newStatus: params.newStatus,
    keyVersion: params.keyVersion || 'erp-internal-current',
    event: params.event,
    reason: params.reason,
    timestamp: params.timestamp || new Date().toISOString(),
  };
  return [entry, ...record.auditEvents];
}

export function createDraftBriefRecord(
  brief: DraftBriefInput,
  nowIso = new Date().toISOString()
): RdrWorkflowRecord {
  const rdrCode = brief.rdrId.startsWith('RDR-') ? brief.rdrId : `RDR-${brief.rdrId}`;
  const base: RdrWorkflowRecord = {
    id: brief.rdrId,
    rdrCode,
    companyId: brief.companyId,
    correlationId: brief.correlationId,
    state: 'DRAFT_BRIEF',
    revisionCount: 0,
    maxFreeRevisions: MAX_FREE_REVISIONS,
    hasBomEstimate: false,
    bomVerified: false,
    brief,
    aiDraft: null,
    revisions: [],
    changeOrders: [],
    factoryJobCardUnlocked: false,
    auditEvents: [],
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  return {
    ...base,
    auditEvents: appendAudit(base, {
      event: 'DRAFT_BRIEF_SUBMITTED',
      oldStatus: null,
      newStatus: 'DRAFT_BRIEF',
      actorId: brief.submittedBy,
      role: brief.submittedByRole,
      version: `${rdrCode}-brief`,
      reason: `Marketing submitted rack design brief for ${brief.clientName}.`,
      timestamp: nowIso,
    }),
  };
}

export function applyAiDraftReady(
  record: RdrWorkflowRecord,
  callback: AntigravityAiDraftCallbackPayload,
  nowIso = new Date().toISOString(),
  keyVersion = 'ag-key-current'
): PolicyTransitionResult {
  if (record.state !== 'DRAFT_BRIEF') {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `Cannot attach AI Draft when workflow state is ${record.state} (expected DRAFT_BRIEF).`,
    };
  }
  const safeCallback: AntigravityAiDraftCallbackPayload = {
    ...callback,
    autoApproved: false,
    autoFrozen: false,
  };
  const next: RdrWorkflowRecord = {
    ...record,
    state: 'AI_DRAFT_READY',
    aiDraft: safeCallback,
    factoryJobCardUnlocked: false,
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'AI_DRAFT_READY',
      oldStatus: record.state,
      newStatus: 'AI_DRAFT_READY',
      actorId: 'Antigravity Engine',
      role: 'ANTIGRAVITY_ENGINE',
      version: safeCallback.version,
      keyVersion,
      reason: 'AI Draft proposal notes, internal BOM estimate, and client-safe summary ready for internal Design review.',
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function startInternalReview(
  record: RdrWorkflowRecord,
  actor: string,
  actorRole: RdrActorRole,
  nowIso = new Date().toISOString()
): PolicyTransitionResult {
  if (
    record.state !== 'AI_DRAFT_READY' &&
    record.state !== 'REVISION_REQUESTED' &&
    record.state !== 'CLIENT_REVIEW'
  ) {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `Internal review can start from AI_DRAFT_READY, REVISION_REQUESTED, or CLIENT_REVIEW (current: ${record.state}).`,
    };
  }
  const versionLabel = `${record.rdrCode}-v${Math.max(1, record.revisions.length || 1)}`;
  const next: RdrWorkflowRecord = {
    ...record,
    state: 'INTERNAL_REVIEW',
    factoryJobCardUnlocked: false,
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'INTERNAL_REVIEW_STARTED',
      oldStatus: record.state,
      newStatus: 'INTERNAL_REVIEW',
      actorId: actor,
      role: actorRole,
      version: versionLabel,
      reason: 'Design team opened draft for engineering verification and BOM checks.',
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function uploadDesignVersionAndShareToClient(
  record: RdrWorkflowRecord,
  input: {
    actor: string;
    actorRole: RdrActorRole;
    bomAttached: boolean;
    hasBomEstimate?: boolean;
    summary: string;
    changeNotes?: string;
    nowIso?: string;
  }
): PolicyTransitionResult {
  const nowIso = input.nowIso || new Date().toISOString();
  if (record.state === 'FROZEN_FOR_PRODUCTION') {
    return {
      ok: false,
      record,
      blockedCode: 'FROZEN_IMMUTABLE',
      reason: 'Design is frozen for production. Create a linked Change Order instead of editing in place.',
    };
  }
  if (
    record.state !== 'INTERNAL_REVIEW' &&
    record.state !== 'AI_DRAFT_READY' &&
    record.state !== 'REVISION_REQUESTED'
  ) {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `Design upload requires INTERNAL_REVIEW, REVISION_REQUESTED, or AI_DRAFT_READY state (current: ${record.state}).`,
    };
  }
  const hasBom = input.hasBomEstimate !== undefined ? input.hasBomEstimate && input.bomAttached : input.bomAttached;
  if (!hasBom) {
    return {
      ok: false,
      record,
      blockedCode: 'BOM_REQUIRED',
      reason: 'Blocked: hasBomEstimate === false. BOM verification is mandatory before moving to CLIENT_REVIEW.',
    };
  }

  const nextVersionNumber = record.revisions.length + 1;
  const versionLabel = `${record.rdrCode}-v${nextVersionNumber}`;
  const newRevision: RdrRevisionRecord = {
    versionNumber: nextVersionNumber,
    versionLabel,
    hasBomEstimate: true,
    bomAttached: true,
    aiAssisted: Boolean(record.aiDraft),
    summary: input.summary.trim() || `Verified engineering layout ${versionLabel}`,
    changeNotes: input.changeNotes?.trim() || 'Initial BOM-verified release from Design Team.',
    requestedBy: input.actor,
    requestedByRole: input.actorRole,
    createdAtIso: nowIso,
  };

  const next: RdrWorkflowRecord = {
    ...record,
    state: 'CLIENT_REVIEW',
    hasBomEstimate: true,
    bomVerified: true,
    revisions: [...record.revisions, newRevision],
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'SHARED_TO_CLIENT_REVIEW',
      oldStatus: record.state,
      newStatus: 'CLIENT_REVIEW',
      actorId: input.actor,
      role: input.actorRole,
      version: versionLabel,
      reason: `Uploaded ${versionLabel} with verified BOM estimate and shared client-safe summary.`,
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

/**
 * Enforces MAX_FREE_REVISIONS = 3.
 * Revisions 1, 2, and 3 transition CLIENT_REVIEW -> REVISION_REQUESTED (ready for Design team).
 * Revision #4 transitions through REVISION_LIMIT_REACHED -> MD_OVERRIDE_REQUIRED.
 */
export function requestClientRevision(
  record: RdrWorkflowRecord,
  input: {
    requestedBy: string;
    requestedByRole: RdrActorRole;
    reason: string;
    nowIso?: string;
  }
): PolicyTransitionResult {
  const nowIso = input.nowIso || new Date().toISOString();
  if (record.state === 'FROZEN_FOR_PRODUCTION') {
    return {
      ok: false,
      record,
      blockedCode: 'FROZEN_IMMUTABLE',
      reason: 'Design is frozen for production. Post-freeze edits require a new linked Change Order.',
    };
  }
  if (record.state !== 'CLIENT_REVIEW') {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `Client revision requests are allowed only during CLIENT_REVIEW (current: ${record.state}).`,
    };
  }
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    return {
      ok: false,
      record,
      blockedCode: 'VALIDATION_ERROR',
      reason: 'Provide a clear reason describing the requested layout revision.',
    };
  }

  const nextRevisionNumber = record.revisionCount + 1;
  const versionLabel = `${record.rdrCode}-rev-${nextRevisionNumber}`;

  if (nextRevisionNumber > MAX_FREE_REVISIONS) {
    let audit = appendAudit(record, {
      event: 'REVISION_LIMIT_REACHED',
      oldStatus: record.state,
      newStatus: 'REVISION_LIMIT_REACHED',
      actorId: input.requestedBy,
      role: input.requestedByRole,
      version: versionLabel,
      reason: `Revision #${nextRevisionNumber} exceeds MAX_FREE_REVISIONS (${MAX_FREE_REVISIONS}).`,
      timestamp: nowIso,
    });
    const interim: RdrWorkflowRecord = { ...record, auditEvents: audit };
    audit = appendAudit(interim, {
      event: 'MD_OVERRIDE_REQUIRED',
      oldStatus: 'REVISION_LIMIT_REACHED',
      newStatus: 'MD_OVERRIDE_REQUIRED',
      actorId: 'Policy Engine',
      role: 'ANTIGRAVITY_ENGINE',
      version: versionLabel,
      reason: `Free revision limit reached (${MAX_FREE_REVISIONS}/${MAX_FREE_REVISIONS}). MD Passkey/TOTP step-up required.`,
      timestamp: nowIso,
    });
    const blocked: RdrWorkflowRecord = {
      ...record,
      state: 'MD_OVERRIDE_REQUIRED',
      updatedAtIso: nowIso,
      auditEvents: audit,
    };
    return {
      ok: false,
      record: blocked,
      blockedCode: 'REVISION_LIMIT_EXCEEDED',
      reason: `Revision #${nextRevisionNumber} blocked: MAX_FREE_REVISIONS (${MAX_FREE_REVISIONS}) reached. MD Override Required.`,
    };
  }

  const next: RdrWorkflowRecord = {
    ...record,
    state: 'REVISION_REQUESTED',
    revisionCount: nextRevisionNumber,
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'REVISION_REQUESTED',
      oldStatus: record.state,
      newStatus: 'REVISION_REQUESTED',
      actorId: input.requestedBy,
      role: input.requestedByRole,
      version: versionLabel,
      reason: `${formatRevisionPolicyLabel(nextRevisionNumber)}: ${cleanReason}`,
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function applyMdOverrideStepUp(
  record: RdrWorkflowRecord,
  input: {
    actor: string;
    actorRole: RdrActorRole;
    overrideType: 'PAID_CHANGE_ORDER' | 'MD_FREE_OVERRIDE';
    stepUpMethod: StepUpAuthMethod;
    stepUpProof: string;
    reason: string;
    additionalFeeBdt?: number;
    nowIso?: string;
  }
): PolicyTransitionResult {
  const nowIso = input.nowIso || new Date().toISOString();
  if (input.actorRole !== 'MD') {
    return {
      ok: false,
      record,
      blockedCode: 'MD_ROLE_REQUIRED',
      reason: 'Only Managing Director (MD) can authorize a revision-limit override or paid change order.',
    };
  }
  if (
    record.state !== 'MD_OVERRIDE_REQUIRED' &&
    record.state !== 'REVISION_LIMIT_REACHED'
  ) {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `MD override is only applicable when state is MD_OVERRIDE_REQUIRED (current: ${record.state}).`,
    };
  }
  if (!String(input.stepUpProof || '').trim() || input.stepUpProof.trim().length < 6) {
    return {
      ok: false,
      record,
      blockedCode: 'STEP_UP_REQUIRED',
      reason: `Valid ${input.stepUpMethod} step-up verification code (min 6 chars) is required.`,
    };
  }
  if (!String(input.reason || '').trim()) {
    return {
      ok: false,
      record,
      blockedCode: 'VALIDATION_ERROR',
      reason: 'Mandatory audit reason required for MD override.',
    };
  }

  const co: RdrChangeOrder = {
    id: `CO-${Date.now().toString().slice(-6)}`,
    linkedRdrId: record.rdrCode,
    type: input.overrideType,
    approvedBy: input.actor,
    approvedByRole: input.actorRole,
    stepUpMethod: input.stepUpMethod,
    reason: input.reason.trim(),
    additionalFeeBdt:
      input.overrideType === 'PAID_CHANGE_ORDER' && Number.isFinite(Number(input.additionalFeeBdt))
        ? Math.max(0, Number(input.additionalFeeBdt))
        : 0,
    createdAtIso: nowIso,
  };

  const next: RdrWorkflowRecord = {
    ...record,
    state: 'INTERNAL_REVIEW',
    changeOrders: [...record.changeOrders, co],
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event:
        input.overrideType === 'PAID_CHANGE_ORDER'
          ? 'MD_PAID_CHANGE_ORDER_APPROVED'
          : 'MD_FREE_OVERRIDE_APPROVED',
      oldStatus: record.state,
      newStatus: 'INTERNAL_REVIEW',
      actorId: input.actor,
      role: input.actorRole,
      version: co.id,
      keyVersion: `stepup-${input.stepUpMethod.toLowerCase()}`,
      reason: `MD ${input.stepUpMethod} step-up verified (${input.overrideType}): ${input.reason.trim()}`,
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function freezeForProduction(
  record: RdrWorkflowRecord,
  input: {
    actor: string;
    actorRole: RdrActorRole;
    note?: string;
    nowIso?: string;
  }
): PolicyTransitionResult {
  const nowIso = input.nowIso || new Date().toISOString();
  if (record.state !== 'CLIENT_REVIEW') {
    return {
      ok: false,
      record,
      blockedCode: 'INVALID_STATE',
      reason: `Only designs in CLIENT_REVIEW can be frozen for production (current: ${record.state}).`,
    };
  }
  if (!record.bomVerified || !record.hasBomEstimate) {
    return {
      ok: false,
      record,
      blockedCode: 'BOM_REQUIRED',
      reason: 'Cannot freeze for production without a verified BOM estimate attached.',
    };
  }
  const latestVersion =
    record.revisions[record.revisions.length - 1]?.versionLabel || `${record.rdrCode}-v1`;

  const next: RdrWorkflowRecord = {
    ...record,
    state: 'FROZEN_FOR_PRODUCTION',
    factoryJobCardUnlocked: true,
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'FROZEN_FOR_PRODUCTION',
      oldStatus: record.state,
      newStatus: 'FROZEN_FOR_PRODUCTION',
      actorId: input.actor,
      role: input.actorRole,
      version: latestVersion,
      reason: input.note?.trim() || `Design ${latestVersion} frozen. Factory Job Card creation unlocked.`,
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function canCreateFactoryJobCard(record: RdrWorkflowRecord): boolean {
  return record.state === 'FROZEN_FOR_PRODUCTION' && record.factoryJobCardUnlocked;
}

export function requestPostFreezeChangeOrder(
  record: RdrWorkflowRecord,
  input: {
    actor: string;
    actorRole: RdrActorRole;
    reason: string;
    stepUpMethod?: StepUpAuthMethod;
    additionalFeeBdt?: number;
    nowIso?: string;
  }
): PolicyTransitionResult {
  const nowIso = input.nowIso || new Date().toISOString();
  if (record.state !== 'FROZEN_FOR_PRODUCTION') {
    return {
      ok: false,
      record,
      blockedCode: 'NOT_FROZEN',
      reason: 'Post-freeze Change Orders apply only to designs in FROZEN_FOR_PRODUCTION.',
    };
  }
  const co: RdrChangeOrder = {
    id: `PFCO-${Date.now().toString().slice(-6)}`,
    linkedRdrId: record.rdrCode,
    type: 'POST_FREEZE_CHANGE_ORDER',
    approvedBy: input.actor,
    approvedByRole: input.actorRole,
    stepUpMethod: input.stepUpMethod || 'TOTP',
    reason: input.reason.trim() || 'Post-freeze engineering change request.',
    additionalFeeBdt: Math.max(0, Number(input.additionalFeeBdt || 0)),
    createdAtIso: nowIso,
  };
  const next: RdrWorkflowRecord = {
    ...record,
    changeOrders: [...record.changeOrders, co],
    updatedAtIso: nowIso,
    auditEvents: appendAudit(record, {
      event: 'POST_FREEZE_CHANGE_ORDER_LINKED',
      oldStatus: record.state,
      newStatus: record.state,
      actorId: input.actor,
      role: input.actorRole,
      version: co.id,
      reason: `Linked post-freeze Change Order ${co.id}: ${co.reason}`,
      timestamp: nowIso,
    }),
  };
  return { ok: true, record: next };
}

export function formatRevisionBadge(record: Pick<RdrWorkflowRecord, 'revisionCount' | 'maxFreeRevisions'>): string {
  return `Revision ${record.revisionCount}/${record.maxFreeRevisions}`;
}

export function formatRevisionPolicyLabel(revisionNumber: number): string {
  if (revisionNumber <= 0) return `0 of ${MAX_FREE_REVISIONS} Used (Free Tier Active)`;
  if (revisionNumber === 1) return 'Revision 1 of 3 (Free)';
  if (revisionNumber === 2) return 'Revision 2 of 3 (Free)';
  if (revisionNumber === 3) return 'Revision 3 of 3 (Final Free Revision)';
  return 'Revision Limit Reached (MD Override Required)';
}

export function getWorkflowBadgeMeta(state: RdrWorkflowState): {
  label: string;
  labelBn: string;
  className: string;
} {
  switch (state) {
    case 'DRAFT_BRIEF':
      return {
        label: 'Draft Brief',
        labelBn: 'খসড়া ব্রিফ',
        className:
          'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
      };
    case 'AI_DRAFT_READY':
      return {
        label: 'AI Draft Ready',
        labelBn: 'এআই খসড়া প্রস্তুত',
        className:
          'bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30',
      };
    case 'INTERNAL_REVIEW':
      return {
        label: 'Internal Review',
        labelBn: 'অভ্যন্তরীণ পর্যালোচনা',
        className:
          'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30',
      };
    case 'CLIENT_REVIEW':
      return {
        label: 'Client Review',
        labelBn: 'ক্লায়েন্ট পর্যালোচনা',
        className:
          'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30',
      };
    case 'REVISION_REQUESTED':
      return {
        label: 'Revision Requested',
        labelBn: 'সংশোধন চাওয়া হয়েছে',
        className:
          'bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/30',
      };
    case 'REVISION_LIMIT_REACHED':
    case 'MD_OVERRIDE_REQUIRED':
      return {
        label: 'MD Override Required',
        labelBn: 'এমডি ওভাররাইড প্রয়োজন',
        className:
          'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30',
      };
    case 'FROZEN_FOR_PRODUCTION':
      return {
        label: 'Frozen for Production',
        labelBn: 'উৎপাদনের জন্য ফ্রিজ',
        className:
          'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
      };
  }
}

export function sanitizeRdrForRole(
  record: RdrWorkflowRecord,
  role: RdrActorRole
): SanitizedRdrWorkflowView {
  return {
    ...record,
    aiDraft: record.aiDraft ? sanitizeAiDraftForRole(record.aiDraft, role) : null,
  };
}
