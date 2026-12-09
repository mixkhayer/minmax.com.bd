import {
  CareerAttachment,
  CareerCustomField,
  CareerDocumentSlot,
  CareerFormConfig,
  JobOpening,
} from './types';

export const ALLOWED_CAREER_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

export const MAX_CAREER_FILE_BYTES = 2 * 1024 * 1024; // 2 MB raw file size cap per upload

export interface CareerSubmissionInput {
  jobId?: string;
  applicantName?: string;
  email?: string;
  phone?: string;
  experienceYears?: number;
  coverNote?: string;
  customAnswers?: Record<string, string>;
  attachments?: Array<Partial<CareerAttachment>>;
  requirementChecklistMet?: boolean;
  website_hp?: string;
}

export interface CareerValidationResult {
  ok: boolean;
  error?: string;
  sanitizedAttachments: CareerAttachment[];
  sanitizedCustomAnswers: Record<string, string>;
  resolvedJobTitle: string;
}

export function sanitizeCareerFormConfig(
  incoming: Partial<CareerFormConfig> | undefined,
  fallback: CareerFormConfig
): CareerFormConfig {
  if (!incoming || typeof incoming !== 'object') return fallback;
  const recipientEmail =
    typeof incoming.recipientEmail === 'string' && incoming.recipientEmail.includes('@')
      ? incoming.recipientEmail.trim().slice(0, 120)
      : fallback.recipientEmail;

  const customFields: CareerCustomField[] = Array.isArray(incoming.customFields)
    ? incoming.customFields
        .filter((f): f is CareerCustomField => Boolean(f && typeof f.id === 'string' && typeof f.labelEn === 'string' && f.labelEn.trim()))
        .map((f) => ({
          id: f.id.trim().slice(0, 64),
          labelEn: f.labelEn.trim().slice(0, 120),
          labelBn: (f.labelBn || f.labelEn).trim().slice(0, 120),
          type: ['text', 'textarea', 'number', 'select', 'url', 'date'].includes(f.type) ? f.type : 'text',
          placeholder: String(f.placeholder || '').trim().slice(0, 160),
          required: Boolean(f.required),
          enabled: f.enabled !== false,
          options: Array.isArray(f.options)
            ? f.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 20)
            : undefined,
        }))
    : fallback.customFields;

  const documentSlots: CareerDocumentSlot[] = Array.isArray(incoming.documentSlots)
    ? incoming.documentSlots
        .filter((d): d is CareerDocumentSlot => Boolean(d && typeof d.id === 'string' && typeof d.labelEn === 'string' && d.labelEn.trim()))
        .map((d) => ({
          id: d.id.trim().slice(0, 64),
          labelEn: d.labelEn.trim().slice(0, 120),
          labelBn: (d.labelBn || d.labelEn).trim().slice(0, 120),
          description: String(d.description || '').trim().slice(0, 200),
          required: Boolean(d.required),
          enabled: d.enabled !== false,
          acceptedExtensions: String(d.acceptedExtensions || '.pdf,.doc,.docx,.png,.jpg,.jpeg').slice(0, 120),
        }))
    : fallback.documentSlots;

  return {
    recipientEmail,
    headlineEn: typeof incoming.headlineEn === 'string' && incoming.headlineEn.trim()
      ? incoming.headlineEn.trim().slice(0, 160)
      : fallback.headlineEn,
    headlineBn: typeof incoming.headlineBn === 'string' && incoming.headlineBn.trim()
      ? incoming.headlineBn.trim().slice(0, 160)
      : fallback.headlineBn,
    subtextEn: typeof incoming.subtextEn === 'string' && incoming.subtextEn.trim()
      ? incoming.subtextEn.trim().slice(0, 320)
      : fallback.subtextEn,
    subtextBn: typeof incoming.subtextBn === 'string' && incoming.subtextBn.trim()
      ? incoming.subtextBn.trim().slice(0, 320)
      : fallback.subtextBn,
    allowGeneralApplication:
      typeof incoming.allowGeneralApplication === 'boolean'
        ? incoming.allowGeneralApplication
        : fallback.allowGeneralApplication,
    allowExtraCandidateUploads:
      typeof incoming.allowExtraCandidateUploads === 'boolean'
        ? incoming.allowExtraCandidateUploads
        : fallback.allowExtraCandidateUploads,
    maxExtraUploads: Math.max(0, Math.min(10, Number(incoming.maxExtraUploads ?? fallback.maxExtraUploads) || 0)),
    maxFileSizeMb: Math.max(1, Math.min(5, Number(incoming.maxFileSizeMb ?? fallback.maxFileSizeMb) || 2)),
    customFields,
    documentSlots,
  };
}

