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

export type CannedTemplateColor =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'slate';

export const CANNED_TEMPLATE_COLOR_OPTIONS: CannedTemplateColor[] = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
];

export const CANNED_TEMPLATE_COLOR_LABELS: Record<CannedTemplateColor, string> = {
  indigo: 'Indigo',
  emerald: 'Emerald',
  amber: 'Amber',
  rose: 'Rose',
  sky: 'Sky',
  violet: 'Violet',
  slate: 'Slate',
};

export const CANNED_TEMPLATE_CATEGORY_COLORS: Record<CannedTemplateCategory, CannedTemplateColor> = {
  sales_rfq: 'indigo',
  support_sla: 'rose',
  dispatch: 'amber',
  internal: 'violet',
  general: 'slate',
};

export interface CannedEmailTemplate {
  id: string;
  ownerUserId: string;
  name: string;
  category: CannedTemplateCategory;
  color?: CannedTemplateColor;
  tags?: string[];
  subject: string;
  body: string;
  variables: string[];
  updatedAt: string;
  usageCount?: number;
  quickReplyCount?: number;
  previewInsertCount?: number;
  copyCount?: number;
  lastUsedAt?: string | null;
}

export type TemplateSortKey = 'recent' | 'most_used' | 'name';
export type TemplateUsageAction = 'quick_reply' | 'preview_insert' | 'copy';

export const MAX_CANNED_TEMPLATES = 40;
export const MAX_TEMPLATE_TAGS = 8;

export const CANNED_TEMPLATE_CATEGORY_LABELS: Record<CannedTemplateCategory, string> = {
  sales_rfq: 'Sales / RFQ',
  support_sla: 'Support / SLA',
  dispatch: 'Plant / Dispatch',
  internal: 'Internal Office',
  general: 'General',
};

export function isValidTemplateColor(val: unknown): val is CannedTemplateColor {
  return (
    val === 'indigo' ||
    val === 'emerald' ||
    val === 'amber' ||
    val === 'rose' ||
    val === 'sky' ||
    val === 'violet' ||
    val === 'slate'
  );
}

export function resolveTemplateColor(
  template: Pick<CannedEmailTemplate, 'category' | 'color'>,
): CannedTemplateColor {
  if (isValidTemplateColor(template.color)) return template.color;
  return CANNED_TEMPLATE_CATEGORY_COLORS[template.category] || 'slate';
}

export function normalizeTemplateTags(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = String(item || '')
      .replace(/[<>]/g, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 24);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_TEMPLATE_TAGS) break;
  }
  return out;
}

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
  color?: string;
  tags?: string[] | string;
  subject?: string;
  body?: string;
}): {
  ok: true;
  data: {
    name: string;
    category: CannedTemplateCategory;
    color: CannedTemplateColor;
    tags: string[];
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

  const color: CannedTemplateColor = isValidTemplateColor(input.color)
    ? input.color
    : CANNED_TEMPLATE_CATEGORY_COLORS[category];
  const tags = normalizeTemplateTags(input.tags);
  const variables = extractTemplateVariables(`${subject}\n${body}`);
  return { ok: true, data: { name, category, color, tags, subject, body, variables } };
}

export interface TemplatePreviewSegment {
  kind: 'text' | 'resolved' | 'missing';
  variable?: string;
  text: string;
}

const SAMPLE_VARIABLE_DEFAULTS: Record<string, string> = {
  client_name: 'Pacific Jeans Ltd.',
  customer_name: 'Square Pharmaceuticals PLC',
  contact_name: 'Engr. Mahmudul Hasan',
  company_name: 'Pran-RFL Group',
  client_company: 'Pran-RFL Group',
  project_no: 'PRJ-2027-014',
  rack_capacity: '2,500 kg/level · 1,200 Pallets',
  quote_no: 'RFQ-2026-0418',
  quote_id: 'QT-2026-089',
  order_id: 'SO-2026-1124',
  order_no: 'SO-2026-1124',
  invoice_no: 'INV-2026-309',
  ticket_id: 'SLA-2026-072',
  project_name: 'High-Bay Selective Pallet Rack (1,200 Pallets)',
  product_summary: 'Heavy-Duty Selective Pallet Racking System',
  quote_amount: 'BDT 14,50,000',
  lead_time: '21 Working Days',
  validity_days: '30',
  delivery_date: '2027-01-12',
  dispatch_date: '2027-01-18',
  deadline: '2027-01-05',
  date: '2026-12-24',
  warehouse_location: 'Hotapara Industrial Zone, Gazipur',
  site_location: 'Hotapara Industrial Zone, Gazipur',
  sender_name: 'MinMax Operations Desk',
  amount: 'BDT 14,50,000',
};

export function getSampleValueForVariable(variable: string): string {
  const key = variable.trim().toLowerCase();
  if (SAMPLE_VARIABLE_DEFAULTS[key]) return SAMPLE_VARIABLE_DEFAULTS[key];
  if (key.includes('name') || key.includes('client') || key.includes('customer')) {
    return 'Apex Footwear Ltd.';
  }
  if (key.includes('email')) return 'procurement@client.com';
  if (key.includes('phone') || key.includes('mobile')) return '+880 1711-000000';
  if (key.includes('date') || key.includes('deadline')) return '2027-01-15';
  if (key.includes('quote') || key.includes('rfq') || key.includes('ref') || key.includes('id')) {
    return 'MM-2026-104';
  }
  if (key.includes('amount') || key.includes('price') || key.includes('total')) {
    return 'BDT 8,25,000';
  }
  if (key.includes('qty') || key.includes('count') || key.includes('pallet')) {
    return '480';
  }
  return `[Sample ${variable}]`;
}

export function buildDefaultTemplatePreviewValues(variables: string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const v of variables) {
    values[v] = getSampleValueForVariable(v);
  }
  return values;
}

