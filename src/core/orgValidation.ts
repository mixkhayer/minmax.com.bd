import type { Department, SubDepartment } from './types';

export type OrgUnitBlockCode =
  | 'MISSING_DEPARTMENT'
  | 'UNKNOWN_DEPARTMENT'
  | 'UNKNOWN_SUB_DEPARTMENT'
  | 'SUB_DEPARTMENT_MISMATCH'
  | 'OBSOLETE_UNIT'
  | 'DUMMY_UNIT'
  | 'NON_DEPARTMENT_DESK';

export interface OrgUnitCandidate {
  id?: string;
  code?: string;
  nameEn?: string;
  nameBn?: string;
  descriptionEn?: string;
}

export interface OrgUnitCheckResult {
  blocked: boolean;
  code?: OrgUnitBlockCode;
  reason?: string;
}

export interface OrgAssignmentValidationResult {
  valid: boolean;
  code?: OrgUnitBlockCode;
  error?: string;
  departmentError?: string;
  subDepartmentError?: string;
}

const BLOCKED_UNIT_IDS = new Set([
  'dept-hq',
  'dept-comms',
  'dept-collab',
  'dept-it-desk',
  'dept-automation',
  'dept-rbac',
  'dept-general',
  'dept-misc',
  'dept-none',
  'dept-na',
  'dept-test',
  'dept-dummy',
  'dept-mock',
  'dept-demo',
  'dept-sample',
  'dept-temp',
  'dept-tmp',
  'dept-placeholder',
  'dept-obsolete',
  'dept-deprecated',
  'dept-archived',
  'dept-legacy',
  'dept-untitled',
]);

const BLOCKED_ID_SEGMENT_REGEX =
  /(?:^|[-_])(dummy|mock|placeholder|obsolete|deprecated|archived|legacy|sample|demo|test|testing|temp|tmp|tbd|misc|untitled|none)(?:$|[-_])/i;

const BLOCKED_UNIT_CODES = new Set([
  'TEST',
  'TST',
  'DUMMY',
  'DUM',
  'MOCK',
  'DEMO',
  'SAMPLE',
  'SMP',
  'TMP',
  'TEMP',
  'TBD',
  'TODO',
  'MISC',
  'OLD',
  'OBS',
  'DEP',
  'ARC',
  'NA',
  'N/A',
  'NONE',
  'NULL',
  'XXX',
  'COMMS',
  'COLLAB',
  'RBAC',
  'HQ',
]);

const NON_DEPARTMENT_NAME_REGEX =
  /(office\s+collaboration(\s*&\s*comms?)?|systems?,?\s*rbac(\s*&\s*automation)?|collaboration\s*&\s*comms?|rbac\s*&\s*automation|communication\s+desk|automation\s+desk|general\s+bucket|unassigned\s+pool)/i;

const DUMMY_NAME_REGEX =
  /\b(dummy|mock|placeholder|sample|demo|test|testing|tmp|tbd|todo|untitled|sandbox|fake|staging)\b|ডামি|টেস্ট|নমুনা|অস্থায়ী/i;

const OBSOLETE_TEXT_REGEX =
  /\b(obsolete|deprecated|archived|decommissioned|retired|inactive|defunct|legacy|do\s+not\s+use)\b|বিলুপ্ত|অকার্যকর|পুরাতন|বন্ধ/i;

export function isObsoleteOrDummyUnit(unit: OrgUnitCandidate | null | undefined): OrgUnitCheckResult {
  if (!unit) {
    return {
      blocked: true,
      code: 'UNKNOWN_DEPARTMENT',
      reason: 'Organizational unit record does not exist.',
    };
  }

  const id = (unit.id || '').trim().toLowerCase();
  const code = (unit.code || '').trim().toUpperCase();
  const nameEn = (unit.nameEn || '').trim();
  const nameBn = (unit.nameBn || '').trim();
  const descriptionEn = (unit.descriptionEn || '').trim();

  if (id && (BLOCKED_UNIT_IDS.has(id) || BLOCKED_ID_SEGMENT_REGEX.test(id))) {
    const isObsolete = /obsolete|deprecated|archived|legacy/.test(id);
    return {
      blocked: true,
      code: isObsolete ? 'OBSOLETE_UNIT' : 'DUMMY_UNIT',
      reason: isObsolete
        ? `"${nameEn || id}" is an obsolete organizational unit and cannot accept staff assignments.`
        : `"${nameEn || id}" is a legacy/dummy unit ID and cannot accept staff assignments.`,
    };
  }

  if (NON_DEPARTMENT_NAME_REGEX.test(nameEn)) {
    return {
      blocked: true,
      code: 'NON_DEPARTMENT_DESK',
      reason: `"${nameEn}" is a workspace desk, not a main organizational department. Assign staff to the owning main department instead.`,
    };
  }

  if (code && BLOCKED_UNIT_CODES.has(code)) {
    const isObsolete = code === 'OLD' || code === 'OBS' || code === 'DEP' || code === 'ARC';
    return {
      blocked: true,
      code: isObsolete ? 'OBSOLETE_UNIT' : 'DUMMY_UNIT',
      reason: `Unit code "${code}" (${nameEn || 'unnamed'}) is reserved for obsolete, dummy, or non-department entries.`,
    };
  }

  if (OBSOLETE_TEXT_REGEX.test(nameEn) || OBSOLETE_TEXT_REGEX.test(nameBn) || OBSOLETE_TEXT_REGEX.test(descriptionEn)) {
    return {
      blocked: true,
      code: 'OBSOLETE_UNIT',
      reason: `"${nameEn || code || id}" is marked obsolete/deprecated/archived and cannot accept staff assignments.`,
    };
  }

  if (DUMMY_NAME_REGEX.test(nameEn) || DUMMY_NAME_REGEX.test(nameBn)) {
    return {
      blocked: true,
      code: 'DUMMY_UNIT',
      reason: `"${nameEn || code || id}" appears to be a dummy, sample, or test unit and cannot accept staff assignments.`,
    };
  }

  return { blocked: false };
}

