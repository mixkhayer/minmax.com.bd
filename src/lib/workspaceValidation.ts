export type WorkspaceLinkType = 'doc' | 'slide' | 'form' | 'sheet' | 'drive_file';
export type ErpLinkModule = 'documents' | 'sales' | 'quality' | 'production' | 'website-cms';
export type ConcernCode = 'comp-rack' | 'comp-corp' | 'comp-care' | 'comp-furn';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const WORKSPACE_URL_PATTERN = /^https:\/\/(docs|drive|slides)\.google\.com\/.*$/;
export const EXTERNAL_WORKSPACE_URL_PATTERN =
  /^https:\/\/(docs|drive|slides|calendar|meet|mail|contacts|classroom)\.google\.com\/.*$/;

export const FIELD_LIMITS = {
  uidMax: 128,
  displayNameMax: 120,
  googleFileIdMax: 128,
  linkTitleMax: 200,
  webViewUrlMax: 500,
  noteTitleMax: 160,
  noteSummaryMax: 1000,
  emailSubjectMax: 200,
  emailBodyMax: 10000,
} as const;

export type WorkspaceServiceKey =
  | 'drive'
  | 'picker'
  | 'docs'
  | 'slides'
  | 'sheets'
  | 'forms'
  | 'gmail'
  | 'calendar'
  | 'tasks'
  | 'meet'
  | 'contacts'
  | 'chat'
  | 'classroom'
  | 'keep';

export interface WorkspaceServiceDefinition {
  key: WorkspaceServiceKey;
  label: string;
  requiredScopes: readonly string[];
  enterpriseNote?: string;
}

export const WORKSPACE_SERVICE_SCOPE_MAP: readonly WorkspaceServiceDefinition[] = [
  {
    key: 'drive',
    label: 'Google Drive',
    requiredScopes: ['https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/drive.readonly'],
  },
  {
    key: 'picker',
    label: 'Google Picker',
    requiredScopes: [
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.metadata.readonly',
    ],
  },
  {
    key: 'docs',
    label: 'Google Docs',
    requiredScopes: ['https://www.googleapis.com/auth/documents'],
  },
  {
    key: 'slides',
    label: 'Google Slides',
    requiredScopes: ['https://www.googleapis.com/auth/presentations'],
  },
  {
    key: 'sheets',
    label: 'Google Sheets',
    requiredScopes: ['https://www.googleapis.com/auth/spreadsheets'],
  },
  {
    key: 'forms',
    label: 'Google Forms',
    requiredScopes: [
      'https://www.googleapis.com/auth/forms.body',
      'https://www.googleapis.com/auth/forms.responses.readonly',
    ],
  },
  {
    key: 'gmail',
    label: 'Gmail',
    requiredScopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
    ],
  },
  {
    key: 'calendar',
    label: 'Google Calendar',
    requiredScopes: [
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/calendar.events',
    ],
  },
  {
    key: 'tasks',
    label: 'Google Tasks',
    requiredScopes: ['https://www.googleapis.com/auth/tasks'],
  },
  {
    key: 'meet',
    label: 'Google Meet',
    requiredScopes: ['https://www.googleapis.com/auth/meetings.space.created'],
  },
  {
    key: 'contacts',
    label: 'Google Contacts',
    requiredScopes: ['https://www.googleapis.com/auth/contacts'],
  },
  {
    key: 'chat',
    label: 'Google Chat',
    requiredScopes: [
      'https://www.googleapis.com/auth/chat.spaces.readonly',
      'https://www.googleapis.com/auth/chat.messages.create',
    ],
    enterpriseNote: 'Requires Business/Enterprise Google Workspace & Cloud Console Chat App config.',
  },
  {
    key: 'classroom',
    label: 'Google Classroom',
    requiredScopes: [
      'https://www.googleapis.com/auth/classroom.courses',
      'https://www.googleapis.com/auth/classroom.rosters.readonly',
    ],
  },
  {
    key: 'keep',
    label: 'Google Keep',
    requiredScopes: [],
    enterpriseNote:
      'Google Keep REST API is restricted to Enterprise domain-wide delegation; consumer notes sync via Firestore.',
  },
] as const;

export type ServiceAuthorizationStatus =
  | 'ready'
  | 'partial'
  | 'missing'
  | 'expired'
  | 'unauthenticated'
  | 'enterprise_only';

export interface ServiceScopeReport {
  key: WorkspaceServiceKey;
  label: string;
  status: ServiceAuthorizationStatus;
  missingScopes: string[];
  enterpriseNote?: string;
}