export function renderTemplatePreviewSegments(
  text: string,
  values: Record<string, string>,
): TemplatePreviewSegment[] {
  const input = String(text || '');
  const segments: TemplatePreviewSegment[] = [];
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: input.slice(lastIndex, match.index) });
    }
    const varName = match[1];
    const resolvedVal = String(values[varName] ?? '').trim();
    if (resolvedVal) {
      segments.push({ kind: 'resolved', variable: varName, text: resolvedVal });
    } else {
      segments.push({ kind: 'missing', variable: varName, text: `{{${varName}}}` });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: 'text', text: input.slice(lastIndex) });
  }
  return segments;
}

export function interpolateTemplateText(
  text: string,
  values: Record<string, string>,
): string {
  return renderTemplatePreviewSegments(text, values)
    .map((seg) => seg.text)
    .join('');
}

export function applyTemplateUsageIncrement(
  template: CannedEmailTemplate,
  action: TemplateUsageAction,
  nowIso: string = new Date().toISOString(),
): CannedEmailTemplate {
  const prevUsage = Math.max(0, Number(template.usageCount) || 0);
  const prevQuick = Math.max(0, Number(template.quickReplyCount) || 0);
  const prevPreview = Math.max(0, Number(template.previewInsertCount) || 0);
  const prevCopy = Math.max(0, Number(template.copyCount) || 0);

  if (action === 'quick_reply') {
    return {
      ...template,
      usageCount: prevUsage + 1,
      quickReplyCount: prevQuick + 1,
      lastUsedAt: nowIso,
    };
  }
  if (action === 'preview_insert') {
    return {
      ...template,
      usageCount: prevUsage + 1,
      previewInsertCount: prevPreview + 1,
      lastUsedAt: nowIso,
    };
  }
  return {
    ...template,
    copyCount: prevCopy + 1,
    lastUsedAt: nowIso,
  };
}

