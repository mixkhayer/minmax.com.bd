import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPalletExportFilename,
  buildPalletLabels,
  buildPalletManifestCsv,
} from './palletQrExport';
import { parseQrPayloadString } from './qrInventory';
import type { ProductionWorkOrder } from './types';

const SAMPLE_ORDERS: ProductionWorkOrder[] = [
  {
    id: 'wo-1',
    companyId: 'comp-rack',
    workOrderNo: 'WO-2026-401',
    qrCodeId: 'QR-PR-401',
    componentSku: 'MM-UPR-90X70-6000',
    componentName: 'Heavy Duty Upright Frame 6m',
    quoteNumber: 'QT-2026-1042',
    targetQty: 55,
    completedQty: 40,
    scrapQty: 0,
    stage: 'QC Passed',
    workCenter: 'Line 1 · CNC Punch',
    assignedLeadId: 'emp-1',
    dueDate: '2026-12-28',
    lastScannedAt: null,
    lastScannedBy: null,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-22T08:00:00.000Z',
    syncStatus: 'synced',
  },
  {
    id: 'wo-2',
    companyId: 'comp-rack',
    workOrderNo: 'WO-2026-402',
    qrCodeId: 'QR-PR-402',
    componentSku: 'MM-BEAM-2700',
    componentName: 'Box Beam 2700mm Orange',
    quoteNumber: 'QT-2026-1049',
    targetQty: 40,
    completedQty: 20,
    scrapQty: 0,
    stage: 'Powder Coating',
    workCenter: 'Coating Booth 2',
    assignedLeadId: 'emp-1',
    dueDate: '2026-12-29',
    lastScannedAt: null,
    lastScannedBy: null,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-22T08:00:00.000Z',
    syncStatus: 'synced',
  },
];

test('buildPalletLabels splits multi-order quantities accurately into pallet QR payloads', () => {
  const labels = buildPalletLabels({
    orders: SAMPLE_ORDERS,
    unitsPerPallet: 25,
    palletPrefix: 'plt',
    rackZone: 'Gazipur Dispatch Bay 3',
    batchDate: '2026-12-23',
  });

  // Order 1 (55 @ 25/pallet) = 3 pallets (25, 25, 5); Order 2 (40 @ 25/pallet) = 2 pallets (25, 15)
  assert.equal(labels.length, 5);
  assert.deepEqual(
    labels.map((l) => l.unitsOnPallet),
    [25, 25, 5, 25, 15]
  );
  assert.equal(labels[0].palletId, 'PLT-401-001');
  assert.equal(labels[4].palletId, 'PLT-402-005');

  const parsed = parseQrPayloadString(labels[0].qrPayload);
  assert.equal(parsed.moduleHint, 'production');
  assert.equal(parsed.qrCodeId, 'QR-PR-401');
});

test('buildPalletManifestCsv escapes values cleanly and includes headers', () => {
  const labels = buildPalletLabels({
    orders: [SAMPLE_ORDERS[0]],
    unitsPerPallet: 30,
    batchDate: '2026-12-23',
  });
  const csv = buildPalletManifestCsv(labels);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('Pallet ID,Pallet #,Work Order'));
  assert.ok(lines[1].includes('WO-2026-401'));
  assert.equal(buildPalletExportFilename('pdf', 2, '2026-12-23'), 'minmax-pallet-qr-labels-2-wos-2026-12-23.pdf');
});
