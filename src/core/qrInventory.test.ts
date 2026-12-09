import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProductionScan,
  applySupplyChainScan,
  buildQrPayloadString,
  calculateOrderCompletionPct,
  getNextProductionStage,
  parseQrPayloadString,
} from './qrInventory';
import { ProductionWorkOrder, RackComponentItem } from './types';

test('buildQrPayloadString and parseQrPayloadString round-trip compact QR tags', () => {
  const scTag = buildQrPayloadString('supply-chain', 'QR-SC-UPR-90', 'MM-UPR-90X70');
  assert.equal(scTag, 'MINMAX|SC|QR-SC-UPR-90|MM-UPR-90X70');

  const parsedSc = parseQrPayloadString(scTag);
  assert.equal(parsedSc.moduleHint, 'supply-chain');
  assert.equal(parsedSc.qrCodeId, 'QR-SC-UPR-90');
  assert.equal(parsedSc.skuHint, 'MM-UPR-90X70');

  const parsedRaw = parseQrPayloadString('qr-pr-wo-2026-01');
  assert.equal(parsedRaw.moduleHint, 'production');
  assert.equal(parsedRaw.qrCodeId, 'QR-PR-WO-2026-01');
});

test('applySupplyChainScan updates stock, low_stock threshold, bin location, and emits scan event', () => {
  const item: RackComponentItem = {
    id: 'rc-1',
    companyId: 'comp-rack',
    sku: 'MM-BOX-2700',
    qrCodeId: 'QR-SC-BOX-2700',
    nameEn: 'Box Beam 2700mm (120x50x2.0mm)',
    nameBn: 'বক্স বিম ২৭০০মিমি',
    category: 'Box Beam',
    warehouseZone: 'Gazipur Bay A',
    binLocation: 'A-04-L2',
    heatBatchNumber: 'HB-2026-114',
    stockQty: 45,
    reorderLevel: 30,
    unit: 'pcs',
    status: 'in_stock',
    lastScannedAt: null,
    lastScannedBy: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    syncStatus: 'synced',
  };

  const { updatedItem, scanEvent } = applySupplyChainScan(item, {
    qtyDelta: -20,
    nextBinLocation: 'A-04-L3',
    actorId: 'emp-1',
    actorName: 'Store Officer',
    deviceInfo: 'Android Scanner',
    nowIso: '2026-12-09T05:00:00.000Z',
  });

  assert.equal(updatedItem.stockQty, 25);
  assert.equal(updatedItem.status, 'low_stock');
  assert.equal(updatedItem.binLocation, 'A-04-L3');
  assert.equal(updatedItem.lastScannedBy, 'Store Officer');
  assert.equal(scanEvent.module, 'supply-chain');
  assert.equal(scanEvent.sku, 'MM-BOX-2700');
});

test('applyProductionScan advances stage, updates completed & scrap counts, and caps percentage', () => {
  const order: ProductionWorkOrder = {
    id: 'wo-1',
    companyId: 'comp-rack',
    workOrderNo: 'WO-2026-101',
    qrCodeId: 'QR-PR-WO-101',
    componentSku: 'MM-UPR-90X70',
    componentName: 'Heavy Duty Upright Frame 6000mm',
    quoteNumber: 'QT-2026-041',
    targetQty: 100,
    completedQty: 60,
    scrapQty: 1,
    stage: 'Welding',
    workCenter: 'Line 2 - Robotic Welding',
    assignedLeadId: 'emp-lead',
    dueDate: '2026-12-18',
    lastScannedAt: null,
    lastScannedBy: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    syncStatus: 'synced',
  };

  assert.equal(getNextProductionStage('Welding'), 'Powder Coating');
  assert.equal(calculateOrderCompletionPct(order), 60);

  const { updatedOrder, scanEvent } = applyProductionScan(order, {
    advanceStage: true,
    completedDelta: 25,
    scrapDelta: 2,
    actorId: 'emp-2',
    actorName: 'Shop Floor Lead',
    deviceInfo: 'Phone Camera',
    nowIso: '2026-12-09T06:00:00.000Z',
  });

  assert.equal(updatedOrder.stage, 'Powder Coating');
  assert.equal(updatedOrder.completedQty, 85);
  assert.equal(updatedOrder.scrapQty, 3);
  assert.equal(calculateOrderCompletionPct(updatedOrder), 85);
  assert.equal(scanEvent.module, 'production');
});