export function filterAndSortCannedTemplates(
  templates: CannedEmailTemplate[],
  options: {
    category: 'all' | CannedTemplateCategory;
    color?: 'all' | CannedTemplateColor;
    tag?: string;
    query: string;
    sortBy?: TemplateSortKey;
  },
): CannedEmailTemplate[] {
  const q = String(options.query || '').trim().toLowerCase();
  const sortBy: TemplateSortKey = options.sortBy || 'recent';
  const colorFilter = options.color || 'all';
  const tagFilter = String(options.tag || '').trim().toLowerCase();

  const filtered = templates.filter((tpl) => {
    if (options.category !== 'all' && tpl.category !== options.category) return false;
    const resolvedColor = resolveTemplateColor(tpl);
    if (colorFilter !== 'all' && resolvedColor !== colorFilter) return false;
    const tplTags = normalizeTemplateTags(tpl.tags);
    if (tagFilter && tagFilter !== 'all' && !tplTags.includes(tagFilter)) return false;
    if (!q) return true;
    const catLabel = (CANNED_TEMPLATE_CATEGORY_LABELS[tpl.category] || '').toLowerCase();
    const colorLabel = (CANNED_TEMPLATE_COLOR_LABELS[resolvedColor] || '').toLowerCase();
    const varsText = Array.isArray(tpl.variables) ? tpl.variables.join(' ').toLowerCase() : '';
    const tagsText = tplTags.join(' ');
    return (
      tpl.name.toLowerCase().includes(q) ||
      tpl.subject.toLowerCase().includes(q) ||
      tpl.body.toLowerCase().includes(q) ||
      catLabel.includes(q) ||
      tpl.category.toLowerCase().includes(q) ||
      colorLabel.includes(q) ||
      tagsText.includes(q) ||
      varsText.includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'most_used') {
      const diff = (Number(b.usageCount) || 0) - (Number(a.usageCount) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'name') {
      const cmp = a.name.localeCompare(b.name);
      if (cmp !== 0) return cmp;
    }
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export interface CannedTemplateUsageStats {
  totalTemplates: number;
  totalInsertions: number;
  totalCopies: number;
  mostUsedTemplateId: string | null;
  mostUsedTemplateName: string | null;
  maxUsageCount: number;
  categoryCounts: Record<CannedTemplateCategory, number>;
  colorCounts: Record<CannedTemplateColor, number>;
  tagCounts: Record<string, number>;
}

export function computeCannedTemplateStats(
  templates: CannedEmailTemplate[],
): CannedTemplateUsageStats {
  const categoryCounts: Record<CannedTemplateCategory, number> = {
    sales_rfq: 0,
    support_sla: 0,
    dispatch: 0,
    internal: 0,
    general: 0,
  };
  const colorCounts: Record<CannedTemplateColor, number> = {
    indigo: 0,
    emerald: 0,
    amber: 0,
    rose: 0,
    sky: 0,
    violet: 0,
    slate: 0,
  };
  const tagCounts: Record<string, number> = {};
  let totalInsertions = 0;
  let totalCopies = 0;
  let mostUsedTemplateId: string | null = null;
  let mostUsedTemplateName: string | null = null;
  let maxUsageCount = 0;

  for (const tpl of templates) {
    categoryCounts[tpl.category] = (categoryCounts[tpl.category] || 0) + 1;
    const color = resolveTemplateColor(tpl);
    colorCounts[color] = (colorCounts[color] || 0) + 1;
    for (const tag of normalizeTemplateTags(tpl.tags)) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
    const usage = Math.max(0, Number(tpl.usageCount) || 0);
    const copies = Math.max(0, Number(tpl.copyCount) || 0);
    totalInsertions += usage;
    totalCopies += copies;
    if (usage > maxUsageCount) {
      maxUsageCount = usage;
      mostUsedTemplateId = tpl.id;
      mostUsedTemplateName = tpl.name;
    }
  }

  return {
    totalTemplates: templates.length,
    totalInsertions,
    totalCopies,
    mostUsedTemplateId,
    mostUsedTemplateName,
    maxUsageCount,
    categoryCounts,
    colorCounts,
    tagCounts,
  };
}

export function formatRelativeUsageTime(
  isoString: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!isoString) return 'Never used';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Never used';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const CANNED_TEMPLATE_EXPORT_SCHEMA = 'minmax.mail-bridge.templates.v1';

export interface CannedTemplatePortableItem {
  name: string;
  category: CannedTemplateCategory;
  color: CannedTemplateColor;
  tags: string[];
  subject: string;
  body: string;
  variables: string[];
}

export interface CannedTemplateExportBundle {
  schema: typeof CANNED_TEMPLATE_EXPORT_SCHEMA;
  exportedAt: string;
  count: number;
  templates: CannedTemplatePortableItem[];
}

/**
 * Strips ownerUserId and instance-specific IDs so template suites can be backed up
 * or shared cleanly across MinMax workspace instances.
 */
export function buildCannedTemplateExportBundle(
  templates: CannedEmailTemplate[],
  nowIso: string = new Date().toISOString(),
): CannedTemplateExportBundle {
  const portable: CannedTemplatePortableItem[] = templates.map((tpl) => ({
    name: tpl.name,
    category: tpl.category,
    color: resolveTemplateColor(tpl),
    tags: normalizeTemplateTags(tpl.tags),
    subject: tpl.subject,
    body: tpl.body,
    variables: Array.isArray(tpl.variables) && tpl.variables.length > 0
      ? tpl.variables
      : extractTemplateVariables(`${tpl.subject}\n${tpl.body}`),
  }));
  return {
    schema: CANNED_TEMPLATE_EXPORT_SCHEMA,
    exportedAt: nowIso,
    count: portable.length,
    templates: portable,
  };
}

export function parseAndValidateCannedTemplateImportJson(
  input: string | unknown,
): {
  ok: true;
  valid: CannedTemplatePortableItem[];
  rejected: Array<{ index: number; error: string }>;
} | { ok: false; error: string } {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    if (input.length > 512_000) {
      return { ok: false, error: 'JSON payload exceeds the 512 KB limit.' };
    }
    try {
      parsed = JSON.parse(input);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax. Check commas, quotes, and brackets.' };
    }
  }

  const forbidden = findForbiddenPasswordKey(parsed);
  if (forbidden) {
    return {
      ok: false,
      error: `Import blocked by Zero-Trust policy: forbidden password field "${forbidden}" detected.`,
    };
  }

  const rawList: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { templates?: unknown }).templates)
    ? (parsed as { templates: unknown[] }).templates
    : null;

  if (!rawList) {
    return {
      ok: false,
      error: 'Expected a JSON array of templates or an object containing a "templates" array.',
    };
  }

  if (rawList.length === 0) {
    return { ok: false, error: 'The JSON file contains zero templates.' };
  }

  const valid: CannedTemplatePortableItem[] = [];
  const rejected: Array<{ index: number; error: string }> = [];

  for (let i = 0; i < Math.min(rawList.length, MAX_CANNED_TEMPLATES * 2); i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') {
      rejected.push({ index: i + 1, error: 'Entry is not a valid object.' });
      continue;
    }
    const rec = item as Record<string, unknown>;
    const checked = sanitizeCannedTemplateInput({
      name: typeof rec.name === 'string' ? rec.name : '',
      category: typeof rec.category === 'string' ? rec.category : 'general',
      color: typeof rec.color === 'string' ? rec.color : undefined,
      tags: Array.isArray(rec.tags)
        ? rec.tags.filter((t): t is string => typeof t === 'string')
        : typeof rec.tags === 'string'
        ? rec.tags
        : undefined,
      subject: typeof rec.subject === 'string' ? rec.subject : '',
      body: typeof rec.body === 'string' ? rec.body : '',
    });
    if (!checked.ok) {
      rejected.push({ index: i + 1, error: checked.error });
      continue;
    }
    if (valid.length >= MAX_CANNED_TEMPLATES) {
      rejected.push({
        index: i + 1,
        error: `Skipped: exceeds limit of ${MAX_CANNED_TEMPLATES} templates per mailbox.`,
      });
      continue;
    }
    valid.push(checked.data);
  }

  if (valid.length === 0) {
    return {
      ok: false,
      error: rejected[0]?.error || 'No valid canned templates found in the JSON payload.',
    };
  }

  return { ok: true, valid, rejected };
}

