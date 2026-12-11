import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canApproveAndPublishBlog,
  isPubliclyVisibleBlog,
  resolveBlogSaveTransition,
  resolveFooterControl,
  resolveHeaderControl,
  resolveHomeHeroSection,
} from './cmsWorkflow';
import { computeSupplierQualityAndDeliveryRating, buildVendorReliabilityMetrics } from './supplierReliability';
import { buildFinancePdfReportSummary } from './financeLogic';
import { generateSeedState } from './seedData';
import { BlogArticle, Employee } from './types';

function makeArticle(overrides: Partial<BlogArticle> = {}): BlogArticle {
  return {
    id: 'blog-test-1',
    slug: 'rack-load-guide',
    titleEn: 'Pallet Rack Deflection Guide',
    titleBn: 'প্যালেট র‍্যাক লোড গাইড',
    excerptEn: 'L/200 beam sizing standards.',
    excerptBn: 'বিম সাইজিং।',
    bodyEn: 'Detailed structural guidance for selective pallet beams.',
    authorName: 'Sales Engineering Desk',
    publishedAt: '2026-12-10',
    publishedToWeb: false,
    seoTitle: 'Pallet Rack Guide',
    seoDescription: 'Deflection standards',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    syncStatus: 'synced',
    ...overrides,
  };
}

test('Designated non-MD editor can save draft & submit for MD approval, but cannot approve/publish directly', () => {
  const db = generateSeedState();
  const salesHead = db.employees.find((e: Employee) => e.departmentId === 'dept-sales' && e.role === 'DEPT_HEAD')!;
  const mdUser = db.employees.find((e: Employee) => e.role === 'MD')!;

  assert.equal(canApproveAndPublishBlog(salesHead), false);
  assert.equal(canApproveAndPublishBlog(mdUser), true);

  // Non-MD submits for MD approval
  const submitted = resolveBlogSaveTransition({
    viewer: salesHead,
    incoming: makeArticle({ designatedAuthorId: salesHead.id }),
    action: 'submit_for_approval',
    nowIso: '2026-12-11T09:00:00.000Z',
  });
  assert.equal(submitted.ok, true);
  assert.equal(submitted.article?.workflowStatus, 'pending_md_approval');
  assert.equal(submitted.article?.publishedToWeb, false);
  assert.equal(isPubliclyVisibleBlog(submitted.article!), false);

  // Non-MD trying to force publish is rejected cleanly
  const blocked = resolveBlogSaveTransition({
    viewer: salesHead,
    incoming: makeArticle({ designatedAuthorId: salesHead.id, publishedToWeb: true }),
    action: 'approve_publish',
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'MD_APPROVAL_REQUIRED');

  // MD approves & publishes
  const published = resolveBlogSaveTransition({
    viewer: mdUser,
    incoming: submitted.article!,
    existing: submitted.article!,
    action: 'approve_publish',
    nowIso: '2026-12-11T10:00:00.000Z',
  });
  assert.equal(published.ok, true);
  assert.equal(published.article?.workflowStatus, 'published');
  assert.equal(published.article?.publishedToWeb, true);
  assert.equal(published.article?.approvedByMdId, mdUser.id);
  assert.equal(isPubliclyVisibleBlog(published.article!), true);
});

test('Header, Hero, and Footer CMS resolvers fall back cleanly to company defaults', () => {
  const db = generateSeedState();
  const header = resolveHeaderControl({ ...db.siteSettings, headerControl: undefined });
  assert.equal(header.ctaPath, '/contact');
  assert.equal(header.showTopTrustStrip, true);

  const hero = resolveHomeHeroSection(
    {
      ...db.siteSettings,
      heroSection: {
        eyebrowEn: 'Custom Eyebrow',
        eyebrowBn: 'কাস্টম',
        headlineEn: 'Custom Hero Headline',
        headlineBn: 'কাস্টম শিরোনাম',
        subheadlineEn: 'Custom subheadline',
        subheadlineBn: 'কাস্টম বিবরণ',
        primaryCtaLabelEn: 'Configure Now',
        primaryCtaLabelBn: 'শুরু',
        primaryCtaPath: '/configurator',
        secondaryCtaLabelEn: 'Catalog',
        secondaryCtaLabelBn: 'ক্যাটালগ',
        secondaryCtaPath: '/products',
        heroImageUrl: '/assets/aistudio/MD_minmax_bf6a7d32.png',
        heroBadgeLocation: 'Gazipur Line A',
        heroBadgeIso: 'ISO 9001:2015',
      },
    },
    db.companyProfile
  );
  assert.equal(hero.headlineEn, 'Custom Hero Headline');
  assert.equal(hero.primaryCtaPath, '/configurator');

  const footer = resolveFooterControl(db.siteSettings, db.companyProfile);
  assert.equal(footer.copyrightText, '2007-2026 · MinMax Family');
});

test('Supplier Quality & Delivery Compliance rating and Finance PDF report helpers compute accurately', () => {
  const db = generateSeedState();
  const metrics = buildVendorReliabilityMetrics(db.vendorReliabilities || [], 'all', 'reliability');
  const ratings = computeSupplierQualityAndDeliveryRating(metrics);
  assert.ok(ratings.length > 0);
  for (const row of ratings) {
    assert.ok(row.qualityScorePct >= 0 && row.qualityScorePct <= 100);
    assert.ok(row.compositeCompliancePct >= 0 && row.compositeCompliancePct <= 100);
  }

  const pdfReport = buildFinancePdfReportSummary({
    entries: db.financeEntries || [],
    interCompanyTxs: db.interCompanyTransactions || [],
    consolidatedMode: true,
    activeCompanyId: 'comp-rack',
    companyName: 'MinMax Rack Industry Ltd.',
  });
  assert.equal(pdfReport.scopeLabel, 'Consolidated MinMax Group (All 4 Entities)');
  assert.equal(pdfReport.rows.length, (db.financeEntries || []).length);
});
