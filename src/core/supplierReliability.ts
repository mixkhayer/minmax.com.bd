import {
  Employee,
  NotificationItem,
  VendorMaterialCategory,
  VendorReliabilityRecord,
} from './types';

export const SLA_ON_TIME_THRESHOLD_PCT = 92;
export const TOP_PERFORMER_ON_TIME_MIN_PCT = 95;
export const TOP_PERFORMER_DEFECT_MAX_PCT = 1;
export type VendorReliabilityTier = 'Preferred' | 'Watchlist' | 'Critical';
export type VendorSortMode = 'reliability' | 'lowest_on_time' | 'highest_defect';
export type VendorRankingFilter = 'all' | 'top_performers' | 'below_sla';

export interface VendorSlaBreach {
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  materialCategory: VendorMaterialCategory;
  onTimeDeliveryPct: number;
  defectRatePct: number;
  deficitPct: number;
  severity: 'warning' | 'critical';
  lastDeliveryAt: string;
}

export interface VendorReliabilityMetric {
  id: string;
  vendorCode: string;
  vendorName: string;
  shortName: string;
  materialCategory: VendorMaterialCategory;
  location: string;
  totalDeliveries: number;
  onTimeDeliveries: number;
  onTimeDeliveryPct: number;
  totalUnitsSupplied: number;
  defectiveUnits: number;
  defectRatePct: number;
  avgLeadTimeDays: number;
  reliabilityScore: number;
  tier: VendorReliabilityTier;
  lastDeliveryAt: string;
}

export interface SupplyChainReliabilitySummary {
  vendorCount: number;
  totalDeliveries: number;
  avgOnTimeDeliveryPct: number;
  weightedDefectRatePct: number;
  preferredVendorCount: number;
}

