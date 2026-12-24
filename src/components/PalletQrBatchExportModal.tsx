import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Package,
  Printer,
  X,
} from 'lucide-react';
import { ProductionWorkOrder } from '../core/types';
import {
  PALLET_LABEL_FORMATS,
  PalletLabelFormatId,
  buildPalletExportFilename,
  buildPalletLabels,
  buildPalletManifestCsv,
} from '../core/palletQrExport';
import { generateAndDownloadPalletQrPdf } from '../lib/palletQrPdfExporter';
import { QrCodeDisplay } from './QrCodeTools';

interface PalletQrBatchExportModalProps {
  open: boolean;
  onClose: () => void;
  orders: ProductionWorkOrder[];
  initialSelectedIds?: string[];
}

export const PalletQrBatchExportModal: React.FC<PalletQrBatchExportModalProps> = ({
  open,
  onClose,
  orders,
  initialSelectedIds = [],
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [unitsPerPallet, setUnitsPerPallet] = useState<number>(25);
  const [palletPrefix, setPalletPrefix] = useState<string>('PLT');
  const [rackZone, setRackZone] = useState<string>('Dispatch Yard · Bay A');
  const [formatId, setFormatId] = useState<PalletLabelFormatId>('thermal_4x6');
  const [showCutGuides, setShowCutGuides] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    setErrorMsg(null);
    if (initialSelectedIds.length > 0) {
      setSelectedIds(initialSelectedIds.filter((id) => orders.some((o) => o.id === id)));
    } else {
      setSelectedIds(orders.slice(0, 2).map((o) => o.id));
    }
  }, [open, initialSelectedIds, orders]);

  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedIds.includes(o.id)),
    [orders, selectedIds]
  );

  const palletLabels = useMemo(
    () =>
      buildPalletLabels({
        orders: selectedOrders,
        unitsPerPallet,
        palletPrefix,
        rackZone,
      }),
    [selectedOrders, unitsPerPallet, palletPrefix, rackZone]
  );

  const activeFormat = PALLET_LABEL_FORMATS[formatId];
  const pageCount = Math.max(1, Math.ceil(palletLabels.length / activeFormat.perPage));

  if (!open) return null;

  function toggleOrder(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setStatusMsg(null);
    setErrorMsg(null);
  }

  function handleExportCsv() {
    if (!palletLabels.length) {
      setErrorMsg('Select at least one work order to export pallet labels.');
      return;
    }
    const csv = buildPalletManifestCsv(palletLabels);
    const fileName = buildPalletExportFilename('csv', selectedOrders.length, palletLabels[0].batchDate);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setErrorMsg(null);
    setStatusMsg(`Downloaded ${fileName} (${palletLabels.length} pallet label records).`);
  }

  async function handleExportPdf(e: React.FormEvent) {
    e.preventDefault();
    if (!palletLabels.length) {
      setErrorMsg('Select at least one work order to export pallet labels.');
      return;
    }
    setExporting(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const result = await generateAndDownloadPalletQrPdf({
        labels: palletLabels,
        formatId,
        orderCount: selectedOrders.length,
        showCutGuides,
      });
      setStatusMsg(
        `Exported ${result.fileName} (${result.labelCount} pallet QR labels across ${result.pageCount} page${result.pageCount === 1 ? '' : 's'}).`
      );
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to generate pallet QR batch PDF.');
    } finally {
      setExporting(false);
    }
  }

  const previewLabels = palletLabels.slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Pallet QR Batch Export Utility"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="text-[11px] font-mono font-semibold text-[var(--brand-interactive)] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Warehouse &amp; Dispatch Pallet Label Printing</span>
            </div>
            <h2 className="text-base font-display font-bold mt-0.5">
              Bulk Pallet QR Batch Export Utility
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Select one or multiple work orders to auto-split pallet quantities into serialized 4×6&quot; thermal labels, A4 pallet placards, or a CSV manifest.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pallet QR export modal"
            className="p-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleExportPdf} className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left: Work order selection & pallet settings */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Select Work Orders ({selectedOrders.length} / {orders.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(orders.map((o) => o.id))}
                    className="font-semibold text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[var(--text-secondary)] hover:underline whitespace-nowrap"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                {orders.map((order) => {
                  const checked = selectedIds.includes(order.id);
                  const palletCount = Math.ceil(Math.max(1, order.targetQty) / Math.max(1, unitsPerPallet));
                  return (
                    <label
                      key={order.id}
                      className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                        checked ? 'bg-[var(--brand-tint)]/60' : 'hover:bg-[var(--surface-elevated)]/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOrder(order.id)}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[var(--text-primary)] truncate">
                            {order.workOrderNo} · {order.componentSku}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--brand-interactive)] whitespace-nowrap shrink-0">
                            {palletCount} plt
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {order.componentName} ({order.targetQty} pcs)
                        </div>
                      </div>
                    </label>
                  );
                })}
                {orders.length === 0 && (
                  <div className="px-3 py-6 text-center text-[var(--text-secondary)]">
                    No active production work orders available.
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Units Per Pallet</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={unitsPerPallet}
                  onChange={(e) => setUnitsPerPallet(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">Pallet ID Prefix</span>
                <input
                  type="text"
                  maxLength={12}
                  value={palletPrefix}
                  onChange={(e) => setPalletPrefix(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono uppercase"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Dispatch Bay / Rack Zone</span>
              <input
                type="text"
                value={rackZone}
                onChange={(e) => setRackZone(e.target.value)}
                placeholder="e.g., Gazipur Dispatch Yard · Bay B"
                className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)] font-semibold">Print Format</span>
              <select
                aria-label="Pallet label print format"
                value={formatId}
                onChange={(e) => setFormatId(e.target.value as PalletLabelFormatId)}
                className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                {Object.values(PALLET_LABEL_FORMATS).map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </label>

            {formatId === 'a4_2x2' && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCutGuides}
                  onChange={(e) => setShowCutGuides(e.target.checked)}
                />
                <span className="text-[var(--text-secondary)]">Include dashed cut-line guides</span>
              </label>
            )}
          </div>

          {/* Right: Live Pallet Label Preview */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold inline-flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                <span>Pallet Label Preview</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                {palletLabels.length} pallets · {pageCount} page{pageCount === 1 ? '' : 's'}
              </span>
            </div>

            <div
              data-testid="pallet-qr-preview-grid"
              className="rounded-lg border border-slate-300 bg-white text-slate-900 p-3 space-y-2.5"
            >
              {previewLabels.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  Select one or more work orders to preview pallet QR labels.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {previewLabels.map((item) => (
                    <div
                      key={item.palletId}
                      className={`rounded-md border p-2.5 bg-white space-y-2 ${
                        showCutGuides && formatId === 'a4_2x2'
                          ? 'border-dashed border-slate-400'
                          : 'border-slate-300'
                      }`}
                    >
                      <div className="bg-[#0C172E] text-white px-2 py-1 rounded-sm flex items-center justify-between text-[10px] font-mono">
                        <span className="font-bold truncate">{item.palletId}</span>
                        <span className="text-[#9CD9E7] shrink-0">
                          {item.palletIndex}/{item.palletTotalForOrder}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <QrCodeDisplay value={item.qrPayload} size={56} className="shrink-0" />
                        <div className="min-w-0 flex-1 text-[10px] leading-snug space-y-0.5">
                          <div className="font-mono font-bold text-slate-900 truncate">
                            {item.componentSku}
                          </div>
                          <div className="text-slate-700 font-medium truncate">
                            {item.workOrderNo}
                          </div>
                          <div className="font-mono text-slate-600">
                            Qty: <strong>{item.unitsOnPallet} pcs</strong>
                          </div>
                          <div className="text-[9px] text-slate-500 truncate">{item.rackZone}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {palletLabels.length > previewLabels.length && (
                <div className="text-center font-mono text-[10px] text-slate-500 pt-0.5">
                  + {palletLabels.length - previewLabels.length} additional pallet labels included ({palletLabels[0].palletId} → {palletLabels[palletLabels.length - 1].palletId})
                </div>
              )}
            </div>

            {statusMsg && (
              <div
                role="status"
                className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={palletLabels.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:opacity-90 font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Export CSV Manifest</span>
              </button>
              <button
                type="submit"
                disabled={exporting || palletLabels.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exporting ? 'Generating PDF...' : 'Export Pallet Label PDF'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
