import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyStampedAnalytics,
  isUprightFrameOrder,
  summarizeProductionDailyAnalytics,
} from './productionAnalytics';
import { ProductionWorkOrder, QrScanEvent } from './types';

function makeOrder(overrides: Partial<ProductionWorkOrder> = {}): ProductionWorkOrder {
  return {
    id: 'wo-1',
    companyId: 'minmax',
    workOrderNo: 'WO-2026-401',
    qrCodeId: 'QR-PR-401',
    quoteNumber: 'QT-2026-1042',
    componentSku: 'MM-UPR-90X70-6000',
    componentName: 'Selective Rack Upright Frame 90x70mm',
    targetQty: 120,
    completedQty: 60,
    scrapQty: 2,
    stage: 'Cutting',
    workCenter: 'Line 1 · CNC Roll Forming',
    dueDate: '2026-12-28',
    assignedLeadId: 'emp-1',
    lastScannedAt: '2026-12-10T06:00:00.000Z',
    lastScannedBy: 'Plant Lead',
    createdAt: '2026-12-01T06:00:00.000Z',
    updatedAt: '2026-12-10T06:00:00.000Z',
    syncStatus: 'synced',
    ...overrides,
  };
}

test('isUprightFrameOrder matches upright SKUs and names accurately', () => {
  assert.equal(isUprightFrameOrder(makeOrder()), true);
  assert.equal(
    isUprightFrameOrder(makeOrder({ componentSku: 'MM-BM-100', componentName: 'Box Beam Pair' })),
    false
  );
  assert.equal(
    isUprightFrameOrder(makeOrder({ componentSku: 'MM-CUSTOM-90', componentName: 'Heavy Duty Upright Post' })),
    true
  );
});

test('buildDailyStampedAnalytics returns 7 daily points and reflects live upright scan & reject updates', () => {
  const orders: ProductionWorkOrder[] = [
    makeOrder({ id: 'wo-1', completedQty: 60, scrapQty: 2 }),
    makeOrder({
      id: 'wo-2',
      workOrderNo: 'WO-2026-402',
      componentSku: 'MM-BM-120',
      componentName: 'Powder Coated Box Beam',
      completedQty: 85,
      scrapQty: 0,
    }),
  ];

  const baseSeries = buildDailyStampedAnalytics(orders, [], 'uprights', '2026-12-10');
  assert.equal(baseSeries.length, 7);
  assert.equal(baseSeries[6].dayLabel, 'Today');
  assert.equal(baseSeries[6].stampedUnits, 60);
  assert.equal(baseSeries[6].rejectedUnits, 2);
  assert.equal(baseSeries[6].rejectedBatches, 1);

  const allSeries = buildDailyStampedAnalytics(orders, [], 'all', '2026-12-10');
  assert.equal(allSeries[6].stampedUnits, 145);

  // Simulate committing a live floor QR scan adding +25 stamped upright frames and +3 rejected units
  const updatedOrders = orders.map((o) =>
    o.id === 'wo-1' ? { ...o, completedQty: 85, scrapQty: 5 } : o
  );
  const scanEvents: QrScanEvent[] = [
    {
      id: 'scan-pr-live',
      module: 'production',
      qrCodeId: 'QR-PR-401',
      targetId: 'wo-1',
      sku: 'WO-2026-401',
      actionSummary: 'Stamped 25 uprights, 3 rejected',
      previousState: 'Cutting (60/120)',
      nextState: 'Bending (85/120)',
      actorId: 'emp-1',
      actorName: 'Supervisor',
      deviceInfo: 'Station Tablet',
      scannedAt: '2026-12-10T08:00:00.000Z',
    },
  ];

  const liveSeries = buildDailyStampedAnalytics(updatedOrders, scanEvents, 'uprights', '2026-12-10');
  assert.ok(liveSeries[6].stampedUnits > baseSeries[6].stampedUnits);
  assert.equal(liveSeries[6].rejectedUnits, 5);

  const summary = summarizeProductionDailyAnalytics(liveSeries, updatedOrders, 'uprights');
  assert.equal(summary.activeOrderCount, 1);
  assert.ok(summary.firstPassYieldPct > 90 && summary.firstPassYieldPct <= 100);
});
