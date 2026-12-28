import type {
  PublicDesignReviewPayload,
  RackDesignBomItem,
  RackDesignChecklistItem,
  RackDesignCosting,
  RackDesignJob,
  RackDesignRevisionCategory,
  RackDesignSpecs,
  RackDesignStatus,
} from './types';

export const DESIGN_WORKFLOW_STAGES: Array<{
  id: string;
  labelEn: string;
  labelBn: string;
  statuses: RackDesignStatus[];
}> = [
  {
    id: 'intake',
    labelEn: '01. Intake',
    labelBn: '০১. ইনটেক',
    statuses: ['intake'],
  },
  {
    id: 'ai_draft',
    labelEn: '02. AI Draft',
    labelBn: '০২. এআই খসড়া',
    statuses: ['ai_drafting'],
  },
  {
    id: 'client_review',
    labelEn: '03. Client Review',
    labelBn: '০৩. ক্লায়েন্ট রিভিউ',
    statuses: ['awaiting_client_review', 'client_revision'],
  },
  {
    id: 'final_design',
    labelEn: '04. Final CAD',
    labelBn: '০৪. চূড়ান্ত ডিজাইন',
    statuses: ['client_approved', 'final_design'],
  },
  {
    id: 'costing',
    labelEn: '05. Costing',
    labelBn: '০৫. কস্টিং ও ছাড়',
    statuses: ['costing', 'md_returned'],
  },
  {
    id: 'md_factory',
    labelEn: '06. MD & Factory',
    labelBn: '০৬. এমডি ও কারখানা',
    statuses: ['pending_md_approval', 'md_approved', 'released_to_factory', 'rejected'],
  },
];

export const MARKETING_DISCOUNT_AUTHORITY_PCT = 5;
export const MINIMUM_GROSS_MARGIN_PCT = 15;

export function getStatusLabel(status: RackDesignStatus, lang: 'en' | 'bn' = 'en'): string {
  const labels: Record<RackDesignStatus, { en: string; bn: string }> = {
    intake: { en: 'Intake', bn: 'নতুন ইনটেক' },
    ai_drafting: { en: 'AI Drafting', bn: 'এআই খসড়া তৈরি' },
    awaiting_client_review: { en: 'Awaiting Client', bn: 'ক্লায়েন্ট রিভিউ অপেক্ষায়' },
    client_revision: { en: 'Client Revision', bn: 'ক্লায়েন্ট সংশোধন' },
    client_approved: { en: 'Client Approved', bn: 'ক্লায়েন্ট অনুমোদিত' },
    final_design: { en: 'Final Engineering', bn: 'চূড়ান্ত ডিজাইন চলছে' },
    costing: { en: 'Costing & Discount', bn: 'কস্টিং ও ডিসকাউন্ট' },
    pending_md_approval: { en: 'Pending MD Sign-Off', bn: 'এমডি অনুমোদন অপেক্ষায়' },
    md_returned: { en: 'Returned by MD', bn: 'এমডি কর্তৃক ফেরত' },
    md_approved: { en: 'MD Approved', bn: 'এমডি অনুমোদিত' },
    rejected: { en: 'Rejected / Hold', bn: 'বাতিল / স্থগিত' },
    released_to_factory: { en: 'Released to Factory', bn: 'কারখানায় প্রেরিত' },
  };
  return labels[status]?.[lang] || status;
}

export function getRevisionCategoryLabel(
  cat: RackDesignRevisionCategory | undefined,
  lang: 'en' | 'bn' = 'en',
): string {
  const map: Record<RackDesignRevisionCategory, { en: string; bn: string }> = {
    height_levels: { en: 'Height / Levels', bn: 'উচ্চতা / লেভেল' },
    aisle_width: { en: 'Aisle Width', bn: 'আইল প্রস্থ' },
    capacity_beam: { en: 'Load / Beam', bn: 'লোড / বিম' },
    color_finish: { en: 'Color / Finish', bn: 'রঙ / ফিনিশ' },
    safety_guards: { en: 'Safety Guards', bn: 'সেফটি গার্ড' },
    layout_orientation: { en: 'Layout Direction', bn: 'লেআউট বিন্যাস' },
    other: { en: 'Other Note', bn: 'অন্যান্য' },
  };
  return cat ? map[cat]?.[lang] || cat : lang === 'bn' ? 'সাধারণ' : 'General';
}

