import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Plus,
  QrCode,
  ScanLine,
  Search,
  ShoppingCart,
  Warehouse,
} from 'lucide-react';
import {
  Language,
  ModuleId,
  RackComponentCategory,
  RackComponentItem,
  RackInventoryStatus,
  ThemeMode,
} from '../core/types';
import { buildQrPayloadString, parseQrPayloadString } from '../core/qrInventory';
import { formatDateDDMMYYYY } from '../core/locale';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { QrCodeDisplay, QrLabelModal, QrScannerModal } from './QrCodeTools';
import { SupplierReliabilityPanel } from './SupplierReliabilityPanel';
import { AnimatedCounter } from './AnimatedCounter';

interface SupplyChainQrViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onOpenNotifications?: () => void;
  onNavigate?: (mod: ModuleId) => void;
}

const CATEGORIES: RackComponentCategory[] = [
  'Upright Frame',
  'Box Beam',
  'Step Beam',
  'Diagonal Brace',
  'Base Plate',
  'Wire Mesh Deck',
  'Guard Rail',
  'Mezzanine Decking',
];

const STATUS_LABELS: Record<RackInventoryStatus, { label: string; toneClass: string }> = {
  in_stock: {
    label: 'In Stock',
    toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  },
  low_stock: {
    label: 'Low Stock',
    toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
  },
  dispatched: {
    label: 'Dispatched',
    toneClass: 'text-[var(--brand-interactive)] bg-[var(--brand-tint)] border-[var(--brand-primary)]/40',
  },
  qc_hold: {
    label: 'QC Hold',
    toneClass: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
  },
  consumed: {
    label: 'Consumed',
    toneClass: 'text-[var(--text-secondary)] bg-[var(--surface-elevated)] border-[var(--border-subtle)]',
  },
};

