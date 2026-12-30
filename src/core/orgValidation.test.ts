import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isObsoleteOrDummyUnit,
  partitionAssignableDepartments,
  validateDepartmentAssignment,
  validateDepartmentCreation,
} from './orgValidation';

const SAMPLE_DEPTS = [
  { id: 'dept-mgmt', code: 'MGT', nameEn: 'Management Office', nameBn: 'ব্যবস্থাপনা দপ্তর', descriptionEn: 'Executive governance.' },
  { id: 'dept-eng', code: 'ENG', nameEn: 'Engineering & Design', nameBn: 'ডিজাইন ও ইঞ্জিনিয়ারিং', descriptionEn: 'Rack CAD & FEA.' },
  { id: 'dept-prod', code: 'PRD', nameEn: 'Factory & Production', nameBn: 'কারখানা ও উৎপাদন', descriptionEn: 'Plant fabrication.' },
  { id: 'dept-dummy-1', code: 'DUMMY', nameEn: 'Dummy Test Unit', nameBn: 'ডামি ইউনিট', descriptionEn: 'Temp testing' },
  { id: 'dept-old', code: 'OBS', nameEn: 'Old Logistics', nameBn: 'পুরাতন লজিস্টিকস', descriptionEn: 'Deprecated — do not use' },
  { id: 'dept-custom-comms', code: 'COM', nameEn: 'Office Collaboration & Comms', nameBn: 'অফিস যোগাযোগ', descriptionEn: 'Internal chat desk.' },
  { id: 'dept-export', code: 'EXP', nameEn: 'Export & Logistics', nameBn: 'রপ্তানি ও লজিস্টিকস', descriptionEn: 'International shipping.' },
];

const SAMPLE_SUBS = [
  { id: 'sub-eng-cad', departmentId: 'dept-eng', code: 'ENG-CAD', nameEn: 'Rack Design Studio', nameBn: 'র‍্যাক ডিজাইন' },
  { id: 'sub-prd-fab', departmentId: 'dept-prod', code: 'PRD-FAB', nameEn: 'Fabrication Line', nameBn: 'ফ্যাব্রিকেশন' },
  { id: 'sub-eng-test', departmentId: 'dept-eng', code: 'TEST', nameEn: 'Test Sandbox Section', nameBn: 'টেস্ট সেকশন' },
];

test('isObsoleteOrDummyUnit accepts valid main departments and rejects dummy/obsolete/non-dept desks', () => {
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[0]).blocked, false);
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[1]).blocked, false);
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[6]).blocked, false);

  // Blocked dummy unit
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[3]).blocked, true);
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[3]).code, 'DUMMY_UNIT');

  // Blocked obsolete unit
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[4]).blocked, true);
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[4]).code, 'OBSOLETE_UNIT');

  // Blocked non-department desk
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[5]).blocked, true);
  assert.equal(isObsoleteOrDummyUnit(SAMPLE_DEPTS[5]).code, 'NON_DEPARTMENT_DESK');

  // Legacy Systems, RBAC & Automation desk
  assert.equal(
    isObsoleteOrDummyUnit({ id: 'dept-sys', code: 'SYS', nameEn: 'Systems, RBAC & Automation' }).blocked,
    true
  );

  // Known bad ID like dept-hq
  assert.equal(isObsoleteOrDummyUnit({ id: 'dept-hq' }).blocked, true);
});

test('partitionAssignableDepartments separates valid and blocked departments cleanly', () => {
  const { assignable, blocked } = partitionAssignableDepartments(SAMPLE_DEPTS);
  assert.deepEqual(
    assignable.map((d) => d.id),
    ['dept-mgmt', 'dept-eng', 'dept-prod', 'dept-export']
  );
  assert.deepEqual(
    blocked.map((b) => b.unit.id),
    ['dept-dummy-1', 'dept-old', 'dept-custom-comms']
  );
});

test('validateDepartmentAssignment enforces valid parent department, matching sub-department, and blocks obsolete units', () => {
  // Valid assignment with matching sub-dept
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-eng',
      subDepartmentId: 'sub-eng-cad',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).valid,
    true
  );

  // Valid assignment without sub-dept
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-mgmt',
      subDepartmentId: null,
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).valid,
    true
  );

  // Reject missing / unknown / legacy ID
  assert.equal(
    validateDepartmentAssignment({
      departmentId: '',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).code,
    'MISSING_DEPARTMENT'
  );
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-hq',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).valid,
    false
  );

  // Reject obsolete / dummy / non-department desk
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-dummy-1',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).code,
    'DUMMY_UNIT'
  );
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-custom-comms',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).code,
    'NON_DEPARTMENT_DESK'
  );

  // Reject mismatched sub-department
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-eng',
      subDepartmentId: 'sub-prd-fab',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).code,
    'SUB_DEPARTMENT_MISMATCH'
  );

  // Reject dummy sub-department
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-eng',
      subDepartmentId: 'sub-eng-test',
      departments: SAMPLE_DEPTS,
      subDepartments: SAMPLE_SUBS,
    }).code,
    'DUMMY_UNIT'
  );
});

test('validateDepartmentCreation blocks dummy and non-department desk creation while allowing real units', () => {
  assert.equal(
    validateDepartmentCreation({ code: 'LOG', nameEn: 'Logistics & Dispatch' }).valid,
    true
  );
  assert.equal(
    validateDepartmentCreation({ code: 'DEMO', nameEn: 'Client Demo Unit' }).valid,
    false
  );
  assert.equal(
    validateDepartmentCreation({ code: 'COL', nameEn: 'Office Collaboration & Comms' }).valid,
    false
  );
});