export function getStageIndexForStatus(status: RackDesignStatus): number {
  const idx = DESIGN_WORKFLOW_STAGES.findIndex((s) => s.statuses.includes(status));
  return idx >= 0 ? idx : 0;
}

export function createDefaultEngineeringChecklist(): RackDesignChecklistItem[] {
  return [
    {
      id: 'chk-deflection',
      labelEn: 'Beam deflection verified <= L/200 under full UDL',
      labelBn: 'পূর্ণ লোডে বিম ডিফ্লেকশন L/200 সীমার মধ্যে যাচাইকৃত',
      checked: false,
    },
    {
      id: 'chk-upright-fos',
      labelEn: 'Upright frame buckling & load factor of safety >= 1.50',
      labelBn: 'আপরাইট ফ্রেম বাকলিং ও সেফটি ফ্যাক্টর >= ১.৫০ নিশ্চিত',
      checked: false,
    },
    {
      id: 'chk-floor-anchor',
      labelEn: 'Floor slab anchor bolts & baseplate bearing checked',
      labelBn: 'ফ্লোর অ্যাঙ্কর বোল্ট ও বেসপ্লেট বিয়ারিং যাচাইকৃত',
      checked: false,
    },
    {
      id: 'chk-aisle',
      labelEn: 'Forklift turning radius & aisle clearance confirmed',
      labelBn: 'ফর্কলিফট টার্নিং রেডিয়াস ও আইল ক্লিয়ারেন্স নিশ্চিত',
      checked: false,
    },
    {
      id: 'chk-safety',
      labelEn: 'Column guards, row spacers & load notice plaques included',
      labelBn: 'কলাম গার্ড, রো স্পেসার ও লোড নোটিশ প্লেট যুক্ত',
      checked: false,
    },
  ];
}

