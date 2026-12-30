import type { AttendanceRecord, Department, Employee } from './types';
import { partitionAssignableDepartments } from './orgValidation';

export type OrgTierKey = 'executive' | 'commercial' | 'operations' | 'other';

export interface TieredDepartmentItem<T extends Pick<Department, 'id' | 'code' | 'nameEn' | 'nameBn'>> {
  dept: T;
  headcount: number;
}

export interface DepartmentTierGroup<T extends Pick<Department, 'id' | 'code' | 'nameEn' | 'nameBn'>> {
  key: OrgTierKey;
  labelEn: string;
  labelBn: string;
  totalHeadcount: number;
  items: Array<TieredDepartmentItem<T>>;
}

export interface SparklinePoint {
  label: string;
  value: number | null;
  detail: string;
}

const TIER_META: Record<OrgTierKey, { labelEn: string; labelBn: string }> = {
  executive: {
    labelEn: 'Executive & Support',
    labelBn: 'নির্বাহী ও সহায়তা',
  },
  commercial: {
    labelEn: 'Commercial',
    labelBn: 'বিক্রয় ও বাণিজ্যিক',
  },
  operations: {
    labelEn: 'Manufacturing Operations',
    labelBn: 'উৎপাদন ও অপারেশনস',
  },
  other: {
    labelEn: 'Other Active Divisions',
    labelBn: 'অন্যান্য সক্রিয় বিভাগ',
  },
};

const TIER_ORDER: OrgTierKey[] = ['executive', 'commercial', 'operations', 'other'];

/** Exact canonical manufacturing workflow order inside each tier. */
const TIER_DEPT_ORDER: Record<OrgTierKey, string[]> = {
  executive: ['dept-mgmt', 'dept-hr', 'dept-accounts'],
  commercial: ['dept-sales'],
  operations: ['dept-eng', 'dept-scm', 'dept-prod', 'dept-qc'],
  other: [],
};

export function classifyDepartmentTier(
  dept: Pick<Department, 'id' | 'code'>
): OrgTierKey {
  const id = (dept.id || '').toLowerCase();
  const code = (dept.code || '').toUpperCase();

  if (
    id === 'dept-mgmt' ||
    id === 'dept-hr' ||
    id === 'dept-accounts' ||
    code === 'MGT' ||
    code === 'HR' ||
    code === 'ACC' ||
    code === 'FIN'
  ) {
    return 'executive';
  }
  if (id === 'dept-sales' || code === 'SLS' || code === 'CRM' || code === 'MKT') {
    return 'commercial';
  }
  if (
    id === 'dept-eng' ||
    id === 'dept-scm' ||
    id === 'dept-prod' ||
    id === 'dept-qc' ||
    code === 'ENG' ||
    code === 'SCM' ||
    code === 'PRD' ||
    code === 'QC'
  ) {
    return 'operations';
  }
  return 'other';
}

/**
 * Partitions out obsolete/dummy units, groups active divisions by organizational tier,
 * orders manufacturing operations as ENG -> SCM -> PRD -> QC, and computes headcount totals.
 */
export function groupDepartmentsByTier<
  T extends Pick<Department, 'id' | 'code' | 'nameEn' | 'nameBn'> & { descriptionEn?: string },
>(
  departments: T[],
  headcountsByDeptId: Map<string, number>
): Array<DepartmentTierGroup<T>> {
  const { assignable } = partitionAssignableDepartments(departments || []);
  const buckets: Record<OrgTierKey, Array<TieredDepartmentItem<T>>> = {
    executive: [],
    commercial: [],
    operations: [],
    other: [],
  };

  for (const dept of assignable) {
    const tier = classifyDepartmentTier(dept);
    const headcount = headcountsByDeptId.get(dept.id) || 0;
    buckets[tier].push({ dept, headcount });
  }

  const groups: Array<DepartmentTierGroup<T>> = [];
  for (const key of TIER_ORDER) {
    const list = buckets[key];
    if (list.length === 0) continue;
    const order = TIER_DEPT_ORDER[key];
    list.sort((a, b) => {
      const ia = order.indexOf(a.dept.id);
      const ib = order.indexOf(b.dept.id);
      if (ia !== -1 || ib !== -1) {
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      }
      return a.dept.nameEn.localeCompare(b.dept.nameEn);
    });
    const totalHeadcount = list.reduce((sum, item) => sum + item.headcount, 0);
    groups.push({
      key,
      labelEn: TIER_META[key].labelEn,
      labelBn: TIER_META[key].labelBn,
      totalHeadcount,
      items: list,
    });
  }

  return groups;
}

function toIsoDateKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDay(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Computes a real 7-day rolling attendance rate series (oldest -> newest) from attendance logs.
 * Days with no recorded logs return `value: null` so UI never invents fake attendance percentages.
 */
export function computeWeeklyAttendanceTrend(
  records: Array<Pick<AttendanceRecord, 'date' | 'status'>>,
  referenceDateIso?: string
): { points: SparklinePoint[]; hasAnyData: boolean; deltaPct: number | null } {
  const datedStats = new Map<string, { attended: number; total: number }>();
  let latestMs = 0;

  for (const r of records || []) {
    const key = String(r.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const ms = Date.parse(`${key}T00:00:00Z`);
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
    const cur = datedStats.get(key) || { attended: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'Present' || r.status === 'Late' || r.status === 'Early Out') {
      cur.attended += 1;
    }
    datedStats.set(key, cur);
  }

  const anchorMs = referenceDateIso
    ? Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`)
    : latestMs > 0
      ? latestMs
      : Date.now();
  const safeAnchor = new Date(Number.isFinite(anchorMs) ? anchorMs : Date.now());
  safeAnchor.setUTCHours(0, 0, 0, 0);

  const points: SparklinePoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(safeAnchor.getTime() - offset * 86_400_000);
    const key = toIsoDateKey(d);
    const stat = datedStats.get(key);
    if (stat && stat.total > 0) {
      const pct = Math.round((stat.attended / stat.total) * 100);
      points.push({
        label: formatShortDay(d),
        value: pct,
        detail: `${formatShortDate(d)}: ${pct}% (${stat.attended}/${stat.total})`,
      });
    } else {
      points.push({
        label: formatShortDay(d),
        value: null,
        detail: `${formatShortDate(d)}: no logs`,
      });
    }
  }

  const validValues = points.map((p) => p.value).filter((v): v is number => v !== null);
  const deltaPct =
    validValues.length >= 2 ? validValues[validValues.length - 1] - validValues[0] : null;

  return {
    points,
    hasAnyData: validValues.length > 0,
    deltaPct,
  };
}

/**
 * Computes cumulative active headcount over the last N weekly checkpoints from real `joinDate` values.
 */
export function computeHeadcountGrowthTrend(
  employees: Array<Pick<Employee, 'joinDate' | 'status'>>,
  weeks = 6,
  referenceDateIso?: string
): { points: SparklinePoint[]; delta: number } {
  const nonExited = (employees || []).filter((e) => e.status !== 'exited');
  const anchorMs = referenceDateIso
    ? Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`)
    : Date.now();
  const safeAnchor = new Date(Number.isFinite(anchorMs) ? anchorMs : Date.now());
  safeAnchor.setUTCHours(0, 0, 0, 0);

  const joinDatesMs = nonExited.map((e) => {
    const raw = String(e.joinDate || '').slice(0, 10);
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? Date.parse(`${raw}T00:00:00Z`) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  });

  const points: SparklinePoint[] = [];
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const d = new Date(safeAnchor.getTime() - w * 7 * 86_400_000);
    const cutoff = d.getTime();
    let count = 0;
    for (const ms of joinDatesMs) {
      if (ms <= cutoff) count += 1;
    }
    const label = w === 0 ? 'Now' : `-${w}w`;
    points.push({
      label,
      value: count,
      detail: `${formatShortDate(d)}: ${count} active`,
    });
  }

  const firstVal = points[0]?.value ?? 0;
  const lastVal = points[points.length - 1]?.value ?? 0;

  return {
    points,
    delta: lastVal - firstVal,
  };
}
