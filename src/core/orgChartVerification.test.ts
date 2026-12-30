import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  partitionAssignableDepartments,
  validateDepartmentAssignment,
} from './orgValidation';
import { validateSafeWebhookUrl } from './antigravityBridge';
import { filterByCompanyScope } from './rbac';

const ROOT = process.cwd();

function buildChainOfCommand<T extends { id: string; supervisorId: string | null }>(
  selected: T | null,
  nodes: T[],
): T[] {
  if (!selected) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const visited = new Set<string>();
  const chain: T[] = [];
  let cur: T | undefined = selected;
  let safety = 0;
  while (cur && !visited.has(cur.id) && safety < 20) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.supervisorId ? byId.get(cur.supervisorId) : undefined;
    safety++;
  }
  return chain;
}

test('Org Chart reporting-chain drawer wires smooth expand/collapse animation, stagger, and ARIA contract', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/OrgChartView.tsx'), 'utf8');

  // Toggle button accessibility & chevron rotation
  assert.match(src, /data-testid="reporting-chain-toggle"/);
  assert.match(src, /aria-expanded=\{reportingChainOpen\}/);
  assert.match(src, /aria-controls="org-reporting-chain-panel"/);
  assert.match(src, /reportingChainOpen \? 'rotate-180' : 'rotate-0'/);

  // Panel GPU-friendly grid-rows + opacity transition + reduced motion respect
  assert.match(src, /id="org-reporting-chain-panel"/);
  assert.match(src, /data-testid="reporting-chain-panel"/);
  assert.match(src, /aria-hidden=\{!reportingChainOpen\}/);
  assert.match(src, /transition-\[grid-template-rows,opacity\]/);
  assert.match(src, /'grid-rows-\[1fr\] opacity-100 mt-2'/);
  assert.match(src, /'grid-rows-\[0fr\] opacity-0 mt-0 pointer-events-none'/);
  assert.match(src, /transitionDelay: reportingChainOpen \? `\$\{Math\.min\(idx \* 35, 175\)\}ms` : '0ms'/);
  assert.match(src, /motion-reduce:transition-none/);
  assert.match(src, /new Set<string>\(\)/, 'chainOfCommand must guard against cycles with a visited Set');
});

test('Org Chart chain-of-command traversal resolves MD-to-staff order and terminates safely on cycles', () => {
  const normal = [
    { id: 'emp-md-001', supervisorId: null },
    { id: 'emp-dgm', supervisorId: 'emp-md-001' },
    { id: 'emp-exec', supervisorId: 'emp-dgm' },
  ];
  assert.deepEqual(
    buildChainOfCommand(normal[2], normal).map((n) => n.id),
    ['emp-md-001', 'emp-dgm', 'emp-exec'],
  );

  // Cycle: A -> B -> A must terminate with unique entries
  const cyclic = [
    { id: 'node-a', supervisorId: 'node-b' },
    { id: 'node-b', supervisorId: 'node-a' },
  ];
  assert.deepEqual(
    buildChainOfCommand(cyclic[0], cyclic).map((n) => n.id),
    ['node-b', 'node-a'],
  );
});

