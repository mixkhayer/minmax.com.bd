import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEPARTMENT_EMAIL_ROUTES,
  buildSignedDraftBriefWebhook,
  createInMemoryNonceStore,
  generateAntigravityAiDraftProposal,
  getAllowedStepUpMethods,
  routeDepartmentEmail,
  sanitizeAiDraftForRole,
  verifyAntigravityWebhook,
} from './antigravityBridge';
import {
  MAX_FREE_REVISIONS,
  applyAiDraftReady,
  applyMdOverrideStepUp,
  canCreateFactoryJobCard,
  createDraftBriefRecord,
  formatRevisionBadge,
  formatRevisionPolicyLabel,
  freezeForProduction,
  requestClientRevision,
  requestPostFreezeChangeOrder,
  startInternalReview,
  uploadDesignVersionAndShareToClient,
} from './policyEngine';

const CURRENT_SECRET = 'current-hmac-secret-minmax-rack-2026';
const PREV_SECRET = 'previous-hmac-secret-minmax-rack-2025';

function sampleBrief() {
  return {
    rdrId: 'RDR-1001',
    correlationId: 'corr-test-1001',
    companyId: 'comp-rack',
    clientName: 'Apex Cold Storage',
    rackSystemType: 'Selective Pallet Rack',
    dimensionsMm: { length: 2700, width: 1100, height: 6000 },
    loadCapacityKgPerLevel: 2000,
    shelfCount: 4,
    referencePhotos: ['site-1.jpg', 'site-2.jpg'],
    clientRequirements: 'Seismic baseplates, 65-85um powder coating.',
    submittedBy: 'Sales Executive',
    submittedByRole: 'STAFF' as const,
  };
}

test('Antigravity HMAC-SHA256 supports dual-key rotation, blocks tamper, stale timestamp, nonce & event_id replay', async () => {
  const nonceStore = createInMemoryNonceStore();
  const keyPair = {
    current: CURRENT_SECRET,
    currentVersion: 'ag-v2',
    previous: PREV_SECRET,
    previousVersion: 'ag-v1',
  };
  const nowIso = '2026-12-20T08:00:00.000Z';
  const nowMs = Date.parse(nowIso);

  // Valid with current key
  const signedCur = await buildSignedDraftBriefWebhook(sampleBrief(), CURRENT_SECRET, {
    timestampIso: nowIso,
    nonce: 'nonce-cur-111111',
    eventId: 'evt-cur-111111',
  });
  const okCur = await verifyAntigravityWebhook(signedCur.rawBody, signedCur.headers, keyPair, nonceStore, nowMs);
  assert.equal(okCur.valid, true);
  assert.equal(okCur.keyVersion, 'ag-v2');

  // Valid with previous key (grace rotation window)
  const signedPrev = await buildSignedDraftBriefWebhook(sampleBrief(), PREV_SECRET, {
    timestampIso: nowIso,
    nonce: 'nonce-prev-222222',
    eventId: 'evt-prev-222222',
  });
  const okPrev = await verifyAntigravityWebhook(signedPrev.rawBody, signedPrev.headers, keyPair, nonceStore, nowMs);
  assert.equal(okPrev.valid, true);
  assert.equal(okPrev.keyVersion, 'ag-v1');

  // Replayed event_id (even with fresh nonce) rejected
  const eventReplay = await verifyAntigravityWebhook(
    signedCur.rawBody,
    { ...signedCur.headers, 'x-ag-nonce': 'nonce-brand-new' },
    keyPair,
    nonceStore,
    nowMs + 1000
  );
  assert.equal(eventReplay.valid, false);
  assert.equal(eventReplay.code, 'REPLAY_DETECTED');

  // Tampered payload rejected
  const tampered = await verifyAntigravityWebhook(
    signedCur.rawBody.replace('Apex Cold Storage', 'Tampered Client'),
    { ...signedCur.headers, 'x-ag-nonce': 'nonce-new-999999', 'x-ag-event-id': 'evt-new-999999' },
    keyPair,
    nonceStore,
    nowMs
  );
  assert.equal(tampered.valid, false);
  assert.equal(tampered.code, 'INVALID_SIGNATURE');

  // Stale timestamp rejected (±5 min tolerance)
  const stale = await verifyAntigravityWebhook(
    signedCur.rawBody,
    { ...signedCur.headers, 'x-ag-nonce': 'nonce-stale-888888', 'x-ag-event-id': 'evt-stale-888888' },
    keyPair,
    nonceStore,
    nowMs + 6 * 60 * 1000
  );
  assert.equal(stale.valid, false);
  assert.equal(stale.code, 'STALE_TIMESTAMP');
});

