import type { Employee } from './types';

export type CommsDeliveryStatus = 'sent' | 'received' | 'queued_local' | 'failed';
export type CommsDirection = 'inbound' | 'outbound';

export interface MailboxOption {
  email: string;
  label: string;
  kind: 'personal' | 'department';
  departmentId: string | null;
}

export interface CommsEmailMessage {
  id: string;
  threadId: string;
  direction: CommsDirection;
  mailboxEmail: string;
  departmentId: string | null;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  status: CommsDeliveryStatus;
  deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
  providerNote: string | null;
  externalMessageId: string | null;
  ownerUserId: string | null;
  readByUserIds: string[];
  createdAt: string;
}

export interface CommsEmailThread {
  threadId: string;
  mailboxEmail: string;
  subject: string;
  latestMessage: CommsEmailMessage;
  messageCount: number;
  unreadCount: number;
  messages: CommsEmailMessage[];
}

export interface CommsWhatsappMessage {
  id: string;
  contactPhone: string;
  contactName: string;
  direction: CommsDirection;
  bodyText: string;
  status: CommsDeliveryStatus;
  deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
  providerNote: string | null;
  externalMessageId: string | null;
  departmentId: string | null;
  senderUserId: string | null;
  senderName: string | null;
  createdAt: string;
}

export interface CommsWhatsappThread {
  contactPhone: string;
  contactName: string;
  latestMessage: CommsWhatsappMessage;
  messageCount: number;
  messages: CommsWhatsappMessage[];
}

export interface CommsProviderStatus {
  emailConfigured: boolean;
  emailProvider: 'resend' | 'relay' | 'none';
  whatsappConfigured: boolean;
  whatsappPhoneLabel: string | null;
  accessibleMailboxes: MailboxOption[];
}

export const DEPARTMENT_MAILBOXES: MailboxOption[] = [
  { email: 'info@minmaxbd.net', label: 'Company General (info@)', kind: 'department', departmentId: 'dept-mgmt' },
  { email: 'sales@minmaxbd.net', label: 'Sales & Marketing', kind: 'department', departmentId: 'dept-sales' },
  { email: 'accounts@minmaxbd.net', label: 'Accounts & Finance', kind: 'department', departmentId: 'dept-accounts' },
  { email: 'hr@minmaxbd.net', label: 'HR & Admin', kind: 'department', departmentId: 'dept-hr' },
  { email: 'procurement@minmaxbd.net', label: 'Supply Chain & Procurement', kind: 'department', departmentId: 'dept-scm' },
  { email: 'engineering@minmaxbd.net', label: 'Engineering & Design', kind: 'department', departmentId: 'dept-eng' },
  { email: 'production@minmaxbd.net', label: 'Factory & Production', kind: 'department', departmentId: 'dept-prod' },
  { email: 'qc@minmaxbd.net', label: 'Quality Control', kind: 'department', departmentId: 'dept-qc' },
];

const GLOBAL_COMMS_ROLES = new Set(['MD', 'DIRECTOR', 'IT_ADMIN']);
const READ_ONLY_ROLES = new Set(['INTERNAL_AUDIT', 'EXTERNAL_AUDITOR']);

export function isValidEmailAddress(value: string): boolean {
  const trimmed = String(value || '').trim().toLowerCase();
  if (!trimmed || trimmed.length > 180) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(trimmed);
}

export function canSendComms(viewer: Pick<Employee, 'role'>): boolean {
  return !READ_ONLY_ROLES.has(viewer.role);
}

export function getAccessibleMailboxes(
  viewer: Pick<Employee, 'email' | 'departmentId' | 'role' | 'nameEn'>,
  boundPersonalEmail?: string | null,
): MailboxOption[] {
  const options: MailboxOption[] = [];
  const seen = new Set<string>();

  const personalCandidates = [boundPersonalEmail, viewer.email];
  for (const candidate of personalCandidates) {
    const email = String(candidate || '').trim().toLowerCase();
    if (email && isValidEmailAddress(email) && !seen.has(email)) {
      seen.add(email);
      options.push({
        email,
        label: `My Mailbox (${viewer.nameEn})`,
        kind: 'personal',
        departmentId: viewer.departmentId || null,
      });
      break;
    }
  }

  const hasGlobalScope = GLOBAL_COMMS_ROLES.has(viewer.role);
  for (const mb of DEPARTMENT_MAILBOXES) {
    const isSameDept = Boolean(mb.departmentId && mb.departmentId === viewer.departmentId);
    if (hasGlobalScope || isSameDept) {
      if (!seen.has(mb.email)) {
        seen.add(mb.email);
        options.push(mb);
      }
    }
  }

  return options;
}

