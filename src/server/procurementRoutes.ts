import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, RequestHandler, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { appendAuditLog } from '../core/auditTrail';
import {
  buildSubmissionFingerprint,
  createDeduplicationCache,
  formatAtomicCode,
  nextAtomicSequence,
} from '../core/concurrency';
import { ROLE_MATRIX } from '../core/rbac';
import {
  PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT,
  buildDefaultMarketBenchmarks,
  buildDefaultVendorRfqFormConfig,
  buildRequisitionItemsFromDesignJob,
  buildSeedProcurementRecords,
  canApproveProcurementMd,
  canManageProcurement,
  estimateBenchmarkTotalForItems,
  evaluateThreeWayMatch,
  findBenchmarkForItem,
  guessMaterialCategory,
  requiresMdApprovalForAmount,
  sanitizeVendorRfqFormConfig,
  scoreRfqVendorQuotes,
  toPublicVendorRfqSummary,
} from '../core/procurement';
import type {
  Employee,
  ErpDatabaseState,
  FinanceEntry,
  GoodsReceiptLineItem,
  GoodsReceiptNote,
  MarketBenchmarkRate,
  ProcurementRfq,
  PurchaseOrder,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  QualityInspectionRecord,
  RackComponentCategory,
  RackComponentItem,
  RfqQuoteAttachment,
  RfqVendorQuote,
  VendorInvoiceRecord,
  VendorMaterialCategory,
  VendorRfqFormConfig,
} from '../core/types';

interface AuthedReq extends Request {
  viewer?: Employee;
}

export interface ProcurementRouteDeps {
  app: Express;
  db: ErpDatabaseState;
  saveDb: (state: ErpDatabaseState) => void;
  authMiddleware: RequestHandler;
  buildScopedBootstrap: (viewer: Employee) => unknown;
  checkRateLimit: (key: string, maxPerMin: number) => boolean;
}

const vendorRfqDedup = createDeduplicationCache<{
  trackingRef: string;
  rfqCode: string;
  grandTotalBdt: number;
  attachmentCount: number;
}>(120_000, 2000);

