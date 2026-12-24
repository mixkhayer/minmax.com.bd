import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSeedState } from './seedData';
import {
  canActOnApprovalStep,
  canViewCompensation,
  canViewEmployee,
  filterByCompanyScope,
  getSubordinateIds,
  sanitizeEmployeeForViewer,
  wouldCreateSupervisorCycle,
} from './rbac';
import {
  createApprovalRequest,
  escalateOverdueRequests,
  processApprovalAction,
} from './approvalEngine';
import { appendAuditLog, verifyAuditChain } from './auditTrail';
import { convertFromBdt, convertToBdt } from './currency';
import { calculateRackConfiguration, calculateWarehouseLayoutAndRoi } from './rackEngineering';
import {
  canClientBeVisibleOnPublicSite,
  evaluateClientReadiness,
  inspectLogoUpload,
  isPermissionExpired,
  isPermissionExpiringWithinDays,
  sanitizeAndValidateSvg,
} from './logoPipeline';
import { formatDateDDMMYYYY, formatLength, formatMass, formatMoneyLocalized } from './locale';

test('seed data creates MinMax Family 4 concerns, vacant MD, 6 named leaders, and 100 employees', () => {
  const db = generateSeedState();
  assert.equal(db.companies.length, 4);
  assert.equal(db.companies.filter((c) => c.seeded).length, 1);
  assert.equal(db.departments.length, 10);
  assert.equal(db.employees.length, 100);

  const md = db.employees.find((e) => e.role === 'MD')!;
  assert.ok(md);
  assert.equal(md.isVacant, true);
  assert.equal(md.supervisorId, null);

  const expectedLeaders = [
    'Md. Sohel Rana',
    'Risalath Islam Tipu',
    'Md. Ruhul Amin Shoayeb',
    'Abdullah Al Nizam',
    'Touhid Ahmed',
    'Md. Juel Hossain',
  ];
  for (const name of expectedLeaders) {
    const found = db.employees.find((e) => e.nameEn === name);
    assert.ok(found, `Missing real leader ${name}`);
    assert.ok(!/01[3-9]\d{8}/.test(found.phone), `Personal mobile leaked on ${name}`);
  }

  const mdSubs = getSubordinateIds(md.id, db.employees);
  assert.equal(mdSubs.size, 99);
});

test('hierarchy RBAC enforces scope, compensation masking, and company entity isolation', () => {
  const db = generateSeedState();
  const md = db.employees.find((e) => e.role === 'MD')!;
  const prodHead = db.employees.find((e) => e.id === db.departments.find((d) => d.id === 'dept-prod')?.headEmployeeId)!;
  const welder = db.employees.find((e) => e.subDepartmentId === 'sub-prd-wld' && e.role === 'STAFF')!;
  const salesStaff = db.employees.find((e) => e.subDepartmentId === 'sub-sls-dom' && e.role === 'STAFF')!;

  assert.equal(canViewEmployee(md, welder, db.employees), true);
  assert.equal(canViewCompensation(md, welder), true);
  assert.equal(canViewEmployee(prodHead, welder, db.employees), true);
  assert.equal(canViewEmployee(prodHead, salesStaff, db.employees), false);

  const masked = sanitizeEmployeeForViewer(prodHead, welder);
  assert.equal(masked.compensationRedacted, true);
  assert.equal(masked.salaryBdt, null);

  assert.equal(wouldCreateSupervisorCycle(prodHead.id, welder.id, db.employees), true);
  assert.equal(wouldCreateSupervisorCycle(welder.id, prodHead.id, db.employees), false);

  // Company scoping hides comp-rack items when viewing empty concern comp-corp unless MD consolidated
  assert.equal(filterByCompanyScope(db.employees, 'comp-corp', false, prodHead).length, 0);
  assert.equal(filterByCompanyScope(db.employees, 'comp-corp', true, md).length, 100);
});

