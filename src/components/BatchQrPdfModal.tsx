import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileDown, FileSpreadsheet, Grid, Layers, X } from 'lucide-react';
import { ProductionWorkOrder, RackComponentItem } from '../core/types';
import {
  STICKER_SHEET_PRESETS,
  StickerSheetPresetId,
  UPRIGHT_FRAME_PRESETS,
  UprightFramePreset,
  buildBatchQrManifestCsv,
  buildBatchQrManifestFilename,
  buildBatchQrStickers,
  computePdfGridLayout,
} from '../core/qrBatchPdf';
import { generateAndDownloadBatchQrPdf } from '../lib/qrBatchPdfExporter';
import { QrCodeDisplay } from './QrCodeTools';

interface BatchQrPdfModalProps {
  open: boolean;
  onClose: () => void;
  orders: ProductionWorkOrder[];
  rackComponents: RackComponentItem[];
  initialOrder?: ProductionWorkOrder | null;
}

export const BatchQrPdfModal: React.FC<BatchQrPdfModalProps> = ({
  open,
  onClose,
  orders,
  rackComponents,
  initialOrder = null,
}) => {
  const defaultOrder = useMemo(() => {
    if (initialOrder) return initialOrder;
    return (
      orders.find((o) => /upright|upr/i.test(`${o.componentName} ${o.componentSku}`)) ||
      orders[0] ||
      null
    );
  }, [initialOrder, orders]);

  const [sourceKey, setSourceKey] = useState<string>(defaultOrder ? `wo:${defaultOrder.id}` : 'custom');
  const [workOrderNo, setWorkOrderNo] = useState<string>(defaultOrder?.workOrderNo || 'WO-2026-401');
  const [qrCodeId, setQrCodeId] = useState<string>(defaultOrder?.qrCodeId || 'QR-PR-401');
  const [componentSku, setComponentSku] = useState<string>(defaultOrder?.componentSku || 'MM-UPR-90X70-6000');
  const [componentName, setComponentName] = useState<string>(
    defaultOrder?.componentName || 'Heavy Duty 90x70x2.0mm Upright Frame'
  );
  const [steelSpec, setSteelSpec] = useState<string>('2.0mm Cold-Rolled CR Coil · Stamped');
  const [workCenter, setWorkCenter] = useState<string>(
    defaultOrder?.workCenter || 'Line 1 · CNC Turret Punch'
  );
  const [serialPrefix, setSerialPrefix] = useState<string>('UPR-401');
  const [startSequence, setStartSequence] = useState<number>(1);
  const [quantity, setQuantity] = useState<number>(18);
  const [presetId, setPresetId] = useState<StickerSheetPresetId>('a4_3x6');
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setExportStatus(null);
    setExportError(null);
    const target = initialOrder || defaultOrder;
    if (target) {
      setSourceKey(`wo:${target.id}`);
      setWorkOrderNo(target.workOrderNo);
      setQrCodeId(target.qrCodeId);
      setComponentSku(target.componentSku);
      setComponentName(target.componentName);
      setWorkCenter(target.workCenter);
      const woTail = target.workOrderNo.split('-').pop() || '401';
      setSerialPrefix(`UPR-${woTail}`);
    }
  }, [open, initialOrder, defaultOrder]);

  function handleSourceChange(val: string) {
    setSourceKey(val);
    setExportStatus(null);
    if (val.startsWith('wo:')) {
      const id = val.slice(3);
      const wo = orders.find((o) => o.id === id);
      if (wo) {
        setWorkOrderNo(wo.workOrderNo);
        setQrCodeId(wo.qrCodeId);
        setComponentSku(wo.componentSku);
        setComponentName(wo.componentName);
        setWorkCenter(wo.workCenter);
        const woTail = wo.workOrderNo.split('-').pop() || '401';
        setSerialPrefix(`UPR-${woTail}`);
      }
    } else if (val.startsWith('rc:')) {
      const id = val.slice(3);
      const rc = rackComponents.find((c) => c.id === id);
      if (rc) {
        setQrCodeId(rc.qrCodeId);
        setComponentSku(rc.sku);
        setComponentName(rc.nameEn);
        setWorkOrderNo('WO-2026-STAMP');
        setWorkCenter('Stamping Press Line · Gazipur');
        setSerialPrefix(rc.sku.split('-').slice(1, 3).join('-') || 'UPR-FRM');
      }
    }
  }

  function applyUprightPreset(preset: UprightFramePreset) {
    setSourceKey(`preset:${preset.id}`);
    setComponentSku(preset.componentSku);
    setComponentName(preset.componentName);
    setSteelSpec(preset.steelSpec);
    setSerialPrefix(preset.serialPrefix);
    setWorkCenter(preset.workCenter);
    setQuantity(preset.defaultQty);
    setExportStatus(null);
    setExportError(null);
  }

  function handleExportCsv() {
    try {
      const csv = buildBatchQrManifestCsv(stickers);
      const fileName = buildBatchQrManifestFilename(workOrderNo);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportError(null);
      setExportStatus(`Exported ${fileName} (${stickers.length} serialized upright QR records).`);
    } catch (err) {
      setExportError((err as Error).message || 'Failed to export CSV manifest.');
    }
  }

  const stickers = useMemo(
    () =>
      buildBatchQrStickers({
        workOrderNo,
        qrCodeId,
        componentSku,
        componentName,
        steelSpec,
        workCenter,
        serialPrefix,
        startSequence,
        quantity,
      }),
    [workOrderNo, qrCodeId, componentSku, componentName, steelSpec, workCenter, serialPrefix, startSequence, quantity]
  );

  const layout = useMemo(
    () => computePdfGridLayout(presetId, stickers.length),
    [presetId, stickers.length]
  );

  if (!open) return null;

  async function handleExportPdf(e: React.FormEvent) {
    e.preventDefault();
    setExporting(true);
    setExportStatus(null);
    setExportError(null);
    try {
      const result = await generateAndDownloadBatchQrPdf({
        stickers,
        presetId,
        showCutGuides,
      });
      setExportStatus(
        `Exported ${result.fileName} (${result.stickerCount} stickers across ${result.pageCount} A4 sheet${result.pageCount === 1 ? '' : 's'}).`
      );
    } catch (err) {
      setExportError((err as Error).message || 'Failed to generate batch QR PDF.');
    } finally {
      setExporting(false);
    }
  }

  const previewSlice = stickers.slice(0, Math.min(layout.perPage, 9));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Production Component QR PDF Generator"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="text-[11px] font-mono font-semibold text-[var(--brand-interactive)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bulk Shop-Floor Sticker Sheet Export · A4 PDF</span>
            </div>
            <h2 className="text-base font-display font-bold mt-0.5">
              Pallet Rack Upright Batch QR Generator
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Generate serialized A4 adhesive QR sticker sheets and CSV manifests for stamped pallet rack upright frames and sub-assemblies.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk QR PDF generator"
            className="p-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleExportPdf} className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left Configuration Form */}
          <div className="lg:col-span-6 space-y-3">
            {/* Quick Upright Frame Presets */}
            <div className="space-y-1.5">
              <span className="text-[var(--text-secondary)] font-semibold block">
                Upright Frame Quick Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {UPRIGHT_FRAME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`upright-preset-${preset.id}`}
                    onClick={() => applyUprightPreset(preset)}
                    className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-semibold transition-colors ${
                      sourceKey === `preset:${preset.id}`
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand-interactive)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)] font-semibold">
                Batch Work Order / Stamped Component Source
              </span>
              <select
                aria-label="Batch source work order or component"
                value={sourceKey}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                <optgroup label="Production Work Orders">
                  {orders.map((o) => (
                    <option key={o.id} value={`wo:${o.id}`}>
                      {o.workOrderNo} · {o.componentSku} ({o.componentName})
                    </option>
                  ))}
                </optgroup>
                {rackComponents.length > 0 && (
                  <optgroup label="Stamped Upright & Rack Components">
                    {rackComponents.map((rc) => (
                      <option key={rc.id} value={`rc:${rc.id}`}>
                        {rc.sku} · {rc.nameEn}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Component SKU</span>
                <input
                  type="text"
                  required
                  value={componentSku}
                  onChange={(e) => setComponentSku(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Work Order #</span>
                <input
                  type="text"
                  required
                  value={workOrderNo}
                  onChange={(e) => setWorkOrderNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)]">Stamped Frame Description</span>
              <input
                type="text"
                required
                value={componentName}
                onChange={(e) => setComponentName(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Material / Gauge Spec</span>
                <input
                  type="text"
                  value={steelSpec}
                  onChange={(e) => setSteelSpec(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Serial Prefix</span>
                <input
                  type="text"
                  required
                  value={serialPrefix}
                  onChange={(e) => setSerialPrefix(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Start Serial #</span>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  value={startSequence}
                  onChange={(e) => setStartSequence(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Sticker Quantity (1–240)</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(240, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-secondary)] mr-1">Batch presets:</span>
              {[12, 18, 24, 36, 60].map((presetQty) => (
                <button
                  key={presetQty}
                  type="button"
                  onClick={() => setQuantity(presetQty)}
                  className={`px-2.5 py-1 rounded border font-mono text-[11px] font-semibold ${
                    quantity === presetQty
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  {presetQty} pcs
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)] font-semibold">A4 Sticker Sheet Grid</span>
              <select
                aria-label="A4 sticker sheet layout"
                value={presetId}
                onChange={(e) => setPresetId(e.target.value as StickerSheetPresetId)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                {Object.values(STICKER_SHEET_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
                className="rounded border-[var(--border-subtle)]"
              />
              <span className="text-[var(--text-secondary)]">Include dashed guillotine cut-line guides</span>
            </label>
          </div>

          {/* Right Live Sheet Preview */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display font-bold flex items-center gap-1.5">
                <Grid className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Sticker Sheet Preview</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                {stickers.length > 0
                  ? `${stickers[0].serialCode} → ${stickers[stickers.length - 1].serialCode} · ${layout.totalPages} A4 sheet${layout.totalPages === 1 ? '' : 's'}`
                  : `${stickers.length} tags`}
              </span>
            </div>

            <div
              data-testid="batch-pdf-preview-grid"
              className="rounded-lg border border-slate-300 bg-white text-slate-900 p-3 space-y-2.5"
            >
              <div className="rounded bg-[#0C172E] text-white px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold truncate">
                  MinMax Family · {workOrderNo} · {componentSku}
                </span>
                <span className="font-mono text-[#9CD9E7] shrink-0">
                  Sheet 1 / {layout.totalPages}
                </span>
              </div>

              <div
                className={`grid gap-2 ${
                  layout.preset.columns === 3 ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {previewSlice.map((item) => (
                  <div
                    key={item.serialCode}
                    className={`rounded p-1.5 bg-white border ${
                      showCutGuides ? 'border-dashed border-slate-400' : 'border-slate-200'
                    }`}
                  >
                    <div className="bg-[#282A75] text-white text-[8px] font-mono px-1.5 py-0.5 rounded-sm flex items-center justify-between mb-1">
                      <span className="font-sans font-bold">MinMax</span>
                      <span>{item.serialCode}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        data-testid="upright-qr-badge"
                        className="mm-qr-scan-badge shrink-0 cursor-crosshair"
                      >
                        <QrCodeDisplay value={item.qrPayload} size={44} className="shrink-0 block" />
                        <span className="mm-qr-laser-line" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="font-mono font-bold text-[8.5px] text-slate-900 truncate">
                          {item.componentSku}
                        </div>
                        <div className="text-[7.5px] text-slate-700 truncate">
                          {item.componentName}
                        </div>
                        <div className="text-[7px] text-slate-500 truncate">
                          {item.steelSpec}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {stickers.length > previewSlice.length && (
                <div className="text-center font-mono text-[10px] text-slate-500 pt-0.5">
                  + {stickers.length - previewSlice.length} additional serialized stickers included in exported PDF ({stickers[0].serialCode} → {stickers[stickers.length - 1].serialCode})
                </div>
              )}
            </div>

            {exportStatus && (
              <div
                role="status"
                className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exportStatus}</span>
              </div>
            )}
            {exportError && (
              <div
                role="alert"
                className="p-3 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              >
                {exportError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:opacity-90 font-semibold whitespace-nowrap shrink-0"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="batch-qr-csv-btn"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] hover:opacity-90 font-semibold whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span>Export CSV Manifest</span>
              </button>
              <button
                type="submit"
                data-testid="batch-qr-pdf-btn"
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                <FileDown className="w-4 h-4" aria-hidden="true" />
                <span>{exporting ? 'Generating PDF...' : 'Export Batch PDF'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
