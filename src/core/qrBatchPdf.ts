import { buildQrPayloadString } from './qrInventory';

export type StickerSheetPresetId = 'a4_3x6' | 'a4_2x5' | 'a4_2x4';

export interface StickerSheetPreset {
  id: StickerSheetPresetId;
  label: string;
  description: string;
  columns: number;
  rows: number;
  pageWidthMm: number;
  pageHeightMm: number;
  marginXMm: number;
  headerHeightMm: number;
  marginBottomMm: number;
  gapXMm: number;
  gapYMm: number;
}

export const STICKER_SHEET_PRESETS: Record<StickerSheetPresetId, StickerSheetPreset> = {
  a4_3x6: {
    id: 'a4_3x6',
    label: '18 / sheet (3 × 6 Upright Stickers)',
    description: 'Compact A4 adhesive tags for newly stamped upright frames',
    columns: 3,
    rows: 6,
    pageWidthMm: 210,
    pageHeightMm: 297,
    marginXMm: 10,
    headerHeightMm: 22,
    marginBottomMm: 10,
    gapXMm: 4,
    gapYMm: 4,
  },
  a4_2x5: {
    id: 'a4_2x5',
    label: '10 / sheet (2 × 5 Bundle Tags)',
    description: 'Medium A4 industrial stickers for strapped frame bundles',
    columns: 2,
    rows: 5,
    pageWidthMm: 210,
    pageHeightMm: 297,
    marginXMm: 12,
    headerHeightMm: 22,
    marginBottomMm: 12,
    gapXMm: 6,
    gapYMm: 5,
  },
  a4_2x4: {
    id: 'a4_2x4',
    label: '8 / sheet (2 × 4 Heavy Travelers)',
    description: 'Large A4 shop-floor tags with bold scan readability',
    columns: 2,
    rows: 4,
    pageWidthMm: 210,
    pageHeightMm: 297,
    marginXMm: 12,
    headerHeightMm: 24,
    marginBottomMm: 12,
    gapXMm: 6,
    gapYMm: 6,
  },
};

export interface BatchQrStickerConfig {
  workOrderNo: string;
  qrCodeId: string;
  componentSku: string;
  componentName: string;
  steelSpec: string;
  workCenter: string;
  serialPrefix: string;
  startSequence: number;
  quantity: number;
  batchDate?: string;
}

export interface BatchQrStickerItem {
  sequenceIndex: number;
  serialCode: string;
  qrCodeId: string;
  qrPayload: string;
  workOrderNo: string;
  componentSku: string;
  componentName: string;
  steelSpec: string;
  workCenter: string;
  batchDate: string;
}

export interface StickerCellPosition {
  index: number;
  pageIndex: number;
  row: number;
  col: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface PdfGridLayoutResult {
  preset: StickerSheetPreset;
  perPage: number;
  totalPages: number;
  cellWidthMm: number;
  cellHeightMm: number;
  positions: StickerCellPosition[];
}

export function buildBatchQrStickers(config: BatchQrStickerConfig): BatchQrStickerItem[] {
  const safeQty = Math.max(1, Math.min(240, Math.round(config.quantity || 1)));
  const startSeq = Math.max(1, Math.round(config.startSequence || 1));
  const cleanPrefix =
    (config.serialPrefix || 'UPR-FRM').trim().toUpperCase().replace(/[^A-Z0-9-]+/g, '-') ||
    'UPR-FRM';
  const cleanWo = config.workOrderNo.trim().toUpperCase() || 'WO-2026-401';
  const cleanQrId = config.qrCodeId.trim().toUpperCase() || 'QR-PR-401';
  const cleanSku = config.componentSku.trim().toUpperCase() || 'MM-UPR-90X70-6000';
  const cleanName = config.componentName.trim() || 'Heavy Duty 90x70x2.0mm Upright Frame';
  const cleanSpec = config.steelSpec.trim() || '2.0mm Cold-Rolled CR Coil · Stamped';
  const cleanWorkCenter = config.workCenter.trim() || 'Line 1 · CNC Turret Punch';
  const batchDate = (config.batchDate || new Date().toISOString().slice(0, 10)).trim();

  const basePayload = buildQrPayloadString('production', cleanQrId, cleanSku);

  const items: BatchQrStickerItem[] = [];
  for (let i = 0; i < safeQty; i++) {
    const seqNum = startSeq + i;
    const padded = String(seqNum).padStart(3, '0');
    const serialCode = `${cleanPrefix}-${padded}`;
    items.push({
      sequenceIndex: seqNum,
      serialCode,
      qrCodeId: cleanQrId,
      qrPayload: `${basePayload}|${serialCode}`,
      workOrderNo: cleanWo,
      componentSku: cleanSku,
      componentName: cleanName,
      steelSpec: cleanSpec,
      workCenter: cleanWorkCenter,
      batchDate,
    });
  }
  return items;
}

export function computePdfGridLayout(
  presetId: StickerSheetPresetId,
  totalStickers: number
): PdfGridLayoutResult {
  const preset = STICKER_SHEET_PRESETS[presetId] || STICKER_SHEET_PRESETS.a4_3x6;
  const safeCount = Math.max(1, Math.min(240, Math.round(totalStickers || 1)));
  const perPage = preset.columns * preset.rows;
  const totalPages = Math.ceil(safeCount / perPage);

  const usableW = preset.pageWidthMm - preset.marginXMm * 2 - preset.gapXMm * (preset.columns - 1);
  const usableH =
    preset.pageHeightMm -
    preset.headerHeightMm -
    preset.marginBottomMm -
    preset.gapYMm * (preset.rows - 1);

  const cellWidthMm = Number((usableW / preset.columns).toFixed(2));
  const cellHeightMm = Number((usableH / preset.rows).toFixed(2));

  const positions: StickerCellPosition[] = [];
  for (let i = 0; i < safeCount; i++) {
    const pageIndex = Math.floor(i / perPage);
    const indexOnPage = i % perPage;
    const row = Math.floor(indexOnPage / preset.columns);
    const col = indexOnPage % preset.columns;
    const xMm = Number((preset.marginXMm + col * (cellWidthMm + preset.gapXMm)).toFixed(2));
    const yMm = Number((preset.headerHeightMm + row * (cellHeightMm + preset.gapYMm)).toFixed(2));

    positions.push({
      index: i,
      pageIndex,
      row,
      col,
      xMm,
      yMm,
      widthMm: cellWidthMm,
      heightMm: cellHeightMm,
    });
  }

  return {
    preset,
    perPage,
    totalPages,
    cellWidthMm,
    cellHeightMm,
    positions,
  };
}

export function buildBatchPdfFilename(workOrderNo: string, batchDate?: string): string {
  const safeWo = (workOrderNo || 'BATCH').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const safeDate = (batchDate || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]+/g, '');
  return `minmax-upright-qr-stickers-${safeWo}-${safeDate}.pdf`;
}

