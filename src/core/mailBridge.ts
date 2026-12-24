/**
 * Zero-Trust Staff Mail Setup & AI Task Triage — Pure Domain Logic
 *
 * Security Guarantees:
 * - ZERO raw passwords accepted, transmitted, stored, or cached anywhere.
 * - Passwordless Bridges: Microsoft Graph OAuth 2.0, Apple Sign-In, or server-side Relay Bridge using
 *   revocable app-scoped tokens (server stores only SHA-256 hash + masked fingerprint).
 * - Signature sanitization strips scripts, inline event handlers, and dangerous URLs.
 * - Incoming email AI task triage produces DRAFT-ONLY suggestions requiring explicit
 *   human confirmation before creating an ERP task/request.
 */

export type MailBridgeProvider =
  | 'microsoft_graph'
  | 'apple_signin'
  | 'server_relay';

export type MailBridgeTokenStatus = 'active' | 'revoked';

export interface MailBridgeAccountRecord {
  id: string;
  userId: string;
  userName: string;
  departmentId: string;
  officialEmail: string;
  provider: MailBridgeProvider;
  signatureText: string;
  signatureHtml: string;
  signatureMode: 'html' | 'text';
  tokenHash: string;
  tokenFingerprint: string;
  tokenScopes: string[];
  status: MailBridgeTokenStatus;
  createdAt: string;
  updatedAt: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
  revokeReason?: string | null;
  lastWebhookAt?: string | null;
}

export interface MailBridgeAccountPublicView {
  id: string;
  userId: string;
  userName: string;
  departmentId: string;
  officialEmail: string;
  provider: MailBridgeProvider;
  signatureText: string;
  signatureHtml: string;
  signatureMode: 'html' | 'text';
  tokenFingerprint: string;
  tokenScopes: string[];
  status: MailBridgeTokenStatus;
  createdAt: string;
  updatedAt: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
  revokeReason?: string | null;
  lastWebhookAt?: string | null;
}

export interface MailBridgeAdminTokenView {
  userId: string;
  userName: string;
  departmentId: string;
  officialEmail: string;
  provider: MailBridgeProvider;
  tokenFingerprint: string;
  status: MailBridgeTokenStatus;
  updatedAt: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
}

export type MailDraftTaskStatus = 'draft_pending_confirmation' | 'confirmed' | 'dismissed';

export interface MailBridgeDraftTask {
  id: string;
  ownerUserId: string;
  ownerEmail: string;
  eventId: string;
  senderEmail: string;
  subject: string;
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedPriority: 'low' | 'normal' | 'high' | 'urgent';
  suggestedDeadline: string | null;
  confidenceLabel: 'High' | 'Medium' | 'Low';
  status: MailDraftTaskStatus;
  confirmedRequestId?: string | null;
  receivedAt: string;
  updatedAt: string;
}

const FORBIDDEN_PASSWORD_KEYS = new Set([
  'password',
  'rawpassword',
  'smtppassword',
  'imappassword',
  'apppassword',
  'mailpassword',
  'emailpassword',
  'pass',
  'passwd',
  'secretpassword',
]);

/**
 * Rejects any object containing password-like fields at any nesting depth.
 * Zero-Trust rule: raw email passwords must never enter the app or API.
 */
