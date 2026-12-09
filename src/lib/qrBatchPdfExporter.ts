import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  BatchQrStickerItem,
  StickerSheetPresetId,
  buildBatchPdfFilename,
  computePdfGridLayout,
} from '../core/qrBatchPdf';

export interface BatchPdfExportOptions {
  stickers: BatchQrStickerItem[];
  presetId: StickerSheetPresetId;
  showCutGuides: boolean;
}

export interface BatchPdfExportResult {
  fileName: string;
  stickerCount: number;
  pageCount: number;
  blobSizeBytes: number;
}

export async function generateAndDownloadBatchQrPdf(
  options: BatchPdfExportOptions
): Promise<BatchPdfExportResult> {
  const { stickers, presetId, showCutGuides } = options;
  if (stickers.length === 0) {
    throw new Error('At least one component sticker is required to export PDF.');
  }

  const layout = computePdfGridLayout(presetId, stickers.length);
  const first = stickers[0];
  const fileName = buildBatchPdfFilename(first.workOrderNo, first.batchDate);

  // Pre-render QR code PNG data URLs in parallel chunks for crisp 300-DPI-equivalent stickers
  const qrDataUrls: string[] = [];
  for (let i = 0; i < stickers.length; i += 12) {
    const chunk = stickers.slice(i, i + 12);
    const urls = await Promise.all(
      chunk.map((item) =>
        QRCode.toDataURL(item.qrPayload, {
          width: 320,
          margin: 1,
          color: { dark: '#090F1E', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
      )
    );
    qrDataUrls.push(...urls);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  function drawPageHeader(pageIdx: number) {
    doc.setFillColor(12, 23, 46);
    doc.rect(0, 0, layout.preset.pageWidthMm, 15, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('MinMax Family · Production Stamped Component QR Sheet', layout.preset.marginXMm, 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(156, 217, 231);
    doc.text(
      `WO: ${first.workOrderNo}  |  SKU: ${first.componentSku}  |  ${first.workCenter}  |  Date: ${first.batchDate}`,
      layout.preset.marginXMm,
      11.5
    );

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Sheet ${pageIdx + 1} / ${layout.totalPages} (${stickers.length} tags)`,
      layout.preset.pageWidthMm - layout.preset.marginXMm,
      9.2,
      { align: 'right' }
    );
  }

  drawPageHeader(0);

  for (let i = 0; i < stickers.length; i++) {
    const item = stickers[i];
    const pos = layout.positions[i];

    if (i > 0 && pos.pageIndex !== layout.positions[i - 1].pageIndex) {
      doc.addPage('a4', 'portrait');
      drawPageHeader(pos.pageIndex);
    }

    // Outer cut-guide border
    if (showCutGuides) {
      doc.setDrawColor(180, 192, 208);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([1.5, 1.5], 0);
      doc.rect(pos.xMm, pos.yMm, pos.widthMm, pos.heightMm);
      doc.setLineDashPattern([], 0);
    } else {
      doc.setDrawColor(218, 224, 232);
      doc.setLineWidth(0.2);
      doc.rect(pos.xMm, pos.yMm, pos.widthMm, pos.heightMm);
    }

    // Brand stripe along top of each sticker
    doc.setFillColor(40, 42, 117);
    doc.rect(pos.xMm, pos.yMm, pos.widthMm, 4.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('MinMax Family', pos.xMm + 2, pos.yMm + 2.9);
    doc.setFont('courier', 'bold');
    doc.text(item.serialCode, pos.xMm + pos.widthMm - 2, pos.yMm + 2.9, { align: 'right' });

    // QR Code Sizing inside cell
    const innerTop = pos.yMm + 5.6;
    const availH = pos.heightMm - 7.4;
    const qrSize = Math.min(availH, pos.widthMm * 0.42, 34);
    const qrX = pos.xMm + 2.2;
    const qrY = innerTop + Math.max(0, (availH - qrSize) / 2);

    doc.addImage(qrDataUrls[i], 'PNG', qrX, qrY, qrSize, qrSize);

    // Metadata text column right of QR code
    const textX = qrX + qrSize + 2.4;
    const textMaxW = Math.max(20, pos.xMm + pos.widthMm - textX - 2);
    let cursorY = innerTop + 3.2;

    doc.setTextColor(12, 23, 46);
    doc.setFont('courier', 'bold');
    doc.setFontSize(layout.preset.columns === 3 ? 7.2 : 8.5);
    doc.text(item.componentSku, textX, cursorY, { maxWidth: textMaxW });
    cursorY += layout.preset.columns === 3 ? 3.8 : 4.6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layout.preset.columns === 3 ? 6.4 : 7.5);
    doc.setTextColor(35, 45, 65);
    const nameLines = doc.splitTextToSize(item.componentName, textMaxW).slice(0, 2);
    doc.text(nameLines, textX, cursorY);
    cursorY += nameLines.length * (layout.preset.columns === 3 ? 2.8 : 3.4) + 1.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(layout.preset.columns === 3 ? 5.8 : 6.6);
    doc.setTextColor(71, 94, 124);
    doc.text(`Spec: ${item.steelSpec}`, textX, cursorY, { maxWidth: textMaxW });
    cursorY += layout.preset.columns === 3 ? 3.1 : 3.8;
    doc.text(`WO: ${item.workOrderNo} · ${item.qrCodeId}`, textX, cursorY, { maxWidth: textMaxW });
    cursorY += layout.preset.columns === 3 ? 3.1 : 3.8;
    doc.text(`Stamped: ${item.batchDate}`, textX, cursorY, { maxWidth: textMaxW });
  }

  const blob = doc.output('blob');
  doc.save(fileName);

  return {
    fileName,
    stickerCount: stickers.length,
    pageCount: layout.totalPages,
    blobSizeBytes: blob.size,
  };
}
