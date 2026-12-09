import {
  ProductionStage,
  ProductionWorkOrder,
  QrScanEvent,
  RackComponentItem,
  RackInventoryStatus,
} from './types';

export const PRODUCTION_STAGES: ProductionStage[] = [
  'Queued',
  'Cutting',
  'Bending',
  'Welding',
  'Powder Coating',
  'Assembly',
  'QC Passed',
  'Completed',
];

export interface ParsedQrPayload {
  raw: string;
  moduleHint: 'supply-chain' | 'production' | 'unknown';
  qrCodeId: string;
  skuHint?: string;
}

export function buildQrPayloadString(
  module: 'supply-chain' | 'production',
  qrCodeId: string,
  sku?: string
): string {
  const prefix = module === 'supply-chain' ? 'SC' : 'PR';
  const cleanId = qrCodeId.trim().toUpperCase();
  const cleanSku = (sku || '').trim().toUpperCase();
  return cleanSku ? `MINMAX|${prefix}|${cleanId}|${cleanSku}` : `MINMAX|${prefix}|${cleanId}`;
}

export function parseQrPayloadString(rawText: string): ParsedQrPayload {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { raw: trimmed, moduleHint: 'unknown', qrCodeId: '' };
  }

  // Support pipe-delimited compact tag format: MINMAX|SC|QR-ID|SKU
  if (trimmed.toUpperCase().startsWith('MINMAX|')) {
    const parts = trimmed.split('|').map((p) => p.trim());
    const modCode = (parts[1] || '').toUpperCase();
    const moduleHint =
      modCode === 'SC' ? 'supply-chain' : modCode === 'PR' ? 'production' : 'unknown';
    return {
      raw: trimmed,
      moduleHint,
      qrCodeId: (parts[2] || '').toUpperCase(),
      skuHint: parts[3] ? parts[3].toUpperCase() : undefined,
    };
  }

  // Support JSON payload if externally generated
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as { module?: string; qr?: string; qrCodeId?: string; sku?: string };
      const qrCodeId = String(obj.qrCodeId || obj.qr || '').trim().toUpperCase();
      const moduleHint =
        obj.module === 'supply-chain' || obj.module === 'production' ? obj.module : 'unknown';
      return {
        raw: trimmed,
        moduleHint,
        qrCodeId,
        skuHint: obj.sku ? String(obj.sku).toUpperCase() : undefined,
      };
    } catch {
      // Fall through to raw ID check
    }
  }

  const upper = trimmed.toUpperCase();
  let moduleHint: ParsedQrPayload['moduleHint'] = 'unknown';
  if (upper.startsWith('QR-SC-') || upper.startsWith('MM-SC-')) {
    moduleHint = 'supply-chain';
  } else if (upper.startsWith('QR-PR-') || upper.startsWith('MM-WO-') || upper.startsWith('WO-')) {
    moduleHint = 'production';
  }

  return {
    raw: trimmed,
    moduleHint,
    qrCodeId: upper,
  };
}

export function getNextProductionStage(current: ProductionStage): ProductionStage {
  const idx = PRODUCTION_STAGES.indexOf(current);
  if (idx === -1) return 'Cutting';
  if (idx >= PRODUCTION_STAGES.length - 1) return 'Completed';
  return PRODUCTION_STAGES[idx + 1];
}

export function calculateOrderCompletionPct(
  order: Pick<ProductionWorkOrder, 'targetQty' | 'completedQty'>
): number {
  if (!order.targetQty || order.targetQty <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((order.completedQty / order.targetQty) * 100)));
}

