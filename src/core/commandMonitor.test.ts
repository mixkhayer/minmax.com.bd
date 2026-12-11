import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApprovalRequestFlowEntry,
  clearCommandMonitorLogs,
  ENABLE_COMMAND_MONITOR,
  filterCommandFlows,
  inferCommandModuleFromRequest,
  isMinMaxRackCompany,
  loadCombinedCommandFlows,
  logCommandFlow,
} from './commandMonitor';
import { ApprovalRequest, Department, Employee } from './types';

test('ENABLE_COMMAND_MONITOR is active and company scoping accepts comp-rack and minmax-rack-industry', () => {
  assert.equal(ENABLE_COMMAND_MONITOR, true);
  assert.equal(isMinMaxRackCompany('minmax-rack-industry'), true);
  assert.equal(isMinMaxRackCompany('comp-rack'), true);
  assert.equal(isMinMaxRackCompany('comp-furn'), false);
});

test('logCommandFlow records MinMax Rack Industry commands and skips unrelated concerns non-blockingly', () => {
  clearCommandMonitorLogs();

  const skipped = logCommandFlow({
    companyId: 'comp-furn',
    module: 'Finance & Accounts',
    command: 'Other company entry',
    initiatedBy: 'User A',
    routedTo: 'Accounts',
    actionTaken: 'Posted',
    nextUser: 'Done',
    status: 'Approved',
  });
  assert.equal(skipped, null);

  const ok = logCommandFlow({
    companyId: 'comp-rack',
    module: 'Tender Submissions',
    command: 'Submit Gazipur Depot Bid',
    referenceNo: 'TND-2026-01',
    initiatedBy: 'Sales Head (DEPT_HEAD)',
    routedTo: 'Managing Director (MD)',
    approvedBy: 'Awaiting Approval',
    actionTaken: 'Submitted',
    nextUser: 'Ruhul Amin Shoayeb (MD)',
    status: 'Pending',
    progressPct: 40,
  });
  assert.ok(ok);
  assert.equal(ok!.companyId, 'minmax-rack-industry');
  assert.equal(ok!.statusLabel, 'Progress 40%');

  const failed = logCommandFlow({
    companyId: 'minmax-rack-industry',
    module: 'Client Credit Terms',
    command: 'Extend 60-day credit override',
    initiatedBy: 'Sales Exec (STAFF)',
    routedTo: 'Accounts Head (DEPT_HEAD)',
    approvedBy: 'Accounts Head (DEPT_HEAD)',
    actionTaken: 'Rejected',
    nextUser: 'Returned to Sales Exec (STAFF)',
    status: 'Rejected',
    reason: 'Missing bank guarantee',
  });
  assert.ok(failed);
  assert.equal(failed!.statusLabel, 'Failed + Reason: Missing bank guarantee');

  const combined = loadCombinedCommandFlows([], [], []);
  assert.ok(combined.some((c) => c.referenceNo === 'TND-2026-01'));
  assert.ok(combined.some((c) => c.status === 'Rejected' && c.reason === 'Missing bank guarantee'));

  const filteredRejected = filterCommandFlows(combined, { status: 'Rejected' });
  assert.ok(filteredRejected.every((c) => c.status === 'Rejected'));

  const filteredTender = filterCommandFlows(combined, { module: 'Tender Submissions' });
  assert.ok(filteredTender.every((c) => c.module === 'Tender Submissions'));
});

