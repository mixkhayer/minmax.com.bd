import type {
  Employee,
  GoodsReceiptNote,
  MarketBenchmarkRate,
  ProcurementRfq,
  PurchaseOrder,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  RackComponentItem,
  RackDesignJob,
  RfqVendorScoreBreakdown,
  VendorInvoiceRecord,
  VendorMaterialCategory,
  VendorReliabilityRecord,
} from './types';

export const PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT = 500_000;
export const THREE_WAY_MATCH_TOLERANCE_BDT = 500;
export const THREE_WAY_MATCH_TOLERANCE_PCT = 0.5;

export function canManageProcurement(viewer: Pick<Employee, 'role' | 'departmentId'>): boolean {
  if (viewer.role === 'INTERNAL_AUDIT' || viewer.role === 'EXTERNAL_AUDITOR') return false;
  if (viewer.role === 'MD' || viewer.role === 'DIRECTOR' || viewer.role === 'IT_ADMIN') return true;
  const dept = String(viewer.departmentId || '').toLowerCase();
  return dept.includes('scm') || dept.includes('finance') || dept.includes('account') || dept.includes('prod');
}

export function canApproveProcurementMd(viewer: Pick<Employee, 'role'>): boolean {
  return viewer.role === 'MD';
}

export function requiresMdApprovalForAmount(
  totalBdt: number,
  isVendorOverride = false,
  priority: 'normal' | 'high' | 'urgent' = 'normal'
): { required: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (totalBdt >= PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT) {
    reasons.push(
      `Total value exceeds ৳${PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT.toLocaleString('en-US')} authority threshold`
    );
  }
  if (isVendorOverride) {
    reasons.push('Selected vendor differs from top-scored market recommendation');
  }
  if (priority === 'urgent' && totalBdt >= 150_000) {
    reasons.push('Urgent purchase above ৳150,000 requires MD sign-off');
  }
  return { required: reasons.length > 0, reasons };
}

export function guessMaterialCategory(name: string, sku: string): VendorMaterialCategory {
  const s = `${name} ${sku}`.toLowerCase();
  if (/paint|powder|coat|ral|primer|chem|consumable/.test(s)) {
    return 'Coatings & Consumables';
  }
  if (/bolt|anchor|pin|spacer|screw|mesh|deck|fastener|guard/.test(s)) {
    return 'Fasteners & Mesh';
  }
  return 'Steel Coil & Sections';
}

export function findBenchmarkForItem(
  sku: string,
  name: string,
  category: VendorMaterialCategory,
  benchmarks: MarketBenchmarkRate[]
): MarketBenchmarkRate | null {
  const skuUpper = String(sku || '').toUpperCase();
  const exactPrefix = benchmarks.find((b) => skuUpper.startsWith(b.skuPrefix.toUpperCase()));
  if (exactPrefix) return exactPrefix;

  const lower = `${name} ${sku}`.toLowerCase();
  const fuzzy = benchmarks.find((b) => {
    const tokens = b.itemName.toLowerCase().split(/\s+/).filter((t) => t.length >= 4);
    return tokens.some((tok) => lower.includes(tok));
  });
  if (fuzzy) return fuzzy;

  return benchmarks.find((b) => b.category === category) || null;
}

