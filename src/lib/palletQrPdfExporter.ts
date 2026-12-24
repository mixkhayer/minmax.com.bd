import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  PALLET_LABEL_FORMATS,
  PalletLabelFormatId,
  PalletLabelItem,
  buildPalletExportFilename,
} from '../core/palletQrExport';

export interface PalletBatchPdfResult {
  fileName: string;
  labelCount: number;
  pageCount: number;
  blobSizeBytes: number;
}

export async function generateAndDownloadPalletQrPdf(options: {
  labels: PalletLabelItem[];
  formatId: PalletLabelFormatId;
  orderCount: number;
  showCutGuides: boolean;
}): Promise<PalletBatchPdfResult> {
  const { labels, formatId, orderCount, showCutGuides } = options;
  if (!labels.length) {
    throw new Error('Select at least one work order to export pallet labels.');
  }

  const fmt = PALLET_LABEL_FORMATS[formatId] || PALLET_LABEL_FORMATS.thermal_4x6;
  const fileName = buildPalletExportFilename('pdf', orderCount, labels[0].batchDate);

  const qrUrls: string[] = [];
  for (let i = 0; i < labels.length; i += 10) {
    const chunk = labels.slice(i, i + 10);
    const rendered = await Promise.all(
      chunk.map((item) =>
        QRCode.toDataURL(item.qrPayload, {
          width: 420,
          margin: 1,
          color: { dark: '#090F1E', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
      )
    );
    qrUrls.push(...rendered);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: formatId === 'thermal_4x6' ? [100, 150] : 'a4',
    compress: true,
  });

  if (formatId === 'thermal_4x6') {
    labels.forEach((item, idx) => {
      if (idx > 0) doc.addPage([100, 150], 'portrait');

      // Outer border
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.rect(3, 3, 94, 144);

      // Brand header
      doc.setFillColor(12, 23, 46);
      doc.rect(3, 3, 94, 14, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('MinMax Rack Industry Ltd.', 7, 9.5);
      doc.setFontSize(6.8);
      doc.setTextColor(156, 217, 231);
      doc.text('GAZIPUR PLANT · PALLET QR TRAVELER', 7, 13.8);

      // Pallet ID band
      doc.setFillColor(234, 242, 250);
      doc.rect(3, 17, 94, 14, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFont('courier', 'bold');
      doc.setFontSize(15);
      doc.text(item.palletId, 7, 25.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(55, 95, 156);
      doc.text(`${item.palletIndex}/${item.palletTotalForOrder}`, 93, 25.4, { align: 'right' });

      // Centered high-contrast QR
      doc.addImage(qrUrls[idx], 'PNG', 22, 35, 56, 56);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text(`${item.qrCodeId}  ·  ${item.workOrderNo}`, 50, 95.5, { align: 'center' });

      // Spec grid
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(7, 99, 93, 99);

      let y = 105;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      const nameLines = doc.splitTextToSize(item.componentName, 86).slice(0, 2);
      doc.text(nameLines, 7, y);
      y += nameLines.length * 4.2 + 1.5;

      const meta: Array<[string, string]> = [
        ['SKU', item.componentSku],
        ['Qty / Pallet', `${item.unitsOnPallet} pcs  (Order: ${item.targetOrderQty})`],
        ['Quote #', item.quoteNumber],
        ['Stage', item.stage],
        ['Zone', item.rackZone],
        ['Batch Date', item.batchDate],
      ];

      for (const [k, v] of meta) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(71, 85, 105);
        doc.text(`${k}:`, 7, y);
        doc.setFont('courier', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(String(v), 28, y, { maxWidth: 65 });
        y += 5.2;
      }

      doc.setFillColor(40, 42, 117);
      doc.rect(3, 141, 94, 6, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.text('ISO 9001:2015 · ISO 14001:2015 · ISO 45001:2018  |  minmaxrack.com', 50, 145, {
        align: 'center',
      });
    });

    const blob = doc.output('blob');
    doc.save(fileName);
    return {
      fileName,
      labelCount: labels.length,
      pageCount: labels.length,
      blobSizeBytes: blob.size,
    };
  }

  // A4 2×2 heavy pallet placards
  const marginX = 10;
  const headerH = 20;
  const marginBottom = 10;
  const gap = 6;
  const cellW = (210 - marginX * 2 - gap) / 2;
  const cellH = (297 - headerH - marginBottom - gap) / 2;
  const totalPages = Math.ceil(labels.length / fmt.perPage);

  function drawA4Header(pageIdx: number) {
    doc.setFillColor(12, 23, 46);
    doc.rect(0, 0, 210, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('MinMax Rack Industry Ltd. · Bulk Pallet QR Placards (A4)', marginX, 6.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(156, 217, 231);
    doc.text(
      `Orders: ${orderCount}  |  Total Pallets: ${labels.length}  |  Date: ${labels[0].batchDate}`,
      marginX,
      10.8
    );
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(`Sheet ${pageIdx + 1} / ${totalPages}`, 210 - marginX, 8.6, { align: 'right' });
  }

  drawA4Header(0);

  labels.forEach((item, idx) => {
    const pageIdx = Math.floor(idx / 4);
    const cellIdx = idx % 4;
    if (idx > 0 && cellIdx === 0) {
      doc.addPage('a4', 'portrait');
      drawA4Header(pageIdx);
    }
    const row = Math.floor(cellIdx / 2);
    const col = cellIdx % 2;
    const x = marginX + col * (cellW + gap);
    const y = headerH + row * (cellH + gap);

    if (showCutGuides) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(x, y, cellW, cellH);
      doc.setLineDashPattern([], 0);
    } else {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.35);
      doc.rect(x, y, cellW, cellH);
    }

    doc.setFillColor(40, 42, 117);
    doc.rect(x, y, cellW, 9, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.text(item.palletId, x + 3.5, y + 6.1);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(`PALLET ${item.palletIndex}/${item.palletTotalForOrder}`, x + cellW - 3.5, y + 5.9, {
      align: 'right',
    });

    doc.addImage(qrUrls[idx], 'PNG', x + (cellW - 44) / 2, y + 13, 44, 44);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${item.workOrderNo} · ${item.qrCodeId}`, x + cellW / 2, y + 61.5, {
      align: 'center',
    });

    doc.setDrawColor(226, 232, 240);
    doc.line(x + 4, y + 65, x + cellW - 4, y + 65);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    const titleLines = doc.splitTextToSize(item.componentName, cellW - 8).slice(0, 2);
    doc.text(titleLines, x + 4, y + 71);

    let cy = y + 71 + titleLines.length * 4 + 2;
    const rows: Array<[string, string]> = [
      ['SKU', item.componentSku],
      ['Qty', `${item.unitsOnPallet} pcs / pallet`],
      ['Quote', item.quoteNumber],
      ['Stage', item.stage],
      ['Zone', item.rackZone],
      ['Date', item.batchDate],
    ];
    for (const [k, v] of rows) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(`${k}:`, x + 4, cy);
      doc.setFont('courier', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(String(v), x + 19, cy, { maxWidth: cellW - 23 });
      cy += 5.4;
    }
  });

  const blob = doc.output('blob');
  doc.save(fileName);

  return {
    fileName,
    labelCount: labels.length,
    pageCount: totalPages,
    blobSizeBytes: blob.size,
  };
}
