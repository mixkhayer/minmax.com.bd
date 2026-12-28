import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type { PurchaseOrder } from '../core/types';

function fmtBdt(n: number): string {
  return `BDT ${Math.round(n || 0).toLocaleString('en-US')}`;
}

export async function exportPurchaseOrderPdf(
  po: PurchaseOrder,
  companyName = 'MinMax Rack Industry Ltd.'
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Branded letterhead bar
  doc.setFillColor(40, 42, 117);
  doc.rect(0, 0, pageW, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(companyName, margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Gazipur Industrial Manufacturing Facility  |  ISO 9001:2015 Certified Racking', margin, 18);
  doc.text('OFFICIAL PURCHASE ORDER', pageW - margin, 12, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(po.poCode, pageW - margin, 18.5, { align: 'right' });
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Status: ${po.status.replace(/_/g, ' ').toUpperCase()}`, pageW - margin, 23.5, { align: 'right' });

  // QR verification badge
  const qrPayload = JSON.stringify({
    doc: 'PO',
    poCode: po.poCode,
    vendor: po.vendorCode,
    totalBdt: po.grandTotalBdt,
    designJob: po.designJobCode || undefined,
    mdApproved: Boolean(po.mdDecisionAt),
  });
  try {
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { margin: 1, width: 160 });
    doc.addImage(qrDataUrl, 'PNG', pageW - margin - 24, 33, 24, 24);
  } catch {
    // non-fatal QR render omission
  }

  // Vendor & Order metadata block
  let y = 37;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('VENDOR / SUPPLIER', margin, y);
  doc.text('ORDER DETAILS', margin + 88, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.text(`${po.vendorName} (${po.vendorCode})`, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`PR Ref: ${po.prCode}${po.rfqCode ? `  |  RFQ: ${po.rfqCode}` : ''}`, margin + 88, y);
  y += 4.5;
  doc.text(po.vendorLocation || 'Dhaka / Gazipur, Bangladesh', margin, y);
  doc.text(`Date: ${po.createdAt.slice(0, 10)}  |  Due: ${po.deliveryDueDate}`, margin + 88, y);
  y += 4.5;
  doc.text(`Quote Ref: ${po.quotationRef || 'N/A'}`, margin, y);
  doc.text(`Design Job: ${po.designJobCode || 'General Stock'}`, margin + 88, y);
  y += 4.5;
  doc.text(`Payment: ${po.paymentTerms}`, margin, y);
  doc.text(`Prepared By: ${po.createdByName}`, margin + 88, y);

  // Table header
  y = 66;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 8, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentW, 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('#', margin + 2, y + 5.2);
  doc.text('SKU', margin + 8, y + 5.2);
  doc.text('MATERIAL DESCRIPTION', margin + 36, y + 5.2);
  doc.text('QTY', margin + 108, y + 5.2, { align: 'right' });
  doc.text('UNIT RATE', margin + 132, y + 5.2, { align: 'right' });
  doc.text('BENCHMARK', margin + 155, y + 5.2, { align: 'right' });
  doc.text('TOTAL', margin + contentW - 2, y + 5.2, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  po.items.forEach((item, idx) => {
    if (y > 235) {
      doc.addPage();
      y = 20;
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 7.5, margin + contentW, y + 7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), margin + 2, y + 5);
    doc.setFont('courier', 'normal');
    doc.text(item.sku.slice(0, 14), margin + 8, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(item.name.slice(0, 38), margin + 36, y + 5);
    doc.text(`${item.orderedQty} ${item.unit}`, margin + 108, y + 5, { align: 'right' });
    doc.text(Math.round(item.unitPriceBdt).toLocaleString('en-US'), margin + 132, y + 5, { align: 'right' });
    doc.setTextColor(100, 116, 139);
    doc.text(Math.round(item.marketBenchmarkBdt).toLocaleString('en-US'), margin + 155, y + 5, { align: 'right' });
    doc.setTextColor(15, 23, 42);
    doc.text(Math.round(item.lineTotalBdt).toLocaleString('en-US'), margin + contentW - 2, y + 5, { align: 'right' });
    y += 7.5;
  });

  // Totals block
  y += 6;
  const sumX = pageW - margin - 76;
  const addSumLine = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.2);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, sumX, y);
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.text(val, pageW - margin - 2, y, { align: 'right' });
    y += bold ? 6.5 : 5;
  };
  addSumLine('Subtotal', fmtBdt(po.subtotalBdt));
  if (po.discountBdt > 0) addSumLine('Negotiated Discount', `- ${fmtBdt(po.discountBdt)}`);
  addSumLine('Freight & Handling', fmtBdt(po.freightBdt));
  addSumLine(`VAT (${po.vatPct}%)`, fmtBdt(po.vatAmountBdt));
  doc.setDrawColor(40, 42, 117);
  doc.line(sumX, y - 2, pageW - margin, y - 2);
  addSumLine('GRAND TOTAL', fmtBdt(po.grandTotalBdt), true);

  if (po.savingsVsMarketBdt !== 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(po.savingsVsMarketBdt >= 0 ? 5 : 190, po.savingsVsMarketBdt >= 0 ? 150 : 18, po.savingsVsMarketBdt >= 0 ? 105 : 60);
    doc.text(
      po.savingsVsMarketBdt >= 0
        ? `Market Benchmark Savings: ${fmtBdt(po.savingsVsMarketBdt)}`
        : `Variance Above Market Benchmark: ${fmtBdt(Math.abs(po.savingsVsMarketBdt))}`,
      margin,
      y - 4
    );
  }

  // Notes & Governance
  y += 4;
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('DELIVERY & QUALITY TERMS', margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const terms = [
    '1. All steel coils & structural sections must carry valid Mill Test Certificate (EN 10204 3.1) with heat batch marking.',
    '2. Material will undergo mandatory Incoming Steel QC gate inspection at Gazipur factory before final acceptance.',
    `3. Reference ${po.poCode} on all delivery challans and VAT tax invoices (Mushak 6.3).`,
    po.notes ? `4. Order Note: ${po.notes}` : '',
    po.isVendorOverride && po.overrideReason
      ? `5. Vendor Selection Override Reason: ${po.overrideReason}`
      : '',
  ].filter(Boolean);
  terms.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, contentW);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4;
  });

  // Signatures & MD Stamp
  const sigY = Math.max(y + 16, 248);
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY, margin + 52, sigY);
  doc.line(margin + 64, sigY, margin + 116, sigY);
  doc.line(margin + 128, sigY, margin + contentW, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Prepared By (Procurement)', margin, sigY + 4.5);
  doc.text('Verified By (Accounts / SCM)', margin + 64, sigY + 4.5);
  doc.text('Authorized By (MD Sir)', margin + 128, sigY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(po.createdByName, margin, sigY + 8.5);
  doc.text(po.mdDecisionBy ? `${po.mdDecisionBy} (${po.mdDecisionAt?.slice(0, 10) || ''})` : po.requiresMdApproval ? 'Pending MD Signature' : 'Within Delegated Authority', margin + 128, sigY + 8.5);

  doc.save(`MinMax-${po.poCode}.pdf`);
}