export function buildRequisitionItemsFromDesignJob(
  job: RackDesignJob,
  rackComponents: RackComponentItem[],
  benchmarks: MarketBenchmarkRate[]
): PurchaseRequisitionItem[] {
  const bom = job.bomItems || [];
  return bom.map((b, idx) => {
    const category = guessMaterialCategory(b.name, b.sku);
    const matchingStock = rackComponents.filter(
      (c) =>
        c.sku.toUpperCase() === b.sku.toUpperCase() ||
        c.nameEn.toLowerCase().includes(b.name.toLowerCase().split(' ')[0] || '')
    );
    const inStockQty = matchingStock.reduce((sum, c) => sum + Math.max(0, c.stockQty || 0), 0);
    const requiredQty = Math.max(1, Math.round(b.qty));
    const shortfallQty = Math.max(0, requiredQty - inStockQty);
    const bm = findBenchmarkForItem(b.sku, b.name, category, benchmarks);
    const unit: PurchaseRequisitionItem['unit'] = /kg/i.test(b.unit || '')
      ? 'kg'
      : /set/i.test(b.unit || '')
      ? 'sets'
      : /sqm|m2/i.test(b.unit || '')
      ? 'sqm'
      : 'pcs';
    const estimatedMarketRateBdt = Math.max(
      1,
      Math.round(bm?.marketAvgBdt || (b.unitCostBdt > 0 ? b.unitCostBdt : 1200))
    );
    const orderBasisQty = shortfallQty > 0 ? shortfallQty : requiredQty;
    return {
      id: `pri-${job.jobCode}-${idx + 1}`,
      sku: b.sku,
      name: b.name,
      category,
      unit,
      requiredQty,
      inStockQty,
      shortfallQty,
      estimatedMarketRateBdt,
      estimatedTotalBdt: Math.round(orderBasisQty * estimatedMarketRateBdt),
      workCenter: b.workCenter,
    };
  });
}

export function estimateBenchmarkTotalForItems(
  items: PurchaseRequisitionItem[],
  benchmarks: MarketBenchmarkRate[]
): number {
  return items.reduce((sum, item) => {
    const qty = item.shortfallQty > 0 ? item.shortfallQty : item.requiredQty;
    const bm = findBenchmarkForItem(item.sku, item.name, item.category, benchmarks);
    const rate = bm?.marketAvgBdt || item.estimatedMarketRateBdt || 0;
    return sum + qty * rate;
  }, 0);
}

/**
 * Deterministic Smart Vendor Market Comparison & Selection Engine.
 * Weights:
 * - Price vs Market Benchmark & Peers: 40%
 * - Vendor On-Time Delivery Reliability: 25%
 * - Vendor Quality / Low Defect Rate: 15%
 * - Delivery Lead Time Speed: 10%
 * - Credit Terms & Freight Advantage: 10%
 */
