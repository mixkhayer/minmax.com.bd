import { jsPDF } from 'jspdf';
import {
  AttendanceRecord,
  BiometricDevice,
  BiometricSyncLogEntry,
  Employee,
} from '../core/types';

export type TerminalPingState = 'online' | 'intermittent' | 'offline';

export interface TerminalHealthInfo {
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  location: 'HQ' | 'FACTORY';
  state: TerminalPingState;
  lastHeartbeatAt: string | null;
  secondsSinceHeartbeat: number | null;
  lastLatencyMs: number | null;
  totalSyncCount: number;
}

const INTERMITTENT_THRESHOLD_SEC = 15 * 60; // 15 minutes
const OFFLINE_THRESHOLD_SEC = 24 * 60 * 60; // 24 hours

export function resolveTerminalHealth(
  device: Pick<BiometricDevice, 'id' | 'code' | 'name' | 'location' | 'status' | 'lastSyncAt'>,
  nowMs: number = Date.now(),
  lastLatencyMs: number | null = null,
  totalSyncCount = 0
): TerminalHealthInfo {
  const rawHb = device.lastSyncAt || null;
  const hbMs = rawHb ? Date.parse(rawHb) : NaN;
  const secondsSinceHeartbeat =
    Number.isFinite(hbMs) && hbMs <= nowMs + 60_000
      ? Math.max(0, Math.floor((nowMs - hbMs) / 1000))
      : null;

  let state: TerminalPingState = 'offline';
  if (device.status === 'offline') {
    state = 'offline';
  } else if (device.status === 'maintenance') {
    state = 'intermittent';
  } else if (secondsSinceHeartbeat === null) {
    state = 'offline';
  } else if (secondsSinceHeartbeat > OFFLINE_THRESHOLD_SEC) {
    state = 'offline';
  } else if (
    secondsSinceHeartbeat > INTERMITTENT_THRESHOLD_SEC ||
    (lastLatencyMs !== null && lastLatencyMs > 500)
  ) {
    state = 'intermittent';
  } else {
    state = 'online';
  }

  return {
    deviceId: device.id,
    deviceCode: device.code,
    deviceName: device.name,
    location: device.location,
    state,
    lastHeartbeatAt: rawHb,
    secondsSinceHeartbeat,
    lastLatencyMs,
    totalSyncCount,
  };
}

export function formatRelativeHeartbeat(iso: string | null, isBn = false): string {
  if (!iso) return isBn ? 'কখনো না' : 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return isBn ? 'অজানা' : 'Unknown';
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 10) return isBn ? 'এইমাত্র' : 'Just now';
  if (sec < 60) return isBn ? `${sec} সে. আগে` : `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return isBn ? `${min} মি. আগে` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return isBn ? `${hr} ঘ. আগে` : `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return isBn ? `${days} দিন আগে` : `${days}d ago`;
}

export function formatHeartbeatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SyncDedupAnnotatedRow {
  entry: BiometricSyncLogEntry;
  dedupKey: string;
  isDuplicate: boolean;
  occurrence: number;
}

export interface SyncDeduplicationReport {
  totalPayloads: number;
  uniquePunches: number;
  duplicatePayloads: number;
  rejectedPayloads: number;
  simulatedPayloads: number;
  duplicateKeys: Array<{ key: string; count: number; employeeName: string; deviceCode: string; date: string }>;
  rows: SyncDedupAnnotatedRow[];
}

export function buildSyncDeduplicationReport(logs: BiometricSyncLogEntry[]): SyncDeduplicationReport {
  // Sort oldest-first when assigning occurrence numbers so the earliest punch is marked canonical (#1)
  const sortedAsc = [...logs].sort(
    (a, b) => Date.parse(a.receivedAt || '') - Date.parse(b.receivedAt || '')
  );
  const counts = new Map<string, { count: number; employeeName: string; deviceCode: string; date: string }>();
  const annotatedAsc: SyncDedupAnnotatedRow[] = sortedAsc.map((entry) => {
    const key = `${entry.employeeCode || entry.employeeId}|${entry.date}|${entry.punchType}|${entry.punchTime}|${entry.deviceCode}`;
    const existing = counts.get(key);
    const occurrence = existing ? existing.count + 1 : 1;
    counts.set(key, {
      count: occurrence,
      employeeName: entry.employeeName,
      deviceCode: entry.deviceCode,
      date: entry.date,
    });
    return {
      entry,
      dedupKey: key,
      isDuplicate: occurrence > 1,
      occurrence,
    };
  });

  // Return newest-first to match UI order
  const rows = annotatedAsc.reverse();
  const duplicatePayloads = rows.filter((r) => r.isDuplicate).length;
  const rejectedPayloads = logs.filter((l) => l.status === 'rejected').length;
  const simulatedPayloads = logs.filter((l) => l.payloadPreview?.simulated === true).length;
  const duplicateKeys = Array.from(counts.entries())
    .filter(([, meta]) => meta.count > 1)
    .map(([key, meta]) => ({ key, ...meta }))
    .sort((a, b) => b.count - a.count);

  return {
    totalPayloads: logs.length,
    uniquePunches: counts.size,
    duplicatePayloads,
    rejectedPayloads,
    simulatedPayloads,
    duplicateKeys,
    rows,
  };
}

