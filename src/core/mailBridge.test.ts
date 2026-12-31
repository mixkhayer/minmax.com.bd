import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTemplateUsageIncrement,
  buildCannedTemplateExportBundle,
  buildDefaultTemplatePreviewValues,
  canAdminMailBridgeTokens,
  computeCannedTemplateStats,
  extractDraftTaskFromEmail,
  extractTemplateVariables,
  filterAndSortCannedTemplates,
  findForbiddenPasswordKey,
  formatRelativeUsageTime,
  getScopesForProvider,
  interpolateTemplateText,
  isValidOfficialEmail,
  normalizeTemplateTags,
  parseAndValidateCannedTemplateImportJson,
  PREBUILT_EMAIL_TEMPLATES,
  renderTemplatePreviewSegments,
  resolveTemplateColor,
  sanitizeCannedTemplateInput,
  sanitizeSignatureHtml,
  selectMissingBuiltInEmailTemplates,
  toMailBridgeAdminTokenView,
} from './mailBridge.ts';

test('findForbiddenPasswordKey blocks raw password fields at any nesting depth', () => {
  assert.equal(findForbiddenPasswordKey({ officialEmail: 'a@minmaxrack.com', provider: 'microsoft_graph' }), null);
  assert.equal(findForbiddenPasswordKey({ password: 'secret' }), 'password');
  assert.equal(findForbiddenPasswordKey({ nested: { smtp_password: 'abc' } }), 'smtp_password');
  assert.equal(findForbiddenPasswordKey({ auth: { imapPassword: 'xyz' } }), 'imapPassword');
});

test('sanitizeSignatureHtml strips script tags, event handlers, and javascript URIs', () => {
  const dirty =
    '<p onclick="alert(1)">Regards</p><script>steal()</script><a href="javascript:void(0)">Link</a>';
  const clean = sanitizeSignatureHtml(dirty);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/onclick=/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.match(clean, /Regards/);
});

test('extractDraftTaskFromEmail detects priority and deadline without auto-creating tasks', () => {
  const extracted = extractDraftTaskFromEmail({
    senderEmail: 'buyer@client.com',
    subject: 'RE: Urgent Tender RFQ submission',
    bodyText: 'Please submit updated racking quote before 2026-12-30.',
  });
  assert.equal(extracted.suggestedPriority, 'urgent');
  assert.equal(extracted.suggestedDeadline, '2026-12-30');
  assert.equal(extracted.confidenceLabel, 'High');
  assert.match(extracted.suggestedTitle, /Tender RFQ/i);
});

test('email validation, RBAC admin guard, and admin token projection omit signature content', () => {
  assert.equal(isValidOfficialEmail('ops@minmaxrack.com'), true);
  assert.equal(isValidOfficialEmail('not-an-email'), false);
  assert.equal(canAdminMailBridgeTokens({ role: 'MD' }), true);
  assert.equal(canAdminMailBridgeTokens({ role: 'IT_ADMIN' }), true);
  assert.equal(canAdminMailBridgeTokens({ role: 'STAFF' }), false);

  const view = toMailBridgeAdminTokenView({
    id: 'mb-1',
    userId: 'u1',
    userName: 'Alice',
    departmentId: 'dept-sales',
    officialEmail: 'alice@minmaxrack.com',
    provider: 'microsoft_graph',
    signatureText: 'PRIVATE SIGNATURE',
    signatureHtml: '<b>PRIVATE</b>',
    signatureMode: 'html',
    tokenHash: 'secret-sha256-hash',
    tokenFingerprint: 'mmbr_1••••abcd',
    tokenScopes: ['Mail.ReadBasic'],
    status: 'active',
    createdAt: '2026-12-23T00:00:00Z',
    updatedAt: '2026-12-23T00:00:00Z',
  });
  assert.equal('tokenHash' in view, false);
  assert.equal('signatureHtml' in view, false);
  assert.equal('signatureText' in view, false);
});