function nextCode(prefix: string, existingCodes: string[], db?: ErpDatabaseState): string {
  const year = new Date().getFullYear();
  if (db) {
    if (!db.sequenceCounters || typeof db.sequenceCounters !== 'object') {
      db.sequenceCounters = {};
    }
    const seq = nextAtomicSequence(db.sequenceCounters, `${prefix}-${year}`, existingCodes, 1);
    return formatAtomicCode(prefix, year, seq, 3);
  }
  const maxNum = existingCodes.reduce((max, code) => {
    const m = String(code || '').match(/(\d+)$/);
    return Math.max(max, m ? Number(m[1]) : 0);
  }, 0);
  return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

function notifyRoles(
  db: ErpDatabaseState,
  roles: string[],
  title: string,
  body: string
): void {
  const now = new Date().toISOString();
  const targets = db.employees.filter((e) => roles.includes(e.role)).slice(0, 6);
  for (const emp of targets) {
    db.notifications.unshift({
      id: `notif-proc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientId: emp.id,
      titleEn: title,
      titleBn: title,
      bodyEn: body,
      bodyBn: body,
      category: 'approval',
      read: false,
      linkModule: 'procurement',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });
  }
  if (db.notifications.length > 250) {
    db.notifications = db.notifications.slice(0, 250);
  }
}

function mapToRackCategory(name: string, sku: string): RackComponentCategory {
  const s = `${name} ${sku}`.toLowerCase();
  if (/beam/.test(s)) return /step/.test(s) ? 'Step Beam' : 'Box Beam';
  if (/brace/.test(s)) return 'Diagonal Brace';
  if (/base\s*plate|anchor|bolt/.test(s)) return 'Base Plate';
  if (/mesh|deck/.test(s)) return 'Wire Mesh Deck';
  if (/guard|barrier|rail/.test(s)) return 'Guard Rail';
  if (/mezzanine/.test(s)) return 'Mezzanine Decking';
  return 'Upright Frame';
}

export function registerProcurementRoutes(deps: ProcurementRouteDeps): void {
  const { app, db, saveDb, authMiddleware, buildScopedBootstrap, checkRateLimit } = deps;

  // Ensure arrays exist and seed starter benchmark + PR/RFQ ONLY once when empty
  let didSeed = false;
  if (!Array.isArray(db.marketBenchmarks)) {
    db.marketBenchmarks = [];
  }
  if (!Array.isArray(db.purchaseRequisitions)) {
    db.purchaseRequisitions = [];
  }
  if (!Array.isArray(db.procurementRfqs)) {
    db.procurementRfqs = [];
  }
  if (!Array.isArray(db.purchaseOrders)) {
    db.purchaseOrders = [];
  }
  if (!Array.isArray(db.goodsReceipts)) {
    db.goodsReceipts = [];
  }
  if (!Array.isArray(db.vendorInvoices)) {
    db.vendorInvoices = [];
  }

  if (db.marketBenchmarks.length === 0) {
    const seeded = buildSeedProcurementRecords({
      companyId: 'comp-rack',
      vendors: Array.isArray(db.vendorReliabilities) ? db.vendorReliabilities : [],
    });
    db.marketBenchmarks = seeded.benchmarks;
    if (db.purchaseRequisitions.length === 0) {
      db.purchaseRequisitions = seeded.requisitions;
    }
    if (db.procurementRfqs.length === 0) {
      db.procurementRfqs = seeded.rfqs;
    }
    didSeed = true;
  }
  if (!db.vendorRfqFormConfig) {
    db.vendorRfqFormConfig = buildDefaultVendorRfqFormConfig();
    didSeed = true;
  }
  // Ensure existing seeded RFQ is published to website if never explicitly toggled
  const seedRfq = db.procurementRfqs.find((r) => r.id === 'rfq-seed-1');
  if (seedRfq && seedRfq.publishToWebsite === undefined) {
    seedRfq.publishToWebsite = true;
    seedRfq.publicTenderNote =
      seedRfq.publicTenderNote ||
      'Deliverable to Gazipur Factory Gate (MinMax Rack Industry Ltd.). EN 10204 3.1 Mill Test Certificate mandatory with every heat batch.';
    didSeed = true;
  }
  if (didSeed) {
    saveDb(db);
  }

  const UPLOAD_ROOT = path.resolve(process.cwd(), 'data', 'procurement-uploads');
  const ALLOWED_EXT_MIME: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  const MAX_FILE_BYTES = 5 * 1024 * 1024;

  function verifyMagicBytes(buf: Buffer, ext: string): boolean {
    if (buf.length < 8) return false;
    if (ext === '.pdf') {
      return buf.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (ext === '.png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === '.webp') {
      return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    return false;
  }

  // PUBLIC: List published Vendor RFQs + active form builder configuration (zero internal pricing/competitor bids)
  app.get('/api/public/vendor-rfq', (_req: Request, res: Response) => {
    const config = db.vendorRfqFormConfig || buildDefaultVendorRfqFormConfig();
    const openRfqs = config.isPortalEnabled
      ? (db.procurementRfqs || [])
          .filter((r) => Boolean(r.publishToWebsite) && r.status !== 'awarded' && r.status !== 'cancelled')
          .map(toPublicVendorRfqSummary)
      : [];
    res.json({ config, openRfqs });
  });

  // PUBLIC: Submit vendor quotation & essential compliance documents directly into ERP RFQ
  app.post('/api/public/vendor-rfq/:rfqCode/submit', (req: Request, res: Response) => {
    if (!checkRateLimit(`public-rfq:${req.ip}`, 10)) {
      res.status(429).json({ error: 'Too many submissions from this connection. Please wait a minute and try again.' });
      return;
    }
    const config = db.vendorRfqFormConfig || buildDefaultVendorRfqFormConfig();
    if (!config.isPortalEnabled) {
      res.status(403).json({ error: 'The public Vendor RFQ portal is currently paused by Procurement.' });
      return;
    }
    const body = req.body as {
      website_hp?: string;
      vendorName?: string;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      unitPrices?: Record<string, number>;
      freightIncluded?: boolean;
      freightBdt?: number;
      vatPct?: number;
      leadTimeDays?: number;
      creditDays?: number;
      paymentTerms?: string;
      warrantyMonths?: number;
      quotationRef?: string;
      notes?: string;
      customFieldValues?: Record<string, string>;
      attachments?: Array<{
        docRequirementId?: string;
        docLabel?: string;
        originalName?: string;
        mimeType?: string;
        dataUrl?: string;
      }>;
      consentGiven?: boolean;
    };

    // Silent honeypot sink
    if (body.website_hp && String(body.website_hp).trim() !== '') {
      res.json({ ok: true, trackingRef: 'VQT-OK', rfqCode: req.params.rfqCode, grandTotalBdt: 0, attachmentCount: 0 });
      return;
    }

    const rfqCodeParam = decodeURIComponent(String(req.params.rfqCode || '')).trim().toUpperCase();
    const rfqs = db.procurementRfqs || [];
    const rfq = rfqs.find((r) => r.rfqCode.toUpperCase() === rfqCodeParam);
    if (!rfq || !rfq.publishToWebsite || rfq.status === 'awarded' || rfq.status === 'cancelled') {
      res.status(404).json({ error: 'This tender RFQ is not currently open for public submissions.' });
      return;
    }

    const vendorName = String(body.vendorName || '').trim().slice(0, 140);
    const contactPerson = String(body.contactPerson || '').trim().slice(0, 100);
    const contactEmail = String(body.contactEmail || '').trim().slice(0, 120);

    const idemHeader = String(req.header('idempotency-key') || req.header('x-idempotency-key') || '').trim().slice(0, 128);
    const bidDedupKey = idemHeader
      ? `rfq-key:${idemHeader}`
      : `rfq-fp:${buildSubmissionFingerprint([rfq.rfqCode, vendorName, contactEmail, JSON.stringify(body.unitPrices || {})])}`;
    const existingBid = vendorRfqDedup.get(bidDedupKey);
    if (existingBid) {
      res.json({ ok: true, duplicate: true, ...existingBid });
      return;
    }
    const contactPhone = String(body.contactPhone || '').trim().slice(0, 40);

    if (!vendorName || vendorName.length < 2) {
      res.status(400).json({ error: 'Company / Vendor Name is required.' });
      return;
    }
    if (!contactPerson) {
      res.status(400).json({ error: 'Authorized contact person name is required.' });
      return;
    }
    if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      res.status(400).json({ error: 'A valid business email address is required.' });
      return;
    }
    if (!contactPhone || contactPhone.length < 7) {
      res.status(400).json({ error: 'A valid phone / WhatsApp number is required.' });
      return;
    }
    if (!body.consentGiven) {
      res.status(400).json({ error: 'Please confirm quotation validity & document authenticity before submitting.' });
      return;
    }

    // Validate dynamic required custom fields
    const customFieldValues: Record<string, string> = {};
    const rawCustom = body.customFieldValues && typeof body.customFieldValues === 'object' ? body.customFieldValues : {};
    for (const field of config.customFields.filter((f) => f.active)) {
      const val = String(rawCustom[field.id] ?? '').trim().slice(0, 400);
      if (field.required && !val) {
        res.status(400).json({ error: `Required field missing: ${field.labelEn}` });
        return;
      }
      if (val) customFieldValues[field.id] = val;
    }

    // Validate and persist uploaded documents securely
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 8) : [];
    const activeDocReqs = config.documentRequirements.filter((d) => d.active);
    for (const reqDoc of activeDocReqs.filter((d) => d.required)) {
      const found = rawAttachments.some((a) => a && a.docRequirementId === reqDoc.id && typeof a.dataUrl === 'string' && a.dataUrl.length > 32);
      if (!found) {
        res.status(400).json({ error: `Required document missing: ${reqDoc.labelEn}` });
        return;
      }
    }

    const linePrices = rfq.items.map((item) => {
      const qty = item.shortfallQty > 0 ? item.shortfallQty : item.requiredQty;
      const provided = Number(body.unitPrices?.[item.id]);
      if (!Number.isFinite(provided) || provided <= 0) {
        return null;
      }
      return {
        itemId: item.id,
        sku: item.sku,
        unitPriceBdt: Math.round(provided),
        lineTotalBdt: Math.round(provided * qty),
      };
    });
    if (linePrices.some((l) => l === null)) {
      res.status(400).json({ error: 'Please enter a positive unit price (BDT) for every requested line item.' });
      return;
    }
    const validLines = linePrices as Array<{ itemId: string; sku: string; unitPriceBdt: number; lineTotalBdt: number }>;

    const rfqDir = path.resolve(UPLOAD_ROOT, rfq.id.replace(/[^a-zA-Z0-9_-]/g, '_'));
    if (!rfqDir.startsWith(UPLOAD_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid RFQ storage path.' });
      return;
    }

    const savedAttachments: RfqQuoteAttachment[] = [];
    const now = new Date().toISOString();
    try {
      for (const att of rawAttachments) {
        if (!att || typeof att.dataUrl !== 'string') continue;
        const match = att.dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
        if (!match) {
          res.status(400).json({ error: `Invalid file encoding for ${att.originalName || 'attachment'}.` });
          return;
        }
        const origSafe = path.basename(String(att.originalName || 'document.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
        const ext = path.extname(origSafe).toLowerCase();
        const allowedMime = ALLOWED_EXT_MIME[ext];
        if (!allowedMime) {
          res.status(400).json({ error: `Unsupported file type (${ext || 'unknown'}). Allowed: PDF, PNG, JPG, WEBP.` });
          return;
        }
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > MAX_FILE_BYTES) {
          res.status(400).json({ error: `${origSafe} exceeds the 5 MB file limit.` });
          return;
        }
        if (!verifyMagicBytes(buffer, ext)) {
          res.status(400).json({ error: `${origSafe} failed file integrity check. Upload a valid PDF or image.` });
          return;
        }
        fs.mkdirSync(rfqDir, { recursive: true });
        const storedFilename = `${crypto.randomUUID()}${ext}`;
        const destPath = path.resolve(rfqDir, storedFilename);
        if (!destPath.startsWith(rfqDir + path.sep)) {
          res.status(400).json({ error: 'Invalid attachment destination.' });
          return;
        }
        fs.writeFileSync(destPath, buffer);
        savedAttachments.push({
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          docRequirementId: String(att.docRequirementId || 'doc_other').slice(0, 48),
          docLabel: String(att.docLabel || 'Supporting Document').slice(0, 120),
          originalName: origSafe,
          storedFilename,
          mimeType: allowedMime,
          sizeBytes: buffer.length,
          uploadedAt: now,
        });
      }
    } catch {
      res.status(500).json({ error: 'Could not securely save uploaded files. Please retry.' });
      return;
    }

    const quotedSubtotalBdt = validLines.reduce((s, l) => s + l.lineTotalBdt, 0);
    const freightIncluded = Boolean(body.freightIncluded);
    const freightBdt = freightIncluded ? 0 : Math.max(0, Math.round(Number(body.freightBdt) || 0));
    const vatPct = Math.min(30, Math.max(0, Number(body.vatPct ?? 15)));
    const grandTotalBdt = Math.round((quotedSubtotalBdt + freightBdt) * (1 + vatPct / 100));
    const trackingRef = `VQT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

    // Match existing vendor by case-insensitive name if already registered
    const existingVendor = (db.vendorReliabilities || []).find(
      (v) => v.vendorName.toLowerCase() === vendorName.toLowerCase()
    );
    const vendorId = existingVendor?.id || `vnd-web-${Date.now()}-${crypto.randomInt(10, 99)}`;
    const vendorCode = existingVendor?.vendorCode || `WEB-${crypto.randomInt(100, 999)}`;

    const quote: RfqVendorQuote = {
      id: `q-web-${Date.now()}-${crypto.randomUUID().slice(0, 4)}`,
      vendorId,
      vendorCode,
      vendorName: existingVendor?.vendorName || vendorName,
      linePrices: validLines,
      quotedSubtotalBdt,
      freightBdt,
      freightIncluded,
      vatPct,
      grandTotalBdt,
      leadTimeDays: Math.max(1, Math.min(180, Math.round(Number(body.leadTimeDays) || 10))),
      creditDays: Math.max(0, Math.min(180, Math.round(Number(body.creditDays) || 0))),
      paymentTerms:
        String(body.paymentTerms || '').trim().slice(0, 120) ||
        (Number(body.creditDays) > 0 ? `${body.creditDays} Days Post-GRN` : 'As per quotation'),
      warrantyMonths: Math.max(0, Math.min(120, Math.round(Number(body.warrantyMonths) || 12))),
      validUntil: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
      quotationRef: String(body.quotationRef || '').trim().slice(0, 60) || trackingRef,
      notes: String(body.notes || '').trim().slice(0, 800),
      submittedAt: now,
      submittedVia: 'public_website',
      trackingRef,
      contactEmail,
      contactPhone,
      contactPerson,
      customFieldValues,
      attachments: savedAttachments,
    };

    const updatedRfq: ProcurementRfq = {
      ...rfq,
      quotes: [...rfq.quotes, quote],
      status: 'evaluated',
      updatedAt: now,
    };
    db.procurementRfqs = rfqs.map((r) => (r.id === rfq.id ? updatedRfq : r));
    notifyRoles(
      db,
      ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD'],
      `New Web Vendor Quote: ${rfq.rfqCode}`,
      `${vendorName} submitted ${trackingRef} (৳${grandTotalBdt.toLocaleString('en-US')}) with ${savedAttachments.length} document(s).`
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: vendorId,
      actorName: `${vendorName} (Public Portal)`,
      actorRole: 'STAFF',
      action: 'CREATE',
      entityType: 'RfqVendorQuote',
      entityId: quote.id,
      summary: `Public website bid ${trackingRef} on ${rfq.rfqCode} by ${vendorName}: ৳${grandTotalBdt.toLocaleString('en-US')} (${savedAttachments.length} docs)`,
      newValue: { trackingRef, vendorName, grandTotalBdt, attachments: savedAttachments.length },
    });
    const receiptPayload = {
      trackingRef,
      rfqCode: rfq.rfqCode,
      grandTotalBdt,
      attachmentCount: savedAttachments.length,
    };
    vendorRfqDedup.set(bidDedupKey, receiptPayload);
    saveDb(db);
    res.json({
      ok: true,
      ...receiptPayload,
    });
  });

  // AUTHENTICATED: Safely download vendor-submitted quotation/compliance attachment
  app.get('/api/procurement/rfqs/:rfqId/attachments/:filename', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement, Finance, SCM, or MD access required to download vendor documents.' });
      return;
    }
    const safeRfqId = String(req.params.rfqId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeFilename = path.basename(String(req.params.filename || ''));
    const rfqDir = path.resolve(UPLOAD_ROOT, safeRfqId);
    const filePath = path.resolve(rfqDir, safeFilename);
    if (!rfqDir.startsWith(UPLOAD_ROOT + path.sep) || !filePath.startsWith(rfqDir + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Attachment file not found.' });
      return;
    }
    const ext = path.extname(safeFilename).toLowerCase();
    const mime = ALLOWED_EXT_MIME[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename.replace(/"/g, '')}"`);
    res.sendFile(filePath);
  });

  // AUTHENTICATED: Department customizes & releases Vendor RFQ Portal form
  app.post('/api/procurement/portal-config', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement, SCM, Finance, or MD access required to customize the Vendor RFQ Portal.' });
      return;
    }
    const current = db.vendorRfqFormConfig || buildDefaultVendorRfqFormConfig();
    const updated = sanitizeVendorRfqFormConfig(req.body as Partial<VendorRfqFormConfig>, current, viewer.nameEn);
    db.vendorRfqFormConfig = updated;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'VendorRfqFormConfig',
      entityId: 'vendor-rfq-portal',
      summary: `Updated public Vendor RFQ portal form (${updated.customFields.length} custom fields, ${updated.documentRequirements.length} doc slots, enabled=${updated.isPortalEnabled})`,
      newValue: { isPortalEnabled: updated.isPortalEnabled },
    });
    saveDb(db);
    res.json({ config: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // AUTHENTICATED: Publish or unpublish a specific RFQ tender to the public website
  app.post('/api/procurement/rfqs/:id/publish', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to publish RFQs to the website.' });
      return;
    }
    const rfqs = db.procurementRfqs || [];
    const rfq = rfqs.find((r) => r.id === req.params.id);
    if (!rfq) {
      res.status(404).json({ error: 'RFQ not found.' });
      return;
    }
    const body = req.body as { publishToWebsite?: boolean; publicTenderNote?: string; closingDate?: string };
    const now = new Date().toISOString();
    const updated: ProcurementRfq = {
      ...rfq,
      publishToWebsite: Boolean(body.publishToWebsite),
      publicTenderNote: body.publicTenderNote !== undefined ? String(body.publicTenderNote).trim().slice(0, 500) : rfq.publicTenderNote,
      closingDate: body.closingDate && /^\d{4}-\d{2}-\d{2}$/.test(body.closingDate) ? body.closingDate : rfq.closingDate,
      updatedAt: now,
    };
    db.procurementRfqs = rfqs.map((r) => (r.id === rfq.id ? updated : r));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'ProcurementRfq',
      entityId: rfq.id,
      summary: `${updated.publishToWebsite ? 'Published' : 'Unpublished'} ${rfq.rfqCode} on public website Vendor RFQ Portal`,
      newValue: { publishToWebsite: updated.publishToWebsite, closingDate: updated.closingDate },
    });
    saveDb(db);
    res.json({ rfq: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // GET live computed procurement summary
  app.get('/api/procurement/state', authMiddleware, (_req: AuthedReq, res: Response) => {
    const benchmarks = db.marketBenchmarks || [];
    const vendors = db.vendorReliabilities || [];
    const rfqs = (db.procurementRfqs || []).map((r) => ({
      ...r,
      scores: scoreRfqVendorQuotes(r, vendors, benchmarks),
    }));
    const pos = (db.purchaseOrders || []).map((po) => ({
      ...po,
      threeWayMatch: evaluateThreeWayMatch(po, db.goodsReceipts || [], db.vendorInvoices || []),
    }));
    res.json({
      marketBenchmarks: benchmarks,
      purchaseRequisitions: db.purchaseRequisitions || [],
      procurementRfqs: rfqs,
      purchaseOrders: pos,
      goodsReceipts: db.goodsReceipts || [],
      vendorInvoices: db.vendorInvoices || [],
    });
  });

  // Upsert Market Benchmark Rate
  app.post('/api/procurement/benchmarks', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement, Finance, SCM, or MD access required to update market benchmarks.' });
      return;
    }
    const body = req.body as Partial<MarketBenchmarkRate>;
    const skuPrefix = String(body.skuPrefix || '').trim().toUpperCase();
    const itemName = String(body.itemName || '').trim();
    const marketAvgBdt = Number(body.marketAvgBdt);
    if (!skuPrefix || !itemName || !Number.isFinite(marketAvgBdt) || marketAvgBdt <= 0) {
      res.status(400).json({ error: 'Valid SKU prefix, item name, and positive average market rate are required.' });
      return;
    }
    const marketMinBdt = Math.max(1, Number(body.marketMinBdt) || Math.round(marketAvgBdt * 0.92));
    const marketMaxBdt = Math.max(marketMinBdt, Number(body.marketMaxBdt) || Math.round(marketAvgBdt * 1.1));
    const now = new Date().toISOString();
    const list = db.marketBenchmarks || [];
    const existing = body.id ? list.find((b) => b.id === body.id) : list.find((b) => b.skuPrefix === skuPrefix);

    const saved: MarketBenchmarkRate = existing
      ? {
          ...existing,
          skuPrefix,
          itemName,
          category: (body.category as VendorMaterialCategory) || existing.category,
          unit: (body.unit as MarketBenchmarkRate['unit']) || existing.unit,
          marketMinBdt,
          marketAvgBdt: Math.round(marketAvgBdt),
          marketMaxBdt,
          sourceNote: String(body.sourceNote ?? existing.sourceNote).trim() || 'Internal market check',
          effectiveDate: body.effectiveDate || now.slice(0, 10),
          updatedAt: now,
        }
      : {
          id: `mbm-${Date.now()}`,
          companyId: viewer.companyId || 'comp-rack',
          skuPrefix,
          itemName,
          category: (body.category as VendorMaterialCategory) || guessMaterialCategory(itemName, skuPrefix),
          unit: (body.unit as MarketBenchmarkRate['unit']) || 'pcs',
          marketMinBdt,
          marketAvgBdt: Math.round(marketAvgBdt),
          marketMaxBdt,
          lastHistoricalPaidBdt: null,
          sourceNote: String(body.sourceNote || 'Manual market rate update').trim(),
          effectiveDate: body.effectiveDate || now.slice(0, 10),
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    db.marketBenchmarks = existing
      ? list.map((b) => (b.id === existing.id ? saved : b))
      : [saved, ...list];

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'MarketBenchmarkRate',
      entityId: saved.id,
      summary: `Updated market benchmark ${saved.skuPrefix} (${saved.itemName}) to ৳${saved.marketAvgBdt}/${saved.unit}`,
      newValue: { marketMinBdt, marketAvgBdt: saved.marketAvgBdt, marketMaxBdt },
    });
    saveDb(db);
    res.json({ benchmark: saved, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Create Purchase Requisition (manual or auto-generated from Design Studio job BOM shortfalls)
  app.post('/api/procurement/requisitions', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement, SCM, Finance, Production, or MD permission required to create Purchase Requisitions.' });
      return;
    }

    const body = req.body as {
      designJobId?: string;
      title?: string;
      priority?: 'normal' | 'high' | 'urgent';
      requiredByDate?: string;
      justification?: string;
      sourceType?: 'design_studio' | 'low_stock' | 'manual';
      items?: Array<{
        sku: string;
        name: string;
        category?: VendorMaterialCategory;
        unit?: PurchaseRequisitionItem['unit'];
        requiredQty: number;
        estimatedMarketRateBdt?: number;
      }>;
    };

    const benchmarks = db.marketBenchmarks || buildDefaultMarketBenchmarks();
    const rackComponents = db.rackComponents || [];
    let items: PurchaseRequisitionItem[] = [];
    let designJobId: string | null = null;
    let designJobCode: string | null = null;
    let clientCompanyName: string | null = null;
    let sourceType: PurchaseRequisition['sourceType'] = body.sourceType || 'manual';
    let title = String(body.title || '').trim();

    if (body.designJobId) {
      const job = (db.rackDesignJobs || []).find((j) => j.id === body.designJobId);
      if (!job) {
        res.status(404).json({ error: 'Linked Rack Design Studio job not found.' });
        return;
      }
      sourceType = 'design_studio';
      designJobId = job.id;
      designJobCode = job.jobCode;
      clientCompanyName = job.companyName;
      title = title || `Raw Material Procurement for ${job.jobCode} (${job.companyName})`;
      items = buildRequisitionItemsFromDesignJob(job, rackComponents, benchmarks);
    } else if (Array.isArray(body.items) && body.items.length > 0) {
      items = body.items
        .filter((i) => i.sku?.trim() && i.name?.trim() && Number(i.requiredQty) > 0)
        .map((i, idx) => {
          const sku = i.sku.trim().toUpperCase();
          const name = i.name.trim();
          const category = i.category || guessMaterialCategory(name, sku);
          const matchingStock = rackComponents.filter((c) => c.sku.toUpperCase() === sku);
          const inStockQty = matchingStock.reduce((s, c) => s + Math.max(0, c.stockQty || 0), 0);
          const requiredQty = Math.max(1, Math.round(Number(i.requiredQty)));
          const shortfallQty = Math.max(0, requiredQty - inStockQty);
          const bm = findBenchmarkForItem(sku, name, category, benchmarks);
          const rate = Math.max(
            1,
            Math.round(Number(i.estimatedMarketRateBdt) || bm?.marketAvgBdt || 100)
          );
          const basisQty = shortfallQty > 0 ? shortfallQty : requiredQty;
          return {
            id: `pri-${Date.now()}-${idx + 1}`,
            sku,
            name,
            category,
            unit: i.unit || 'pcs',
            requiredQty,
            inStockQty,
            shortfallQty,
            estimatedMarketRateBdt: rate,
            estimatedTotalBdt: Math.round(basisQty * rate),
          };
        });
    }

    if (items.length === 0) {
      res.status(400).json({ error: 'At least one valid material line item (or a Design Studio job with BOM) is required.' });
      return;
    }

    const estimatedTotalBdt = Math.round(items.reduce((s, i) => s + i.estimatedTotalBdt, 0));
    const priority = body.priority || (sourceType === 'design_studio' ? 'high' : 'normal');
    const mdCheck = requiresMdApprovalForAmount(estimatedTotalBdt, false, priority);
    const now = new Date().toISOString();
    const list = db.purchaseRequisitions || [];
    const prCode = nextCode('PR', list.map((p) => p.prCode), db);

    const pr: PurchaseRequisition = {
      id: `pr-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      prCode,
      title: title || `Material Requisition ${prCode}`,
      sourceType,
      designJobId,
      designJobCode,
      clientCompanyName,
      priority,
      requiredByDate:
        body.requiredByDate || new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
      status: mdCheck.required ? 'pending_md_approval' : 'approved',
      items,
      estimatedTotalBdt,
      requestedById: viewer.id,
      requestedByName: viewer.nameEn,
      departmentId: viewer.departmentId,
      justification:
        String(body.justification || '').trim() ||
        (designJobCode
          ? `Auto-calculated BOM shortfall against live store inventory for ${designJobCode}.`
          : 'Raw material replenishment requisition.'),
      requiresMdApproval: mdCheck.required,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    db.purchaseRequisitions = [pr, ...list];
    if (mdCheck.required) {
      notifyRoles(
        db,
        ['MD'],
        `PR Pending MD Approval: ${pr.prCode}`,
        `${pr.title} (Est. ৳${estimatedTotalBdt.toLocaleString('en-US')}) requires MD sign-off before RFQ/PO.`
      );
    }
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'PurchaseRequisition',
      entityId: pr.id,
      summary: `Created ${pr.prCode}${designJobCode ? ` from ${designJobCode}` : ''} — Est. ৳${estimatedTotalBdt.toLocaleString('en-US')}`,
      newValue: { status: pr.status, itemCount: items.length, requiresMdApproval: pr.requiresMdApproval },
    });
    saveDb(db);
    res.json({ requisition: pr, bootstrap: buildScopedBootstrap(viewer) });
  });

  // MD decision on high-value PR
  app.post('/api/procurement/requisitions/:id/md-decision', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canApproveProcurementMd(viewer)) {
      res.status(403).json({ error: 'Only the Managing Director (MD) can approve or reject high-value Purchase Requisitions.' });
      return;
    }
    const list = db.purchaseRequisitions || [];
    const pr = list.find((p) => p.id === req.params.id);
    if (!pr) {
      res.status(404).json({ error: 'Purchase Requisition not found.' });
      return;
    }
    const body = req.body as { decision?: 'approve' | 'reject'; note?: string };
    if (body.decision !== 'approve' && body.decision !== 'reject') {
      res.status(400).json({ error: 'Decision must be approve or reject.' });
      return;
    }
    const now = new Date().toISOString();
    const updated: PurchaseRequisition = {
      ...pr,
      status: body.decision === 'approve' ? 'approved' : 'rejected',
      mdDecisionBy: viewer.nameEn,
      mdDecisionAt: now,
      mdDecisionNote: String(body.note || '').trim() || null,
      updatedAt: now,
    };
    db.purchaseRequisitions = list.map((p) => (p.id === pr.id ? updated : p));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: body.decision === 'approve' ? 'APPROVE' : 'REJECT',
      entityType: 'PurchaseRequisition',
      entityId: pr.id,
      summary: `MD ${body.decision}d ${pr.prCode}`,
      newValue: { status: updated.status, note: updated.mdDecisionNote },
    });
    saveDb(db);
    res.json({ requisition: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Open RFQ from approved PR
  app.post('/api/procurement/requisitions/:id/open-rfq', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to open RFQs.' });
      return;
    }
    const prList = db.purchaseRequisitions || [];
    const pr = prList.find((p) => p.id === req.params.id);
    if (!pr) {
      res.status(404).json({ error: 'Purchase Requisition not found.' });
      return;
    }
    if (pr.status === 'pending_md_approval' || pr.status === 'rejected') {
      res.status(400).json({ error: 'MD approval is required on this PR before opening vendor RFQ.' });
      return;
    }
    if (pr.linkedRfqId) {
      const existing = (db.procurementRfqs || []).find((r) => r.id === pr.linkedRfqId);
      if (existing) {
        res.json({ rfq: existing, bootstrap: buildScopedBootstrap(viewer) });
        return;
      }
    }
    const now = new Date().toISOString();
    const rfqs = db.procurementRfqs || [];
    const rfqCode = nextCode('RFQ', rfqs.map((r) => r.rfqCode), db);
    const rfq: ProcurementRfq = {
      id: `rfq-${Date.now()}`,
      companyId: pr.companyId,
      rfqCode,
      prId: pr.id,
      prCode: pr.prCode,
      title: pr.title,
      designJobCode: pr.designJobCode || null,
      status: 'open',
      closingDate: new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
      items: pr.items,
      quotes: [],
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.procurementRfqs = [rfq, ...rfqs];
    db.purchaseRequisitions = prList.map((p) =>
      p.id === pr.id ? { ...p, status: 'rfq_open', linkedRfqId: rfq.id, updatedAt: now } : p
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'ProcurementRfq',
      entityId: rfq.id,
      summary: `Opened ${rfq.rfqCode} for ${pr.prCode}`,
      newValue: { prCode: pr.prCode, rfqCode: rfq.rfqCode },
    });
    saveDb(db);
    res.json({ rfq, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Add / update vendor quote inside an RFQ
  app.post('/api/procurement/rfqs/:id/quotes', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to record vendor quotes.' });
      return;
    }
    const rfqs = db.procurementRfqs || [];
    const rfq = rfqs.find((r) => r.id === req.params.id);
    if (!rfq) {
      res.status(404).json({ error: 'RFQ not found.' });
      return;
    }
    if (rfq.status === 'awarded') {
      res.status(400).json({ error: 'This RFQ has already been awarded to a vendor PO.' });
      return;
    }
    const body = req.body as {
      vendorId?: string;
      vendorName?: string;
      vendorCode?: string;
      unitPrices?: Record<string, number>;
      quotedSubtotalBdt?: number;
      freightBdt?: number;
      freightIncluded?: boolean;
      vatPct?: number;
      leadTimeDays?: number;
      creditDays?: number;
      paymentTerms?: string;
      warrantyMonths?: number;
      validUntil?: string;
      quotationRef?: string;
      notes?: string;
    };

    const matchedVendor = (db.vendorReliabilities || []).find((v) => v.id === body.vendorId);
    const vendorName = (matchedVendor?.vendorName || body.vendorName || '').trim();
    if (!vendorName) {
      res.status(400).json({ error: 'Vendor selection or name is required.' });
      return;
    }
    const vendorId = matchedVendor?.id || `vnd-ext-${Date.now()}`;
    const vendorCode = matchedVendor?.vendorCode || body.vendorCode || `VND-${Math.floor(100 + Math.random() * 899)}`;

    const linePrices = rfq.items.map((item) => {
      const qty = item.shortfallQty > 0 ? item.shortfallQty : item.requiredQty;
      const provided = Number(body.unitPrices?.[item.id]);
      const unitPriceBdt =
        Number.isFinite(provided) && provided > 0 ? provided : item.estimatedMarketRateBdt;
      return {
        itemId: item.id,
        sku: item.sku,
        unitPriceBdt: Math.round(unitPriceBdt),
        lineTotalBdt: Math.round(unitPriceBdt * qty),
      };
    });

    const computedSub = linePrices.reduce((s, l) => s + l.lineTotalBdt, 0);
    const quotedSubtotalBdt =
      typeof body.quotedSubtotalBdt === 'number' && body.quotedSubtotalBdt > 0
        ? Math.round(body.quotedSubtotalBdt)
        : computedSub;
    const freightIncluded = Boolean(body.freightIncluded);
    const freightBdt = freightIncluded ? 0 : Math.max(0, Math.round(Number(body.freightBdt) || 0));
    const vatPct = Math.min(30, Math.max(0, Number(body.vatPct ?? 15)));
    const grandTotalBdt = Math.round((quotedSubtotalBdt + freightBdt) * (1 + vatPct / 100));
    const now = new Date().toISOString();

    const quote: RfqVendorQuote = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      vendorId,
      vendorCode,
      vendorName,
      linePrices,
      quotedSubtotalBdt,
      freightBdt,
      freightIncluded,
      vatPct,
      grandTotalBdt,
      leadTimeDays: Math.max(1, Math.round(Number(body.leadTimeDays) || 10)),
      creditDays: Math.max(0, Math.round(Number(body.creditDays) || 0)),
      paymentTerms:
        String(body.paymentTerms || '').trim() ||
        (Number(body.creditDays) > 0 ? `${body.creditDays} Days Post-GRN` : 'Advance / Cash on Delivery'),
      warrantyMonths: Math.max(0, Math.round(Number(body.warrantyMonths) || 6)),
      validUntil: body.validUntil || new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
      quotationRef: String(body.quotationRef || '').trim() || `QTN-${vendorCode}`,
      notes: String(body.notes || '').trim(),
      submittedAt: now,
    };

    const nextQuotes = [...rfq.quotes.filter((q) => q.vendorId !== vendorId), quote];
    const updated: ProcurementRfq = {
      ...rfq,
      quotes: nextQuotes,
      status: 'evaluated',
      updatedAt: now,
    };
    db.procurementRfqs = rfqs.map((r) => (r.id === rfq.id ? updated : r));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'ProcurementRfq',
      entityId: rfq.id,
      summary: `Recorded vendor quote from ${vendorName} on ${rfq.rfqCode}: ৳${grandTotalBdt.toLocaleString('en-US')}`,
      newValue: { vendorName, grandTotalBdt, leadTimeDays: quote.leadTimeDays },
    });
    saveDb(db);
    res.json({ rfq: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Real Gemini Live Market Price Comparison & Vendor Selection Advisor (gemini-helium + google_search grounding)
  app.post('/api/procurement/rfqs/:id/ai-advisor', authMiddleware, async (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to run AI market advisor.' });
      return;
    }
    if (!checkRateLimit(`proc-ai-${viewer.id}`, 8)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before running another AI market comparison.' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in the server environment. Set it in Settings > Secrets to enable live web-grounded market analysis. Our deterministic weighted scoring matrix remains active below.',
      });
      return;
    }
    const rfqs = db.procurementRfqs || [];
    const rfq = rfqs.find((r) => r.id === req.params.id);
    if (!rfq) {
      res.status(404).json({ error: 'RFQ not found.' });
      return;
    }
    if (rfq.quotes.length === 0) {
      res.status(400).json({ error: 'Add at least one vendor quote before running AI market comparison.' });
      return;
    }

    const benchmarks = db.marketBenchmarks || [];
    const scores = scoreRfqVendorQuotes(rfq, db.vendorReliabilities || [], benchmarks);
    const benchmarkTotal = Math.round(estimateBenchmarkTotalForItems(rfq.items, benchmarks) * 1.15);

    const prompt = [
      `You are a senior industrial procurement advisor for MinMax Rack Industry Ltd. (Gazipur, Bangladesh — steel pallet racking & shelving manufacturer).`,
      `Analyze these raw material RFQ quotes against current Bangladesh & global steel/industrial raw material market prices (search the web for current hot-rolled steel coil / S235JR / fastener / powder coating prices where helpful).`,
      `RFQ: ${rfq.rfqCode} — ${rfq.title}`,
      `Internal Benchmark Total (incl. 15% VAT): BDT ${benchmarkTotal.toLocaleString('en-US')}`,
      `Line Items: ${rfq.items.map((i) => `${i.name} (${i.sku}) qty ${i.shortfallQty > 0 ? i.shortfallQty : i.requiredQty} ${i.unit}, benchmark BDT ${i.estimatedMarketRateBdt}`).join('; ')}`,
      `Vendor Quotes & Reliability:`,
      ...scores.map((s) => {
        const q = rfq.quotes.find((x) => x.id === s.quoteId)!;
        return `- ${q.vendorName} (${q.vendorCode}): Total BDT ${q.grandTotalBdt.toLocaleString('en-US')} (${s.marketVariancePct > 0 ? '+' : ''}${s.marketVariancePct}% vs benchmark), Lead ${q.leadTimeDays}d, Credit ${q.creditDays}d, Freight ${q.freightIncluded ? 'Included' : `BDT ${q.freightBdt}`}, On-time ${s.onTimeDeliveryPct ?? 'N/A'}%, Defect ${s.defectRatePct ?? 'N/A'}%, Engine Score ${s.totalScore}/100`;
      }),
      `Respond concisely in strict JSON matching these keys: recommendedVendorName (exact vendor name from quotes), summary (2-3 crisp sentences comparing price vs market and reliability), marketTrendNote (brief Bangladesh/global steel & raw material market price note), negotiationTargetNote (specific counter-offer price target in BDT), riskAssessment (1-2 sentences on delivery/quality/cashflow risk).`,
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const rawText = (interaction.output_text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      // Extract grounded web citations
      const sources: Array<{ url: string; title?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  if (!sources.some((s) => s.url === ann.url)) {
                    sources.push({ url: ann.url, title: ann.title });
                  }
                }
              }
            }
          }
        }
      }

      // Parse JSON block safely (google_search responses sometimes wrap JSON in ```json fences)
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      let parsed: {
        recommendedVendorName?: string;
        summary?: string;
        marketTrendNote?: string;
        negotiationTargetNote?: string;
        riskAssessment?: string;
      } = {};
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = { summary: rawText.slice(0, 600) };
        }
      } else {
        parsed = { summary: rawText.slice(0, 600) };
      }

      const now = new Date().toISOString();
      const advice = {
        generatedAt: now,
        model: 'gemini-helium (Google Search Grounded)',
        recommendedVendorName: parsed.recommendedVendorName || scores[0]?.vendorName || rfq.quotes[0].vendorName,
        summary: parsed.summary || rawText.slice(0, 400),
        marketTrendNote: parsed.marketTrendNote || 'Refer to grounded market links below.',
        negotiationTargetNote: parsed.negotiationTargetNote || 'Target 2–4% discount on freight/bulk coil tonnage.',
        riskAssessment: parsed.riskAssessment || 'Verify mill test certificate EN 10204 3.1 upon gate entry.',
        sources: sources.slice(0, 6),
      };

      const updated: ProcurementRfq = {
        ...rfq,
        aiMarketAdvice: advice,
        updatedAt: now,
      };
      db.procurementRfqs = rfqs.map((r) => (r.id === rfq.id ? updated : r));
      saveDb(db);
      res.json({ advice, rfq: updated, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI market advisor request failed.';
      const status = /403|PERMISSION_DENIED/i.test(msg)
        ? 403
        : /429|RESOURCE_EXHAUSTED/i.test(msg)
        ? 429
        : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Award RFQ quote into formal Purchase Order (with automatic MD approval gate!)
  app.post('/api/procurement/rfqs/:id/award-po', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to issue Purchase Orders.' });
      return;
    }
    const rfqs = db.procurementRfqs || [];
    const rfq = rfqs.find((r) => r.id === req.params.id);
    if (!rfq) {
      res.status(404).json({ error: 'RFQ not found.' });
      return;
    }
    const body = req.body as {
      quoteId?: string;
      overrideReason?: string;
      discountBdt?: number;
      notes?: string;
    };
    const quote = rfq.quotes.find((q) => q.id === body.quoteId);
    if (!quote) {
      res.status(400).json({ error: 'Valid vendor quote must be selected to create a Purchase Order.' });
      return;
    }

    const benchmarks = db.marketBenchmarks || [];
    const scores = scoreRfqVendorQuotes(rfq, db.vendorReliabilities || [], benchmarks);
    const topScore = scores[0];
    const isVendorOverride = Boolean(topScore && topScore.quoteId !== quote.id);
    if (isVendorOverride && !String(body.overrideReason || '').trim()) {
      res.status(400).json({
        error: `Please provide a written justification for selecting ${quote.vendorName} instead of the top-scored recommended partner (${topScore?.vendorName}).`,
      });
      return;
    }

    const discountBdt = Math.max(0, Math.round(Number(body.discountBdt) || 0));
    const subtotalBdt = Math.max(0, quote.quotedSubtotalBdt - discountBdt);
    const vatAmountBdt = Math.round((subtotalBdt + quote.freightBdt) * (quote.vatPct / 100));
    const grandTotalBdt = subtotalBdt + quote.freightBdt + vatAmountBdt;
    const benchmarkSub = Math.round(estimateBenchmarkTotalForItems(rfq.items, benchmarks));
    const benchmarkTotalBdt = Math.round(benchmarkSub * (1 + quote.vatPct / 100));
    const savingsVsMarketBdt = benchmarkTotalBdt - grandTotalBdt;

    const pr = (db.purchaseRequisitions || []).find((p) => p.id === rfq.prId);
    const mdCheck = requiresMdApprovalForAmount(
      grandTotalBdt,
      isVendorOverride,
      pr?.priority || 'normal'
    );
    const vendorRecord = (db.vendorReliabilities || []).find((v) => v.id === quote.vendorId);
    const now = new Date().toISOString();
    const pos = db.purchaseOrders || [];
    const poCode = nextCode('PO', pos.map((p) => p.poCode), db);

    const po: PurchaseOrder = {
      id: `po-${Date.now()}`,
      companyId: rfq.companyId,
      poCode,
      prId: rfq.prId,
      prCode: rfq.prCode,
      rfqId: rfq.id,
      rfqCode: rfq.rfqCode,
      designJobId: pr?.designJobId || null,
      designJobCode: rfq.designJobCode || pr?.designJobCode || null,
      clientCompanyName: pr?.clientCompanyName || null,
      vendorId: quote.vendorId,
      vendorCode: quote.vendorCode,
      vendorName: quote.vendorName,
      vendorLocation: vendorRecord?.location || 'Dhaka / Gazipur, Bangladesh',
      items: rfq.items.map((item) => {
        const line = quote.linePrices.find((l) => l.itemId === item.id);
        const qty = item.shortfallQty > 0 ? item.shortfallQty : item.requiredQty;
        const unitPrice = line?.unitPriceBdt || item.estimatedMarketRateBdt;
        return {
          sku: item.sku,
          name: item.name,
          category: item.category,
          unit: item.unit,
          orderedQty: qty,
          receivedQty: 0,
          unitPriceBdt: unitPrice,
          lineTotalBdt: Math.round(unitPrice * qty),
          marketBenchmarkBdt: item.estimatedMarketRateBdt,
        };
      }),
      subtotalBdt,
      discountBdt,
      freightBdt: quote.freightBdt,
      vatPct: quote.vatPct,
      vatAmountBdt,
      grandTotalBdt,
      benchmarkTotalBdt,
      savingsVsMarketBdt,
      deliveryDueDate: new Date(Date.now() + quote.leadTimeDays * 86400 * 1000)
        .toISOString()
        .slice(0, 10),
      paymentTerms: quote.paymentTerms,
      creditDays: quote.creditDays,
      status: mdCheck.required ? 'pending_md_approval' : 'approved',
      createdById: viewer.id,
      createdByName: viewer.nameEn,
      isVendorOverride,
      overrideReason: isVendorOverride ? String(body.overrideReason || '').trim() : null,
      requiresMdApproval: mdCheck.required,
      mdApprovalReasons: mdCheck.reasons,
      quotationRef: quote.quotationRef,
      notes: String(body.notes || quote.notes || '').trim(),
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    db.purchaseOrders = [po, ...pos];
    db.procurementRfqs = rfqs.map((r) =>
      r.id === rfq.id
        ? {
            ...r,
            status: 'awarded',
            selectedQuoteId: quote.id,
            overrideReason: po.overrideReason,
            linkedPoId: po.id,
            updatedAt: now,
          }
        : r
    );
    if (pr) {
      db.purchaseRequisitions = (db.purchaseRequisitions || []).map((p) =>
        p.id === pr.id ? { ...p, status: 'po_issued', linkedPoId: po.id, updatedAt: now } : p
      );
    }

    if (mdCheck.required) {
      notifyRoles(
        db,
        ['MD'],
        `PO Pending MD Approval: ${po.poCode}`,
        `${po.vendorName} — ৳${po.grandTotalBdt.toLocaleString('en-US')}. Reason: ${mdCheck.reasons.join('; ')}.`
      );
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      summary: `Created ${po.poCode} for ${po.vendorName} (৳${po.grandTotalBdt.toLocaleString('en-US')})${mdCheck.required ? ' — Pending MD Approval' : ' — Auto-approved'}`,
      newValue: { status: po.status, isVendorOverride, mdApprovalReasons: po.mdApprovalReasons },
    });
    saveDb(db);
    res.json({ po, bootstrap: buildScopedBootstrap(viewer) });
  });

  // MD Final Approval on Purchase Order (strictly MD role, SoD check)
  app.post('/api/procurement/pos/:id/md-decision', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canApproveProcurementMd(viewer)) {
      res.status(403).json({
        error: `Only the Managing Director (MD) can approve Purchase Orders above ৳${PROCUREMENT_MD_APPROVAL_THRESHOLD_BDT.toLocaleString('en-US')} or vendor overrides.`,
      });
      return;
    }
    const pos = db.purchaseOrders || [];
    const po = pos.find((p) => p.id === req.params.id);
    if (!po) {
      res.status(404).json({ error: 'Purchase Order not found.' });
      return;
    }
    const body = req.body as { decision?: 'approve' | 'return' | 'reject'; note?: string };
    if (body.decision !== 'approve' && body.decision !== 'return' && body.decision !== 'reject') {
      res.status(400).json({ error: 'Decision must be approve, return, or reject.' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus: PurchaseOrder['status'] =
      body.decision === 'approve' ? 'approved' : body.decision === 'return' ? 'md_returned' : 'rejected';

    const updated: PurchaseOrder = {
      ...po,
      status: nextStatus,
      mdDecisionBy: viewer.nameEn,
      mdDecisionAt: now,
      mdDecisionNote: String(body.note || '').trim() || null,
      updatedAt: now,
    };
    db.purchaseOrders = pos.map((p) => (p.id === po.id ? updated : p));
    notifyRoles(
      db,
      ['DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD'],
      `MD ${body.decision.toUpperCase()}D ${po.poCode}`,
      `${po.vendorName} (৳${po.grandTotalBdt.toLocaleString('en-US')}) — ${updated.mdDecisionNote || 'Decision recorded.'}`
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: body.decision === 'approve' ? 'APPROVE' : body.decision === 'reject' ? 'REJECT' : 'RETURN',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      summary: `MD ${body.decision}d ${po.poCode} (${po.vendorName})`,
      newValue: { status: nextStatus, note: updated.mdDecisionNote },
    });
    saveDb(db);
    res.json({ po: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Issue approved PO to vendor
  app.post('/api/procurement/pos/:id/issue', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Procurement access required to issue Purchase Orders.' });
      return;
    }
    const pos = db.purchaseOrders || [];
    const po = pos.find((p) => p.id === req.params.id);
    if (!po) {
      res.status(404).json({ error: 'Purchase Order not found.' });
      return;
    }
    if (po.status !== 'approved') {
      res.status(400).json({ error: 'PO must be approved (including MD approval if required) before issuing to vendor.' });
      return;
    }
    const now = new Date().toISOString();
    const updated: PurchaseOrder = { ...po, status: 'issued', issuedAt: now, updatedAt: now };
    db.purchaseOrders = pos.map((p) => (p.id === po.id ? updated : p));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      summary: `Issued ${po.poCode} to vendor ${po.vendorName}`,
      newValue: { status: 'issued' },
    });
    saveDb(db);
    res.json({ po: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Log GRN (Goods Received Note) -> Auto-sync Supply Chain Store Stock + Incoming Steel QC + Vendor Reliability!
  app.post('/api/procurement/pos/:id/grn', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot record goods receipts.' });
      return;
    }
    const pos = db.purchaseOrders || [];
    const po = pos.find((p) => p.id === req.params.id);
    if (!po) {
      res.status(404).json({ error: 'Purchase Order not found.' });
      return;
    }
    if (po.status !== 'issued' && po.status !== 'approved' && po.status !== 'partially_received') {
      res.status(400).json({ error: 'PO must be approved or issued before recording a Goods Receipt Note.' });
      return;
    }
    const body = req.body as {
      challanNo?: string;
      heatBatchNumber?: string;
      receivedDate?: string;
      notes?: string;
      lines?: Array<{
        sku: string;
        receivedQty: number;
        rejectedQty?: number;
        binLocation?: string;
        warehouseZone?: string;
      }>;
    };

    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    if (rawLines.length === 0) {
      res.status(400).json({ error: 'At least one received material line is required.' });
      return;
    }

    const now = new Date().toISOString();
    const receivedDate = body.receivedDate || now.slice(0, 10);
    const heatBatchNumber = String(body.heatBatchNumber || `HB-${now.slice(0, 4)}-${Math.floor(100 + Math.random() * 899)}`).trim().toUpperCase();
    const challanNo = String(body.challanNo || `CH-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
    const onTimeDelivery = receivedDate <= po.deliveryDueDate;

    const grnLines: GoodsReceiptLineItem[] = [];
    const components = [...(db.rackComponents || [])];
    const linkedComponentIds: string[] = [];
    const scanEvents = [...(db.qrScanEvents || [])];

    const updatedPoItems = po.items.map((item) => ({ ...item }));

    for (const inputLine of rawLines) {
      const poItem = updatedPoItems.find((i) => i.sku.toUpperCase() === String(inputLine.sku || '').toUpperCase());
      if (!poItem) continue;
      const receivedQty = Math.max(0, Math.round(Number(inputLine.receivedQty) || 0));
      const rejectedQty = Math.min(receivedQty, Math.max(0, Math.round(Number(inputLine.rejectedQty) || 0)));
      const acceptedQty = Math.max(0, receivedQty - rejectedQty);
      if (receivedQty <= 0) continue;

      const binLocation = String(inputLine.binLocation || 'RM-BAY-A1').trim().toUpperCase();
      const warehouseZone = String(inputLine.warehouseZone || 'Gazipur Raw Store').trim();
      poItem.receivedQty += acceptedQty;

      grnLines.push({
        sku: poItem.sku,
        name: poItem.name,
        category: poItem.category,
        unit: poItem.unit,
        orderedQty: poItem.orderedQty,
        receivedQty,
        rejectedQty,
        acceptedQty,
        unitPriceBdt: poItem.unitPriceBdt,
        acceptedValueBdt: Math.round(acceptedQty * poItem.unitPriceBdt),
        binLocation,
        warehouseZone,
      });

      // Auto-sync Supply Chain Store stock
      const existingIdx = components.findIndex((c) => c.sku.toUpperCase() === poItem.sku.toUpperCase());
      if (existingIdx >= 0) {
        const comp = components[existingIdx];
        const nextQty = comp.stockQty + acceptedQty;
        const updatedComp: RackComponentItem = {
          ...comp,
          stockQty: nextQty,
          heatBatchNumber,
          binLocation,
          status: rejectedQty > 0 && acceptedQty === 0 ? 'qc_hold' : nextQty > comp.reorderLevel ? 'in_stock' : 'low_stock',
          lastScannedAt: now,
          lastScannedBy: viewer.nameEn,
          updatedAt: now,
        };
        components[existingIdx] = updatedComp;
        linkedComponentIds.push(comp.id);
        scanEvents.unshift({
          id: `scan-grn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          module: 'supply-chain',
          qrCodeId: comp.qrCodeId,
          targetId: comp.id,
          sku: comp.sku,
          actionSummary: `GRN ${challanNo} received +${acceptedQty} ${poItem.unit} from ${po.vendorName} (${po.poCode})`,
          previousState: `${comp.stockQty} ${comp.unit}`,
          nextState: `${nextQty} ${comp.unit}`,
          actorId: viewer.id,
          actorName: viewer.nameEn,
          deviceInfo: 'Procurement GRN Auto-Sync',
          scannedAt: now,
        });
      } else if (acceptedQty > 0) {
        const newCompId = `cmp-grn-${Date.now()}-${Math.floor(Math.random() * 999)}`;
        const qrId = `QR-RM-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
        const newComp: RackComponentItem = {
          id: newCompId,
          companyId: po.companyId,
          sku: poItem.sku,
          qrCodeId: qrId,
          nameEn: poItem.name,
          nameBn: poItem.name,
          category: mapToRackCategory(poItem.name, poItem.sku),
          warehouseZone,
          binLocation,
          heatBatchNumber,
          stockQty: acceptedQty,
          reorderLevel: Math.max(10, Math.round(poItem.orderedQty * 0.2)),
          unit: poItem.unit === 'kg' ? 'kg' : poItem.unit === 'sets' ? 'sets' : 'pcs',
          status: 'in_stock',
          lastScannedAt: now,
          lastScannedBy: viewer.nameEn,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
        components.unshift(newComp);
        linkedComponentIds.push(newCompId);
      }

      // Update historical paid price in benchmark catalog
      if (db.marketBenchmarks) {
        const bm = findBenchmarkForItem(poItem.sku, poItem.name, poItem.category, db.marketBenchmarks);
        if (bm) {
          db.marketBenchmarks = db.marketBenchmarks.map((b) =>
            b.id === bm.id ? { ...b, lastHistoricalPaidBdt: poItem.unitPriceBdt, updatedAt: now } : b
          );
        }
      }
    }

    if (grnLines.length === 0) {
      res.status(400).json({ error: 'No matching PO line items had positive received quantities.' });
      return;
    }

    const totalAcceptedQty = grnLines.reduce((s, l) => s + l.acceptedQty, 0);
    const totalRejectedQty = grnLines.reduce((s, l) => s + l.rejectedQty, 0);
    const totalAcceptedValueBdt = grnLines.reduce((s, l) => s + l.acceptedValueBdt, 0);

    // Auto-create Incoming Steel QC inspection record (idempotent per GRN)
    const grns = db.goodsReceipts || [];
    const grnCode = nextCode('GRN', grns.map((g) => g.grnCode), db);
    const qcList = Array.isArray(db.qualityInspections) ? [...db.qualityInspections] : [];
    const linkedQcInspectionIds: string[] = [];
    let qcSeq = qcList.reduce((max, rec) => {
      const m = String(rec.inspectionNo || '').match(/(\d+)$/);
      return Math.max(max, m ? Number(m[1]) : 0);
    }, qcList.length);
    qcSeq += 1;

    const firstLine = grnLines[0];
    const qcRec: QualityInspectionRecord = {
      id: `qc-grn-${Date.now()}-${qcSeq}`,
      inspectionNo: `QC-${new Date().getFullYear()}-${String(qcSeq).padStart(3, '0')}`,
      companyId: po.companyId,
      workOrderId: null,
      workOrderNo: po.designJobCode || po.poCode,
      complaintId: null,
      componentSku: firstLine.sku,
      batchNo: heatBatchNumber,
      stage: 'Incoming Steel',
      coatingMicronAvg: null,
      deflectionMm: null,
      loadTestedKg: null,
      result: totalRejectedQty > 0 ? 'ncr_open' : 'conditional',
      inspectorId: viewer.id,
      inspectorName: 'Pending Incoming QC',
      ncrSummary: totalRejectedQty > 0 ? `${totalRejectedQty} unit(s) flagged rejected at gate entry (${grnCode}).` : '',
      capaAction: `Verify MTC, thickness, and surface quality for ${grnCode} from ${po.vendorName} (Challan ${challanNo}).`,
      attachmentDataUrl: null,
      attachmentName: null,
      publishSummaryToWeb: false,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    qcList.unshift(qcRec);
    linkedQcInspectionIds.push(qcRec.id);

    // Update vendor reliability stats live
    if (Array.isArray(db.vendorReliabilities)) {
      db.vendorReliabilities = db.vendorReliabilities.map((v) => {
        if (v.id !== po.vendorId) return v;
        const totalDeliveries = v.totalDeliveries + 1;
        const onTimeDeliveries = v.onTimeDeliveries + (onTimeDelivery ? 1 : 0);
        const totalUnitsSupplied = v.totalUnitsSupplied + totalAcceptedQty + totalRejectedQty;
        const defectiveUnits = v.defectiveUnits + totalRejectedQty;
        const actualLeadDays = Math.max(
          1,
          Math.round((new Date(receivedDate).getTime() - new Date(po.createdAt).getTime()) / 86400000)
        );
        return {
          ...v,
          totalDeliveries,
          onTimeDeliveries,
          totalUnitsSupplied,
          defectiveUnits,
          onTimeDeliveryPct: Number(((onTimeDeliveries / totalDeliveries) * 100).toFixed(1)),
          defectRatePct: totalUnitsSupplied > 0 ? Number(((defectiveUnits / totalUnitsSupplied) * 100).toFixed(2)) : 0,
          avgLeadTimeDays: Number(((v.avgLeadTimeDays * v.totalDeliveries + actualLeadDays) / totalDeliveries).toFixed(1)),
          lastDeliveryAt: now,
          updatedAt: now,
        };
      });
    }

    const grn: GoodsReceiptNote = {
      id: `grn-${Date.now()}`,
      companyId: po.companyId,
      grnCode,
      poId: po.id,
      poCode: po.poCode,
      designJobCode: po.designJobCode || null,
      vendorId: po.vendorId,
      vendorName: po.vendorName,
      challanNo,
      heatBatchNumber,
      receivedDate,
      receivedById: viewer.id,
      receivedByName: viewer.nameEn,
      onTimeDelivery,
      lines: grnLines,
      totalAcceptedQty,
      totalRejectedQty,
      totalAcceptedValueBdt,
      linkedComponentIds,
      linkedQcInspectionIds,
      notes: String(body.notes || '').trim(),
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    const allReceived = updatedPoItems.every((i) => i.receivedQty >= i.orderedQty);
    const updatedPo: PurchaseOrder = {
      ...po,
      items: updatedPoItems,
      status: allReceived ? 'received' : 'partially_received',
      updatedAt: now,
    };

    db.rackComponents = components;
    db.qrScanEvents = scanEvents.slice(0, 300);
    db.qualityInspections = qcList;
    db.goodsReceipts = [grn, ...grns];
    db.purchaseOrders = pos.map((p) => (p.id === po.id ? updatedPo : p));

    if (allReceived && po.prId) {
      db.purchaseRequisitions = (db.purchaseRequisitions || []).map((p) =>
        p.id === po.prId ? { ...p, status: 'received', updatedAt: now } : p
      );
    }

    notifyRoles(
      db,
      ['DEPT_HEAD', 'SECTION_LEAD', 'MD'],
      `GRN Logged & Incoming QC Queued: ${grn.grnCode}`,
      `${po.vendorName} delivered ${totalAcceptedQty} accepted unit(s) for ${po.poCode}. Store stock updated & ${qcRec.inspectionNo} created.`
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'GoodsReceiptNote',
      entityId: grn.id,
      summary: `Logged ${grn.grnCode} for ${po.poCode}: +${totalAcceptedQty} accepted, ${totalRejectedQty} rejected — auto-synced store & created ${qcRec.inspectionNo}`,
      newValue: { challanNo, heatBatchNumber, onTimeDelivery, qcInspectionNo: qcRec.inspectionNo },
    });
    saveDb(db);
    res.json({ grn, po: updatedPo, qcInspection: qcRec, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Record Vendor Invoice & Payment with 3-Way Match reconciliation
  app.post('/api/procurement/pos/:id/invoices', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (!canManageProcurement(viewer)) {
      res.status(403).json({ error: 'Finance or Procurement access required to record vendor invoices.' });
      return;
    }
    const pos = db.purchaseOrders || [];
    const po = pos.find((p) => p.id === req.params.id);
    if (!po) {
      res.status(404).json({ error: 'Purchase Order not found.' });
      return;
    }
    const body = req.body as {
      id?: string;
      invoiceNo?: string;
      invoiceDate?: string;
      dueDate?: string;
      invoiceAmountBdt?: number;
      paidAmountBdt?: number;
      paymentReference?: string;
      notes?: string;
    };

    const invoiceNo = String(body.invoiceNo || '').trim().toUpperCase();
    const invoiceAmountBdt = Math.round(Number(body.invoiceAmountBdt) || 0);
    if (!invoiceNo || invoiceAmountBdt <= 0) {
      res.status(400).json({ error: 'Valid vendor invoice number and positive invoice amount are required.' });
      return;
    }
    const paidAmountBdt = Math.min(invoiceAmountBdt, Math.max(0, Math.round(Number(body.paidAmountBdt) || 0)));
    const paymentStatus: VendorInvoiceRecord['paymentStatus'] =
      paidAmountBdt >= invoiceAmountBdt ? 'paid' : paidAmountBdt > 0 ? 'partial' : 'unpaid';
    const now = new Date().toISOString();

    const list = db.vendorInvoices || [];
    const existing = body.id ? list.find((i) => i.id === body.id) : undefined;
    const saved: VendorInvoiceRecord = existing
      ? {
          ...existing,
          invoiceNo,
          invoiceAmountBdt,
          paidAmountBdt,
          paymentStatus,
          paymentReference: body.paymentReference || existing.paymentReference || null,
          paidAt: paymentStatus === 'paid' ? existing.paidAt || now : existing.paidAt || null,
          notes: String(body.notes ?? existing.notes).trim(),
          updatedAt: now,
        }
      : {
          id: `vinv-${Date.now()}`,
          companyId: po.companyId,
          invoiceNo,
          poId: po.id,
          poCode: po.poCode,
          vendorId: po.vendorId,
          vendorName: po.vendorName,
          invoiceDate: body.invoiceDate || now.slice(0, 10),
          dueDate:
            body.dueDate ||
            new Date(Date.now() + Math.max(0, po.creditDays) * 86400 * 1000).toISOString().slice(0, 10),
          invoiceAmountBdt,
          paidAmountBdt,
          paymentStatus,
          paymentReference: body.paymentReference || null,
          paidAt: paymentStatus === 'paid' ? now : null,
          recordedById: viewer.id,
          recordedByName: viewer.nameEn,
          notes: String(body.notes || '').trim(),
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    db.vendorInvoices = existing ? list.map((i) => (i.id === existing.id ? saved : i)) : [saved, ...list];
    const match = evaluateThreeWayMatch(po, db.goodsReceipts || [], db.vendorInvoices);

    // Auto-post idempotent expense entry to Finance ledger whenever payment > 0
    if (paidAmountBdt > 0) {
      const finEntries = Array.isArray(db.financeEntries) ? db.financeEntries : [];
      const refNo = `PROC-${po.poCode}-${saved.invoiceNo}`;
      const existingFin = finEntries.find(
        (e) => (saved.linkedFinanceEntryId && e.id === saved.linkedFinanceEntryId) || e.referenceNo === refNo
      );
      const vatPortion = Math.round(paidAmountBdt - paidAmountBdt / (1 + (po.vatPct || 0) / 100));
      if (existingFin) {
        const updatedFin: FinanceEntry = {
          ...existingFin,
          amount: paidAmountBdt,
          amountBdt: paidAmountBdt,
          vatBdt: vatPortion,
          status: paymentStatus === 'paid' ? 'settled' : 'posted',
          settledAt: paymentStatus === 'paid' ? now : existingFin.settledAt,
          description: `Vendor payment for ${po.poCode} / Invoice ${saved.invoiceNo} (${po.vendorName}) — Ref: ${saved.paymentReference || 'N/A'}`,
          updatedAt: now,
        };
        db.financeEntries = finEntries.map((e) => (e.id === existingFin.id ? updatedFin : e));
        saved.linkedFinanceEntryId = existingFin.id;
      } else {
        const finId = `fin-proc-${Date.now()}`;
        const finNo = nextCode('EXP', finEntries.map((e) => e.entryNumber), db);
        const newFin: FinanceEntry = {
          id: finId,
          entryNumber: finNo,
          companyId: po.companyId || 'comp-rack',
          type: 'bill_ap',
          counterpartyName: po.vendorName,
          category: 'Raw Material Procurement',
          referenceNo: refNo,
          description: `Auto-posted from Procurement: ${po.poCode} / Invoice ${saved.invoiceNo}${po.designJobCode ? ` (${po.designJobCode})` : ''} — ${saved.paymentReference || paymentStatus}`,
          amount: paidAmountBdt,
          currency: 'BDT',
          amountBdt: paidAmountBdt,
          vatBdt: vatPortion,
          status: paymentStatus === 'paid' ? 'settled' : 'posted',
          dueDate: saved.dueDate,
          settledAt: paymentStatus === 'paid' ? now : null,
          approvalStatus: po.mdDecisionBy ? 'md_approved' : 'not_required',
          approvedByName: po.mdDecisionBy || null,
          approvedAt: po.mdDecisionAt || null,
          createdById: viewer.id,
          createdByName: viewer.nameEn,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
        db.financeEntries = [newFin, ...finEntries];
        saved.linkedFinanceEntryId = finId;
      }
      db.vendorInvoices = db.vendorInvoices.map((i) => (i.id === saved.id ? saved : i));
    }

    if (match.status === 'matched' && paymentStatus === 'paid') {
      db.purchaseOrders = pos.map((p) => (p.id === po.id ? { ...p, status: 'closed', updatedAt: now } : p));
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'VendorInvoiceRecord',
      entityId: saved.id,
      summary: `Recorded vendor invoice ${invoiceNo} (৳${invoiceAmountBdt.toLocaleString('en-US')}) for ${po.poCode} — 3-Way Match: ${match.status}${paidAmountBdt > 0 ? ' · Finance Ledger synced' : ''}`,
      newValue: { paymentStatus, paidAmountBdt, matchStatus: match.status, varianceBdt: match.varianceBdt, linkedFinanceEntryId: saved.linkedFinanceEntryId },
    });
    saveDb(db);
    res.json({ invoice: saved, threeWayMatch: match, bootstrap: buildScopedBootstrap(viewer) });
  });
}
