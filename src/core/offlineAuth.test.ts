import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_MAX_FAILED_ATTEMPTS,
  OFFLINE_MAX_VALIDITY_MS,
  buildQuickReplyContent,
  classifySyncHttpStatus,
  computeOfflineExpiryIso,
  createClientEventId,
  evaluateFailedPinAttempt,
  isAuthRevokedStatus,
  isOfflineSessionExpired,
  isValidOfflinePin,
  sanitizePlainText,
} from './offlineAuth.js';

test('isValidOfflinePin accepts 4 to 6 digits only', () => {
  assert.equal(isValidOfflinePin('1234'), true);
  assert.equal(isValidOfflinePin('12345'), true);
  assert.equal(isValidOfflinePin('009876'), true);
  assert.equal(isValidOfflinePin('123'), false);
  assert.equal(isValidOfflinePin('1234567'), false);
  assert.equal(isValidOfflinePin('12ab'), false);
  assert.equal(isValidOfflinePin(''), false);
});

test('isOfflineSessionExpired enforces 7-day offline expiry window', () => {
  const now = Date.parse('2026-12-01T10:00:00.000Z');
  const expiry = computeOfflineExpiryIso(now, OFFLINE_MAX_VALIDITY_MS);
  assert.equal(isOfflineSessionExpired(expiry, now + OFFLINE_MAX_VALIDITY_MS - 1), false);
  assert.equal(isOfflineSessionExpired(expiry, now + OFFLINE_MAX_VALIDITY_MS), true);
  assert.equal(isOfflineSessionExpired('not-a-date', now), true);
});

test('evaluateFailedPinAttempt locks out strictly at 5th failed attempt', () => {
  let state = evaluateFailedPinAttempt(0);
  assert.deepEqual(state, { failedAttempts: 1, attemptsRemaining: 4, lockedOut: false });

  state = evaluateFailedPinAttempt(3);
  assert.deepEqual(state, { failedAttempts: 4, attemptsRemaining: 1, lockedOut: false });

  state = evaluateFailedPinAttempt(4, OFFLINE_MAX_FAILED_ATTEMPTS);
  assert.deepEqual(state, { failedAttempts: 5, attemptsRemaining: 0, lockedOut: true });
});

test('createClientEventId generates unique prefixed IDs', () => {
  const a = createClientEventId('mut');
  const b = createClientEventId('mut');
  assert.ok(a.startsWith('mut_'));
  assert.ok(b.startsWith('mut_'));
  assert.notEqual(a, b);
});

test('classifySyncHttpStatus and isAuthRevokedStatus map responses properly', () => {
  assert.equal(classifySyncHttpStatus(200), 'SYNCED');
  assert.equal(classifySyncHttpStatus(201), 'SYNCED');
  assert.equal(classifySyncHttpStatus(401), 'REVOKED');
  assert.equal(classifySyncHttpStatus(403), 'REVOKED');
  assert.equal(classifySyncHttpStatus(409), 'CONFLICT');
  assert.equal(classifySyncHttpStatus(422), 'CONFLICT');
  assert.equal(classifySyncHttpStatus(503), 'PENDING_SYNC');
  assert.equal(isAuthRevokedStatus(401), true);
  assert.equal(isAuthRevokedStatus(403), true);
  assert.equal(isAuthRevokedStatus(500), false);
});

test('sanitizePlainText and buildQuickReplyContent strip HTML safely and append signature', () => {
  assert.equal(sanitizePlainText('<b>Hello</b> world'), 'Hello world');
  const reply = buildQuickReplyContent({
    templateSubject: 'Re: <i>Pallet Dispatch</i>',
    templateBody: 'Thank you for your order.<script>x()</script>',
    includeSignature: true,
    signatureText: 'Operations Desk\nMinMax Rack Industry Ltd.',
  });
  assert.equal(reply.subject, 'Re: Pallet Dispatch');
  assert.ok(reply.body.includes('Thank you for your order.'));
  assert.ok(!reply.body.includes('<script>'));
  assert.ok(reply.body.includes('--\nOperations Desk\nMinMax Rack Industry Ltd.'));
});