export function isGlobalCommsViewer(viewer: Pick<Employee, 'role'>): boolean {
  return GLOBAL_COMMS_ROLES.has(viewer.role);
}

export function canAccessEmailMessage(
  viewer: Pick<Employee, 'id' | 'email' | 'departmentId' | 'role' | 'nameEn'>,
  msg: Pick<CommsEmailMessage, 'mailboxEmail' | 'fromEmail' | 'toEmail' | 'ownerUserId' | 'departmentId'>,
  boundPersonalEmail?: string | null,
): boolean {
  if (isGlobalCommsViewer(viewer)) return true;
  if (msg.ownerUserId && msg.ownerUserId === viewer.id) return true;

  const accessible = getAccessibleMailboxes(viewer, boundPersonalEmail).map((m) => m.email);
  const mailbox = String(msg.mailboxEmail || '').trim().toLowerCase();
  if (mailbox && accessible.includes(mailbox)) return true;

  const personal = String(boundPersonalEmail || viewer.email || '').trim().toLowerCase();
  if (personal && (msg.fromEmail.toLowerCase() === personal || msg.toEmail.toLowerCase() === personal)) {
    return true;
  }

  return false;
}

export function canAccessWhatsappMessage(
  viewer: Pick<Employee, 'id' | 'departmentId' | 'role'>,
  msg: Pick<CommsWhatsappMessage, 'senderUserId' | 'departmentId'>,
): boolean {
  if (isGlobalCommsViewer(viewer)) return true;
  if (msg.senderUserId && msg.senderUserId === viewer.id) return true;
  if (viewer.role === 'DEPT_HEAD' && msg.departmentId && msg.departmentId === viewer.departmentId) {
    return true;
  }
  // Allow sales/crm/hr/accounts teams to collaborate on their own department's WhatsApp queue
  if (
    msg.departmentId &&
    msg.departmentId === viewer.departmentId &&
    (viewer.departmentId === 'dept-sales' ||
      viewer.departmentId === 'dept-hr' ||
      viewer.departmentId === 'dept-accounts' ||
      viewer.departmentId === 'dept-scm')
  ) {
    return true;
  }
  return false;
}

export function normalizePhoneToWaDigits(raw: string): string | null {
  const digitsOnly = String(raw || '').replace(/[^\d]/g, '');
  if (!digitsOnly) return null;

  let normalized = digitsOnly;
  // Convert leading 00 international prefix (e.g. 008801...)
  if (normalized.startsWith('00')) {
    normalized = normalized.slice(2);
  }
  // Bangladesh local mobile format: 01XXXXXXXXX (11 digits) -> 8801XXXXXXXXX
  if (normalized.length === 11 && normalized.startsWith('01')) {
    normalized = `88${normalized}`;
  }
  // Bangladesh local without leading 0: 1XXXXXXXXX (10 digits) -> 8801XXXXXXXXX
  if (normalized.length === 10 && normalized.startsWith('1')) {
    normalized = `880${normalized}`;
  }

  if (normalized.length < 8 || normalized.length > 15) return null;
  return normalized;
}

export function formatWaDigitsDisplay(digits: string): string {
  const clean = String(digits || '').replace(/[^\d]/g, '');
  if (!clean) return '';
  if (clean.startsWith('880') && clean.length === 13) {
    return `+880 ${clean.slice(3, 7)}-${clean.slice(7)}`;
  }
  return `+${clean}`;
}

