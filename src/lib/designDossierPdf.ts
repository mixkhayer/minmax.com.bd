import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { RackDesignJob } from '../core/types';
import { computeDesignCosting, getStatusLabel } from '../core/rackDesignStudio';

function formatBdt(amount: number): string {
  return `BDT ${Math.round(amount || 0).toLocaleString('en-US')}`;
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportDesignApprovalDossierPdf(job: RackDesignJob): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 14;
  const contentW = W - M * 2;
  const financials = computeDesignCosting(job.costing, job.mdOverrideDiscountPct);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, W, 28, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 28, W, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('MINMAX RACK INDUSTRY LTD.', M, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Official Rack Design Approval, Costing & Factory Release Dossier', M, 18.5);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, M, 23.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(251, 191, 36);
  doc.text(job.jobCode, W - M, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(getStatusLabel(job.status, 'en').toUpperCase(), W - M, 18.5, { align: 'right' });
  doc.text(`Rev #${job.revisionCount} · Active v${job.activeDraftVersion || 0}`, W - M, 23.5, { align: 'right' });

  let y = 35;

  // Project & Client Block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(M, y, contentW, 24, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(job.projectTitle.slice(0, 62), M + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Client: ${job.companyName} (${job.clientName})`, M + 4, y + 13);
  doc.text(`Site: ${job.siteLocation || 'TBD'} · Email: ${job.clientEmail || '-'}`, M + 4, y + 18.5);

  doc.text(`System: ${job.specs.systemType}`, W - M - 4, y + 13, { align: 'right' });
  doc.text(
    `${job.specs.rows}R × ${job.specs.bays}B × ${job.specs.levels}L · ${job.specs.loadPerLevelKg} kg/lvl`,
    W - M - 4,
    y + 18.5,
    { align: 'right' },
  );

  y += 29;

  // Watermarked Draft Image Preview
  const activeDraft =
    job.draftVersions.find((d) => d.version === job.activeDraftVersion) ||
    job.draftVersions[job.draftVersions.length - 1];

  if (activeDraft) {
    const previewUrl = `/api/design-studio/preview/${encodeURIComponent(job.id)}/${encodeURIComponent(activeDraft.watermarkedFilename)}`;
    const dataUrl = await fetchImageAsDataUrl(previewUrl);
    if (dataUrl) {
      doc.setDrawColor(203, 213, 225);
      doc.rect(M, y, contentW, 64);
      doc.addImage(dataUrl, 'PNG', M + 1, y + 1, contentW - 2, 62, undefined, 'FAST');
      y += 69;
    }
  }

  // Engineering Spec Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Structural & Warehouse Specifications', M, y);
  y += 3.5;
  const specRows: Array<[string, string, string, string]> = [
    ['Bay Width', `${job.specs.bayWidthMm} mm`, 'Rack Depth', `${job.specs.rackDepthMm} mm`],
    ['Clear Height', `${job.specs.clearHeightMm} mm`, 'Aisle Width', `${job.specs.aisleWidthMm} mm`],
    ['Steel Grade', job.specs.steelGrade, 'Decking', job.specs.deckingType],
    ['Verified Weight', `${(job.verifiedSteelWeightKg || job.costing.steelWeightKg).toLocaleString()} kg`, 'Safety Factor', job.safetyFactor ? `${job.safetyFactor.toFixed(2)}×` : 'Pending CAD'],
    ['Drawing Rev', job.drawingRevision || 'Concept Stage', 'Finish Color', job.specs.finishColor],
  ];

  specRows.forEach((row, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 248 : 255, idx % 2 === 0 ? 250 : 255, idx % 2 === 0 ? 252 : 255);
    doc.rect(M, y, contentW, 6, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(row[0], M + 2.5, y + 4.1);
    doc.text(row[2], M + contentW / 2 + 2, y + 4.1);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(row[1], M + 36, y + 4.1);
    doc.text(row[3], M + contentW / 2 + 34, y + 4.1);
    y += 6;
  });

  y += 6;

  // Commercial Costing & MD Approval Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Commercial Costing, Discount & Margin Summary (Internal)', M, y);
  y += 3.5;

  const costRows: Array<[string, string]> = [
    ['Total Manufacturing Cost (Steel + Coating + Labor + Hardware + Install + Overhead)', formatBdt(financials.totalManufacturingCostBdt)],
    ['Proposed Gross Selling Price', formatBdt(financials.grossSellingPriceBdt)],
    [`Approved / Proposed Discount (${financials.effectiveDiscountPct.toFixed(2)}%)`, `- ${formatBdt(financials.effectiveDiscountBdt)}`],
    ['Taxable Net Subtotal', formatBdt(financials.taxableAmountBdt)],
    [`VAT (${job.costing.vatPct}%)`, formatBdt(financials.vatAmountBdt)],
    ['Grand Total Contract Value', formatBdt(financials.grandTotalBdt)],
    ['Gross Profit / Margin', `${formatBdt(financials.grossProfitBdt)} (${financials.grossMarginPct.toFixed(1)}%)`],
  ];

  costRows.forEach((row, idx) => {
    const isTotal = idx === 5;
    doc.setFillColor(isTotal ? 15 : idx % 2 === 0 ? 248 : 255, isTotal ? 23 : idx % 2 === 0 ? 250 : 255, isTotal ? 42 : idx % 2 === 0 ? 252 : 255);
    doc.rect(M, y, contentW, 6.2, 'F');
    doc.setFont('helvetica', isTotal ? 'bold' : 'normal');
    doc.setFontSize(isTotal ? 8.3 : 7.8);
    if (isTotal) {
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setTextColor(51, 65, 85);
    }
    doc.text(row[0], M + 2.5, y + 4.3);
    if (isTotal) {
      doc.setTextColor(251, 191, 36);
    } else {
      doc.setTextColor(15, 23, 42);
    }
    doc.text(row[1], W - M - 2.5, y + 4.3, { align: 'right' });
    y += 6.2;
  });

  y += 6;

  // Linked Factory Work Orders + QR
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Approvals & Factory Release Reference', M, y);
  y += 4;

  const qrPayload = `MINMAX-DESIGN|${job.jobCode}|${job.status}|WO:${job.linkedWorkOrderNos.join(',') || 'PENDING'}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 120, margin: 1 });

  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(M, y, contentW - 30, 26, 1.5, 1.5, 'D');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Client Approval: ${job.clientApprovedByName ? `${job.clientApprovedByName} (v${job.clientApprovedVersion || 1}) · ${job.clientApprovedAt?.slice(0, 10)}` : 'Pending Client Sign-Off'}`,
    M + 3,
    y + 6,
  );
  doc.text(
    `Final CAD Engineering: ${job.engineeringCompletedBy ? `${job.engineeringCompletedBy} · ${job.engineeringCompletedAt?.slice(0, 10)}` : 'Pending Engineering Release'}`,
    M + 3,
    y + 11.5,
  );
  doc.text(
    `MD Final Sign-Off: ${job.mdDecisionBy ? `${job.mdDecisionBy} · ${job.mdDecisionAt?.slice(0, 10)}` : 'Pending MD Decision'}`,
    M + 3,
    y + 17,
  );
  doc.text(
    `Factory Work Orders: ${job.linkedWorkOrderNos.length > 0 ? job.linkedWorkOrderNos.join(', ') : 'Not Released Yet'}`,
    M + 3,
    y + 22.5,
  );

  doc.addImage(qrDataUrl, 'PNG', W - M - 25, y, 25, 25);
  y += 32;

  if (job.mdDecisionNote) {
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(`MD Note: ${job.mdDecisionNote.slice(0, 140)}`, M, y);
    y += 6;
  }

  // Signature Footer
  const sigY = Math.max(y + 12, 260);
  const colW = contentW / 3;
  const sigLabels = ['Marketing / Sales Lead', 'Design Engineering Head', 'Managing Director (Final)'];
  sigLabels.forEach((lbl, idx) => {
    const sx = M + idx * colW + 4;
    doc.setDrawColor(148, 163, 184);
    doc.line(sx, sigY, sx + colW - 10, sigY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(lbl, sx, sigY + 4.5);
  });

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('MinMax Rack Industry Ltd. · ISO 9001:2015 Certified · Controlled Internal Release Document', W / 2, 289, { align: 'center' });

  doc.save(`MinMax-Design-Dossier-${job.jobCode}.pdf`);
}
