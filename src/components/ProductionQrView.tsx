import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  DraftingCompass,
  Factory,
  FileDown,
  Package,
  Plus,
  QrCode,
  ScanLine,
  Search,
  ShoppingCart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Language,
  ModuleId,
  ProductionStage,
  ProductionWorkOrder,
  ThemeMode,
} from '../core/types';
import { AnimatedCounter } from './AnimatedCounter';
import {
  PRODUCTION_STAGES,
  buildQrPayloadString,
  calculateOrderCompletionPct,
  getNextProductionStage,
  parseQrPayloadString,
} from '../core/qrInventory';
import { formatDateDDMMYYYY } from '../core/locale';
import { getBarcodeSoundTriggerCount, playBarcodeSuccessSound } from '../lib/audioFeedback';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { QrCodeDisplay, QrLabelModal, QrScannerModal } from './QrCodeTools';
import { BatchQrPdfModal } from './BatchQrPdfModal';
import { PalletQrBatchExportModal } from './PalletQrBatchExportModal';
import { buildPalletLabels } from '../core/palletQrExport';
import { generateAndDownloadPalletQrPdf } from '../lib/palletQrPdfExporter';
import { ProductionAnalyticsPanel } from './ProductionAnalyticsPanel';

interface ProductionQrViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onNavigate?: (mod: ModuleId) => void;
}