export function applySupplyChainScan(
  item: RackComponentItem,
  input: {
    nextStatus?: RackInventoryStatus;
    qtyDelta?: number;
    nextQty?: number;
    nextBinLocation?: string;
    note?: string;
    actorId: string;
    actorName: string;
    deviceInfo: string;
    nowIso?: string;
  }
): { updatedItem: RackComponentItem; scanEvent: QrScanEvent } {
  const nowIso = input.nowIso || new Date().toISOString();
  const resolvedQty =
    typeof input.nextQty === 'number' && Number.isFinite(input.nextQty)
      ? Math.max(0, Math.round(input.nextQty))
      : Math.max(0, Math.round(item.stockQty + (Number(input.qtyDelta) || 0)));

  let resolvedStatus: RackInventoryStatus = input.nextStatus || item.status;
  if (
    (!input.nextStatus &&
      (typeof input.qtyDelta === 'number' || typeof input.nextQty === 'number') &&
      (item.status === 'in_stock' || item.status === 'low_stock')) ||
    input.nextStatus === 'in_stock' ||
    input.nextStatus === 'low_stock'
  ) {
    resolvedStatus = resolvedQty <= item.reorderLevel ? 'low_stock' : 'in_stock';
  }

  const nextBin = input.nextBinLocation?.trim() ? input.nextBinLocation.trim() : item.binLocation;
  const prevState = `${item.status} (${item.stockQty} ${item.unit}, ${item.binLocation})`;
  const nextState = `${resolvedStatus} (${resolvedQty} ${item.unit}, ${nextBin})`;

  const updatedItem: RackComponentItem = {
    ...item,
    stockQty: resolvedQty,
    status: resolvedStatus,
    binLocation: nextBin,
    lastScannedAt: nowIso,
    lastScannedBy: input.actorName,
    updatedAt: nowIso,
  };

  const scanEvent: QrScanEvent = {
    id: `scan-sc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    module: 'supply-chain',
    qrCodeId: item.qrCodeId,
    targetId: item.id,
    sku: item.sku,
    actionSummary: input.note?.trim()
      ? `${item.sku}: ${input.note.trim()}`
      : `Scanned ${item.sku} -> ${resolvedStatus} (${resolvedQty} ${item.unit})`,
    previousState: prevState,
    nextState,
    actorId: input.actorId,
    actorName: input.actorName,
    deviceInfo: input.deviceInfo,
    scannedAt: nowIso,
  };

  return { updatedItem, scanEvent };
}

export function applyProductionScan(
  order: ProductionWorkOrder,
  input: {
    nextStage?: ProductionStage;
    advanceStage?: boolean;
    completedDelta?: number;
    scrapDelta?: number;
    nextWorkCenter?: string;
    note?: string;
    actorId: string;
    actorName: string;
    deviceInfo: string;
    nowIso?: string;
  }
): { updatedOrder: ProductionWorkOrder; scanEvent: QrScanEvent } {
  const nowIso = input.nowIso || new Date().toISOString();
  const nextCompleted = Math.max(
    0,
    Math.min(order.targetQty * 2, Math.round(order.completedQty + (Number(input.completedDelta) || 0)))
  );
  const nextScrap = Math.max(0, Math.round(order.scrapQty + (Number(input.scrapDelta) || 0)));

  let resolvedStage: ProductionStage = order.stage;
  if (input.nextStage && PRODUCTION_STAGES.includes(input.nextStage)) {
    resolvedStage = input.nextStage;
  } else if (input.advanceStage) {
    resolvedStage = getNextProductionStage(order.stage);
  }
  if (nextCompleted >= order.targetQty && resolvedStage === 'QC Passed') {
    resolvedStage = 'Completed';
  }

  const resolvedWorkCenter = input.nextWorkCenter?.trim()
    ? input.nextWorkCenter.trim()
    : order.workCenter;

  const prevState = `${order.stage} (${order.completedQty}/${order.targetQty})`;
  const nextState = `${resolvedStage} (${nextCompleted}/${order.targetQty})`;

  const updatedOrder: ProductionWorkOrder = {
    ...order,
    stage: resolvedStage,
    completedQty: nextCompleted,
    scrapQty: nextScrap,
    workCenter: resolvedWorkCenter,
    lastScannedAt: nowIso,
    lastScannedBy: input.actorName,
    updatedAt: nowIso,
  };

  const scanEvent: QrScanEvent = {
    id: `scan-pr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    module: 'production',
    qrCodeId: order.qrCodeId,
    targetId: order.id,
    sku: order.workOrderNo,
    actionSummary: input.note?.trim()
      ? `${order.workOrderNo}: ${input.note.trim()}`
      : `Scanned ${order.workOrderNo} -> ${resolvedStage} (${nextCompleted}/${order.targetQty})`,
    previousState: prevState,
    nextState,
    actorId: input.actorId,
    actorName: input.actorName,
    deviceInfo: input.deviceInfo,
    scannedAt: nowIso,
  };

  return { updatedOrder, scanEvent };
}
