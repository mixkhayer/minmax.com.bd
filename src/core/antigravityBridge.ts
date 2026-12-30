import { RoleLevel } from './types';

export type AntigravityWebhookEventType =
  | 'RDR_DRAFT_BRIEF_DISPATCH'
  | 'RDR_AI_DRAFT_CALLBACK'
  | 'RDR_SIGNATURE_REJECTED'
  | 'RDR_REPLAY_REJECTED';

export type WebhookChannel =
  | 'ANTIGRAVITY'
  | 'WHATSAPP'
  | 'EMAIL'
  | 'ERP_INTERNAL';

export type RdrActorRole = RoleLevel | 'CLIENT' | 'ANTIGRAVITY_ENGINE';

export interface DualKeySecretPair {
  current: string;
  currentVersion: string;
  previous?: string;
  previousVersion?: string;
}

export interface RackDimensionsMm {
  length: number;
  width: number;
  height: number;
}

export interface DraftBriefInput {
  rdrId: string;
  correlationId: string;
  eventId?: string;
  companyId: string;
  clientName: string;
  rackSystemType: string;
  dimensionsMm: RackDimensionsMm;
  loadCapacityKgPerLevel: number;
  shelfCount: number;
  referencePhotos: string[];
  clientRequirements: string;
  submittedBy: string;
  submittedByRole: RdrActorRole;
  submittedAtIso?: string;
}

export interface AiDraftBomLineItem {
  sku: string;
  description: string;
  quantity: number;
  unit: string;
  internalUnitCostBdt: number;
}

export interface AiDraftBomEstimate {
  items: AiDraftBomLineItem[];
  estimatedSteelKg: number;
  wastagePct: number;
  internalEstimatedCostBdt: number;
  targetMarginPct: number;
  recommendedUnitPriceBdt: number;
}

export interface ClientSafeProposalSummary {
  headline: string;
  dimensionsLabel: string;
  loadRatingLabel: string;
  shelfConfiguration: string;
  estimatedLeadTimeDays: number;
  engineeringHighlights: string[];
  disclaimer: string;
}

export interface AntigravityAiDraftCallbackPayload {
  rdrId: string;
  correlationId: string;
  version: string;
  aiLayoutProposalNotes: string;
  draftBomEstimate: AiDraftBomEstimate;
  clientSafeProposalSummary: ClientSafeProposalSummary;
  generatedAtIso: string;
  autoApproved: false;
  autoFrozen: false;
}

export interface SanitizedAiDraftView {
  rdrId: string;
  correlationId: string;
  version: string;
  aiLayoutProposalNotes: string;
  clientSafeProposalSummary: ClientSafeProposalSummary;
  generatedAtIso: string;
  internalCostRedacted: boolean;
  draftBomEstimate?: AiDraftBomEstimate;
}

export interface AntigravityWebhookEnvelope<T> {
  eventId: string;
  correlationId: string;
  eventType: AntigravityWebhookEventType;
  version: string;
  timestampIso: string;
  nonce: string;
  keyVersion: string;
  companyId: string;
  payload: T;
}

export interface AntigravitySignatureHeaders {
  'x-ag-signature': string;
  'x-ag-timestamp': string;
  'x-ag-nonce': string;
  'x-ag-event-id'?: string;
  'x-ag-correlation-id': string;
  'x-ag-key-version'?: string;
}

export interface NonceStore {
  has(key: string, nowMs?: number): boolean;
  add(key: string, nowMs?: number): void;
  size(): number;
}

export type WebhookRejectionCode =
  | 'MISSING_SECRET'
  | 'MISSING_HEADERS'
  | 'INVALID_TIMESTAMP'
  | 'STALE_TIMESTAMP'
  | 'REPLAY_DETECTED'
  | 'INVALID_SIGNATURE';

export interface WebhookVerificationResult {
  valid: boolean;
  keyVersion?: string;
  code?: WebhookRejectionCode;
  reason?: string;
}

export const MAX_WEBHOOK_SKEW_MS = 5 * 60 * 1000;
export const NONCE_TTL_MS = 10 * 60 * 1000;
const MAX_NONCE_CACHE_SIZE = 2000;

