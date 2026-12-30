import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubmissionFingerprint,
  checkOptimisticVersion,
  createDeduplicationCache,
  createKeyedMutex,
  formatAtomicCode,
  nextAtomicSequence,
} from './concurrency';

test('nextAtomicSequence stays monotonic even after deletions', () => {
  const counters: Record<string, number> = {};
  const n1 = nextAtomicSequence(counters, 'LEAD-2026', ['LD-2026-501', 'LD-2026-502'], 501);
  assert.equal(n1, 503);
  assert.equal(formatAtomicCode('LD', 2026, n1, 3), 'LD-2026-503');

  // Simulate deletion of LD-2026-503 and LD-2026-502
  const n2 = nextAtomicSequence(counters, 'LEAD-2026', ['LD-2026-501'], 501);
  assert.equal(n2, 504);

  // Starting from an empty list with startAt=501 respects persisted counter
  const n3 = nextAtomicSequence(counters, 'LEAD-2026', [], 501);
  assert.equal(n3, 505);
});

test('checkOptimisticVersion blocks stale version or timestamp with 409', () => {
  const rec = { _version: 3, updatedAt: '2026-12-29T10:00:00.000Z' };

  const staleVer = checkOptimisticVersion(rec, 2, undefined, 'Approval Request');
  assert.equal(staleVer.ok, false);
  if (!staleVer.ok) {
    assert.equal(staleVer.status, 409);
    assert.equal(staleVer.code, 'VERSION_CONFLICT');
    assert.equal(staleVer.currentVersion, 3);
  }

  const staleTs = checkOptimisticVersion(rec, undefined, '2026-12-29T09:55:00.000Z', 'CRM Lead');
  assert.equal(staleTs.ok, false);
  if (!staleTs.ok) {
    assert.equal(staleTs.status, 409);
  }

  const fresh = checkOptimisticVersion(rec, 3, '2026-12-29T10:00:00.000Z', 'CRM Lead');
  assert.equal(fresh.ok, true);
  if (fresh.ok) {
    assert.equal(fresh.nextVersion, 4);
  }

  // Opt-in backward compatibility when caller omits expected version/timestamp
  const omitted = checkOptimisticVersion(rec, undefined, undefined, 'CRM Lead');
  assert.equal(omitted.ok, true);
  if (omitted.ok) {
    assert.equal(omitted.nextVersion, 4);
  }
});

test('deduplication cache catches duplicate submissions inside TTL and expires cleanly', () => {
  const cache = createDeduplicationCache<{ leadNumber: string }>(60_000, 100);
  const fpA = buildSubmissionFingerprint(['Rahim', '01711-000000', 'Selective Rack']);
  const fpB = buildSubmissionFingerprint([' rahim ', '01711-000000', 'selective   rack']);
  assert.equal(fpA, fpB);

  cache.set(fpA, { leadNumber: 'LD-2026-505' }, 1_000);
  assert.deepEqual(cache.get(fpB, 30_000), { leadNumber: 'LD-2026-505' });
  assert.equal(cache.get(fpB, 62_000), undefined);
});

test('createKeyedMutex serializes same-key async tasks and tracks contention', async () => {
  const mutex = createKeyedMutex();
  const order: string[] = [];

  const p1 = mutex.runExclusive('rfq-1', async () => {
    order.push('start-1');
    await new Promise((r) => setTimeout(r, 25));
    order.push('end-1');
  });
  const p2 = mutex.runExclusive('rfq-1', async () => {
    order.push('start-2');
    order.push('end-2');
  });

  await Promise.all([p1, p2]);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2']);
  const stats = mutex.getStats();
  assert.equal(stats.activeKeys, 0);
  assert.equal(stats.totalAcquired, 2);
  assert.equal(stats.totalContended, 1);
});
