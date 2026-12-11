import { jsPDF } from 'jspdf';
import { formatMoney } from '../core/currency';
import {
  FinanceCostCenterGroupBy,
  buildFinancePdfReportSummary,
} from '../core/financeLogic';
import {
  CompanyEntity,
  CurrencyCode,
  ExchangeRate,
  FinanceEntry,
  InterCompanyTransaction,
} from '../core/types';

export interface FinancePdfExportInput {
  entries: FinanceEntry[];
  interCompanyTxs: InterCompanyTransaction[];
  consolidatedMode: boolean;
  activeCompanyId: string;
  companyName?: string;
  companies?: CompanyEntity[];
  currency: CurrencyCode;
  exchangeRates: ExchangeRate[];
  dateFrom?: string;
  dateTo?: string;
  groupBy?: FinanceCostCenterGroupBy;
}

export interface FinancePdfExportResult {
  fileName: string;
  entryCount: number;
  groupCount: number;
  pageCount: number;
  dateRangeLabel: string;
  groupByLabel: string;
}

export function generateAndDownloadFinanceLedgerPdf(
  input: FinancePdfExportInput
): FinancePdfExportResult {
  if (!input.entries || input.entries.length === 0) {
    throw new Error('No finance ledger entries available in the current view to export.');
  }

  const companyNameMap = Object.fromEntries(
    (input.companies || []).map((c) => [c.id, `${c.code} · ${c.nameEn}`])
  );

  const report = buildFinancePdfReportSummary({
    entries: input.entries,
    interCompanyTxs: input.interCompanyTxs,
    consolidatedMode: input.consolidatedMode,
    activeCompanyId: input.activeCompanyId,
    companyName: input.companyName,
    companyNameMap,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    groupBy: input.groupBy || 'none',
  });

  if (report.rows.length === 0) {
    throw new Error(
      `No finance ledger entries match date range (${report.dateRangeLabel}). Adjust From/To dates and retry.`
    );
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;

  function drawHeader(pageNum: number) {
    doc.setFillColor(40, 42, 117);
    doc.rect(0, 0, pageWidth, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('MinMax Family · Finance & Consolidation Ledger Report', marginX, 7.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(156, 217, 231);
    doc.text(
      `Scope: ${report.scopeLabel}   |   Period: ${report.dateRangeLabel}   |   Grouping: ${report.groupByLabel}   |   Currency: ${input.currency}`,
      marginX,
      14.5
    );

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${pageNum}`, pageWidth - marginX, 11, { align: 'right' });
  }

  drawHeader(1);

  // KPI Summary Strip
  const kpiY = 24;
  const boxW = (pageWidth - marginX * 2 - 9) / 4;
  const kpis = [
    {
      label: 'Open Receivables (AR)',
      val: formatMoney(report.summary.receivablesPostedBdt, input.currency, input.exchangeRates),
      sub: `Collected: ${formatMoney(report.summary.receivablesCollectedBdt, input.currency, input.exchangeRates)}`,
    },
    {
      label: 'Payables & OpEx Outflow',
      val: formatMoney(
        report.summary.payablesOpenBdt + report.summary.operatingExpensesBdt,
        input.currency,
        input.exchangeRates
      ),
      sub: `Open AP: ${formatMoney(report.summary.payablesOpenBdt, input.currency, input.exchangeRates)}`,
    },
    {
      label: 'VAT Provision',
      val: formatMoney(report.summary.vatCollectedBdt, input.currency, input.exchangeRates),
      sub: `${report.rows.length} Rows · ${report.groups.length} Group${report.groups.length > 1 ? 's' : ''}`,
    },
    {
      label: input.consolidatedMode ? 'Consolidated Net Position' : 'Entity Net Position',
      val: formatMoney(report.summary.netOperatingPositionBdt, input.currency, input.exchangeRates),
      sub: input.consolidatedMode
        ? `Eliminated: -${formatMoney(report.summary.eliminatedInterCompanyBdt, input.currency, input.exchangeRates)}`
        : `Period: ${report.dateRangeLabel}`,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (boxW + 3);
    doc.setFillColor(246, 248, 252);
    doc.setDrawColor(214, 222, 234);
    doc.roundedRect(x, kpiY, boxW, 17, 1.5, 1.5, 'FD');

    doc.setTextColor(71, 94, 124);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(k.label, x + 3, kpiY + 5);

    doc.setTextColor(12, 23, 46);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(k.val, x + 3, kpiY + 10.5);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(k.sub, x + 3, kpiY + 14.8);
  });

  // Table Columns (sum = 273mm inside 297 - 24 = 273mm usable width)
  const cols = [
    { label: 'Entry #', w: 26 },
    { label: 'Type', w: 24 },
    { label: 'Cost Center', w: 40 },
    { label: 'Entity', w: 20 },
    { label: 'Counterparty', w: 56 },
    { label: 'Reference', w: 30 },
    { label: 'Due Date', w: 22 },
    { label: 'Amount', w: 34, right: true },
    { label: 'Status', w: 21, right: true },
  ];

  function drawTableHeader(yPos: number) {
    doc.setFillColor(15, 23, 42);
    doc.rect(marginX, yPos, pageWidth - marginX * 2, 7.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    let cx = marginX + 2;
    for (const c of cols) {
      if (c.right) {
        doc.text(c.label, cx + c.w - 3, yPos + 5, { align: 'right' });
      } else {
        doc.text(c.label, cx, yPos + 5);
      }
      cx += c.w;
    }
  }

  let y = 45;
  let pageCount = 1;

  function ensureSpace(neededMm: number) {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage('a4', 'landscape');
      pageCount += 1;
      drawHeader(pageCount);
      y = 25;
      drawTableHeader(y);
      y += 7.5;
    }
  }

  drawTableHeader(y);
  y += 7.5;

  const isGrouped = report.groupBy !== 'none';

  report.groups.forEach((group) => {
    if (isGrouped) {
      ensureSpace(14);
      doc.setFillColor(232, 238, 248);
      doc.rect(marginX, y, pageWidth - marginX * 2, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(40, 42, 117);
      doc.text(`${group.groupLabel} (${group.rowCount} entries)`, marginX + 2.5, y + 4.8);
      doc.text(
        `Group Total: ${formatMoney(group.subtotalAmountBdt, input.currency, input.exchangeRates)}`,
        pageWidth - marginX - 2.5,
        y + 4.8,
        { align: 'right' }
      );
      y += 7;
    }

    group.rows.forEach((row, idx) => {
      ensureSpace(7.5);

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, pageWidth - marginX * 2, 7, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + 7, pageWidth - marginX, y + 7);

      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);

      const amountStr = formatMoney(row.amountBdt, input.currency, input.exchangeRates);
      const values = [
        row.entryNumber,
        row.typeLabel,
        row.costCenter.slice(0, 24),
        row.companyId,
        row.counterpartyName.slice(0, 32),
        row.referenceNo.slice(0, 17),
        row.dueDate,
        amountStr,
        row.status,
      ];

      let cx = marginX + 2;
      cols.forEach((c, ci) => {
        if (ci === 0) doc.setFont('helvetica', 'bold');
        else doc.setFont('helvetica', 'normal');

        if (c.right) {
          doc.text(values[ci], cx + c.w - 3, y + 4.8, { align: 'right' });
        } else {
          doc.text(values[ci], cx, y + 4.8);
        }
        cx += c.w;
      });

      y += 7;
    });

    if (isGrouped) {
      ensureSpace(8);
      doc.setFillColor(243, 246, 251);
      doc.rect(marginX, y, pageWidth - marginX * 2, 6.5, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.line(marginX, y + 6.5, pageWidth - marginX, y + 6.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(`Subtotal · ${group.groupLabel}`, marginX + 2.5, y + 4.5);
      doc.text(
        `${formatMoney(group.subtotalAmountBdt, input.currency, input.exchangeRates)} (VAT: ${formatMoney(group.subtotalVatBdt, input.currency, input.exchangeRates)})`,
        pageWidth - marginX - 2.5,
        y + 4.5,
        { align: 'right' }
      );
      y += 7.5;
    }
  });

  // Grand Totals Footer Strip
  if (y + 12 > pageHeight - 12) {
    doc.addPage('a4', 'landscape');
    pageCount += 1;
    drawHeader(pageCount);
    y = 25;
  }
  doc.setFillColor(236, 242, 249);
  doc.rect(marginX, y + 2, pageWidth - marginX * 2, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(40, 42, 117);
  doc.text(
    `Grand Total (${report.rows.length} rows · ${report.dateRangeLabel})`,
    marginX + 3,
    y + 7.6
  );
  doc.text(
    `${formatMoney(report.totalLedgerAmountBdt, input.currency, input.exchangeRates)}  (VAT: ${formatMoney(report.totalVatBdt, input.currency, input.exchangeRates)})`,
    pageWidth - marginX - 3,
    y + 7.6,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `2007-2026 · MinMax Family · ${report.groupByLabel} · Generated from ERP Finance & Consolidation Ledger`,
    marginX,
    pageHeight - 6
  );

  const scopeSlug = input.consolidatedMode ? 'consolidated' : input.activeCompanyId;
  const groupSlug = report.groupBy === 'none' ? 'all' : report.groupBy;
  const fileName = `minmax-finance-ledger-${scopeSlug}-${groupSlug}-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);

  return {
    fileName,
    entryCount: report.rows.length,
    groupCount: report.groups.length,
    pageCount,
    dateRangeLabel: report.dateRangeLabel,
    groupByLabel: report.groupByLabel,
  };
}
