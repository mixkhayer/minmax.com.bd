import { Department, Employee, RoleLevel, UserLocationRecord } from './types';

export const MAX_LOCATION_HISTORY = 250;

export function shouldTrackEmployeeLocation(actor: { role: RoleLevel }): boolean {
  return actor.role !== 'MD';
}

export function canViewTrackedLocations(viewer: { role: RoleLevel }): boolean {
  return viewer.role === 'MD';
}

export interface RawLocationReportInput {
  latitude: unknown;
  longitude: unknown;
  accuracyMeters?: unknown;
  trackingMode?: unknown;
  note?: unknown;
}

export interface ValidatedLocationReportInput {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  trackingMode: 'gps_auto' | 'manual_checkin';
  note: string;
}

export function validateLocationReportInput(
  input: RawLocationReportInput
): { ok: true; data: ValidatedLocationReportInput } | { ok: false; error: string } {
  const lat = Number(input?.latitude);
  const lng = Number(input?.longitude);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Latitude must be a finite number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Longitude must be a finite number between -180 and 180.' };
  }

  let accuracyMeters: number | null = null;
  if (input?.accuracyMeters !== null && input?.accuracyMeters !== undefined && input?.accuracyMeters !== '') {
    const acc = Number(input.accuracyMeters);
    if (!Number.isFinite(acc) || acc < 0 || acc > 100000) {
      return { ok: false, error: 'Location accuracy must be between 0 and 100,000 meters.' };
    }
    accuracyMeters = Math.round(acc);
  }

  const mode = input?.trackingMode === 'manual_checkin' ? 'manual_checkin' : 'gps_auto';
  const note = typeof input?.note === 'string' ? input.note.replace(/\s+/g, ' ').trim().slice(0, 160) : '';

  return {
    ok: true,
    data: {
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      accuracyMeters,
      trackingMode: mode,
      note,
    },
  };
}

export function recordUserLocation(
  existingLogs: readonly UserLocationRecord[],
  actor: Employee,
  rawInput: RawLocationReportInput,
  deviceInfo: string,
  departments: readonly Department[],
  capturedAt = new Date().toISOString()
):
  | { ok: true; entry: UserLocationRecord; logs: UserLocationRecord[] }
  | { ok: false; error: string } {
  if (!shouldTrackEmployeeLocation(actor)) {
    return {
      ok: false,
      error: 'Managing Director (MD) accounts are excluded from location tracking.',
    };
  }

  const check = validateLocationReportInput(rawInput);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const dept = departments.find((d) => d.id === actor.departmentId);
  const entry: UserLocationRecord = {
    id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    employeeId: actor.id,
    employeeCode: actor.employeeCode,
    employeeNameEn: actor.nameEn,
    employeeNameBn: actor.nameBn,
    employeeRole: actor.role,
    companyId: actor.companyId,
    departmentId: actor.departmentId,
    departmentNameEn: dept?.nameEn || actor.departmentId,
    latitude: check.data.latitude,
    longitude: check.data.longitude,
    accuracyMeters: check.data.accuracyMeters,
    trackingMode: check.data.trackingMode,
    note: check.data.note,
    deviceInfo: (deviceInfo || 'Web Browser').slice(0, 64),
    capturedAt,
  };

  const nextLogs = [entry, ...existingLogs.filter((l) => l.employeeRole !== 'MD')].slice(
    0,
    MAX_LOCATION_HISTORY
  );

  return { ok: true, entry, logs: nextLogs };
}

export function getLatestLocationsPerEmployee(
  logs: readonly UserLocationRecord[]
): UserLocationRecord[] {
  const byEmployee = new Map<string, UserLocationRecord>();
  const sorted = [...logs]
    .filter((l) => l.employeeRole !== 'MD')
    .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime());

  for (const item of sorted) {
    if (!byEmployee.has(item.employeeId)) {
      byEmployee.set(item.employeeId, item);
    }
  }
  return Array.from(byEmployee.values());
}

export function filterTrackedLocations(
  logs: readonly UserLocationRecord[],
  filters: { search?: string; departmentId?: string; trackingMode?: string } = {}
): UserLocationRecord[] {
  const q = (filters.search || '').trim().toLowerCase();
  const dept = filters.departmentId || 'all';
  const mode = filters.trackingMode || 'all';

  return logs.filter((l) => {
    if (l.employeeRole === 'MD') return false;
    if (dept !== 'all' && l.departmentId !== dept) return false;
    if (mode !== 'all' && l.trackingMode !== mode) return false;
    if (!q) return true;
    const hay = `${l.employeeNameEn} ${l.employeeCode} ${l.departmentNameEn} ${l.note} ${l.employeeRole}`.toLowerCase();
    return hay.includes(q);
  });
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const raw = String(val ?? '');
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatLocationsCsv(logs: readonly UserLocationRecord[]): string {
  const header = [
    'Captured At',
    'Employee Code',
    'Name',
    'Role',
    'Department',
    'Latitude',
    'Longitude',
    'Accuracy (m)',
    'Mode',
    'Note',
  ]
    .map(escapeCsvCell)
    .join(',');

  const rows = logs
    .filter((l) => l.employeeRole !== 'MD')
    .map((l) =>
      [
        l.capturedAt,
        l.employeeCode,
        l.employeeNameEn,
        l.employeeRole,
        l.departmentNameEn,
        l.latitude,
        l.longitude,
        l.accuracyMeters ?? '',
        l.trackingMode,
        l.note,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

  return [header, ...rows].join('\n');
}