export function computeScopeStatus(
  grantedScopes: readonly string[],
  tokenPresent: boolean,
  isExpired: boolean
): ServiceScopeReport[] {
  const grantedSet = new Set(grantedScopes);
  return WORKSPACE_SERVICE_SCOPE_MAP.map((svc) => {
    if (svc.key === 'keep') {
      return {
        key: svc.key,
        label: svc.label,
        status: 'enterprise_only',
        missingScopes: [],
        enterpriseNote: svc.enterpriseNote,
      };
    }
    if (!tokenPresent) {
      return {
        key: svc.key,
        label: svc.label,
        status: 'unauthenticated',
        missingScopes: [...svc.requiredScopes],
        enterpriseNote: svc.enterpriseNote,
      };
    }
    if (isExpired) {
      return {
        key: svc.key,
        label: svc.label,
        status: 'expired',
        missingScopes: [],
        enterpriseNote: svc.enterpriseNote,
      };
    }
    const missingScopes = svc.requiredScopes.filter((s) => !grantedSet.has(s));
    let status: ServiceAuthorizationStatus = 'ready';
    if (missingScopes.length === svc.requiredScopes.length) {
      status = 'missing';
    } else if (missingScopes.length > 0) {
      status = 'partial';
    }
    return {
      key: svc.key,
      label: svc.label,
      status,
      missingScopes,
      enterpriseNote: svc.enterpriseNote,
    };
  });
}

export interface RawWorkspaceLinkInput {
  workspaceType: WorkspaceLinkType;
  googleFileId: string;
  title: string;
  erpModule: ErpLinkModule;
  webViewUrl: string;
}

export interface SanitizedWorkspaceLinkInput {
  workspaceType: WorkspaceLinkType;
  googleFileId: string;
  title: string;
  erpModule: ErpLinkModule;
  webViewUrl: string;
}

export function sanitizeWorkspaceLinkInput(
  input: RawWorkspaceLinkInput
): { ok: true; data: SanitizedWorkspaceLinkInput } | { ok: false; error: string } {
  const googleFileId = (input.googleFileId || '').trim().slice(0, FIELD_LIMITS.googleFileIdMax);
  if (!googleFileId || !ID_PATTERN.test(googleFileId)) {
    return {
      ok: false,
      error: 'Google File ID must contain only letters, numbers, hyphens, or underscores (max 128 chars).',
    };
  }

  const title = (input.title || '').trim().slice(0, FIELD_LIMITS.linkTitleMax);
  if (!title) {
    return { ok: false, error: 'Document title is required.' };
  }

  const webViewUrl = (input.webViewUrl || '').trim().slice(0, FIELD_LIMITS.webViewUrlMax);
  if (webViewUrl.length < 12 || !WORKSPACE_URL_PATTERN.test(webViewUrl)) {
    return {
      ok: false,
      error: 'URL must use https://docs.google.com/, https://slides.google.com/, or https://drive.google.com/.',
    };
  }

  return {
    ok: true,
    data: {
      workspaceType: input.workspaceType,
      googleFileId,
      title,
      erpModule: input.erpModule,
      webViewUrl,
    },
  };
}

export interface RawRackNoteInput {
  title: string;
  concernCode: ConcernCode;
  summary: string;
  linkedDocId?: string;
}

export function sanitizeRackNoteInput(
  input: RawRackNoteInput
):
  | {
      ok: true;
      data: { title: string; concernCode: ConcernCode; summary: string; linkedDocId: string };
    }
  | { ok: false; error: string } {
  const title = (input.title || '').trim().slice(0, FIELD_LIMITS.noteTitleMax);
  if (!title) {
    return { ok: false, error: 'Note title is required.' };
  }

  const summary = (input.summary || '').trim().slice(0, FIELD_LIMITS.noteSummaryMax);
  if (!summary) {
    return { ok: false, error: 'Note summary cannot be empty.' };
  }

  const linkedDocId = (input.linkedDocId || '').trim().slice(0, FIELD_LIMITS.googleFileIdMax);
  if (linkedDocId && !ID_PATTERN.test(linkedDocId)) {
    return {
      ok: false,
      error: 'Linked Document ID may only contain letters, numbers, hyphens, or underscores.',
    };
  }

  return {
    ok: true,
    data: {
      title,
      concernCode: input.concernCode,
      summary,
      linkedDocId,
    },
  };
}

export function validateGmailSendInput(input: {
  to: string;
  subject: string;
  body: string;
}):
  | { ok: true; data: { to: string; subject: string; body: string } }
  | { ok: false; error: string } {
  const rawTo = (input.to || '').trim();
  if (/[\r\n]/.test(rawTo)) {
    return { ok: false, error: 'Recipient address cannot contain line breaks.' };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(rawTo)) {
    return { ok: false, error: 'Enter a valid recipient email address.' };
  }

  const rawSubject = (input.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, FIELD_LIMITS.emailSubjectMax);
  if (!rawSubject) {
    return { ok: false, error: 'Email subject is required.' };
  }

  const body = (input.body || '').trim().slice(0, FIELD_LIMITS.emailBodyMax);
  if (!body) {
    return { ok: false, error: 'Email message body cannot be empty.' };
  }

  return {
    ok: true,
    data: {
      to: rawTo,
      subject: rawSubject,
      body,
    },
  };
}