export interface UprightFramePreset {
  id: string;
  label: string;
  componentSku: string;
  componentName: string;
  steelSpec: string;
  serialPrefix: string;
  workCenter: string;
  defaultQty: number;
}

export const UPRIGHT_FRAME_PRESETS: readonly UprightFramePreset[] = [
  {
    id: 'upr-90x70-6000',
    label: '90×70 · 6000mm',
    componentSku: 'MM-UPR-90X70-6000',
    componentName: 'Heavy Duty 90x70x2.0mm Upright Frame',
    steelSpec: '2.0mm Cold-Rolled CR Coil · 12T Frame',
    serialPrefix: 'UPR-60',
    workCenter: 'Line 1 · CNC Turret Punch',
    defaultQty: 18,
  },
  {
    id: 'upr-100x80-7500',
    label: '100×80 · 7500mm',
    componentSku: 'MM-UPR-100X80-7500',
    componentName: 'Drive-In 100x80x2.5mm Upright Frame',
    steelSpec: '2.5mm High-Tensile Steel · 16T Frame',
    serialPrefix: 'UPR-75',
    workCenter: 'Line 2 · Heavy Roll Former',
    defaultQty: 18,
  },
  {
    id: 'upr-80x60-4500',
    label: '80×60 · 4500mm',
    componentSku: 'MM-UPR-80X60-4500',
    componentName: 'Selective 80x60x1.8mm Upright Frame',
    steelSpec: '1.8mm Cold-Rolled CR Coil · 8T Frame',
    serialPrefix: 'UPR-45',
    workCenter: 'Line 1 · CNC Turret Punch',
    defaultQty: 24,
  },
  {
    id: 'upr-120x95-9000',
    label: '120×95 · 9000mm',
    componentSku: 'MM-UPR-120X95-9000',
    componentName: 'Mezzanine 120x95x3.0mm Upright Column',
    steelSpec: '3.0mm Structural Grade · 22T Frame',
    serialPrefix: 'UPR-90',
    workCenter: 'Line 3 · Structural Press',
    defaultQty: 12,
  },
];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildBatchQrManifestCsv(stickers: BatchQrStickerItem[]): string {
  const headers = [
    'Serial Code',
    'QR Code ID',
    'Work Order',
    'Component SKU',
    'Component Name',
    'Steel / Load Spec',
    'Work Center',
    'Batch Date',
    'QR Payload',
  ];
  const rows = stickers.map((item) => [
    item.serialCode,
    item.qrCodeId,
    item.workOrderNo,
    item.componentSku,
    item.componentName,
    item.steelSpec,
    item.workCenter,
    item.batchDate,
    item.qrPayload,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildBatchQrManifestFilename(workOrderNo: string, batchDate?: string): string {
  const safeWo = (workOrderNo || 'BATCH').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const safeDate = (batchDate || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]+/g, '');
  return `minmax-upright-qr-manifest-${safeWo}-${safeDate}.csv`;
}

