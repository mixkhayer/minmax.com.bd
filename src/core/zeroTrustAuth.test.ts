import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCESS_ROLE_META,
  ERP_ACCESS_ROLES,
  ORG_UNITS,
  createCleanProductionState,
  inferAccessRoleFromEmployee,
  inferUnitFromAccessRole,
  isAdminProvisionerRole,
} from './zeroTrustAuth';
import { canAccessModule, sanitizeEmployeeForViewer } from './rbac';
import {
  buildOtpAuthUri,
  computeTotpCode,
  generateBase32Secret,
  generateTempPassword,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifyTotpCode,
} from '../server/zeroTrustCrypto';
import { Employee } from './types';

test('createCleanProductionState starts with zero demo users, wallets, or fake records', () => {
  const clean = createCleanProductionState('2026-12-20T00:00:00.000Z');
  assert.equal(clean.version, '2.0.0');
  assert.equal(clean.employees.length, 0);
  assert.equal((clean.financeAccounts ?? []).length, 0);
  assert.equal((clean.financeEntries ?? []).length, 0);
  assert.equal(clean.requests.length, 0);
  assert.equal(clean.leads.length, 0);
  assert.equal((clean.productionOrders ?? []).length, 0);
  assert.equal((clean.qualityInspections ?? []).length, 0);
  assert.equal(clean.clients.length, 0);
  assert.equal(clean.auditLogs.length, 0);
  assert.equal((clean.commandMonitorLogs ?? []).length, 0);
  assert.equal(clean.quoteTrackers.length, 0);
  assert.ok(clean.departments.length >= 6);
  assert.ok(clean.companies.length >= 1);
});

test('Zero Trust role matrix defines exact 7 roles and HQ/FACTORY/EXTERNAL units', () => {
  assert.deepEqual(ERP_ACCESS_ROLES, [
    'MD',
    'ACCOUNTS',
    'MARKETING',
    'DESIGN',
    'FACTORY',
    'QC',
    'CLIENT',
  ]);
  assert.deepEqual(ORG_UNITS, ['HQ', 'FACTORY', 'EXTERNAL']);
  assert.equal(inferUnitFromAccessRole('MD'), 'HQ');
  assert.equal(inferUnitFromAccessRole('ACCOUNTS'), 'HQ');
  assert.equal(inferUnitFromAccessRole('MARKETING'), 'HQ');
  assert.equal(inferUnitFromAccessRole('DESIGN'), 'HQ');
  assert.equal(inferUnitFromAccessRole('FACTORY'), 'FACTORY');
  assert.equal(inferUnitFromAccessRole('QC'), 'FACTORY');
  assert.equal(inferUnitFromAccessRole('CLIENT'), 'EXTERNAL');
  assert.equal(inferUnitFromAccessRole('MARKETING', 'FACTORY'), 'FACTORY');
  assert.equal(isAdminProvisionerRole('MD'), true);
  assert.equal(isAdminProvisionerRole('STAFF', 'CLIENT'), false);
  assert.equal(inferAccessRoleFromEmployee({ role: 'DEPT_HEAD', departmentId: 'dept-qc' }), 'QC');
  assert.equal(ACCESS_ROLE_META.CLIENT.defaultUnit, 'EXTERNAL');
});

test('scrypt password hashing verifies correct passwords and rejects wrong/malformed hashes', () => {
  const pwd = generateTempPassword(16);
  assert.equal(pwd.length, 16);
  const hash = hashPasswordScrypt(pwd);
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPasswordScrypt(pwd, hash), true);
  assert.equal(verifyPasswordScrypt(`${pwd}-wrong`, hash), false);
  assert.equal(verifyPasswordScrypt(pwd, 'plain:bad'), false);
  assert.equal(verifyPasswordScrypt(pwd, ''), false);
});

test('RFC 6238 TOTP generation and verification enforce ±1 step tolerance', () => {
  const secret = generateBase32Secret(20);
  const now = 1_766_200_000_000;
  const currentCode = computeTotpCode(secret, now);
  const prevCode = computeTotpCode(secret, now - 30_000);
  const oldCode = computeTotpCode(secret, now - 120_000);
  assert.match(currentCode, /^\d{6}$/);
  assert.equal(verifyTotpCode(secret, currentCode, now), true);
  assert.equal(verifyTotpCode(secret, prevCode, now), true);
  assert.equal(verifyTotpCode(secret, oldCode, now), false);
  assert.equal(verifyTotpCode(secret, 'abcdef', now), false);
  const uri = buildOtpAuthUri('md@minmaxrack.com', secret);
  assert.ok(uri.startsWith('otpauth://totp/'));
  assert.ok(uri.includes('secret='));
});

test('sanitizeEmployeeForViewer strips passwordHash and mfaSecret even for MD', () => {
  const now = '2026-12-20T00:00:00.000Z';
  const md: Employee = {
    id: 'emp-md',
    companyId: 'comp-rack',
    employeeCode: 'MM-0001',
    nameEn: 'Managing Director',
    nameBn: 'ব্যবস্থাপনা পরিচালক',
    email: 'md@minmaxrack.com',
    phone: '+8801700000000',
    departmentId: 'dept-mgmt',
    subDepartmentId: null,
    positionTitleEn: 'Managing Director',
    positionTitleBn: 'ব্যবস্থাপনা পরিচালক',
    role: 'MD',
    accessRole: 'MD',
    unit: 'HQ',
    supervisorId: null,
    salaryBdt: 250000,
    bankAccountMasked: '**** 1234',
    nidMasked: '**** 5678',
    leaveBalanceDays: 14,
    kpiScore: 100,
    status: 'active',
    onLeave: false,
    delegateEmployeeId: null,
    joinDate: now,
    location: 'Dhaka HQ',
    passwordHash: 'scrypt$secret$hash',
    mfaSecret: 'JBSWY3DPEHPK3PXP',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced',
  };

  const sanitized = sanitizeEmployeeForViewer(md, md) as unknown as Record<string, unknown>;
  assert.equal('passwordHash' in sanitized, false);
  assert.equal('mfaSecret' in sanitized, false);
  assert.equal(canAccessModule(md, 'users-rbac'), true);

  const staff: Employee = { ...md, id: 'emp-s', role: 'STAFF', accessRole: 'MARKETING' };
  assert.equal(canAccessModule(staff, 'users-rbac'), false);
});
