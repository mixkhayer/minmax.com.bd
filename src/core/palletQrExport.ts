import { ProductionWorkOrder } from './types';
import { buildQrPayloadString } from './qrInventory';

export type PalletLabelFormatId = 'thermal_4x6' | 'a4_2x2';

export interface PalletLabelFormat {
  id: PalletLabelFormatId;
  label: string;
  description: string;
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
  perPage: number;
}

export const PALLET_LABEL_FORMATS: Record<PalletLabelFormatId, PalletLabelFormat> = {
  thermal_4x6: {
    id: 'thermal_4x6',
    label: '4 × 6 in Thermal Pallet Label (1 / page)',
    description: 'Direct Zebra / Honeywell 100×150mm industrial roll format',
    widthMm: 100,
    heightMm: 150,
    columns: 1,
    rows: 1,
    perPage: 1,
  },
  a4_2x2: {
    id: 'a4_2x2',
    label: 'A4 Pallet Placards (4 / sheet · 2 × 2)',
    description: 'Large forklift-readable A4 laminated sheet labels with cut guides',
    widthMm: 210,
    heightMm: 297,
    columns: 2,
    rows: 2,
    perPage: 4,
  },
};

export interface PalletLabelItem {
  palletId: string;
  palletIndex: number;
  palletTotalForOrder: number;
  workOrderNo: string;
  qrCodeId: string;
  qrPayload: string;
  componentSku: string;
  componentName: string;
  quoteNumber: string;
  stage: string;
  workCenter: string;
  unitsOnPallet: number;
  targetOrderQty: number;
  rackZone: string;
  batchDate: string;
}

export interface BuildPalletLabelsOptions {
  orders: ProductionWorkOrder[];
  unitsPerPallet: number;
  rackZone?: string;
  palletPrefix?: string;
  batchDate?: string;
  overridePalletCount?: number;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPalletLabels(options: BuildPalletLabelsOptions): PalletLabelItem[] {
  const { orders } = options;
  if (!orders.length) return [];

  const safeUnitsPerPallet = Math.max(1, Math.round(options.unitsPerPallet || 10));
  const cleanPrefix =
    (options.palletPrefix || 'PLT').trim().toUpperCase().replace(/[^A-Z0-9-]+/g, '-') || 'PLT';
  const cleanZone = (options.rackZone || 'Dispatch Yard · Bay A').trim();
  const batchDate = (options.batchDate || new Date().toISOString().slice(0, 10)).trim();

  const items: PalletLabelItem[] = [];
  let runningSeq = 1;

  for (const order of orders) {
    const baseCount = Math.ceil(Math.max(1, order.targetQty) / safeUnitsPerPallet);
    const palletCount = Math.max(
      1,
      Math.min(120, options.overridePalletCount && orders.length === 1 ? options.overridePalletCount : baseCount)
    );
    let remaining = Math.max(1, order.targetQty);
    const basePayload = buildQrPayloadString('production', order.qrCodeId, order.workOrderNo);
    const woTag = order.workOrderNo.split('-').pop() || 'WO';

    for (let idx = 0; idx < palletCount; idx++) {
      const qtyOnPallet =
        idx === palletCount - 1 && options.overridePalletCount && orders.length === 1
          ? safeUnitsPerPallet
          : Math.max(1, Math.min(safeUnitsPerPallet, remaining));
      remaining = Math.max(0, remaining - qtyOnPallet);

      const palletId = `${cleanPrefix}-${woTag}-${String(runningSeq).padStart(3, '0')}`;
      runningSeq += 1;

      items.push({
        palletId,
        palletIndex: idx + 1,
        palletTotalForOrder: palletCount,
        workOrderNo: order.workOrderNo,
        qrCodeId: order.qrCodeId,
        qrPayload: `${basePayload}|${palletId}`,
        componentSku: order.componentSku,
        componentName: order.componentName,
        quoteNumber: order.quoteNumber,
        stage: order.stage,
        workCenter: order.workCenter,
        unitsOnPallet: qtyOnPallet,
        targetOrderQty: order.targetQty,
        rackZone: cleanZone,
        batchDate,
      });
      if (items.length >= 240) return items;
    }
  }

  return items;
}

export function buildPalletManifestCsv(labels: PalletLabelItem[]): string {
  const headers = [
    'Pallet ID',
    'Pallet #',
    'Work Order',
    'QR Code ID',
    'Component SKU',
    'Component Name',
    'Quote #',
    'Stage',
    'Units on Pallet',
    'Work Center',
    'Dispatch Zone',
    'Batch Date',
    'QR Payload',
  ];
  const rows = labels.map((item) =>
    [
      item.palletId,
      `${item.palletIndex}/${item.palletTotalForOrder}`,
      item.workOrderNo,
      item.qrCodeId,
      item.componentSku,
      item.componentName,
      item.quoteNumber,
      item.stage,
      item.unitsOnPallet,
      item.workCenter,
      item.rackZone,
      item.batchDate,
      item.qrPayload,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function buildPalletExportFilename(ext: 'pdf' | 'csv', orderCount: number, batchDate?: string): string {
  const safeDate = (batchDate || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]+/g, '');
  const scope = orderCount === 1 ? 'single-wo' : `${orderCount}-wos`;
  return `minmax-pallet-qr-labels-${scope}-${safeDate}.${ext}`;
}
