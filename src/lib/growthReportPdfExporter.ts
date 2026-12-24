import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  SignedGrowthMonthlyReport,
  buildGrowthMilestonesCsv,
} from '../core/growthQueue';

const KIND_LABELS: Record<string, string> = {
  completed_task: 'Completed Task',
  sop_training: 'SOP Training',
  approved_draft: 'Approved Draft',
};

export function triggerGrowthCsvDownload(report: SignedGrowthMonthlyReport): string {
  const csv = buildGrowthMilestonesCsv(report);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const fileName = `MinMax-Growth-Milestones-${report.month}-${report.reportId}.csv`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export async function generateAndDownloadGrowthPdf(
  report: SignedGrowthMonthlyReport
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const fileName = `MinMax-Growth-Milestones-${report.month}-${report.reportId}.pdf`;

  const verifyPayload = JSON.stringify({
    reportId: report.reportId,
    month: report.month,
    emp: report.employeeId,
    pts: report.summary.totalPoints,
    sig: report.signatureHex.slice(0, 24),
  });
  const qrDataUrl = await QRCode.toDataURL(verifyPayload, {
    width: 240,
    margin: 1,
    color: { dark: '#0F172A', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });

  // Top Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MinMax Rack Industry Ltd.', 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(186, 230, 253);
  doc.text(
    `Monthly Verified Growth Queue Milestones · ${report.monthLabel}`,
    14,
    21.5
  );
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Anti-Surveillance Governance Report — Verified Milestones Only (No Idle Telemetry)',
    14,
    27.5
  );

  // Verification QR Seal
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(172, 4.5, 25, 25, 2, 2, 'F');
  doc.addImage(qrDataUrl, 'PNG', 173.5, 6, 22, 22);

  // Report Metadata Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 41, 182, 24, 2, 2, 'FD');

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORT ID', 19, 48);
  doc.text('STAFF MEMBER', 72, 48);
  doc.text('DEPARTMENT', 124, 48);
  doc.text('GENERATED (UTC)', 160, 48);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.8);
  doc.setFont('courier', 'bold');
  doc.text(report.reportId, 19, 54);
  doc.setFont('helvetica', 'bold');
  doc.text(report.employeeName.slice(0, 26), 72, 54);
  doc.text(report.departmentName.slice(0, 20), 124, 54);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  doc.text(report.generatedAtIso.slice(0, 16).replace('T', ' '), 160, 54);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Role: ${report.employeeRole}`, 72, 60.5);
  doc.text(`Period: ${report.month} (${report.milestones.length} verified records)`, 19, 60.5);

  // Summary KPI Strip (4 Bento boxes)
  const kpis = [
    { label: 'TOTAL VERIFIED PTS', value: String(report.summary.totalPoints), sub: 'All categories' },
    {
      label: 'COMPLETED TASKS',
      value: String(report.summary.completedTasksPoints),
      sub: `${report.summary.completedTasksCount} verified task(s)`,
    },
    {
      label: 'SOP TRAININGS',
      value: String(report.summary.sopTrainingPoints),
      sub: `${report.summary.sopTrainingCount} module(s)`,
    },
    {
      label: 'APPROVED DRAFTS',
      value: String(report.summary.approvedDraftPoints),
      sub: `${report.summary.approvedDraftCount} human-approved`,
    },
  ];

  const boxW = 43;
  const gap = 3.33;
  kpis.forEach((k, idx) => {
    const x = 14 + idx * (boxW + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 71, boxW, 20, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3.5, 76.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, x + 3.5, 84.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, x + 3.5, 88.5);
  });

  // Table Header
  let y = 100;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(51, 65, 85);
  doc.text('DATE', 16.5, y + 5);
  doc.text('CATEGORY', 37, y + 5);
  doc.text('MILESTONE TITLE', 66, y + 5);
  doc.text('VERIFIED BY', 142, y + 5);
  doc.text('PTS', 193, y + 5, { align: 'right' });
  y += 9;

  if (report.milestones.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `No verified milestones recorded during ${report.monthLabel}.`,
      16.5,
      y + 6
    );
    y += 14;
  } else {
    for (const m of report.milestones) {
      if (y > 245) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text((m.completedAt || '').slice(0, 10), 16.5, y + 4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(15, 118, 110);
      doc.text(KIND_LABELS[m.kind] || m.kind, 37, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      const titleLines = doc.splitTextToSize(m.title, 73).slice(0, 2);
      doc.text(titleLines, 66, y + 4);

      doc.setFontSize(6.8);
      doc.setTextColor(71, 85, 105);
      const verLines = doc.splitTextToSize(m.verifiedBy, 38).slice(0, 2);
      doc.text(verLines, 142, y + 4);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(4, 120, 87);
      doc.text(`+${m.points}`, 193, y + 4, { align: 'right' });

      const rowH = Math.max(titleLines.length, verLines.length) * 3.8 + 4.5;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(14, y + rowH - 1.5, 196, y + rowH - 1.5);
      y += rowH;
    }
  }

  // Cryptographic Signature Seal Footer
  const sigY = Math.min(Math.max(y + 10, 248), 258);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(14, sigY, 182, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(15, 23, 42);
  doc.text('CRYPTOGRAPHIC INTEGRITY SIGNATURE', 18, sigY + 6);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(30, 64, 175);
  doc.text(`${report.algorithm}: ${report.signatureHex}`, 18, sigY + 11.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`SHA-256 Digest: ${report.canonicalDigest}`, 18, sigY + 16.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This document certifies verified completed tasks, SOP micro-trainings, and human-approved drafts only. Zero idle-time surveillance telemetry was recorded.',
    18,
    sigY + 23
  );

  doc.save(fileName);
  return fileName;
}