test('Zero Trust RBAC hides raw cost, margin, and wastage from CLIENT while keeping them for Design/MD', () => {
  const draft = generateAntigravityAiDraftProposal(sampleBrief());
  assert.equal(draft.autoApproved, false);
  assert.equal(draft.autoFrozen, false);

  const internalView = sanitizeAiDraftForRole(draft, 'DEPT_HEAD');
  assert.equal(internalView.internalCostRedacted, false);
  assert.ok(internalView.draftBomEstimate);

  const clientView = sanitizeAiDraftForRole(draft, 'CLIENT');
  assert.equal(clientView.internalCostRedacted, true);
  assert.equal(clientView.draftBomEstimate, undefined);
});

test('Policy Engine enforces full 8-state machine, hasBomEstimate gate, MAX_FREE_REVISIONS = 3, MD step-up, and immutable freeze', () => {
  const brief = sampleBrief();
  let rec = createDraftBriefRecord(brief);
  assert.equal(rec.state, 'DRAFT_BRIEF');
  assert.equal(canCreateFactoryJobCard(rec), false);

  const ai = generateAntigravityAiDraftProposal(brief);
  const aiRes = applyAiDraftReady(rec, ai, undefined, 'ag-v2');
  assert.equal(aiRes.ok, true);
  rec = aiRes.record;
  assert.equal(rec.state, 'AI_DRAFT_READY');

  const ir = startInternalReview(rec, 'Lead Designer', 'DEPT_HEAD');
  assert.equal(ir.ok, true);
  rec = ir.record;
  assert.equal(rec.state, 'INTERNAL_REVIEW');

  // Blocked when hasBomEstimate === false
  const noBom = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Lead Designer',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: false,
    summary: 'Draft missing BOM estimate',
  });
  assert.equal(noBom.ok, false);
  assert.equal(noBom.blockedCode, 'BOM_REQUIRED');

  const v1 = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Lead Designer',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: true,
    summary: 'BOM verified v1',
  });
  assert.equal(v1.ok, true);
  rec = v1.record;
  assert.equal(rec.state, 'CLIENT_REVIEW');
  assert.equal(rec.revisions[0].versionLabel, 'RDR-1001-v1');

  // Revisions 1, 2, 3 transition to REVISION_REQUESTED with exact labels
  assert.equal(formatRevisionPolicyLabel(1), 'Revision 1 of 3 (Free)');
  assert.equal(formatRevisionPolicyLabel(2), 'Revision 2 of 3 (Free)');
  assert.equal(formatRevisionPolicyLabel(3), 'Revision 3 of 3 (Final Free Revision)');

  for (let i = 1; i <= MAX_FREE_REVISIONS; i += 1) {
    const rev = requestClientRevision(rec, {
      requestedBy: 'Apex Cold Storage',
      requestedByRole: 'CLIENT',
      reason: `Revision ${i} adjustment`,
    });
    assert.equal(rev.ok, true);
    rec = rev.record;
    assert.equal(rec.state, 'REVISION_REQUESTED');
    assert.equal(rec.revisionCount, i);
    assert.equal(formatRevisionBadge(rec), `Revision ${i}/3`);

    const reShare = uploadDesignVersionAndShareToClient(rec, {
      actor: 'Lead Designer',
      actorRole: 'DEPT_HEAD',
      bomAttached: true,
      hasBomEstimate: true,
      summary: `Re-upload after revision ${i}`,
    });
    assert.equal(reShare.ok, true);
    rec = reShare.record;
  }

  // Revision #4 blocked -> REVISION_LIMIT_REACHED -> MD_OVERRIDE_REQUIRED
  const rev4 = requestClientRevision(rec, {
    requestedBy: 'Apex Cold Storage',
    requestedByRole: 'CLIENT',
    reason: 'Fourth layout change',
  });
  assert.equal(rev4.ok, false);
  assert.equal(rev4.blockedCode, 'REVISION_LIMIT_EXCEEDED');
  rec = rev4.record;
  assert.equal(rec.state, 'MD_OVERRIDE_REQUIRED');

  const mdOverride = applyMdOverrideStepUp(rec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'PAID_CHANGE_ORDER',
    stepUpMethod: 'PASSKEY',
    stepUpProof: 'PK-VERIFIED-99',
    reason: 'Client approved paid change order fee',
    additionalFeeBdt: 15000,
  });
  assert.equal(mdOverride.ok, true);
  rec = mdOverride.record;
  assert.equal(rec.state, 'INTERNAL_REVIEW');

  const vFinal = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Lead Designer',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: true,
    summary: 'Final layout after paid CO',
  });
  assert.equal(vFinal.ok, true);
  rec = vFinal.record;

  const frozen = freezeForProduction(rec, { actor: 'Managing Director', actorRole: 'MD' });
  assert.equal(frozen.ok, true);
  rec = frozen.record;
  assert.equal(canCreateFactoryJobCard(rec), true);

  // Immutable post-freeze check
  const postEdit = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Lead Designer',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    summary: 'Illegal post-freeze edit',
  });
  assert.equal(postEdit.ok, false);
  assert.equal(postEdit.blockedCode, 'FROZEN_IMMUTABLE');

  const postCo = requestPostFreezeChangeOrder(rec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    reason: 'Post-freeze guard rail addition',
    additionalFeeBdt: 8500,
  });
  assert.equal(postCo.ok, true);
  assert.equal(postCo.record.changeOrders.length, 2);
});