test('approval engine enforces threshold routing, SoD, delegation, and SLA escalation', () => {
  const db = generateSeedState();
  const welder = db.employees.find((e) => e.subDepartmentId === 'sub-prd-wld' && e.role === 'STAFF')!;
  const prodHead = db.employees.find((e) => e.id === db.departments.find((d) => d.id === 'dept-prod')?.headEmployeeId)!;
  const accountsHead = db.employees.find((e) => e.id === db.departments.find((d) => d.id === 'dept-accounts')?.headEmployeeId)!;
  const md = db.employees.find((e) => e.role === 'MD')!;

  let req = createApprovalRequest(
    {
      type: 'purchase_requisition',
      title: 'Test Laser Head',
      description: 'CNC maintenance',
      requesterId: welder.id,
      amount: 75000,
      currency: 'BDT',
      amountBdt: 75000,
      priority: 'high',
      attachmentNames: ['quote.pdf'],
    },
    db.requests,
    db.approvalRules,
    db.employees,
    db.departments
  );

  assert.equal(req.steps.length, 3);
  assert.throws(() => processApprovalAction(req, welder, 'approve', 'Self', db.employees), /Segregation of Duties/);

  req = processApprovalAction(req, prodHead, 'approve', 'Stage 1', db.employees);
  req = processApprovalAction(req, accountsHead, 'approve', 'Stage 2', db.employees);
  req = processApprovalAction(req, md, 'approve', 'Stage 3', db.employees);
  assert.equal(req.status, 'approved');

  const mntStaff = db.employees.find((e) => e.subDepartmentId === 'sub-mnt-mch' && e.role === 'STAFF')!;
  const mntLead = db.employees.find((e) => e.subDepartmentId === 'sub-mnt-mch' && e.role === 'SECTION_LEAD')!;
  const delegatedReq = createApprovalRequest(
    {
      type: 'purchase_requisition',
      title: 'Belt',
      description: 'Low PR',
      requesterId: mntStaff.id,
      amount: 3000,
      currency: 'BDT',
      amountBdt: 3000,
      priority: 'normal',
      attachmentNames: [],
    },
    db.requests,
    db.approvalRules,
    db.employees,
    db.departments
  );
  assert.equal(delegatedReq.steps[0].assignedApproverId, mntLead.id);
  assert.ok(canActOnApprovalStep(mntLead, delegatedReq, delegatedReq.steps[0], db.employees).allowed);

  const overdueRes = escalateOverdueRequests(db.requests, db.employees, '2026-12-06T09:00:00.000Z');
  assert.ok(overdueRes.escalatedIds.length >= 1);
});

test('hash-chained audit trail detects tampering', () => {
  const db = generateSeedState();
  assert.equal(verifyAuditChain(db.auditLogs).valid, true);
  const md = db.employees.find((e) => e.role === 'MD')!;
  const extended = appendAuditLog(db.auditLogs, {
    actorId: md.id,
    actorName: md.nameEn,
    actorRole: md.role,
    action: 'LOGIN',
    entityType: 'Session',
    entityId: 'sess-1',
    summary: 'Signed in',
  });
  assert.equal(verifyAuditChain(extended).valid, true);
  const tampered = extended.map((e, i) => (i === 1 ? { ...e, summary: 'EVIL' } : e));
  assert.equal(verifyAuditChain(tampered).valid, false);
});

test('rack configurator BOM & warehouse layout ROI calculator produce consistent engineering outputs', () => {
  const rack = calculateRackConfiguration({
    family: 'selective-pallet',
    bays: 4,
    levels: 4,
    bayWidthMm: 2700,
    depthMm: 1000,
    uprightHeightMm: 6000,
    loadPerLevelKg: 2000,
  });
  assert.equal(rack.bom.uprightFrames, 5);
  assert.equal(rack.bom.pairOfBeams, 16);
  assert.equal(rack.bom.anchorBolts, 20);
  assert.ok(rack.estimatedPriceMaxBdt > rack.estimatedPriceMinBdt);

  const layout = calculateWarehouseLayoutAndRoi({
    lengthM: 40,
    widthM: 25,
    clearHeightM: 9,
    palletLengthMm: 1200,
    palletWidthMm: 1000,
    palletHeightMm: 1500,
    palletWeightKg: 1000,
    forklift: 'reach-truck',
    warehouseRentPerSqftBdt: 35,
  });
  assert.equal(layout.recommendedAisleWidthMm, 2850);
  assert.ok(layout.proposedPalletPositions > layout.baselineFloorStackPositions);
  assert.ok(layout.estimatedPaybackMonths >= 3);
});

