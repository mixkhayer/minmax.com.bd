import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalGrowthReportString,
  buildGrowthMilestonesCsv,
  canReviewGrowthDraft,
  computeGrowthPointsSummary,
  computeGrowthTransparencyState,
  filterMilestonesByMonth,
  generateSafeGrowthDraftTemplate,
  getAvailableMilestoneMonths,
  isDhakaOfficeHours,
} from './growthQueue.ts';

test('isDhakaOfficeHours evaluates 09:00–17:00 strictly in Asia/Dhaka (UTC+6)', () => {
  // 03:30 UTC = 09:30 Asia/Dhaka -> inside
  assert.equal(isDhakaOfficeHours(new Date('2026-12-23T03:30:00Z')), true);
  // 10:59 UTC = 16:59 Asia/Dhaka -> inside
  assert.equal(isDhakaOfficeHours(new Date('2026-12-23T10:59:00Z')), true);
  // 11:00 UTC = 17:00 Asia/Dhaka -> outside
  assert.equal(isDhakaOfficeHours(new Date('2026-12-23T11:00:00Z')), false);
  // 02:59 UTC = 08:59 Asia/Dhaka -> outside
  assert.equal(isDhakaOfficeHours(new Date('2026-12-23T02:59:00Z')), false);
});

test('computeGrowthTransparencyState uses only opt-in, office hours, and zero open tasks', () => {
  const duringOffice = new Date('2026-12-23T05:00:00Z'); // 11:00 BST
  const ready = computeGrowthTransparencyState({
    openAssignedTasksCount: 0,
    optInEnabled: true,
    now: duringOffice,
  });
  assert.equal(ready.state, 'ready_growth');
  assert.ok(ready.blockedSurveillanceSignals.some((s) => /mouse/i.test(s)));
  assert.ok(ready.blockedSurveillanceSignals.some((s) => /keystroke/i.test(s)));

  const busy = computeGrowthTransparencyState({
    openAssignedTasksCount: 2,
    optInEnabled: true,
    now: duringOffice,
  });
  assert.equal(busy.state, 'focused_on_tasks');

  const optedOut = computeGrowthTransparencyState({
    openAssignedTasksCount: 0,
    optInEnabled: false,
    now: duringOffice,
  });
  assert.equal(optedOut.state, 'opted_out');
});

test('computeGrowthPointsSummary totals only verified milestones and drafts require approval gate', () => {
  const summary = computeGrowthPointsSummary([
    {
      id: 'm1',
      employeeId: 'e1',
      employeeName: 'Staff',
      kind: 'completed_task',
      title: 'Approved Req',
      referenceId: 'r1',
      points: 15,
      verifiedBy: 'MD',
      completedAt: '2026-12-23T04:00:00Z',
    },
    {
      id: 'm2',
      employeeId: 'e1',
      employeeName: 'Staff',
      kind: 'sop_training',
      title: 'SOP-ENG-101',
      referenceId: 'sop-1',
      points: 20,
      verifiedBy: 'System',
      completedAt: '2026-12-23T05:00:00Z',
    },
    {
      id: 'm3',
      employeeId: 'e1',
      employeeName: 'Staff',
      kind: 'approved_draft',
      title: 'LinkedIn Post',
      referenceId: 'd1',
      points: 35,
      verifiedBy: 'MD',
      completedAt: '2026-12-23T06:00:00Z',
    },
  ]);

  assert.equal(summary.totalPoints, 70);
  assert.equal(summary.completedTasksCount, 1);
  assert.equal(summary.sopTrainingCount, 1);
  assert.equal(summary.approvedDraftCount, 1);

  const tpl = generateSafeGrowthDraftTemplate('linkedin_post', 'Seismic Rack Bracing');
  assert.match(tpl.content, /Approval Before External Publishing/i);

  assert.equal(canReviewGrowthDraft({ role: 'MD' }), true);
  assert.equal(canReviewGrowthDraft({ role: 'STAFF', departmentId: 'dept-prod' }), false);
  assert.equal(canReviewGrowthDraft({ role: 'DEPT_HEAD', departmentId: 'dept-sales' }), true);
});

test('monthly signed milestone report filters by month and exports valid signed CSV', () => {
  const sample = [
    {
      id: 'm-dec',
      employeeId: 'e1',
      employeeName: 'Staff One',
      kind: 'sop_training' as const,
      title: 'SOP-ENG-101, Load Check',
      referenceId: 'sop-1',
      points: 20,
      verifiedBy: 'Self-Attested',
      completedAt: '2026-12-10T05:00:00Z',
    },
    {
      id: 'm-nov',
      employeeId: 'e1',
      employeeName: 'Staff One',
      kind: 'completed_task' as const,
      title: 'Prior Month Task',
      referenceId: 'req-9',
      points: 15,
      verifiedBy: 'Workflow',
      completedAt: '2026-11-22T05:00:00Z',
    },
  ];
  const months = getAvailableMilestoneMonths(sample, new Date('2026-12-23T00:00:00Z'));
  assert.deepEqual(months, ['2026-12', '2026-11']);

  const decOnly = filterMilestonesByMonth(sample, '2026-12');
  assert.equal(decOnly.length, 1);
  assert.equal(decOnly[0].id, 'm-dec');

  const canonical = buildCanonicalGrowthReportString({
    reportId: 'MM-GQ-202612-ABCDEF',
    month: '2026-12',
    employeeId: 'e1',
    totalPoints: 20,
    milestones: decOnly,
    generatedAtIso: '2026-12-23T12:00:00Z',
  });
  assert.match(canonical, /MINMAX_GROWTH_REPORT_V1::MM-GQ-202612-ABCDEF::2026-12/);

  const csv = buildGrowthMilestonesCsv({
    reportId: 'MM-GQ-202612-ABCDEF',
    month: '2026-12',
    monthLabel: 'December 2026',
    employeeId: 'e1',
    employeeName: 'Staff One',
    employeeRole: 'STAFF',
    departmentName: 'Engineering',
    generatedAtIso: '2026-12-23T12:00:00Z',
    algorithm: 'HMAC-SHA256',
    signatureHex: 'deadbeef1234',
    signatureShort: 'deadbeef…1234',
    canonicalDigest: 'cafebabe',
    summary: computeGrowthPointsSummary(decOnly),
    milestones: decOnly,
  });
  assert.match(csv, /"SOP-ENG-101, Load Check"/);
  assert.match(csv, /HMAC-SHA256/);
  assert.match(csv, /deadbeef1234/);
  assert.match(csv, /No raw idle logs/i);
});
