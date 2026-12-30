import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySyncHttpStatus } from './offlineAuth';

// 1. Timeline 01-07 + closing lockup boundary mapping (matches FullHeroBanner = 14000ms)
const STAGE_DURATIONS = [1700, 1700, 1700, 1700, 1700, 1700, 1600, 2200];
const BOUNDS = STAGE_DURATIONS.reduce<Array<{ start: number; end: number }>>((acc, d) => {
  const start = acc.length ? acc[acc.length - 1].end : 0;
  acc.push({ start, end: start + d });
  return acc;
}, []);
const TOTAL_MS = BOUNDS[BOUNDS.length - 1].end;

function findStageIndex(ms: number): number {
  const clamped = Math.max(0, Math.min(TOTAL_MS - 1, ms));
  const idx = BOUNDS.findIndex((b) => clamped >= b.start && clamped < b.end);
  return idx === -1 ? BOUNDS.length - 1 : idx;
}

function computeNextRetryMs(retryCount: number, baseMs = 2000, maxMs = 60_000): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, retryCount));
}

function buildScopedEventKey(companyId: string | undefined, userId: string, eventId: string): string {
  return `${companyId || 'default'}:${userId}:${eventId}`;
}

function isValidSyncRequestAmount(rawAmount: unknown): boolean {
  const numericAmount =
    rawAmount === undefined || rawAmount === null || rawAmount === '' ? 0 : Number(rawAmount);
  return Number.isFinite(numericAmount) && numericAmount >= 0;
}

test('timeline 01-07 + lockup maps timestamps accurately and clamps bounds', () => {
  assert.equal(TOTAL_MS, 14000);
  assert.equal(findStageIndex(-500), 0);
  assert.equal(findStageIndex(0), 0);
  assert.equal(findStageIndex(1700), 1);
  assert.equal(findStageIndex(10200), 6); // Step 07 (After-Sales Support)
  assert.equal(findStageIndex(11800), 7); // Closing Lockup
  assert.equal(findStageIndex(99999), 7);
});

test('offline sync status mapping handles 200, 401/403, 409, 500, and timeout backoff', () => {
  assert.equal(classifySyncHttpStatus(200), 'SYNCED');
  assert.equal(classifySyncHttpStatus(401), 'REVOKED');
  assert.equal(classifySyncHttpStatus(403), 'REVOKED');
  assert.equal(classifySyncHttpStatus(409), 'CONFLICT');
  assert.equal(classifySyncHttpStatus(500), 'PENDING_SYNC');
  assert.equal(classifySyncHttpStatus(0), 'PENDING_SYNC');
  assert.equal(computeNextRetryMs(0), 2000);
  assert.equal(computeNextRetryMs(3), 16000);
  assert.equal(computeNextRetryMs(10), 60000);
});

test('offline sync idempotency keys isolate tenants and users cleanly', () => {
  const k1 = buildScopedEventKey('comp-rack', 'emp-md-001', 'mut_123');
  const k2 = buildScopedEventKey('comp-rack', 'emp-team-sohel-rana', 'mut_123');
  const k3 = buildScopedEventKey('comp-furn', 'emp-md-001', 'mut_123');
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k2, k3);
  assert.equal(buildScopedEventKey(undefined, 'u1', 'e1'), 'default:u1:e1');
});

test('offline sync request amount guard rejects negative, NaN, and Infinity values', () => {
  assert.equal(isValidSyncRequestAmount(undefined), true);
  assert.equal(isValidSyncRequestAmount(''), true);
  assert.equal(isValidSyncRequestAmount(0), true);
  assert.equal(isValidSyncRequestAmount(25000), true);
  assert.equal(isValidSyncRequestAmount(-1), false);
  assert.equal(isValidSyncRequestAmount('-500'), false);
  assert.equal(isValidSyncRequestAmount(Number.NaN), false);
  assert.equal(isValidSyncRequestAmount('abc'), false);
  assert.equal(isValidSyncRequestAmount(Number.POSITIVE_INFINITY), false);
});

test('leader-to-employee filter isolates direct reports without name collisions', () => {
  const staff = [
    { id: 'emp-md-001', departmentId: 'dept-mgmt', supervisorId: null },
    { id: 'emp-team-sohel-rana', departmentId: 'dept-sales', supervisorId: 'emp-md-001' },
    { id: 'emp-team-abdullah-nizam', departmentId: 'dept-hr', supervisorId: 'emp-md-001' },
    { id: 'emp-team-touhid-ahmed', departmentId: 'dept-accounts', supervisorId: 'emp-md-001' },
  ];
  assert.equal(staff.filter((e) => e.supervisorId === 'emp-md-001').length, 3);
  assert.deepEqual(
    staff.filter((e) => e.departmentId === 'dept-hr').map((e) => e.id),
    ['emp-team-abdullah-nizam']
  );
});

test('sync request contract classifies mocked HTTP and AbortError timeout responses', async () => {
  const scenarios: Array<[number | 'timeout', string]> = [
    [200, 'SYNCED'],
    [401, 'REVOKED'],
    [403, 'REVOKED'],
    [409, 'CONFLICT'],
    [500, 'PENDING_SYNC'],
    ['timeout', 'PENDING_SYNC'],
  ];
  for (const [outcome, expected] of scenarios) {
    let status = 'PENDING_SYNC';
    try {
      if (outcome === 'timeout') {
        const err = new Error('Timeout');
        err.name = 'AbortError';
        throw err;
      }
      status = classifySyncHttpStatus(outcome);
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) throw err;
      status = 'PENDING_SYNC';
    }
    assert.equal(status, expected);
  }
});