test('logo pipeline rejects SVG XSS, small PNGs, NDA clients, and expired permissions', () => {
  const xssSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>';
  const svgRes = sanitizeAndValidateSvg(xssSvg);
  assert.equal(svgRes.ok, false);

  const onclickSvg = '<svg xmlns="http://www.w3.org/2000/svg" onload="fetch(1)"><rect width="10" height="10"/></svg>';
  assert.equal(sanitizeAndValidateSvg(onclickSvg).ok, false);

  // Tiny 100x50 PNG header (< 200px min width)
  const tinyPng = Buffer.alloc(32);
  tinyPng[0] = 0x89; tinyPng[1] = 0x50; tinyPng[2] = 0x4e; tinyPng[3] = 0x47;
  tinyPng[4] = 0x0d; tinyPng[5] = 0x0a; tinyPng[6] = 0x1a; tinyPng[7] = 0x0a;
  tinyPng.writeUInt32BE(100, 16);
  tinyPng.writeUInt32BE(50, 20);
  const pngCheck = inspectLogoUpload(tinyPng, 'small.png');
  assert.equal(pngCheck.ok, false);

  // Valid 300x100 PNG header
  tinyPng.writeUInt32BE(300, 16);
  tinyPng.writeUInt32BE(100, 20);
  const validPng = inspectLogoUpload(tinyPng, 'valid.png');
  assert.equal(validPng.ok, true);
  assert.equal(validPng.width, 300);
  assert.ok(validPng.sha256);

  const db = generateSeedState();
  assert.equal(db.clients.length, 96);
  const pubOfficialClient = db.clients[0];
  const sampleDemoClient = { ...pubOfficialClient, isSampleDemo: true };
  const expiringClient = {
    ...pubOfficialClient,
    permission: { ...pubOfficialClient.permission, expiryDate: '2026-12-25' },
  };
  const ndaClient = {
    ...pubOfficialClient,
    confidentialNda: true,
    showOnWebsite: false,
    status: 'draft' as const,
  };

  assert.equal(canClientBeVisibleOnPublicSite(pubOfficialClient, db.siteSettings, 'production', '2026-12-06T00:00:00Z'), true);
  assert.equal(canClientBeVisibleOnPublicSite(sampleDemoClient, db.siteSettings, 'trial', '2026-12-06T00:00:00Z'), true);
  assert.equal(canClientBeVisibleOnPublicSite(sampleDemoClient, db.siteSettings, 'production', '2026-12-06T00:00:00Z'), false);
  assert.equal(evaluateClientReadiness(ndaClient).eligibleToPublish, false);
  assert.equal(isPermissionExpiringWithinDays(expiringClient, 30, '2026-12-06T00:00:00Z'), true);
  assert.equal(isPermissionExpired(expiringClient, '2026-12-30T00:00:00Z'), true);
});

test('locale formatting enforces DD-MM-YYYY Asia/Dhaka, lakh grouping, and unit conversions', () => {
  assert.equal(formatDateDDMMYYYY('2026-12-06T20:00:00.000Z'), '07-12-2026');
  assert.equal(formatMoneyLocalized(1234567, 'BDT', 'en'), '৳ 12,34,567');
  assert.equal(formatLength(254, 'in'), '10.0 in');
  assert.equal(formatMass(1000, 'lb'), '2,205 lb');
  assert.equal(convertToBdt(100, 'USD'), 11950);
  assert.equal(convertFromBdt(11950, 'USD'), 100);
});

import {
  buildMarqueeHalfTrack,
  extractClientFilterOptions,
  filterPublicClients,
  PublicClientItem,
} from './clientShowcase';

