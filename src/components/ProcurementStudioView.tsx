import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  CheckSquare,
  Copy,
  DraftingCompass,
  ExternalLink,
  Factory,
  FileDown,
  Globe,
  Loader2,
  Package,
  Paperclip,
  Plus,
  Receipt,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';
import {
  PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT,
  buildDefaultVendorRfqFormConfig,
  canApproveProcurementMd,
  canManageProcurement,
  estimateBenchmarkTotalForItems,
  evaluateThreeWayMatch,
  scoreRfqVendorQuotes,
} from '../core/procurement';
import type {
  Language,
  MarketBenchmarkRate,
  ModuleId,
  PurchaseOrder,
  PurchaseRequisition,
  VendorMaterialCategory,
  VendorRfqDocRequirement,
  VendorRfqFieldType,
  VendorRfqFormConfig,
  VendorRfqFormField,
} from '../core/types';
import { exportPurchaseOrderPdf } from '../lib/purchaseOrderPdf';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

type ProcTab = 'requisitions' | 'rfqs' | 'pos' | 'grns' | 'market_match' | 'web_portal';

interface ProcurementStudioViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdate: (payload: ErpBootstrapPayload) => void;
  onNavigate?: (mod: ModuleId) => void;
  initialDesignJobId?: string | null;
  onClearInitialDesignJob?: () => void;
}

function fmtBdt(value: number): string {
  return `৳${Math.round(value || 0).toLocaleString('en-US')}`;
}

