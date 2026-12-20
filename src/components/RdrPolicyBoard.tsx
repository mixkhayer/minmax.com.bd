import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Lock,
  Unlock,
  Send,
  RotateCcw,
  FileCheck2,
  KeyRound,
  Eye,
  ShieldAlert,
  Sparkles,
  Factory,
  Link2,
  Mail,
  X,
} from 'lucide-react';
import { Language } from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import {
  DEPARTMENT_EMAIL_ROUTES,
  DraftBriefInput,
  StepUpAuthMethod,
  generateCorrelationId,
  getAllowedStepUpMethods,
  routeDepartmentEmail,
  sanitizeAiDraftForRole,
} from '../core/antigravityBridge';
import {
  MAX_FREE_REVISIONS,
  RDR_STATE_SEQUENCE,
  RdrWorkflowRecord,
  applyAiDraftReady,
  applyMdOverrideStepUp,
  canCreateFactoryJobCard,
  createDraftBriefRecord,
  formatRevisionBadge,
  formatRevisionPolicyLabel,
  freezeForProduction,
  getWorkflowBadgeMeta,
  requestClientRevision,
  requestPostFreezeChangeOrder,
  startInternalReview,
  uploadDesignVersionAndShareToClient,
} from '../core/policyEngine';

interface RdrPolicyBoardProps {
  data: ErpBootstrapPayload;
  language?: Language;
}