test('public client filtering, facet extraction, and marquee track duplication work deterministically', () => {
  const sample: PublicClientItem[] = [
    {
      id: 'c1',
      displayName: 'Apex Cold Logistics',
      logoDataUrl: 'data:image/svg+xml;base64,abc',
      logoFormat: 'svg',
      websiteUrl: 'https://example.com',
      country: 'Bangladesh',
      industry: 'Cold Chain & 3PL',
      projectType: 'Selective Pallet Rack',
      firstProjectYear: 2024,
      featured: true,
      isSampleDemo: true,
      linkedCaseStudyId: 'cs-001',
      testimonial: null,
    },
    {
      id: 'c2',
      displayName: 'Bengal RMG Hub',
      logoDataUrl: 'data:image/svg+xml;base64,def',
      logoFormat: 'svg',
      websiteUrl: 'https://example.org',
      country: 'UAE',
      industry: 'Garments & Textile',
      projectType: 'Mezzanine Floor',
      firstProjectYear: 2023,
      featured: false,
      isSampleDemo: false,
      linkedCaseStudyId: null,
      testimonial: {
        quoteEn: 'Delivered before peak season.',
        quoteBn: 'পিক সিজনের আগেই ডেলিভারি।',
        authorName: 'Director Ops',
        authorRole: 'Operations',
      },
    },
  ];

  const facets = extractClientFilterOptions(sample);
  assert.deepEqual(facets.industries, ['Cold Chain & 3PL', 'Garments & Textile']);
  assert.deepEqual(facets.countries, ['Bangladesh', 'UAE']);
  assert.deepEqual(facets.projectTypes, ['Mezzanine Floor', 'Selective Pallet Rack']);

  assert.equal(filterPublicClients(sample, { industry: 'Cold Chain & 3PL' }).length, 1);
  assert.equal(filterPublicClients(sample, { country: 'UAE' })[0]?.id, 'c2');
  assert.equal(filterPublicClients(sample, { featuredOnly: true }).length, 1);
  assert.equal(filterPublicClients(sample, { search: 'peak season' })[0]?.id, 'c2');

  const track = buildMarqueeHalfTrack(sample, 6);
  assert.equal(track.length, 6);
  assert.equal(track[0].id, 'c1');
  assert.equal(track[1].id, 'c2');
});

import { filterClientActivityLogs } from './clientShowcase';
import { detectLogoFormatAndMime, estimateRasterSharpnessFromGrayscale } from './logoPipeline';
import { canAccessModule } from './rbac';
import {
  canViewTrackedLocations,
  filterTrackedLocations,
  formatLocationsCsv,
  getLatestLocationsPerEmployee,
  recordUserLocation,
  shouldTrackEmployeeLocation,
} from './locationTracking';

test('filterClientActivityLogs filters by clientId (including comma-separated batch entries) and search query newest-first', () => {
  const logs = [
    {
      action: 'LOGIN',
      entityType: 'Session',
      entityId: 'emp-1',
      summary: 'Signed in',
      actorName: 'Admin',
      timestamp: '2026-12-07T08:00:00.000Z',
    },
    {
      action: 'CLIENT_SHOWCASE',
      entityType: 'ClientShowcase',
      entityId: 'cli-1',
      summary: 'Updated logo metadata',
      actorName: 'Sales Lead',
      timestamp: '2026-12-06T10:00:00.000Z',
    },
    {
      action: 'CLIENT_SHOWCASE',
      entityType: 'ClientShowcase',
      entityId: 'cli-1,cli-2',
      summary: 'Batch processed 2 logos (WebP/AVIF + grayscale)',
      actorName: 'MD User',
      timestamp: '2026-12-07T11:00:00.000Z',
    },
  ];

  const allEvents = filterClientActivityLogs(logs);
  assert.equal(allEvents.length, 2);
  assert.equal(allEvents[0].entityId, 'cli-1,cli-2'); // newest first

  const cli2Events = filterClientActivityLogs(logs, { clientId: 'cli-2' });
  assert.equal(cli2Events.length, 1);
  assert.equal(cli2Events[0].actorName, 'MD User');

  const searched = filterClientActivityLogs(logs, { search: 'metadata' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].entityId, 'cli-1');
});

