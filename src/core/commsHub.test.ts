import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildSafeMailtoUrl,
  buildSafeWaMeUrl,
  canAccessEmailMessage,
  canAccessWhatsappMessage,
  canSendComms,
  getAccessibleMailboxes,
  groupEmailThreads,
  groupWhatsappThreads,
  interpolateWhatsappTemplate,
  normalizePhoneToWaDigits,
  normalizeWhatsappShortcut,
  PREBUILT_WHATSAPP_TEMPLATES,
  sanitizeWhatsappTemplateInput,
} from './commsHub';
import {
  safeTokenEquals,
  validateSafeHttpsRelayUrl,
  verifyMetaWhatsappSignature,
} from '../server/commsHubCrypto';

test('normalizePhoneToWaDigits converts Bangladesh local and international formats', () => {
  assert.equal(normalizePhoneToWaDigits('01711-223344'), '8801711223344');
  assert.equal(normalizePhoneToWaDigits('+880 1711 223344'), '8801711223344');
  assert.equal(normalizePhoneToWaDigits('008801711223344'), '8801711223344');
  assert.equal(normalizePhoneToWaDigits('12345'), null);
  assert.equal(normalizePhoneToWaDigits(''), null);
});

test('buildSafeWaMeUrl and buildSafeMailtoUrl reject unsafe or invalid targets', () => {
  assert.equal(
    buildSafeWaMeUrl('01711223344', 'Hello MinMax'),
    'https://wa.me/8801711223344?text=Hello%20MinMax',
  );
  assert.equal(buildSafeWaMeUrl('javascript:alert(1)', 'hi'), null);
  assert.equal(
    buildSafeMailtoUrl('sales@minmaxbd.net', 'Quote #12', 'Please review'),
    'mailto:sales@minmaxbd.net?subject=Quote+%2312&body=Please+review',
  );
  assert.equal(buildSafeMailtoUrl('javascript:alert(1)', 'x', 'y'), null);
});

test('getAccessibleMailboxes scopes department mailboxes strictly by role and department', () => {
  const salesStaff = {
    email: 'sohel@minmaxbd.net',
    departmentId: 'dept-sales',
    role: 'STAFF' as const,
    nameEn: 'Sohel',
  };
  const salesBoxes = getAccessibleMailboxes(salesStaff).map((b) => b.email);
  assert.deepEqual(salesBoxes, ['sohel@minmaxbd.net', 'sales@minmaxbd.net']);

  const mdUser = {
    email: 'md@minmaxbd.net',
    departmentId: 'dept-mgmt',
    role: 'MD' as const,
    nameEn: 'MD',
  };
  const mdBoxes = getAccessibleMailboxes(mdUser).map((b) => b.email);
  assert.ok(mdBoxes.includes('info@minmaxbd.net'));
  assert.ok(mdBoxes.includes('sales@minmaxbd.net'));
  assert.ok(mdBoxes.includes('accounts@minmaxbd.net'));
  assert.ok(mdBoxes.includes('hr@minmaxbd.net'));
});

test('RBAC prevents cross-department email/WhatsApp access and read-only sends', () => {
  const hrStaff = {
    id: 'emp-hr-1',
    email: 'hr1@minmaxbd.net',
    departmentId: 'dept-hr',
    role: 'STAFF' as const,
    nameEn: 'HR Staff',
  };
  assert.equal(
    canAccessEmailMessage(hrStaff, {
      mailboxEmail: 'sales@minmaxbd.net',
      fromEmail: 'buyer@client.com',
      toEmail: 'sales@minmaxbd.net',
      ownerUserId: 'emp-sales-1',
      departmentId: 'dept-sales',
    }),
    false,
  );
  assert.equal(
    canAccessEmailMessage(hrStaff, {
      mailboxEmail: 'hr@minmaxbd.net',
      fromEmail: 'applicant@mail.com',
      toEmail: 'hr@minmaxbd.net',
      ownerUserId: null,
      departmentId: 'dept-hr',
    }),
    true,
  );
  assert.equal(
    canAccessWhatsappMessage(hrStaff, { senderUserId: 'emp-sales-1', departmentId: 'dept-sales' }),
    false,
  );
  assert.equal(
    canAccessWhatsappMessage(hrStaff, { senderUserId: 'emp-hr-2', departmentId: 'dept-hr' }),
    true,
  );
  assert.equal(canSendComms({ role: 'INTERNAL_AUDIT' }), false);
  assert.equal(canSendComms({ role: 'EXTERNAL_AUDITOR' }), false);
  assert.equal(canSendComms({ role: 'STAFF' }), true);
});