/**
 * Pre-built professional outbound quote & client follow-up templates ready for immediate
 * insertion into the Mail Bridge composer or one-click loading into a user's saved vault.
 */
export const PREBUILT_EMAIL_TEMPLATES: CannedEmailTemplate[] = [
  {
    id: 'mail-builtin-quote-submission',
    ownerUserId: 'system',
    name: 'Formal Rack Quotation Submission',
    category: 'sales_rfq',
    color: 'indigo',
    tags: ['quote', 'rfq', 'outbound'],
    subject: 'Quotation {{quote_no}} · Project {{project_no}} — {{client_company}}',
    body: [
      'Dear {{client_name}},',
      '',
      'Thank you for sharing your warehouse storage requirements with MinMax Rack Industry Ltd.',
      '',
      'Please find our formal quotation ({{quote_no}}) for Project {{project_no}}: {{product_summary}} totaling {{quote_amount}}.',
      'Key highlights:',
      '- Rack capacity & design load: {{rack_capacity}}',
      '- Powder-coated corrosion-resistant steel finish manufactured at our Gazipur plant',
      '- Estimated delivery & installation lead time: {{lead_time}}',
      '- Quotation validity: {{validity_days}} days from date of issue',
      '',
      'Please let us know if you would like to review the CAD layout drawing or schedule a brief call to finalize specifications.',
      '',
      'Best regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['quote_no', 'project_no', 'client_company', 'client_name', 'product_summary', 'rack_capacity', 'quote_amount', 'lead_time', 'validity_days', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mail-builtin-quote-followup',
    ownerUserId: 'system',
    name: 'Client Quote Follow-Up (3-Day)',
    category: 'sales_rfq',
    color: 'sky',
    tags: ['follow-up', 'quote'],
    subject: 'Following Up: Project {{project_no}} / Quote {{quote_no}} — {{client_company}}',
    body: [
      'Dear {{client_name}},',
      '',
      'I hope your week is going well. I am following up on quotation {{quote_no}} for Project {{project_no}} ({{rack_capacity}}) sent on {{sent_date}}.',
      '',
      'Please let us know if your team has any questions regarding beam load ratings, floor anchoring, pricing breakdown, or installation scheduling. We would be glad to refine the proposal or arrange a quick technical review call.',
      '',
      'Best regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['project_no', 'quote_no', 'client_company', 'client_name', 'rack_capacity', 'sent_date', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mail-builtin-quote-revision',
    ownerUserId: 'system',
    name: 'Revised Quotation & Cost Optimization',
    category: 'sales_rfq',
    color: 'emerald',
    tags: ['quote', 'revision', 'outbound'],
    subject: 'Revised Quotation {{quote_no}} (Rev {{revision_no}}) · Project {{project_no}}',
    body: [
      'Dear {{client_name}},',
      '',
      'Following our discussion, we have prepared Revised Quotation {{quote_no}} (Rev {{revision_no}}) for Project {{project_no}} reflecting your updated bay count and {{rack_capacity}} storage configuration.',
      '',
      'Updated Summary: {{revision_notes}}',
      'Revised Total: {{quote_amount}}',
      'Expected Lead Time: {{lead_time}}',
      '',
      'This revision supersedes our earlier proposal. Kindly share your purchase order or written confirmation once approved.',
      '',
      'Warm regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['quote_no', 'revision_no', 'project_no', 'client_name', 'rack_capacity', 'revision_notes', 'quote_amount', 'lead_time', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mail-builtin-site-survey',
    ownerUserId: 'system',
    name: 'Site Survey & Technical Visit Scheduling',
    category: 'sales_rfq',
    color: 'violet',
    tags: ['follow-up', 'survey'],
    subject: 'Scheduling Warehouse Site Survey · Project {{project_no}} — {{client_company}}',
    body: [
      'Dear {{client_name}},',
      '',
      'To prepare an accurate structural layout for Project {{project_no}} (target capacity: {{rack_capacity}}) at {{site_location}}, our engineering team would like to conduct an on-site measurement survey.',
      '',
      'Could you please confirm which of the following dates works best for your warehouse manager?',
      '- Proposed Date/Time: {{proposed_slot}}',
      '',
      'Please share the on-site contact person and gate entry requirements if applicable.',
      '',
      'Best regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['project_no', 'client_company', 'client_name', 'rack_capacity', 'site_location', 'proposed_slot', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mail-builtin-order-kickoff',
    ownerUserId: 'system',
    name: 'Order Confirmation & Dispatch Schedule',
    category: 'dispatch',
    color: 'amber',
    tags: ['order', 'dispatch', 'client'],
    subject: 'Order Confirmed {{order_no}} · Project {{project_no}} — Dispatch Timeline',
    body: [
      'Dear {{client_name}},',
      '',
      'Thank you for placing order {{order_no}} (Project {{project_no}}, capacity {{rack_capacity}}) with MinMax Rack Industry Ltd. We have formally scheduled fabrication at our Gazipur manufacturing plant.',
      '',
      'Estimated Dispatch Date: {{dispatch_date}}',
      'Delivery Site: {{site_location}}',
      '',
      'Our dispatch desk will share packing list, challan, and vehicle details prior to shipment. Please reach out anytime for progress updates.',
      '',
      'Best regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['order_no', 'project_no', 'client_name', 'rack_capacity', 'dispatch_date', 'site_location', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'mail-builtin-post-delivery',
    ownerUserId: 'system',
    name: 'Post-Delivery Check-In & Warranty Care',
    category: 'support_sla',
    color: 'rose',
    tags: ['follow-up', 'support', 'sla'],
    subject: 'Post-Installation Check-In — Order {{order_no}}',
    body: [
      'Dear {{client_name}},',
      '',
      'We hope your new racking system installed under order {{order_no}} is performing smoothly for your operations.',
      '',
      'Please let us know if your team needs any load-signage placards, safety inspection guidance, or warranty documentation. We value your long-term partnership and welcome any feedback.',
      '',
      'Warm regards,',
      '{{sender_name}}',
      'MinMax Rack Industry Ltd.',
    ].join('\n'),
    variables: ['order_no', 'client_name', 'sender_name'],
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export function selectMissingBuiltInEmailTemplates(
  existingTemplates: Array<Pick<CannedEmailTemplate, 'name'>>,
  specificId?: string,
): CannedEmailTemplate[] {
  const existingNames = new Set(existingTemplates.map((t) => t.name.trim().toLowerCase()));
  return PREBUILT_EMAIL_TEMPLATES.filter((tpl) => {
    if (specificId && tpl.id !== specificId) return false;
    return !existingNames.has(tpl.name.trim().toLowerCase());
  });
}