test('detectLogoFormatAndMime rejects unsupported MIME and magic-byte spoofing', () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.equal(detectLogoFormatAndMime(pngHeader, 'logo.png', 'image/png').ok, true);
  assert.equal(detectLogoFormatAndMime(pngHeader, 'logo.png', 'text/html').ok, false);
  assert.equal(detectLogoFormatAndMime(pngHeader, 'fake.jpg', 'image/jpeg').ok, false);

  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"></svg>', 'utf-8');
  assert.equal(detectLogoFormatAndMime(svgBuf, 'logo.svg', 'image/svg+xml').format, 'svg');
  assert.equal(detectLogoFormatAndMime(svgBuf, 'spoof.png', 'image/png').ok, false);

  // Flat pixels vs crisp high-contrast pixels
  const flatPixels = new Uint8Array(40 * 40).fill(200);
  assert.equal(estimateRasterSharpnessFromGrayscale(flatPixels, 40, 40).isFlat, true);

  const crispPixels = new Uint8Array(40 * 40).fill(255);
  for (let y = 10; y < 30; y++) {
    for (let x = 10; x < 30; x++) crispPixels[y * 40 + x] = 20;
  }
  const crispRes = estimateRasterSharpnessFromGrayscale(crispPixels, 40, 40);
  assert.equal(crispRes.isFlat, false);
  assert.equal(crispRes.isBlurry, false);
});

test('location tracking tracks non-MD users, excludes MD tracking, and grants view strictly to MD', () => {
  const db = generateSeedState();
  const md = db.employees.find((e) => e.role === 'MD')!;
  const salesHead = db.employees.find((e) => e.departmentId === 'dept-sales' && e.role === 'DEPT_HEAD')!;
  const itAdmin = db.employees.find((e) => e.role === 'IT_ADMIN')!;
  const staff = db.employees.find((e) => e.role === 'STAFF')!;

  assert.equal(shouldTrackEmployeeLocation(md), false);
  assert.equal(shouldTrackEmployeeLocation(salesHead), true);
  assert.equal(shouldTrackEmployeeLocation(staff), true);

  assert.equal(canViewTrackedLocations(md), true);
  assert.equal(canViewTrackedLocations(salesHead), false);
  assert.equal(canViewTrackedLocations(itAdmin), false);
  assert.equal(canViewTrackedLocations(staff), false);

  assert.equal(canAccessModule(md, 'location-tracker'), true);
  assert.equal(canAccessModule(itAdmin, 'location-tracker'), false);
  assert.equal(canAccessModule(salesHead, 'location-tracker'), false);

  // Reject MD location capture
  const mdAttempt = recordUserLocation(
    [],
    md,
    { latitude: 23.87, longitude: 90.38, trackingMode: 'gps_auto' },
    'Browser',
    db.departments
  );
  assert.equal(mdAttempt.ok, false);

  // Reject out-of-range coordinates
  const badCoords = recordUserLocation(
    [],
    salesHead,
    { latitude: 120, longitude: 90.38, trackingMode: 'gps_auto' },
    'Browser',
    db.departments
  );
  assert.equal(badCoords.ok, false);

  // Accept valid staff & dept head coordinates
  const ping1 = recordUserLocation(
    [],
    salesHead,
    { latitude: 23.8759, longitude: 90.3795, accuracyMeters: 18.4, trackingMode: 'manual_checkin', note: '=SUM(1,2) Uttara Site' },
    'Chrome',
    db.departments,
    '2026-12-08T08:00:00.000Z'
  );
  assert.equal(ping1.ok, true);
  if (!ping1.ok) return;

  const ping2 = recordUserLocation(
    ping1.logs,
    salesHead,
    { latitude: 24.0958, longitude: 90.4125, accuracyMeters: 12, trackingMode: 'gps_auto', note: 'Gazipur Plant' },
    'Chrome',
    db.departments,
    '2026-12-08T10:00:00.000Z'
  );
  assert.equal(ping2.ok, true);
  if (!ping2.ok) return;

  const latest = getLatestLocationsPerEmployee(ping2.logs);
  assert.equal(latest.length, 1);
  assert.equal(latest[0].latitude, 24.0958);

  assert.equal(filterTrackedLocations(ping2.logs, { search: 'Gazipur' }).length, 1);

  const csv = formatLocationsCsv(ping1.logs);
  assert.ok(csv.includes("'=SUM(1,2) Uttara Site"));
});