export const ProductionQrView: React.FC<ProductionQrViewProps> = ({
  data,
  theme = 'light',
  onUpdated,
  onNavigate,
}) => {
  const isReadOnly = data.roleCapabilities.isReadOnly;
  const orders = Array.isArray(data.productionOrders) ? data.productionOrders : [];
  const qcRecords = Array.isArray(data.qualityInspections) ? data.qualityInspections : [];
  const scanEvents = useMemo(
    () => (Array.isArray(data.qrScanEvents) ? data.qrScanEvents : []).filter((e) => e.module === 'production'),
    [data.qrScanEvents]
  );

  const [stageFilter, setStageFilter] = useState<'all' | ProductionStage>('all');
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelOrder, setLabelOrder] = useState<ProductionWorkOrder | null>(null);
  const [batchPdfOpen, setBatchPdfOpen] = useState(false);
  const [batchPdfOrder, setBatchPdfOrder] = useState<ProductionWorkOrder | null>(null);
  const [palletExportOpen, setPalletExportOpen] = useState(false);
  const [selectedPalletOrderIds, setSelectedPalletOrderIds] = useState<string[]>([]);
  const [bulkPdfDownloading, setBulkPdfDownloading] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);

  function togglePalletOrderSelection(orderId: string) {
    setSelectedPalletOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  }

  async function handleDirectBulkPalletPdf() {
    const selectedOrders = orders.filter((o) => selectedPalletOrderIds.includes(o.id));
    if (!selectedOrders.length) return;
    setBulkPdfDownloading(true);
    setFeedback(null);
    try {
      const labels = buildPalletLabels({
        orders: selectedOrders,
        unitsPerPallet: 25,
        palletPrefix: 'PLT',
        rackZone: 'Gazipur Dispatch Yard',
      });
      const result = await generateAndDownloadPalletQrPdf({
        labels,
        formatId: 'thermal_4x6',
        orderCount: selectedOrders.length,
        showCutGuides: true,
      });
      setFeedback({
        type: 'ok',
        text: `Downloaded bulk pallet PDF ${result.fileName} (${result.labelCount} labels across ${result.pageCount} page${result.pageCount === 1 ? '' : 's'}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: (err as Error).message || 'Could not generate bulk pallet PDF.',
      });
    } finally {
      setBulkPdfDownloading(false);
    }
  }

  // Scanned Work Order Panel
  const [activeOrder, setActiveOrder] = useState<ProductionWorkOrder | null>(null);
  const [nextStage, setNextStage] = useState<ProductionStage>('Cutting');
  const [completedDelta, setCompletedDelta] = useState<number>(10);
  const [scrapDelta, setScrapDelta] = useState<number>(0);
  const [workCenter, setWorkCenter] = useState<string>('');
  const [scanNote, setScanNote] = useState<string>('');

  // Create work order form
  const [newComponentSku, setNewComponentSku] = useState('MM-UPR-90X70-6000');
  const [newComponentName, setNewComponentName] = useState('');
  const [newQuoteNumber, setNewQuoteNumber] = useState('QT-2026-048');
  const [newTargetQty, setNewTargetQty] = useState(100);
  const [newWorkCenter, setNewWorkCenter] = useState('Line 1 · CNC Turret Punch');
  const [newDueDate, setNewDueDate] = useState('2026-12-28');

  const [submitting, setSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundTriggerCount, setSoundTriggerCount] = useState<number>(() => getBarcodeSoundTriggerCount());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [justCapturedId, setJustCapturedId] = useState<string | null>(null);
  const [verifiedBadge, setVerifiedBadge] = useState<{
    orderId: string;
    animKey: number;
    label: string;
  } | null>(null);

  function triggerScanSuccessFx(orderId: string, badgeLabel: string) {
    playBarcodeSuccessSound(soundEnabled);
    setSoundTriggerCount(getBarcodeSoundTriggerCount());
    setJustCapturedId(orderId);
    setVerifiedBadge({
      orderId,
      animKey: Date.now(),
      label: badgeLabel,
    });
    window.setTimeout(() => {
      setJustCapturedId((cur) => (cur === orderId ? null : cur));
    }, 1500);
  }

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (stageFilter !== 'all' && o.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        o.workOrderNo.toLowerCase().includes(q) ||
        o.qrCodeId.toLowerCase().includes(q) ||
        o.componentSku.toLowerCase().includes(q) ||
        o.componentName.toLowerCase().includes(q) ||
        o.quoteNumber.toLowerCase().includes(q)
      );
    });
  }, [orders, stageFilter, search]);

  const totalTargetUnits = orders.reduce((s, o) => s + o.targetQty, 0);
  const totalCompletedUnits = orders.reduce((s, o) => s + o.completedQty, 0);
  const overallYieldPct =
    totalTargetUnits > 0 ? Math.min(100, Math.round((totalCompletedUnits / totalTargetUnits) * 100)) : 0;

  function openScanPanelForOrder(order: ProductionWorkOrder, highlightPulse = false, badgeLabel = 'QR Verified') {
    setActiveOrder(order);
    setNextStage(getNextProductionStage(order.stage));
    setCompletedDelta(Math.min(20, Math.max(0, order.targetQty - order.completedQty)));
    setScrapDelta(0);
    setWorkCenter(order.workCenter);
    setScanNote('');
    setFeedback(null);
    if (highlightPulse) {
      triggerScanSuccessFx(order.id, badgeLabel);
    }
  }

  function handleQrDetected(rawText: string) {
    setScannerOpen(false);
    const parsed = parseQrPayloadString(rawText);
    const key = (parsed.qrCodeId || '').toUpperCase();
    const skuHint = (parsed.skuHint || '').toUpperCase();

    // Match by Work Order QR/No first, or resolve via Rack Component QR/SKU barcode
    const rackComponents = Array.isArray(data.rackComponents) ? data.rackComponents : [];
    const matchedRackItem = rackComponents.find(
      (rc) =>
        rc.qrCodeId.toUpperCase() === key ||
        rc.sku.toUpperCase() === key ||
        (skuHint && rc.sku.toUpperCase() === skuHint)
    );

    const matched =
      orders.find(
        (o) =>
          o.qrCodeId.toUpperCase() === key ||
          o.workOrderNo.toUpperCase() === key ||
          o.componentSku.toUpperCase() === key ||
          (skuHint && (o.workOrderNo.toUpperCase() === skuHint || o.componentSku.toUpperCase() === skuHint))
      ) ||
      (matchedRackItem
        ? orders.find((o) => o.componentSku.toUpperCase() === matchedRackItem.sku.toUpperCase())
        : undefined);

    if (!matched) {
      setFeedback({ type: 'err', text: `No production work order found matching barcode "${key || rawText}".` });
      return;
    }
    openScanPanelForOrder(
      matched,
      true,
      matchedRackItem ? `Barcode Verified · ${matchedRackItem.sku}` : `QR Verified · ${matched.qrCodeId}`
    );
    setFeedback({
      type: 'ok',
      text: matchedRackItem
        ? `Captured rack barcode ${matchedRackItem.sku} -> loaded work order ${matched.workOrderNo}.`
        : `Loaded work order ${matched.workOrderNo} via QR ${matched.qrCodeId}.`,
    });
  }

  async function handleCommitProductionScan(e: React.FormEvent) {
    e.preventDefault();
    if (!activeOrder || isReadOnly) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await storageService.scanProductionQr({
        qrPayload: buildQrPayloadString('production', activeOrder.qrCodeId, activeOrder.workOrderNo),
        nextStage,
        completedDelta,
        scrapDelta,
        nextWorkCenter: workCenter,
        note: scanNote,
      });
      onUpdated(res.bootstrap);
      setActiveOrder(res.order);
      setNextStage(getNextProductionStage(res.order.stage));
      setCompletedDelta(0);
      setScrapDelta(0);
      setScanNote('');
      triggerScanSuccessFx(res.order.id, `Stage Verified · ${res.order.stage}`);
      setFeedback({
        type: 'ok',
        text: `Synced ${res.order.workOrderNo} -> ${res.order.stage} (${res.order.completedQty}/${res.order.targetQty}).`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (isReadOnly) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await storageService.saveProductionOrder({
        componentSku: newComponentSku,
        componentName: newComponentName,
        quoteNumber: newQuoteNumber,
        targetQty: newTargetQty,
        workCenter: newWorkCenter,
        dueDate: newDueDate,
      });
      onUpdated(res.bootstrap);
      setNewComponentName('');
      setShowNewForm(false);
      setFeedback({
        type: 'ok',
        text: `Issued work order ${res.order.workOrderNo} (${res.order.qrCodeId}).`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Factory className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hotapara, Gazipur Plant · Shop-Floor MES &amp; QR Tracking</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] mt-0.5">
            Production &amp; Batch QR Work-Order Console
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Print batch traveler QR tags and scan pallets at CNC Cutting, Bending, Welding, Coating, and QA stations to update production progress live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            data-testid="production-sound-toggle"
            data-sound-enabled={soundEnabled ? 'true' : 'false'}
            data-sound-played={soundTriggerCount}
            aria-label={soundEnabled ? 'Mute production scan chime' : 'Enable production scan chime'}
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-medium whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
            )}
            <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-white font-semibold shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            <span>Scan Work Order QR</span>
          </button>
          <button
            type="button"
            data-testid="open-upright-batch-qr-btn"
            onClick={() => {
              setBatchPdfOrder(null);
              setBatchPdfOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-semibold whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Upright Batch QR</span>
          </button>
          <button
            type="button"
            data-testid="production-pallet-batch-export-btn"
            onClick={() => setPalletExportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] hover:opacity-90 font-semibold whitespace-nowrap shrink-0"
          >
            <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Pallet Labels Export{selectedPalletOrderIds.length > 0 ? ` (${selectedPalletOrderIds.length})` : ''}
            </span>
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setShowNewForm((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Work Order</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              data-testid="prod-open-procurement-btn"
              onClick={() => onNavigate('procurement')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Procurement</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Active Work Orders</div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <AnimatedCounter value={orders.length} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Units Completed / Target</div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
            <AnimatedCounter value={totalCompletedUnits} /> / <AnimatedCounter value={totalTargetUnits} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Overall Floor Progress</div>
          <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            <AnimatedCounter value={overallYieldPct} suffix="%" />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Station QR Scans</div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <AnimatedCounter value={scanEvents.length} />
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Real-Time Daily Stamped Upright Frames vs Rejected Batches Analytics */}
      <ProductionAnalyticsPanel data={data} theme={theme} />

      {/* New Work Order Form */}
      {showNewForm && !isReadOnly && (
        <form
          onSubmit={handleCreateOrder}
          className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold">Issue Production Work Order &amp; QR Traveler</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-[var(--text-secondary)] hover:underline"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[var(--text-secondary)]">Batch / Component Description *</span>
              <input
                required
                value={newComponentName}
                onChange={(e) => setNewComponentName(e.target.value)}
                placeholder="e.g. Drive-In Rack Uprights — Savar Beverage Hub"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Component SKU</span>
              <input
                value={newComponentSku}
                onChange={(e) => setNewComponentSku(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Customer Quote #</span>
              <input
                value={newQuoteNumber}
                onChange={(e) => setNewQuoteNumber(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Target Batch Qty</span>
              <input
                type="number"
                min={1}
                value={newTargetQty}
                onChange={(e) => setNewTargetQty(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Work Center</span>
              <input
                value={newWorkCenter}
                onChange={(e) => setNewWorkCenter(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Target Completion Date</span>
              <input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md text-white font-semibold"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              {submitting ? 'Creating...' : 'Create Work Order & QR'}
            </button>
          </div>
        </form>
      )}

      {/* Scanned Work Order Real-Time Update Form */}
      {activeOrder && (
        <form
          onSubmit={handleCommitProductionScan}
          className={`p-5 rounded-lg border-2 bg-[var(--surface-card)] space-y-4 text-xs transition-all ${
            justCapturedId === activeOrder.id
              ? 'border-emerald-500 mm-card-capture-glow'
              : 'border-[var(--brand-primary)]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <QrCodeDisplay
                value={buildQrPayloadString('production', activeOrder.qrCodeId, activeOrder.workOrderNo)}
                size={68}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--brand-interactive)]">
                    STATION CHECK-IN · {activeOrder.workOrderNo} · {activeOrder.qrCodeId}
                  </span>
                  {verifiedBadge && verifiedBadge.orderId === activeOrder.id && (
                    <span
                      key={verifiedBadge.animKey}
                      data-testid="production-qr-verified-badge"
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold mm-badge-pop mm-badge-ripple"
                    >
                      <span
                        aria-hidden="true"
                        data-testid="production-ripple-ring"
                        className="mm-ripple-wave-1"
                      />
                      <span aria-hidden="true" className="mm-ripple-wave-2" />
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 relative z-10" aria-hidden="true" />
                      <span className="relative z-10">{verifiedBadge.label}</span>
                    </span>
                  )}
                </div>
                <h2 className="text-sm font-display font-bold mt-0.5">{activeOrder.componentName}</h2>
                <div className="text-[var(--text-secondary)]">
                  Current Stage: <strong>{activeOrder.stage}</strong> · Progress:{' '}
                  <strong className="font-mono">{activeOrder.completedQty}/{activeOrder.targetQty}</strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveOrder(null);
                setVerifiedBadge(null);
              }}
              className="text-[var(--text-secondary)] hover:underline self-start"
            >
              Close Check-In Panel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Move to Stage</span>
              <select
                aria-label="Target production stage"
                value={nextStage}
                onChange={(e) => setNextStage(e.target.value as ProductionStage)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                {PRODUCTION_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Units Completed (+Delta)</span>
              <input
                type="number"
                value={completedDelta}
                onChange={(e) => setCompletedDelta(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Scrap / Rework (+Delta)</span>
              <input
                type="number"
                min={0}
                value={scrapDelta}
                onChange={(e) => setScrapDelta(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Station / Work Center</span>
              <input
                type="text"
                value={workCenter}
                onChange={(e) => setWorkCenter(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={scanNote}
              onChange={(e) => setScanNote(e.target.value)}
              placeholder="Optional station note (e.g. micron coating gauge 78um passed)..."
              className="flex-1 px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
            />
            <button
              type="submit"
              disabled={submitting || isReadOnly}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-white font-semibold shrink-0"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <span>{submitting ? 'Updating...' : 'Commit Station Scan'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {/* Stage Filter Tabs & Search */}
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`px-3 py-1.5 rounded-md border font-semibold ${
              stageFilter === 'all'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            All Stages ({orders.length})
          </button>
          {PRODUCTION_STAGES.map((stage) => {
            const count = orders.filter((o) => o.stage === stage).length;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1.5 rounded-md border font-semibold ${
                  stageFilter === stage
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
                }`}
              >
                {stage} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search work order #, QR code, SKU, or customer quote #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)]"
          />
        </div>
      </div>

      {/* Bulk Selection Toolbar */}
      <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const visibleIds = filteredOrders.map((o) => o.id);
              const allVisibleSelected =
                visibleIds.length > 0 && visibleIds.every((id) => selectedPalletOrderIds.includes(id));
              setSelectedPalletOrderIds(allVisibleSelected ? [] : visibleIds);
            }}
            className="font-semibold text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
          >
            {filteredOrders.length > 0 && filteredOrders.every((o) => selectedPalletOrderIds.includes(o.id))
              ? 'Deselect Visible'
              : `Select All Visible (${filteredOrders.length})`}
          </button>
          <span className="text-[var(--text-secondary)] tabular-nums">
            {selectedPalletOrderIds.length > 0
              ? `${selectedPalletOrderIds.length} work order${selectedPalletOrderIds.length === 1 ? '' : 's'} selected for pallet QR labels`
              : 'Select work orders below to download a combined pallet QR PDF'}
          </span>
        </div>
        {selectedPalletOrderIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPalletOrderIds([])}
              className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              Clear
            </button>
            <button
              type="button"
              data-testid="production-bulk-pdf-download-btn"
              disabled={bulkPdfDownloading}
              onClick={handleDirectBulkPalletPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-white font-semibold whitespace-nowrap disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{bulkPdfDownloading ? 'Generating PDF...' : `Download Bulk PDF (${selectedPalletOrderIds.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setPalletExportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-white font-semibold whitespace-nowrap"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Customize &amp; Export</span>
            </button>
          </div>
        )}
      </div>

      {/* Work Orders Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredOrders.map((order) => {
          const pct = calculateOrderCompletionPct(order);
          const payloadStr = buildQrPayloadString('production', order.qrCodeId, order.workOrderNo);
          const isPalletSelected = selectedPalletOrderIds.includes(order.id);
          return (
            <article
              key={order.id}
              className={`p-4 rounded-2xl border bg-[var(--surface-card)] space-y-3 text-xs transition-colors ${
                isPalletSelected ? 'border-[var(--brand-primary)]' : 'border-[var(--border-subtle)]'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  data-testid="production-qr-badge"
                  onClick={() => setLabelOrder(order)}
                  title="Open printable work-order QR traveler"
                  className="mm-qr-scan-badge shrink-0 cursor-pointer"
                >
                  <QrCodeDisplay value={payloadStr} size={64} className="block" />
                  <span className="mm-qr-laser-line" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={isPalletSelected}
                        onChange={() => togglePalletOrderSelection(order.id)}
                        aria-label={`Select ${order.workOrderNo} for bulk pallet QR export`}
                        className="shrink-0"
                      />
                      <span className="font-mono font-bold text-[var(--brand-interactive)] truncate">
                        {order.workOrderNo} · {order.qrCodeId}
                      </span>
                    </label>
                    <span className="px-2 py-0.5 rounded border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold shrink-0">
                      {order.stage}
                    </span>
                  </div>
                  <h2 className="text-sm font-display font-bold leading-snug">{order.componentName}</h2>
                  <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span>SKU: <span className="font-mono">{order.componentSku}</span></span>
                    <span>· Ref: <span className="font-mono">{order.quoteNumber}</span></span>
                    <span>· Due: {order.dueDate}</span>
                    {order.quoteNumber.startsWith('RD-') && (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('design-studio')}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-semibold cursor-pointer hover:bg-amber-500/20"
                      >
                        <DraftingCompass className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                        <span>{order.quoteNumber}</span>
                      </button>
                    )}
                    {(() => {
                      const linkedQc = qcRecords.filter(
                        (q) => q.workOrderId === order.id || q.workOrderNo === order.workOrderNo
                      );
                      if (linkedQc.length === 0) return null;
                      const hasFail = linkedQc.some((q) => q.result === 'fail' || q.result === 'ncr_open');
                      const allPass = linkedQc.every((q) => q.result === 'pass' || q.result === 'capa_closed');
                      const tone = hasFail
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : allPass
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300';
                      const label = hasFail
                        ? `QC NCR (${linkedQc.length})`
                        : allPass
                        ? `QC Pass (${linkedQc.length})`
                        : `QC Pending (${linkedQc.length})`;
                      return (
                        <button
                          type="button"
                          data-testid="production-wo-qc-chip"
                          onClick={() => onNavigate?.('quality')}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer hover:opacity-85 ${tone}`}
                        >
                          <CheckSquare className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)]">{order.workCenter}</span>
                  <span className="font-mono font-bold tabular-nums">
                    {order.completedQty} / {order.targetQty} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: pct >= 100 ? 'var(--brand-success)' : 'var(--brand-primary)',
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLabelOrder(order)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print Traveler QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchPdfOrder(order);
                      setBatchPdfOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium whitespace-nowrap shrink-0"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                    <span>Batch Stickers PDF</span>
                  </button>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('quality')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>QC Gate</span>
                    </button>
                  )}
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => openScanPanelForOrder(order)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-white font-semibold whitespace-nowrap shrink-0"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan / Advance Stage</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Recent Production Scan Feed */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-display font-bold">Recent Shop-Floor QR Station Logs</h2>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {scanEvents.length} logged event(s)
          </span>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {scanEvents.slice(0, 8).map((ev) => (
            <div key={ev.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-semibold flex items-center gap-2">
                  <span className="font-mono text-[var(--brand-interactive)]">{ev.qrCodeId}</span>
                  <span>{ev.actionSummary}</span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] font-mono">
                  {ev.previousState} → {ev.nextState}
                </div>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] text-right shrink-0">
                <div>{ev.actorName} · {ev.deviceInfo}</div>
                <div className="font-mono">{formatDateDDMMYYYY(ev.scannedAt)}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan Production Work-Order QR"
        soundEnabled={soundEnabled}
        onSoundEnabledChange={setSoundEnabled}
        quickPicks={orders.map((o) => ({
          label: `${o.workOrderNo} · ${o.componentSku}`,
          qrCodeId: o.qrCodeId,
          qrPayload: buildQrPayloadString('production', o.qrCodeId, o.workOrderNo),
        }))}
        onDetected={handleQrDetected}
      />

      <QrLabelModal
        open={Boolean(labelOrder)}
        onClose={() => setLabelOrder(null)}
        title={labelOrder?.componentName || ''}
        subtitle={`${labelOrder?.workOrderNo || ''} · ${labelOrder?.workCenter || ''}`}
        qrCodeId={labelOrder?.qrCodeId || ''}
        payloadValue={
          labelOrder
            ? buildQrPayloadString('production', labelOrder.qrCodeId, labelOrder.workOrderNo)
            : ''
        }
        metaRows={
          labelOrder
            ? [
                { label: 'Work Order', value: labelOrder.workOrderNo },
                { label: 'SKU', value: labelOrder.componentSku },
                { label: 'Stage', value: labelOrder.stage },
                { label: 'Progress', value: `${labelOrder.completedQty}/${labelOrder.targetQty}` },
              ]
            : []
        }
      />
      <BatchQrPdfModal
        open={batchPdfOpen}
        onClose={() => setBatchPdfOpen(false)}
        orders={orders}
        rackComponents={Array.isArray(data.rackComponents) ? data.rackComponents : []}
        initialOrder={batchPdfOrder}
      />
      <PalletQrBatchExportModal
        open={palletExportOpen}
        onClose={() => setPalletExportOpen(false)}
        orders={orders}
        initialSelectedIds={selectedPalletOrderIds}
      />
    </div>
  );
};
