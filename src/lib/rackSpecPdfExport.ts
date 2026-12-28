import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  CompanyProfileConfig,
  CurrencyCode,
  DimensionUnit,
  WeightUnit,
} from '../core/types';
import { RackConfiguratorOutput, RackFamilyOption } from '../core/rackEngineering';
import { formatDateDDMMYYYY, formatLength, formatMass } from '../core/locale';
import { DEFAULT_EXCHANGE_RATES, convertFromBdt } from '../core/currency';

export interface RackSpecPdfParams {
  company: CompanyProfileConfig;
  family: RackFamilyOption;
  bays: number;
  levels: number;
  bayWidthMm: number;
  depthMm: number;
  uprightHeightMm: number;
  loadPerLevelKg: number;
  output: RackConfiguratorOutput;
  currency: CurrencyCode;
  dimUnit: DimensionUnit;
  weightUnit: WeightUnit;
  shareUrl: string;
  customNotes?: string;
}

const FAMILY_LABELS: Record<RackFamilyOption, string> = {
  'selective-pallet': 'Selective Heavy Duty Pallet Rack',
  'double-deep-pallet': 'Double-Deep Pallet Rack',
  'drive-in-pallet': 'Drive-In High-Density Pallet Rack',
  'longspan-shelving': 'Longspan Carton Shelving',
  'mezzanine-platform': 'Multi-Tier Mezzanine System',
};

const CURRENCY_PREFIX: Record<CurrencyCode, string> = {
  BDT: 'BDT ',
  USD: 'USD ',
  EUR: 'EUR ',
  GBP: 'GBP ',
  AED: 'AED ',
};

