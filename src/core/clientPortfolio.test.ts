import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOGO_SHEET_METADATA,
  OFFICIAL_CLIENT_PORTFOLIO,
  buildOfficialClientShowcaseRecords,
} from './clientPortfolio.js';
import { hasCustomTransparentLogo } from './clientLogos.js';
import { canClientBeVisibleOnPublicSite } from './logoPipeline.js';
import { SiteSettings } from './types.js';

test('OFFICIAL_CLIENT_PORTFOLIO contains exactly 96 unique companies across 6 sheets of 16', () => {
  assert.equal(OFFICIAL_CLIENT_PORTFOLIO.length, 96);
  assert.equal(LOGO_SHEET_METADATA.length, 6);

  const uniqueNames = new Set(OFFICIAL_CLIENT_PORTFOLIO.map((c) => c.name));
  assert.equal(uniqueNames.size, 96);

  for (const meta of LOGO_SHEET_METADATA) {
    const inSheet = OFFICIAL_CLIENT_PORTFOLIO.filter(
      (c) => c.sheetNumber === meta.sheetNumber && c.sheetFile === meta.sheetFile,
    );
    assert.equal(inSheet.length, 16, `Expected 16 clients in ${meta.label}`);
  }
});

test('buildOfficialClientShowcaseRecords creates 96 published, visible, NDA-free client records with valid transparent SVGs', () => {
  const records = buildOfficialClientShowcaseRecords('comp-rack', '2026-12-24T00:00:00.000Z');
  assert.equal(records.length, 96);

  const uniqueIds = new Set(records.map((r) => r.id));
  assert.equal(uniqueIds.size, 96);

  const settings = { showSampleClientsInTrial: true } as SiteSettings;
  for (const rec of records) {
    assert.ok(rec.logoDataUrl?.startsWith('data:image/svg+xml;utf8,'));
    assert.equal(
      hasCustomTransparentLogo(rec.displayName),
      true,
      `Expected custom transparent SVG logo for ${rec.displayName}`,
    );
    const decoded = decodeURIComponent(rec.logoDataUrl || '');
    assert.equal(
      decoded.includes('width="240" height="80" rx="10"'),
      false,
      `Expected no opaque card rectangle behind ${rec.displayName}`,
    );
    assert.equal(
      decoded.includes('font-family=""'),
      false,
      `Expected valid XML font-family quotes in ${rec.displayName}`,
    );
    assert.equal(
      decoded.includes('font-family="Inter, "'),
      false,
      `Expected no nested double quotes in ${rec.displayName}`,
    );
    assert.equal(
      canClientBeVisibleOnPublicSite(rec, settings, 'production', '2026-12-24T00:00:00.000Z'),
      true,
      `Expected ${rec.displayName} to be publicly visible`,
    );
  }

  // Spot-check special character escaping on A&E and key sheet boundaries
  const ae = records.find((r) => r.displayName === 'A&E');
  assert.ok(ae);
  assert.ok(decodeURIComponent(ae.logoDataUrl || '').includes('A&amp;E'));
  assert.equal(records[0].displayName, '3i Logistics');
  assert.equal(records[15].displayName, 'FCI');
  assert.equal(records[16].displayName, 'Texeurop (BD) Ltd.');
  assert.equal(records[31].displayName, 'BTEX Global');
  assert.equal(records[32].displayName, 'M.M. Knitwear Ltd.');
  assert.equal(records[47].displayName, 'Ispahani');
  assert.equal(records[48].displayName, 'Tusuka');
  assert.equal(records[63].displayName, 'Impress-Newtex Composite Textiles Ltd.');
  assert.equal(records[64].displayName, 'Nestle');
  assert.equal(records[79].displayName, 'Fortis Group');
  assert.equal(records[80].displayName, 'Coca-Cola');
  assert.equal(records[95].displayName, 'Sun Pharma');
});