export const ProcurementStudioView: React.FC<ProcurementStudioViewProps> = ({
  data,
  language,
  onUpdate,
  onNavigate,
  initialDesignJobId,
  onClearInitialDesignJob,
}) => {
  const bn = language === 'bn';
  const canManage = canManageProcurement(data.viewer);
  const isMd = canApproveProcurementMd(data.viewer);

  const benchmarks = Array.isArray(data.marketBenchmarks) ? data.marketBenchmarks : [];
  const requisitions = Array.isArray(data.purchaseRequisitions) ? data.purchaseRequisitions : [];
  const rfqs = Array.isArray(data.procurementRfqs) ? data.procurementRfqs : [];
  const pos = Array.isArray(data.purchaseOrders) ? data.purchaseOrders : [];
  const grns = Array.isArray(data.goodsReceipts) ? data.goodsReceipts : [];
  const invoices = Array.isArray(data.vendorInvoices) ? data.vendorInvoices : [];
  const vendors = Array.isArray(data.vendorReliabilities) ? data.vendorReliabilities : [];
  const designJobs = Array.isArray(data.rackDesignJobs) ? data.rackDesignJobs : [];

  const [tab, setTab] = useState<ProcTab>('rfqs');
  const [selectedRfqId, setSelectedRfqId] = useState<string>(rfqs[0]?.id || '');
  const [selectedPoId, setSelectedPoId] = useState<string>(pos[0]?.id || '');
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Modals
  const [showPrModal, setShowPrModal] = useState(false);
  const [prMode, setPrMode] = useState<'design' | 'manual'>('design');
  const [prDesignJobId, setPrDesignJobId] = useState(designJobs[0]?.id || '');
  const [prTitle, setPrTitle] = useState('');
  const [prPriority, setPrPriority] = useState<'normal' | 'high' | 'urgent'>('high');
  const [prSku, setPrSku] = useState('MM-COIL-25MM');
  const [prItemName, setPrItemName] = useState('S235JR Hot-Rolled Steel Coil');
  const [prQty, setPrQty] = useState('2500');
  const [prUnit, setPrUnit] = useState<'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm'>('kg');
  const [prRate, setPrRate] = useState('126');

  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [qVendorId, setQVendorId] = useState(vendors[0]?.id || '');
  const [qVendorName, setQVendorName] = useState('');
  const [qSubtotal, setQSubtotal] = useState('');
  const [qFreight, setQFreight] = useState('0');
  const [qFreightInc, setQFreightInc] = useState(true);
  const [qLeadDays, setQLeadDays] = useState('10');
  const [qCreditDays, setQCreditDays] = useState('30');
  const [qRef, setQRef] = useState('');
  const [qNotes, setQNotes] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [mdNote, setMdNote] = useState('');

  const [grnPo, setGrnPo] = useState<PurchaseOrder | null>(null);
  const [grnChallan, setGrnChallan] = useState('');
  const [grnBatch, setGrnBatch] = useState('');
  const [grnQtyMap, setGrnQtyMap] = useState<Record<string, { rec: number; rej: number; bin: string }>>({});

  const [invPo, setInvPo] = useState<PurchaseOrder | null>(null);
  const [invNo, setInvNo] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invPaid, setInvPaid] = useState('0');
  const [portalDraft, setPortalDraft] = useState<VendorRfqFormConfig>(
    () => data.vendorRfqFormConfig || buildDefaultVendorRfqFormConfig()
  );
  const [newFieldLabelEn, setNewFieldLabelEn] = useState('');
  const [newFieldLabelBn, setNewFieldLabelBn] = useState('');
  const [newFieldType, setNewFieldType] = useState<VendorRfqFieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldReq, setNewFieldReq] = useState(false);
  const [newDocLabelEn, setNewDocLabelEn] = useState('');
  const [newDocLabelBn, setNewDocLabelBn] = useState('');
  const [newDocDesc, setNewDocDesc] = useState('');
  const [newDocReq, setNewDocReq] = useState(true);
  const [tenderNoteDraft, setTenderNoteDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (data.vendorRfqFormConfig) {
      setPortalDraft(data.vendorRfqFormConfig);
    }
  }, [data.vendorRfqFormConfig]);

  async function handleSavePortalConfig() {
    setBusy('portal-cfg');
    try {
      const res = await storageService.updateVendorRfqPortalConfig(portalDraft);
      onUpdate(res.bootstrap);
      setToast({
        kind: 'ok',
        text: bn
          ? 'পাবলিক ভেন্ডর RFQ ফর্ম ও ডকুমেন্ট তালিকা ওয়েবসাইটে আপডেট হয়েছে।'
          : 'Public Vendor RFQ Portal form & document checklist released live.',
      });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message || 'Could not save portal configuration.' });
    } finally {
      setBusy(null);
    }
  }

  async function handleTogglePublishRfq(rfqId: string, nextPublish: boolean, currentNote?: string | null) {
    setBusy(`pub-${rfqId}`);
    try {
      const noteToUse = tenderNoteDraft[rfqId] !== undefined ? tenderNoteDraft[rfqId] : (currentNote || '');
      const res = await storageService.publishProcurementRfqToWebsite(rfqId, {
        publishToWebsite: nextPublish,
        publicTenderNote: noteToUse,
      });
      onUpdate(res.bootstrap);
      setToast({
        kind: 'ok',
        text: nextPublish
          ? `${res.rfq.rfqCode} published live at /vendor-rfq/${res.rfq.rfqCode}`
          : `${res.rfq.rfqCode} removed from public Vendor RFQ portal.`,
      });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message || 'Could not update publish status.' });
    } finally {
      setBusy(null);
    }
  }

  async function handleDownloadQuoteAttachment(rfqId: string, storedFilename: string, originalName: string) {
    try {
      await storageService.downloadProcurementAttachment(rfqId, storedFilename, originalName);
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message || 'Download failed.' });
    }
  }
  const [invRef, setInvRef] = useState('');

  const [bmForm, setBmForm] = useState({
    skuPrefix: '',
    itemName: '',
    category: 'Steel Coil & Sections' as VendorMaterialCategory,
    unit: 'kg' as MarketBenchmarkRate['unit'],
    min: '',
    avg: '',
    max: '',
    note: '',
  });

  useEffect(() => {
    if (!initialDesignJobId) return;
    setTab('requisitions');
    setPrMode('design');
    setPrDesignJobId(initialDesignJobId);
    setShowPrModal(true);
    onClearInitialDesignJob?.();
  }, [initialDesignJobId, onClearInitialDesignJob]);

  const activeRfq = useMemo(
    () => rfqs.find((r) => r.id === selectedRfqId) || rfqs[0] || null,
    [rfqs, selectedRfqId]
  );

  const rfqScores = useMemo(
    () => (activeRfq ? scoreRfqVendorQuotes(activeRfq, vendors, benchmarks) : []),
    [activeRfq, vendors, benchmarks]
  );

  const rfqBenchmarkTotal = useMemo(
    () =>
      activeRfq
        ? Math.round(estimateBenchmarkTotalForItems(activeRfq.items, benchmarks) * 1.15)
        : 0,
    [activeRfq, benchmarks]
  );

  const activePo = useMemo(
    () => pos.find((p) => p.id === selectedPoId) || pos[0] || null,
    [pos, selectedPoId]
  );

  const kpis = useMemo(() => {
    const pendingMd =
      pos.filter((p) => p.status === 'pending_md_approval').length +
      requisitions.filter((p) => p.status === 'pending_md_approval').length;
    const totalCommitted = pos
      .filter((p) => !['rejected', 'cancelled'].includes(p.status))
      .reduce((s, p) => s + p.grandTotalBdt, 0);
    const totalSavings = pos
      .filter((p) => !['rejected', 'cancelled'].includes(p.status))
      .reduce((s, p) => s + p.savingsVsMarketBdt, 0);
    const outstandingPayable = invoices.reduce(
      (s, i) => s + Math.max(0, i.invoiceAmountBdt - i.paidAmountBdt),
      0
    );
    return {
      openPrs: requisitions.filter((p) => !['closed', 'rejected', 'received'].includes(p.status)).length,
      openRfqs: rfqs.filter((r) => r.status === 'open' || r.status === 'evaluated').length,
      pendingMd,
      totalCommitted,
      totalSavings,
      outstandingPayable,
    };
  }, [requisitions, rfqs, pos, invoices]);

  function openGrnModalFor(po: PurchaseOrder) {
    setGrnPo(po);
    setGrnChallan(`CH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`);
    setGrnBatch(`HB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`);
    const map: Record<string, { rec: number; rej: number; bin: string }> = {};
    po.items.forEach((it) => {
      const rem = Math.max(0, it.orderedQty - it.receivedQty);
      map[it.sku] = { rec: rem > 0 ? rem : it.orderedQty, rej: 0, bin: 'RM-BAY-A1' };
    });
    setGrnQtyMap(map);
  }

  function openInvoiceModalFor(po: PurchaseOrder) {
    setInvPo(po);
    setInvNo(`INV-${po.vendorCode.slice(-4)}-${Math.floor(100 + Math.random() * 899)}`);
    setInvAmount(String(po.grandTotalBdt));
    setInvPaid('0');
    setInvRef('');
  }

  async function handleCreatePr(e: React.FormEvent) {
    e.preventDefault();
    setBusy('pr');
    setToast(null);
    try {
      const res =
        prMode === 'design'
          ? await storageService.createPurchaseRequisition({
              designJobId: prDesignJobId,
              title: prTitle.trim() || undefined,
              priority: prPriority,
            })
          : await storageService.createPurchaseRequisition({
              sourceType: 'manual',
              title: prTitle.trim() || `Manual Requisition — ${prItemName}`,
              priority: prPriority,
              items: [
                {
                  sku: prSku,
                  name: prItemName,
                  unit: prUnit,
                  requiredQty: Number(prQty) || 100,
                  estimatedMarketRateBdt: Number(prRate) || 120,
                },
              ],
            });
      onUpdate(res.bootstrap);
      setShowPrModal(false);
      setPrTitle('');
      setTab('requisitions');
      setToast({
        kind: 'ok',
        text: bn
          ? `${res.requisition.prCode} তৈরি হয়েছে (${res.requisition.requiresMdApproval ? 'MD অনুমোদনের অপেক্ষায়' : 'RFQ-এর জন্য প্রস্তুত'})।`
          : `Created ${res.requisition.prCode} (${res.requisition.requiresMdApproval ? 'pending MD approval' : 'ready for RFQ'}).`,
      });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleOpenRfq(pr: PurchaseRequisition) {
    setBusy(`rfq-${pr.id}`);
    setToast(null);
    try {
      const res = await storageService.openProcurementRfq(pr.id);
      onUpdate(res.bootstrap);
      setSelectedRfqId(res.rfq.id);
      setTab('rfqs');
      setToast({ kind: 'ok', text: `Opened ${res.rfq.rfqCode} for vendor quotes.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleAddQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRfq) return;
    setBusy('quote');
    setToast(null);
    try {
      const res = await storageService.submitRfqVendorQuote(activeRfq.id, {
        vendorId: qVendorId || undefined,
        vendorName: qVendorName.trim() || undefined,
        quotedSubtotalBdt: Number(qSubtotal) || undefined,
        freightBdt: Number(qFreight) || 0,
        freightIncluded: qFreightInc,
        leadTimeDays: Number(qLeadDays) || 10,
        creditDays: Number(qCreditDays) || 0,
        quotationRef: qRef.trim() || undefined,
        notes: qNotes.trim() || undefined,
      });
      onUpdate(res.bootstrap);
      setShowQuoteModal(false);
      setQVendorName('');
      setQSubtotal('');
      setQRef('');
      setQNotes('');
      setToast({ kind: 'ok', text: `Quote added and ranked against live market benchmark.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleRunAiAdvisor() {
    if (!activeRfq) return;
    setBusy('ai-advisor');
    setToast(null);
    try {
      const res = await storageService.runRfqAiMarketAdvisor(activeRfq.id);
      onUpdate(res.bootstrap);
      setToast({ kind: 'ok', text: `AI Market Comparison updated using ${res.advice.model}.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleAwardPo(quoteId: string, isRecommended: boolean) {
    if (!activeRfq) return;
    setBusy(`award-${quoteId}`);
    setToast(null);
    try {
      const res = await storageService.awardRfqToPo(activeRfq.id, {
        quoteId,
        overrideReason: isRecommended ? undefined : overrideReason.trim(),
      });
      onUpdate(res.bootstrap);
      setSelectedPoId(res.po.id);
      setOverrideReason('');
      setTab('pos');
      setToast({
        kind: 'ok',
        text: res.po.requiresMdApproval
          ? `${res.po.poCode} created — routed to MD Sir for approval.`
          : `${res.po.poCode} created and ready to issue to ${res.po.vendorName}.`,
      });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handlePoMdDecision(poId: string, decision: 'approve' | 'return' | 'reject') {
    setBusy(`md-${poId}`);
    setToast(null);
    try {
      const res = await storageService.submitPoMdDecision(poId, { decision, note: mdNote.trim() });
      onUpdate(res.bootstrap);
      setMdNote('');
      setToast({ kind: 'ok', text: `MD ${decision} recorded for ${res.po.poCode}.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleCommitGrn(e: React.FormEvent) {
    e.preventDefault();
    if (!grnPo) return;
    setBusy('grn');
    setToast(null);
    try {
      const lines = grnPo.items.map((it) => {
        const row = grnQtyMap[it.sku] || { rec: it.orderedQty, rej: 0, bin: 'RM-BAY-A1' };
        return {
          sku: it.sku,
          receivedQty: row.rec,
          rejectedQty: row.rej,
          binLocation: row.bin,
          warehouseZone: 'Gazipur Raw Store',
        };
      });
      const res = await storageService.recordGoodsReceipt(grnPo.id, {
        challanNo: grnChallan,
        heatBatchNumber: grnBatch,
        lines,
      });
      onUpdate(res.bootstrap);
      setGrnPo(null);
      setTab('grns');
      setToast({
        kind: 'ok',
        text: `${res.grn.grnCode} logged! Store stock updated & Incoming QC ${res.qcInspection.inspectionNo} auto-created.`,
      });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!invPo) return;
    setBusy('inv');
    setToast(null);
    try {
      const res = await storageService.recordVendorInvoice(invPo.id, {
        invoiceNo: invNo,
        invoiceAmountBdt: Number(invAmount) || invPo.grandTotalBdt,
        paidAmountBdt: Number(invPaid) || 0,
        paymentReference: invRef.trim() || undefined,
      });
      onUpdate(res.bootstrap);
      setInvPo(null);
      setTab('market_match');
      setToast({ kind: 'ok', text: `Invoice ${res.invoice.invoiceNo} saved and reconciled.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveBenchmark(e: React.FormEvent) {
    e.preventDefault();
    setBusy('bm');
    setToast(null);
    try {
      const res = await storageService.saveMarketBenchmark({
        skuPrefix: bmForm.skuPrefix,
        itemName: bmForm.itemName,
        category: bmForm.category,
        unit: bmForm.unit,
        marketMinBdt: Number(bmForm.min),
        marketAvgBdt: Number(bmForm.avg),
        marketMaxBdt: Number(bmForm.max),
        sourceNote: bmForm.note || undefined,
      });
      onUpdate(res.bootstrap);
      setBmForm({
        skuPrefix: '',
        itemName: '',
        category: 'Steel Coil & Sections',
        unit: 'kg',
        min: '',
        avg: '',
        max: '',
        note: '',
      });
      setToast({ kind: 'ok', text: `Market benchmark ${res.benchmark.skuPrefix} updated.` });
    } catch (err) {
      setToast({ kind: 'err', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[var(--brand-interactive)] uppercase tracking-wide">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>{bn ? 'PR → RFQ → AI দর তুলনা → PO (MD) → GRN → QC' : 'PR → RFQ → AI Market Match → PO (MD Gate) → GRN → QC'}</span>
          </div>
          <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] tracking-tight">
            {bn ? 'প্রকিউরমেন্ট ও ভেন্ডর' : 'Procurement & Vendor'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
            {bn
              ? `ডিজাইন ও রিলিজের BOM ঘাটতি থেকে কাঁচামাল ক্রয়, বাজার দর তুলনা, ৳${PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT.toLocaleString('en-US')}-এর উপরে MD অনুমোদন, অটো স্টক আপডেট, Incoming QC ও ৩-ওয়ে বিল ম্যাচিং।`
              : `Raw material purchasing from Design & Release BOM shortfalls, market benchmark scoring, MD approval above ৳${PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT.toLocaleString('en-US')}, auto store GRN, Incoming QC gates, and 3-way invoice matching.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('supply-chain')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-medium cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-[var(--brand-interactive)]" />
              <span>{bn ? 'স্টোর ইনভেন্টরি' : 'Store QR'}</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('quality')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-medium cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{bn ? 'Incoming QC' : 'Incoming QC'}</span>
            </button>
          )}
          {canManage && (
            <button
              type="button"
              data-testid="proc-new-pr-btn"
              onClick={() => setShowPrModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{bn ? 'নতুন PR / BOM ঘাটতি' : 'New PR / From Design Job'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {toast && (
        <div
          role={toast.kind === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg border text-xs ${
            toast.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {
            label: bn ? 'চলমান PR' : 'Open PRs',
            node: <AnimatedCounter value={kpis.openPrs} />,
            tone: 'text-[var(--text-primary)]',
          },
          {
            label: bn ? 'RFQ / বিড' : 'Active RFQs',
            node: <AnimatedCounter value={kpis.openRfqs} />,
            tone: 'text-[var(--brand-interactive)]',
          },
          {
            label: bn ? 'MD অনুমোদনের অপেক্ষায়' : 'Pending MD Gate',
            node: <AnimatedCounter value={kpis.pendingMd} />,
            tone: kpis.pendingMd > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: bn ? 'কমিটেড PO' : 'Committed POs',
            node: <AnimatedCounter value={kpis.totalCommitted} format={(n) => fmtBdt(Math.round(n))} />,
            tone: 'text-[var(--text-primary)]',
          },
          {
            label: bn ? 'বাজার দরের সাশ্রয়' : 'Savings vs Market',
            node: (
              <AnimatedCounter
                value={kpis.totalSavings}
                format={(n) => `${kpis.totalSavings >= 0 ? '+' : ''}${fmtBdt(Math.round(n))}`}
              />
            ),
            tone: kpis.totalSavings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
          },
          {
            label: bn ? 'বকেয়া ভেন্ডর বিল' : 'Vendor Payables',
            node: <AnimatedCounter value={kpis.outstandingPayable} format={(n) => fmtBdt(Math.round(n))} />,
            tone: 'text-rose-600 dark:text-rose-400',
          },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-3"
          >
            <div className="text-[11px] text-[var(--text-secondary)] truncate">{k.label}</div>
            <div className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${k.tone}`}>{k.node}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: 'requisitions', label: bn ? `১. রিকুইজিশন (${requisitions.length})` : `1. Requisitions (${requisitions.length})`, icon: DraftingCompass },
            { id: 'rfqs', label: bn ? `২. RFQ ও AI ভেন্ডর (${rfqs.length})` : `2. RFQ & AI Market (${rfqs.length})`, icon: Scale },
            { id: 'pos', label: bn ? `৩. PO ও MD অনুমোদন (${pos.length})` : `3. POs & MD Gate (${pos.length})`, icon: ShieldCheck },
            { id: 'grns', label: bn ? `৪. GRN ও QC সিঙ্ক (${grns.length})` : `4. GRN & QC Sync (${grns.length})`, icon: Truck },
            { id: 'market_match', label: bn ? '৫. বাজার দর ও ৩-ওয়ে ম্যাচ' : '5. Market Rates & 3-Way Match', icon: Receipt },
            {
              id: 'web_portal',
              label: bn
                ? `৬. ওয়েবসাইট RFQ পোর্টাল (${rfqs.filter((r) => r.publishToWebsite).length})`
                : `6. Website RFQ Portal (${rfqs.filter((r) => r.publishToWebsite).length})`,
              icon: Globe,
            },
          ] as const
        ).map((tItem) => {
          const Icon = tItem.icon;
          const active = tab === tItem.id;
          return (
            <button
              key={tItem.id}
              type="button"
              data-testid={`proc-tab-${tItem.id}`}
              onClick={() => setTab(tItem.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                active
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tItem.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PURCHASE REQUISITIONS */}
      {tab === 'requisitions' && (
        <div className="space-y-3">
          {requisitions.map((pr) => (
            <article
              key={pr.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[var(--brand-interactive)]">{pr.prCode}</span>
                    {pr.designJobCode && (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('design-studio')}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-semibold cursor-pointer"
                      >
                        <DraftingCompass className="w-2.5 h-2.5" />
                        <span>{pr.designJobCode}</span>
                      </button>
                    )}
                    <span className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono uppercase text-[10px] font-semibold">
                      {pr.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h3 className="text-sm font-display font-bold">{pr.title}</h3>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Est. Market Total: <strong className="font-mono text-[var(--text-primary)]">{fmtBdt(pr.estimatedTotalBdt)}</strong> · Required By: <span className="font-mono">{pr.requiredByDate}</span> · By: {pr.requestedByName}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {pr.status === 'pending_md_approval' && isMd && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={async () => {
                          setBusy(`pr-md-${pr.id}`);
                          try {
                            const res = await storageService.submitPrMdDecision(pr.id, { decision: 'approve' });
                            onUpdate(res.bootstrap);
                            setToast({ kind: 'ok', text: `MD approved ${pr.prCode}.` });
                          } catch (err) {
                            setToast({ kind: 'err', text: (err as Error).message });
                          } finally {
                            setBusy(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        MD Approve PR
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={async () => {
                          setBusy(`pr-md-${pr.id}`);
                          try {
                            const res = await storageService.submitPrMdDecision(pr.id, { decision: 'reject' });
                            onUpdate(res.bootstrap);
                            setToast({ kind: 'ok', text: `MD rejected ${pr.prCode}.` });
                          } catch (err) {
                            setToast({ kind: 'err', text: (err as Error).message });
                          } finally {
                            setBusy(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {canManage && pr.status === 'approved' && !pr.linkedRfqId && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => handleOpenRfq(pr)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>Open RFQ &amp; Compare Vendors</span>
                    </button>
                  )}
                  {pr.linkedRfqId && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRfqId(pr.linkedRfqId!);
                        setTab('rfqs');
                      }}
                      className="inline-flex items-center gap-1 text-[var(--brand-interactive)] font-semibold hover:underline cursor-pointer"
                    >
                      <span>View RFQ</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border-t border-[var(--border-subtle)] pt-2">
                <table className="w-full text-left text-[11px]">
                  <thead className="text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-1 pr-3">SKU</th>
                      <th className="py-1 pr-3">Material</th>
                      <th className="py-1 pr-3 text-right">Required</th>
                      <th className="py-1 pr-3 text-right">In Stock</th>
                      <th className="py-1 pr-3 text-right">Shortfall</th>
                      <th className="py-1 pr-3 text-right">Market Rate</th>
                      <th className="py-1 text-right">Est. Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]/60 font-mono">
                    {pr.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-1.5 pr-3 font-semibold">{it.sku}</td>
                        <td className="py-1.5 pr-3 font-sans">{it.name}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{it.requiredQty} {it.unit}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-500">{it.inStockQty}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums font-bold text-amber-600 dark:text-amber-400">
                          {it.shortfallQty > 0 ? it.shortfallQty : it.requiredQty} {it.unit}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{fmtBdt(it.estimatedMarketRateBdt)}</td>
                        <td className="py-1.5 text-right tabular-nums font-semibold">{fmtBdt(it.estimatedTotalBdt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* TAB 2: RFQ & AI VENDOR MARKET COMPARISON */}
      {tab === 'rfqs' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* RFQ Selector */}
          <div className="xl:col-span-3 space-y-2">
            {rfqs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRfqId(r.id)}
                className={`w-full text-left p-3 rounded-lg border text-xs space-y-1 cursor-pointer transition-colors ${
                  activeRfq?.id === r.id
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono font-bold">
                  <span className="text-[var(--brand-interactive)]">{r.rfqCode}</span>
                  <span className="text-[10px] uppercase text-[var(--text-secondary)]">{r.status}</span>
                </div>
                <div className="font-semibold line-clamp-2">{r.title}</div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                  {r.quotes.length} bid(s) · PR: {r.prCode}
                </div>
              </button>
            ))}
          </div>

          {/* Active RFQ Comparison Matrix */}
          <div className="xl:col-span-9 space-y-4">
            {activeRfq ? (
              <>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className="font-bold text-[var(--brand-interactive)]">{activeRfq.rfqCode}</span>
                      <span className="text-[var(--text-secondary)]">· PR: {activeRfq.prCode}</span>
                      <span className="text-[var(--text-secondary)]">· Market Benchmark (incl. VAT): <strong className="text-[var(--text-primary)]">{fmtBdt(rfqBenchmarkTotal)}</strong></span>
                    </div>
                    <h2 className="text-base font-display font-bold mt-1">{activeRfq.title}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canManage && activeRfq.status !== 'awarded' && (
                      <button
                        type="button"
                        disabled={busy === `pub-${activeRfq.id}`}
                        onClick={() =>
                          handleTogglePublishRfq(
                            activeRfq.id,
                            !activeRfq.publishToWebsite,
                            activeRfq.publicTenderNote
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                          activeRfq.publishToWebsite
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>
                          {activeRfq.publishToWebsite
                            ? bn
                              ? 'ওয়েবসাইটে লাইভ'
                              : 'Live on Website'
                            : bn
                            ? 'ওয়েবসাইটে প্রকাশ করুন'
                            : 'Publish to Website'}
                        </span>
                      </button>
                    )}
                    {canManage && activeRfq.status !== 'awarded' && (
                      <button
                        type="button"
                        data-testid="proc-add-quote-btn"
                        onClick={() => setShowQuoteModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{bn ? 'ভেন্ডর কোট যোগ করুন' : 'Add Vendor Quote'}</span>
                      </button>
                    )}
                    {canManage && activeRfq.quotes.length > 0 && (
                      <button
                        type="button"
                        data-testid="proc-ai-advisor-btn"
                        disabled={busy === 'ai-advisor'}
                        onClick={handleRunAiAdvisor}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {busy === 'ai-advisor' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{bn ? 'AI বাজার দর বিশ্লেষণ' : 'AI Market Advisor'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live AI Market Advice Panel (if run) */}
                {activeRfq.aiMarketAdvice && (
                  <div
                    data-testid="proc-ai-advice-panel"
                    className="rounded-xl border border-[var(--brand-interactive)]/40 bg-[var(--brand-tint)] p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 font-display font-bold text-[var(--brand-interactive)]">
                        <Sparkles className="w-4 h-4" />
                        <span>{bn ? 'AI মার্কেট ইন্টেলিজেন্স পরামর্শ' : 'Live AI Market & Partner Recommendation'}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                        {activeRfq.aiMarketAdvice.model}
                      </span>
                    </div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      Recommended Partner: <span className="text-emerald-700 dark:text-emerald-300">{activeRfq.aiMarketAdvice.recommendedVendorName}</span>
                    </div>
                    <p className="text-[var(--text-primary)]/90 leading-relaxed">{activeRfq.aiMarketAdvice.summary}</p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                      <div className="rounded bg-[var(--surface-card)]/80 border border-[var(--border-subtle)] p-2.5">
                        <div className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase">Market Trend</div>
                        <div className="mt-0.5 leading-snug">{activeRfq.aiMarketAdvice.marketTrendNote}</div>
                      </div>
                      <div className="rounded bg-[var(--surface-card)]/80 border border-[var(--border-subtle)] p-2.5">
                        <div className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase">Negotiation Target</div>
                        <div className="mt-0.5 leading-snug">{activeRfq.aiMarketAdvice.negotiationTargetNote}</div>
                      </div>
                      <div className="rounded bg-[var(--surface-card)]/80 border border-[var(--border-subtle)] p-2.5">
                        <div className="text-[10px] font-semibold text-[var(--text-secondary)] uppercase">Risk Note</div>
                        <div className="mt-0.5 leading-snug">{activeRfq.aiMarketAdvice.riskAssessment}</div>
                      </div>
                    </div>
                    {activeRfq.aiMarketAdvice.sources.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {activeRfq.aiMarketAdvice.sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[10.5px] text-[var(--brand-interactive)] hover:underline"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>{src.title || src.url.slice(0, 38)}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Override Justification input when non-recommended vendor might be awarded */}
                {canManage && activeRfq.status !== 'awarded' && rfqScores.length > 1 && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                    <span className="text-[var(--text-secondary)] shrink-0">
                      {bn ? 'ওভাররাইড কারণ (টপ স্কোর ছাড়া অন্য ভেন্ডর হলে):' : 'Override reason (only if choosing non-#1 vendor):'}
                    </span>
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="e.g., Urgent local stock availability or MD partner directive..."
                      className="flex-1 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                  </div>
                )}

                {/* Deterministic Weighted Vendor Comparison Cards */}
                <div className="space-y-3" data-testid="proc-vendor-score-list">
                  {rfqScores.map((s) => {
                    const q = activeRfq.quotes.find((x) => x.id === s.quoteId)!;
                    const isBelow = s.marketPosition === 'below_market';
                    const isAbove = s.marketPosition === 'above_market';
                    return (
                      <div
                        key={q.id}
                        className={`rounded-xl border p-4 space-y-3 text-xs ${
                          s.recommended
                            ? 'border-emerald-500/60 bg-emerald-500/5'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-sm">#{s.rank} {q.vendorName}</span>
                              {s.recommended && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold">
                                  <Award className="w-3 h-3" />
                                  <span>{bn ? 'সেরা সুপারিশ' : 'RECOMMENDED PARTNER'}</span>
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                                  isBelow
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : isAbove
                                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                    : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {isBelow ? <TrendingDown className="w-3 h-3" /> : isAbove ? <TrendingUp className="w-3 h-3" /> : null}
                                <span>
                                  {s.marketVariancePct > 0 ? `+${s.marketVariancePct}%` : `${s.marketVariancePct}%`} vs market
                                </span>
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)]">
                              Ref: <span className="font-mono">{q.quotationRef}</span> · Lead: <strong className="font-mono">{q.leadTimeDays}d</strong> · Credit: <strong className="font-mono">{q.creditDays}d</strong> · Freight: {q.freightIncluded ? 'Included' : fmtBdt(q.freightBdt)} · {q.paymentTerms}
                              {q.submittedVia === 'public_website' && (
                                <span className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-mono text-[10px]">
                                  <Globe className="w-2.5 h-2.5" />
                                  <span>WEB BID {q.trackingRef ? `· ${q.trackingRef}` : ''}</span>
                                </span>
                              )}
                            </div>
                            {Array.isArray(q.attachments) && q.attachments.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {q.attachments.map((att) => (
                                  <button
                                    key={att.id}
                                    type="button"
                                    onClick={() =>
                                      handleDownloadQuoteAttachment(activeRfq.id, att.storedFilename, att.originalName)
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--brand-tint)] text-[10.5px] font-mono text-[var(--brand-interactive)] cursor-pointer"
                                    title={att.docLabel}
                                  >
                                    <Paperclip className="w-2.5 h-2.5 shrink-0" />
                                    <span className="max-w-[160px] truncate">{att.originalName}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[10px] text-[var(--text-secondary)]">COMPOSITE SCORE</div>
                            <div className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
                              {s.totalScore}<span className="text-xs text-[var(--text-secondary)]">/100</span>
                            </div>
                            <div className="text-sm font-mono font-bold tabular-nums text-[var(--text-primary)]">
                              {fmtBdt(q.grandTotalBdt)}
                            </div>
                          </div>
                        </div>

                        {/* Sub-score bars */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[10.5px]">
                          {[
                            { label: 'Price (40%)', val: s.priceScore },
                            { label: 'On-Time (25%)', val: s.reliabilityScore },
                            { label: 'Quality (15%)', val: s.qualityScore },
                            { label: 'Speed (10%)', val: s.leadTimeScore },
                            { label: 'Terms (10%)', val: s.creditScore },
                          ].map((sub) => (
                            <div key={sub.label} className="rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-2 py-1.5">
                              <div className="flex justify-between text-[var(--text-secondary)]">
                                <span>{sub.label}</span>
                                <span className="font-bold text-[var(--text-primary)]">{sub.val}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 mt-1 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--brand-interactive)]"
                                  style={{ width: `${Math.min(100, Math.max(0, sub.val))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className={s.savingsVsMarketBdt >= 0 ? 'text-emerald-700 dark:text-emerald-400 font-semibold font-mono' : 'text-rose-700 dark:text-rose-400 font-semibold font-mono'}>
                              {s.savingsVsMarketBdt >= 0
                                ? `Saves ${fmtBdt(s.savingsVsMarketBdt)} vs market`
                                : `${fmtBdt(Math.abs(s.savingsVsMarketBdt))} above market`}
                            </span>
                            {s.riskFlags.map((flag) => (
                              <span
                                key={flag}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px]"
                              >
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>{flag}</span>
                              </span>
                            ))}
                          </div>

                          {canManage && activeRfq.status !== 'awarded' && (
                            <button
                              type="button"
                              data-testid={s.recommended ? 'proc-award-recommended-btn' : 'proc-award-quote-btn'}
                              disabled={Boolean(busy)}
                              onClick={() => handleAwardPo(q.id, s.recommended)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded font-semibold cursor-pointer ${
                                s.recommended
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {q.grandTotalBdt >= PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT || !s.recommended
                                  ? bn ? 'PO তৈরি (MD অনুমোদন)' : 'Award PO (Routes to MD)'
                                  : bn ? 'PO তৈরি করুন' : 'Award & Create PO'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {rfqScores.length === 0 && (
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
                      No vendor quotes added yet. Click <strong>Add Vendor Quote</strong> to compare multiple suppliers against market benchmarks.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
                Create a Purchase Requisition and open an RFQ to compare vendors.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PURCHASE ORDERS & MD APPROVAL GATE */}
      {tab === 'pos' && (
        <div className="space-y-3">
          {pos.map((po) => {
            const match = evaluateThreeWayMatch(po, grns, invoices);
            return (
              <article
                key={po.id}
                onClick={() => setSelectedPoId(po.id)}
                className={`rounded-xl border p-4 space-y-3 text-xs bg-[var(--surface-card)] ${
                  activePo?.id === po.id ? 'border-[var(--brand-primary)]' : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[var(--brand-interactive)]">{po.poCode}</span>
                      <span className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono uppercase text-[10px] font-bold">
                        {po.status.replace(/_/g, ' ')}
                      </span>
                      {po.isVendorOverride && (
                        <span className="px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-semibold">
                          Vendor Override
                        </span>
                      )}
                      {po.designJobCode && (
                        <span className="px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-mono text-[10px] font-semibold">
                          {po.designJobCode}
                        </span>
                      )}
                    </div>
                    <div className="font-display font-bold text-sm">{po.vendorName} ({po.vendorCode})</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      PR: <span className="font-mono">{po.prCode}</span> · Due: <span className="font-mono">{po.deliveryDueDate}</span> · {po.paymentTerms} · 3-Way Match: <strong className="font-mono uppercase">{match.status.replace(/_/g, ' ')}</strong>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-mono font-bold tabular-nums">{fmtBdt(po.grandTotalBdt)}</div>
                    <div className={`text-[11px] font-mono ${po.savingsVsMarketBdt >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {po.savingsVsMarketBdt >= 0 ? `Saved ${fmtBdt(po.savingsVsMarketBdt)}` : `+${fmtBdt(Math.abs(po.savingsVsMarketBdt))} vs mkt`}
                    </div>
                  </div>
                </div>

                {po.mdApprovalReasons.length > 0 && po.status === 'pending_md_approval' && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      <span>MD Approval Required: {po.mdApprovalReasons.join(' · ')}</span>
                    </div>
                    {isMd ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={mdNote}
                          onChange={(e) => setMdNote(e.target.value)}
                          placeholder="MD approval note / instruction..."
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-amber-500/40 bg-white dark:bg-zinc-900"
                        />
                        <button
                          type="button"
                          data-testid="proc-md-approve-btn"
                          disabled={Boolean(busy)}
                          onClick={() => handlePoMdDecision(po.id, 'approve')}
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Approve PO
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => handlePoMdDecision(po.id, 'return')}
                          className="px-3 py-1.5 rounded border border-amber-600 text-amber-800 dark:text-amber-200 font-semibold cursor-pointer"
                        >
                          Return
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => handlePoMdDecision(po.id, 'reject')}
                          className="px-3 py-1.5 rounded border border-rose-500/40 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-800 dark:text-amber-300">
                        Awaiting Managing Director (MD) sign-off before PO can be issued to vendor.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => exportPurchaseOrderPdf(po, data.companyProfile?.mainLegalEntity)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[var(--brand-interactive)]" />
                    <span>Download Official PDF PO</span>
                  </button>
                  {canManage && po.status === 'approved' && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={async () => {
                        setBusy(`issue-${po.id}`);
                        try {
                          const res = await storageService.issuePurchaseOrder(po.id);
                          onUpdate(res.bootstrap);
                          setToast({ kind: 'ok', text: `Issued ${po.poCode} to ${po.vendorName}.` });
                        } catch (err) {
                          setToast({ kind: 'err', text: (err as Error).message });
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Issue PO to Vendor</span>
                    </button>
                  )}
                  {canManage && ['approved', 'issued', 'partially_received'].includes(po.status) && (
                    <button
                      type="button"
                      data-testid="proc-log-grn-btn"
                      onClick={() => openGrnModalFor(po)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Log GRN (Receive &amp; QC)</span>
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openInvoiceModalFor(po)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] font-medium cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Record Vendor Invoice</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {pos.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
              No Purchase Orders issued yet. Award a vendor quote from Tab 2 (RFQ &amp; AI Market).
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GRN, STORE & INCOMING QC */}
      {tab === 'grns' && (
        <div className="space-y-3">
          {grns.map((g) => (
            <article key={g.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[var(--brand-interactive)]">{g.grnCode}</span>
                  <span className="font-mono text-[var(--text-secondary)]">PO: {g.poCode}</span>
                  <span className="font-mono text-[var(--text-secondary)]">Batch: {g.heatBatchNumber}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                      g.onTimeDelivery
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {g.onTimeDelivery ? 'On-Time Delivery' : 'Delayed'}
                  </span>
                </div>
                <div className="font-mono font-bold">{fmtBdt(g.totalAcceptedValueBdt)}</div>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Vendor: <strong>{g.vendorName}</strong> · Challan: <span className="font-mono">{g.challanNo}</span> · Accepted: <strong className="text-emerald-600">{g.totalAcceptedQty}</strong> · Rejected: <strong className="text-rose-600">{g.totalRejectedQty}</strong> · Auto-synced to Supply Chain Store &amp; Incoming Steel QC
              </div>
            </article>
          ))}
          {grns.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
              No Goods Receipt Notes recorded yet. Click <strong>Log GRN</strong> on any issued PO to auto-update store stock, vendor SLA score, and Incoming Steel QC queue.
            </div>
          )}
        </div>
      )}

      {/* TAB 5: MARKET BENCHMARK RATES & 3-WAY MATCH */}
      {tab === 'market_match' && (
        <div className="space-y-6">
          {/* 3-Way Match Table */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-display font-bold">3-Way Invoice Match Ledger (PO ↔ GRN ↔ Vendor Bill)</h2>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">{pos.length} POs</span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-canvas)] text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2.5 px-4">PO / Vendor</th>
                  <th className="py-2.5 px-4 text-right">PO Total</th>
                  <th className="py-2.5 px-4 text-right">GRN Value</th>
                  <th className="py-2.5 px-4 text-right">Invoiced</th>
                  <th className="py-2.5 px-4 text-right">Paid</th>
                  <th className="py-2.5 px-4">Match Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                {pos.map((po) => {
                  const m = evaluateThreeWayMatch(po, grns, invoices);
                  return (
                    <tr key={po.id}>
                      <td className="py-2.5 px-4 font-sans">
                        <div className="font-mono font-semibold text-[var(--brand-interactive)]">{po.poCode}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{po.vendorName}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{fmtBdt(m.poTotalBdt)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{fmtBdt(m.grnAcceptedValueBdt)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{fmtBdt(m.invoicedTotalBdt)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-emerald-600">{fmtBdt(m.paidTotalBdt)}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                            m.status === 'matched'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : m.status === 'variance_warning'
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {m.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {pos.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center font-sans text-[var(--text-secondary)]">
                      No PO records available for 3-way reconciliation yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Market Benchmark Catalog */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold">{bn ? 'বাজার দর বেঞ্চমার্ক ক্যাটালগ (Market Benchmark Rates)' : 'Raw Material Market Benchmark Catalog'}</h2>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">Used by AI &amp; Scoring Engine</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 pr-3">SKU Prefix</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3 text-right">Min</th>
                    <th className="py-2 pr-3 text-right">Market Avg</th>
                    <th className="py-2 pr-3 text-right">Max</th>
                    <th className="py-2 pr-3 text-right">Last Paid</th>
                    <th className="py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {benchmarks.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 pr-3 font-bold text-[var(--brand-interactive)]">{b.skuPrefix}</td>
                      <td className="py-2 pr-3 font-sans">{b.itemName}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{fmtBdt(b.marketMinBdt)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums font-bold">{fmtBdt(b.marketAvgBdt)}/{b.unit}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{fmtBdt(b.marketMaxBdt)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-emerald-600">
                        {b.lastHistoricalPaidBdt ? fmtBdt(b.lastHistoricalPaidBdt) : '—'}
                      </td>
                      <td className="py-2 font-sans text-[11px] text-[var(--text-secondary)]">{b.sourceNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canManage && (
              <form onSubmit={handleSaveBenchmark} className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                <input required placeholder="SKU Prefix" value={bmForm.skuPrefix} onChange={(e) => setBmForm({ ...bmForm, skuPrefix: e.target.value })} className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <input required placeholder="Material Name" value={bmForm.itemName} onChange={(e) => setBmForm({ ...bmForm, itemName: e.target.value })} className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] sm:col-span-2" />
                <input required type="number" placeholder="Avg BDT" value={bmForm.avg} onChange={(e) => setBmForm({ ...bmForm, avg: e.target.value })} className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <input placeholder="Source Note" value={bmForm.note} onChange={(e) => setBmForm({ ...bmForm, note: e.target.value })} className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <button type="submit" disabled={busy === 'bm'} className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer">
                  Save Rate
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: WEBSITE RFQ PORTAL & DEPARTMENT CUSTOM FORM BUILDER */}
      {tab === 'web_portal' && (
        <div className="space-y-5 text-xs" data-testid="proc-web-portal-builder">
          {/* Master Release Controls */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[var(--brand-interactive)]" />
                <h2 className="text-sm font-display font-bold">
                  {bn
                    ? 'পাবলিক ওয়েবসাইট ভেন্ডর RFQ ফর্ম ও রিলিজ কন্ট্রোল'
                    : 'Public Website Vendor RFQ Form & Release Controls'}
                </h2>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {bn
                  ? 'ডিপার্টমেন্ট নিজের মতো করে ফর্ম ফিল্ড, প্রয়োজনীয় ডকুমেন্ট বক্স এবং কোন RFQ ওয়েবসাইটে লাইভ থাকবে তা নিয়ন্ত্রণ করতে পারবে।'
                  : 'Customize vendor qualification fields, required document upload slots, and control which RFQs are published live to /vendor-rfq.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={portalDraft.isPortalEnabled}
                  onChange={(e) => setPortalDraft({ ...portalDraft, isPortalEnabled: e.target.checked })}
                />
                <span>{portalDraft.isPortalEnabled ? 'Portal Live' : 'Portal Paused'}</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/vendor-rfq`;
                  navigator.clipboard?.writeText(url);
                  setToast({ kind: 'ok', text: `Copied portal link: ${url}` });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>
              <a
                href="/vendor-rfq"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Preview /vendor-rfq</span>
              </a>
              {canManage && (
                <button
                  type="button"
                  data-testid="proc-save-portal-config-btn"
                  disabled={busy === 'portal-cfg'}
                  onClick={handleSavePortalConfig}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {busy === 'portal-cfg' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckSquare className="w-3.5 h-3.5" />}
                  <span>{bn ? 'সেভ ও ওয়েবসাইটে রিলিজ করুন' : 'Save & Release to Website'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Per-RFQ Publish Switchboard */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
            <h3 className="font-display font-bold text-sm">
              {bn ? 'কোন RFQ টেন্ডারগুলো ওয়েবসাইটে প্রকাশিত থাকবে' : 'Published Tender RFQs on Website'}
            </h3>
            <div className="space-y-2.5">
              {rfqs.map((r) => {
                const closed = r.status === 'awarded' || r.status === 'cancelled';
                const noteVal =
                  tenderNoteDraft[r.id] !== undefined ? tenderNoteDraft[r.id] : (r.publicTenderNote || '');
                return (
                  <div
                    key={r.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 flex flex-col md:flex-row md:items-center gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono">
                        <span className="font-bold text-[var(--brand-interactive)]">{r.rfqCode}</span>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
                          {r.status}
                        </span>
                        <span className="text-[10.5px] text-[var(--text-secondary)]">
                          Due: {r.closingDate} · {r.quotes.length} bid(s)
                        </span>
                      </div>
                      <div className="font-semibold text-[var(--text-primary)]">{r.title}</div>
                      {canManage && !closed && (
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) => setTenderNoteDraft({ ...tenderNoteDraft, [r.id]: e.target.value })}
                          placeholder="Optional public tender instructions shown on website..."
                          className="w-full px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px]"
                        />
                      )}
                    </div>
                    {canManage && !closed && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/vendor-rfq/${r.rfqCode}`;
                            navigator.clipboard?.writeText(url);
                            setToast({ kind: 'ok', text: `Copied tender link: ${url}` });
                          }}
                          className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold cursor-pointer"
                          title="Copy direct RFQ link"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy === `pub-${r.id}`}
                          onClick={() => handleTogglePublishRfq(r.id, !r.publishToWebsite, r.publicTenderNote)}
                          className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                            r.publishToWebsite
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-[var(--brand-primary)] text-[var(--brand-interactive)] bg-[var(--brand-tint)]'
                          }`}
                        >
                          {r.publishToWebsite ? 'Live · Unpublish' : 'Publish Live'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Portal Copy & Custom Form Fields Builder */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Custom Fields */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm">
                  {bn ? 'কাস্টম ফর্ম ফিল্ডসমূহ' : 'Custom Qualification Form Fields'}
                </h3>
                <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                  {portalDraft.customFields.length} field(s)
                </span>
              </div>

              <div className="space-y-2">
                {portalDraft.customFields.map((field: VendorRfqFormField) => (
                  <div
                    key={field.id}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {field.labelEn}{' '}
                        <span className="text-[10.5px] text-[var(--text-secondary)] font-normal">
                          ({field.type})
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[var(--text-secondary)] truncate">{field.labelBn}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) =>
                            setPortalDraft({
                              ...portalDraft,
                              customFields: portalDraft.customFields.map((f) =>
                                f.id === field.id ? { ...f, required: e.target.checked } : f
                              ),
                            })
                          }
                        />
                        <span>Req</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setPortalDraft({
                            ...portalDraft,
                            customFields: portalDraft.customFields.filter((f) => f.id !== field.id),
                          })
                        }
                        className="text-rose-600 hover:text-rose-700 cursor-pointer"
                        title="Remove field"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {canManage && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                  <div className="font-semibold text-[11px] text-[var(--text-secondary)]">+ Add Custom Field</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Label (English)"
                      value={newFieldLabelEn}
                      onChange={(e) => setNewFieldLabelEn(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                    <input
                      placeholder="Label (বাংলা)"
                      value={newFieldLabelBn}
                      onChange={(e) => setNewFieldLabelBn(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                    <select
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as VendorRfqFieldType)}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="email">Email</option>
                      <option value="tel">Phone</option>
                      <option value="select">Dropdown Select</option>
                      <option value="textarea">Multi-line Note</option>
                    </select>
                    <label className="inline-flex items-center gap-2 px-2">
                      <input
                        type="checkbox"
                        checked={newFieldReq}
                        onChange={(e) => setNewFieldReq(e.target.checked)}
                      />
                      <span>Required Field</span>
                    </label>
                  </div>
                  {newFieldType === 'select' && (
                    <input
                      placeholder="Comma-separated options (e.g. Dhaka, Gazipur, Chattogram)"
                      value={newFieldOptions}
                      onChange={(e) => setNewFieldOptions(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFieldLabelEn.trim()) return;
                      const created: VendorRfqFormField = {
                        id: `cf_${Date.now().toString(36)}`,
                        labelEn: newFieldLabelEn.trim(),
                        labelBn: newFieldLabelBn.trim() || newFieldLabelEn.trim(),
                        type: newFieldType,
                        required: newFieldReq,
                        options:
                          newFieldType === 'select'
                            ? newFieldOptions.split(',').map((s) => s.trim()).filter(Boolean)
                            : undefined,
                        active: true,
                      };
                      setPortalDraft({ ...portalDraft, customFields: [...portalDraft.customFields, created] });
                      setNewFieldLabelEn('');
                      setNewFieldLabelBn('');
                      setNewFieldOptions('');
                      setNewFieldReq(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Field to Draft</span>
                  </button>
                </div>
              )}
            </div>

            {/* Required Document Checklist Builder */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-[var(--brand-interactive)]" />
                  <span>{bn ? 'প্রয়োজনীয় ডকুমেন্ট আপলোড বক্সসমূহ' : 'Essential Document Attachment Slots'}</span>
                </h3>
                <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                  {portalDraft.documentRequirements.length} slot(s)
                </span>
              </div>

              <div className="space-y-2">
                {portalDraft.documentRequirements.map((doc: VendorRfqDocRequirement) => (
                  <div
                    key={doc.id}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{doc.labelEn}</div>
                      <div className="text-[10.5px] text-[var(--text-secondary)] truncate">
                        {doc.description || doc.acceptedFormats} · Max {doc.maxSizeMb} MB
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doc.required}
                          onChange={(e) =>
                            setPortalDraft({
                              ...portalDraft,
                              documentRequirements: portalDraft.documentRequirements.map((d) =>
                                d.id === doc.id ? { ...d, required: e.target.checked } : d
                              ),
                            })
                          }
                        />
                        <span>Req</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setPortalDraft({
                            ...portalDraft,
                            documentRequirements: portalDraft.documentRequirements.filter((d) => d.id !== doc.id),
                          })
                        }
                        className="text-rose-600 hover:text-rose-700 cursor-pointer"
                        title="Remove document slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {canManage && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                  <div className="font-semibold text-[11px] text-[var(--text-secondary)]">+ Add Document Upload Slot</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Document Name (English)"
                      value={newDocLabelEn}
                      onChange={(e) => setNewDocLabelEn(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                    <input
                      placeholder="Document Name (বাংলা)"
                      value={newDocLabelBn}
                      onChange={(e) => setNewDocLabelBn(e.target.value)}
                      className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      placeholder="Short guidance for vendors..."
                      value={newDocDesc}
                      onChange={(e) => setNewDocDesc(e.target.value)}
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" checked={newDocReq} onChange={(e) => setNewDocReq(e.target.checked)} />
                      <span>Required</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newDocLabelEn.trim()) return;
                      const created: VendorRfqDocRequirement = {
                        id: `doc_${Date.now().toString(36)}`,
                        labelEn: newDocLabelEn.trim(),
                        labelBn: newDocLabelBn.trim() || newDocLabelEn.trim(),
                        description: newDocDesc.trim() || undefined,
                        required: newDocReq,
                        acceptedFormats: '.pdf,.png,.jpg,.jpeg,.webp',
                        maxSizeMb: 5,
                        active: true,
                      };
                      setPortalDraft({
                        ...portalDraft,
                        documentRequirements: [...portalDraft.documentRequirements, created],
                      });
                      setNewDocLabelEn('');
                      setNewDocLabelBn('');
                      setNewDocDesc('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Document Box to Draft</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Portal Banner & Terms Editor */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Portal Title (English)</span>
              <input
                value={portalDraft.portalTitleEn}
                onChange={(e) => setPortalDraft({ ...portalDraft, portalTitleEn: e.target.value })}
                className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Portal Title (বাংলা)</span>
              <input
                value={portalDraft.portalTitleBn}
                onChange={(e) => setPortalDraft({ ...portalDraft, portalTitleBn: e.target.value })}
                className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Vendor Instructions (English)</span>
              <textarea
                rows={2}
                value={portalDraft.introNoteEn}
                onChange={(e) => setPortalDraft({ ...portalDraft, introNoteEn: e.target.value })}
                className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)] font-medium">Declaration / Consent Terms (English)</span>
              <textarea
                rows={2}
                value={portalDraft.termsNoteEn}
                onChange={(e) => setPortalDraft({ ...portalDraft, termsNoteEn: e.target.value })}
                className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
          </div>
        </div>
      )}

      {/* CREATE PR MODAL */}
      {showPrModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreatePr} className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h2 className="text-base font-display font-bold">New Purchase Requisition (PR)</h2>
              <button type="button" onClick={() => setShowPrModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPrMode('design')} className={`flex-1 py-1.5 rounded border font-semibold cursor-pointer ${prMode === 'design' ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]' : 'border-[var(--border-subtle)]'}`}>
                From Design Studio BOM
              </button>
              <button type="button" onClick={() => setPrMode('manual')} className={`flex-1 py-1.5 rounded border font-semibold cursor-pointer ${prMode === 'manual' ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]' : 'border-[var(--border-subtle)]'}`}>
                Manual Raw Material
              </button>
            </div>
            {prMode === 'design' ? (
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Select Rack Design Job (auto-calculates live stock shortfalls)</span>
                <select required value={prDesignJobId} onChange={(e) => setPrDesignJobId(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                  <option value="">Choose Design Studio Job...</option>
                  {designJobs.map((j) => (
                    <option key={j.id} value={j.id}>{j.jobCode} · {j.companyName} ({j.bomItems.length} BOM lines)</option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="SKU" value={prSku} onChange={(e) => setPrSku(e.target.value)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <input required placeholder="Material Name" value={prItemName} onChange={(e) => setPrItemName(e.target.value)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <input required type="number" placeholder="Qty" value={prQty} onChange={(e) => setPrQty(e.target.value)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <input required type="number" placeholder="Est. Market Rate BDT" value={prRate} onChange={(e) => setPrRate(e.target.value)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
                <select value={prUnit} onChange={(e) => setPrUnit(e.target.value as typeof prUnit)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                  <option value="kg">kg</option>
                  <option value="pcs">pcs</option>
                  <option value="sets">sets</option>
                  <option value="ltr">ltr</option>
                  <option value="sqm">sqm</option>
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Title (optional)" value={prTitle} onChange={(e) => setPrTitle(e.target.value)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
              <select value={prPriority} onChange={(e) => setPrPriority(e.target.value as typeof prPriority)} className="px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                <option value="normal">Normal Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent (MD gate if &gt;= ৳150k)</option>
              </select>
            </div>
            <button type="submit" disabled={busy === 'pr'} className="w-full py-2 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer">
              {busy === 'pr' ? 'Creating...' : 'Create Purchase Requisition'}
            </button>
          </form>
        </div>
      )}

      {/* ADD VENDOR QUOTE MODAL */}
      {showQuoteModal && activeRfq && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddQuote} className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h2 className="text-base font-display font-bold">Record Vendor Quote — {activeRfq.rfqCode}</h2>
              <button type="button" onClick={() => setShowQuoteModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <select value={qVendorId} onChange={(e) => setQVendorId(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
              <option value="">-- Select Registered Vendor or Type Below --</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.vendorName} ({v.onTimeDeliveryPct}% OT · {v.defectRatePct}% Defect)</option>
              ))}
            </select>
            {!qVendorId && (
              <input required placeholder="New Partner / Vendor Name" value={qVendorName} onChange={(e) => setQVendorName(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            )}
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" placeholder="Subtotal (excl. VAT) BDT" value={qSubtotal} onChange={(e) => setQSubtotal(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
              <input placeholder="Vendor Quote Ref #" value={qRef} onChange={(e) => setQRef(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
              <input type="number" placeholder="Lead Time (days)" value={qLeadDays} onChange={(e) => setQLeadDays(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
              <input type="number" placeholder="Credit Days" value={qCreditDays} onChange={(e) => setQCreditDays(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={qFreightInc} onChange={(e) => setQFreightInc(e.target.checked)} />
              <span>Freight included to Gazipur factory gate</span>
            </label>
            {!qFreightInc && (
              <input type="number" placeholder="Freight Cost BDT" value={qFreight} onChange={(e) => setQFreight(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            )}
            <input placeholder="Notes (MTC certificate, mill origin...)" value={qNotes} onChange={(e) => setQNotes(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            <button type="submit" disabled={busy === 'quote'} className="w-full py-2 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer">
              Save &amp; Rank Quote
            </button>
          </form>
        </div>
      )}

      {/* GRN MODAL */}
      {grnPo && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleCommitGrn} className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h2 className="text-base font-display font-bold">Log GRN — {grnPo.poCode} ({grnPo.vendorName})</h2>
              <button type="button" onClick={() => setGrnPo(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Delivery Challan #" value={grnChallan} onChange={(e) => setGrnChallan(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
              <input required placeholder="Heat / Mill Batch #" value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {grnPo.items.map((it) => {
                const row = grnQtyMap[it.sku] || { rec: it.orderedQty, rej: 0, bin: 'RM-BAY-A1' };
                return (
                  <div key={it.sku} className="grid grid-cols-12 gap-2 items-center border border-[var(--border-subtle)] rounded p-2">
                    <div className="col-span-5">
                      <div className="font-mono font-bold">{it.sku}</div>
                      <div className="text-[10px] text-[var(--text-secondary)]">Ord: {it.orderedQty} {it.unit}</div>
                    </div>
                    <input type="number" min={0} value={row.rec} onChange={(e) => setGrnQtyMap({ ...grnQtyMap, [it.sku]: { ...row, rec: Number(e.target.value) } })} className="col-span-2 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" title="Received Qty" />
                    <input type="number" min={0} value={row.rej} onChange={(e) => setGrnQtyMap({ ...grnQtyMap, [it.sku]: { ...row, rej: Number(e.target.value) } })} className="col-span-2 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" title="Rejected Qty" />
                    <input value={row.bin} onChange={(e) => setGrnQtyMap({ ...grnQtyMap, [it.sku]: { ...row, bin: e.target.value } })} className="col-span-3 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono" title="Bin Location" />
                  </div>
                );
              })}
            </div>
            <button type="submit" disabled={busy === 'grn'} className="w-full py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">
              Confirm GRN, Update Store Stock &amp; Trigger Incoming Steel QC
            </button>
          </form>
        </div>
      )}

      {/* VENDOR INVOICE MODAL */}
      {invPo && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveInvoice} className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h2 className="text-base font-display font-bold">Record Vendor Invoice — {invPo.poCode}</h2>
              <button type="button" onClick={() => setInvPo(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Vendor Tax Invoice #" value={invNo} onChange={(e) => setInvNo(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            <input required type="number" placeholder="Invoice Amount (BDT)" value={invAmount} onChange={(e) => setInvAmount(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            <input type="number" placeholder="Paid Amount So Far (BDT)" value={invPaid} onChange={(e) => setInvPaid(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            <input placeholder="Bank / Cheque / LC Reference" value={invRef} onChange={(e) => setInvRef(e.target.value)} className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
            <button type="submit" disabled={busy === 'inv'} className="w-full py-2 rounded bg-[var(--brand-primary)] text-white font-semibold cursor-pointer">
              Save Invoice &amp; Run 3-Way Match
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