export function estimateRackBom(specs: RackDesignSpecs): {
  items: RackDesignBomItem[];
  totalSteelWeightKg: number;
  estimatedMaterialCostBdt: number;
} {
  const rows = Math.max(1, Math.round(specs.rows || 1));
  const bays = Math.max(1, Math.round(specs.bays || 1));
  const levels = Math.max(1, Math.round(specs.levels || 1));
  const bayW = Math.max(1000, Number(specs.bayWidthMm || 2700));
  const depth = Math.max(400, Number(specs.rackDepthMm || 1100));
  const height = Math.max(1800, Number(specs.clearHeightMm || 6000));
  const load = Math.max(200, Number(specs.loadPerLevelKg || 2000));

  const uprights = rows * (bays + 1);
  const beamPairs = rows * bays * levels;
  const totalBeams = beamPairs * 2;
  const baseplates = uprights * 2;
  const anchorBolts = baseplates * 2;
  const rowSpacers = Math.max(0, Math.floor(rows / 2) * (bays + 1) * Math.max(2, Math.floor(height / 2000)));
  const uprightProtectors = rows * 2;
  const deckingQty = specs.deckingType === 'None (Open Pallet)' ? 0 : beamPairs;

  // Approximate engineering weight calculation (kg)
  const heightM = height / 1000;
  const beamLenM = bayW / 1000;
  const depthM = depth / 1000;
  const loadFactor = Math.min(2.2, Math.max(0.75, load / 2000));

  const uprightUnitKg = Number((heightM * 8.6 * loadFactor + depthM * 3.8).toFixed(1));
  const beamUnitKg = Number((beamLenM * 6.4 * Math.sqrt(loadFactor)).toFixed(1));
  const accessoryKg = Number((baseplates * 1.4 + rowSpacers * 1.6 + uprightProtectors * 3.5).toFixed(1));

  const steelRatePerKg = specs.steelGrade === 'S355JR' ? 162 : specs.steelGrade === 'S235JR' ? 148 : 142;

  const items: RackDesignBomItem[] = [
    {
      sku: `MM-UPR-${Math.round(height / 100)}`,
      name: `Upright Frame Assembly (${height}×${depth} mm, ${specs.steelGrade})`,
      qty: uprights,
      unit: 'pcs',
      unitCostBdt: Math.round(uprightUnitKg * steelRatePerKg),
      workCenter: 'Line 1 · Roll Forming & Punch',
    },
    {
      sku: `MM-BEM-${Math.round(bayW)}`,
      name: `Box Load Beam (${bayW} mm, ${load} kg/level UDL)`,
      qty: totalBeams,
      unit: 'pcs',
      unitCostBdt: Math.round(beamUnitKg * steelRatePerKg),
      workCenter: 'Line 2 · Robotic Welding',
    },
    {
      sku: 'MM-BP-STD',
      name: 'Heavy-Duty Baseplate & Anchor Kit',
      qty: baseplates,
      unit: 'sets',
      unitCostBdt: 380,
      workCenter: 'Line 3 · Plate Punch & Hardware',
    },
    {
      sku: 'MM-GRD-COL',
      name: 'Safety Upright Protector (400 mm)',
      qty: uprightProtectors,
      unit: 'pcs',
      unitCostBdt: 950,
      workCenter: 'Line 4 · Powder Coating',
    },
  ];

  if (rowSpacers > 0) {
    items.push({
      sku: 'MM-SPC-ROW',
      name: 'Back-to-Back Row Spacer Tie',
      qty: rowSpacers,
      unit: 'pcs',
      unitCostBdt: 260,
      workCenter: 'Line 3 · Plate Punch & Hardware',
    });
  }

  if (deckingQty > 0) {
    items.push({
      sku: 'MM-DCK-LVL',
      name: `${specs.deckingType} Decking Panel Set`,
      qty: deckingQty,
      unit: 'sets',
      unitCostBdt: Math.round(beamLenM * depthM * 1650),
      workCenter: 'Line 3 · Fabrication & Mesh',
    });
  }

  const totalSteelWeightKg = Math.round(
    uprights * uprightUnitKg + totalBeams * beamUnitKg + accessoryKg + (anchorBolts * 0.18),
  );
  const estimatedMaterialCostBdt = items.reduce((sum, item) => sum + item.qty * item.unitCostBdt, 0);

  return { items, totalSteelWeightKg, estimatedMaterialCostBdt };
}

export function createDefaultCosting(specs: RackDesignSpecs): RackDesignCosting {
  const est = estimateRackBom(specs);
  const steelRate = specs.steelGrade === 'S355JR' ? 162 : specs.steelGrade === 'S235JR' ? 148 : 142;
  const steelCost = est.totalSteelWeightKg * steelRate;
  const powderCoating = Math.round(est.totalSteelWeightKg * 26);
  const labor = Math.round(est.totalSteelWeightKg * 22);
  const hardware = Math.round(specs.rows * (specs.bays + 1) * 950);
  const transportInstall = Math.round(Math.max(45000, est.totalSteelWeightKg * 14));
  const overhead = Math.round((steelCost + powderCoating + labor) * 0.08);
  const totalCost = steelCost + powderCoating + labor + hardware + transportInstall + overhead;
  const selling = Math.round(totalCost * 1.28);

  return {
    steelWeightKg: est.totalSteelWeightKg,
    steelRatePerKgBdt: steelRate,
    powderCoatingBdt: powderCoating,
    fabricationLaborBdt: labor,
    hardwareAccessoriesBdt: hardware,
    transportInstallBdt: transportInstall,
    overheadEngineeringBdt: overhead,
    proposedSellingPriceBdt: selling,
    discountPct: 0,
    discountBdt: 0,
    vatPct: 15,
    currency: 'BDT',
    paymentTerms: '50% advance with PO, 40% prior to dispatch, 10% on installation handover',
    deliveryDays: 28,
    validityDays: 15,
    costingNotes: '',
  };
}