export function encodeRfc2822Email(input: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const safe = validateGmailSendInput(input);
  if (!safe.ok) {
    throw new Error(safe.error);
  }
  const hasNonAscii = /[^\x20-\x7E]/.test(safe.data.subject);
  const subjectHeader = hasNonAscii
    ? `=?UTF-8?B?${bytesToBase64(new TextEncoder().encode(safe.data.subject))}?=`
    : safe.data.subject;

  const cleanInReplyTo = (input.inReplyTo || '').replace(/[\r\n]+/g, '').trim();
  const cleanReferences = (input.references || '').replace(/[\r\n]+/g, ' ').trim();

  const headerLines = [
    `To: ${safe.data.to}`,
    `Subject: ${subjectHeader}`,
    ...(cleanInReplyTo ? [`In-Reply-To: ${cleanInReplyTo}`] : []),
    ...(cleanReferences ? [`References: ${cleanReferences}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    safe.data.body,
  ];
  const rfc2822 = headerLines.join('\r\n');

  const bytes = new TextEncoder().encode(rfc2822);
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64UrlToUtf8(encoded: string): string {
  const clean = (encoded || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  if (!clean) return '';
  const padLen = (4 - (clean.length % 4)) % 4;
  const padded = clean + '='.repeat(padLen);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

export function stripHtmlSafelyToText(html: string): string {
  return (html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractEmailAddressFromHeader(headerValue: string): string {
  const raw = (headerValue || '').trim();
  const angleMatch = raw.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angleMatch?.[1]) return angleMatch[1].trim();
  const plainMatch = raw.match(/([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)/);
  return plainMatch?.[1]?.trim() || '';
}

export function buildReplySubject(subject: string): string {
  const clean = (subject || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return 'Re: MinMax Project Update';
  return /^re:/i.test(clean) ? clean : `Re: ${clean}`;
}

export function buildProjectEmailQuery(projectKeyword: string, customQuery: string): string {
  const proj = projectKeyword.replace(/["\r\n]/g, '').trim();
  const custom = customQuery.replace(/[\r\n]/g, '').trim();
  if (proj && custom) return `"${proj}" ${custom}`;
  if (proj) return `"${proj}"`;
  return custom;
}

export interface ParsedGmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  messageIdHeader: string;
  replyToAddress: string;
}

export interface ParsedGmailMessageDetail extends ParsedGmailMessageSummary {
  referencesHeader: string;
  bodyText: string;
}

interface GmailMimePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMimePart[];
}

function collectMimeBodyText(part: GmailMimePart | undefined): { plain: string; html: string } {
  if (!part) return { plain: '', html: '' };
  let plain = '';
  let html = '';

  const mime = (part.mimeType || '').toLowerCase();
  if (mime === 'text/plain' && part.body?.data) {
    plain = decodeBase64UrlToUtf8(part.body.data);
  } else if (mime === 'text/html' && part.body?.data) {
    html = decodeBase64UrlToUtf8(part.body.data);
  } else if (!mime.startsWith('multipart/') && part.body?.data && !plain) {
    plain = decodeBase64UrlToUtf8(part.body.data);
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      const sub = collectMimeBodyText(child);
      if (!plain && sub.plain) plain = sub.plain;
      if (!html && sub.html) html = sub.html;
    }
  }
  return { plain, html };
}

export function parseGmailMessageSummary(payload: unknown): ParsedGmailMessageSummary {
  const msg = payload as {
    id?: string;
    threadId?: string;
    snippet?: string;
    payload?: { headers?: Array<{ name?: string; value?: string }> };
  };
  const headers = Array.isArray(msg?.payload?.headers) ? msg.payload.headers : [];
  const getHeader = (name: string): string => {
    const match = headers.find((h) => (h.name || '').toLowerCase() === name.toLowerCase());
    return match?.value?.trim() || '';
  };
  const from = getHeader('From') || 'Unknown Sender';
  const replyTo = getHeader('Reply-To') || from;
  return {
    id: msg?.id || '',
    threadId: msg?.threadId || '',
    subject: getHeader('Subject') || '(No Subject)',
    from,
    to: getHeader('To') || '',
    date: getHeader('Date') || '',
    snippet: msg?.snippet || '',
    messageIdHeader: getHeader('Message-ID') || getHeader('Message-Id'),
    replyToAddress: extractEmailAddressFromHeader(replyTo),
  };
}

export function extractGmailMessageDetail(payload: unknown): ParsedGmailMessageDetail {
  const summary = parseGmailMessageSummary(payload);
  const msg = payload as {
    snippet?: string;
    payload?: GmailMimePart & { headers?: Array<{ name?: string; value?: string }> };
  };
  const headers = Array.isArray(msg?.payload?.headers) ? msg.payload.headers : [];
  const refHeader =
    headers.find((h) => (h.name || '').toLowerCase() === 'references')?.value?.trim() || '';

  const extracted = collectMimeBodyText(msg?.payload);
  const bodyText =
    extracted.plain.trim() ||
    (extracted.html ? stripHtmlSafelyToText(extracted.html) : '') ||
    (msg?.snippet || '').trim();

  return {
    ...summary,
    referencesHeader: refHeader,
    bodyText,
  };
}

export function sanitizeSheetRangeInput(sheetTitle: string, cellRange = 'A1:H25'): string {
  const cleanTab = (sheetTitle || 'Sheet1').replace(/'/g, "''").trim() || 'Sheet1';
  const cleanCellRange = /^[A-Za-z]+\d*:[A-Za-z]+\d*$/.test(cellRange.trim())
    ? cellRange.trim().toUpperCase()
    : 'A1:H25';
  return `'${cleanTab}'!${cleanCellRange}`;
}

export function transformSheetRowsToObjects(values: unknown): {
  headers: string[];
  rows: Array<Record<string, string>>;
} {
  if (!Array.isArray(values) || values.length === 0) {
    return { headers: [], rows: [] };
  }
  const rawHeaderRow = Array.isArray(values[0]) ? values[0] : [];
  const headers = rawHeaderRow.map((cell, idx) => {
    const text = String(cell ?? '').trim();
    return text || `Column_${idx + 1}`;
  });
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < values.length; i++) {
    const rowArr = Array.isArray(values[i]) ? values[i] : [];
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = String(rowArr[idx] ?? '');
    });
    rows.push(record);
  }
  return { headers, rows };
}

export interface ChatMessageLite {
  name?: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; name?: string };
}

export interface ChatSpaceSummary {
  messageCount: number;
  participants: string[];
  latestTimestamp: string | null;
  highlights: string[];
}

export function summarizeChatMessages(messages: readonly ChatMessageLite[]): ChatSpaceSummary {
  const participantsSet = new Set<string>();
  const highlights: string[] = [];
  let latestTimestamp: string | null = null;

  for (const m of messages) {
    const senderName = (m.sender?.displayName || m.sender?.name || 'Member').trim();
    participantsSet.add(senderName);
    if (m.createTime && (!latestTimestamp || m.createTime > latestTimestamp)) {
      latestTimestamp = m.createTime;
    }
    const cleanText = (m.text || '').replace(/\s+/g, ' ').trim();
    if (cleanText && highlights.length < 5) {
      highlights.push(`${senderName}: ${cleanText.slice(0, 120)}`);
    }
  }

  return {
    messageCount: messages.length,
    participants: Array.from(participantsSet),
    latestTimestamp,
    highlights,
  };
}

export function extractGoogleDocsPlainText(docPayload: unknown): string {
  const content = (docPayload as { body?: { content?: Array<Record<string, unknown>> } })?.body?.content;
  if (!Array.isArray(content)) return '';
  const chunks: string[] = [];
  for (const block of content) {
    const paragraph = block.paragraph as { elements?: Array<{ textRun?: { content?: string } }> } | undefined;
    if (paragraph && Array.isArray(paragraph.elements)) {
      const line = paragraph.elements.map((el) => el.textRun?.content ?? '').join('');
      if (line.trim()) chunks.push(line.trimEnd());
    }
  }
  return chunks.join('\n').trim();
}

export function detectChatAppNotConfiguredError(status: number, bodyText: string): boolean {
  if (status === 404 && /chat app not found|turn on the chat api|configure the app/i.test(bodyText)) {
    return true;
  }
  return /Google Chat app not found/i.test(bodyText);
}

export function detectInsufficientScopeError(status: number, bodyText: string): boolean {
  if (status === 401) return true;
  if (
    status === 403 &&
    /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|insufficient authentication scopes/i.test(
      bodyText
    )
  ) {
    return true;
  }
  return false;
}

export function sanitizeSafeHttpUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  if (WORKSPACE_URL_PATTERN.test(trimmed)) return trimmed;
  return null;
}

export function sanitizeExternalWorkspaceUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  if (EXTERNAL_WORKSPACE_URL_PATTERN.test(trimmed)) return trimmed;
  return null;
}

export const WORKSPACE_SCOPE_LABELS: Record<string, { label: string; api: string }> = {
  'https://www.googleapis.com/auth/drive': { label: 'Full Drive Access', api: 'Drive' },
  'https://www.googleapis.com/auth/drive.file': { label: 'App-Created & Picked Drive Files', api: 'Drive / Picker' },
  'https://www.googleapis.com/auth/drive.readonly': { label: 'Drive Read & PDF Export', api: 'Drive' },
  'https://www.googleapis.com/auth/drive.metadata.readonly': { label: 'Drive File Metadata', api: 'Picker' },
  'https://www.googleapis.com/auth/documents': { label: 'Create & Edit Google Docs', api: 'Docs' },
  'https://www.googleapis.com/auth/documents.readonly': { label: 'Read Google Docs', api: 'Docs' },
  'https://www.googleapis.com/auth/presentations': { label: 'Create & Edit Google Slides', api: 'Slides' },
  'https://www.googleapis.com/auth/presentations.readonly': { label: 'Read Google Slides', api: 'Slides' },
  'https://www.googleapis.com/auth/spreadsheets': { label: 'Create & Edit Google Sheets', api: 'Sheets' },
  'https://www.googleapis.com/auth/spreadsheets.readonly': { label: 'Read Google Sheets', api: 'Sheets' },
  'https://www.googleapis.com/auth/forms.body': { label: 'Create & Edit Google Forms', api: 'Forms' },
  'https://www.googleapis.com/auth/forms.body.readonly': { label: 'Read Google Forms Structure', api: 'Forms' },
  'https://www.googleapis.com/auth/forms.responses.readonly': { label: 'Read Form Responses', api: 'Forms' },
  'https://www.googleapis.com/auth/gmail.readonly': { label: 'Read Gmail Messages', api: 'Gmail' },
  'https://www.googleapis.com/auth/gmail.send': { label: 'Send Gmail Messages', api: 'Gmail' },
  'https://www.googleapis.com/auth/gmail.compose': { label: 'Compose Gmail Drafts', api: 'Gmail' },
  'https://www.googleapis.com/auth/calendar.events': { label: 'Manage Calendar Events', api: 'Calendar' },
  'https://www.googleapis.com/auth/calendar.readonly': { label: 'Read Calendar Events', api: 'Calendar' },
  'https://www.googleapis.com/auth/tasks': { label: 'Manage Google Tasks', api: 'Tasks' },
  'https://www.googleapis.com/auth/tasks.readonly': { label: 'Read Google Tasks', api: 'Tasks' },
  'https://www.googleapis.com/auth/meetings.space.created': { label: 'Create Google Meet Spaces', api: 'Meet' },
  'https://www.googleapis.com/auth/meetings.space.readonly': { label: 'Read Google Meet Spaces', api: 'Meet' },
  'https://www.googleapis.com/auth/contacts': { label: 'Manage Google Contacts', api: 'Contacts' },
  'https://www.googleapis.com/auth/contacts.readonly': { label: 'Read Google Contacts', api: 'Contacts' },
  'https://www.googleapis.com/auth/userinfo.email': { label: 'Account Email Address', api: 'Identity' },
  'https://www.googleapis.com/auth/userinfo.profile': { label: 'Account Profile Info', api: 'Identity' },
  'https://www.googleapis.com/auth/chat.spaces': { label: 'Manage Chat Spaces', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.spaces.create': { label: 'Create Chat Spaces', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.spaces.readonly': { label: 'Read Chat Spaces', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages': { label: 'Manage Chat Messages', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages.create': { label: 'Send Chat Messages', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages.readonly': { label: 'Read Chat Messages', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages.reactions': { label: 'Manage Chat Reactions', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages.reactions.create': { label: 'Create Chat Reactions', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.messages.reactions.readonly': { label: 'Read Chat Reactions', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.memberships': { label: 'Manage Chat Memberships', api: 'Chat' },
  'https://www.googleapis.com/auth/chat.memberships.readonly': { label: 'Read Chat Memberships', api: 'Chat' },
  'https://www.googleapis.com/auth/classroom.courses': { label: 'Manage Classroom Courses', api: 'Classroom' },
  'https://www.googleapis.com/auth/classroom.courses.readonly': { label: 'Read Classroom Courses', api: 'Classroom' },
  'https://www.googleapis.com/auth/classroom.coursework.students': { label: 'Manage Coursework', api: 'Classroom' },
  'https://www.googleapis.com/auth/classroom.rosters.readonly': { label: 'Read Course Rosters', api: 'Classroom' },
};

export function describeWorkspaceScope(scopeUri: string): { scope: string; label: string; api: string } {
  const known = WORKSPACE_SCOPE_LABELS[scopeUri];
  if (known) {
    return { scope: scopeUri, label: known.label, api: known.api };
  }
  const shortName = scopeUri.replace('https://www.googleapis.com/auth/', '') || scopeUri;
  return { scope: scopeUri, label: shortName, api: 'Google' };
}

export function computeRemainingScopesAfterRevoke(
  grantedScopes: readonly string[],
  scopesToRevoke: readonly string[]
): { remainingScopes: string[]; removedScopes: string[] } {
  const revokeSet = new Set(scopesToRevoke);
  const remainingScopes: string[] = [];
  const removedScopes: string[] = [];
  for (const s of grantedScopes) {
    if (revokeSet.has(s)) removedScopes.push(s);
    else remainingScopes.push(s);
  }
  return { remainingScopes, removedScopes };
}

export type ErpDocumentTemplateType = 'quote' | 'project_brief';

export interface ErpDocumentProductInput {
  sku: string;
  nameEn: string;
  shortDescEn: string;
  specs: Array<{ parameter: string; value: string; unit?: string }>;
}

export interface ErpDocumentPlanInput {
  templateType: ErpDocumentTemplateType;
  referenceCode: string;
  customerOrClientName: string;
  contactEmail?: string;
  contactPhone?: string;
  projectTitle: string;
  concernName: string;
  departmentName: string;
  preparedBy: string;
  preparedByRole: string;
  companyLegalName: string;
  hqAddress: string;
  factoryAddress: string;
  hotline: string;
  isoCertification: string;
  stageOrStatus: string;
  estimatedDispatchOrTimeline?: string;
  totalAmountBdt?: number | null;
  validityDays?: number;
  notes?: string;
  products: ErpDocumentProductInput[];
  generatedDateLabel: string;
}

export interface ErpDocumentPlan {
  templateType: ErpDocumentTemplateType;
  title: string;
  pdfFilename: string;
  previewText: string;
  docsBatchRequests: Array<Record<string, unknown>>;
}

function cleanSingleLine(val: string | undefined, maxLen = 180): string {
  return (val || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildErpDocumentPlan(input: ErpDocumentPlanInput): ErpDocumentPlan {
  const typeLabel = input.templateType === 'quote' ? 'Commercial Quote' : 'Project Brief';
  const ref = cleanSingleLine(input.referenceCode, 60) || 'MM-DOC';
  const client = cleanSingleLine(input.customerOrClientName, 120) || 'Valued Client';
  const proj = cleanSingleLine(input.projectTitle, 160) || 'Industrial Racking Solution';
  const title = `${ref} — ${typeLabel} — ${client}`.slice(0, FIELD_LIMITS.linkTitleMax);
  const slugBase = `${input.templateType}-${ref}-${client}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const pdfFilename = `${slugBase || 'minmax-document'}.pdf`;

  interface StyledSegment {
    text: string;
    namedStyleType?: 'TITLE' | 'HEADING_1' | 'HEADING_2' | 'NORMAL_TEXT';
    bold?: boolean;
    accentColor?: boolean;
  }

  const segments: StyledSegment[] = [
    {
      text: `${cleanSingleLine(input.companyLegalName, 140) || 'MinMax Rack Industry Ltd.'}\n`,
      namedStyleType: 'TITLE',
      bold: true,
      accentColor: true,
    },
    {
      text: `${cleanSingleLine(input.concernName, 120)} · ${cleanSingleLine(input.isoCertification, 100) || 'ISO 9001:2015 Certified'}\n`,
      namedStyleType: 'NORMAL_TEXT',
    },
    {
      text: `${typeLabel.toUpperCase()}: ${proj}\n`,
      namedStyleType: 'HEADING_1',
      bold: true,
      accentColor: true,
    },
    {
      text: `Reference: ${ref}  |  Date: ${cleanSingleLine(input.generatedDateLabel, 40)}  |  Status: ${cleanSingleLine(input.stageOrStatus, 60)}\n`,
      namedStyleType: 'NORMAL_TEXT',
    },
    {
      text: '1. Client & Stakeholder Profile\n',
      namedStyleType: 'HEADING_2',
      bold: true,
      accentColor: true,
    },
    {
      text: [
        `Client / Account: ${client}`,
        input.contactEmail ? `Contact Email: ${cleanSingleLine(input.contactEmail, 120)}` : null,
        input.contactPhone ? `Contact Phone: ${cleanSingleLine(input.contactPhone, 60)}` : null,
        `Department Owner: ${cleanSingleLine(input.departmentName, 100)}`,
        `Prepared By: ${cleanSingleLine(input.preparedBy, 100)} (${cleanSingleLine(input.preparedByRole, 60)})`,
      ]
        .filter(Boolean)
        .join('\n') + '\n',
      namedStyleType: 'NORMAL_TEXT',
    },
    {
      text: '2. Selected Engineering & Product Specifications\n',
      namedStyleType: 'HEADING_2',
      bold: true,
      accentColor: true,
    },
  ];

  if (input.products.length === 0) {
    segments.push({
      text: 'Custom engineered storage & industrial racking configuration per approved site survey.\n',
      namedStyleType: 'NORMAL_TEXT',
    });
  } else {
    const productLines = input.products.slice(0, 6).map((p, idx) => {
      const specSummary = p.specs
        .slice(0, 4)
        .map((s) => `${cleanSingleLine(s.parameter, 40)}: ${cleanSingleLine(s.value, 40)}${s.unit ? ` ${cleanSingleLine(s.unit, 16)}` : ''}`)
        .join(' · ');
      return `${idx + 1}. [${cleanSingleLine(p.sku, 32)}] ${cleanSingleLine(p.nameEn, 100)}\n   Summary: ${cleanSingleLine(p.shortDescEn, 220)}${specSummary ? `\n   Key Specs: ${specSummary}` : ''}`;
    });
    segments.push({
      text: productLines.join('\n') + '\n',
      namedStyleType: 'NORMAL_TEXT',
    });
  }

  segments.push({
    text:
      input.templateType === 'quote'
        ? '3. Commercial Summary & Validity\n'
        : '3. Implementation Scope & Schedule\n',
    namedStyleType: 'HEADING_2',
    bold: true,
    accentColor: true,
  });

  const amountLine =
    typeof input.totalAmountBdt === 'number' && input.totalAmountBdt > 0
      ? `Estimated / Quoted Value: BDT ${Math.round(input.totalAmountBdt).toLocaleString('en-US')}`
      : 'Commercial Value: Subject to final engineering BOQ & site measurement';
  const validityLine =
    input.templateType === 'quote'
      ? `Quotation Validity: ${Math.max(1, Math.min(180, input.validityDays ?? 30))} days from issue date`
      : null;
  const timelineLine = input.estimatedDispatchOrTimeline
    ? `Target Schedule / Dispatch: ${cleanSingleLine(input.estimatedDispatchOrTimeline, 100)}`
    : null;
  const noteLine = input.notes?.trim()
    ? `Engineering & Execution Notes: ${input.notes.trim().slice(0, 800)}`
    : null;

  segments.push({
    text:
      [amountLine, validityLine, timelineLine, noteLine].filter(Boolean).join('\n') + '\n',
    namedStyleType: 'NORMAL_TEXT',
  });

  segments.push({
    text: '4. Corporate Offices & Manufacturing Verification\n',
    namedStyleType: 'HEADING_2',
    bold: true,
    accentColor: true,
  });

  segments.push({
    text: [
      `Corporate HQ: ${cleanSingleLine(input.hqAddress, 180)}`,
      `Manufacturing Plant: ${cleanSingleLine(input.factoryAddress, 180)}`,
      `Hotline: ${cleanSingleLine(input.hotline, 60)}`,
      'Generated directly from MinMax Family ERP via Google Docs API.',
    ].join('\n') + '\n',
    namedStyleType: 'NORMAL_TEXT',
  });

  const fullText = segments.map((s) => s.text).join('');
  const docsBatchRequests: Array<Record<string, unknown>> = [
    {
      insertText: {
        location: { index: 1 },
        text: fullText,
      },
    },
  ];

  let cursor = 1;
  for (const seg of segments) {
    const startIndex = cursor;
    const endIndex = cursor + seg.text.length;
    cursor = endIndex;

    if (seg.namedStyleType && seg.namedStyleType !== 'NORMAL_TEXT') {
      docsBatchRequests.push({
        updateParagraphStyle: {
          range: { startIndex, endIndex },
          paragraphStyle: {
            namedStyleType: seg.namedStyleType,
            spaceAbove: { magnitude: seg.namedStyleType === 'TITLE' ? 4 : 10, unit: 'PT' },
            spaceBelow: { magnitude: 4, unit: 'PT' },
          },
          fields: 'namedStyleType,spaceAbove,spaceBelow',
        },
      });
    }

    if (seg.bold || seg.accentColor) {
      const textStyle: Record<string, unknown> = {};
      const fields: string[] = [];
      if (seg.bold) {
        textStyle.bold = true;
        fields.push('bold');
      }
      if (seg.accentColor) {
        textStyle.foregroundColor = {
          color: {
            rgbColor: { red: 0.106, green: 0.212, blue: 0.365 },
          },
        };
        fields.push('foregroundColor');
      }
      docsBatchRequests.push({
        updateTextStyle: {
          range: { startIndex, endIndex: Math.max(startIndex + 1, endIndex - 1) },
          textStyle,
          fields: fields.join(','),
        },
      });
    }
  }

  return {
    templateType: input.templateType,
    title,
    pdfFilename,
    previewText: fullText,
    docsBatchRequests,
  };
}

export interface DailyScheduleItem {
  id: string;
  source: 'erp_approval' | 'erp_dispatch' | 'google_task';
  title: string;
  subtitle: string;
  timeOrDeadline: string;
  statusLabel: string;
  priority: 'urgent' | 'high' | 'normal' | 'low';
  googleTaskId?: string;
  completed?: boolean;
}

export function computeUtcDayBoundsForLocalDate(ymd: string): { timeMin: string; timeMax: string } {
  const clean = /^\d{4}-\d{2}-\d{2}$/.test((ymd || '').trim())
    ? ymd.trim()
    : new Date().toISOString().slice(0, 10);
  const start = new Date(`${clean}T00:00:00`);
  const end = new Date(`${clean}T23:59:59.999`);
  return {
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
  };
}

export function formatCalendarTimeRange(startIso: string, endIso: string): string {
  if (!startIso) return 'All Day';
  if (/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return 'All Day';
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime())) return startIso;
  const fmt = (d: Date) =>
    d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  if (Number.isNaN(e.getTime())) return fmt(s);
  return `${fmt(s)} – ${fmt(e)}`;
}

export function formatCalendarEventDateAndRange(startIso: string, endIso: string): {
  dateBadge: string;
  timeRange: string;
} {
  if (!startIso) return { dateBadge: 'Scheduled', timeRange: 'All Day' };
  const s = /^\d{4}-\d{2}-\d{2}$/.test(startIso)
    ? new Date(`${startIso}T12:00:00`)
    : new Date(startIso);
  if (Number.isNaN(s.getTime())) {
    return { dateBadge: startIso.slice(0, 10), timeRange: formatCalendarTimeRange(startIso, endIso) };
  }
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const eventDay = new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const diffDays = Math.round((eventDay.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000));
  const dateBadge =
    diffDays === 0
      ? 'Today'
      : diffDays === 1
      ? 'Tomorrow'
      : s.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return {
    dateBadge,
    timeRange: formatCalendarTimeRange(startIso, endIso),
  };
}

export function buildErpDailyTaskItems(input: {
  selectedDateYmd: string;
  requests: Array<{
    id: string;
    requestNumber: string;
    title: string;
    status: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    steps: Array<{ status: string; slaDeadline: string; roleLabel: string }>;
  }>;
  quoteTrackers: Array<{
    id: string;
    quoteNumber: string;
    customerName: string;
    projectTitle: string;
    currentStage: string;
    estimatedDispatchDate: string;
  }>;
  googleTasks: Array<{
    id: string;
    title: string;
    notes?: string;
    status: 'needsAction' | 'completed';
    due?: string;
  }>;
}): DailyScheduleItem[] {
  const items: DailyScheduleItem[] = [];
  const targetYmd = (input.selectedDateYmd || '').trim();

  for (const task of input.googleTasks) {
    const dueYmd = task.due ? task.due.slice(0, 10) : '';
    if (!dueYmd || !targetYmd || dueYmd === targetYmd) {
      items.push({
        id: `gtask-${task.id}`,
        source: 'google_task',
        title: task.title,
        subtitle: task.notes || 'Google Tasks action item',
        timeOrDeadline: dueYmd ? `Due ${dueYmd}` : 'Active Google Task',
        statusLabel: task.status === 'completed' ? 'Completed' : 'Open',
        priority: 'normal',
        googleTaskId: task.id,
        completed: task.status === 'completed',
      });
    }
  }

  for (const req of input.requests) {
    if (req.status !== 'pending') continue;
    const activeStep = req.steps.find((s) => s.status === 'pending') ?? req.steps[0];
    const deadlineIso = activeStep?.slaDeadline || '';
    items.push({
      id: `req-${req.id}`,
      source: 'erp_approval',
      title: `${req.requestNumber}: ${req.title}`,
      subtitle: activeStep ? `Approval Stage: ${activeStep.roleLabel}` : 'Pending ERP Approval',
      timeOrDeadline: deadlineIso ? `SLA ${deadlineIso.slice(0, 10)}` : 'Pending Approval',
      statusLabel: req.priority.toUpperCase(),
      priority: req.priority,
    });
  }

  for (const qt of input.quoteTrackers) {
    const dispatchYmd = (qt.estimatedDispatchDate || '').slice(0, 10);
    if (!targetYmd || !dispatchYmd || dispatchYmd >= targetYmd) {
      items.push({
        id: `qt-${qt.id}`,
        source: 'erp_dispatch',
        title: `${qt.quoteNumber} — ${qt.customerName}`,
        subtitle: `${qt.projectTitle} (${qt.currentStage})`,
        timeOrDeadline: dispatchYmd ? `Dispatch ${dispatchYmd}` : qt.currentStage,
        statusLabel: qt.currentStage,
        priority: 'normal',
      });
    }
  }

  return items;
}