test('Department email routing covers all 10 @minmaxrack.com addresses and Step-Up policy reserves WhatsApp OTP', () => {
  assert.equal(DEPARTMENT_EMAIL_ROUTES.length, 10);
  assert.equal(routeDepartmentEmail('sales@minmaxrack.com').destinationQueue, 'Marketing Lead Queue');
  assert.equal(routeDepartmentEmail('production@minmaxrack.com').unit, 'Factory');
  assert.equal(routeDepartmentEmail('qc@minmaxrack.com').unit, 'Factory');
  assert.equal(routeDepartmentEmail('md@minmaxrack.com').priority, 'critical');

  const normalMethods = getAllowedStepUpMethods(false).map((m) => m.method);
  assert.deepEqual(normalMethods, ['PASSKEY', 'TOTP', 'EMAIL_OTP']);

  const criticalMethods = getAllowedStepUpMethods(true).map((m) => m.method);
  assert.deepEqual(criticalMethods, ['PASSKEY', 'TOTP', 'EMAIL_OTP', 'WHATSAPP_OTP']);
});

test('MAX_FREE_REVISIONS = 3 resists tampering and MD override step-up enforces role, proof length, reason, and fee safety', () => {
  assert.equal(MAX_FREE_REVISIONS, 3);

  const brief = sampleBrief();
  let rec = createDraftBriefRecord(brief);
  rec = applyAiDraftReady(rec, generateAntigravityAiDraftProposal(brief)).record;
  rec = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Design Head',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: true,
    summary: 'Initial v1',
  }).record;

  // Empty revision reason fails with VALIDATION_ERROR and does NOT transition to MD_OVERRIDE_REQUIRED
  const emptyReason = requestClientRevision(rec, {
    requestedBy: 'Apex Cold Storage',
    requestedByRole: 'CLIENT',
    reason: '   ',
  });
  assert.equal(emptyReason.ok, false);
  assert.equal(emptyReason.blockedCode, 'VALIDATION_ERROR');
  assert.equal(emptyReason.record.state, 'CLIENT_REVIEW');

  // Consume all 3 free revisions
  for (let i = 1; i <= 3; i += 1) {
    rec = requestClientRevision(rec, {
      requestedBy: 'Apex Cold Storage',
      requestedByRole: 'CLIENT',
      reason: `Free revision #${i}`,
    }).record;
    rec = uploadDesignVersionAndShareToClient(rec, {
      actor: 'Design Head',
      actorRole: 'DEPT_HEAD',
      bomAttached: true,
      hasBomEstimate: true,
      summary: `Revised layout #${i}`,
    }).record;
  }

  // Even if record.maxFreeRevisions were mutated higher, MAX_FREE_REVISIONS (3) still blocks revision #4
  const tamperedRec = { ...rec, maxFreeRevisions: 99 };
  const rev4 = requestClientRevision(tamperedRec, {
    requestedBy: 'Apex Cold Storage',
    requestedByRole: 'CLIENT',
    reason: 'Attempt #4 with tampered maxFreeRevisions',
  });
  assert.equal(rev4.ok, false);
  assert.equal(rev4.blockedCode, 'REVISION_LIMIT_EXCEEDED');
  assert.equal(rev4.record.state, 'MD_OVERRIDE_REQUIRED');
  assert.equal(rev4.record.revisionCount, 3);
  assert.equal(formatRevisionPolicyLabel(4), 'Revision Limit Reached (MD Override Required)');

  // Verify audit trail captured both REVISION_LIMIT_REACHED and MD_OVERRIDE_REQUIRED
  const newestAudit = rev4.record.auditEvents[0];
  const prevAudit = rev4.record.auditEvents[1];
  assert.equal(newestAudit.event, 'MD_OVERRIDE_REQUIRED');
  assert.equal(newestAudit.oldStatus, 'REVISION_LIMIT_REACHED');
  assert.equal(newestAudit.newStatus, 'MD_OVERRIDE_REQUIRED');
  assert.equal(prevAudit.event, 'REVISION_LIMIT_REACHED');
  assert.equal(prevAudit.oldStatus, 'CLIENT_REVIEW');
  assert.equal(prevAudit.newStatus, 'REVISION_LIMIT_REACHED');

  const lockedRec = rev4.record;

  // Non-MD role blocked
  const nonMd = applyMdOverrideStepUp(lockedRec, {
    actor: 'Design Head',
    actorRole: 'DEPT_HEAD',
    overrideType: 'MD_FREE_OVERRIDE',
    stepUpMethod: 'TOTP',
    stepUpProof: '123456',
    reason: 'Unauthorized override attempt',
  });
  assert.equal(nonMd.ok, false);
  assert.equal(nonMd.blockedCode, 'MD_ROLE_REQUIRED');

  // Short step-up proof (<6 chars) blocked
  const shortProof = applyMdOverrideStepUp(lockedRec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'PAID_CHANGE_ORDER',
    stepUpMethod: 'TOTP',
    stepUpProof: '12345',
    reason: 'Valid reason',
    additionalFeeBdt: 10000,
  });
  assert.equal(shortProof.ok, false);
  assert.equal(shortProof.blockedCode, 'STEP_UP_REQUIRED');

  // Blank audit reason blocked
  const blankReason = applyMdOverrideStepUp(lockedRec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'MD_FREE_OVERRIDE',
    stepUpMethod: 'PASSKEY',
    stepUpProof: 'PK-999999',
    reason: '   ',
  });
  assert.equal(blankReason.ok, false);
  assert.equal(blankReason.blockedCode, 'VALIDATION_ERROR');

  // NaN fee sanitized to 0 on PAID_CHANGE_ORDER
  const nanFee = applyMdOverrideStepUp(lockedRec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'PAID_CHANGE_ORDER',
    stepUpMethod: 'WHATSAPP_OTP',
    stepUpProof: '987654',
    reason: 'Approved with NaN fee guard check',
    additionalFeeBdt: Number.NaN,
  });
  assert.equal(nanFee.ok, true);
  assert.equal(nanFee.record.changeOrders[0].additionalFeeBdt, 0);

  // Valid MD_FREE_OVERRIDE sets fee to 0 and returns to INTERNAL_REVIEW
  const freeOverride = applyMdOverrideStepUp(lockedRec, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'MD_FREE_OVERRIDE',
    stepUpMethod: 'EMAIL_OTP',
    stepUpProof: '654321',
    reason: 'Strategic client goodwill override',
    additionalFeeBdt: 99999,
  });
  assert.equal(freeOverride.ok, true);
  assert.equal(freeOverride.record.state, 'INTERNAL_REVIEW');
  assert.equal(freeOverride.record.changeOrders[0].additionalFeeBdt, 0);
  assert.equal(freeOverride.record.auditEvents[0].event, 'MD_FREE_OVERRIDE_APPROVED');
  assert.equal(freeOverride.record.auditEvents[0].keyVersion, 'stepup-email_otp');

  // After re-sharing to CLIENT_REVIEW, revision #5 still locks at MD_OVERRIDE_REQUIRED
  const reShared = uploadDesignVersionAndShareToClient(freeOverride.record, {
    actor: 'Design Head',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: true,
    summary: 'Post-override design share',
  }).record;
  const rev5 = requestClientRevision(reShared, {
    requestedBy: 'Apex Cold Storage',
    requestedByRole: 'CLIENT',
    reason: 'Another layout change after override',
  });
  assert.equal(rev5.ok, false);
  assert.equal(rev5.blockedCode, 'REVISION_LIMIT_EXCEEDED');
  assert.equal(rev5.record.state, 'MD_OVERRIDE_REQUIRED');
});