export function scoreRfqVendorQuotes(
  rfq: ProcurementRfq,
  vendors: VendorReliabilityRecord[],
  benchmarks: MarketBenchmarkRate[]
): RfqVendorScoreBreakdown[] {
  const quotes = rfq.quotes || [];
  if (quotes.length === 0) return [];

  const benchmarkSubtotal = Math.max(
    1,
    estimateBenchmarkTotalForItems(rfq.items, benchmarks)
  );
  const benchmarkGrandWithVat = benchmarkSubtotal * 1.15;

  const totals = quotes.map((q) => q.grandTotalBdt);
  const minTotal = Math.min(...totals);
  const maxTotal = Math.max(...totals);

  const leadTimes = quotes.map((q) => Math.max(1, q.leadTimeDays));
  const minLead = Math.min(...leadTimes);
  const maxLead = Math.max(...leadTimes);

  const scored: RfqVendorScoreBreakdown[] = quotes.map((q) => {
    const vendor = vendors.find(
      (v) => v.id === q.vendorId || v.vendorCode === q.vendorCode
    );
    const onTime = vendor ? vendor.onTimeDeliveryPct : null;
    const defect = vendor ? vendor.defectRatePct : null;

    const effectiveBenchmark = benchmarkGrandWithVat;
    const marketVariancePct = Number(
      (((q.grandTotalBdt - effectiveBenchmark) / effectiveBenchmark) * 100).toFixed(1)
    );
    const marketPosition: RfqVendorScoreBreakdown['marketPosition'] =
      marketVariancePct <= -2
        ? 'below_market'
        : marketVariancePct <= 6
        ? 'fair_market'
        : 'above_market';

    // Price score: blend peer-relative position and benchmark variance
    const peerRatio =
      maxTotal === minTotal ? 1 : 1 - (q.grandTotalBdt - minTotal) / (maxTotal - minTotal);
    const bmScore = Math.max(0, Math.min(100, 100 - Math.max(0, marketVariancePct) * 3.5 + Math.max(0, -marketVariancePct) * 1.5));
    const priceScore = Number((peerRatio * 55 + (bmScore / 100) * 45).toFixed(1));

    // Reliability score (unknown vendor gets cautious neutral 68)
    const reliabilityScore = onTime !== null ? Math.max(0, Math.min(100, onTime)) : 68;

    // Quality score (0% defect = 100, 5% defect = 40)
    const qualityScore =
      defect !== null ? Math.max(0, Math.min(100, 100 - defect * 12)) : 70;

    // Lead time score
    const leadTimeScore =
      maxLead === minLead
        ? 95
        : Number((100 - ((q.leadTimeDays - minLead) / (maxLead - minLead)) * 65).toFixed(1));

    // Credit terms + freight included
    const creditBase = Math.min(85, Math.max(25, q.creditDays * 1.8));
    const creditScore = Math.min(100, creditBase + (q.freightIncluded ? 15 : 0));

    const totalScore = Number(
      (
        priceScore * 0.4 +
        reliabilityScore * 0.25 +
        qualityScore * 0.15 +
        leadTimeScore * 0.1 +
        creditScore * 0.1
      ).toFixed(1)
    );

    const riskFlags: string[] = [];
    if (marketVariancePct > 8) {
      riskFlags.push(`Quoted +${marketVariancePct}% above market benchmark`);
    }
    if (onTime !== null && onTime < 92) {
      riskFlags.push(`On-time SLA breach history (${onTime}%)`);
    }
    if (defect !== null && defect > 2.5) {
      riskFlags.push(`Elevated defect rate (${defect}%)`);
    }
    if (q.creditDays === 0) {
      riskFlags.push('Advance / cash-only payment terms');
    }
    if (q.leadTimeDays >= 21) {
      riskFlags.push(`Long delivery lead time (${q.leadTimeDays} days)`);
    }

    return {
      quoteId: q.id,
      vendorId: q.vendorId,
      vendorName: q.vendorName,
      totalScore,
      priceScore,
      reliabilityScore,
      qualityScore,
      leadTimeScore,
      creditScore,
      marketVariancePct,
      marketPosition,
      savingsVsMarketBdt: Math.round(effectiveBenchmark - q.grandTotalBdt),
      savingsVsHighestBdt: Math.round(maxTotal - q.grandTotalBdt),
      onTimeDeliveryPct: onTime,
      defectRatePct: defect,
      riskFlags,
      recommended: false,
      rank: 0,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore || a.marketVariancePct - b.marketVariancePct);
  return scored.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    recommended: idx === 0,
  }));
}

export interface ThreeWayMatchResult {
  status: 'matched' | 'variance_warning' | 'pending_grn' | 'pending_invoice';
  poTotalBdt: number;
  grnAcceptedValueBdt: number;
  invoicedTotalBdt: number;
  paidTotalBdt: number;
  outstandingPayableBdt: number;
  varianceBdt: number;
  variancePct: number;
  note: string;
}

