export const OFFLINE_PIN_REGEX = /^\d{4,6}$/;
export const OFFLINE_MAX_FAILED_ATTEMPTS = 5;
export const OFFLINE_MAX_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000;
export const OFFLINE_PBKDF2_ITERATIONS = 100_000;

export type OfflineMutationStatus = 'PENDING_SYNC' | 'SYNCED' | 'CONFLICT' | 'REVOKED';

export interface OfflineRbacProfile {
  userId: string;
  name: string;
  email: string;
  role: string;
  department: string;
  permissions: string[];
}

export interface OfflinePinEvaluation {
  failedAttempts: number;
  attemptsRemaining: number;
  lockedOut: boolean;
}

export function isValidOfflinePin(pin: string): boolean {
  return OFFLINE_PIN_REGEX.test(pin.trim());
}

export function isOfflineSessionExpired(expiresAtIso: string, nowMs: number = Date.now()): boolean {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return true;
  return nowMs >= expiresMs;
}

export function computeOfflineExpiryIso(nowMs: number = Date.now(), validityMs: number = OFFLINE_MAX_VALIDITY_MS): string {
  return new Date(nowMs + validityMs).toISOString();
}

export function evaluateFailedPinAttempt(
  currentFailedAttempts: number,
  maxAttempts: number = OFFLINE_MAX_FAILED_ATTEMPTS,
): OfflinePinEvaluation {
  const safeCurrent = Number.isFinite(currentFailedAttempts) && currentFailedAttempts > 0 ? Math.floor(currentFailedAttempts) : 0;
  const failedAttempts = safeCurrent + 1;
  const lockedOut = failedAttempts >= maxAttempts;
  const attemptsRemaining = Math.max(0, maxAttempts - failedAttempts);
  return {
    failedAttempts,
    attemptsRemaining,
    lockedOut,
  };
}

export function createClientEventId(prefix: string = 'evt'): string {
  const rand =
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}

export function classifySyncHttpStatus(httpStatus: number): OfflineMutationStatus {
  if (httpStatus >= 200 && httpStatus < 300) return 'SYNCED';
  if (httpStatus === 401 || httpStatus === 403) return 'REVOKED';
  if (httpStatus === 400 || httpStatus === 404 || httpStatus === 409 || httpStatus === 422) return 'CONFLICT';
  return 'PENDING_SYNC';
}

export function isAuthRevokedStatus(httpStatus: number): boolean {
  return httpStatus === 401 || httpStatus === 403;
}

export function sanitizePlainText(input: string, maxLength: number = 4000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function buildQuickReplyContent(params: {
  templateSubject: string;
  templateBody: string;
  includeSignature?: boolean;
  signatureText?: string;
}): { subject: string; body: string } {
  const subject = sanitizePlainText(params.templateSubject, 200);
  const baseBody = sanitizePlainText(params.templateBody, 3500);
  const cleanSig = params.includeSignature && params.signatureText
    ? sanitizePlainText(params.signatureText, 500)
    : '';
  const body = cleanSig ? `${baseBody}\n\n--\n${cleanSig}` : baseBody;
  return { subject, body };
}

export function isQaOfflineToggleEnabled(
  env?: { VITE_ENABLE_QA_OFFLINE_TOGGLE?: string; VITE_APP_ENV?: string },
): boolean {
  const source =
    env ??
    (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : {});
  const appEnv = String(source?.VITE_APP_ENV || '').trim().toLowerCase();
  if (appEnv === 'production') return false;
  return String(source?.VITE_ENABLE_QA_OFFLINE_TOGGLE || 'false').trim().toLowerCase() === 'true';
}

export interface OfflineReplayMutex {
  isLocked(): boolean;
  runExclusive<T>(task: () => Promise<T>): Promise<{ ran: boolean; value?: T }>;
}

/**
 * Shared single-flight replay mutex preventing concurrent offline sync loops
 * across App.tsx, EmployeeHome.tsx, and MailBridgeView.tsx.
 */
export function createOfflineReplayMutex(): OfflineReplayMutex {
  let locked = false;
  return {
    isLocked: () => locked,
    async runExclusive<T>(task: () => Promise<T>): Promise<{ ran: boolean; value?: T }> {
      if (locked) {
        return { ran: false };
      }
      locked = true;
      try {
        const value = await task();
        return { ran: true, value };
      } finally {
        locked = false;
      }
    },
  };
}