export function exportBiometricSyncCsv(
  logs: BiometricSyncLogEntry[],
  filterSummary = 'All'
): { fileName: string; report: SyncDeduplicationReport } {
  const report = buildSyncDeduplicationReport(logs);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `biometric-sync-dedup-${dateStamp}.csv`;

  const headers = [
    'Received At',
    'Terminal Code',
    'Terminal Name',
    'Location',
    'Method',
    'Source',
    'Simulated',
    'Ingest Status',
    'Employee Code',
    'Employee Name',
    'Date',
    'Punch Time',
    'Punch Type',
    'Evaluated Status',
    'Late Minutes',
    'Deduplication Flag',
    'Occurrence #',
    'Dedup Key',
    'Reason / Note',
  ];

  const lines: string[] = [
    `# MinMax Family - Biometric Terminal Payloads & Deduplication Report`,
    `# Filter: ${filterSummary} | Generated: ${new Date().toISOString()} | Total: ${report.totalPayloads} | Unique: ${report.uniquePunches} | Duplicates: ${report.duplicatePayloads} | Rejected: ${report.rejectedPayloads}`,
    headers.map(csvCell).join(','),
  ];

  for (const row of report.rows) {
    const e = row.entry;
    lines.push(
      [
        e.receivedAt,
        e.deviceCode,
        e.deviceName,
        e.location,
        e.method,
        e.source,
        e.payloadPreview?.simulated === true ? 'YES' : 'NO',
        e.status.toUpperCase(),
        e.employeeCode,
        e.employeeName,
        e.date,
        e.punchTime,
        e.punchType,
        e.evaluatedStatus,
        e.lateMinutes,
        row.isDuplicate ? 'DUPLICATE' : 'UNIQUE',
        row.occurrence,
        row.dedupKey,
        e.reason || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, fileName);
  return { fileName, report };
}

export function exportBiometricSyncPdf(
  logs: BiometricSyncLogEntry[],
  filterSummary = 'All'
): { fileName: string; report: SyncDeduplicationReport; pageCount: number } {
  const report = buildSyncDeduplicationReport(logs);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `biometric-sync-dedup-${dateStamp}.pdf`;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(40, 42, 117);
    doc.rect(0, 0, pageWidth, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('MinMax Family · Biometric Sync Payloads & Deduplication Report', marginX, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(156, 217, 231);
    doc.text(
      `Filter: ${filterSummary}   |   Generated: ${new Date().toLocaleString('en-GB')}`,
      marginX,
      14.5
    );
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${pageNum}`, pageWidth - marginX, 11, { align: 'right' });
  };

  let pageNum = 1;
  drawHeader(pageNum);

  // KPI strip
  const kpiY = 24;
  const gap = 3;
  const boxW = (pageWidth - marginX * 2 - gap * 4) / 5;
  const kpis = [
    { label: 'Total Payloads', value: String(report.totalPayloads) },
    { label: 'Unique Punches', value: String(report.uniquePunches) },
    { label: 'Duplicates Flagged', value: String(report.duplicatePayloads) },
    { label: 'Rejected Payloads', value: String(report.rejectedPayloads) },
    { label: 'Simulated (SIM)', value: String(report.simulatedPayloads) },
  ];
  kpis.forEach((k, idx) => {
    const x = marginX + idx * (boxW + gap);
    doc.setFillColor(244, 246, 252);
    doc.setDrawColor(214, 220, 235);
    doc.roundedRect(x, kpiY, boxW, 15, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(80, 90, 115);
    doc.text(k.label, x + 3, kpiY + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 38, 70);
    doc.text(k.value, x + 3, kpiY + 11.8);
  });

  // Table header
  const cols = [
    { label: 'Received', x: marginX, w: 30 },
    { label: 'Terminal', x: marginX + 30, w: 28 },
    { label: 'Employee', x: marginX + 58, w: 50 },
    { label: 'Method', x: marginX + 108, w: 22 },
    { label: 'Date / Time', x: marginX + 130, w: 33 },
    { label: 'Status', x: marginX + 163, w: 26 },
    { label: 'Dedup', x: marginX + 189, w: 24 },
    { label: 'Note / Reason', x: marginX + 213, w: 60 },
  ];

  const drawTableHead = (y: number) => {
    doc.setFillColor(228, 234, 248);
    doc.rect(marginX, y, pageWidth - marginX * 2, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(32, 40, 82);
    cols.forEach((c) => doc.text(c.label, c.x + 1.5, y + 5));
  };

  let y = 44;
  drawTableHead(y);
  y += 8.5;

  const truncate = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

  report.rows.forEach((row, idx) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 26;
      drawTableHead(y);
      y += 8.5;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(249, 250, 253);
      doc.rect(marginX, y - 4, pageWidth - marginX * 2, 6.8, 'F');
    }
    const e = row.entry;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(35, 42, 60);
    doc.text(truncate(new Date(e.receivedAt).toLocaleString('en-GB', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }), 18), cols[0].x + 1.5, y);
    doc.text(truncate(`${e.deviceCode} (${e.location === 'FACTORY' ? 'FAC' : 'HQ'})`, 18), cols[1].x + 1.5, y);
    doc.text(truncate(`${e.employeeName} (${e.employeeCode})`, 32), cols[2].x + 1.5, y);
    doc.text(truncate(e.method === 'face' ? 'Face Scan' : 'Fingerprint', 14), cols[3].x + 1.5, y);
    doc.text(truncate(`${e.date} ${e.punchTime}`, 22), cols[4].x + 1.5, y);
    doc.text(truncate(`${e.status === 'rejected' ? 'REJ' : e.evaluatedStatus}${e.lateMinutes > 0 ? ` ${e.lateMinutes}m` : ''}`, 16), cols[5].x + 1.5, y);

    if (row.isDuplicate) {
      doc.setTextColor(180, 75, 20);
      doc.setFont('helvetica', 'bold');
      doc.text(`DUP #${row.occurrence}`, cols[6].x + 1.5, y);
    } else {
      doc.setTextColor(25, 115, 70);
      doc.setFont('helvetica', 'normal');
      doc.text('UNIQUE', cols[6].x + 1.5, y);
    }

    doc.setTextColor(80, 90, 110);
    doc.setFont('helvetica', 'normal');
    const note =
      e.reason ||
      (e.payloadPreview?.simulated === true ? 'Simulated test scan' : e.payloadPreview?.event === 'TERMINAL_CONNECTION_TEST_PING' ? 'Connection test ping' : '—');
    doc.text(truncate(String(note), 40), cols[7].x + 1.5, y);

    y += 6.8;
  });

  if (report.duplicateKeys.length > 0) {
    if (y > pageHeight - 28) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 28;
    } else {
      y += 5;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 42, 117);
    doc.text('Duplicate Payload Clusters (Deduplication Summary)', marginX, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(60, 68, 88);
    report.duplicateKeys.slice(0, 8).forEach((d) => {
      if (y > pageHeight - 12) return;
      doc.text(
        `• ${d.deviceCode} · ${d.employeeName} · ${d.date} — ${d.count} occurrences (${d.key})`,
        marginX + 2,
        y
      );
      y += 4.8;
    });
  }

  doc.save(fileName);
  return { fileName, report, pageCount: pageNum };
}

export function exportBiometricAttendanceCsv(
  records: AttendanceRecord[],
  employees: Array<Pick<Employee, 'id' | 'nameEn' | 'employeeCode'>>
): { fileName: string; rowCount: number } {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `biometric-attendance-${dateStamp}.csv`;

  const headers = [
    'Date',
    'Employee Code',
    'Employee Name',
    'Location',
    'Terminal',
    'Method',
    'Punch In',
    'Punch Out',
    'Status',
    'Late Minutes',
    'Decision',
    'Warning Issued',
    'Salary Deduction (BDT)',
    'KPI Impact',
    'Query',
    'Employee Answer',
    'Decision Note',
  ];

  const lines: string[] = [
    `# MinMax Family - Biometric Attendance & Payroll Deduction Export`,
    `# Generated: ${new Date().toISOString()} | Records: ${records.length}`,
    headers.map(csvCell).join(','),
  ];

  for (const r of records) {
    const emp = empMap.get(r.employeeId);
    lines.push(
      [
        r.date,
        emp?.employeeCode || '',
        emp?.nameEn || r.employeeId,
        r.location || 'HQ',
        r.deviceName || r.deviceId || '',
        r.verificationMethod || 'fingerprint',
        r.punchIn || '',
        r.punchOut || '',
        r.status,
        r.lateMinutes || 0,
        r.decision || 'none',
        r.warningIssued ? 'YES (৳0)' : 'NO',
        r.salaryDeductionBdt || 0,
        r.kpiImpact || 0,
        r.questionText || '',
        r.explanationText || '',
        r.decisionNote || '',
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, fileName);
  return { fileName, rowCount: records.length };
}

export function exportBiometricAttendancePdf(
  records: AttendanceRecord[],
  employees: Array<Pick<Employee, 'id' | 'nameEn' | 'employeeCode'>>
): { fileName: string; rowCount: number; pageCount: number } {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `biometric-attendance-${dateStamp}.pdf`;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(40, 42, 117);
    doc.rect(0, 0, pageWidth, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('MinMax Family · Biometric Attendance & Deduction Report', marginX, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(156, 217, 231);
    doc.text(`Records: ${records.length}   |   Generated: ${new Date().toLocaleString('en-GB')}`, marginX, 14.5);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${pageNum}`, pageWidth - marginX, 11, { align: 'right' });
  };

  let pageNum = 1;
  drawHeader(pageNum);

  const cols = [
    { label: 'Date', x: marginX },
    { label: 'Employee', x: marginX + 24 },
    { label: 'Loc / Method', x: marginX + 76 },
    { label: 'In / Out', x: marginX + 112 },
    { label: 'Status', x: marginX + 148 },
    { label: 'Decision', x: marginX + 178 },
    { label: 'Deduct (BDT)', x: marginX + 208 },
    { label: 'Notes', x: marginX + 234 },
  ];

  const drawHead = (y: number) => {
    doc.setFillColor(228, 234, 248);
    doc.rect(marginX, y, pageWidth - marginX * 2, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(32, 40, 82);
    cols.forEach((c) => doc.text(c.label, c.x + 1.5, y + 5));
  };

  let y = 26;
  drawHead(y);
  y += 8.5;

  const truncate = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

  records.forEach((r, idx) => {
    if (y > pageHeight - 14) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 26;
      drawHead(y);
      y += 8.5;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(249, 250, 253);
      doc.rect(marginX, y - 4, pageWidth - marginX * 2, 6.8, 'F');
    }
    const emp = empMap.get(r.employeeId);
    const effDec = r.warningIssued ? 'warning' : r.decision || 'none';
    const deduct = effDec === 'warning' || effDec === 'approved' ? 0 : r.salaryDeductionBdt || 0;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(35, 42, 60);
    doc.text(r.date, cols[0].x + 1.5, y);
    doc.text(truncate(`${emp?.nameEn || r.employeeId} (${emp?.employeeCode || ''})`, 32), cols[1].x + 1.5, y);
    doc.text(`${r.location || 'HQ'} / ${r.verificationMethod === 'face' ? 'Face' : 'Finger'}`, cols[2].x + 1.5, y);
    doc.text(`${r.punchIn || '—'} - ${r.punchOut || '—'}`, cols[3].x + 1.5, y);
    doc.text(`${r.status}${r.lateMinutes ? ` (${r.lateMinutes}m)` : ''}`, cols[4].x + 1.5, y);
    doc.text(effDec === 'warning' ? 'Warning (0)' : effDec.toUpperCase(), cols[5].x + 1.5, y);
    doc.text(String(deduct), cols[6].x + 1.5, y);
    doc.text(truncate(r.decisionNote || r.explanationText || '—', 28), cols[7].x + 1.5, y);
    y += 6.8;
  });

  doc.save(fileName);
  return { fileName, rowCount: records.length, pageCount: pageNum };
}