export interface ComputedDesignFinancials {
  steelCostBdt: number;
  totalManufacturingCostBdt: number;
  grossSellingPriceBdt: number;
  effectiveDiscountBdt: number;
  effectiveDiscountPct: number;
  taxableAmountBdt: number;
  vatAmountBdt: number;
  grandTotalBdt: number;
  grossProfitBdt: number;
  grossMarginPct: number;
  requiresMdDiscountApproval: boolean;
  belowMarginFloor: boolean;
}

export function computeDesignCosting(
  costing: RackDesignCosting,
  mdOverrideDiscountPct?: number | null,
): ComputedDesignFinancials {
  const steelCostBdt = Math.max(0, Math.round((costing.steelWeightKg || 0) * (costing.steelRatePerKgBdt || 0)));
  const totalManufacturingCostBdt = Math.round(
    steelCostBdt +
      Math.max(0, costing.powderCoatingBdt || 0) +
      Math.max(0, costing.fabricationLaborBdt || 0) +
      Math.max(0, costing.hardwareAccessoriesBdt || 0) +
      Math.max(0, costing.transportInstallBdt || 0) +
      Math.max(0, costing.overheadEngineeringBdt || 0),
  );
  const grossSellingPriceBdt = Math.max(0, Math.round(costing.proposedSellingPriceBdt || 0));

  let effectiveDiscountBdt = 0;
  let effectiveDiscountPct = 0;
  if (typeof mdOverrideDiscountPct === 'number' && !Number.isNaN(mdOverrideDiscountPct)) {
    effectiveDiscountPct = Math.min(40, Math.max(0, mdOverrideDiscountPct));
    effectiveDiscountBdt = Math.round((grossSellingPriceBdt * effectiveDiscountPct) / 100);
  } else if ((costing.discountPct || 0) > 0) {
    effectiveDiscountPct = Math.min(40, Math.max(0, costing.discountPct));
    effectiveDiscountBdt = Math.round((grossSellingPriceBdt * effectiveDiscountPct) / 100);
  } else if ((costing.discountBdt || 0) > 0) {
    effectiveDiscountBdt = Math.min(grossSellingPriceBdt, Math.round(costing.discountBdt));
    effectiveDiscountPct =
      grossSellingPriceBdt > 0 ? Number(((effectiveDiscountBdt / grossSellingPriceBdt) * 100).toFixed(2)) : 0;
  }

  const taxableAmountBdt = Math.max(0, grossSellingPriceBdt - effectiveDiscountBdt);
  const vatAmountBdt = Math.round((taxableAmountBdt * Math.max(0, costing.vatPct || 0)) / 100);
  const grandTotalBdt = taxableAmountBdt + vatAmountBdt;
  const grossProfitBdt = taxableAmountBdt - totalManufacturingCostBdt;
  const grossMarginPct =
    taxableAmountBdt > 0 ? Number(((grossProfitBdt / taxableAmountBdt) * 100).toFixed(1)) : 0;

  return {
    steelCostBdt,
    totalManufacturingCostBdt,
    grossSellingPriceBdt,
    effectiveDiscountBdt,
    effectiveDiscountPct,
    taxableAmountBdt,
    vatAmountBdt,
    grandTotalBdt,
    grossProfitBdt,
    grossMarginPct,
    requiresMdDiscountApproval: effectiveDiscountPct > MARKETING_DISCOUNT_AUTHORITY_PCT,
    belowMarginFloor: grossMarginPct < MINIMUM_GROSS_MARGIN_PCT,
  };
}

