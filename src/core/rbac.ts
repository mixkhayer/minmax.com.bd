import { ENABLE_COMMAND_MONITOR } from './commandMonitor';
import { canAccessCctvModule } from './cctvPolicy';
import { ApprovalRequest, ApprovalStep, Employee, ModuleId, RoleLevel } from './types';

export interface RoleCapabilities {
  canViewAllEmployees: boolean;
  canViewDepartmentEmployees: boolean;
  canViewTeamEmployees: boolean;
  canEditOrgChart: boolean;
  canConfigureApprovalRules: boolean;
  canViewAuditLog: boolean;
  canViewAllRequests: boolean;
  canExportData: boolean;
  canEditBrandKit: boolean;
  canManageClientShowcase: boolean;
  canManageWebsiteCms: boolean;
  canViewConsolidatedGroup: boolean;
  canViewUserLocations: boolean;
  isReadOnly: boolean;
}

export const ROLE_MATRIX: Record<RoleLevel, RoleCapabilities> = {
  MD: {
    canViewAllEmployees: true,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: true,
    canConfigureApprovalRules: true,
    canViewAuditLog: true,
    canViewAllRequests: true,
    canExportData: true,
    canEditBrandKit: true,
    canManageClientShowcase: true,
    canManageWebsiteCms: true,
    canViewConsolidatedGroup: true,
    canViewUserLocations: true,
    isReadOnly: false,
  },
  DIRECTOR: {
    canViewAllEmployees: true,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: true,
    canViewAllRequests: true,
    canExportData: true,
    canEditBrandKit: false,
    canManageClientShowcase: true,
    canManageWebsiteCms: true,
    canViewConsolidatedGroup: true,
    canViewUserLocations: false,
    isReadOnly: false,
  },
  DEPT_HEAD: {
    canViewAllEmployees: false,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: false,
    canViewAllRequests: false,
    canExportData: true,
    canEditBrandKit: false,
    canManageClientShowcase: false,
    canManageWebsiteCms: false,
    canViewConsolidatedGroup: false,
    canViewUserLocations: false,
    isReadOnly: false,
  },
  SECTION_LEAD: {
    canViewAllEmployees: false,
    canViewDepartmentEmployees: false,
    canViewTeamEmployees: true,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: false,
    canViewAllRequests: false,
    canExportData: false,
    canEditBrandKit: false,
    canManageClientShowcase: false,
    canManageWebsiteCms: false,
    canViewConsolidatedGroup: false,
    canViewUserLocations: false,
    isReadOnly: false,
  },
  STAFF: {
    canViewAllEmployees: false,
    canViewDepartmentEmployees: false,
    canViewTeamEmployees: false,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: false,
    canViewAllRequests: false,
    canExportData: false,
    canEditBrandKit: false,
    canManageClientShowcase: false,
    canManageWebsiteCms: false,
    canViewConsolidatedGroup: false,
    canViewUserLocations: false,
    isReadOnly: false,
  },
  INTERNAL_AUDIT: {
    canViewAllEmployees: true,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: true,
    canViewAllRequests: true,
    canExportData: true,
    canEditBrandKit: false,
    canManageClientShowcase: false,
    canManageWebsiteCms: false,
    canViewConsolidatedGroup: true,
    canViewUserLocations: false,
    isReadOnly: true,
  },
  EXTERNAL_AUDITOR: {
    canViewAllEmployees: true,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: false,
    canConfigureApprovalRules: false,
    canViewAuditLog: true,
    canViewAllRequests: true,
    canExportData: true,
    canEditBrandKit: false,
    canManageClientShowcase: false,
    canManageWebsiteCms: false,
    canViewConsolidatedGroup: false,
    canViewUserLocations: false,
    isReadOnly: true,
  },
  IT_ADMIN: {
    canViewAllEmployees: true,
    canViewDepartmentEmployees: true,
    canViewTeamEmployees: true,
    canEditOrgChart: true,
    canConfigureApprovalRules: true,
    canViewAuditLog: true,
    canViewAllRequests: false,
    canExportData: true,
    canEditBrandKit: true,
    canManageClientShowcase: true,
    canManageWebsiteCms: true,
    canViewConsolidatedGroup: true,
    canViewUserLocations: false,
    isReadOnly: false,
  },
};

export function getRoleCapabilitiesForEmployee(emp: Pick<Employee, 'role' | 'departmentId'>): RoleCapabilities {
  const base = { ...ROLE_MATRIX[emp.role] };
  if (emp.departmentId === 'dept-sales' && !base.isReadOnly) {
    base.canManageClientShowcase = true;
    base.canManageWebsiteCms = true;
  }
  if ((emp.departmentId === 'dept-eng' || emp.departmentId === 'dept-qc' || emp.departmentId === 'dept-hr') && emp.role === 'DEPT_HEAD') {
    base.canManageWebsiteCms = true;
  }
  return base;
}

export function getSubordinateIds(rootEmployeeId: string, employees: Employee[]): Set<string> {
  const result = new Set<string>();
  const queue: string[] = [rootEmployeeId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const emp of employees) {
      if (emp.supervisorId === currentId && !result.has(emp.id)) {
        result.add(emp.id);
        queue.push(emp.id);
      }
    }
  }
  return result;
}

export function wouldCreateSupervisorCycle(
  employeeId: string,
  newSupervisorId: string | null,
  employees: Employee[]
): boolean {
  if (!newSupervisorId) return false;
  if (employeeId === newSupervisorId) return true;
  const subordinates = getSubordinateIds(employeeId, employees);
  return subordinates.has(newSupervisorId);
}