export function findForbiddenPasswordKey(input: unknown, depth = 0): string | null {
  if (!input || typeof input !== 'object' || depth > 5) return null;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const norm = k.toLowerCase().replace(/[^a-z]/g, '');
    if (FORBIDDEN_PASSWORD_KEYS.has(norm)) {
      return k;
    }
    if (v && typeof v === 'object') {
      const nested = findForbiddenPasswordKey(v, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function isValidOfficialEmail(email: string): boolean {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || clean.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

/**
 * Strips script tags, style tags, inline event handlers, and javascript:/data: URIs
 * so signature previews never execute untrusted HTML.
 */
export function sanitizeSignatureHtml(rawHtml: string): string {
  const input = String(rawHtml || '').slice(0, 4000);
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):[^"']*\2/gi, '$1="#"');
}

export function sanitizePlainSignatureText(rawText: string): string {
  return String(rawText || '').replace(/[<>]/g, '').trim().slice(0, 1200);
}

export function maskTokenFingerprint(rawToken: string): string {
  const clean = String(rawToken || '').trim();
  if (clean.length < 10) return 'mm-bridge-••••';
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function getScopesForProvider(provider: MailBridgeProvider): string[] {
  if (provider === 'microsoft_graph') {
    return ['Mail.ReadBasic', 'Mail.Send', 'User.Read'];
  }
  if (provider === 'apple_signin') {
    return ['name', 'email', 'openid.relay'];
  }
  return ['relay.send_signed', 'triage.draft_ingest'];
}

export function extractDraftTaskFromEmail(input: {
  senderEmail: string;
  subject: string;
  bodyText: string;
}): {
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedPriority: 'low' | 'normal' | 'high' | 'urgent';
  suggestedDeadline: string | null;
  confidenceLabel: 'High' | 'Medium' | 'Low';
} {
  const subject = String(input.subject || 'Incoming Email Follow-up').trim().slice(0, 160);
  const body = String(input.bodyText || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const combined = `${subject} ${body}`.toLowerCase();

  let suggestedPriority: 'low' | 'normal' | 'high' | 'urgent' = 'normal';
  if (/\b(urgent|asap|critical|immediately|emergency|overdue)\b/.test(combined)) {
    suggestedPriority = 'urgent';
  } else if (/\b(high priority|deadline|tender|rfq|approval|invoice|payment)\b/.test(combined)) {
    suggestedPriority = 'high';
  } else if (/\b(fyi|newsletter|low priority|optional|later)\b/.test(combined)) {
    suggestedPriority = 'low';
  }

  const isoMatch = combined.match(/\b(202[5-9]-[01]\d-[0-3]\d)\b/);
  const suggestedDeadline = isoMatch ? isoMatch[1] : null;

  const hasActionVerb = /\b(please|submit|send|approve|prepare|review|quote|schedule|update|fix|deliver)\b/.test(
    combined
  );
  const confidenceLabel: 'High' | 'Medium' | 'Low' =
    hasActionVerb && (suggestedDeadline || suggestedPriority === 'high' || suggestedPriority === 'urgent')
      ? 'High'
      : hasActionVerb
      ? 'Medium'
      : 'Low';

  const cleanSubject = subject.replace(/^(re|fwd|fw)\s*:\s*/i, '').trim() || subject;
  return {
    suggestedTitle: `Follow up: ${cleanSubject}`.slice(0, 140),
    suggestedDescription: body
      ? `Draft task extracted from ${input.senderEmail}: ${body.slice(0, 320)}`
      : `Draft task extracted from email sent by ${input.senderEmail}. Confirm details before creating an ERP task.`,
    suggestedPriority,
    suggestedDeadline,
    confidenceLabel,
  };
}

export function canAdminMailBridgeTokens(viewer: { role?: string }): boolean {
  const role = String(viewer?.role || '').toUpperCase();
  return role === 'MD' || role === 'IT_ADMIN';
}

export function toMailBridgePublicView(acc: MailBridgeAccountRecord): MailBridgeAccountPublicView {
  const { tokenHash: _th, ...rest } = acc;
  void _th;
  return rest;
}

export function toMailBridgeAdminTokenView(acc: MailBridgeAccountRecord): MailBridgeAdminTokenView {
  return {
    userId: acc.userId,
    userName: acc.userName,
    departmentId: acc.departmentId,
    officialEmail: acc.officialEmail,
    provider: acc.provider,
    tokenFingerprint: acc.tokenFingerprint,
    status: acc.status,
    updatedAt: acc.updatedAt,
    revokedAt: acc.revokedAt || null,
    revokedBy: acc.revokedBy || null,
  };
}

export type CannedTemplateCategory =
  | 'sales_rfq'
  | 'support_sla'
  | 'dispatch'
  | 'internal'
  | 'general';

export interface CannedEmailTemplate {
  id: string;
  ownerUserId: string;
  name: string;
  category: CannedTemplateCategory;
  subject: string;
  body: string;
  variables: string[];
  updatedAt: string;
}

export const MAX_CANNED_TEMPLATES = 40;

export const CANNED_TEMPLATE_CATEGORY_LABELS: Record<CannedTemplateCategory, string> = {
  sales_rfq: 'Sales / RFQ',
  support_sla: 'Support / SLA',
  dispatch: 'Plant / Dispatch',
  internal: 'Internal Office',
  general: 'General',
};

export function extractTemplateVariables(text: string): string[] {
  const matches = String(text || '').match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) || [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const clean = raw.replace(/^\{\{\s*|\s*\}\}$/g, '');
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export function sanitizeCannedTemplateInput(input: {
  name?: string;
  category?: string;
  subject?: string;
  body?: string;
}): {
  ok: true;
  data: {
    name: string;
    category: CannedTemplateCategory;
    subject: string;
    body: string;
    variables: string[];
  };
} | { ok: false; error: string } {
  const name = String(input.name || '').replace(/[<>]/g, '').trim().slice(0, 80);
  const subject = String(input.subject || '').replace(/[<>]/g, '').trim().slice(0, 160);
  const body = String(input.body || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, 4000);

  if (name.length < 2) {
    return { ok: false, error: 'Template name must be at least 2 characters.' };
  }
  if (subject.length < 2) {
    return { ok: false, error: 'Email subject line must be at least 2 characters.' };
  }
  if (body.length < 5) {
    return { ok: false, error: 'Template body must be at least 5 characters.' };
  }

  const rawCat = String(input.category || 'general');
  const category: CannedTemplateCategory =
    rawCat === 'sales_rfq' ||
    rawCat === 'support_sla' ||
    rawCat === 'dispatch' ||
    rawCat === 'internal'
      ? rawCat
      : 'general';

  const variables = extractTemplateVariables(`${subject}\n${body}`);
  return { ok: true, data: { name, category, subject, body, variables } };
}