export function buildShortVendorName(name: string): string {
  const cleaned = name
    .replace(/\b(Ltd\.?|Limited|Mill|Section|Shapes|BD|Coatings|Strip|Wire|Anchors|Structural|Coil|Fasteners|Ispat|Powder|Zinc|Mesh)\b/gi, '')
    .replace(/&/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.split(/\s+/)[0] || name;
  if (words.length >= 2 && `${words[0]} ${words[1]}`.length <= 10) {
    return `${words[0]} ${words[1]}`;
  }
  return words[0];
}

export function computeVendorTier(onTimePct: number, defectRatePct: number): VendorReliabilityTier {
  if (onTimePct >= SLA_ON_TIME_THRESHOLD_PCT && defectRatePct <= 2.0) return 'Preferred';
  if (onTimePct >= 82 && defectRatePct <= 4.0) return 'Watchlist';
  return 'Critical';
}

export function buildVendorReliabilityMetrics(
  vendors: VendorReliabilityRecord[],
  categoryFilter: 'all' | VendorMaterialCategory = 'all',
  sortBy: VendorSortMode = 'reliability'
): VendorReliabilityMetric[] {
  const scoped = vendors.filter(
    (v) => categoryFilter === 'all' || v.materialCategory === categoryFilter
  );

  const computed = scoped.map((v) => {
    const totalDeliveries = Math.max(1, v.totalDeliveries);
    const onTimeDeliveries = Math.max(0, Math.min(totalDeliveries, v.onTimeDeliveries));
    const onTimeDeliveryPct = Number(((onTimeDeliveries / totalDeliveries) * 100).toFixed(1));

    const totalUnitsSupplied = Math.max(1, v.totalUnitsSupplied);
    const defectiveUnits = Math.max(0, Math.min(totalUnitsSupplied, v.defectiveUnits));
    const defectRatePct = Number(((defectiveUnits / totalUnitsSupplied) * 100).toFixed(2));

    // Reliability composite: weighted heavily by On-Time Delivery % minus defect penalty
    const reliabilityScore = Number(
      Math.max(0, Math.min(100, onTimeDeliveryPct - defectRatePct * 4.5)).toFixed(1)
    );

    return {
      id: v.id,
      vendorCode: v.vendorCode,
      vendorName: v.vendorName,
      shortName: buildShortVendorName(v.vendorName),
      materialCategory: v.materialCategory,
      location: v.location,
      totalDeliveries,
      onTimeDeliveries,
      onTimeDeliveryPct,
      totalUnitsSupplied,
      defectiveUnits,
      defectRatePct,
      avgLeadTimeDays: v.avgLeadTimeDays,
      reliabilityScore,
      tier: computeVendorTier(onTimeDeliveryPct, defectRatePct),
      lastDeliveryAt: v.lastDeliveryAt,
    };
  });

  if (sortBy === 'lowest_on_time') {
    return computed.sort((a, b) => a.onTimeDeliveryPct - b.onTimeDeliveryPct);
  }
  if (sortBy === 'highest_defect') {
    return computed.sort((a, b) => b.defectRatePct - a.defectRatePct);
  }
  return computed.sort((a, b) => b.reliabilityScore - a.reliabilityScore);
}

export function isTopPerformerVendor(
  metric: Pick<VendorReliabilityMetric, 'onTimeDeliveryPct' | 'defectRatePct'>
): boolean {
  return (
    metric.onTimeDeliveryPct > TOP_PERFORMER_ON_TIME_MIN_PCT &&
    metric.defectRatePct < TOP_PERFORMER_DEFECT_MAX_PCT
  );
}

export function filterVendorMetricsByRanking(
  metrics: VendorReliabilityMetric[],
  rankingFilter: VendorRankingFilter = 'all'
): VendorReliabilityMetric[] {
  if (rankingFilter === 'top_performers') {
    return metrics.filter(isTopPerformerVendor);
  }
  if (rankingFilter === 'below_sla') {
    return metrics.filter((m) => m.onTimeDeliveryPct < SLA_ON_TIME_THRESHOLD_PCT);
  }
  return metrics;
}

export function summarizeVendorReliability(
  metrics: VendorReliabilityMetric[]
): SupplyChainReliabilitySummary {
  if (metrics.length === 0) {
    return {
      vendorCount: 0,
      totalDeliveries: 0,
      avgOnTimeDeliveryPct: 0,
      weightedDefectRatePct: 0,
      preferredVendorCount: 0,
    };
  }

  const totalDeliveries = metrics.reduce((sum, m) => sum + m.totalDeliveries, 0);
  const totalOnTime = metrics.reduce((sum, m) => sum + m.onTimeDeliveries, 0);
  const totalUnits = metrics.reduce((sum, m) => sum + m.totalUnitsSupplied, 0);
  const totalDefects = metrics.reduce((sum, m) => sum + m.defectiveUnits, 0);

  return {
    vendorCount: metrics.length,
    totalDeliveries,
    avgOnTimeDeliveryPct:
      totalDeliveries > 0 ? Number(((totalOnTime / totalDeliveries) * 100).toFixed(1)) : 0,
    weightedDefectRatePct:
      totalUnits > 0 ? Number(((totalDefects / totalUnits) * 100).toFixed(2)) : 0,
    preferredVendorCount: metrics.filter((m) => m.tier === 'Preferred').length,
  };
}

export function recordVendorDeliveryInspection(
  vendor: VendorReliabilityRecord,
  input: {
    deliveredOnTime: boolean;
    unitsReceived: number;
    defectiveUnits: number;
    nowIso?: string;
  }
): VendorReliabilityRecord {
  const nowIso = input.nowIso || new Date().toISOString();
  const safeUnits = Math.max(1, Math.round(input.unitsReceived));
  const safeDefects = Math.max(0, Math.min(safeUnits, Math.round(input.defectiveUnits)));

  const totalDeliveries = vendor.totalDeliveries + 1;
  const onTimeDeliveries = vendor.onTimeDeliveries + (input.deliveredOnTime ? 1 : 0);
  const totalUnitsSupplied = vendor.totalUnitsSupplied + safeUnits;
  const defectiveUnits = vendor.defectiveUnits + safeDefects;

  return {
    ...vendor,
    totalDeliveries,
    onTimeDeliveries,
    totalUnitsSupplied,
    defectiveUnits,
    onTimeDeliveryPct: Number(((onTimeDeliveries / totalDeliveries) * 100).toFixed(1)),
    defectRatePct: Number(((defectiveUnits / totalUnitsSupplied) * 100).toFixed(2)),
    lastDeliveryAt: nowIso,
    updatedAt: nowIso,
  };
}

export function selectProcurementManagers(employees: Employee[]): Employee[] {
  return employees.filter((e) => {
    if (e.status !== 'active' || e.isVacant) return false;
    if (e.departmentId === 'dept-scm' && e.role === 'DEPT_HEAD') return true;
    if (e.subDepartmentId === 'sub-scm-prc' && (e.role === 'SECTION_LEAD' || e.role === 'DEPT_HEAD')) {
      return true;
    }
    return (
      /procurement/i.test(e.positionTitleEn) &&
      (e.role === 'DEPT_HEAD' || e.role === 'SECTION_LEAD' || e.role === 'DIRECTOR')
    );
  });
}

export function evaluateVendorSlaBreaches(
  vendors: VendorReliabilityRecord[],
  thresholdPct = SLA_ON_TIME_THRESHOLD_PCT
): VendorSlaBreach[] {
  return vendors
    .map((v) => {
      const total = Math.max(1, v.totalDeliveries);
      const onTime = Math.max(0, Math.min(total, v.onTimeDeliveries));
      const pct = Number(((onTime / total) * 100).toFixed(1));
      const units = Math.max(1, v.totalUnitsSupplied);
      const defectPct = Number(((Math.max(0, v.defectiveUnits) / units) * 100).toFixed(2));
      return { v, pct, defectPct };
    })
    .filter((entry) => entry.pct < thresholdPct)
    .map(({ v, pct, defectPct }) => ({
      vendorId: v.id,
      vendorCode: v.vendorCode,
      vendorName: v.vendorName,
      materialCategory: v.materialCategory,
      onTimeDeliveryPct: pct,
      defectRatePct: defectPct,
      deficitPct: Number((thresholdPct - pct).toFixed(1)),
      severity: (pct < 82 ? 'critical' : 'warning') as 'critical' | 'warning',
      lastDeliveryAt: v.lastDeliveryAt,
    }))
    .sort((a, b) => a.onTimeDeliveryPct - b.onTimeDeliveryPct);
}

export function buildVendorThresholdNotifications(input: {
  vendor: VendorReliabilityRecord;
  previousOnTimePct: number;
  deliveredOnTime: boolean;
  employees: Employee[];
  existingNotifications: NotificationItem[];
  thresholdPct?: number;
  nowIso?: string;
}): NotificationItem[] {
  const thresholdPct = input.thresholdPct ?? SLA_ON_TIME_THRESHOLD_PCT;
  const nowIso = input.nowIso || new Date().toISOString();
  const { vendor, previousOnTimePct, deliveredOnTime } = input;

  if (vendor.onTimeDeliveryPct >= thresholdPct) {
    return [];
  }

  const crossedBelow = previousOnTimePct >= thresholdPct && vendor.onTimeDeliveryPct < thresholdPct;
  const worsenedBelow = !deliveredOnTime && vendor.onTimeDeliveryPct < previousOnTimePct;
  const managers = selectProcurementManagers(input.employees);
  if (managers.length === 0) return [];

  const created: NotificationItem[] = [];
  for (const mgr of managers) {
    const hasUnreadForVendor = input.existingNotifications.some(
      (n) =>
        n.recipientId === mgr.id &&
        n.category === 'sla_alert' &&
        n.linkEntityId === vendor.id &&
        !n.read
    );

    if (!crossedBelow && !worsenedBelow && hasUnreadForVendor) {
      continue;
    }

    const severityLabel = vendor.onTimeDeliveryPct < 82 ? 'CRITICAL' : 'WARNING';
    const gapPct = Number((thresholdPct - vendor.onTimeDeliveryPct).toFixed(1));
    created.push({
      id: `notif-sla-${vendor.id}-${mgr.id}-${Date.now()}-${created.length}`,
      recipientId: mgr.id,
      titleEn: `[${severityLabel}] Vendor SLA < ${thresholdPct}%: ${vendor.vendorName}`,
      titleBn: `[সতর্কতা] সরবরাহকারী SLA ${thresholdPct}% এর নিচে: ${vendor.vendorName}`,
      bodyEn: `${vendor.vendorCode} (${vendor.materialCategory}) on-time delivery is ${vendor.onTimeDeliveryPct}% (${gapPct}% below ${thresholdPct}% SLA; defect rate ${vendor.defectRatePct}%). Review backup allocation or CAPA.`,
      bodyBn: `${vendor.vendorCode}-এর সময়মতো ডেলিভারি হার ${vendor.onTimeDeliveryPct}% (নির্ধারিত ${thresholdPct}% SLA থেকে ${gapPct}% কম; ত্রুটির হার ${vendor.defectRatePct}%)। অনুগ্রহ করে ক্রয় পর্যালোচনা করুন।`,
      category: 'sla_alert',
      read: false,
      linkModule: 'supply-chain',
      linkEntityId: vendor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    });
  }

  return created;
}

export function reconcileAllVendorSlaAlerts(input: {
  vendors: VendorReliabilityRecord[];
  employees: Employee[];
  existingNotifications: NotificationItem[];
  thresholdPct?: number;
  forceNotifyUnread?: boolean;
  nowIso?: string;
}): NotificationItem[] {
  const thresholdPct = input.thresholdPct ?? SLA_ON_TIME_THRESHOLD_PCT;
  const nowIso = input.nowIso || new Date().toISOString();
  const breaches = evaluateVendorSlaBreaches(input.vendors, thresholdPct);
  const managers = selectProcurementManagers(input.employees);
  if (breaches.length === 0 || managers.length === 0) return [];

  const created: NotificationItem[] = [];
  for (const breach of breaches) {
    for (const mgr of managers) {
      const alreadyExists = input.existingNotifications.some(
        (n) =>
          n.recipientId === mgr.id &&
          n.category === 'sla_alert' &&
          n.linkEntityId === breach.vendorId &&
          (!input.forceNotifyUnread ? true : !n.read)
      );
      if (alreadyExists) continue;

      const severityLabel = breach.severity === 'critical' ? 'CRITICAL' : 'WARNING';
      created.push({
        id: `notif-sla-${breach.vendorId}-${mgr.id}-${Date.now()}-${created.length}`,
        recipientId: mgr.id,
        titleEn: `[${severityLabel}] Vendor SLA < ${thresholdPct}%: ${breach.vendorName}`,
        titleBn: `[সতর্কতা] সরবরাহকারী SLA ${thresholdPct}% এর নিচে: ${breach.vendorName}`,
        bodyEn: `${breach.vendorCode} (${breach.materialCategory}) on-time delivery is ${breach.onTimeDeliveryPct}% (${breach.deficitPct}% below ${thresholdPct}% SLA; defect rate ${breach.defectRatePct}%).`,
        bodyBn: `${breach.vendorCode}-এর সময়মতো ডেলিভারি হার ${breach.onTimeDeliveryPct}% (নির্ধারিত ${thresholdPct}% SLA থেকে ${breach.deficitPct}% কম)।`,
        category: 'sla_alert',
        read: false,
        linkModule: 'supply-chain',
        linkEntityId: breach.vendorId,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncStatus: 'synced',
      });
    }
  }
  return created;
}

export interface SupplierComplianceRatingRow {
  id: string;
  vendorCode: string;
  shortName: string;
  vendorName: string;
  qualityScorePct: number;
  onTimeDeliveryPct: number;
  compositeCompliancePct: number;
  defectRatePct: number;
  complianceGrade: 'A+ Compliant' | 'B Standard' | 'C Watchlist';
}

export function computeSupplierQualityAndDeliveryRating(
  metrics: VendorReliabilityMetric[]
): SupplierComplianceRatingRow[] {
  return metrics.map((m) => {
    const qualityScorePct = Number(
      Math.max(0, Math.min(100, 100 - m.defectRatePct * 10)).toFixed(1)
    );
    const onTimeDeliveryPct = Number(m.onTimeDeliveryPct.toFixed(1));
    const compositeCompliancePct = Number(
      Math.max(0, Math.min(100, onTimeDeliveryPct * 0.55 + qualityScorePct * 0.45)).toFixed(1)
    );
    const complianceGrade: SupplierComplianceRatingRow['complianceGrade'] =
      compositeCompliancePct >= 95 && m.defectRatePct < 1
        ? 'A+ Compliant'
        : compositeCompliancePct >= 88
        ? 'B Standard'
        : 'C Watchlist';

    return {
      id: m.id,
      vendorCode: m.vendorCode,
      shortName: m.shortName,
      vendorName: m.vendorName,
      qualityScorePct,
      onTimeDeliveryPct,
      compositeCompliancePct,
      defectRatePct: m.defectRatePct,
      complianceGrade,
    };
  });
}

export interface VendorDetailedBreakdownRow {
  id: string;
  vendorCode: string;
  vendorName: string;
  materialCategory: VendorMaterialCategory;
  location: string;
  totalDeliveries: number;
  onTimeDeliveries: number;
  lateDeliveries: number;
  onTimeDeliveryPct: number;
  slaDeltaPct: number;
  totalUnitsSupplied: number;
  passedUnits: number;
  defectiveUnits: number;
  defectRatePct: number;
  qualityScorePct: number;
  compositeCompliancePct: number;
  reliabilityScore: number;
  complianceGrade: SupplierComplianceRatingRow['complianceGrade'];
  tier: VendorReliabilityTier;
  avgLeadTimeDays: number;
  lastDeliveryAt: string;
}

export interface VendorBreakdownTotals {
  vendorCount: number;
  totalDeliveries: number;
  totalOnTimeDeliveries: number;
  totalLateDeliveries: number;
  weightedOnTimePct: number;
  totalUnitsSupplied: number;
  totalPassedUnits: number;
  totalDefectiveUnits: number;
  weightedDefectRatePct: number;
  avgQualityScorePct: number;
  avgCompositeCompliancePct: number;
}

export function buildVendorBreakdownRows(
  metrics: VendorReliabilityMetric[]
): VendorDetailedBreakdownRow[] {
  const complianceById = new Map(
    computeSupplierQualityAndDeliveryRating(metrics).map((r) => [r.id, r])
  );

  return metrics.map((m) => {
    const rating = complianceById.get(m.id);
    const lateDeliveries = Math.max(0, m.totalDeliveries - m.onTimeDeliveries);
    const passedUnits = Math.max(0, m.totalUnitsSupplied - m.defectiveUnits);
    const slaDeltaPct = Number((m.onTimeDeliveryPct - SLA_ON_TIME_THRESHOLD_PCT).toFixed(1));
    const qualityScorePct = rating
      ? rating.qualityScorePct
      : Number(Math.max(0, Math.min(100, 100 - m.defectRatePct * 10)).toFixed(1));
    const compositeCompliancePct = rating
      ? rating.compositeCompliancePct
      : m.reliabilityScore;
    const complianceGrade = rating
      ? rating.complianceGrade
      : m.tier === 'Preferred'
      ? 'A+ Compliant'
      : m.tier === 'Watchlist'
      ? 'B Standard'
      : 'C Watchlist';

    return {
      id: m.id,
      vendorCode: m.vendorCode,
      vendorName: m.vendorName,
      materialCategory: m.materialCategory,
      location: m.location,
      totalDeliveries: m.totalDeliveries,
      onTimeDeliveries: m.onTimeDeliveries,
      lateDeliveries,
      onTimeDeliveryPct: m.onTimeDeliveryPct,
      slaDeltaPct,
      totalUnitsSupplied: m.totalUnitsSupplied,
      passedUnits,
      defectiveUnits: m.defectiveUnits,
      defectRatePct: m.defectRatePct,
      qualityScorePct,
      compositeCompliancePct,
      reliabilityScore: m.reliabilityScore,
      complianceGrade,
      tier: m.tier,
      avgLeadTimeDays: m.avgLeadTimeDays,
      lastDeliveryAt: m.lastDeliveryAt,
    };
  });
}

export function computeVendorBreakdownTotals(
  rows: VendorDetailedBreakdownRow[]
): VendorBreakdownTotals {
  if (rows.length === 0) {
    return {
      vendorCount: 0,
      totalDeliveries: 0,
      totalOnTimeDeliveries: 0,
      totalLateDeliveries: 0,
      weightedOnTimePct: 0,
      totalUnitsSupplied: 0,
      totalPassedUnits: 0,
      totalDefectiveUnits: 0,
      weightedDefectRatePct: 0,
      avgQualityScorePct: 0,
      avgCompositeCompliancePct: 0,
    };
  }

  const totalDeliveries = rows.reduce((s, r) => s + r.totalDeliveries, 0);
  const totalOnTimeDeliveries = rows.reduce((s, r) => s + r.onTimeDeliveries, 0);
  const totalLateDeliveries = rows.reduce((s, r) => s + r.lateDeliveries, 0);
  const totalUnitsSupplied = rows.reduce((s, r) => s + r.totalUnitsSupplied, 0);
  const totalPassedUnits = rows.reduce((s, r) => s + r.passedUnits, 0);
  const totalDefectiveUnits = rows.reduce((s, r) => s + r.defectiveUnits, 0);

  return {
    vendorCount: rows.length,
    totalDeliveries,
    totalOnTimeDeliveries,
    totalLateDeliveries,
    weightedOnTimePct:
      totalDeliveries > 0 ? Number(((totalOnTimeDeliveries / totalDeliveries) * 100).toFixed(1)) : 0,
    totalUnitsSupplied,
    totalPassedUnits,
    totalDefectiveUnits,
    weightedDefectRatePct:
      totalUnitsSupplied > 0 ? Number(((totalDefectiveUnits / totalUnitsSupplied) * 100).toFixed(2)) : 0,
    avgQualityScorePct: Number(
      (rows.reduce((s, r) => s + r.qualityScorePct, 0) / rows.length).toFixed(1)
    ),
    avgCompositeCompliancePct: Number(
      (rows.reduce((s, r) => s + r.compositeCompliancePct, 0) / rows.length).toFixed(1)
    ),
  };
}