export function validateCareerSubmission(
  input: CareerSubmissionInput,
  config: CareerFormConfig,
  jobOpenings: JobOpening[]
): CareerValidationResult {
  const emptyResult = (error: string): CareerValidationResult => ({
    ok: false,
    error,
    sanitizedAttachments: [],
    sanitizedCustomAnswers: {},
    resolvedJobTitle: '',
  });

  if (!input.jobId?.trim()) {
    return emptyResult('Please select a job position or General CV Bank.');
  }
  const job = jobOpenings.find((j) => j.id === input.jobId);
  if (!job && !(config.allowGeneralApplication && input.jobId === 'general-cv')) {
    return emptyResult('Selected job opening is not available.');
  }
  const resolvedJobTitle = job ? job.titleEn : 'General Application / CV Bank';

  if (!input.applicantName?.trim() || input.applicantName.trim().length < 2) {
    return emptyResult('Full name is required.');
  }
  const email = String(input.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return emptyResult('A valid email address is required.');
  }
  const phone = String(input.phone || '').trim();
  if (phone.replace(/\D/g, '').length < 7) {
    return emptyResult('A valid phone number is required.');
  }

  // Validate enabled custom fields configured in ERP
  const rawAnswers = input.customAnswers && typeof input.customAnswers === 'object' ? input.customAnswers : {};
  const sanitizedCustomAnswers: Record<string, string> = {};
  for (const field of config.customFields) {
    if (!field.enabled) continue;
    const rawVal = String(rawAnswers[field.id] ?? '').trim();
    if (field.required && !rawVal) {
      return emptyResult(`Please complete the required field: ${field.labelEn}`);
    }
    if (rawVal) {
      sanitizedCustomAnswers[field.id] = rawVal.slice(0, 1200);
    }
  }

  // Validate attachments (MIME type, size, data URL format, required slots, extra limit)
  const incomingAttachments = Array.isArray(input.attachments) ? input.attachments : [];
  const sanitizedAttachments: CareerAttachment[] = [];
  const maxBytes = Math.min(MAX_CAREER_FILE_BYTES, config.maxFileSizeMb * 1024 * 1024);

  let extraCount = 0;
  for (let idx = 0; idx < incomingAttachments.length; idx += 1) {
    const att = incomingAttachments[idx];
    if (!att || typeof att.dataUrl !== 'string' || !att.fileName?.trim()) continue;
    const match = /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/.exec(att.dataUrl.trim());
    if (!match) {
      return emptyResult(`Invalid file encoding for "${att.fileName}".`);
    }
    const mimeType = match[1].toLowerCase();
    if (!ALLOWED_CAREER_MIME_TYPES.has(mimeType)) {
      return emptyResult(
        `Unsupported file type for "${att.fileName}". Upload PDF, DOC, DOCX, PNG, JPG, WEBP, or TXT.`
      );
    }
    const base64Body = match[2];
    const approxBytes = Math.floor((base64Body.length * 3) / 4);
    if (approxBytes > maxBytes) {
      return emptyResult(`"${att.fileName}" exceeds the ${config.maxFileSizeMb} MB per-file upload limit.`);
    }
    const slotId = String(att.slotId || 'extra').trim().slice(0, 64);
    if (slotId.startsWith('extra')) {
      extraCount += 1;
      if (!config.allowExtraCandidateUploads || extraCount > config.maxExtraUploads) {
        return emptyResult(
          `Maximum ${config.maxExtraUploads} additional supporting document(s) allowed.`
        );
      }
    }
    sanitizedAttachments.push({
      id: String(att.id || `att-${Date.now()}-${idx}`),
      slotId,
      label: String(att.label || att.fileName).trim().slice(0, 120),
      fileName: att.fileName.trim().slice(0, 160),
      mimeType,
      sizeBytes: approxBytes,
      dataUrl: att.dataUrl.trim(),
    });
  }

  // Verify every enabled required document slot has an attachment
  for (const slot of config.documentSlots) {
    if (!slot.enabled || !slot.required) continue;
    const found = sanitizedAttachments.some((a) => a.slotId === slot.id);
    if (!found) {
      return emptyResult(`Please upload the required document: ${slot.labelEn}`);
    }
  }

  return {
    ok: true,
    sanitizedAttachments,
    sanitizedCustomAnswers,
    resolvedJobTitle,
  };
}