export const RdrPolicyBoard: React.FC<RdrPolicyBoardProps> = ({
  data,
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;

  // DRAFT_BRIEF inputs
  const [clientName, setClientName] = useState('Dhaka Cold Logistics Ltd.');
  const [rackSystemType, setRackSystemType] = useState('Selective Pallet Rack');
  const [lengthMm, setLengthMm] = useState(2700);
  const [widthMm, setWidthMm] = useState(1100);
  const [heightMm, setHeightMm] = useState(6000);
  const [loadKg, setLoadKg] = useState(1800);
  const [shelfCount, setShelfCount] = useState(4);
  const [requirements, setRequirements] = useState(
    'Forklift aisle 3.0m, epoxy powder coat 65-85um, seismic baseplates.'
  );
  const [photoCount, setPhotoCount] = useState(3);

  // Workflow record & console state
  const [record, setRecord] = useState<RdrWorkflowRecord | null>(null);
  const [previewRole, setPreviewRole] = useState<'INTERNAL' | 'CLIENT'>('INTERNAL');
  const [hasBomEstimate, setHasBomEstimate] = useState(true);
  const [revisionReason, setRevisionReason] = useState(
    'Adjust beam elevation on level 3 for taller palletized cartons.'
  );

  // MD Override Step-Up Modal
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideType, setOverrideType] = useState<'PAID_CHANGE_ORDER' | 'MD_FREE_OVERRIDE'>(
    'PAID_CHANGE_ORDER'
  );
  const [stepUpMethod, setStepUpMethod] = useState<StepUpAuthMethod>('PASSKEY');
  const [stepUpProof, setStepUpProof] = useState('');
  const [overrideFeeBdt, setOverrideFeeBdt] = useState(12500);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  // Department Email Routing preview
  const [selectedEmailAddress, setSelectedEmailAddress] = useState('sales@minmaxrack.com');

  const [replayToken, setReplayToken] = useState<{ nonce: string; timestampIso: string; eventId?: string } | null>(null);
  const [immutableAuditStatus, setImmutableAuditStatus] = useState<{
    entryId: string;
    sequence: number;
    hashPreview: string;
    valid: boolean;
    totalEntries: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    state: 'idle' | 'done' | 'failed';
    progress: number;
    message: string;
  }>({ state: 'idle', progress: 0, message: '' });

  const persistImmutableAudit = async (payload: {
    rdrId: string;
    correlationId: string;
    event: string;
    version: string;
    oldStatus?: string | null;
    newStatus: string;
    keyVersion?: string;
    reason: string;
    overrideType?: string;
    stepUpMethod?: string;
    additionalFeeBdt?: number;
  }) => {
    try {
      const persisted = await storageService.recordPolicyAuditEvent(payload);
      setImmutableAuditStatus({
        entryId: persisted.auditEntry.id,
        sequence: persisted.auditEntry.sequence,
        hashPreview: persisted.auditEntry.hash.slice(0, 14),
        valid: persisted.chainVerification.valid,
        totalEntries: persisted.chainVerification.totalEntries,
      });
    } catch {
      // Command Monitor local trail already recorded; do not block UI state machine if offline
    }
  };

  const logPolicyEvent = (params: {
    command: string;
    actionTaken: string;
    routedTo: string;
    nextUser: string;
    status: 'Pending' | 'Approved' | 'Rejected' | 'Failed';
    reason: string;
    correlationId: string;
    version: string;
    oldStatus?: string;
    newStatus?: string;
    keyVersion?: string;
    actorRole?: string;
    referenceNo?: string;
    progressPct?: number;
  }) => {
    logCommandFlow({
      companyId: data.activeCompanyId,
      module: 'Antigravity & Policy Engine',
      command: params.command,
      referenceNo: params.referenceNo || record?.rdrCode,
      initiatedBy: `${viewer.nameEn} (${params.actorRole || viewer.role})`,
      actorId: viewer.id,
      actorRole: params.actorRole || viewer.role,
      rdrId: params.referenceNo || record?.rdrCode,
      oldStatus: params.oldStatus,
      newStatus: params.newStatus,
      keyVersion: params.keyVersion || 'ag-key-current',
      routedTo: params.routedTo,
      approvedBy:
        params.status === 'Approved'
          ? `${viewer.nameEn} (${params.actorRole || viewer.role})`
          : params.status === 'Pending'
          ? 'Awaiting Next Gate'
          : 'Policy Guard',
      actionTaken: params.actionTaken,
      nextUser: params.nextUser,
      status: params.status,
      progressPct: params.progressPct ?? 100,
      reason: params.reason,
      correlationId: params.correlationId,
      version: params.version,
    });
  };

  const handleSubmitDraftBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice({ state: 'idle', progress: 25, message: 'Signing DRAFT_BRIEF with HMAC-SHA256...' });

    const rdrId = `RDR-${Date.now().toString().slice(-5)}`;
    const correlationId = generateCorrelationId('corr-ag');
    const photoRefs = Array.from({ length: Math.max(0, photoCount) }, (_, i) => `photo-site-${i + 1}.jpg`);

    try {
      const res = await storageService.dispatchAntigravityDraftBrief({
        rdrId,
        correlationId,
        clientName,
        rackSystemType,
        dimensionsMm: { length: lengthMm, width: widthMm, height: heightMm },
        loadCapacityKgPerLevel: loadKg,
        shelfCount,
        referencePhotos: photoRefs,
        clientRequirements: requirements,
      });

      const draftBrief: DraftBriefInput = res.brief;
      const created = createDraftBriefRecord(draftBrief);
      const keyVersion = (res as any).keyVersion || 'ag-key-current';
      const aiApplied = applyAiDraftReady(created, res.aiDraft, undefined, keyVersion);
      setRecord(aiApplied.record);
      setReplayToken(res.replayTestToken);

      logPolicyEvent({
        command: `Antigravity DRAFT_BRIEF Dispatch (${rdrId})`,
        actionTaken: 'HMAC-SHA256 Signed Webhook -> AI_DRAFT_READY',
        routedTo: 'Antigravity AI Draft Engine',
        nextUser: 'Design Team (INTERNAL_REVIEW)',
        status: 'Approved',
        oldStatus: 'DRAFT_BRIEF',
        newStatus: 'AI_DRAFT_READY',
        keyVersion,
        reason: `Verified HMAC signature (${res.signatureHeaders['x-ag-signature-preview']}); AI Draft ready (never auto-approved).`,
        correlationId: res.correlationId,
        version: res.aiDraft.version,
        actorRole: 'MARKETING',
        referenceNo: rdrId,
      });

      setNotice({
        state: 'done',
        progress: 100,
        message: isBn
          ? `সম্পন্ন: ${rdrId} এর জন্য স্বাক্ষরিত AI খসড়া প্রস্তুত (AI_DRAFT_READY)।`
          : `Done: HMAC-SHA256 signed webhook verified (${keyVersion}) -> ${rdrId} is AI_DRAFT_READY.`,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to dispatch DRAFT_BRIEF';
      logPolicyEvent({
        command: `Antigravity DRAFT_BRIEF Dispatch (${rdrId})`,
        actionTaken: 'Webhook Dispatch Failed',
        routedTo: 'Antigravity AI Draft Engine',
        nextUser: 'Marketing / IT Admin',
        status: 'Failed',
        oldStatus: 'DRAFT_BRIEF',
        newStatus: 'DRAFT_BRIEF',
        reason: msg,
        correlationId,
        version: `${rdrId}-brief`,
        referenceNo: rdrId,
      });
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${msg}` });
    } finally {
      setBusy(false);
    }
  };

  const handleTestReplayRejection = async () => {
    if (!record || !replayToken) return;
    setBusy(true);
    try {
      const result = await storageService.testAntigravityCallbackRejection(
        {
          'x-ag-signature': 'sha256=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
          'x-ag-timestamp': replayToken.timestampIso,
          'x-ag-nonce': replayToken.nonce,
          ...(replayToken.eventId ? { 'x-ag-event-id': replayToken.eventId } : {}),
          'x-ag-correlation-id': record.correlationId,
        },
        { rdrId: record.id, test: 'replay_probe' }
      );
      const rejectCode = result.data?.code || 'REPLAY_DETECTED';
      const rejectReason = result.data?.reason || 'Duplicate event_id/nonce or invalid signature rejected.';
      logPolicyEvent({
        command: `Security Replay Probe (${record.rdrCode})`,
        actionTaken: `Rejected Callback (${result.status} ${rejectCode})`,
        routedTo: 'Antigravity Dual-Key Verifier',
        nextUser: 'IT Admin / Security Audit',
        status: 'Rejected',
        oldStatus: record.state,
        newStatus: record.state,
        reason: rejectReason,
        correlationId: record.correlationId,
        version: record.aiDraft?.version || `${record.rdrCode}-ai-v0`,
        actorRole: 'ANTIGRAVITY_ENGINE',
      });
      setNotice({
        state: 'done',
        progress: 100,
        message: `Done: Security guard rejected replayed callback (${result.status} ${rejectCode}) and logged to Command Monitor.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStartInternalReview = () => {
    if (!record) return;
    const prev = record.state;
    const res = startInternalReview(record, viewer.nameEn, 'DEPT_HEAD');
    if (!res.ok) {
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${res.reason}` });
      return;
    }
    setRecord(res.record);
    logPolicyEvent({
      command: `Start Internal Design Review (${record.rdrCode})`,
      actionTaken: `${prev} -> INTERNAL_REVIEW`,
      routedTo: 'Design Team',
      nextUser: 'Design Engineer (Upload v1 + BOM)',
      status: 'Pending',
      oldStatus: prev,
      newStatus: 'INTERNAL_REVIEW',
      progressPct: 40,
      reason: 'Design team reviewing AI layout proposal and internal BOM/wastage.',
      correlationId: record.correlationId,
      version: `${record.rdrCode}-v${record.revisions.length + 1}`,
      actorRole: 'DEPT_HEAD',
    });
    setNotice({ state: 'done', progress: 100, message: 'Done: Moved to INTERNAL_REVIEW.' });
  };

  const handleUploadAndShare = () => {
    if (!record) return;
    const prev = record.state;
    const res = uploadDesignVersionAndShareToClient(record, {
      actor: viewer.nameEn,
      actorRole: 'DEPT_HEAD',
      bomAttached: hasBomEstimate,
      hasBomEstimate,
      summary: `Engineering layout verified with ${shelfCount} levels @ ${loadKg} kg/level.`,
    });
    if (!res.ok) {
      logPolicyEvent({
        command: `Blocked Client Share (${record.rdrCode})`,
        actionTaken: 'hasBomEstimate === false Gate Blocked',
        routedTo: 'Design Team',
        nextUser: 'Design Engineer',
        status: 'Rejected',
        oldStatus: prev,
        newStatus: prev,
        reason: res.reason || 'BOM estimate required before sharing to CLIENT_REVIEW.',
        correlationId: record.correlationId,
        version: `${record.rdrCode}-v${record.revisions.length + 1}`,
        actorRole: 'DEPT_HEAD',
      });
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${res.reason}` });
      return;
    }
    const latest = res.record.revisions[res.record.revisions.length - 1];
    setRecord(res.record);
    logPolicyEvent({
      command: `Share Design Revision (${latest.versionLabel})`,
      actionTaken: 'BOM Verified -> CLIENT_REVIEW',
      routedTo: 'Client Portal (Strict RBAC)',
      nextUser: 'Client Review',
      status: 'Approved',
      oldStatus: prev,
      newStatus: 'CLIENT_REVIEW',
      reason: `Uploaded ${latest.versionLabel} with verified BOM; client-safe summary exposed.`,
      correlationId: record.correlationId,
      version: latest.versionLabel,
      actorRole: 'DEPT_HEAD',
    });
    setNotice({
      state: 'done',
      progress: 100,
      message: `Done: ${latest.versionLabel} shared to CLIENT_REVIEW (internal cost/margin hidden from client).`,
    });
  };

  const handleClientRevision = () => {
    if (!record) return;
    const prev = record.state;
    const res = requestClientRevision(record, {
      requestedBy: record.brief.clientName,
      requestedByRole: 'CLIENT',
      reason: revisionReason,
    });
    setRecord(res.record);
    if (!res.ok) {
      const isLimitExceeded = res.blockedCode === 'REVISION_LIMIT_EXCEEDED';
      logPolicyEvent({
        command: isLimitExceeded
          ? `Revision #${record.revisionCount + 1} Blocked (${record.rdrCode})`
          : `Revision Request Rejected (${record.rdrCode})`,
        actionTaken: isLimitExceeded
          ? 'REVISION_LIMIT_REACHED -> MD_OVERRIDE_REQUIRED'
          : `Blocked (${res.blockedCode || 'VALIDATION_ERROR'})`,
        routedTo: isLimitExceeded ? 'Managing Director (MD Step-Up Gate)' : 'Client Portal',
        nextUser: isLimitExceeded ? 'Managing Director (MD)' : 'Client / Marketing',
        status: 'Rejected',
        oldStatus: prev,
        newStatus: res.record.state,
        reason: res.reason || 'Free revision limit exceeded.',
        correlationId: record.correlationId,
        version: `${record.rdrCode}-rev-${record.revisionCount + 1}`,
        actorRole: 'CLIENT',
      });
      if (isLimitExceeded) {
        void persistImmutableAudit({
          rdrId: record.rdrCode,
          correlationId: record.correlationId,
          event: 'MD_OVERRIDE_REQUIRED',
          version: `${record.rdrCode}-rev-${record.revisionCount + 1}`,
          oldStatus: prev,
          newStatus: 'MD_OVERRIDE_REQUIRED',
          keyVersion: 'policy-engine-max-3',
          reason: res.reason || 'Free revision limit exceeded (3/3). MD Override Required.',
        });
        setOverrideError(null);
        setShowOverrideModal(true);
      }
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${res.reason}` });
      return;
    }
    const label = formatRevisionPolicyLabel(res.record.revisionCount);
    logPolicyEvent({
      command: label,
      actionTaken: 'CLIENT_REVIEW -> REVISION_REQUESTED',
      routedTo: 'Design Team',
      nextUser: 'Design Team (INTERNAL_REVIEW)',
      status: 'Pending',
      oldStatus: prev,
      newStatus: 'REVISION_REQUESTED',
      progressPct: Math.min(90, 30 + res.record.revisionCount * 20),
      reason: revisionReason,
      correlationId: record.correlationId,
      version: `${record.rdrCode}-rev-${res.record.revisionCount}`,
      actorRole: 'CLIENT',
    });
    setNotice({
      state: 'done',
      progress: 100,
      message: `Done: ${label} recorded. Click "Move -> INTERNAL_REVIEW" or upload revised version.`,
    });
  };

  const handleMdOverride = () => {
    if (!record) return;
    const prev = record.state;
    const res = applyMdOverrideStepUp(record, {
      actor: viewer.nameEn,
      actorRole: viewer.role,
      overrideType,
      stepUpMethod,
      stepUpProof,
      reason: overrideReason,
      additionalFeeBdt: overrideFeeBdt,
    });
    if (!res.ok) {
      const errMsg = res.reason || 'MD override verification failed.';
      setOverrideError(errMsg);
      logPolicyEvent({
        command: `MD Step-Up Override Denied (${record.rdrCode})`,
        actionTaken: `Rejected (${res.blockedCode || 'STEP_UP_REQUIRED'})`,
        routedTo: 'Managing Director (MD Step-Up Gate)',
        nextUser: 'Managing Director (MD)',
        status: 'Rejected',
        oldStatus: prev,
        newStatus: res.record.state,
        keyVersion: `stepup-${stepUpMethod.toLowerCase()}`,
        reason: errMsg,
        correlationId: record.correlationId,
        version: `${record.rdrCode}-override-denied`,
        actorRole: viewer.role,
      });
      void persistImmutableAudit({
        rdrId: record.rdrCode,
        correlationId: record.correlationId,
        event: 'MD_OVERRIDE_DENIED',
        version: `${record.rdrCode}-override-denied`,
        oldStatus: prev,
        newStatus: res.record.state,
        keyVersion: `stepup-${stepUpMethod.toLowerCase()}`,
        reason: errMsg,
        overrideType,
        stepUpMethod,
      });
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${errMsg}` });
      return;
    }
    const co = res.record.changeOrders[res.record.changeOrders.length - 1];
    setRecord(res.record);
    setOverrideError(null);
    setShowOverrideModal(false);
    setStepUpProof('');
    setOverrideReason('');
    logPolicyEvent({
      command: `MD Step-Up Override (${co.id})`,
      actionTaken: `${overrideType} (${stepUpMethod} Verified)`,
      routedTo: 'Design Team (INTERNAL_REVIEW)',
      nextUser: 'Design Team',
      status: 'Approved',
      oldStatus: prev,
      newStatus: 'INTERNAL_REVIEW',
      keyVersion: `stepup-${stepUpMethod.toLowerCase()}`,
      reason: co.reason,
      correlationId: record.correlationId,
      version: co.id,
      actorRole: viewer.role,
    });
    void persistImmutableAudit({
      rdrId: record.rdrCode,
      correlationId: record.correlationId,
      event:
        overrideType === 'PAID_CHANGE_ORDER'
          ? 'MD_PAID_CHANGE_ORDER_APPROVED'
          : 'MD_FREE_OVERRIDE_APPROVED',
      version: co.id,
      oldStatus: prev,
      newStatus: 'INTERNAL_REVIEW',
      keyVersion: `stepup-${stepUpMethod.toLowerCase()}`,
      reason: co.reason,
      overrideType,
      stepUpMethod,
      additionalFeeBdt: co.additionalFeeBdt,
    });
    setNotice({
      state: 'done',
      progress: 100,
      message: `Done: ${co.id} authorized via ${stepUpMethod} step-up. Returned to INTERNAL_REVIEW.`,
    });
  };

  const handleFreezeForProduction = () => {
    if (!record) return;
    const prev = record.state;
    const res = freezeForProduction(record, {
      actor: viewer.nameEn,
      actorRole: viewer.role,
    });
    if (!res.ok) {
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${res.reason}` });
      return;
    }
    const latestVer =
      res.record.revisions[res.record.revisions.length - 1]?.versionLabel || `${record.rdrCode}-v1`;
    setRecord(res.record);
    logPolicyEvent({
      command: `Freeze for Production (${latestVer})`,
      actionTaken: 'FROZEN_FOR_PRODUCTION -> Job Card Unlocked',
      routedTo: 'Gazipur Factory MES',
      nextUser: 'Production Lead',
      status: 'Approved',
      oldStatus: prev,
      newStatus: 'FROZEN_FOR_PRODUCTION',
      reason: 'Client approved final design with verified BOM. Factory Job Card unlocked.',
      correlationId: record.correlationId,
      version: latestVer,
    });
    void persistImmutableAudit({
      rdrId: record.rdrCode,
      correlationId: record.correlationId,
      event: 'FROZEN_FOR_PRODUCTION',
      version: latestVer,
      oldStatus: prev,
      newStatus: 'FROZEN_FOR_PRODUCTION',
      keyVersion: 'erp-internal-current',
      reason: 'Client approved final design with verified BOM. Factory Job Card unlocked.',
    });
    setNotice({
      state: 'done',
      progress: 100,
      message: 'Done: Design FROZEN_FOR_PRODUCTION (immutable). Factory Job Card creation unlocked.',
    });
  };

  const handlePostFreezeChangeOrder = () => {
    if (!record) return;
    const res = requestPostFreezeChangeOrder(record, {
      actor: viewer.nameEn,
      actorRole: viewer.role,
      reason: 'Post-freeze accessory addition (linked Change Order required).',
      additionalFeeBdt: 8500,
    });
    if (!res.ok) {
      setNotice({ state: 'failed', progress: 100, message: `Failed + Reason: ${res.reason}` });
      return;
    }
    const co = res.record.changeOrders[res.record.changeOrders.length - 1];
    setRecord(res.record);
    logPolicyEvent({
      command: `Post-Freeze Change Order (${co.id})`,
      actionTaken: 'Linked Change Order Created (Frozen Design Intact)',
      routedTo: 'MD & Engineering Control',
      nextUser: 'Managing Director (MD)',
      status: 'Pending',
      oldStatus: 'FROZEN_FOR_PRODUCTION',
      newStatus: 'FROZEN_FOR_PRODUCTION',
      reason: co.reason,
      correlationId: record.correlationId,
      version: co.id,
    });
    setNotice({
      state: 'done',
      progress: 100,
      message: `Done: Created linked post-freeze Change Order ${co.id}. Original frozen design remains immutable.`,
    });
  };

  const badgeMeta = record ? getWorkflowBadgeMeta(record.state) : null;
  const projectedDraft =
    record?.aiDraft
      ? sanitizeAiDraftForRole(record.aiDraft, previewRole === 'CLIENT' ? 'CLIENT' : 'DEPT_HEAD')
      : null;
  const routedEmail = routeDepartmentEmail(selectedEmailAddress);
  const stepUpOptions = getAllowedStepUpMethods(true);

  return (
    <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-sm space-y-6">
      {/* Header & Revision Counter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[var(--brand-bright)] text-xs font-semibold uppercase tracking-wider">
            <Bot className="w-4 h-4" />
            {isBn ? 'RDR পলিসি বোর্ড ও এআই খসড়া ইঞ্জিন' : 'RDR Policy Board & AI Draft Engine'}
          </div>
          <h2 className="text-lg font-display font-bold text-[var(--text-primary)]">
            {isBn
              ? 'Antigravity RDR অর্কেস্ট্রেশন ও ৩-রিভিশন সীমা'
              : 'Antigravity RDR Orchestration & 3-Revision Hard Limit'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {record ? formatRevisionPolicyLabel(record.revisionCount) : `0 of ${MAX_FREE_REVISIONS} Used (Free Tier Active)`} · Zero Trust RBAC + Dual-Key HMAC-SHA256
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {badgeMeta && (
            <span
              data-testid="policy-state-badge"
              className={`px-2.5 py-1 rounded-md text-xs font-semibold ${badgeMeta.className}`}
            >
              {isBn ? badgeMeta.labelBn : badgeMeta.label}
            </span>
          )}
          <span
            data-testid="revision-counter-badge"
            className="px-3 py-1 rounded-md text-xs font-mono font-bold bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
          >
            {record ? formatRevisionBadge(record) : `0 / ${MAX_FREE_REVISIONS}`}
          </span>
          {record?.state === 'MD_OVERRIDE_REQUIRED' && (
            <button
              type="button"
              onClick={() => {
                setOverrideError(null);
                setShowOverrideModal(true);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              MD Override Required
            </button>
          )}
        </div>
      </div>

      {/* State Machine Progress Ribbon */}
      <div className="overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 min-w-max">
          {RDR_STATE_SEQUENCE.map((st, idx) => {
            const active = record?.state === st;
            return (
              <React.Fragment key={st}>
                <span
                  className={`px-2 py-1 rounded text-[10px] font-mono font-semibold border whitespace-nowrap ${
                    active
                      ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {st}
                </span>
                {idx < RDR_STATE_SEQUENCE.length - 1 && (
                  <span className="text-[var(--text-secondary)] text-[10px]">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {notice.state !== 'idle' && (
        <div
          className={`px-4 py-3 rounded-lg flex items-center gap-2.5 text-xs font-medium ${
            notice.state === 'done'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {notice.state === 'done' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
          )}
          <span>
            {notice.progress}% → {notice.message}
          </span>
        </div>
      )}

      {/* Step 1: DRAFT_BRIEF Form */}
      <form
        onSubmit={handleSubmitDraftBrief}
        className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            1. Submit DRAFT_BRIEF (HMAC-SHA256 Signed · ±5 min + event_id Replay Protection)
          </h3>
          {record && (
            <span className="text-[11px] font-mono text-[var(--text-secondary)]">
              {record.rdrCode} · {record.correlationId}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Client Name</span>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Rack System</span>
            <select
              value={rackSystemType}
              onChange={(e) => setRackSystemType(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
            >
              <option>Selective Pallet Rack</option>
              <option>Double Deep Pallet Rack</option>
              <option>Drive-In Rack</option>
              <option>Longspan Shelving</option>
              <option>Mezzanine Floor System</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Load / Level (kg)</span>
            <input
              type="number"
              min={100}
              value={loadKg}
              onChange={(e) => setLoadKg(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Shelf Levels</span>
            <input
              type="number"
              min={1}
              max={12}
              value={shelfCount}
              onChange={(e) => setShelfCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Length (mm)</span>
            <input
              type="number"
              min={500}
              value={lengthMm}
              onChange={(e) => setLengthMm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Width / Depth (mm)</span>
            <input
              type="number"
              min={300}
              value={widthMm}
              onChange={(e) => setWidthMm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Height (mm)</span>
            <input
              type="number"
              min={1000}
              value={heightMm}
              onChange={(e) => setHeightMm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)] font-medium">Reference Photos</span>
            <input
              type="number"
              min={0}
              max={10}
              value={photoCount}
              onChange={(e) => setPhotoCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-[var(--text-secondary)] font-medium">Client Requirements</span>
          <input
            type="text"
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {busy ? 'Dispatching...' : 'Dispatch Signed DRAFT_BRIEF -> AI Draft'}
          </button>
          {record && replayToken && (
            <button
              type="button"
              disabled={busy}
              onClick={handleTestReplayRejection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--surface-card)] hover:bg-[var(--surface-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-medium transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              Test Replay / Dual-Key Rejection
            </button>
          )}
        </div>
      </form>

      {/* AI Draft Output & Controls */}
      {record && projectedDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  AI Draft Output ({projectedDraft.version})
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  AI never auto-approves or auto-freezes · Strict RBAC projection
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewRole('INTERNAL')}
                  className={`px-2.5 py-1 rounded font-semibold transition ${
                    previewRole === 'INTERNAL'
                      ? 'bg-[var(--brand-primary)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Eye className="w-3 h-3 inline mr-1" />
                  Internal / Design
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRole('CLIENT')}
                  className={`px-2.5 py-1 rounded font-semibold transition ${
                    previewRole === 'CLIENT'
                      ? 'bg-[var(--brand-primary)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Lock className="w-3 h-3 inline mr-1" />
                  Client-Safe View
                </button>
              </div>
            </div>

            <div className="text-xs text-[var(--text-primary)] leading-relaxed bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3.5 rounded-md">
              {projectedDraft.aiLayoutProposalNotes}
            </div>

            <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-md p-3.5 space-y-2 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                Client-Safe Proposal Summary
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--text-secondary)]">
                <div>Dimensions: <span className="font-mono text-[var(--text-primary)]">{projectedDraft.clientSafeProposalSummary.dimensionsLabel}</span></div>
                <div>Rating: <span className="font-mono text-[var(--text-primary)]">{projectedDraft.clientSafeProposalSummary.loadRatingLabel}</span></div>
                <div>Levels: <span className="text-[var(--text-primary)]">{projectedDraft.clientSafeProposalSummary.shelfConfiguration}</span></div>
                <div>Lead Time: <span className="text-[var(--text-primary)]">{projectedDraft.clientSafeProposalSummary.estimatedLeadTimeDays} days</span></div>
              </div>
            </div>

            {projectedDraft.draftBomEstimate ? (
              <div className="bg-[var(--surface-card)] border border-sky-500/30 rounded-md p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Internal Draft BOM &amp; Wastage (Design / MD Only)
                  </span>
                  <span className="font-mono text-[11px] text-sky-700 dark:text-sky-300">
                    Steel {projectedDraft.draftBomEstimate.estimatedSteelKg} kg · Wastage {projectedDraft.draftBomEstimate.wastagePct}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                  <div className="p-2 rounded bg-[var(--surface-elevated)]">
                    <div className="text-[var(--text-secondary)] font-sans">Raw Cost</div>
                    <div className="font-bold text-[var(--text-primary)]">
                      BDT {projectedDraft.draftBomEstimate.internalEstimatedCostBdt.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[var(--surface-elevated)]">
                    <div className="text-[var(--text-secondary)] font-sans">Margin</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {projectedDraft.draftBomEstimate.targetMarginPct}%
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[var(--surface-elevated)]">
                    <div className="text-[var(--text-secondary)] font-sans">Rec. Quote</div>
                    <div className="font-bold text-[var(--brand-bright)]">
                      BDT {projectedDraft.draftBomEstimate.recommendedUnitPriceBdt.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-md p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  RBAC Guard Active: Internal BOM, raw material cost, and margin are hidden in CLIENT_REVIEW.
                </span>
              </div>
            )}
          </div>

          {/* Right: Gate Controls */}
          <div className="lg:col-span-5 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-5 space-y-3.5 text-xs">
            <h3 className="text-sm font-bold text-[var(--text-primary)] border-b border-[var(--border-subtle)] pb-2 flex items-center justify-between">
              <span>Gate Controls</span>
              <span className="text-[11px] font-mono">
                {canCreateFactoryJobCard(record) ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Unlock className="w-3.5 h-3.5" /> Job Card Unlocked
                  </span>
                ) : (
                  <span className="text-[var(--text-secondary)] flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> Job Card Locked
                  </span>
                )}
              </span>
            </h3>

            <button
              type="button"
              onClick={handleStartInternalReview}
              disabled={record.state !== 'AI_DRAFT_READY' && record.state !== 'REVISION_REQUESTED'}
              className="w-full py-2 px-3 rounded-md bg-[var(--surface-card)] hover:bg-[var(--surface-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold disabled:opacity-40 flex items-center justify-between"
            >
              <span>Move → INTERNAL_REVIEW</span>
              <FileCheck2 className="w-4 h-4 text-[var(--brand-bright)]" />
            </button>

            <div className="p-3 rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] space-y-2">
              <label className="flex items-center gap-2 cursor-pointer text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={hasBomEstimate}
                  onChange={(e) => setHasBomEstimate(e.target.checked)}
                />
                <span>hasBomEstimate (Required for CLIENT_REVIEW)</span>
              </label>
              <button
                type="button"
                onClick={handleUploadAndShare}
                disabled={
                  record.state !== 'INTERNAL_REVIEW' &&
                  record.state !== 'AI_DRAFT_READY' &&
                  record.state !== 'REVISION_REQUESTED'
                }
                className="w-full py-2 px-3 rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold disabled:opacity-40"
              >
                Upload {record.rdrCode}-v{record.revisions.length + 1} → CLIENT_REVIEW
              </button>
            </div>

            <div className="p-3 rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] space-y-2">
              <input
                type="text"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="Client revision reason..."
                className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={handleClientRevision}
                disabled={record.state !== 'CLIENT_REVIEW'}
                className="w-full py-2 px-3 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Request Revision ({formatRevisionPolicyLabel(record.revisionCount + 1)})
              </button>
            </div>

            {record.state === 'MD_OVERRIDE_REQUIRED' && (
              <button
                type="button"
                onClick={() => {
                  setOverrideError(null);
                  setShowOverrideModal(true);
                }}
                className="w-full py-2.5 px-3 rounded-md bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-4 h-4" />
                Open MD Override Step-Up Modal
              </button>
            )}

            <button
              type="button"
              onClick={handleFreezeForProduction}
              disabled={record.state !== 'CLIENT_REVIEW'}
              className="w-full py-2 px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <Factory className="w-3.5 h-3.5" />
              Freeze for Production (Unlock Job Card)
            </button>

            {canCreateFactoryJobCard(record) && (
              <button
                type="button"
                onClick={handlePostFreezeChangeOrder}
                className="w-full py-2 px-3 rounded-md bg-[var(--surface-card)] hover:bg-[var(--surface-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
                Link Post-Freeze Change Order
              </button>
            )}
          </div>
        </div>
      )}

      {/* Department Email Routing (@minmaxrack.com) */}
      <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            Department Email Routing (@minmaxrack.com)
          </h3>
          <span className="text-[11px] font-mono text-[var(--text-secondary)]">
            Separate HMAC secret: EMAIL_WEBHOOK_SECRET
          </span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
          <select
            value={selectedEmailAddress}
            onChange={(e) => setSelectedEmailAddress(e.target.value)}
            className="px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] font-mono"
          >
            {DEPARTMENT_EMAIL_ROUTES.map((r) => (
              <option key={r.address} value={r.address}>
                {r.address}
              </option>
            ))}
          </select>
          <div className="flex-1 px-3 py-2 rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] font-mono font-semibold text-[10px]">
              {routedEmail.tag}
            </span>
            <span className="text-[var(--text-primary)] font-medium">{routedEmail.department}</span>
            <span className="text-[var(--text-secondary)]">→</span>
            <span className="text-[var(--text-primary)]">{routedEmail.destinationQueue}</span>
            <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {routedEmail.unit} · {routedEmail.priority.toUpperCase()}
            </span>
          </div>
        </div>
      </div>

      {/* Immutable Audit Events Preview */}
      {record && record.auditEvents.length > 0 && (
        <div className="space-y-2">
          {immutableAuditStatus && (
            <div
              data-testid="immutable-audit-verified-banner"
              className={`px-3 py-2 rounded-lg border text-[11px] font-mono flex flex-wrap items-center justify-between gap-2 ${
                immutableAuditStatus.valid
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {immutableAuditStatus.valid
                  ? `Immutable SHA-256 Audit Chain Verified (${immutableAuditStatus.totalEntries} entries)`
                  : 'Audit Chain Tamper Alert'}
              </span>
              <span>
                Latest: {immutableAuditStatus.entryId} (#{immutableAuditStatus.sequence}) · hash:{immutableAuditStatus.hashPreview}…
              </span>
            </div>
          )}
          <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
            <table className="w-full text-left text-[11px] font-mono">
            <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Actor / Role</th>
                <th className="px-3 py-2">RDR / Version</th>
                <th className="px-3 py-2">Transition</th>
                <th className="px-3 py-2">Key Version</th>
                <th className="px-3 py-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--surface-card)]">
              {record.auditEvents.slice(0, 6).map((ev) => (
                <tr key={ev.id}>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--text-secondary)]">
                    {ev.timestamp.slice(11, 19)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--text-primary)]">
                    {ev.actorId} ({ev.role})
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--brand-bright)]">
                    {ev.rdrId} · {ev.version}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--text-primary)]">
                    {ev.oldStatus || 'NEW'} → {ev.newStatus}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[var(--text-secondary)]">
                    {ev.keyVersion}
                  </td>
                  <td className="px-3 py-2 font-sans text-[var(--text-secondary)]">
                    {ev.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* MD Override Step-Up Modal */}
      {showOverrideModal && record && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-red-500" />
                  MD Override Step-Up Auth
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {record.rdrCode} reached MAX_FREE_REVISIONS ({MAX_FREE_REVISIONS}/3). Authorize Paid Change Order or Authorized Free Override.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOverrideModal(false)}
                aria-label="Close modal"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Override Decision</span>
                <select
                  value={overrideType}
                  onChange={(e) => setOverrideType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                >
                  <option value="PAID_CHANGE_ORDER">Paid Change Order</option>
                  <option value="MD_FREE_OVERRIDE">Authorized Free Override</option>
                </select>
              </label>

              {overrideType === 'PAID_CHANGE_ORDER' && (
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">Change Order Fee (BDT)</span>
                  <input
                    type="number"
                    min={0}
                    value={overrideFeeBdt}
                    onChange={(e) => setOverrideFeeBdt(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] font-mono"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Step-Up Verification Method</span>
                <select
                  value={stepUpMethod}
                  onChange={(e) => setStepUpMethod(e.target.value as StepUpAuthMethod)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                >
                  {stepUpOptions.map((opt) => (
                    <option key={opt.method} value={opt.method}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Verification Code / Passkey Assertion</span>
                <input
                  type="text"
                  value={stepUpProof}
                  onChange={(e) => setStepUpProof(e.target.value)}
                  placeholder="Min 6 characters (e.g., TOTP 6-digit code)"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Mandatory Audit Reason</span>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Document business justification for MD override..."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)]"
                />
              </label>
              {overrideError && (
                <div
                  role="alert"
                  data-testid="override-modal-error"
                  className="px-3 py-2 rounded-md bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <span>{overrideError}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setOverrideError(null);
                  setShowOverrideModal(false);
                }}
                className="px-4 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleMdOverride}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                Authorize Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