export function evaluateThreeWayMatch(
  po: PurchaseOrder,
  grns: GoodsReceiptNote[],
  invoices: VendorInvoiceRecord[]
): ThreeWayMatchResult {
  const poGrns = grns.filter((g) => g.poId === po.id);
  const poInvoices = invoices.filter((i) => i.poId === po.id);

  const grnAcceptedSubtotal = poGrns.reduce((s, g) => s + (g.totalAcceptedValueBdt || 0), 0);
  // Compare GRN value inclusive of PO VAT proportion
  const grnAcceptedValueBdt = Math.round(grnAcceptedSubtotal * (1 + (po.vatPct || 0) / 100));
  const invoicedTotalBdt = Math.round(poInvoices.reduce((s, i) => s + (i.invoiceAmountBdt || 0), 0));
  const paidTotalBdt = Math.round(poInvoices.reduce((s, i) => s + (i.paidAmountBdt || 0), 0));
  const outstandingPayableBdt = Math.max(0, invoicedTotalBdt - paidTotalBdt);

  if (poGrns.length === 0) {
    return {
      status: 'pending_grn',
      poTotalBdt: po.grandTotalBdt,
      grnAcceptedValueBdt: 0,
      invoicedTotalBdt,
      paidTotalBdt,
      outstandingPayableBdt,
      varianceBdt: invoicedTotalBdt,
      variancePct: 0,
      note: 'Awaiting factory gate GRN & Incoming Steel QC before payment release.',
    };
  }

  if (poInvoices.length === 0) {
    return {
      status: 'pending_invoice',
      poTotalBdt: po.grandTotalBdt,
      grnAcceptedValueBdt,
      invoicedTotalBdt: 0,
      paidTotalBdt: 0,
      outstandingPayableBdt: 0,
      varianceBdt: 0,
      variancePct: 0,
      note: 'GRN received. Awaiting vendor tax invoice for 3-way reconciliation.',
    };
  }

  const varianceBdt = Math.round(invoicedTotalBdt - grnAcceptedValueBdt);
  const basis = Math.max(1, grnAcceptedValueBdt);
  const variancePct = Number(((Math.abs(varianceBdt) / basis) * 100).toFixed(2));
  const withinTolerance =
    Math.abs(varianceBdt) <= THREE_WAY_MATCH_TOLERANCE_BDT ||
    variancePct <= THREE_WAY_MATCH_TOLERANCE_PCT;

  return {
    status: withinTolerance ? 'matched' : 'variance_warning',
    poTotalBdt: po.grandTotalBdt,
    grnAcceptedValueBdt,
    invoicedTotalBdt,
    paidTotalBdt,
    outstandingPayableBdt,
    varianceBdt,
    variancePct,
    note: withinTolerance
      ? 'PO, GRN accepted quantity, and vendor invoice match within tolerance.'
      : `Invoice differs from GRN accepted value by ৳${Math.abs(varianceBdt).toLocaleString('en-US')} (${variancePct}%). Review before paying.`,
  };
}

export function buildDefaultMarketBenchmarks(
  companyId = 'comp-rack',
  nowIso = new Date().toISOString()
): MarketBenchmarkRate[] {
  const effectiveDate = nowIso.slice(0, 10);
  const rows: Array<
    Pick<
      MarketBenchmarkRate,
      'skuPrefix' | 'itemName' | 'category' | 'unit' | 'marketMinBdt' | 'marketAvgBdt' | 'marketMaxBdt' | 'sourceNote'
    >
  > = [
    {
      skuPrefix: 'MM-UPR',
      itemName: 'S235JR Upright Frame C-Channel / Frame',
      category: 'Steel Coil & Sections',
      unit: 'pcs',
      marketMinBdt: 11800,
      marketAvgBdt: 12900,
      marketMaxBdt: 14200,
      sourceNote: 'Dhaka / Chattogram HR coil benchmark index',
    },
    {
      skuPrefix: 'MM-BM',
      itemName: 'Heavy Duty Box Beam Pair (Welded Connector)',
      category: 'Steel Coil & Sections',
      unit: 'pcs',
      marketMinBdt: 4200,
      marketAvgBdt: 4650,
      marketMaxBdt: 5200,
      sourceNote: 'Local roll-forming steel market rate',
    },
    {
      skuPrefix: 'MM-COIL',
      itemName: 'S235JR Hot-Rolled Steel Coil (per kg)',
      category: 'Steel Coil & Sections',
      unit: 'kg',
      marketMinBdt: 118,
      marketAvgBdt: 126,
      marketMaxBdt: 138,
      sourceNote: 'BD industrial mill ex-factory reference',
    },
    {
      skuPrefix: 'MM-DK',
      itemName: 'Pre-Galvanized Wire Mesh Decking Panel',
      category: 'Fasteners & Mesh',
      unit: 'pcs',
      marketMinBdt: 1450,
      marketAvgBdt: 1620,
      marketMaxBdt: 1850,
      sourceNote: '5mm galvanized mesh Q3/Q4 quote average',
    },
    {
      skuPrefix: 'MM-ANC',
      itemName: 'M12 Heavy-Duty Wedge Anchor Bolt Set',
      category: 'Fasteners & Mesh',
      unit: 'pcs',
      marketMinBdt: 68,
      marketAvgBdt: 82,
      marketMaxBdt: 98,
      sourceNote: 'Imported zinc-plated Grade 8.8 fasteners',
    },
    {
      skuPrefix: 'MM-SPC',
      itemName: 'Back-to-Back Row Spacer & Safety Pin Kit',
      category: 'Fasteners & Mesh',
      unit: 'pcs',
      marketMinBdt: 210,
      marketAvgBdt: 255,
      marketMaxBdt: 310,
      sourceNote: 'Fabricated accessories average',
    },
    {
      skuPrefix: 'MM-PWD',
      itemName: 'Epoxy-Polyester Powder Coating (RAL 5005/2004)',
      category: 'Coatings & Consumables',
      unit: 'kg',
      marketMinBdt: 520,
      marketAvgBdt: 585,
      marketMaxBdt: 660,
      sourceNote: 'Industrial coating supplier benchmark',
    },
  ];

  return rows.map((r, i) => ({
    id: `mbm-seed-${i + 1}`,
    companyId,
    skuPrefix: r.skuPrefix,
    itemName: r.itemName,
    category: r.category,
    unit: r.unit,
    marketMinBdt: r.marketMinBdt,
    marketAvgBdt: r.marketAvgBdt,
    marketMaxBdt: r.marketMaxBdt,
    lastHistoricalPaidBdt: r.marketAvgBdt,
    sourceNote: r.sourceNote,
    effectiveDate,
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced',
  }));
}

