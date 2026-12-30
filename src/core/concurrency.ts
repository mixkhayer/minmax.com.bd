import { sha256Hex } from './auditTrail';

export interface VersionedRecord {
  _version?: number;
  updatedAt?: string;
}

export type OptimisticCheckResult =
  | { ok: true; nextVersion: number }
  | {
      ok: false;
      status: 409;
      code: 'VERSION_CONFLICT';
      currentVersion: number;
      currentUpdatedAt: string | null;
      error: string;
    };

export function extractTrailingNumber(code: unknown): number {
  const match = String(code ?? '').match(/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

/**
 * Computes the next strictly monotonic sequence number for a named counter.
 * Never reuses numbers even if the newest records were deleted.
 */
export function nextAtomicSequence(
  counters: Record<string, number>,
  key: string,
  existingCodes: string[] = [],
  startAt = 1
): number {
  const stored = Number(counters[key] || 0);
  const maxExisting = existingCodes.reduce(
    (max, code) => Math.max(max, extractTrailingNumber(code)),
    0
  );
  const baseline = Math.max(stored, maxExisting, startAt - 1);
  const next = baseline + 1;
  counters[key] = next;
  return next;
}

export function formatAtomicCode(
  prefix: string,
  year: number,
  sequence: number,
  minDigits = 3
): string {
  return `${prefix}-${year}-${String(sequence).padStart(minDigits, '0')}`;
}

export function getRecordVersion(record?: VersionedRecord | null): number {
  const v = Number(record?._version);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1;
}

/**
 * Verifies optimistic concurrency preconditions when a client supplies
 * `expectedVersion` and/or `expectedUpdatedAt`. Rejects stale writes with 409.
 */
export function checkOptimisticVersion(
  record: VersionedRecord | null | undefined,
  expectedVersion?: unknown,
  expectedUpdatedAt?: unknown,
  entityLabel = 'record'
): OptimisticCheckResult {
  const currentVersion = getRecordVersion(record);
  const currentUpdatedAt = record?.updatedAt ? String(record.updatedAt) : null;

  if (expectedVersion !== undefined && expectedVersion !== null && expectedVersion !== '') {
    const parsed = Number(expectedVersion);
    if (!Number.isFinite(parsed) || Math.floor(parsed) !== currentVersion) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_CONFLICT',
        currentVersion,
        currentUpdatedAt,
        error: `Another user already updated this ${entityLabel} (server v${currentVersion}, yours v${Number.isFinite(parsed) ? Math.floor(parsed) : '?'}). Please reload before saving.`,
      };
    }
  }

  if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== null && String(expectedUpdatedAt).trim() !== '') {
    const expectedTs = String(expectedUpdatedAt).trim();
    if (currentUpdatedAt && expectedTs !== currentUpdatedAt) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_CONFLICT',
        currentVersion,
        currentUpdatedAt,
        error: `Another user already modified this ${entityLabel}. Please refresh to review the latest changes before saving.`,
      };
    }
  }

  return { ok: true, nextVersion: currentVersion + 1 };
}

export function buildSubmissionFingerprint(parts: Array<unknown>): string {
  const normalized = parts
    .map((p) => String(p ?? '').trim().toLowerCase().replace(/\s+/g, ' '))
    .join('|');
  return sha256Hex(normalized).slice(0, 32);
}

export interface DeduplicationEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-memory TTL deduplication cache for Idempotency-Key headers and
 * identical simultaneous form/order submissions.
 */
export function createDeduplicationCache<T>(ttlMs = 60_000, maxEntries = 2000) {
  const store = new Map<string, DeduplicationEntry<T>>();

  function prune(nowMs: number): void {
    for (const [k, entry] of store.entries()) {
      if (entry.expiresAt <= nowMs) {
        store.delete(k);
      }
    }
    if (store.size > maxEntries) {
      const overflow = store.size - maxEntries;
      let removed = 0;
      for (const k of store.keys()) {
        store.delete(k);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  return {
    get(key: string, nowMs = Date.now()): T | undefined {
      if (!key) return undefined;
      prune(nowMs);
      const entry = store.get(key);
      if (!entry || entry.expiresAt <= nowMs) return undefined;
      return entry.value;
    },
    set(key: string, value: T, nowMs = Date.now()): void {
      if (!key) return;
      prune(nowMs);
      store.set(key, { value, expiresAt: nowMs + ttlMs });
    },
    size(): number {
      return store.size;
    },
  };
}

/**
 * Per-key async mutex that serializes concurrent operations targeting the same
 * entity (e.g., same RFQ, PO, or Work Order) while running unrelated keys in parallel.
 */
export function createKeyedMutex() {
  const queues = new Map<string, Promise<unknown>>();
  let totalAcquired = 0;
  let totalContended = 0;

  async function runExclusive<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    totalAcquired += 1;
    const prev = queues.get(key);
    if (prev) totalContended += 1;

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = prev ? prev.then(() => gate, () => gate) : gate;
    queues.set(key, tail);

    if (prev) {
      await prev.catch(() => {});
    }

    try {
      return await fn();
    } finally {
      release();
      if (queues.get(key) === tail) {
        queues.delete(key);
      }
    }
  }

  return {
    runExclusive,
    getStats() {
      return {
        activeKeys: queues.size,
        totalAcquired,
        totalContended,
      };
    },
  };
}