export function buildRackDesignPrompt(
  job: Pick<RackDesignJob, 'projectTitle' | 'specs' | 'designPrompt'>,
  revisionFeedback?: string,
): string {
  const s = job.specs;
  const safety = s.safetyAccessories.length > 0 ? s.safetyAccessories.join(', ') : 'column guards and row spacers';
  const base = [
    `Photorealistic architectural 3D concept rendering of a modern industrial warehouse storage facility featuring ${s.systemType} racking system for "${job.projectTitle}".`,
    `Configuration: ${s.rows} rack row(s), ${s.bays} connected bays per row, ${s.levels} beam storage levels.`,
    `Dimensions: warehouse bay width ${s.bayWidthMm} mm, depth ${s.rackDepthMm} mm, clear height ${s.clearHeightMm} mm, forklift aisle width ${s.aisleWidthMm} mm.`,
    `Structural spec: ${s.steelGrade} steel upright frames and box beams rated for ${s.loadPerLevelKg} kg per level UDL, decking: ${s.deckingType}.`,
    `Finish & branding aesthetic: ${s.finishColor}, clean crisp industrial epoxy concrete floor with yellow aisle safety lines, bright diffused LED high-bay warehouse lighting.`,
    `Safety elements: ${safety}.`,
    `Perspective: three-quarter isometric elevated view showing clear rack geometry, realistic loaded wooden pallets (partially populated so steel beams remain visible), clean engineering concept presentation style.`,
    `Do NOT draw any text labels, logos, watermarks, or overlaid UI buttons in the image.`,
  ];

  if (job.designPrompt?.trim()) {
    base.push(`Additional design brief: ${job.designPrompt.trim()}`);
  }
  if (s.siteConstraints?.trim()) {
    base.push(`Site constraints to respect: ${s.siteConstraints.trim()}`);
  }
  if (revisionFeedback?.trim()) {
    base.push(
      `Apply these exact client revision changes while keeping the rest of the warehouse concept cohesive: ${revisionFeedback.trim()}`,
    );
  }

  return base.join(' ');
}