export function createInMemoryNonceStore(ttlMs = NONCE_TTL_MS): NonceStore {
  const store = new Map<string, number>();

  function prune(nowMs: number) {
    for (const [key, expiresAt] of store.entries()) {
      if (expiresAt <= nowMs) {
        store.delete(key);
      }
    }
    if (store.size > MAX_NONCE_CACHE_SIZE) {
      const overflow = store.size - MAX_NONCE_CACHE_SIZE;
      let removed = 0;
      for (const key of store.keys()) {
        store.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  return {
    has(key: string, nowMs = Date.now()): boolean {
      prune(nowMs);
      const exp = store.get(key);
      return typeof exp === 'number' && exp > nowMs;
    },
    add(key: string, nowMs = Date.now()): void {
      prune(nowMs);
      store.set(key, nowMs + ttlMs);
    },
    size(): number {
      return store.size;
    },
  };
}

export function generateWebhookNonce(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateCorrelationId(prefix = 'corr-ag'): string {
  return `${prefix}-${Date.now()}-${generateWebhookNonce().slice(0, 8)}`;
}

export function generateEventId(prefix = 'evt-ag'): string {
  return `${prefix}-${Date.now()}-${generateWebhookNonce().slice(0, 10)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  const clean = String(hex || '').trim().replace(/^sha256=/i, '');
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Constant-time byte comparison preventing timing side-channel leaks.
 */
export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  const a = hexToBytes(aHex);
  const b = hexToBytes(bHex);
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function computeHmacSha256Hex(message: string, secret: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto is unavailable in this runtime.');
  }
  const encoder = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToHex(new Uint8Array(signature));
}

export async function signAntigravityWebhook(
  rawBody: string,
  secret: string,
  timestampIso: string,
  nonce: string,
  eventId?: string
): Promise<string> {
  if (!String(secret || '').trim()) {
    throw new Error('Webhook signing secret is required.');
  }
  const signingInput = eventId
    ? `${timestampIso}.${nonce}.${eventId}.${rawBody}`
    : `${timestampIso}.${nonce}.${rawBody}`;
  const digestHex = await computeHmacSha256Hex(signingInput, secret);
  return `sha256=${digestHex}`;
}

/**
 * Verifies HMAC-SHA256 webhook signature with:
 * - Dual-key rotation support (`current` + `previous` secret)
 * - Timestamp tolerance (±5 min default)
 * - Nonce AND event_id replay protection
 */
export async function verifyAntigravityWebhook(
  rawBody: string,
  headers: Partial<AntigravitySignatureHeaders>,
  secretOrPair: string | DualKeySecretPair,
  nonceStore: NonceStore,
  nowMs = Date.now(),
  maxSkewMs = MAX_WEBHOOK_SKEW_MS
): Promise<WebhookVerificationResult> {
  const pair: DualKeySecretPair =
    typeof secretOrPair === 'string'
      ? { current: secretOrPair, currentVersion: 'v1-current' }
      : secretOrPair;

  if (!String(pair.current || '').trim() && !String(pair.previous || '').trim()) {
    return {
      valid: false,
      code: 'MISSING_SECRET',
      reason: 'Server webhook secret is not configured.',
    };
  }

  const signature = String(headers['x-ag-signature'] || '').trim();
  const timestampIso = String(headers['x-ag-timestamp'] || '').trim();
  const nonce = String(headers['x-ag-nonce'] || '').trim();
  const eventId = String(headers['x-ag-event-id'] || '').trim();

  if (!signature || !timestampIso || !nonce) {
    return {
      valid: false,
      code: 'MISSING_HEADERS',
      reason: 'Missing required x-ag-signature, x-ag-timestamp, or x-ag-nonce header.',
    };
  }

  const parsedTs = Date.parse(timestampIso);
  if (!Number.isFinite(parsedTs)) {
    return {
      valid: false,
      code: 'INVALID_TIMESTAMP',
      reason: 'Webhook timestamp header is not a valid ISO-8601 date.',
    };
  }

  if (Math.abs(nowMs - parsedTs) > maxSkewMs) {
    return {
      valid: false,
      code: 'STALE_TIMESTAMP',
      reason: `Webhook timestamp outside allowed ±${Math.round(maxSkewMs / 60000)} min replay window.`,
    };
  }

  if (nonceStore.has(`nonce:${nonce}`, nowMs)) {
    return {
      valid: false,
      code: 'REPLAY_DETECTED',
      reason: `Duplicate nonce "${nonce.slice(0, 12)}..." rejected for replay protection.`,
    };
  }

  if (eventId && nonceStore.has(`event:${eventId}`, nowMs)) {
    return {
      valid: false,
      code: 'REPLAY_DETECTED',
      reason: `Duplicate event_id "${eventId}" rejected for replay protection.`,
    };
  }

  const candidates: Array<{ secret: string; version: string }> = [];
  if (String(pair.current || '').trim()) {
    candidates.push({ secret: pair.current, version: pair.currentVersion || 'v1-current' });
  }
  if (String(pair.previous || '').trim()) {
    candidates.push({ secret: pair.previous!, version: pair.previousVersion || 'v0-previous' });
  }

  let matchedKeyVersion: string | undefined;
  for (const candidate of candidates) {
    // Support both eventId-bound signatures and legacy nonce-only signatures
    const expectedWithEvent = eventId
      ? await signAntigravityWebhook(rawBody, candidate.secret, timestampIso, nonce, eventId)
      : null;
    if (expectedWithEvent && timingSafeEqualHex(signature, expectedWithEvent)) {
      matchedKeyVersion = candidate.version;
      break;
    }
    const expectedLegacy = await signAntigravityWebhook(
      rawBody,
      candidate.secret,
      timestampIso,
      nonce
    );
    if (timingSafeEqualHex(signature, expectedLegacy)) {
      matchedKeyVersion = candidate.version;
      break;
    }
  }

  if (!matchedKeyVersion) {
    return {
      valid: false,
      code: 'INVALID_SIGNATURE',
      reason: 'HMAC-SHA256 webhook signature mismatch across active rotation keys.',
    };
  }

  nonceStore.add(`nonce:${nonce}`, nowMs);
  if (eventId) {
    nonceStore.add(`event:${eventId}`, nowMs);
  }
  return { valid: true, keyVersion: matchedKeyVersion };
}

export async function buildSignedDraftBriefWebhook(
  brief: DraftBriefInput,
  secret: string,
  options?: {
    timestampIso?: string;
    nonce?: string;
    eventId?: string;
    version?: string;
    keyVersion?: string;
  }
): Promise<{
  envelope: AntigravityWebhookEnvelope<DraftBriefInput>;
  rawBody: string;
  headers: AntigravitySignatureHeaders;
}> {
  const timestampIso = options?.timestampIso || new Date().toISOString();
  const nonce = options?.nonce || generateWebhookNonce();
  const eventId = options?.eventId || brief.eventId || generateEventId('evt-ag');
  const version = options?.version || 'v1.0';
  const keyVersion = options?.keyVersion || 'ag-key-current';

  const envelope: AntigravityWebhookEnvelope<DraftBriefInput> = {
    eventId,
    correlationId: brief.correlationId,
    eventType: 'RDR_DRAFT_BRIEF_DISPATCH',
    version,
    timestampIso,
    nonce,
    keyVersion,
    companyId: brief.companyId,
    payload: { ...brief, eventId },
  };

  const rawBody = JSON.stringify(envelope);
  const signature = await signAntigravityWebhook(rawBody, secret, timestampIso, nonce, eventId);

  return {
    envelope,
    rawBody,
    headers: {
      'x-ag-signature': signature,
      'x-ag-timestamp': timestampIso,
      'x-ag-nonce': nonce,
      'x-ag-event-id': eventId,
      'x-ag-correlation-id': brief.correlationId,
      'x-ag-key-version': keyVersion,
    },
  };
}

export function canViewInternalBomCost(role: RdrActorRole): boolean {
  return (
    role === 'MD' ||
    role === 'DIRECTOR' ||
    role === 'IT_ADMIN' ||
    role === 'INTERNAL_AUDIT' ||
    role === 'DEPT_HEAD' ||
    role === 'SECTION_LEAD' ||
    role === 'ANTIGRAVITY_ENGINE'
  );
}

/**
 * Zero Trust RBAC projection: strips internal BOM costs, wastage, and target margins
 * before returning an AI draft to CLIENT or unprivileged roles.
 */
export function sanitizeAiDraftForRole(
  draft: AntigravityAiDraftCallbackPayload,
  role: RdrActorRole
): SanitizedAiDraftView {
  const allowInternal = canViewInternalBomCost(role);
  if (allowInternal) {
    return {
      rdrId: draft.rdrId,
      correlationId: draft.correlationId,
      version: draft.version,
      aiLayoutProposalNotes: draft.aiLayoutProposalNotes,
      clientSafeProposalSummary: draft.clientSafeProposalSummary,
      generatedAtIso: draft.generatedAtIso,
      internalCostRedacted: false,
      draftBomEstimate: draft.draftBomEstimate,
    };
  }
  return {
    rdrId: draft.rdrId,
    correlationId: draft.correlationId,
    version: draft.version,
    aiLayoutProposalNotes: draft.clientSafeProposalSummary.headline,
    clientSafeProposalSummary: draft.clientSafeProposalSummary,
    generatedAtIso: draft.generatedAtIso,
    internalCostRedacted: true,
  };
}

/**
 * Generates a structured engineering AI Draft proposal from a verified DRAFT_BRIEF payload.
 * Never auto-approves or auto-freezes for production.
 */
export function generateAntigravityAiDraftProposal(
  brief: DraftBriefInput,
  nowIso = new Date().toISOString()
): AntigravityAiDraftCallbackPayload {
  const { length, width, height } = brief.dimensionsMm;
  const levels = Math.max(1, Math.round(brief.shelfCount));
  const loadKg = Math.max(100, Math.round(brief.loadCapacityKgPerLevel));
  const bayWidthM = Math.max(0.9, Math.min(3.0, length / 1000));
  const depthM = Math.max(0.45, Math.min(1.5, width / 1000));
  const heightM = Math.max(1.8, height / 1000);

  const beamGauge =
    loadKg >= 2000
      ? '120×50×2.0mm Box Beam'
      : loadKg >= 1000
      ? '100×50×1.8mm Box Beam'
      : '80×40×1.5mm Box Beam';
  const uprightSteelKg = Math.round(heightM * 2 * 4.8 * 10) / 10;
  const beamSteelKg = Math.round(bayWidthM * levels * 2 * 3.9 * 10) / 10;
  const bracingDeckKg = Math.round((depthM * levels * 6.5 + heightM * 2.4) * 10) / 10;
  const netSteelKg = Math.round((uprightSteelKg + beamSteelKg + bracingDeckKg) * 10) / 10;
  const wastagePct = 4.5;
  const grossSteelKg = Math.round(netSteelKg * (1 + wastagePct / 100) * 10) / 10;

  const items: AiDraftBomLineItem[] = [
    {
      sku: 'MM-UPR-90',
      description: `C-Channel Upright Frame (${height}mm H × ${width}mm D)`,
      quantity: 2,
      unit: 'pcs',
      internalUnitCostBdt: Math.round(uprightSteelKg * 92),
    },
    {
      sku: 'MM-BM-BOX',
      description: `${beamGauge} (${length}mm span)`,
      quantity: levels * 2,
      unit: 'pcs',
      internalUnitCostBdt: Math.round((beamSteelKg / (levels * 2)) * 185),
    },
    {
      sku: 'MM-DK-BRC',
      description: 'Diagonal Bracing, Baseplates & Safety Pins Set',
      quantity: levels,
      unit: 'sets',
      internalUnitCostBdt: Math.round((bracingDeckKg / levels) * 165),
    },
    {
      sku: 'MM-PC-6585',
      description: 'Electrostatic Powder Coating (65–85μm DFT)',
      quantity: Math.round(grossSteelKg),
      unit: 'kg',
      internalUnitCostBdt: 38,
    },
  ];

  const internalEstimatedCostBdt = items.reduce(
    (sum, item) => sum + item.quantity * item.internalUnitCostBdt,
    0
  );
  const targetMarginPct = 24;
  const recommendedUnitPriceBdt = Math.round(
    internalEstimatedCostBdt / (1 - targetMarginPct / 100)
  );

  return {
    rdrId: brief.rdrId,
    correlationId: brief.correlationId,
    version: `${brief.rdrId}-ai-v0`,
    aiLayoutProposalNotes:
      `AI Preliminary Engineering Layout for ${brief.clientName}: ` +
      `${brief.rackSystemType} bay (${length}×${width}×${height}mm), ${levels} load levels rated at ` +
      `${loadKg.toLocaleString()} kg/level (total bay static load ${(loadKg * levels).toLocaleString()} kg). ` +
      `Recommended profile: ${beamGauge} with 65–85μm powder coating and L/200 deflection safety check. ` +
      `Reference photos attached: ${brief.referencePhotos.length}. Design team must verify anchor bolts & floor slab capacity before uploading ${brief.rdrId}-v1.`,
    draftBomEstimate: {
      items,
      estimatedSteelKg: grossSteelKg,
      wastagePct,
      internalEstimatedCostBdt,
      targetMarginPct,
      recommendedUnitPriceBdt,
    },
    clientSafeProposalSummary: {
      headline: `${brief.rackSystemType} Engineering Concept for ${brief.clientName}`,
      dimensionsLabel: `${length} × ${width} × ${height} mm (L × W × H)`,
      loadRatingLabel: `${loadKg.toLocaleString()} kg per level (${(loadKg * levels).toLocaleString()} kg total bay)`,
      shelfConfiguration: `${levels} adjustable beam levels`,
      estimatedLeadTimeDays: loadKg >= 2000 ? 18 : 12,
      engineeringHighlights: [
        'Seismic-ready bolted upright frame with reinforced baseplates',
        'Electrostatic epoxy powder-coated finish (65–85μm DFT)',
        'Designed to meet L/200 beam deflection industrial safety criteria',
        'Requires Design Team formal sign-off (v1) prior to client approval',
      ],
      disclaimer:
        'Preliminary AI-assisted concept summary only. Final layout and specifications require formal engineering verification and approval.',
    },
    generatedAtIso: nowIso,
    autoApproved: false,
    autoFrozen: false,
  };
}

export interface DepartmentEmailRoute {
  address: string;
  tag: string;
  department: string;
  unit: 'HQ' | 'Factory';
  destinationQueue: string;
  priority: 'critical' | 'high' | 'normal';
}

export const DEPARTMENT_EMAIL_ROUTES: DepartmentEmailRoute[] = [
  {
    address: 'info@minmaxrack.com',
    tag: 'INFO',
    department: 'General Desk',
    unit: 'HQ',
    destinationQueue: 'Marketing Lead Queue',
    priority: 'normal',
  },
  {
    address: 'sales@minmaxrack.com',
    tag: 'SALES',
    department: 'Marketing & Sales',
    unit: 'HQ',
    destinationQueue: 'Marketing Lead Queue',
    priority: 'high',
  },
  {
    address: 'accounts@minmaxrack.com',
    tag: 'ACCOUNTS',
    department: 'Finance & Accounts',
    unit: 'HQ',
    destinationQueue: 'Finance & Ledger Desk',
    priority: 'high',
  },
  {
    address: 'hr@minmaxrack.com',
    tag: 'HR',
    department: 'HR & Applicants',
    unit: 'HQ',
    destinationQueue: 'HR Recruitment Queue',
    priority: 'normal',
  },
  {
    address: 'design@minmaxrack.com',
    tag: 'DESIGN',
    department: 'Design & RDR Engineering',
    unit: 'HQ',
    destinationQueue: 'RDR Design Queue',
    priority: 'high',
  },
  {
    address: 'production@minmaxrack.com',
    tag: 'PRODUCTION',
    department: 'Production & MES',
    unit: 'Factory',
    destinationQueue: 'Gazipur Plant MES Queue',
    priority: 'high',
  },
  {
    address: 'qc@minmaxrack.com',
    tag: 'QC',
    department: 'Quality Control',
    unit: 'Factory',
    destinationQueue: 'QC & NCR Queue',
    priority: 'high',
  },
  {
    address: 'purchase@minmaxrack.com',
    tag: 'PURCHASE',
    department: 'Supply Chain & Procurement',
    unit: 'HQ',
    destinationQueue: 'Procurement & RFQ Queue',
    priority: 'normal',
  },
  {
    address: 'md@minmaxrack.com',
    tag: 'MD',
    department: 'Managing Director Office',
    unit: 'HQ',
    destinationQueue: 'MD Executive Gate Inbox',
    priority: 'critical',
  },
  {
    address: 'support@minmaxrack.com',
    tag: 'SUPPORT',
    department: 'Customer Support & SLA',
    unit: 'HQ',
    destinationQueue: 'Marketing Lead Queue',
    priority: 'normal',
  },
];

export function routeDepartmentEmail(toAddress: string): DepartmentEmailRoute {
  const norm = String(toAddress || '').trim().toLowerCase();
  const matched = DEPARTMENT_EMAIL_ROUTES.find((r) => r.address === norm);
  if (matched) return matched;
  return DEPARTMENT_EMAIL_ROUTES[0];
}

export type StepUpAuthMethod = 'PASSKEY' | 'TOTP' | 'EMAIL_OTP' | 'WHATSAPP_OTP';

export function getAllowedStepUpMethods(
  isCriticalOverride: boolean
): Array<{ method: StepUpAuthMethod; label: string; costTier: 'free' | 'reserved_critical' }> {
  const methods: Array<{ method: StepUpAuthMethod; label: string; costTier: 'free' | 'reserved_critical' }> = [
    { method: 'PASSKEY', label: 'Device Passkey (FIDO2 / WebAuthn)', costTier: 'free' },
    { method: 'TOTP', label: 'Authenticator App (TOTP)', costTier: 'free' },
    { method: 'EMAIL_OTP', label: 'Email OTP Backup', costTier: 'free' },
  ];
  if (isCriticalOverride) {
    methods.push({
      method: 'WHATSAPP_OTP',
      label: 'WhatsApp OTP (Critical Override Only)',
      costTier: 'reserved_critical',
    });
  }
  return methods;
}

export interface WebhookUrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
}

/**
 * Validates outbound Antigravity webhook URLs strictly:
 * - Requires https:// protocol
 * - Rejects embedded credentials (user:pass@host)
 * - Blocks loopback, link-local, private RFC1918, and .local/.internal hosts
 */
export function validateSafeWebhookUrl(rawUrl: string): WebhookUrlValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'Webhook endpoint URL is required.' };
  }
  if (trimmed.length > 512) {
    return { valid: false, reason: 'Webhook endpoint URL must not exceed 512 characters.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Webhook endpoint URL is not a valid URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Webhook endpoint URL must use secure https:// protocol.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Webhook endpoint URL must not include embedded credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (
    !bareHost ||
    bareHost === 'localhost' ||
    bareHost === '0.0.0.0' ||
    bareHost === '::' ||
    bareHost === '::1' ||
    bareHost.endsWith('.localhost') ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal')
  ) {
    return { valid: false, reason: 'Webhook endpoint cannot target loopback or local/internal hosts.' };
  }

  const isPrivateIpv4 = (a: number, b: number): boolean =>
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168);

  // Block literal IPv4 private, loopback, and link-local ranges
  const ipv4Match = bareHost.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    if (isPrivateIpv4(Number(ipv4Match[1]), Number(ipv4Match[2]))) {
      return { valid: false, reason: 'Webhook endpoint cannot target private or link-local IP addresses.' };
    }
  }

  // Block IPv6 link-local (fe80::/10), ULA (fc00::/7), and IPv4-mapped IPv6 (::ffff:a.b.c.d or ::ffff:xxxx:yyyy)
  if (bareHost.includes(':')) {
    if (/^(fe[89ab]|fc|fd)/i.test(bareHost)) {
      return { valid: false, reason: 'Webhook endpoint cannot target private or link-local IPv6 addresses.' };
    }
    const mappedDotted = bareHost.match(/^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i);
    if (mappedDotted && isPrivateIpv4(Number(mappedDotted[1]), Number(mappedDotted[2]))) {
      return { valid: false, reason: 'Webhook endpoint cannot target IPv4-mapped private IP addresses.' };
    }
    const mappedHex = bareHost.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (mappedHex) {
      const high = parseInt(mappedHex[1], 16);
      const a = (high >> 8) & 0xff;
      const b = high & 0xff;
      if (isPrivateIpv4(a, b)) {
        return { valid: false, reason: 'Webhook endpoint cannot target IPv4-mapped private IP addresses.' };
      }
    }
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

/**
 * Produces a safe masked display preview for webhook bearer tokens (never exposes raw secret).
 */
export function maskWebhookToken(token: string): string | null {
  const clean = String(token || '').trim();
  if (!clean) return null;
  if (clean.length <= 4) return '••••••••';
  return `••••••••${clean.slice(-4)}`;
}

