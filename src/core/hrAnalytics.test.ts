import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDepartmentPerformanceSummary,
  buildEmployeeHistoricalTrend,
  buildEmployeePerformanceMetrics,
  buildMonthlyPerformanceTrends,
} from './hrAnalytics';
import { generateSeedState } from './seedData';
import { sanitizeEmployeeForViewer } from './rbac';

test('HR analytics computes KPIs, task completion rates, department averages, and historical series', () => {
  const seed = generateSeedState();
  const viewer = seed.employees[0];
  const sanitized = seed.employees.map((e) => sanitizeEmployeeForViewer(viewer, e));

  const metrics = buildEmployeePerformanceMetrics(sanitized, seed.departments, seed.requests);
  assert.ok(metrics.length > 10, 'should compute metrics for active non-vacant employees');
  assert.ok(metrics[0].kpiScore >= metrics[metrics.length - 1].kpiScore, 'should sort descending by KPI');
  assert.ok(metrics[0].taskCompletionRate >= 0 && metrics[0].taskCompletionRate <= 100);

  const trends6 = buildMonthlyPerformanceTrends(metrics, seed.requests, 6);
  assert.equal(trends6.length, 6);
  assert.equal(trends6[5].month, 'Dec 26');

  const deptSummary = buildDepartmentPerformanceSummary(metrics, seed.departments);
  assert.ok(deptSummary.length >= 5);

  const empHistory = buildEmployeeHistoricalTrend(metrics[0], 6);
  assert.equal(empHistory.length, 6);
  assert.ok(empHistory[0].kpiScore > 0);
});
