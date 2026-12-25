import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UPRIGHT_FRAME_PRESETS,
  buildBatchPdfFilename,
  buildBatchQrManifestCsv,
  buildBatchQrManifestFilename,
  buildBatchQrStickers,
  computePdfGridLayout,
} from './qrBatchPdf';
import { parseQrPayloadString } from './qrInventory';

test('buildBatchQrStickers generates sequential upright frame labels with valid MinMax QR payloads', () => {
  const stickers = buildBatchQrStickers({
    workOrderNo: 'WO-2026-401',
    qrCodeId: 'QR-PR-401',
    componentSku: 'MM-UPR-90X70-6000',
    componentName: 'Heavy Duty 90x70x2.0mm Upright Frame',
    steelSpec: '2.0mm CR Coil · Stamped',
    workCenter: 'Line 1 · CNC Turret Punch',
    serialPrefix: 'UPR-401',
    startSequence: 5,
    quantity: 24,
    batchDate: '2026-12-09',
  });

  assert.equal(stickers.length, 24);
  assert.equal(stickers[0].serialCode, 'UPR-401-005');
  assert.equal(stickers[23].serialCode, 'UPR-401-028');

  const parsed = parseQrPayloadString(stickers[0].qrPayload);
  assert.equal(parsed.moduleHint, 'production');
  assert.equal(parsed.qrCodeId, 'QR-PR-401');
  assert.equal(parsed.skuHint, 'MM-UPR-90X70-6000');
});

test('computePdfGridLayout fits all stickers inside A4 page bounds across multi-page sheets', () => {
  const layout = computePdfGridLayout('a4_3x6', 24);
  assert.equal(layout.perPage, 18);
  assert.equal(layout.totalPages, 2);
  assert.equal(layout.positions.length, 24);

  // Page 1 ends at index 17, Page 2 starts at index 18 (row 0, col 0)
  assert.equal(layout.positions[17].pageIndex, 0);
  assert.equal(layout.positions[18].pageIndex, 1);
  assert.equal(layout.positions[18].row, 0);
  assert.equal(layout.positions[18].col, 0);

  for (const pos of layout.positions) {
    assert.ok(pos.xMm >= 10, 'left margin respected');
    assert.ok(pos.xMm + pos.widthMm <= 200.5, 'stays within 210mm A4 width');
    assert.ok(pos.yMm >= 22, 'header space respected');
    assert.ok(pos.yMm + pos.heightMm <= 287.5, 'stays within 297mm A4 height');
  }

  assert.equal(
    buildBatchPdfFilename('WO-2026-401', '2026-12-09'),
    'minmax-upright-qr-stickers-wo-2026-401-2026-12-09.pdf'
  );
});

test('UPRIGHT_FRAME_PRESETS and CSV manifest export work cleanly for pallet rack uprights', () => {
  assert.equal(UPRIGHT_FRAME_PRESETS.length, 4);
  const preset = UPRIGHT_FRAME_PRESETS[0];
  const stickers = buildBatchQrStickers({
    workOrderNo: 'WO-2026-999',
    qrCodeId: 'QR-PR-999',
    componentSku: preset.componentSku,
    componentName: preset.componentName,
    steelSpec: preset.steelSpec,
    workCenter: preset.workCenter,
    serialPrefix: preset.serialPrefix,
    startSequence: 1,
    quantity: 3,
    batchDate: '2026-12-25',
  });

  const csv = buildBatchQrManifestCsv(stickers);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 4);
  assert.ok(lines[0].startsWith('Serial Code,QR Code ID,Work Order'));
  assert.ok(lines[1].includes('UPR-60-001'));
  assert.ok(lines[3].includes('UPR-60-003'));
  assert.equal(
    buildBatchQrManifestFilename('WO-2026-999', '2026-12-25'),
    'minmax-upright-qr-manifest-wo-2026-999-2026-12-25.csv'
  );
});