test('groupEmailThreads and groupWhatsappThreads sort latest first and count unread', () => {
  const threads = groupEmailThreads(
    [
      {
        id: 'e1',
        threadId: 't1',
        direction: 'inbound',
        mailboxEmail: 'sales@minmaxbd.net',
        departmentId: 'dept-sales',
        fromEmail: 'a@b.com',
        fromName: 'Buyer',
        toEmail: 'sales@minmaxbd.net',
        subject: 'RFQ',
        bodyText: 'Hi',
        status: 'received',
        deliveryMode: 'inbound_webhook',
        providerNote: null,
        externalMessageId: null,
        ownerUserId: null,
        readByUserIds: [],
        createdAt: '2026-01-01T10:00:00.000Z',
      },
      {
        id: 'e2',
        threadId: 't1',
        direction: 'outbound',
        mailboxEmail: 'sales@minmaxbd.net',
        departmentId: 'dept-sales',
        fromEmail: 'sales@minmaxbd.net',
        fromName: 'Sales',
        toEmail: 'a@b.com',
        subject: 'Re: RFQ',
        bodyText: 'Sent quote',
        status: 'queued_local',
        deliveryMode: 'queued_local',
        providerNote: null,
        externalMessageId: null,
        ownerUserId: 'u1',
        readByUserIds: ['u1'],
        createdAt: '2026-01-01T11:00:00.000Z',
      },
    ],
    'u1',
  );
  assert.equal(threads.length, 1);
  assert.equal(threads[0].messageCount, 2);
  assert.equal(threads[0].unreadCount, 1);
  assert.equal(threads[0].latestMessage.id, 'e2');

  const waThreads = groupWhatsappThreads([
    {
      id: 'w1',
      contactPhone: '01711223344',
      contactName: 'Karim',
      direction: 'outbound',
      bodyText: 'First',
      status: 'queued_local',
      deliveryMode: 'queued_local',
      providerNote: null,
      externalMessageId: null,
      departmentId: 'dept-sales',
      senderUserId: 'u1',
      senderName: 'Sohel',
      createdAt: '2026-01-01T09:00:00.000Z',
    },
    {
      id: 'w2',
      contactPhone: '8801711223344',
      contactName: '8801711223344',
      direction: 'inbound',
      bodyText: 'Reply',
      status: 'received',
      deliveryMode: 'inbound_webhook',
      providerNote: null,
      externalMessageId: null,
      departmentId: 'dept-sales',
      senderUserId: null,
      senderName: null,
      createdAt: '2026-01-01T10:00:00.000Z',
    },
  ]);
  assert.equal(waThreads.length, 1);
  assert.equal(waThreads[0].contactName, 'Karim');
  assert.equal(waThreads[0].messageCount, 2);
});

test('verifyMetaWhatsappSignature fails closed without secret and validates HMAC-SHA256', () => {
  const payload = JSON.stringify({ object: 'whatsapp_business_account' });
  const secret = 'test-secret-123';
  const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

  assert.equal(verifyMetaWhatsappSignature(payload, sig, []).valid, false);
  assert.equal(verifyMetaWhatsappSignature(payload, 'sha256=deadbeef', [secret]).valid, false);
  assert.equal(verifyMetaWhatsappSignature(payload, sig, ['old-secret', secret]).valid, true);
  assert.equal(safeTokenEquals('abc', 'abc'), true);
  assert.equal(safeTokenEquals('abc', 'abd'), false);
});

test('validateSafeHttpsRelayUrl blocks http and loopback/private targets', () => {
  assert.equal(validateSafeHttpsRelayUrl('http://relay.example.com/send'), null);
  assert.equal(validateSafeHttpsRelayUrl('https://127.0.0.1/send'), null);
  assert.equal(validateSafeHttpsRelayUrl('https://192.168.1.10/send'), null);
  assert.equal(validateSafeHttpsRelayUrl('https://169.254.169.254/latest'), null);
  assert.equal(validateSafeHttpsRelayUrl('https://localhost:8443/send'), null);
  assert.ok(validateSafeHttpsRelayUrl('https://relay.minmaxbd.net/v1/email'));
});

test('WhatsApp quick-response templates validate, strip HTML, normalize shortcuts, and interpolate vars', () => {
  assert.ok(PREBUILT_WHATSAPP_TEMPLATES.length >= 6);
  for (const tpl of PREBUILT_WHATSAPP_TEMPLATES) {
    const check = sanitizeWhatsappTemplateInput(tpl);
    assert.equal(check.ok, true, `Built-in template invalid: ${tpl.name}`);
  }
  assert.equal(normalizeWhatsappShortcut('Quote Ready!'), '/quoteready');
  assert.equal(normalizeWhatsappShortcut('/dispatch'), '/dispatch');

  const sanitized = sanitizeWhatsappTemplateInput({
    name: '<b>Dispatch Alert</b>',
    category: 'dispatch',
    shortcut: 'dc',
    body: '<script>alert(1)</script>Order {{order_no}} ships to {{client_name}}.',
  });
  assert.equal(sanitized.ok, true);
  if (sanitized.ok) {
    assert.equal(sanitized.data.name, 'bDispatch Alert/b');
    assert.equal(sanitized.data.shortcut, '/dc');
    assert.equal(/<script/i.test(sanitized.data.body), false);
    assert.deepEqual(sanitized.data.variables, ['order_no', 'client_name']);
    assert.equal(
      interpolateWhatsappTemplate(sanitized.data.body, { order_no: 'PO-9', client_name: 'Karim' }),
      'Order PO-9 ships to Karim.',
    );
  }
  assert.equal(sanitizeWhatsappTemplateInput({ name: 'A', body: 'hi' }).ok, false);
});