export function buildSafeWaMeUrl(phone: string, text?: string): string | null {
  const digits = normalizePhoneToWaDigits(phone);
  if (!digits) return null;
  const cleanText = String(text || '').trim().slice(0, 1000);
  if (!cleanText) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(cleanText)}`;
}

export function buildSafeMailtoUrl(to: string, subject?: string, body?: string): string | null {
  const recipient = String(to || '').trim();
  if (!isValidEmailAddress(recipient)) return null;
  const params = new URLSearchParams();
  const cleanSubject = String(subject || '').trim().slice(0, 200);
  const cleanBody = String(body || '').trim().slice(0, 2000);
  if (cleanSubject) params.set('subject', cleanSubject);
  if (cleanBody) params.set('body', cleanBody);
  const qs = params.toString();
  return qs ? `mailto:${recipient}?${qs}` : `mailto:${recipient}`;
}

export function normalizeThreadSubject(subject: string): string {
  return String(subject || '')
    .replace(/^\s*((re|fwd|fw)\s*:\s*)+/i, '')
    .trim()
    .slice(0, 180) || '(No Subject)';
}

export function deriveEmailThreadId(mailboxEmail: string, counterpartEmail: string, subject: string): string {
  const mb = String(mailboxEmail || '').trim().toLowerCase();
  const cp = String(counterpartEmail || '').trim().toLowerCase();
  const subj = normalizeThreadSubject(subject).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  return `thr-${mb.replace(/[^a-z0-9]+/g, '_')}-${cp.replace(/[^a-z0-9]+/g, '_')}-${subj || 'general'}`;
}

export function groupEmailThreads(
  messages: CommsEmailMessage[],
  viewerUserId: string,
): CommsEmailThread[] {
  const map = new Map<string, CommsEmailMessage[]>();
  for (const msg of messages) {
    const key = msg.threadId || msg.id;
    const list = map.get(key) || [];
    list.push(msg);
    map.set(key, list);
  }

  const threads: CommsEmailThread[] = [];
  for (const [threadId, msgs] of map.entries()) {
    const sorted = [...msgs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = sorted[sorted.length - 1];
    const unreadCount = sorted.filter(
      (m) => m.direction === 'inbound' && !m.readByUserIds.includes(viewerUserId),
    ).length;
    threads.push({
      threadId,
      mailboxEmail: latest.mailboxEmail,
      subject: normalizeThreadSubject(latest.subject),
      latestMessage: latest,
      messageCount: sorted.length,
      unreadCount,
      messages: sorted,
    });
  }

  return threads.sort((a, b) => b.latestMessage.createdAt.localeCompare(a.latestMessage.createdAt));
}

export type WhatsappTemplateCategory =
  | 'quote'
  | 'follow_up'
  | 'order_update'
  | 'dispatch'
  | 'support'
  | 'general';

export const WHATSAPP_TEMPLATE_CATEGORY_LABELS: Record<WhatsappTemplateCategory, string> = {
  quote: 'Quotation',
  follow_up: 'Follow-Up',
  order_update: 'Order Update',
  dispatch: 'Dispatch',
  support: 'Support',
  general: 'General',
};

export interface WhatsappQuickTemplate {
  id: string;
  ownerUserId: string;
  name: string;
  category: WhatsappTemplateCategory;
  shortcut: string;
  body: string;
  variables: string[];
  isBuiltIn?: boolean;
  updatedAt: string;
}

export const MAX_WHATSAPP_TEMPLATES = 40;

export const PREBUILT_WHATSAPP_TEMPLATES: WhatsappQuickTemplate[] = [
  {
    id: 'wa-builtin-quote',
    ownerUserId: 'system',
    name: 'Quotation Ready',
    category: 'quote',
    shortcut: '/quote',
    body: 'Salam {{client_name}}, your quotation {{quote_no}} (Project {{project_no}}) for {{product}} with {{rack_capacity}} capacity is ready. Total amount: {{amount}}. Please confirm if you need any adjustment.',
    variables: ['client_name', 'quote_no', 'project_no', 'product', 'rack_capacity', 'amount'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'wa-builtin-followup',
    ownerUserId: 'system',
    name: 'Quote Follow-Up',
    category: 'follow_up',
    shortcut: '/followup',
    body: 'Hello {{client_name}}, following up on quotation {{quote_no}} for project {{project_no}} ({{rack_capacity}}). Would you like to review the rack layout or delivery timeline with our engineering team?',
    variables: ['client_name', 'quote_no', 'project_no', 'rack_capacity'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'wa-builtin-survey',
    ownerUserId: 'system',
    name: 'Site Survey Booking',
    category: 'follow_up',
    shortcut: '/survey',
    body: 'Salam {{client_name}}, for project {{project_no}} ({{rack_capacity}}), our engineering team would like to schedule a site measurement visit at {{site_location}}. Please share a convenient date and time.',
    variables: ['client_name', 'project_no', 'rack_capacity', 'site_location'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'wa-builtin-dispatch',
    ownerUserId: 'system',
    name: 'Dispatch & Delivery Update',
    category: 'dispatch',
    shortcut: '/dispatch',
    body: 'Hello {{client_name}}, project {{project_no}} (order {{order_no}}, {{rack_capacity}}) is scheduled for dispatch from our Gazipur plant on {{dispatch_date}}. Vehicle details will follow shortly.',
    variables: ['client_name', 'project_no', 'order_no', 'rack_capacity', 'dispatch_date'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'wa-builtin-payment',
    ownerUserId: 'system',
    name: 'Payment Received Ack',
    category: 'order_update',
    shortcut: '/payment',
    body: 'Thank you {{client_name}}! We have received your payment against invoice {{invoice_no}} for project {{project_no}}. Our accounts team is issuing your updated receipt shortly.',
    variables: ['client_name', 'invoice_no', 'project_no'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'wa-builtin-thanks',
    ownerUserId: 'system',
    name: 'Inquiry Acknowledgment',
    category: 'support',
    shortcut: '/thanks',
    body: 'Thank you {{client_name}} for contacting MinMax Rack Industry Ltd.! We received your inquiry for {{rack_capacity}} racking (Ref: {{project_no}}) and our sales engineer will respond shortly.',
    variables: ['client_name', 'rack_capacity', 'project_no'],
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export function extractWhatsappTemplateVariables(text: string): string[] {
  const matches = String(text || '').match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) || [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const clean = raw.replace(/^\{\{\s*|\s*\}\}$/g, '');
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export function normalizeWhatsappShortcut(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned ? `/${cleaned}` : '';
}

export function interpolateWhatsappTemplate(
  body: string,
  values: Record<string, string>,
): string {
  return String(body || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    const val = values[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    if (key === 'client_company' && values.client_name?.trim()) return values.client_name.trim();
    if (key === 'amount' && values.quote_amount?.trim()) return values.quote_amount.trim();
    if (key === 'project_id' && values.project_no?.trim()) return values.project_no.trim();
    return match;
  });
}

export function sanitizeWhatsappTemplateInput(input: {
  name?: string;
  category?: string;
  shortcut?: string;
  body?: string;
}):
  | {
      ok: true;
      data: {
        name: string;
        category: WhatsappTemplateCategory;
        shortcut: string;
        body: string;
        variables: string[];
      };
    }
  | { ok: false; error: string } {
  const name = String(input.name || '').replace(/[<>]/g, '').trim().slice(0, 80);
  const body = String(input.body || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, 1500);
  if (name.length < 2) {
    return { ok: false, error: 'Template name must be at least 2 characters.' };
  }
  if (body.length < 5) {
    return { ok: false, error: 'Template message must be at least 5 characters.' };
  }
  const rawCat = String(input.category || 'general');
  const category: WhatsappTemplateCategory =
    rawCat === 'quote' ||
    rawCat === 'follow_up' ||
    rawCat === 'order_update' ||
    rawCat === 'dispatch' ||
    rawCat === 'support'
      ? rawCat
      : 'general';
  const shortcut = normalizeWhatsappShortcut(input.shortcut || '');
  const variables = extractWhatsappTemplateVariables(body);
  return {
    ok: true,
    data: { name, category, shortcut, body, variables },
  };
}


export function groupWhatsappThreads(messages: CommsWhatsappMessage[]): CommsWhatsappThread[] {
  const map = new Map<string, CommsWhatsappMessage[]>();
  for (const msg of messages) {
    const digits = normalizePhoneToWaDigits(msg.contactPhone) || msg.contactPhone;
    const list = map.get(digits) || [];
    list.push(msg);
    map.set(digits, list);
  }

  const threads: CommsWhatsappThread[] = [];
  for (const [contactPhone, msgs] of map.entries()) {
    const sorted = [...msgs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = sorted[sorted.length - 1];
    const namedMsg = [...sorted].reverse().find((m) => m.contactName && m.contactName !== contactPhone);
    threads.push({
      contactPhone,
      contactName: namedMsg?.contactName || formatWaDigitsDisplay(contactPhone),
      latestMessage: latest,
      messageCount: sorted.length,
      messages: sorted,
    });
  }

  return threads.sort((a, b) => b.latestMessage.createdAt.localeCompare(a.latestMessage.createdAt));
}