export function buildSeedProcurementRecords(params: {
  companyId?: string;
  nowIso?: string;
  vendors: VendorReliabilityRecord[];
  requesterId?: string;
  requesterName?: string;
}): {
  benchmarks: MarketBenchmarkRate[];
  requisitions: PurchaseRequisition[];
  rfqs: ProcurementRfq[];
} {
  const companyId = params.companyId || 'comp-rack';
  const nowIso = params.nowIso || new Date().toISOString();
  const benchmarks = buildDefaultMarketBenchmarks(companyId, nowIso);
  const due = new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
  const validUntil = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);

  const items: PurchaseRequisitionItem[] = [
    {
      id: 'pri-seed-1',
      sku: 'MM-COIL-25MM',
      name: 'S235JR Hot-Rolled Steel Coil (2.5mm)',
      category: 'Steel Coil & Sections',
      unit: 'kg',
      requiredQty: 4500,
      inStockQty: 900,
      shortfallQty: 3600,
      estimatedMarketRateBdt: 126,
      estimatedTotalBdt: 453_600,
    },
    {
      id: 'pri-seed-2',
      sku: 'MM-ANC-M12',
      name: 'M12 Heavy-Duty Wedge Anchor Bolt Set',
      category: 'Fasteners & Mesh',
      unit: 'pcs',
      requiredQty: 400,
      inStockQty: 80,
      shortfallQty: 320,
      estimatedMarketRateBdt: 82,
      estimatedTotalBdt: 26_240,
    },
  ];
  const estimatedTotalBdt = items.reduce((s, i) => s + i.estimatedTotalBdt, 0);

  const pr: PurchaseRequisition = {
    id: 'pr-seed-1',
    companyId,
    prCode: 'PR-2026-001',
    title: 'Gazipur Line 1 — S235JR Steel Coil & M12 Anchor Replenishment',
    sourceType: 'low_stock',
    designJobId: null,
    designJobCode: null,
    clientCompanyName: 'General Warehouse Buffer',
    priority: 'high',
    requiredByDate: due,
    status: 'rfq_open',
    items,
    estimatedTotalBdt,
    requestedById: params.requesterId || 'emp-scm',
    requestedByName: params.requesterName || 'SCM Procurement Lead',
    departmentId: 'dept-scm',
    justification: 'Raw coil safety stock dropped below reorder point for active pallet rack schedules.',
    requiresMdApproval: estimatedTotalBdt >= PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT,
    linkedRfqId: 'rfq-seed-1',
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced',
  };

  const steelVendors = params.vendors.filter((v) => v.materialCategory === 'Steel Coil & Sections');
  const v1 = steelVendors[0] || params.vendors[0] || {
    id: 'vnd-fallback-1',
    vendorCode: 'VND-STEEL-01',
    vendorName: 'BSRM Industrial Steel Supply',
  };
  const v2 = steelVendors[1] || params.vendors[1] || {
    id: 'vnd-fallback-2',
    vendorCode: 'VND-STEEL-02',
    vendorName: 'AKS Cold-Roll Mills Ltd.',
  };

  const rfq: ProcurementRfq = {
    id: 'rfq-seed-1',
    companyId,
    rfqCode: 'RFQ-2026-001',
    prId: pr.id,
    prCode: pr.prCode,
    title: pr.title,
    status: 'evaluated',
    closingDate: due,
    items,
    quotes: [
      {
        id: 'q-seed-1',
        vendorId: v1.id,
        vendorCode: v1.vendorCode,
        vendorName: v1.vendorName,
        linePrices: [
          { itemId: 'pri-seed-1', sku: 'MM-COIL-25MM', unitPriceBdt: 121, lineTotalBdt: 435_600 },
          { itemId: 'pri-seed-2', sku: 'MM-ANC-M12', unitPriceBdt: 80, lineTotalBdt: 25_600 },
        ],
        quotedSubtotalBdt: 461_200,
        freightBdt: 0,
        freightIncluded: true,
        vatPct: 15,
        grandTotalBdt: Math.round(461_200 * 1.15),
        leadTimeDays: 7,
        creditDays: 30,
        paymentTerms: '30 Days Post-GRN LC / Bank Transfer',
        warrantyMonths: 12,
        validUntil,
        quotationRef: 'QTN-BSRM-2026-114',
        notes: 'Mill test certificate EN 10204 3.1 included with every coil heat lot.',
        submittedAt: nowIso,
      },
      {
        id: 'q-seed-2',
        vendorId: v2.id,
        vendorCode: v2.vendorCode,
        vendorName: v2.vendorName,
        linePrices: [
          { itemId: 'pri-seed-1', sku: 'MM-COIL-25MM', unitPriceBdt: 132, lineTotalBdt: 475_200 },
          { itemId: 'pri-seed-2', sku: 'MM-ANC-M12', unitPriceBdt: 88, lineTotalBdt: 28_160 },
        ],
        quotedSubtotalBdt: 503_360,
        freightBdt: 14_000,
        freightIncluded: false,
        vatPct: 15,
        grandTotalBdt: Math.round((503_360 + 14_000) * 1.15),
        leadTimeDays: 12,
        creditDays: 15,
        paymentTerms: '50% Advance, 50% on Delivery',
        warrantyMonths: 6,
        validUntil,
        quotationRef: 'QTN-AKS-2026-089',
        notes: 'Freight extra from Chattogram depot.',
        submittedAt: nowIso,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced',
    publishToWebsite: true,
    publicTenderNote:
      'Deliverable to Gazipur Factory Gate (MinMax Rack Industry Ltd.). EN 10204 3.1 Mill Test Certificate mandatory with every heat batch.',
  };

  return { benchmarks, requisitions: [pr], rfqs: [rfq] };
}

export function buildDefaultVendorRfqFormConfig(
  nowIso = new Date().toISOString()
): import('./types').VendorRfqFormConfig {
  return {
    isPortalEnabled: true,
    portalTitleEn: 'Supplier & Vendor RFQ Submission Portal',
    portalTitleBn: 'ভেন্ডর ও সাপ্লায়ার RFQ দরপত্র পোর্টাল',
    introNoteEn:
      'Submit your official commercial quotation and compliance documents directly to MinMax Rack Industry Ltd. Procurement Desk. All submissions are timestamped and evaluated against live market benchmarks.',
    introNoteBn:
      'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড-এর প্রকিউরমেন্ট ডেস্কে সরাসরি আপনার অফিসিয়াল কোটেশন ও প্রয়োজনীয় ডকুমেন্ট জমা দিন। প্রতিটি দরপত্র বাজার দরের সাথে তুলনা করে মূল্যায়ন করা হবে।',
    termsNoteEn:
      'By submitting this quotation, your organization confirms prices remain valid for at least 14 days, materials meet stated EN/ISO specifications, and all attached certificates are authentic.',
    termsNoteBn:
      'দরপত্র জমা দেওয়ার মাধ্যমে আপনি নিশ্চিত করছেন যে উদ্ধৃত মূল্য কমপক্ষে ১৪ দিন বৈধ থাকবে এবং সংযুক্ত সকল সার্টিফিকেট ও তথ্য সঠিক।',
    customFields: [
      {
        id: 'cf_company_tin',
        labelEn: 'TIN / Tax Registration No.',
        labelBn: 'টিআইএন / ট্যাক্স নম্বর',
        type: 'text',
        required: true,
        placeholder: 'e.g., 1234-5678-9012',
        active: true,
      },
      {
        id: 'cf_bin_vat',
        labelEn: 'BIN / 13-Digit VAT Reg. No.',
        labelBn: 'বিআইএন / ১৩-সংখ্যার ভ্যাট নম্বর',
        type: 'text',
        required: true,
        placeholder: 'e.g., 001234567-0102',
        active: true,
      },
      {
        id: 'cf_mill_origin',
        labelEn: 'Material Origin / Mill Brand',
        labelBn: 'কাঁচামালের উৎস / মিল ব্র্যান্ড',
        type: 'text',
        required: false,
        placeholder: 'e.g., BSRM / AKS / Baosteel S235JR',
        active: true,
      },
      {
        id: 'cf_supply_capacity',
        labelEn: 'Monthly Supply Capacity',
        labelBn: 'মাসিক সরবরাহ সক্ষমতা',
        type: 'select',
        required: false,
        options: ['Up to 50 Tons / Month', '50 – 200 Tons / Month', '200+ Tons / Month', 'Accessories / Coatings Only'],
        active: true,
      },
      {
        id: 'cf_delivery_mode',
        labelEn: 'Delivery Mode to Gazipur Gate',
        labelBn: 'গাজীপুর ফ্যাক্টরি গেটে ডেলিভারি মাধ্যম',
        type: 'select',
        required: true,
        options: ['Vendor Covered Truck (Free)', 'Vendor Transport (Billed Extra)', 'Ex-Factory / Buyer Pickup'],
        active: true,
      },
    ],
    documentRequirements: [
      {
        id: 'doc_quotation',
        labelEn: 'Signed Commercial Quotation (PDF)',
        labelBn: 'স্বাক্ষরিত অফিসিয়াল কোটেশন (PDF)',
        description: 'Letterhead price sheet with unit rate, VAT & validity date.',
        required: true,
        acceptedFormats: '.pdf,.png,.jpg,.jpeg',
        maxSizeMb: 5,
        active: true,
      },
      {
        id: 'doc_trade_license',
        labelEn: 'Valid Trade License',
        labelBn: 'হালনাগাদ ট্রেড লাইসেন্স',
        description: 'Current fiscal year business registration copy.',
        required: true,
        acceptedFormats: '.pdf,.png,.jpg,.jpeg,.webp',
        maxSizeMb: 5,
        active: true,
      },
      {
        id: 'doc_bin_vat',
        labelEn: 'BIN / VAT & TIN Certificate',
        labelBn: 'বিআইএন / ভ্যাট ও টিআইএন সার্টিফিকেট',
        description: 'NBR VAT registration certificate.',
        required: true,
        acceptedFormats: '.pdf,.png,.jpg,.jpeg,.webp',
        maxSizeMb: 5,
        active: true,
      },
      {
        id: 'doc_mtc',
        labelEn: 'Mill Test Certificate (EN 10204 3.1)',
        labelBn: 'মিল টেস্ট সার্টিফিকেট (EN 10204 3.1)',
        description: 'Recommended for steel coil, structural beams & anchors.',
        required: false,
        acceptedFormats: '.pdf,.png,.jpg,.jpeg,.webp',
        maxSizeMb: 5,
        active: true,
      },
      {
        id: 'doc_iso',
        labelEn: 'ISO 9001 / Quality Certificate',
        labelBn: 'ISO 9001 / মান সনদ',
        description: 'Optional quality management or dealership authorization.',
        required: false,
        acceptedFormats: '.pdf,.png,.jpg,.jpeg,.webp',
        maxSizeMb: 5,
        active: true,
      },
    ],
    updatedAt: nowIso,
    updatedBy: 'Procurement Department',
  };
}

export function sanitizeVendorRfqFormConfig(
  raw: Partial<import('./types').VendorRfqFormConfig> | undefined,
  fallback: import('./types').VendorRfqFormConfig,
  updatedBy?: string
): import('./types').VendorRfqFormConfig {
  const validTypes = new Set(['text', 'email', 'tel', 'number', 'select', 'textarea']);
  const cleanStr = (v: unknown, fb: string, max = 600) => {
    const s = String(v ?? '').trim();
    return s ? s.slice(0, max) : fb;
  };
  const customFields = Array.isArray(raw?.customFields)
    ? raw!.customFields
        .filter((f) => f && (f.labelEn || f.labelBn))
        .slice(0, 20)
        .map((f, idx) => ({
          id: cleanStr(f.id, `cf_${Date.now()}_${idx}`, 48).replace(/[^a-zA-Z0-9_-]/g, '_'),
          labelEn: cleanStr(f.labelEn, f.labelBn || 'Field', 120),
          labelBn: cleanStr(f.labelBn, f.labelEn || 'ফিল্ড', 120),
          type: (validTypes.has(String(f.type)) ? f.type : 'text') as import('./types').VendorRfqFieldType,
          required: Boolean(f.required),
          placeholder: f.placeholder ? String(f.placeholder).trim().slice(0, 120) : undefined,
          options:
            f.type === 'select' && Array.isArray(f.options)
              ? f.options.map((o) => String(o || '').trim().slice(0, 80)).filter(Boolean).slice(0, 15)
              : undefined,
          active: f.active !== false,
        }))
    : fallback.customFields;

  const documentRequirements = Array.isArray(raw?.documentRequirements)
    ? raw!.documentRequirements
        .filter((d) => d && (d.labelEn || d.labelBn))
        .slice(0, 12)
        .map((d, idx) => ({
          id: cleanStr(d.id, `doc_${Date.now()}_${idx}`, 48).replace(/[^a-zA-Z0-9_-]/g, '_'),
          labelEn: cleanStr(d.labelEn, d.labelBn || 'Document', 120),
          labelBn: cleanStr(d.labelBn, d.labelEn || 'ডকুমেন্ট', 120),
          description: d.description ? String(d.description).trim().slice(0, 220) : undefined,
          required: Boolean(d.required),
          acceptedFormats: cleanStr(d.acceptedFormats, '.pdf,.png,.jpg,.jpeg,.webp', 60),
          maxSizeMb: Math.min(5, Math.max(1, Number(d.maxSizeMb) || 5)),
          active: d.active !== false,
        }))
    : fallback.documentRequirements;

  return {
    isPortalEnabled: raw?.isPortalEnabled !== undefined ? Boolean(raw.isPortalEnabled) : fallback.isPortalEnabled,
    portalTitleEn: cleanStr(raw?.portalTitleEn, fallback.portalTitleEn, 140),
    portalTitleBn: cleanStr(raw?.portalTitleBn, fallback.portalTitleBn, 140),
    introNoteEn: cleanStr(raw?.introNoteEn, fallback.introNoteEn, 600),
    introNoteBn: cleanStr(raw?.introNoteBn, fallback.introNoteBn, 600),
    termsNoteEn: cleanStr(raw?.termsNoteEn, fallback.termsNoteEn, 600),
    termsNoteBn: cleanStr(raw?.termsNoteBn, fallback.termsNoteBn, 600),
    customFields,
    documentRequirements,
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || fallback.updatedBy,
  };
}

export function toPublicVendorRfqSummary(
  rfq: ProcurementRfq
): import('./types').PublicVendorRfqSummary {
  return {
    id: rfq.id,
    rfqCode: rfq.rfqCode,
    prCode: rfq.prCode,
    title: rfq.title,
    closingDate: rfq.closingDate,
    publicTenderNote: rfq.publicTenderNote || undefined,
    items: (rfq.items || []).map((item) => ({
      id: item.id,
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      orderQty: item.shortfallQty > 0 ? item.shortfallQty : item.requiredQty,
    })),
    quotesCount: (rfq.quotes || []).length,
  };
}