test('getScopesForProvider supports Microsoft Graph, Apple Sign-In, and Server Relay without Google OAuth', () => {
  assert.ok(getScopesForProvider('microsoft_graph').includes('Mail.ReadBasic'));
  assert.ok(getScopesForProvider('apple_signin').includes('openid.relay'));
  assert.ok(getScopesForProvider('server_relay').includes('relay.send_signed'));
});

test('sanitizeCannedTemplateInput strips unsafe markup and extracts placeholder variables', () => {
  assert.deepEqual(extractTemplateVariables('Hi {{client_name}}, RFQ {{quote_no}} for {{client_name}}'), [
    'client_name',
    'quote_no',
  ]);
  const bad = sanitizeCannedTemplateInput({ name: 'x', subject: 'Hi', body: 'Hello' });
  assert.equal(bad.ok, false);

  const ok = sanitizeCannedTemplateInput({
    name: 'RFQ Follow-up',
    category: 'sales_rfq',
    subject: 'Update on {{quote_no}}',
    body: '<script>evil()</script>Hello {{client_name}}, your revised BOQ is ready.',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(/<script/i.test(ok.data.body), false);
    assert.deepEqual(ok.data.variables, ['quote_no', 'client_name']);
  }
});

test('renderTemplatePreviewSegments and interpolateTemplateText resolve and highlight variables safely', () => {
  const defaults = buildDefaultTemplatePreviewValues(['client_name', 'quote_no', 'custom_note']);
  assert.equal(defaults.client_name, 'Pacific Jeans Ltd.');
  assert.equal(defaults.quote_no, 'RFQ-2026-0418');

  const segments = renderTemplatePreviewSegments(
    'Dear {{client_name}}, ref {{quote_no}} — {{missing_var}}.',
    { client_name: 'BSRM Ltd.', quote_no: 'QT-90', missing_var: '' },
  );
  assert.deepEqual(
    segments.map((s) => ({ kind: s.kind, text: s.text })),
    [
      { kind: 'text', text: 'Dear ' },
      { kind: 'resolved', text: 'BSRM Ltd.' },
      { kind: 'text', text: ', ref ' },
      { kind: 'resolved', text: 'QT-90' },
      { kind: 'text', text: ' — ' },
      { kind: 'missing', text: '{{missing_var}}' },
      { kind: 'text', text: '.' },
    ],
  );

  assert.equal(
    interpolateTemplateText('Dear {{client_name}}, ref {{quote_no}}.', {
      client_name: 'BSRM Ltd.',
      quote_no: 'QT-90',
    }),
    'Dear BSRM Ltd., ref QT-90.',
  );
});

test('filterAndSortCannedTemplates, applyTemplateUsageIncrement, computeCannedTemplateStats, and formatRelativeUsageTime', () => {
  const base = [
    {
      id: 't1',
      ownerUserId: 'u1',
      name: 'RFQ Acknowledgement',
      category: 'sales_rfq' as const,
      subject: 'Re: {{quote_no}}',
      body: 'We received your racking inquiry.',
      variables: ['quote_no'],
      updatedAt: '2026-12-20T10:00:00.000Z',
      usageCount: 2,
      quickReplyCount: 2,
      previewInsertCount: 0,
      copyCount: 1,
    },
    {
      id: 't2',
      ownerUserId: 'u1',
      name: 'Dispatch Gate Pass',
      category: 'dispatch' as const,
      subject: 'Dispatch Scheduled',
      body: 'Truck leaves Hotapara plant.',
      variables: ['delivery_date'],
      updatedAt: '2026-12-22T10:00:00.000Z',
      usageCount: 7,
      quickReplyCount: 4,
      previewInsertCount: 3,
      copyCount: 2,
    },
  ];

  // Category label keyword search
  assert.deepEqual(
    filterAndSortCannedTemplates(base, { category: 'all', query: 'sales / rfq' }).map((t) => t.id),
    ['t1'],
  );
  // Variable search
  assert.deepEqual(
    filterAndSortCannedTemplates(base, { category: 'all', query: 'delivery_date' }).map((t) => t.id),
    ['t2'],
  );
  // Sort by most used
  assert.deepEqual(
    filterAndSortCannedTemplates(base, { category: 'all', query: '', sortBy: 'most_used' }).map((t) => t.id),
    ['t2', 't1'],
  );
  // Sort alphabetically
  assert.deepEqual(
    filterAndSortCannedTemplates(base, { category: 'all', query: '', sortBy: 'name' }).map((t) => t.id),
    ['t2', 't1'],
  );

  // Usage increments
  const afterQuick = applyTemplateUsageIncrement(base[0], 'quick_reply', '2026-12-24T12:00:00.000Z');
  assert.equal(afterQuick.usageCount, 3);
  assert.equal(afterQuick.quickReplyCount, 3);
  const afterPreview = applyTemplateUsageIncrement(afterQuick, 'preview_insert', '2026-12-24T12:05:00.000Z');
  assert.equal(afterPreview.usageCount, 4);
  assert.equal(afterPreview.previewInsertCount, 1);
  const afterCopy = applyTemplateUsageIncrement(afterPreview, 'copy', '2026-12-24T12:06:00.000Z');
  assert.equal(afterCopy.usageCount, 4);
  assert.equal(afterCopy.copyCount, 2);

  // Stats summary
  const stats = computeCannedTemplateStats([afterCopy, base[1]]);
  assert.equal(stats.totalTemplates, 2);
  assert.equal(stats.totalInsertions, 11);
  assert.equal(stats.totalCopies, 4);
  assert.equal(stats.mostUsedTemplateId, 't2');
  assert.equal(stats.maxUsageCount, 7);
  assert.equal(stats.categoryCounts.sales_rfq, 1);
  assert.equal(stats.categoryCounts.dispatch, 1);

  // Relative time formatting
  const refNow = Date.parse('2026-12-24T12:10:00.000Z');
  assert.equal(formatRelativeUsageTime(null, refNow), 'Never used');
  assert.equal(formatRelativeUsageTime('2026-12-24T12:09:40.000Z', refNow), 'Just now');
  assert.equal(formatRelativeUsageTime('2026-12-24T12:05:00.000Z', refNow), '5m ago');
  assert.equal(formatRelativeUsageTime('2026-12-24T09:10:00.000Z', refNow), '3h ago');
  assert.equal(formatRelativeUsageTime('2026-12-21T12:10:00.000Z', refNow), '3d ago');
});

test('buildCannedTemplateExportBundle and parseAndValidateCannedTemplateImportJson enforce portability and Zero-Trust checks', () => {
  const bundle = buildCannedTemplateExportBundle(
    [
      {
        id: 'mct-123',
        ownerUserId: 'secret-owner',
        name: 'Site Visit Confirmation',
        category: 'dispatch',
        subject: 'Site Visit for {{client_name}}',
        body: 'Confirmed for {{date}}.',
        variables: ['client_name', 'date'],
        updatedAt: '2026-12-24T00:00:00.000Z',
      },
    ],
    '2026-12-24T12:00:00.000Z',
  );
  assert.equal(bundle.schema, 'minmax.mail-bridge.templates.v1');
  assert.equal(bundle.count, 1);
  assert.equal('ownerUserId' in bundle.templates[0], false);
  assert.equal('id' in bundle.templates[0], false);

  const imported = parseAndValidateCannedTemplateImportJson(JSON.stringify(bundle));
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.valid.length, 1);
    assert.equal(imported.rejected.length, 0);
    assert.deepEqual(imported.valid[0].variables, ['client_name', 'date']);
  }

  // Reject forbidden password keys
  const blocked = parseAndValidateCannedTemplateImportJson(
    JSON.stringify([{ name: 'Bad', category: 'general', subject: 'Hi', body: 'Hello world', password: 'secret' }]),
  );
  assert.equal(blocked.ok, false);

  // Partial import: sanitizes script tags and reports invalid rows cleanly
  const partial = parseAndValidateCannedTemplateImportJson(
    JSON.stringify([
      { name: 'X', subject: 'S', body: 'too short' },
      { name: 'Clean Reply', category: 'sales_rfq', subject: 'Re: {{quote_no}}', body: '<script>x()</script>Hello {{client_name}}, attached quote.' },
    ]),
  );
  assert.equal(partial.ok, true);
  if (partial.ok) {
    assert.equal(partial.valid.length, 1);
    assert.equal(partial.rejected.length, 1);
    assert.equal(/<script/i.test(partial.valid[0].body), false);
  }
});