test('buildApprovalRequestFlowEntry maps multi-stage From -> To -> Approved By -> Next User accurately', () => {
  const employees = [
    { id: 'e-sales', nameEn: 'Tariq Sales', role: 'DEPT_HEAD', positionTitleEn: 'Sales Head' },
    { id: 'e-acc', nameEn: 'Faruk Accounts', role: 'DEPT_HEAD', positionTitleEn: 'Accounts Head' },
    { id: 'e-md', nameEn: 'Ruhul Amin Shoayeb', role: 'MD', positionTitleEn: 'Managing Director' },
  ] as Pick<Employee, 'id' | 'nameEn' | 'role' | 'positionTitleEn'>[];

  const departments = [
    { id: 'dept-sales', nameEn: 'Sales & Marketing' },
  ] as Pick<Department, 'id' | 'nameEn'>[];

  const req: ApprovalRequest = {
    id: 'req-test-1',
    companyId: 'comp-rack',
    requestNumber: 'REQ-2026-0999',
    type: 'purchase_requisition',
    title: 'Special Discount Tender Pack #99',
    description: 'Approve special discount for tender customer',
    requesterId: 'e-sales',
    departmentId: 'dept-sales',
    amount: 500000,
    currency: 'BDT',
    amountBdt: 500000,
    priority: 'high',
    status: 'pending',
    currentStageOrder: 2,
    steps: [
      {
        id: 's1',
        stageOrder: 1,
        mode: 'sequential',
        roleLabel: 'Accounts Head',
        assignedApproverId: 'e-acc',
        delegatedFromId: null,
        status: 'approved',
        slaDeadline: '2026-12-12T00:00:00.000Z',
        actedById: 'e-acc',
        actedAt: '2026-12-10T10:00:00.000Z',
        comment: 'Margin checked',
      },
      {
        id: 's2',
        stageOrder: 2,
        mode: 'sequential',
        roleLabel: 'Managing Director (MD)',
        assignedApproverId: 'e-md',
        delegatedFromId: null,
        status: 'pending',
        slaDeadline: '2026-12-12T00:00:00.000Z',
        actedById: null,
        actedAt: null,
        comment: null,
      },
    ],
    timeline: [
      {
        id: 'tl1',
        timestamp: '2026-12-10T09:00:00.000Z',
        actorId: 'e-sales',
        actorName: 'Tariq Sales',
        actorRole: 'DEPT_HEAD',
        action: 'submitted',
        comment: 'Submitted request',
      },
      {
        id: 'tl2',
        timestamp: '2026-12-10T10:00:00.000Z',
        actorId: 'e-acc',
        actorName: 'Faruk Accounts',
        actorRole: 'DEPT_HEAD',
        action: 'approved',
        comment: 'Margin checked',
      },
    ],
    attachmentNames: [],
    escalatedCount: 0,
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    syncStatus: 'synced',
  };

  assert.equal(inferCommandModuleFromRequest(req), 'Tender Submissions');
  const flow = buildApprovalRequestFlowEntry(req, employees, departments);
  assert.equal(flow.initiatedBy, 'Tariq Sales (DEPT_HEAD)');
  assert.equal(flow.approvedBy, 'Faruk Accounts (DEPT_HEAD)');
  assert.equal(flow.nextUser, 'Ruhul Amin Shoayeb (MD)');
  assert.equal(flow.status, 'Pending');
  assert.equal(flow.progressPct, 50);
  assert.equal(flow.statusLabel, 'Progress 50%');
});

test('loadCombinedCommandFlows does not duplicate a live-logged request that also exists in requests', () => {
  clearCommandMonitorLogs();

  const req: ApprovalRequest = {
    id: 'req-live-106',
    companyId: 'comp-rack',
    requestNumber: 'REQ-2026-0106',
    type: 'purchase_requisition',
    title: 'Urgent Tender Credit Override Live Check',
    description: 'Credit limit extension for urgent tender',
    requesterId: 'emp-001',
    departmentId: 'dept-mgmt',
    amount: 12000,
    currency: 'BDT',
    amountBdt: 12000,
    priority: 'urgent',
    status: 'pending',
    currentStageOrder: 2,
    steps: [
      {
        id: 'step-2',
        stageOrder: 2,
        mode: 'sequential',
        roleLabel: 'Accounts & Finance Head',
        assignedApproverId: 'emp-009',
        delegatedFromId: null,
        status: 'pending',
        slaDeadline: '2026-12-12T10:33:52.754Z',
        actedById: null,
        actedAt: null,
        comment: null,
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        timestamp: '2026-12-11T10:33:52.754Z',
        actorId: 'emp-001',
        actorName: 'Ruhul Amin Shoayeb',
        actorRole: 'MD',
        action: 'submitted',
        comment: 'Submitted request',
      },
    ],
    attachmentNames: [],
    escalatedCount: 0,
    createdAt: '2026-12-11T10:33:52.754Z',
    updatedAt: '2026-12-11T10:33:52.754Z',
    syncStatus: 'synced',
  };

  logCommandFlow({
    companyId: req.companyId,
    module: 'Tender Submissions',
    command: req.title,
    referenceNo: req.requestNumber,
    initiatedBy: 'Ruhul Amin Shoayeb (MD)',
    routedTo: 'Accounts & Finance Head',
    approvedBy: 'Awaiting Approval',
    actionTaken: 'Submitted',
    nextUser: 'Accounts & Finance Head',
    status: 'Pending',
    progressPct: 50,
  });

  const combined = loadCombinedCommandFlows([req], [], []);
  const matching = combined.filter((entry) => entry.referenceNo === 'REQ-2026-0106');
  assert.equal(matching.length, 1);

  clearCommandMonitorLogs();
  const fallback = loadCombinedCommandFlows([req], [], []);
  const fallbackMatching = fallback.filter((entry) => entry.referenceNo === 'REQ-2026-0106');
  assert.equal(fallbackMatching.length, 1);
  assert.equal(fallbackMatching[0].id, 'req-flow-req-live-106');
});