export function isExternalAuditorExpired(viewer: Employee, nowIso: string = new Date().toISOString()): boolean {
  if (viewer.role !== 'EXTERNAL_AUDITOR') return false;
  if (!viewer.accessExpiresAt) return false;
  return new Date(nowIso).getTime() > new Date(viewer.accessExpiresAt).getTime();
}

export function canViewEmployee(viewer: Employee, target: Employee, employees: Employee[]): boolean {
  if (isExternalAuditorExpired(viewer)) return viewer.id === target.id;
  if (viewer.id === target.id) return true;

  const caps = ROLE_MATRIX[viewer.role];
  if (caps.canViewAllEmployees) return true;
  if (caps.canViewDepartmentEmployees && viewer.departmentId === target.departmentId) {
    return true;
  }
  if (caps.canViewTeamEmployees) {
    const subordinates = getSubordinateIds(viewer.id, employees);
    if (subordinates.has(target.id)) return true;
  }
  return false;
}

export function canViewCompensation(viewer: Employee, target: Employee): boolean {
  if (isExternalAuditorExpired(viewer)) return false;
  if (viewer.id === target.id) return true;
  if (viewer.role === 'MD' || viewer.role === 'INTERNAL_AUDIT' || viewer.role === 'EXTERNAL_AUDITOR') {
    return true;
  }
  if (viewer.role === 'DEPT_HEAD' && (viewer.departmentId === 'dept-accounts' || viewer.departmentId === 'dept-hr')) {
    return true;
  }
  return false;
}

export interface SanitizedEmployee extends Omit<Employee, 'salaryBdt' | 'bankAccountMasked' | 'nidMasked'> {
  salaryBdt: number | null;
  bankAccountMasked: string;
  nidMasked: string;
  compensationRedacted: boolean;
}

export function sanitizeEmployeeForViewer(viewer: Employee, target: Employee): SanitizedEmployee {
  const { passwordHash: _ph, mfaSecret: _ms, ...safeTarget } = target;
  void _ph;
  void _ms;
  const allowed = canViewCompensation(viewer, target);
  if (allowed) {
    return {
      ...safeTarget,
      compensationRedacted: false,
    };
  }
  return {
    ...safeTarget,
    salaryBdt: null,
    bankAccountMasked: '•••• Restricted',
    nidMasked: '•••• Restricted',
    compensationRedacted: true,
  };
}

export function canViewRequest(viewer: Employee, request: ApprovalRequest, employees: Employee[]): boolean {
  if (isExternalAuditorExpired(viewer)) return false;
  if (request.requesterId === viewer.id) return true;
  if (ROLE_MATRIX[viewer.role].canViewAllRequests) return true;

  const isStepApprover = request.steps.some(
    (s) => s.assignedApproverId === viewer.id || s.delegatedFromId === viewer.id
  );
  if (isStepApprover) return true;

  if (viewer.role === 'DEPT_HEAD' && viewer.departmentId === request.departmentId) {
    return true;
  }

  const subs = getSubordinateIds(viewer.id, employees);
  return subs.has(request.requesterId);
}

export function canActOnApprovalStep(
  actor: Employee,
  request: ApprovalRequest,
  step: ApprovalStep,
  allEmployees: Employee[]
): { allowed: boolean; reason?: string } {
  if (ROLE_MATRIX[actor.role].isReadOnly) {
    return { allowed: false, reason: 'Read-only auditor role cannot approve or reject requests.' };
  }
  if (request.requesterId === actor.id) {
    return { allowed: false, reason: 'Segregation of Duties violation: requester cannot approve own request.' };
  }
  if (request.status !== 'pending') {
    return { allowed: false, reason: `Request is already ${request.status}.` };
  }
  if (step.status !== 'pending') {
    return { allowed: false, reason: 'This approval stage is not currently active.' };
  }
  if (step.assignedApproverId === actor.id) {
    return { allowed: true };
  }
  const assigned = allEmployees.find((e) => e.id === step.assignedApproverId);
  if (assigned?.onLeave && assigned.delegateEmployeeId === actor.id) {
    return { allowed: true };
  }
  return { allowed: false, reason: 'You are not the assigned approver or active delegate for this stage.' };
}

export function canAccessModule(viewer: Employee, moduleId: ModuleId): boolean {
  if (moduleId === 'command-monitor') {
    return (
      ENABLE_COMMAND_MONITOR &&
      (viewer.role === 'MD' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.role === 'DIRECTOR' ||
        viewer.role === 'INTERNAL_AUDIT')
    );
  }
  if (moduleId === 'cctv-monitor') {
    return canAccessCctvModule(viewer);
  }
  if (moduleId === 'location-tracker') {
    return viewer.role === 'MD';
  }
  if (moduleId === 'audit-log') {
    return ROLE_MATRIX[viewer.role].canViewAuditLog;
  }
  if (moduleId === 'brand-kit' || moduleId === 'brand-test') {
    return viewer.role === 'MD' || viewer.role === 'IT_ADMIN' || viewer.role === 'DIRECTOR';
  }
  if (moduleId === 'integrations' || moduleId === 'users-rbac') {
    return viewer.role === 'MD' || viewer.role === 'IT_ADMIN';
  }
  return true;
}

export function filterByCompanyScope<T extends { companyId: string }>(
  items: T[],
  activeCompanyId: string,
  consolidatedMode: boolean,
  viewer: Employee
): T[] {
  const canCrossCompany = getRoleCapabilitiesForEmployee(viewer).canViewConsolidatedGroup;
  if (consolidatedMode && canCrossCompany) {
    return items;
  }
  if (!canCrossCompany && viewer.companyId && activeCompanyId !== viewer.companyId) {
    return [];
  }
  return items.filter((item) => item.companyId === activeCompanyId);
}