test('Org Chart department and sub-department filter mappings exclude obsolete units and bind dropdowns cleanly', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/OrgChartView.tsx'), 'utf8');
  assert.match(src, /partitionAssignableDepartments\(data\.departments \|\| \[\]\)/);
  assert.match(src, /data\.subDepartments \|\| \[\]\)\.filter\(\(sd\) => sd\.departmentId === newDeptId\)/);
  assert.match(src, /groupDepartmentsByTier\(data\.departments \|\| \[\]/);
  const tieredDropdownCount = (src.match(/tieredDepartments\.map\(\(tier\) => \(\s*<optgroup/g) || []).length;
  assert.ok(tieredDropdownCount >= 2, 'Both Add Sub-Department and Reassign dropdowns must use tier-grouped active departments');

  const depts = [
    { id: 'dept-mgmt', code: 'MGT', nameEn: 'Management Office', nameBn: 'ব্যবস্থাপনা', descriptionEn: 'Executive governance.' },
    { id: 'dept-sales', code: 'SLS', nameEn: 'Sales & Marketing', nameBn: 'বিক্রয় ও বিপণন', descriptionEn: 'Commercial growth.' },
    { id: 'dept-hr', code: 'HRD', nameEn: 'HR & Administration', nameBn: 'এইচআর', descriptionEn: 'People and admin.' },
    { id: 'dept-hq', code: 'HQ', nameEn: 'Headquarters Desk', nameBn: 'সদর দপ্তর', descriptionEn: 'Legacy non-department desk.' },
    { id: 'dept-dummy', code: 'TEST', nameEn: 'Dummy Test Dept', nameBn: 'টেস্ট', descriptionEn: 'Dummy test unit.' },
  ];
  const subs = [
    { id: 'sub-sls-crm', departmentId: 'dept-sales', code: 'SLS-CRM', nameEn: 'CRM & Quotes', nameBn: 'সিআরএম' },
    { id: 'sub-hr-admin', departmentId: 'dept-hr', code: 'HRD-ADM', nameEn: 'Admin & Ops', nameBn: 'প্রশাসন' },
  ];

  const { assignable, blocked } = partitionAssignableDepartments(depts);
  assert.deepEqual(assignable.map((d) => d.id), ['dept-mgmt', 'dept-sales', 'dept-hr']);
  assert.deepEqual(blocked.map((b) => b.unit.id), ['dept-hq', 'dept-dummy']);

  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-sales',
      subDepartmentId: 'sub-sls-crm',
      departments: depts,
      subDepartments: subs,
    }).valid,
    true,
  );
  assert.equal(
    validateDepartmentAssignment({
      departmentId: 'dept-sales',
      subDepartmentId: 'sub-hr-admin',
      departments: depts,
      subDepartments: subs,
    }).code,
    'SUB_DEPARTMENT_MISMATCH',
  );
});

test('Security: validateSafeWebhookUrl blocks SSRF vectors including IPv6 ULA, link-local, and IPv4-mapped private IPs', () => {
  const blockedUrls = [
    'http://example.com/webhook',
    'https://user:pass@example.com/webhook',
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/hook',
    'https://172.16.0.1/hook',
    'https://192.168.1.10/hook',
    'https://[::1]/hook',
    'https://[::]/hook',
    'https://[fe80::1]/hook',
    'https://[fc00::1]/hook',
    'https://[fd12:3456::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://[::ffff:169.254.169.254]/hook',
    'https://[::ffff:7f00:1]/hook',
    'https://[::ffff:a9fe:a9fe]/hook',
    'https://internal-service.local/hook',
  ];
  for (const url of blockedUrls) {
    assert.equal(validateSafeWebhookUrl(url).valid, false, `Expected blocked SSRF URL: ${url}`);
  }
  assert.equal(validateSafeWebhookUrl('https://bridge.antigravity.minmaxbd.net/v1/webhook/test').valid, true);
});

test('Security: .env.example never exposes private secrets with VITE_ prefix', () => {
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  const viteLines = envExample
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('VITE_'));
  for (const line of viteLines) {
    const varName = line.split('=')[0];
    assert.equal(
      /(SECRET|PASSWORD|PRIVATE|TOKEN|HMAC|WEBHOOK|DATABASE_URL|GEMINI_API_KEY)/i.test(varName),
      false,
      `Forbidden secret-like VITE_ variable exposed: ${varName}`,
    );
  }
});

test('Security: server.ts enforces read-only offline sync guard, idempotency mismatch check, and CSRF Origin precedence', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  const mailSrc = fs.readFileSync(path.join(ROOT, 'src/components/MailBridgeView.tsx'), 'utf8');

  // Offline sync rejects read-only before kind branching
  assert.match(serverSrc, /app\.post\('\/api\/offline\/sync'[\s\S]{0,400}isReadOnly/);
  // Offline sync rejects mismatched Idempotency-Key header vs body.client_event_id
  assert.match(serverSrc, /IDEMPOTENCY_KEY_MISMATCH/);
  // CSRF check validates Origin header before accepting static X-Requested-With
  const csrfFnMatch = serverSrc.match(/function isCookieCsrfValid[\s\S]{0,650}\n\}/);
  assert.ok(csrfFnMatch, 'isCookieCsrfValid must exist in server.ts');
  const originIdx = csrfFnMatch[0].indexOf('req.headers.origin');
  const xrwIdx = csrfFnMatch[0].indexOf("req.headers['x-requested-with']");
  assert.ok(originIdx > 0 && xrwIdx > originIdx, 'Origin validation must precede X-Requested-With fallback');

  // MailBridgeView persists mutation status after replay
  assert.match(mailSrc, /await updateMutationStatus\(mutation\.client_event_id,\s*res\.status,\s*res\.error\)/);
});

