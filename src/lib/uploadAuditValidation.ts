import { AuditLogEntry } from '../core/types';

export interface UploadCompanyBindingInput {
  activeCompanyId?: string | null;
  payloadCompanyId?: string | null;
  targetRecordCompanyId?: string | null;
  consolidatedMode?: boolean;
  allowCrossCompany?: boolean;
  filename?: string | null;
}

export interface UploadCompanyBindingResult {
  ok: boolean;
  boundCompanyId?: string;
  code?: string;
  reason?: string;
}

export interface UploadAuditVerificationInput {
  expectedCompanyId: string;
  responseCompanyId?: string | null;
  recordCompanyId?: string | null;
  auditLogs: AuditLogEntry[] | undefined | null;
  expectedEntityTypes: string[];
  targetId?: string | null;
  filename?: string | null;
  afterIso?: string | null;
}

export interface UploadAuditVerificationResult {
  ok: boolean;
  boundCompanyId?: string;
  auditEntry?: AuditLogEntry;
  code?: string;
  reason?: string;
}

export function validateUploadRecordCompanyBinding(
  input: UploadCompanyBindingInput
): UploadCompanyBindingResult {
  const activeCompanyId = String(input.activeCompanyId || '').trim();
  if (!activeCompanyId) {
    return {
      ok: false,
      code: 'MISSING_COMPANY_CONTEXT',
      reason: 'Active companyId is required before uploading any file record.',
    };
  }

  const boundCompanyId = String(input.payloadCompanyId || activeCompanyId).trim();
  const crossCompanyAllowed = Boolean(input.allowCrossCompany && input.consolidatedMode);

  if (boundCompanyId !== activeCompanyId && !crossCompanyAllowed) {
    return {
      ok: false,
      code: 'COMPANY_MISMATCH',
      reason: `Company context mismatch: active entity is "${activeCompanyId}", but upload payload specifies "${boundCompanyId}".`,
    };
  }

  const recordCompany = String(input.targetRecordCompanyId || '').trim();
  if (recordCompany && recordCompany !== boundCompanyId && !crossCompanyAllowed) {
    return {
      ok: false,
      code: 'COMPANY_MISMATCH',
      reason: `Target record belongs to "${recordCompany}" instead of active company "${boundCompanyId}". Switch entity context before uploading.`,
    };
  }

  const safeFilename = String(input.filename || '').trim();
  if (!safeFilename) {
    return {
      ok: false,
      code: 'MISSING_FILENAME',
      reason: 'A valid filename is required to track the uploaded file in the audit trail.',
    };
  }

  return { ok: true, boundCompanyId };
}

export function verifyUploadedFileAuditRecord(
  input: UploadAuditVerificationInput
): UploadAuditVerificationResult {
  const expectedCompanyId = String(input.expectedCompanyId || '').trim();
  if (!expectedCompanyId) {
    return {
      ok: false,
      code: 'MISSING_COMPANY_CONTEXT',
      reason: 'Active companyId could not be verified after upload.',
    };
  }

  const responseCompanyId = String(input.responseCompanyId || '').trim();
  if (!responseCompanyId) {
    return {
      ok: false,
      code: 'COMPANY_UNBOUND',
      reason: `Server response did not confirm companyId binding for "${expectedCompanyId}".`,
    };
  }

  if (responseCompanyId !== expectedCompanyId) {
    return {
      ok: false,
      code: 'COMPANY_MISMATCH',
      reason: `Uploaded record bound to "${responseCompanyId}" instead of active company "${expectedCompanyId}".`,
    };
  }

  const recordCompanyId = String(input.recordCompanyId || '').trim();
  if (recordCompanyId && recordCompanyId !== expectedCompanyId) {
    return {
      ok: false,
      code: 'COMPANY_MISMATCH',
      reason: `Persisted record companyId "${recordCompanyId}" does not match active company "${expectedCompanyId}".`,
    };
  }

  const logs = Array.isArray(input.auditLogs) ? input.auditLogs : [];
  const entitySet = new Set(input.expectedEntityTypes);
  const targetId = String(input.targetId || '').trim();
  const afterMs = input.afterIso ? Date.parse(input.afterIso) - 5000 : null;

  const matched = logs.find((entry) => {
    if (!entry || !entitySet.has(entry.entityType)) return false;
    if (!entry.hash || entry.hash.length < 16 || !entry.previousHash) return false;

    if (afterMs !== null && Number.isFinite(afterMs)) {
      const ts = Date.parse(entry.timestamp);
      if (Number.isFinite(ts) && ts < afterMs) return false;
    }

    const summaryHasCompany = entry.summary.includes(`[${expectedCompanyId}]`);
    const metaCompany =
      entry.newValue &&
      typeof entry.newValue === 'object' &&
      'companyId' in entry.newValue &&
      String((entry.newValue as Record<string, unknown>).companyId || '') === expectedCompanyId;

    if (!summaryHasCompany && !metaCompany) return false;

    if (targetId && entry.entityId && entry.entityId !== targetId && !entry.summary.includes(targetId)) {
      return false;
    }

    return true;
  });

  if (!matched) {
    return {
      ok: false,
      code: 'AUDIT_TRAIL_MISSING',
      reason: `Upload completed but no immutable audit trail record was found for "${expectedCompanyId}".`,
    };
  }

  return {
    ok: true,
    boundCompanyId: expectedCompanyId,
    auditEntry: matched,
  };
}
