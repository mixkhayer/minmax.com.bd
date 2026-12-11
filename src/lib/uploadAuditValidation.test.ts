import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateUploadRecordCompanyBinding,
  verifyUploadedFileAuditRecord,
} from './uploadAuditValidation';
import { AuditLogEntry } from '../core/types';

function makeAuditEntry(overrides: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    id: 'aud-test-1',
    sequence: 1,
    timestamp: new Date().toISOString(),
    actorId: 'emp-001',
    actorName: 'MD',
    actorRole: 'MD',
    action: 'UPDATE',
    entityType: 'MediaUpload',
    entityId: 'qc-801',
    summary: '[comp-rack] Uploaded qc_attachment "coat.png" (14 KB).',
    ipAddress: '127.0.0.1',
    deviceInfo: 'Browser',
    oldValue: null,
    newValue: null,
    previousHash: 'GENESIS',
    hash: 'a'.repeat(64),
    ...overrides,
  };
}

test('validateUploadRecordCompanyBinding rejects missing or mismatched companyId and empty filename', () => {
  const missingCompany = validateUploadRecordCompanyBinding({
    activeCompanyId: '',
    filename: 'doc.pdf',
  });
  assert.equal(missingCompany.ok, false);
  assert.equal(missingCompany.code, 'MISSING_COMPANY_CONTEXT');

  const mismatchPayload = validateUploadRecordCompanyBinding({
    activeCompanyId: 'comp-rack',
    payloadCompanyId: 'comp-corp',
    filename: 'doc.pdf',
  });
  assert.equal(mismatchPayload.ok, false);
  assert.equal(mismatchPayload.code, 'COMPANY_MISMATCH');

  const mismatchRecord = validateUploadRecordCompanyBinding({
    activeCompanyId: 'comp-rack',
    payloadCompanyId: 'comp-rack',
    targetRecordCompanyId: 'comp-furn',
    filename: 'doc.pdf',
  });
  assert.equal(mismatchRecord.ok, false);
  assert.equal(mismatchRecord.code, 'COMPANY_MISMATCH');

  const missingFile = validateUploadRecordCompanyBinding({
    activeCompanyId: 'comp-rack',
    payloadCompanyId: 'comp-rack',
    filename: '   ',
  });
  assert.equal(missingFile.ok, false);
  assert.equal(missingFile.code, 'MISSING_FILENAME');

  const valid = validateUploadRecordCompanyBinding({
    activeCompanyId: 'comp-rack',
    payloadCompanyId: 'comp-rack',
    targetRecordCompanyId: 'comp-rack',
    filename: 'coat.png',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.boundCompanyId, 'comp-rack');
});

test('verifyUploadedFileAuditRecord requires matching companyId and hash-chained immutable audit entry', () => {
  const auditEntry = makeAuditEntry();

  const okRes = verifyUploadedFileAuditRecord({
    expectedCompanyId: 'comp-rack',
    responseCompanyId: 'comp-rack',
    recordCompanyId: 'comp-rack',
    auditLogs: [auditEntry],
    expectedEntityTypes: ['MediaUpload'],
    targetId: 'qc-801',
    filename: 'coat.png',
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.boundCompanyId, 'comp-rack');
  assert.equal(okRes.auditEntry?.id, 'aud-test-1');

  const wrongCompanyRes = verifyUploadedFileAuditRecord({
    expectedCompanyId: 'comp-rack',
    responseCompanyId: 'comp-corp',
    auditLogs: [auditEntry],
    expectedEntityTypes: ['MediaUpload'],
    targetId: 'qc-801',
  });
  assert.equal(wrongCompanyRes.ok, false);
  assert.equal(wrongCompanyRes.code, 'COMPANY_MISMATCH');

  const missingAuditHash = verifyUploadedFileAuditRecord({
    expectedCompanyId: 'comp-rack',
    responseCompanyId: 'comp-rack',
    auditLogs: [makeAuditEntry({ hash: '', previousHash: '' })],
    expectedEntityTypes: ['MediaUpload'],
    targetId: 'qc-801',
  });
  assert.equal(missingAuditHash.ok, false);
  assert.equal(missingAuditHash.code, 'AUDIT_TRAIL_MISSING');

  const wrongEntityAudit = verifyUploadedFileAuditRecord({
    expectedCompanyId: 'comp-rack',
    responseCompanyId: 'comp-rack',
    auditLogs: [makeAuditEntry({ summary: '[comp-corp] Uploaded somewhere else' })],
    expectedEntityTypes: ['MediaUpload'],
    targetId: 'qc-801',
  });
  assert.equal(wrongEntityAudit.ok, false);
  assert.equal(wrongEntityAudit.code, 'AUDIT_TRAIL_MISSING');
});