export const SupplyChainQrView: React.FC<SupplyChainQrViewProps> = ({
  data,
  theme = 'light',
  onUpdated,
  onOpenNotifications,
  onNavigate,
}) => {
  const isReadOnly = data.roleCapabilities.isReadOnly;
  const components = Array.isArray(data.rackComponents) ? data.rackComponents : [];
  const scanEvents = useMemo(
    () => (Array.isArray(data.qrScanEvents) ? data.qrScanEvents : []).filter((e) => e.module === 'supply-chain'),
    [data.qrScanEvents]
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RackInventoryStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RackComponentCategory>('all');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelItem, setLabelItem] = useState<RackComponentItem | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Selected scanned item for real-time update
  const [activeScanTarget, setActiveScanTarget] = useState<RackComponentItem | null>(null);
  const [scanStatus, setScanStatus] = useState<RackInventoryStatus>('in_stock');
  const [scanQtyDelta, setScanQtyDelta] = useState<number>(0);
  const [scanBin, setScanBin] = useState<string>('');
  const [scanNote, setScanNote] = useState<string>('');

  // Create form state
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<RackComponentCategory>('Upright Frame');
  const [newZone, setNewZone] = useState('Gazipur Bay A');
  const [newBin, setNewBin] = useState('BAY-A-06-L1');
  const [newQty, setNewQty] = useState(50);
  const [newReorder, setNewReorder] = useState(20);
  const [newUnit, setNewUnit] = useState<'pcs' | 'sets' | 'kg'>('pcs');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredComponents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return components.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.sku.toLowerCase().includes(q) ||
        c.qrCodeId.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.binLocation.toLowerCase().includes(q) ||
        (c.linkedClientName || '').toLowerCase().includes(q) ||
        (c.linkedProductSlug || '').toLowerCase().includes(q)
      );
    });
  }, [components, search, statusFilter, categoryFilter]);

  const totalUnits = components.reduce((s, c) => s + c.stockQty, 0);
  const lowStockCount = components.filter((c) => c.status === 'low_stock' || c.stockQty <= c.reorderLevel).length;

  function openUpdatePanelForComponent(item: RackComponentItem) {
    setActiveScanTarget(item);
    setScanStatus(item.status);
    setScanQtyDelta(0);
    setScanBin(item.binLocation);
    setScanNote('');
    setFeedback(null);
  }

  function handleQrDetected(rawText: string) {
    setScannerOpen(false);
    const parsed = parseQrPayloadString(rawText);
    const key = (parsed.qrCodeId || parsed.skuHint || '').toUpperCase();
    const matched = components.find(
      (c) =>
        c.qrCodeId.toUpperCase() === key ||
        c.sku.toUpperCase() === key ||
        (parsed.skuHint && c.sku.toUpperCase() === parsed.skuHint)
    );
    if (!matched) {
      setFeedback({ type: 'err', text: `No rack component found matching scanned QR "${key}".` });
      return;
    }
    openUpdatePanelForComponent(matched);
    setFeedback({ type: 'ok', text: `Scanned ${matched.qrCodeId} (${matched.sku}) — ready to commit update.` });
  }

  async function handleCommitScanUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeScanTarget || isReadOnly) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await storageService.scanSupplyChainQr({
        qrPayload: buildQrPayloadString('supply-chain', activeScanTarget.qrCodeId, activeScanTarget.sku),
        nextStatus: scanStatus,
        qtyDelta: scanQtyDelta,
        nextBinLocation: scanBin,
        note: scanNote,
      });
      onUpdated(res.bootstrap);
      setActiveScanTarget(res.component);
      setScanQtyDelta(0);
      setScanNote('');
      setFeedback({
        type: 'ok',
        text: `Updated ${res.component.sku}: ${res.scanEvent.nextState}.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateComponent(e: React.FormEvent) {
    e.preventDefault();
    if (isReadOnly) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await storageService.saveRackComponent({
        sku: newSku,
        nameEn: newName,
        category: newCat,
        warehouseZone: newZone,
        binLocation: newBin,
        stockQty: newQty,
        reorderLevel: newReorder,
        unit: newUnit,
      });
      onUpdated(res.bootstrap);
      setNewSku('');
      setNewName('');
      setShowAddForm(false);
      setFeedback({
        type: 'ok',
        text: `Registered ${res.component.sku} with QR tag ${res.component.qrCodeId}.`,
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
            <Warehouse className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gazipur Store &amp; Dispatch Yard · Live QR Inventory</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] mt-0.5">
            Supply Chain &amp; Rack Component QR Control
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Generate printable QR rack tags and scan components with mobile devices to update stock, bin locations, and dispatch status in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-white font-semibold shadow-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            <span>Scan Component QR</span>
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-semibold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Register Rack Component</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              data-testid="scm-open-procurement-btn"
              onClick={() => onNavigate('procurement')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] hover:opacity-90 font-semibold cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
              <span>Order Material (PR)</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Tracked Rack SKUs</div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">
            <AnimatedCounter value={components.length} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">Total Physical Stock</div>
          <div className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
            <AnimatedCounter value={totalUnits} />
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)] flex items-center gap-1.5">
            <span>Low-Stock Alerts</span>
            {lowStockCount > 0 && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />}
          </div>
          <div className="flex items-end justify-between gap-2 mt-1">
            <div className="text-2xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
              <AnimatedCounter value={lowStockCount} />
            </div>
            {lowStockCount > 0 && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('procurement')}
                className="text-[11px] font-semibold text-[var(--brand-interactive)] hover:underline cursor-pointer"
              >
                Replenish →
              </button>
            )}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-[var(--text-secondary)]">QR Scan Updates</div>
          <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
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

      {/* Recharts Supplier Reliability & SLA Breakdown */}
      <SupplierReliabilityPanel
        data={data}
        theme={theme}
        onUpdated={onUpdated}
        onOpenNotifications={onOpenNotifications}
      />

      {/* Register Component Form */}
      {showAddForm && !isReadOnly && (
        <form
          onSubmit={handleCreateComponent}
          className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold">Register New Rack Component &amp; Auto-Generate QR</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[var(--text-secondary)] hover:underline"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Component SKU *</span>
              <input
                required
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                placeholder="e.g. MM-UPR-100X75"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[var(--text-secondary)]">Component Specification *</span>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Heavy Pallet Upright 100x75mm"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Category</span>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as RackComponentCategory)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Warehouse Zone</span>
              <input
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Bin Location</span>
              <input
                value={newBin}
                onChange={(e) => setNewBin(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Initial Stock &amp; Unit</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={newQty}
                  onChange={(e) => setNewQty(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value as 'pcs' | 'sets' | 'kg')}
                  className="px-2 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  <option value="pcs">pcs</option>
                  <option value="sets">sets</option>
                  <option value="kg">kg</option>
                </select>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Reorder Threshold</span>
              <input
                type="number"
                min={0}
                value={newReorder}
                onChange={(e) => setNewReorder(Number(e.target.value) || 0)}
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
              {submitting ? 'Saving...' : 'Save Component & Issue QR Tag'}
            </button>
          </div>
        </form>
      )}

      {/* Active Scanned Component Live Update Panel */}
      {activeScanTarget && (
        <form
          onSubmit={handleCommitScanUpdate}
          className="p-5 rounded-lg border-2 border-[var(--brand-primary)] bg-[var(--surface-card)] space-y-4 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <QrCodeDisplay
                value={buildQrPayloadString('supply-chain', activeScanTarget.qrCodeId, activeScanTarget.sku)}
                size={68}
              />
              <div>
                <div className="font-mono text-[11px] text-[var(--brand-interactive)]">
                  ACTIVE SCAN · {activeScanTarget.qrCodeId} · {activeScanTarget.sku}
                </div>
                <h2 className="text-sm font-display font-bold">{activeScanTarget.nameEn}</h2>
                <div className="text-[var(--text-secondary)]">
                  Current Stock: <strong className="font-mono">{activeScanTarget.stockQty} {activeScanTarget.unit}</strong> · Bin: <span className="font-mono">{activeScanTarget.binLocation}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveScanTarget(null)}
              className="text-[var(--text-secondary)] hover:underline self-start"
            >
              Close Scanner Panel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Inventory Status</span>
              <select
                aria-label="Scanned component inventory status"
                value={scanStatus}
                onChange={(e) => setScanStatus(e.target.value as RackInventoryStatus)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="dispatched">Dispatched to Site</option>
                <option value="qc_hold">QC Hold</option>
                <option value="consumed">Consumed in Production</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Qty Adjustment (+/- Delta)</span>
              <input
                type="number"
                value={scanQtyDelta}
                onChange={(e) => setScanQtyDelta(Number(e.target.value) || 0)}
                placeholder="e.g. -10 or +25"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Bin / Rack Bay Location</span>
              <input
                type="text"
                value={scanBin}
                onChange={(e) => setScanBin(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Scan Note</span>
              <input
                type="text"
                value={scanNote}
                onChange={(e) => setScanNote(e.target.value)}
                placeholder="Dispatch vehicle / QC reason"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[-10, +25].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setScanQtyDelta(delta)}
                  className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono hover:border-[var(--brand-primary)]"
                >
                  Quick {delta > 0 ? `+${delta}` : delta} {activeScanTarget.unit}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={submitting || isReadOnly}
              className="px-4 py-2 rounded-md text-white font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Syncing...' : 'Commit Real-Time Inventory Update'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            placeholder="Filter by SKU, QR ID, bin location, linked client, or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)]"
          />
        </div>
        <select
          aria-label="Filter components by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | RackComponentCategory)}
          className="px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)]"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Filter components by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | RackInventoryStatus)}
          className="px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)]"
        >
          <option value="all">All Statuses</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="dispatched">Dispatched</option>
          <option value="qc_hold">QC Hold</option>
          <option value="consumed">Consumed</option>
        </select>
      </div>

      {/* Rack Components Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredComponents.map((item) => {
          const payloadStr = buildQrPayloadString('supply-chain', item.qrCodeId, item.sku);
          const statusMeta = STATUS_LABELS[item.status];
          return (
            <article
              key={item.id}
              className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col justify-between gap-4 text-xs"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setLabelItem(item)}
                  title="Open printable QR tag"
                  className="shrink-0 group"
                >
                  <QrCodeDisplay value={payloadStr} size={64} />
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--brand-interactive)] truncate">
                      {item.qrCodeId}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusMeta.toneClass}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                  <h2 className="text-sm font-display font-bold leading-snug">{item.nameEn}</h2>
                  <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                    SKU: {item.sku}
                  </div>
                  {(item.linkedProductSlug || item.linkedClientName) && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[11px]">
                      {item.linkedProductSlug && (
                        <span className="font-mono text-[var(--brand-interactive)]">
                          Product: {item.linkedProductSlug}
                        </span>
                      )}
                      {item.linkedClientName && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Client: {item.linkedClientName}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Stock Qty</div>
                  <div className="font-mono font-bold tabular-nums text-sm">
                    {item.stockQty} <span className="text-[11px] font-normal">{item.unit}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Bin</div>
                  <div className="font-mono font-semibold truncate">{item.binLocation}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Heat Batch</div>
                  <div className="font-mono truncate">{item.heatBatchNumber}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLabelItem(item)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium"
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print QR Tag</span>
                </button>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => openUpdatePanelForComponent(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-white font-semibold"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    <Package className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan / Update</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Recent QR Scan Log */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-display font-bold">Recent Supply Chain QR Scans</h2>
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
        title="Scan Supply Chain Rack Component QR"
        quickPicks={components.map((c) => ({
          label: `${c.sku} (${c.binLocation})`,
          qrCodeId: c.qrCodeId,
          qrPayload: buildQrPayloadString('supply-chain', c.qrCodeId, c.sku),
        }))}
        onDetected={handleQrDetected}
      />

      <QrLabelModal
        open={Boolean(labelItem)}
        onClose={() => setLabelItem(null)}
        title={labelItem?.nameEn || ''}
        subtitle={`${labelItem?.category || ''} · ${labelItem?.warehouseZone || ''}`}
        qrCodeId={labelItem?.qrCodeId || ''}
        payloadValue={
          labelItem
            ? buildQrPayloadString('supply-chain', labelItem.qrCodeId, labelItem.sku)
            : ''
        }
        metaRows={
          labelItem
            ? [
                { label: 'SKU', value: labelItem.sku },
                { label: 'Bin', value: labelItem.binLocation },
                { label: 'Stock', value: `${labelItem.stockQty} ${labelItem.unit}` },
                { label: 'Batch', value: labelItem.heatBatchNumber },
              ]
            : []
        }
      />
    </div>
  );
};