export function computeDaysOpen(createdAt: string): number {
  const ms = Date.now() - new Date(createdAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

export function canViewInternalDesignCosting(
  viewer: { role: string; departmentId?: string },
): boolean {
  if (viewer.role === 'MD' || viewer.role === 'DIRECTOR' || viewer.role === 'INTERNAL_AUDIT') {
    return true;
  }
  const dept = String(viewer.departmentId || '').toLowerCase();
  if (dept.includes('finance') || dept.includes('account')) {
    return viewer.role === 'DEPT_HEAD' || viewer.role === 'SECTION_LEAD';
  }
  return false;
}

export function sanitizeDesignJobForViewer(
  job: RackDesignJob,
  viewer: { role: string; departmentId?: string },
): RackDesignJob {
  if (canViewInternalDesignCosting(viewer)) {
    return job;
  }
  return {
    ...job,
    bomItems: job.bomItems.map((b) => ({
      ...b,
      unitCostBdt: 0,
    })),
    costing: {
      ...job.costing,
      steelRatePerKgBdt: 0,
      powderCoatingBdt: 0,
      fabricationLaborBdt: 0,
      hardwareAccessoriesBdt: 0,
      transportInstallBdt: 0,
      overheadEngineeringBdt: 0,
      costingNotes: '',
    },
  };
}

export function toPublicDesignReviewPayload(job: RackDesignJob): PublicDesignReviewPayload {
  const token = job.clientReviewToken || '';
  const mdReleased = job.status === 'md_approved' || job.status === 'released_to_factory';
  const fin = mdReleased ? computeDesignCosting(job.costing, job.mdOverrideDiscountPct) : null;

  return {
    jobCode: job.jobCode,
    projectTitle: job.projectTitle,
    companyName: job.companyName,
    clientName: job.clientName,
    siteLocation: job.siteLocation,
    status: job.status,
    specs: job.specs,
    activeDraftVersion: job.activeDraftVersion,
    drafts: job.draftVersions.map((d) => ({
      version: d.version,
      source: d.source,
      previewUrl: `/api/design-studio/client-preview/${encodeURIComponent(token)}/${encodeURIComponent(d.watermarkedFilename)}`,
      watermarkLabel: d.watermarkLabel,
      createdAt: d.createdAt,
      revisionContext: d.revisionContext,
    })),
    feedbackLog: job.feedbackLog
      .filter(
        (f): f is typeof f & { actor: 'client' | 'marketing'; decision: 'revision_requested' | 'draft_approved' } =>
          (f.actor === 'client' || f.actor === 'marketing') &&
          (f.decision === 'revision_requested' || f.decision === 'draft_approved'),
      )
      .map((f) => ({
        id: f.id,
        version: f.version,
        actor: f.actor,
        actorName: f.actorName,
        decision: f.decision,
        category: f.category,
        message: f.message,
        createdAt: f.createdAt,
      })),
    clientApprovedAt: job.clientApprovedAt || null,
    clientApprovedByName: job.clientApprovedByName || null,
    clientApprovedVersion: job.clientApprovedVersion || null,
    tokenExpiresAt: job.clientReviewTokenExpiresAt || null,
    approvedCustomerOffer:
      mdReleased && fin
        ? {
            currency: job.costing.currency,
            quotedSubtotalBdt: fin.grossSellingPriceBdt,
            discountPct: fin.effectiveDiscountPct,
            discountBdt: fin.effectiveDiscountBdt,
            netBeforeVatBdt: fin.taxableAmountBdt,
            vatPct: job.costing.vatPct,
            vatAmountBdt: fin.vatAmountBdt,
            grandTotalBdt: fin.grandTotalBdt,
            deliveryDays: job.costing.deliveryDays,
            validityDays: job.costing.validityDays,
            paymentTerms: job.costing.paymentTerms,
            mdApprovedAt: job.mdDecisionAt || job.updatedAt,
          }
        : null,
  };
}

export function parseConfiguratorLeadSpecs(lead: {
  productInterest?: string;
  configSummary?: string;
  notes?: string;
}): Partial<RackDesignSpecs> {
  const summary = `${lead.configSummary || ''} ${lead.productInterest || ''}`;
  const out: Partial<RackDesignSpecs> = {};

  if (/drive[\s-]*in/i.test(summary)) out.systemType = 'Drive-In / Drive-Through';
  else if (/longspan/i.test(summary)) out.systemType = 'Heavy Duty Longspan';
  else if (/cantilever/i.test(summary)) out.systemType = 'Cantilever';
  else if (/mezzanine/i.test(summary)) out.systemType = 'Mezzanine Floor';
  else if (/slotted|shelv/i.test(summary)) out.systemType = 'Slotted Angle / Shelving';
  else if (/selective|double[\s-]*deep/i.test(summary)) out.systemType = 'Selective Pallet';

  const baysMatch = summary.match(/(\d+)\s*bays?/i);
  if (baysMatch) out.bays = Math.max(1, Math.min(40, Number(baysMatch[1])));

  const levelsMatch = summary.match(/(\d+)\s*levels?/i);
  if (levelsMatch) out.levels = Math.max(1, Math.min(12, Number(levelsMatch[1])));

  const dimsMatch = summary.match(/(\d{3,5})\s*[x×]\s*(\d{3,5})\s*[x×]\s*(\d{3,5})\s*mm/i);
  if (dimsMatch) {
    out.bayWidthMm = Number(dimsMatch[1]);
    out.rackDepthMm = Number(dimsMatch[2]);
    out.clearHeightMm = Number(dimsMatch[3]);
  }

  const loadMatch = summary.match(/@\s*(\d{2,6})\s*kg/i);
  if (loadMatch) out.loadPerLevelKg = Number(loadMatch[1]);

  if (lead.notes?.trim()) {
    out.siteConstraints = lead.notes.trim().slice(0, 300);
  }
  return out;
}