test('custom tags, color-coded filtering, stats, and JSON export/import preserve color and tags', () => {
  assert.deepEqual(
    normalizeTemplateTags(['  RFQ  ', 'Cold Chain', 'rfq', '<urgent>!', 'a', 'b', 'c', 'd', 'e', 'f']),
    ['rfq', 'cold-chain', 'urgent', 'a', 'b', 'c', 'd', 'e'],
  );

  const tplA = {
    id: 'c1',
    ownerUserId: 'u1',
    name: 'Cold Chain RFQ',
    category: 'sales_rfq' as const,
    color: 'sky' as const,
    tags: ['cold-chain', 'urgent'],
    subject: 'Cold Storage Quote',
    body: 'Attached drive-in cold chain BOQ.',
    variables: [],
    updatedAt: '2026-12-24T08:00:00.000Z',
  };
  const tplB = {
    id: 'c2',
    ownerUserId: 'u1',
    name: 'SLA Escalation',
    category: 'support_sla' as const,
    tags: ['vip', 'urgent'],
    subject: 'Priority Support',
    body: 'Engineer dispatched.',
    variables: [],
    updatedAt: '2026-12-24T09:00:00.000Z',
  };

  assert.equal(resolveTemplateColor(tplA), 'sky');
  assert.equal(resolveTemplateColor(tplB), 'rose');

  assert.deepEqual(
    filterAndSortCannedTemplates([tplA, tplB], { category: 'all', color: 'sky', query: '' }).map((t) => t.id),
    ['c1'],
  );
  assert.deepEqual(
    filterAndSortCannedTemplates([tplA, tplB], { category: 'all', tag: 'vip', query: '' }).map((t) => t.id),
    ['c2'],
  );
  assert.deepEqual(
    filterAndSortCannedTemplates([tplA, tplB], { category: 'all', query: 'cold-chain' }).map((t) => t.id),
    ['c1'],
  );

  const stats = computeCannedTemplateStats([tplA, tplB]);
  assert.equal(stats.colorCounts.sky, 1);
  assert.equal(stats.colorCounts.rose, 1);
  assert.equal(stats.tagCounts.urgent, 2);
  assert.equal(stats.tagCounts['cold-chain'], 1);

  const bundle = buildCannedTemplateExportBundle([tplA, tplB], '2026-12-24T12:00:00.000Z');
  const parsed = parseAndValidateCannedTemplateImportJson(JSON.stringify(bundle));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.valid[0].color, 'sky');
    assert.deepEqual(parsed.valid[0].tags, ['cold-chain', 'urgent']);
    assert.equal(parsed.valid[1].color, 'rose');
    assert.deepEqual(parsed.valid[1].tags, ['vip', 'urgent']);
  }
});

test('pre-built professional quote and follow-up email templates validate cleanly without duplicates', () => {
  assert.ok(PREBUILT_EMAIL_TEMPLATES.length >= 6);
  const seenNames = new Set<string>();
  for (const tpl of PREBUILT_EMAIL_TEMPLATES) {
    const lower = tpl.name.trim().toLowerCase();
    assert.equal(seenNames.has(lower), false, `Duplicate pre-built template name: ${tpl.name}`);
    seenNames.add(lower);
    const checked = sanitizeCannedTemplateInput({
      name: tpl.name,
      category: tpl.category,
      color: tpl.color,
      tags: tpl.tags,
      subject: tpl.subject,
      body: tpl.body,
    });
    assert.equal(checked.ok, true, `Invalid pre-built email template: ${tpl.name}`);
  }
  const missing = selectMissingBuiltInEmailTemplates([{ name: PREBUILT_EMAIL_TEMPLATES[0].name }]);
  assert.equal(missing.length, PREBUILT_EMAIL_TEMPLATES.length - 1);
  assert.equal(selectMissingBuiltInEmailTemplates(PREBUILT_EMAIL_TEMPLATES).length, 0);
});
