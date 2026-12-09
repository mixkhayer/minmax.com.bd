import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComplaintTicketNumber,
  formatComplaintStatusLabel,
  normalizePublicRoutePath,
  validateConsultationSubmissionInput,
  validateCustomerComplaintInput,
} from './publicPortal';

test('buildComplaintTicketNumber produces padded sequential ticket IDs', () => {
  assert.equal(buildComplaintTicketNumber(0), 'CMP-2026-0201');
  assert.equal(buildComplaintTicketNumber(14), 'CMP-2026-0215');
});

test('validateCustomerComplaintInput validates required fields and honeypot', () => {
  assert.deepEqual(
    validateCustomerComplaintInput({ website_hp: 'http://spam.example' }),
    { ok: true, isHoneypot: true }
  );

  const missingDesc = validateCustomerComplaintInput({
    customerName: 'Karim',
    phone: '+8801711000001',
    subject: 'Beam clip loose',
    description: 'short',
    consentGiven: true,
  });
  assert.equal(missingDesc.ok, false);

  const valid = validateCustomerComplaintInput({
    customerName: 'Karim',
    email: 'karim@factory.bd',
    phone: '+8801711000001',
    subject: 'Powder coating chip on bay 4 beam',
    description: 'During unloading two box beams showed scratches on flange edges.',
    consentGiven: true,
  });
  assert.equal(valid.ok, true);
});

test('validateConsultationSubmissionInput enforces valid date, email, phone, and consent', () => {
  const missingDate = validateConsultationSubmissionInput({
    name: 'Nadia',
    email: 'nadia@3pl.bd',
    phone: '+8801711223344',
    consentGiven: true,
  });
  assert.equal(missingDate.ok, false);

  const ok = validateConsultationSubmissionInput({
    name: 'Nadia',
    email: 'nadia@3pl.bd',
    phone: '+8801711223344',
    preferredDate: '2026-12-20',
    consentGiven: true,
  });
  assert.equal(ok.ok, true);
});

test('normalizePublicRoutePath and formatComplaintStatusLabel handle aliases cleanly', () => {
  assert.equal(normalizePublicRoutePath('/careers/'), '/career');
  assert.equal(normalizePublicRoutePath('/insights'), '/blog');
  assert.equal(normalizePublicRoutePath('/downloads'), '/brochures');
  assert.equal(normalizePublicRoutePath('/concern'), '/company');
  assert.equal(normalizePublicRoutePath('/case-studies'), '/case-studies');
  assert.equal(formatComplaintStatusLabel('action_in_progress'), 'Field Action in Progress');
});