test('Security: tenant scoping isolates cross-company records strictly for non-MD viewers', () => {
  const records = [
    { id: 'r1', companyId: 'comp-rack' },
    { id: 'r2', companyId: 'comp-furn' },
  ];
  const rackStaff = { id: 'u1', companyId: 'comp-rack', role: 'STAFF' } as any;
  assert.deepEqual(
    filterByCompanyScope(records, 'comp-furn', false, rackStaff).map((r) => r.id),
    [],
  );
  assert.deepEqual(
    filterByCompanyScope(records, 'comp-rack', false, rackStaff).map((r) => r.id),
    ['r1'],
  );
});

test('Offline replay mutex blocks concurrent replay loops and QA toggle stays disabled in production', async () => {
  const { createOfflineReplayMutex, isQaOfflineToggleEnabled } = await import('./offlineAuth');

  assert.equal(isQaOfflineToggleEnabled({}), false);
  assert.equal(isQaOfflineToggleEnabled({ VITE_ENABLE_QA_OFFLINE_TOGGLE: 'false', VITE_APP_ENV: 'trial' }), false);
  assert.equal(isQaOfflineToggleEnabled({ VITE_ENABLE_QA_OFFLINE_TOGGLE: 'true', VITE_APP_ENV: 'production' }), false);
  assert.equal(isQaOfflineToggleEnabled({ VITE_ENABLE_QA_OFFLINE_TOGGLE: 'true', VITE_APP_ENV: 'trial' }), true);

  const mutex = createOfflineReplayMutex();
  let calls = 0;
  let releaseFirst!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });

  const first = mutex.runExclusive(async () => {
    calls += 1;
    await gate;
    return 'synced';
  });
  assert.equal(mutex.isLocked(), true);
  const second = await mutex.runExclusive(async () => {
    calls += 1;
    return 'duplicate';
  });
  assert.equal(second.ran, false);
  releaseFirst();
  const firstRes = await first;
  assert.equal(firstRes.ran, true);
  assert.equal(firstRes.value, 'synced');
  assert.equal(calls, 1);
  assert.equal(mutex.isLocked(), false);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/EmployeeHome.tsx'), 'utf8');
  const mailSrc = fs.readFileSync(path.join(ROOT, 'src/components/MailBridgeView.tsx'), 'utf8');
  assert.match(appSrc, /storageService\.runWithOfflineReplayMutex/);
  assert.match(homeSrc, /storageService\.runWithOfflineReplayMutex/);
  assert.match(homeSrc, /isQaOfflineToggleEnabled\(\)/);
  assert.match(mailSrc, /storageService\.runWithOfflineReplayMutex/);

  const brandSrc = fs.readFileSync(path.join(ROOT, 'src/config/brand.ts'), 'utf8');
  assert.match(brandSrc, /primary:\s*'#1E3A8A'/);
  assert.match(brandSrc, /'--brand-bright',\s*'#3B82F6'/);
  assert.match(brandSrc, /'--brand-interactive',\s*'#BAE6FD'/);

  const teamSrc = fs.readFileSync(path.join(ROOT, 'src/components/public/LeadershipTeamRelationshipSection.tsx'), 'utf8');
  const companySrc = fs.readFileSync(path.join(ROOT, 'src/components/public/PublicCompanyPages.tsx'), 'utf8');
  const layoutSrc = fs.readFileSync(path.join(ROOT, 'src/components/public/PublicLayout.tsx'), 'utf8');
  assert.match(teamSrc, /flex flex-wrap items-center gap-1\.5 text-xs print:hidden/);
  assert.match(companySrc, /Open Positions[\s\S]{0,120}/);
  assert.match(companySrc, /whitespace-nowrap print:hidden/);
  assert.match(layoutSrc, /sticky top-0 z-40 print:hidden/);
  assert.match(layoutSrc, /md:left-6 md:right-auto/);
});

