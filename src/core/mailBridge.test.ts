import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAdminMailBridgeTokens,
  extractDraftTaskFromEmail,
  extractTemplateVariables,
  findForbiddenPasswordKey,
  getScopesForProvider,
  isValidOfficialEmail,
  sanitizeCannedTemplateInput,
  sanitizeSignatureHtml,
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