test('Revision #4 MD_OVERRIDE_REQUIRED and MD override approval maintain a tamper-evident SHA-256 audit chain', async () => {
  const { appendAuditLog, verifyAuditChain } = await import('./auditTrail');
  const brief = sampleBrief();
  let rec = createDraftBriefRecord(brief);
  rec = applyAiDraftReady(rec, generateAntigravityAiDraftProposal(brief)).record;
  rec = uploadDesignVersionAndShareToClient(rec, {
    actor: 'Design Head',
    actorRole: 'DEPT_HEAD',
    bomAttached: true,
    hasBomEstimate: true,
    summary: 'v1 with BOM',
  }).record;

  for (let i = 1; i <= MAX_FREE_REVISIONS; i += 1) {
    rec = requestClientRevision(rec, {
      requestedBy: 'Apex Cold Storage',
      requestedByRole: 'CLIENT',
      reason: `Rev ${i}`,
    }).record;
    rec = uploadDesignVersionAndShareToClient(rec, {
      actor: 'Design Head',
      actorRole: 'DEPT_HEAD',
      bomAttached: true,
      hasBomEstimate: true,
      summary: `v${i + 1}`,
    }).record;
  }

  const rev4 = requestClientRevision(rec, {
    requestedBy: 'Apex Cold Storage',
    requestedByRole: 'CLIENT',
    reason: 'Fourth change request',
  });
  assert.equal(rev4.ok, false);
  assert.equal(rev4.record.state, 'MD_OVERRIDE_REQUIRED');

  const mdApproved = applyMdOverrideStepUp(rev4.record, {
    actor: 'Managing Director',
    actorRole: 'MD',
    overrideType: 'PAID_CHANGE_ORDER',
    stepUpMethod: 'PASSKEY',
    stepUpProof: 'PK-VERIFIED-42',
    reason: 'Paid change order verified',
    additionalFeeBdt: 12500,
  });
  assert.equal(mdApproved.ok, true);

  let chain = appendAuditLog([], {
    actorId: 'usr-client',
    actorName: 'Apex Cold Storage',
    actorRole: 'STAFF',
    action: 'ESCALATE',
    entityType: 'RdrPolicyTransition',
    entityId: rev4.record.rdrCode,
    summary: 'REVISION_LIMIT_REACHED -> MD_OVERRIDE_REQUIRED on revision #4',
    oldValue: { state: 'CLIENT_REVIEW' },
    newValue: { state: 'MD_OVERRIDE_REQUIRED' },
  });
  chain = appendAuditLog(chain, {
    actorId: 'usr-md',
    actorName: 'Managing Director',
    actorRole: 'MD',
    action: 'APPROVE',
    entityType: 'RdrPolicyTransition',
    entityId: mdApproved.record.rdrCode,
    summary: 'MD_PAID_CHANGE_ORDER_APPROVED via PASSKEY step-up',
    oldValue: { state: 'MD_OVERRIDE_REQUIRED' },
    newValue: { state: 'INTERNAL_REVIEW', additionalFeeBdt: 12500 },
  });

  const validResult = verifyAuditChain(chain);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.totalEntries, 2);

  // Tampering with the fee amount must break the SHA-256 hash chain
  const tamperedChain = [
    chain[0],
    {
      ...chain[1],
      newValue: { state: 'INTERNAL_REVIEW', additionalFeeBdt: 0 },
    },
  ];
  const invalidResult = verifyAuditChain(tamperedChain);
  assert.equal(invalidResult.valid, false);
  assert.equal(invalidResult.brokenAtSequence, 2);
});

test('validateSafeWebhookUrl enforces HTTPS and blocks private/loopback targets; maskWebhookToken hides raw secrets', async () => {
  const { validateSafeWebhookUrl, maskWebhookToken } = await import('./antigravityBridge');

  const okUrl = validateSafeWebhookUrl('https://bridge.antigravity.minmaxbd.net/v1/webhook/minmax-rack-industry');
  assert.equal(okUrl.valid, true);
  assert.equal(okUrl.normalizedUrl, 'https://bridge.antigravity.minmaxbd.net/v1/webhook/minmax-rack-industry');

  assert.equal(validateSafeWebhookUrl('http://bridge.example.com/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://localhost:3000/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://127.0.0.1/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateSafeWebhookUrl('https://10.0.0.5/internal').valid, false);
  assert.equal(validateSafeWebhookUrl('https://192.168.1.10/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://user:pass@bridge.example.com/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://api.internal/hook').valid, false);

  assert.equal(maskWebhookToken(''), null);
  assert.equal(maskWebhookToken('abc'), '••••••••');
  assert.equal(maskWebhookToken('ag_live_secret_token_9f2a'), '••••••••9f2a');
});