export function partitionAssignableDepartments<T extends OrgUnitCandidate>(
  departments: T[]
): {
  assignable: T[];
  blocked: Array<{ unit: T; code: OrgUnitBlockCode; reason: string }>;
} {
  const assignable: T[] = [];
  const blocked: Array<{ unit: T; code: OrgUnitBlockCode; reason: string }> = [];
  for (const dept of departments) {
    const check = isObsoleteOrDummyUnit(dept);
    if (check.blocked) {
      blocked.push({
        unit: dept,
        code: check.code || 'DUMMY_UNIT',
        reason: check.reason || 'Blocked organizational unit.',
      });
    } else {
      assignable.push(dept);
    }
  }
  return { assignable, blocked };
}

export function validateDepartmentAssignment(params: {
  departmentId: string | null | undefined;
  subDepartmentId?: string | null | undefined;
  departments: Array<Pick<Department, 'id' | 'code' | 'nameEn' | 'nameBn' | 'descriptionEn'>>;
  subDepartments?: Array<Pick<SubDepartment, 'id' | 'departmentId' | 'code' | 'nameEn' | 'nameBn'>>;
}): OrgAssignmentValidationResult {
  const departmentId = String(params.departmentId || '').trim();
  const subDepartmentId = String(params.subDepartmentId || '').trim();

  if (!departmentId) {
    return {
      valid: false,
      code: 'MISSING_DEPARTMENT',
      error: 'Please select a valid main department.',
      departmentError: 'A main department is required.',
    };
  }

  const dept = params.departments.find((d) => d.id === departmentId);
  if (!dept) {
    const idCheck = isObsoleteOrDummyUnit({ id: departmentId });
    const msg = idCheck.blocked
      ? idCheck.reason!
      : `Selected department "${departmentId}" no longer exists or is obsolete. Choose an active department.`;
    return {
      valid: false,
      code: idCheck.code || 'UNKNOWN_DEPARTMENT',
      error: msg,
      departmentError: msg,
    };
  }

  const deptCheck = isObsoleteOrDummyUnit(dept);
  if (deptCheck.blocked) {
    return {
      valid: false,
      code: deptCheck.code,
      error: deptCheck.reason,
      departmentError: deptCheck.reason,
    };
  }

  if (subDepartmentId) {
    const subList = params.subDepartments || [];
    const sub = subList.find((s) => s.id === subDepartmentId);
    if (!sub) {
      const msg = `Selected sub-department "${subDepartmentId}" does not exist or has been removed.`;
      return {
        valid: false,
        code: 'UNKNOWN_SUB_DEPARTMENT',
        error: msg,
        subDepartmentError: msg,
      };
    }
    if (sub.departmentId !== departmentId) {
      const msg = `"${sub.nameEn}" does not belong to "${dept.nameEn}". Pick a matching sub-department or select None.`;
      return {
        valid: false,
        code: 'SUB_DEPARTMENT_MISMATCH',
        error: msg,
        subDepartmentError: msg,
      };
    }
    const subCheck = isObsoleteOrDummyUnit(sub);
    if (subCheck.blocked) {
      return {
        valid: false,
        code: subCheck.code,
        error: subCheck.reason,
        subDepartmentError: subCheck.reason,
      };
    }
  }

  return { valid: true };
}

export function validateDepartmentCreation(input: {
  code?: string;
  nameEn?: string;
  nameBn?: string;
  descriptionEn?: string;
}): OrgAssignmentValidationResult {
  const code = String(input.code || '').trim();
  const nameEn = String(input.nameEn || '').trim();
  if (!code || !nameEn) {
    return {
      valid: false,
      code: 'MISSING_DEPARTMENT',
      error: 'Department code and English name are required.',
      departmentError: 'Department code and English name are required.',
    };
  }
  const check = isObsoleteOrDummyUnit({
    code,
    nameEn,
    nameBn: input.nameBn,
    descriptionEn: input.descriptionEn,
  });
  if (check.blocked) {
    return {
      valid: false,
      code: check.code,
      error: check.reason,
      departmentError: check.reason,
    };
  }
  return { valid: true };
}
