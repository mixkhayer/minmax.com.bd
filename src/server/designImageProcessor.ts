import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import type { RackDesignSpecs } from '../core/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DESIGN_PREVIEW_DIR = path.join(DATA_DIR, 'design-previews');
export const DESIGN_VAULT_DIR = path.join(DATA_DIR, 'design-vault');

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function sanitizePathSegment(raw: string): string {
  return String(raw || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

export function resolveSafeDesignPath(baseDir: string, jobId: string, filename: string): string | null {
  const safeJob = sanitizePathSegment(jobId);
  const safeFile = sanitizePathSegment(filename);
  if (!safeJob || !safeFile || safeJob.includes('..') || safeFile.includes('..')) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, safeJob, safeFile);
  if (!target.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return target;
}

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function watermarkDraftPreview(
  sourceBuffer: Buffer,
  meta: { jobCode: string; version: number; companyName?: string },
): Promise<{ buffer: Buffer; mimeType: string; watermarkLabel: string }> {
  const image = sharp(sourceBuffer).rotate();
  const info = await image.metadata();
  const width = Math.max(640, Math.min(2048, info.width || 1280));
  const height = Math.max(360, Math.min(1536, info.height || 720));

  const resized = await image
    .resize({ width, height, fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer();

  const outMeta = await sharp(resized).metadata();
  const w = outMeta.width || width;
  const h = outMeta.height || height;

  const dateStr = new Date().toISOString().slice(0, 10);
  const watermarkLabel = `DRAFT PREVIEW · ${meta.jobCode} · v${meta.version} · ${dateStr} · NOT FOR FABRICATION`;
  const repeatText = escapeXml(`MinMax DRAFT · ${meta.jobCode} v${meta.version} · CONCEPT ONLY`);
  const stampText = escapeXml(watermarkLabel);
  const subStamp = escapeXml(
    meta.companyName
      ? `Prepared for ${meta.companyName.slice(0, 42)} · Property of MinMax Rack Industry Ltd.`
      : 'Property of MinMax Rack Industry Ltd. — Internal Approval Required Before Manufacturing',
  );

  const fontSize = Math.max(18, Math.round(w * 0.024));
  const stampHeight = Math.max(46, Math.round(h * 0.085));
  const stampFont = Math.max(12, Math.round(w * 0.013));
  const subFont = Math.max(10, Math.round(w * 0.01));

  const patternSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <pattern id="wmTile" width="${Math.round(fontSize * 18)}" height="${Math.round(fontSize * 7.5)}" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
          <text x="12" y="${Math.round(fontSize * 2.5)}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="2" fill="#ffffff" fill-opacity="0.28" stroke="#0f172a" stroke-opacity="0.22" stroke-width="1">
            ${repeatText}
          </text>
        </pattern>
      </defs>
      <rect x="0" y="0" width="${w}" height="${h}" fill="url(#wmTile)" />
      <rect x="0" y="${h - stampHeight}" width="${w}" height="${stampHeight}" fill="#0f172a" fill-opacity="0.78" />
      <line x1="0" y1="${h - stampHeight}" x2="${w}" y2="${h - stampHeight}" stroke="#d97706" stroke-width="2" />
      <text x="${Math.round(w * 0.025)}" y="${h - Math.round(stampHeight * 0.52)}" font-family="Arial, Helvetica, sans-serif" font-size="${stampFont}" font-weight="700" letter-spacing="1.2" fill="#fbbf24">
        ${stampText}
      </text>
      <text x="${Math.round(w * 0.025)}" y="${h - Math.round(stampHeight * 0.2)}" font-family="Arial, Helvetica, sans-serif" font-size="${subFont}" font-weight="500" fill="#e2e8f0">
        ${subStamp}
      </text>
      <rect x="${w - Math.round(w * 0.16)}" y="14" width="${Math.round(w * 0.14)}" height="28" rx="4" fill="#0f172a" fill-opacity="0.75" stroke="#fbbf24" stroke-opacity="0.8" stroke-width="1" />
      <text x="${w - Math.round(w * 0.09)}" y="33" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${Math.max(11, Math.round(w * 0.011))}" font-weight="700" letter-spacing="1" fill="#fef3c7">
        DRAFT v${meta.version}
      </text>
    </svg>
  `;

  const watermarked = await sharp(resized)
    .composite([{ input: Buffer.from(patternSvg), top: 0, left: 0 }])
    .png({ compressionLevel: 8 })
    .toBuffer();

  return {
    buffer: watermarked,
    mimeType: 'image/png',
    watermarkLabel,
  };
}

export async function saveDesignDraftPair(params: {
  jobId: string;
  jobCode: string;
  version: number;
  cleanBuffer: Buffer;
  companyName?: string;
}): Promise<{
  cleanFilename: string;
  watermarkedFilename: string;
  mimeType: string;
  watermarkLabel: string;
}> {
  const safeJob = sanitizePathSegment(params.jobId);
  const previewJobDir = path.join(DESIGN_PREVIEW_DIR, safeJob);
  const vaultJobDir = path.join(DESIGN_VAULT_DIR, safeJob);
  ensureDir(previewJobDir);
  ensureDir(vaultJobDir);

  const normalizedClean = await sharp(params.cleanBuffer)
    .rotate()
    .resize({ width: 1600, height: 1200, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 6 })
    .toBuffer();

  const wm = await watermarkDraftPreview(normalizedClean, {
    jobCode: params.jobCode,
    version: params.version,
    companyName: params.companyName,
  });

  const stamp = Date.now();
  const cleanFilename = sanitizePathSegment(`v${params.version}-clean-${stamp}.png`);
  const watermarkedFilename = sanitizePathSegment(`v${params.version}-preview-${stamp}.png`);

  fs.writeFileSync(path.join(vaultJobDir, cleanFilename), normalizedClean);
  fs.writeFileSync(path.join(previewJobDir, watermarkedFilename), wm.buffer);

  return {
    cleanFilename,
    watermarkedFilename,
    mimeType: wm.mimeType,
    watermarkLabel: wm.watermarkLabel,
  };
}

export async function renderDimensionalBlueprintPng(params: {
  jobCode: string;
  projectTitle: string;
  companyName: string;
  specs: RackDesignSpecs;
  version: number;
}): Promise<Buffer> {
  const { specs } = params;
  const W = 1280;
  const H = 720;
  const marginX = 110;
  const topY = 125;
  const floorY = 560;
  const drawW = W - marginX * 2;
  const drawH = floorY - topY;

  const bays = Math.max(1, Math.min(8, Math.round(specs.bays || 4)));
  const levels = Math.max(1, Math.min(7, Math.round(specs.levels || 4)));
  const bayW = drawW / bays;
  const levelStep = (drawH - 42) / levels;

  const uprights: string[] = [];
  for (let i = 0; i <= bays; i += 1) {
    const x = Math.round(marginX + i * bayW);
    uprights.push(`<rect x="${x - 6}" y="${topY}" width="12" height="${floorY - topY}" fill="#1d4ed8" />`);
    uprights.push(`<rect x="${x - 14}" y="${floorY - 6}" width="28" height="6" fill="#334155" />`);
    uprights.push(`<rect x="${x - 9}" y="${floorY - 46}" width="18" height="40" fill="#f59e0b" fill-opacity="0.85" stroke="#b45309" stroke-width="1" />`);
  }

  const beams: string[] = [];
  const pallets: string[] = [];
  for (let lvl = 1; lvl <= levels; lvl += 1) {
    const y = Math.round(floorY - lvl * levelStep);
    for (let b = 0; b < bays; b += 1) {
      const bx = Math.round(marginX + b * bayW + 6);
      const bw = Math.round(bayW - 12);
      beams.push(`<rect x="${bx}" y="${y}" width="${bw}" height="12" fill="#ea580c" stroke="#9a3412" stroke-width="0.8" />`);
      if (lvl <= levels && (b + lvl) % 3 !== 0) {
        const palletW = Math.round(bw * 0.42);
        const palletH = Math.round(Math.min(54, levelStep * 0.56));
        pallets.push(
          `<rect x="${bx + 10}" y="${y - palletH}" width="${palletW}" height="${palletH - 7}" fill="#e2e8f0" stroke="#64748b" stroke-width="1" />`,
          `<rect x="${bx + 10}" y="${y - 7}" width="${palletW}" height="7" fill="#a16207" />`,
          `<rect x="${bx + bw - palletW - 10}" y="${y - palletH}" width="${palletW}" height="${palletH - 7}" fill="#cbd5e1" stroke="#64748b" stroke-width="1" />`,
          `<rect x="${bx + bw - palletW - 10}" y="${y - 7}" width="${palletW}" height="7" fill="#a16207" />`,
        );
      }
    }
    beams.push(
      `<text x="${marginX - 18}" y="${y + 9}" text-anchor="end" font-family="monospace" font-size="12" fill="#334155">L${lvl}</text>`,
    );
  }

  // Bay width dimension guides
  const dimTotalW = specs.bays * specs.bayWidthMm;
  const bayGuide = `
    <line x1="${marginX}" y1="${floorY + 34}" x2="${marginX + drawW}" y2="${floorY + 34}" stroke="#0f172a" stroke-width="1.2" />
    <line x1="${marginX}" y1="${floorY + 22}" x2="${marginX}" y2="${floorY + 46}" stroke="#0f172a" stroke-width="1.2" />
    <line x1="${marginX + drawW}" y1="${floorY + 22}" x2="${marginX + drawW}" y2="${floorY + 46}" stroke="#0f172a" stroke-width="1.2" />
    <text x="${marginX + drawW / 2}" y="${floorY + 56}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#0f172a">
      TOTAL LENGTH: ${dimTotalW.toLocaleString()} mm (${specs.bays} BAYS × ${specs.bayWidthMm} mm) · DEPTH: ${specs.rackDepthMm} mm
    </text>
  `;

  const heightGuide = `
    <line x1="${W - 62}" y1="${topY}" x2="${W - 62}" y2="${floorY}" stroke="#0f172a" stroke-width="1.2" />
    <line x1="${W - 74}" y1="${topY}" x2="${W - 50}" y2="${topY}" stroke="#0f172a" stroke-width="1.2" />
    <line x1="${W - 74}" y1="${floorY}" x2="${W - 50}" y2="${floorY}" stroke="#0f172a" stroke-width="1.2" />
    <text x="${W - 44}" y="${(topY + floorY) / 2}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#0f172a" transform="rotate(90 ${W - 44} ${(topY + floorY) / 2})">
      HEIGHT ${specs.clearHeightMm} mm
    </text>
  `;

  const gridLines: string[] = [];
  for (let gx = 40; gx < W; gx += 40) {
    gridLines.push(`<line x1="${gx}" y1="88" x2="${gx}" y2="${H - 80}" stroke="#cbd5e1" stroke-opacity="0.45" stroke-width="0.6" />`);
  }
  for (let gy = 88; gy < H - 80; gy += 40) {
    gridLines.push(`<line x1="0" y1="${gy}" x2="${W}" y2="${gy}" stroke="#cbd5e1" stroke-opacity="0.45" stroke-width="0.6" />`);
  }

  const topPlanBoxX = 48;
  const topPlanBoxY = 104;
  const miniRowCount = Math.min(4, Math.max(1, Math.round(specs.rows || 2)));
  const miniRowsSvg: string[] = [];
  for (let r = 0; r < miniRowCount; r += 1) {
    const ry = topPlanBoxY + 26 + r * 20;
    miniRowsSvg.push(`<rect x="${topPlanBoxX + 12}" y="${ry}" width="176" height="8" rx="1" fill="#1d4ed8" />`);
    if (r % 2 === 0 && r < miniRowCount - 1) {
      miniRowsSvg.push(
        `<line x1="${topPlanBoxX + 12}" y1="${ry + 14}" x2="${topPlanBoxX + 188}" y2="${ry + 14}" stroke="#d97706" stroke-dasharray="5 4" stroke-width="1" />`,
      );
    }
  }
  const topPlanHeight = 36 + miniRowCount * 20;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <rect width="${W}" height="${H}" fill="#f8fafc" />
      <rect width="${W}" height="88" fill="#0f172a" />
      <line x1="0" y1="88" x2="${W}" y2="88" stroke="#d97706" stroke-width="3" />
      <text x="42" y="38" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#ffffff">
        ${escapeXml(params.projectTitle.slice(0, 56))}
      </text>
      <text x="42" y="64" font-family="monospace" font-size="13" fill="#cbd5e1">
        ${escapeXml(params.jobCode)} · ${escapeXml(params.companyName.slice(0, 42))} · ${escapeXml(specs.systemType)} · ${specs.loadPerLevelKg} kg/lvl UDL · ${escapeXml(specs.steelGrade)}
      </text>
      <text x="${W - 42}" y="44" text-anchor="end" font-family="monospace" font-size="13" font-weight="700" fill="#fbbf24">
        ELEVATION CONCEPT v${params.version}
      </text>
      <text x="${W - 42}" y="66" text-anchor="end" font-family="monospace" font-size="11" fill="#94a3b8">
        AISLE: ${specs.aisleWidthMm} mm · ROWS: ${specs.rows} · DECK: ${escapeXml(specs.deckingType)}
      </text>
      ${gridLines.join('\n')}
      <rect x="${topPlanBoxX}" y="${topPlanBoxY}" width="200" height="${topPlanHeight}" rx="4" fill="#ffffff" fill-opacity="0.92" stroke="#cbd5e1" stroke-width="1" />
      <text x="${topPlanBoxX + 12}" y="${topPlanBoxY + 17}" font-family="monospace" font-size="10" font-weight="700" fill="#0f172a">
        TOP PLAN · ${specs.rows}R × ${specs.bays}B (AISLE ${specs.aisleWidthMm})
      </text>
      ${miniRowsSvg.join('\n')}
      <rect x="65" y="${floorY}" width="${W - 130}" height="10" fill="#334155" />
      ${pallets.join('\n')}
      ${uprights.join('\n')}
      ${beams.join('\n')}
      ${bayGuide}
      ${heightGuide}
    </svg>
  `;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function saveVaultMasterFile(params: {
  jobId: string;
  originalName: string;
  buffer: Buffer;
}): { filename: string; sizeBytes: number } {
  const safeJob = sanitizePathSegment(params.jobId);
  const vaultJobDir = path.join(DESIGN_VAULT_DIR, safeJob);
  ensureDir(vaultJobDir);
  const safeOrig = sanitizePathSegment(params.originalName || 'master-file');
  const filename = sanitizePathSegment(`master-${Date.now()}-${safeOrig}`);
  fs.writeFileSync(path.join(vaultJobDir, filename), params.buffer);
  return { filename, sizeBytes: params.buffer.length };
}