function formatPdfMoney(amountBdt: number, currency: CurrencyCode): string {
  const converted = convertFromBdt(amountBdt, currency, DEFAULT_EXCHANGE_RATES);
  if (currency === 'BDT') {
    return `${CURRENCY_PREFIX[currency]}${Math.round(converted).toLocaleString('en-IN')}`;
  }
  return `${CURRENCY_PREFIX[currency]}${converted.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function pdfSafeText(input: string): string {
  return input
    .replace(/×/g, 'x')
    .replace(/·/g, '|')
    .replace(/–|—/g, '-')
    .replace(/±/g, '+/-')
    .replace(/৳/g, 'BDT ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function loadLogoPngDataUrl(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('logo load failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    const maxW = 240;
    const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function getRackSpecFileName(
  bays: number,
  levels: number,
  bayWidthMm: number,
  depthMm: number
): string {
  return `MinMax-Rack-Spec-${bays}B${levels}L-${bayWidthMm}x${depthMm}.pdf`;
}

/**
 * Generates an official A4 preliminary engineering specification PDF document
 * for the configured pallet rack system with native vector front elevation,
 * structured parameter matrix, BOM schedule, and scannable share QR code.
 */
export async function buildRackSpecPdf(params: RackSpecPdfParams): Promise<jsPDF> {
  const {
    company,
    family,
    bays,
    levels,
    bayWidthMm,
    depthMm,
    uprightHeightMm,
    loadPerLevelKg,
    output,
    currency,
    dimUnit,
    weightUnit,
    shareUrl,
    customNotes,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2; // 186 mm
  const refCode = `MM-CFG-${bays}B${levels}L-${bayWidthMm}x${depthMm}`;
  const today = formatDateDDMMYYYY(new Date().toISOString());

  // Color tokens (MinMax brand navy + slate)
  const NAVY: [number, number, number] = [40, 42, 117];
  const BLUE: [number, number, number] = [55, 95, 156];
  const INK: [number, number, number] = [15, 23, 42];
  const MUTED: [number, number, number] = [71, 85, 105];
  const SUBTLE: [number, number, number] = [148, 163, 184];
  const BORDER: [number, number, number] = [203, 213, 225];
  const SOFT_BG: [number, number, number] = [248, 250, 252];
  const TINT_BG: [number, number, number] = [238, 244, 251];
  const AMBER_BG: [number, number, number] = [255, 251, 235];
  const AMBER_BORDER: [number, number, number] = [245, 158, 11];
  const AMBER_TEXT: [number, number, number] = [146, 64, 14];
  const BEAM_ORANGE: [number, number, number] = [234, 88, 12];
  const PALLET_FILL: [number, number, number] = [219, 234, 254];

  doc.setProperties({
    title: `${company.mainLegalEntity} - Rack Specification (${refCode})`,
    subject: 'Preliminary Engineering Specification & Bill of Materials',
    author: company.mainLegalEntity,
    creator: 'MinMax Interactive Rack Configurator',
  });

  // Top Brand Accent Strip
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 4, 'F');

  let y = 10;

  // Attempt logo + QR in parallel
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadLogoPngDataUrl('/assets/aistudio/minmax-logo-240_39bcc1d6.webp'),
    QRCode.toDataURL(shareUrl, {
      margin: 1,
      width: 144,
      errorCorrectionLevel: 'M',
      color: { dark: '#282A75', light: '#FFFFFF' },
    }).catch(() => null),
  ]);

  // Letterhead Left
  let textStartX = margin;
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', margin, y + 0.5, 24, 10.5);
    textStartX = margin + 27;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(company.mainLegalEntity), textStartX, y + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(pdfSafeText(company.isoCertification), textStartX, y + 8.5);
  doc.text(pdfSafeText(`Hotline: ${company.hotline} | ${company.emails.info}`), textStartX, y + 12);

  // Letterhead Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('ENGINEERING SPECIFICATION', pageW - margin, y + 4.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(`Ref: ${refCode}  |  Rev 01`, pageW - margin, y + 8.3, { align: 'right' });
  doc.text(`Date: ${today}  |  Preliminary`, pageW - margin, y + 12, { align: 'right' });

  y += 16;
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  // 4-Card Summary KPI Strip
  const kpiGap = 3;
  const kpiWidths = [41, 32, 38, contentW - 41 - 32 - 38 - kpiGap * 3];
  const kpiData = [
    {
      label: 'TOTAL LOAD CAPACITY',
      value: pdfSafeText(formatMass(output.totalLoadCapacityKg, weightUnit)),
      highlight: false,
    },
    {
      label: 'PALLET POSITIONS',
      value: String(output.estimatedPalletPositions),
      highlight: false,
    },
    {
      label: 'EST. STEEL WEIGHT',
      value: pdfSafeText(formatMass(output.estimatedSteelWeightKg, weightUnit)),
      highlight: false,
    },
    {
      label: 'INDICATIVE PRICE BAND (VERIFY)',
      value: `${formatPdfMoney(output.estimatedPriceMinBdt, currency)} - ${formatPdfMoney(output.estimatedPriceMaxBdt, currency)}`,
      highlight: true,
    },
  ];

  let kx = margin;
  kpiData.forEach((kpi, idx) => {
    const kw = kpiWidths[idx];
    doc.setFillColor(...(kpi.highlight ? TINT_BG : SOFT_BG));
    doc.setDrawColor(...(kpi.highlight ? BLUE : BORDER));
    doc.setLineWidth(kpi.highlight ? 0.35 : 0.25);
    doc.roundedRect(kx, y, kw, 16, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...(kpi.highlight ? NAVY : MUTED));
    doc.text(kpi.label, kx + 3, y + 5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(kpi.highlight ? 8.8 : 11);
    doc.setTextColor(...(kpi.highlight ? NAVY : INK));
    doc.text(kpi.value, kx + 3, y + 11.8);

    kx += kw + kpiGap;
  });

  y += 22;

  // Section 1: Vector Scaled Front Elevation Diagram
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('1. SCALED FRONT ELEVATION DIAGRAM', margin, y);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  doc.text(
    pdfSafeText(`Total Run: ${formatLength(output.totalLengthMm, dimUnit)} x H: ${formatLength(output.totalHeightMm, dimUnit)}`),
    pageW - margin,
    y,
    { align: 'right' }
  );

  y += 2.5;
  const diagH = 52;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, diagH, 1.5, 1.5, 'FD');

  // Blueprint header bar inside diagram
  doc.setFillColor(...SOFT_BG);
  doc.rect(margin + 0.15, y + 0.15, contentW - 0.3, 6.2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + 6.4, pageW - margin, y + 6.4);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...MUTED);
  const visibleBays = Math.min(6, bays);
  doc.text(
    pdfSafeText(`Showing ${visibleBays} of ${bays} bays | ${levels} beam levels | ${formatMass(loadPerLevelKg, weightUnit)} / level UDL`),
    margin + 3,
    y + 4.3
  );
  doc.text('Scale: Schematic Front View', pageW - margin - 3, y + 4.3, { align: 'right' });

  // Subtle blueprint grid
  const plotLeft = margin + 12;
  const plotRight = pageW - margin - 12;
  const plotW = plotRight - plotLeft;
  const floorY = y + diagH - 9;
  const rackTopY = y + 12;
  const rackH = floorY - rackTopY;

  doc.setDrawColor(235, 241, 248);
  doc.setLineWidth(0.15);
  for (let gx = plotLeft; gx <= plotRight; gx += plotW / 8) {
    doc.line(gx, rackTopY - 2, gx, floorY);
  }
  for (let gy = rackTopY; gy < floorY; gy += rackH / 4) {
    doc.line(plotLeft - 4, gy, plotRight + 4, gy);
  }

  // Floor Slab
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.6);
  doc.line(plotLeft - 6, floorY, plotRight + 6, floorY);

  // Uprights + Bracing Base Plates
  const bayW = plotW / visibleBays;
  for (let i = 0; i <= visibleBays; i++) {
    const ux = plotLeft + i * bayW;
    doc.setFillColor(...NAVY);
    doc.rect(ux - 0.85, rackTopY, 1.7, rackH, 'F');
    doc.setFillColor(...INK);
    doc.rect(ux - 1.9, floorY - 1.1, 3.8, 1.1, 'F');
  }

  // Beams & Pallets
  const levelStep = rackH / levels;
  for (let lvl = 0; lvl < levels; lvl++) {
    const beamY = floorY - (lvl + 1) * levelStep + 2.8;
    const palletH = Math.max(2.6, levelStep - 4.4);
    for (let b = 0; b < visibleBays; b++) {
      const bx = plotLeft + b * bayW + 0.9;
      const bw = bayW - 1.8;
      // Orange box beam
      doc.setFillColor(...BEAM_ORANGE);
      doc.rect(bx, beamY, bw, 1.6, 'F');
      // Two pallet silhouettes per bay
      const pw = Math.max(2, bw / 2 - 2.2);
      const py = beamY - palletH - 0.35;
      doc.setFillColor(...PALLET_FILL);
      doc.setDrawColor(...BLUE);
      doc.setLineWidth(0.2);
      doc.rect(bx + 1.4, py, pw, palletH, 'FD');
      doc.rect(bx + bw / 2 + 0.8, py, pw, palletH, 'FD');
    }
  }

  // Dimension line under floor datum
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(plotLeft, floorY + 4, plotRight, floorY + 4);
  doc.line(plotLeft, floorY + 2.8, plotLeft, floorY + 5.2);
  doc.line(plotRight, floorY + 2.8, plotRight, floorY + 5.2);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED);
  doc.text(
    pdfSafeText(`Overall Length: ${formatLength(output.totalLengthMm, dimUnit)} (${bays} Bays)`),
    pageW / 2,
    floorY + 6.9,
    { align: 'center' }
  );
  doc.setFont('courier', 'normal');
  doc.text('FFL +/-0.00', plotRight + 5, floorY + 2.6, { align: 'right' });

  y += diagH + 5.5;

  // Section 2: Structural Parameters Matrix
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('2. STRUCTURAL PARAMETERS & SYSTEM SIZING', margin, y);
  y += 2.5;

  const paramPairs: Array<[string, string, string, string]> = [
    [
      'Rack System Family',
      FAMILY_LABELS[family] || family,
      'Bays x Beam Levels',
      `${bays} bays x ${levels} levels`,
    ],
    [
      'Bay Width (Clear Span)',
      pdfSafeText(formatLength(bayWidthMm, dimUnit)),
      'Rack Frame Depth',
      pdfSafeText(formatLength(depthMm, dimUnit)),
    ],
    [
      'Upright Frame Height',
      pdfSafeText(formatLength(uprightHeightMm, dimUnit)),
      'UDL Capacity / Level',
      pdfSafeText(formatMass(loadPerLevelKg, weightUnit)),
    ],
    [
      'Overall Footprint (Run x H)',
      pdfSafeText(`${formatLength(output.totalLengthMm, dimUnit)} x ${formatLength(output.totalHeightMm, dimUnit)}`),
      'Units / Currency',
      `${dimUnit} / ${weightUnit} | ${currency}`,
    ],
  ];

  const colW = [38, 55, 38, 55];
  const rowH = 7.6;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.22);

  paramPairs.forEach((row, rIdx) => {
    const ry = y + rIdx * rowH;
    let cx = margin;
    row.forEach((cell, cIdx) => {
      const isLabel = cIdx === 0 || cIdx === 2;
      doc.setFillColor(...(isLabel ? SOFT_BG : ([255, 255, 255] as [number, number, number])));
      doc.rect(cx, ry, colW[cIdx], rowH, 'FD');

      doc.setFont(isLabel ? 'helvetica' : 'courier', isLabel ? 'normal' : 'bold');
      doc.setFontSize(isLabel ? 7.2 : 7.5);
      doc.setTextColor(...(isLabel ? MUTED : INK));
      const trimmed = cell.length > 34 ? `${cell.slice(0, 32)}..` : cell;
      doc.text(trimmed, cx + 2.4, ry + 5);
      cx += colW[cIdx];
    });
  });

  y += paramPairs.length * rowH + 3;

  // Recommended Steel Profile Callout
  doc.setFillColor(...AMBER_BG);
  doc.setDrawColor(...AMBER_BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 11.5, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...AMBER_TEXT);
  doc.text('RECOMMENDED STEEL PROFILE (PRELIMINARY - VERIFY WITH ENGINEERING)', margin + 3, y + 4.4);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK);
  doc.text(pdfSafeText(output.recommendedSteelSpec), margin + 3, y + 8.7);

  y += 16;

  // Section 3: Automated Bill of Materials (BOM)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('3. AUTOMATED BILL OF MATERIALS (BOM)', margin, y);
  y += 2.5;

  const bomColW = [10, 96, 26, 22, 32];
  const bomHeaders = ['#', 'Component Description', 'Quantity', 'Unit', 'Spec Class'];
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentW, 7.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  let hx = margin;
  bomHeaders.forEach((h, idx) => {
    const align = idx === 2 ? 'right' : 'left';
    const tx = idx === 2 ? hx + bomColW[idx] - 3 : hx + 2.5;
    doc.text(h, tx, y + 4.8, { align });
    hx += bomColW[idx];
  });
  y += 7.2;

  const bomRows = [
    ['1', 'Upright Frames (Pre-punched Columns + Bracing + Base Plates)', String(output.bom.uprightFrames), 'Frames', 'CRCA Structural'],
    ['2', 'Box Beam Pairs (Welded Step/Box End Connectors)', String(output.bom.pairOfBeams), 'Pairs', 'Powder Coated'],
    ['3', 'Safety Lock Pins (Anti-uplift Connector Retention)', String(output.bom.safetyLockPins), 'Pcs', 'Zinc Plated'],
    ['4', 'Heavy-Duty Floor Anchor Bolts (Concrete Slab Fixing)', String(output.bom.anchorBolts), 'Pcs', 'M10/M12 Wedge'],
    ['5', 'Back-to-Back Row Spacers (Frame Alignment Tie)', String(output.bom.rowSpacers), 'Pcs', 'Formed Steel'],
    ['6', 'Decking Panels (Wire Mesh / Galvanized Shelf)', String(output.bom.deckingPanels), 'Panels', 'Optional Deck'],
  ];

  bomRows.forEach((row, rIdx) => {
    const ry = y + rIdx * 7.2;
    doc.setFillColor(...(rIdx % 2 === 1 ? SOFT_BG : ([255, 255, 255] as [number, number, number])));
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.rect(margin, ry, contentW, 7.2, 'FD');

    let rx = margin;
    row.forEach((val, cIdx) => {
      const isQty = cIdx === 2;
      const isIdx = cIdx === 0;
      doc.setFont(isQty || isIdx ? 'courier' : 'helvetica', isQty ? 'bold' : 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...(isIdx ? MUTED : cIdx === 4 ? MUTED : INK));
      const tx = isQty ? rx + bomColW[cIdx] - 3 : rx + 2.5;
      doc.text(val, tx, ry + 4.8, { align: isQty ? 'right' : 'left' });
      rx += bomColW[cIdx];
    });
  });

  y += bomRows.length * 7.2 + 5.5;

  // Section 4: Engineering Notes + QR Re-Open Link
  const notesBoxH = 29;
  doc.setFillColor(...SOFT_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin, y, contentW, notesBoxH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...NAVY);
  doc.text('4. ENGINEERING DISCLAIMER & LIVE RE-CONFIGURATION LINK', margin + 3.5, y + 5.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  const disclaimerLines = doc.splitTextToSize(
    pdfSafeText(
      `This specification sheet is a preliminary sizing and budget estimate prepared by the ${company.mainLegalEntity} Interactive Rack Configurator (reference trend: EN 15512). Final upright gauges, box beam profiles, floor anchor sizing, seismic bracing, and formal commercial quotation must be stamped by MinMax Engineering after an on-site warehouse floor and slab inspection.`
    ),
    contentW - 38
  );
  doc.text(disclaimerLines, margin + 3.5, y + 9.8);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...BLUE);
  const urlLines = doc.splitTextToSize(shareUrl, contentW - 38);
  doc.text(urlLines.slice(0, 1), margin + 3.5, y + 20.6);

  if (customNotes && customNotes.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...NAVY);
    const noteLine = doc.splitTextToSize(
      pdfSafeText(`Client Notes: ${customNotes.trim()}`),
      contentW - 38
    );
    doc.text(noteLine.slice(0, 1), margin + 3.5, y + 25.4);
  }

  if (qrDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(pageW - margin - 25.5, y + 2.4, 21.5, 21.5, 1, 1, 'FD');
    doc.addImage(qrDataUrl, 'PNG', pageW - margin - 24.5, y + 3.4, 19.5, 19.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...MUTED);
    doc.text('SCAN TO OPEN', pageW - margin - 14.75, y + 26.8, { align: 'center' });
  }

  // Footer & anchored Engineering Approval / Sign-off Block
  const footY = pageH - 12;
  const sigY = Math.min(footY - 22, Math.max(y + notesBoxH + 6, footY - 24));
  const sigW = (contentW - 10) / 3;
  const sigLabels = ['Prepared By (Client / Sales)', 'Reviewed By (Design Engineer)', 'Approved By (Engineering Head)'];
  sigLabels.forEach((lbl, idx) => {
    const sx = margin + idx * (sigW + 5);
    doc.setDrawColor(...SUBTLE);
    doc.setLineWidth(0.25);
    doc.line(sx, sigY + 9, sx + sigW, sigY + 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(lbl, sx, sigY + 12.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...SUBTLE);
    doc.text('Name / Signature / Date', sx, sigY + 15.8);
  });

  // Footer
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(margin, footY - 3, pageW - margin, footY - 3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...MUTED);
  doc.text(pdfSafeText(`HQ: ${company.hqAddress}`), margin, footY + 0.5);
  doc.text(pdfSafeText(`Factory: ${company.factoryAddress}`), margin, footY + 4);

  doc.setFont('courier', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...NAVY);
  doc.text(
    pdfSafeText(`${company.socialUrls.website}  |  Page 1 of 1`),
    pageW - margin,
    footY + 2.2,
    { align: 'right' }
  );

  return doc;
}

export async function downloadRackSpecPdf(params: RackSpecPdfParams): Promise<string> {
  const doc = await buildRackSpecPdf(params);
  const fileName = getRackSpecFileName(
    params.bays,
    params.levels,
    params.bayWidthMm,
    params.depthMm
  );
  doc.save(fileName);
  return fileName;
}
