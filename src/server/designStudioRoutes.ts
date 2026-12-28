import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, RequestHandler, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { appendAuditLog } from '../core/auditTrail';
import { ROLE_MATRIX } from '../core/rbac';
import {
  buildRackDesignPrompt,
  canViewInternalDesignCosting,
  computeDesignCosting,
  createDefaultCosting,
  createDefaultEngineeringChecklist,
  estimateRackBom,
  sanitizeDesignJobForViewer,
  toPublicDesignReviewPayload,
} from '../core/rackDesignStudio';
import type {
  Employee,
  ErpDatabaseState,
  ProductionWorkOrder,
  RackDesignBomItem,
  RackDesignChecklistItem,
  RackDesignCosting,
  RackDesignDraftVersion,
  RackDesignJob,
  RackDesignMasterFile,
  RackDesignRevisionCategory,
  RackDesignSpecs,
} from '../core/types';
import {
  DESIGN_PREVIEW_DIR,
  DESIGN_VAULT_DIR,
  renderDimensionalBlueprintPng,
  resolveSafeDesignPath,
  saveDesignDraftPair,
  saveVaultMasterFile,
} from './designImageProcessor';

interface AuthedReq extends Request {
  viewer?: Employee;
}

export interface DesignStudioRouteDeps {
  app: Express;
  db: ErpDatabaseState;
  saveDb: (state: ErpDatabaseState) => void;
  authMiddleware: RequestHandler;
  buildScopedBootstrap: (viewer: Employee) => unknown;
  checkRateLimit: (key: string, maxPerMin: number) => boolean;
}

const DEFAULT_SPECS: RackDesignSpecs = {
  systemType: 'Selective Pallet',
  warehouseLengthMm: 36000,
  warehouseWidthMm: 22000,
  clearHeightMm: 6000,
  aisleWidthMm: 3200,
  bays: 4,
  rows: 2,
  levels: 4,
  bayWidthMm: 2700,
  rackDepthMm: 1100,
  loadPerLevelKg: 2000,
  steelGrade: 'S235JR',
  finishColor: 'Signal Blue uprights (RAL 5005) & Safety Orange beams (RAL 2004)',
  deckingType: 'Wire Mesh',
  safetyAccessories: ['Column Upright Protectors', 'Back-to-Back Row Spacers', 'Load Capacity Notice Plaques'],
  siteConstraints: '',
};

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_DRAFT_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_MASTER_FILE_BYTES = 12 * 1024 * 1024;
const AI_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';

function generateReviewToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function nextJobCode(jobs: RackDesignJob[]): string {
  const year = new Date().getFullYear();
  const maxNum = jobs.reduce((max, j) => {
    const m = String(j.jobCode || '').match(/(\d+)$/);
    return Math.max(max, m ? Number(m[1]) : 0);
  }, 100);
  return `RD-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

function safeTokenMatch(stored: string | null | undefined, provided: string): boolean {
  if (!stored || !provided) return false;
  const a = Buffer.from(stored, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function findJobByToken(db: ErpDatabaseState, rawToken: string): RackDesignJob | null {
  const token = String(rawToken || '').trim();
  if (!token || token.length < 16) return null;
  const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
  for (const job of jobs) {
    if (safeTokenMatch(job.clientReviewToken, token)) {
      if (job.clientReviewTokenExpiresAt) {
        const exp = new Date(job.clientReviewTokenExpiresAt).getTime();
        if (Number.isFinite(exp) && Date.now() > exp) {
          return null;
        }
      }
      return job;
    }
  }
  return null;
}

function parseDataUrl(
  rawDataUrl: string,
  maxBytes: number,
): { buffer: Buffer; mimeType: string } | { error: string } {
  const match = String(rawDataUrl || '').match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
  if (!match) {
    return { error: 'Invalid base64 data URL payload.' };
  }
  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    return { error: 'Uploaded file is empty.' };
  }
  if (buffer.length > maxBytes) {
    return { error: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).` };
  }
  return { buffer, mimeType };
}

function createNotifications(
  db: ErpDatabaseState,
  targetRoles: string[],
  title: string,
  body: string,
  moduleRef = 'design-studio',
): void {
  const now = new Date().toISOString();
  const recipients = db.employees.filter((e) => targetRoles.includes(e.role));
  for (const emp of recipients.slice(0, 6)) {
    db.notifications.unshift({
      id: `notif-rd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientId: emp.id,
      titleEn: title,
      titleBn: title,
      bodyEn: body,
      bodyBn: body,
      category: 'approval',
      read: false,
      linkModule: 'design-studio',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });
  }
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
}

function updateJob(db: ErpDatabaseState, updated: RackDesignJob): void {
  const list = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
  db.rackDesignJobs = list.map((j) => (j.id === updated.id ? updated : j));
}

function releaseJobWorkOrders(
  db: ErpDatabaseState,
  job: RackDesignJob,
  actor: Employee,
): ProductionWorkOrder[] {
  const existingOrders = Array.isArray(db.productionOrders) ? db.productionOrders : [];
  const maxSuffix = existingOrders.reduce((max, o) => {
    const qrNum = Number(String(o.qrCodeId || '').match(/(\d+)$/)?.[1] || 0);
    const woNum = Number(String(o.workOrderNo || '').match(/(\d+)$/)?.[1] || 0);
    return Math.max(max, qrNum, woNum);
  }, 500);

  let seq = maxSuffix + 1;
  const bomToRelease =
    job.bomItems.length > 0
      ? job.bomItems
      : estimateRackBom(job.specs).items;

  const now = new Date().toISOString();
  const dueDate = new Date(Date.now() + Math.max(7, job.costing.deliveryDays || 28) * 86400 * 1000)
    .toISOString()
    .slice(0, 10);

  const createdOrders: ProductionWorkOrder[] = [];

  for (const item of bomToRelease) {
    while (
      existingOrders.some((o) => o.qrCodeId.toUpperCase() === `QR-PR-${seq}`) ||
      createdOrders.some((o) => o.qrCodeId.toUpperCase() === `QR-PR-${seq}`)
    ) {
      seq += 1;
    }
    const order: ProductionWorkOrder = {
      id: `wo-rd-${Date.now()}-${seq}`,
      companyId: job.companyId || actor.companyId || 'comp-rack',
      workOrderNo: `WO-${new Date().getFullYear()}-${seq}`,
      qrCodeId: `QR-PR-${seq}`,
      componentSku: item.sku,
      componentName: `${item.name} [${job.jobCode} · ${job.companyName}]`,
      quoteNumber: job.jobCode,
      targetQty: Math.max(1, Math.round(item.qty)),
      completedQty: 0,
      scrapQty: 0,
      stage: 'Queued',
      workCenter: item.workCenter || 'Line 1 · CNC Turret Punch',
      assignedLeadId: actor.id,
      dueDate,
      lastScannedAt: null,
      lastScannedBy: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    createdOrders.push(order);
    seq += 1;
  }

  db.productionOrders = [...createdOrders, ...existingOrders];

  // Auto-seed paired Quality Control inspection gates for the released job (idempotent per workOrderId + stage)
  const existingQc = Array.isArray(db.qualityInspections) ? db.qualityInspections : [];
  const createdQc: Array<import('../core/types').QualityInspectionRecord> = [];
  const primaryOrder = createdOrders[0];
  if (primaryOrder) {
    const beamOrder =
      createdOrders.find((o) => /beam/i.test(o.componentName) || /BM/i.test(o.componentSku)) || primaryOrder;
    let qcSeq = existingQc.reduce((max, rec) => {
      const m = String(rec.inspectionNo || '').match(/(\d+)$/);
      return Math.max(max, m ? Number(m[1]) : 0);
    }, existingQc.length);

    const gatesToSeed: Array<{
      order: ProductionWorkOrder;
      stage: import('../core/types').QcInspectionStage;
      loadTestedKg: number | null;
      summary: string;
    }> = [
      {
        order: primaryOrder,
        stage: 'Powder Coating DFT',
        loadTestedKg: null,
        summary: `Auto-generated from ${job.jobCode} (${job.drawingRevision || 'GA-R1'}) release. Target DFT 60–80 µm.`,
      },
      {
        order: beamOrder,
        stage: 'Load & Deflection Test',
        loadTestedKg: Math.max(100, Math.round(job.specs.loadPerLevelKg || 1500)),
        summary: `Auto-generated from ${job.jobCode}. Verify deflection <= L/200 under ${job.specs.loadPerLevelKg} kg/level UDL.`,
      },
    ];

    for (const gate of gatesToSeed) {
      const alreadyExists = existingQc.some(
        (rec) => rec.workOrderId === gate.order.id && rec.stage === gate.stage
      );
      if (alreadyExists) continue;
      qcSeq += 1;
      createdQc.push({
        id: `qc-rd-${Date.now()}-${qcSeq}`,
        inspectionNo: `QC-${new Date().getFullYear()}-${String(qcSeq).padStart(3, '0')}`,
        companyId: job.companyId || actor.companyId || 'comp-rack',
        workOrderId: gate.order.id,
        workOrderNo: gate.order.workOrderNo,
        complaintId: null,
        componentSku: gate.order.componentSku,
        batchNo: `RD-${job.jobCode}`,
        stage: gate.stage,
        coatingMicronAvg: null,
        deflectionMm: null,
        loadTestedKg: gate.loadTestedKg,
        result: 'conditional',
        inspectorId: actor.id,
        inspectorName: 'Pending QC Assignment',
        ncrSummary: '',
        capaAction: gate.summary,
        attachmentDataUrl: null,
        attachmentName: null,
        publishSummaryToWeb: false,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
    }

    if (createdQc.length > 0) {
      db.qualityInspections = [...createdQc, ...existingQc];
    }
  }

  createNotifications(
    db,
    ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD'],
    `Factory QR & QC Released: ${job.jobCode}`,
    `${createdOrders.length} QR work orders and ${createdQc.length} QC inspection gate(s) queued for ${job.companyName}.`,
    'production'
  );

  return createdOrders;
}

export function registerDesignStudioRoutes(deps: DesignStudioRouteDeps): void {
  const { app, db, saveDb, authMiddleware, buildScopedBootstrap, checkRateLimit } = deps;

  if (!Array.isArray(db.rackDesignJobs)) {
    db.rackDesignJobs = [];
  }

  // List jobs (auth only, server-masked internal costing)
  app.get('/api/design-studio/jobs', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    const raw = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    res.json({ jobs: raw.map((j) => sanitizeDesignJobForViewer(j, viewer)) });
  });

  // Create new design job (manual or CRM Lead import)
  app.post('/api/design-studio/jobs', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot create design jobs.' });
      return;
    }

    const body = req.body as {
      sourceLeadId?: string;
      clientName?: string;
      companyName?: string;
      clientEmail?: string;
      clientPhone?: string;
      projectTitle?: string;
      siteLocation?: string;
      priority?: 'normal' | 'high' | 'urgent';
      dueDate?: string;
      designPrompt?: string;
      specs?: Partial<RackDesignSpecs>;
    };

    const clientName = String(body.clientName || '').trim();
    const companyName = String(body.companyName || clientName).trim();
    const projectTitle = String(body.projectTitle || '').trim();

    if (!clientName || !projectTitle) {
      res.status(400).json({ error: 'Client name and project title are required.' });
      return;
    }

    const mergedSpecs: RackDesignSpecs = {
      ...DEFAULT_SPECS,
      ...(body.specs || {}),
      safetyAccessories: Array.isArray(body.specs?.safetyAccessories)
        ? body.specs!.safetyAccessories.map((s) => String(s).trim()).filter(Boolean)
        : [...DEFAULT_SPECS.safetyAccessories],
    };

    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const now = new Date().toISOString();
    const bomEst = estimateRackBom(mergedSpecs);

    const job: RackDesignJob = {
      id: `rd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: viewer.companyId || 'comp-rack',
      jobCode: nextJobCode(jobs),
      sourceLeadId: body.sourceLeadId || null,
      sourceType: body.sourceLeadId ? 'crm_lead' : 'manual_marketing',
      clientName,
      companyName,
      clientEmail: String(body.clientEmail || '').trim(),
      clientPhone: String(body.clientPhone || '').trim(),
      projectTitle,
      siteLocation: String(body.siteLocation || '').trim(),
      priority: body.priority === 'urgent' || body.priority === 'high' ? body.priority : 'normal',
      status: 'intake',
      specs: mergedSpecs,
      designPrompt: String(body.designPrompt || '').trim(),
      draftVersions: [],
      activeDraftVersion: 0,
      feedbackLog: [],
      clientReviewToken: null,
      clientReviewTokenExpiresAt: null,
      clientApprovedAt: null,
      clientApprovedByName: null,
      clientApprovedVersion: null,
      masterFiles: [],
      engineeringChecklist: createDefaultEngineeringChecklist(),
      bomItems: bomEst.items,
      costing: createDefaultCosting(mergedSpecs),
      mdDecisionBy: null,
      mdDecisionAt: null,
      mdDecisionNote: null,
      mdOverrideDiscountPct: null,
      releasedAt: null,
      releasedBy: null,
      linkedWorkOrderIds: [],
      linkedWorkOrderNos: [],
      assignedMarketingId: viewer.id,
      assignedMarketingName: viewer.nameEn,
      dueDate: body.dueDate || new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
      revisionCount: 0,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    db.rackDesignJobs = [job, ...jobs];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'RackDesignJob',
      entityId: job.id,
      summary: `Created rack design job ${job.jobCode} for ${job.companyName}`,
      newValue: { jobCode: job.jobCode, projectTitle: job.projectTitle, sourceType: job.sourceType },
    });
    saveDb(db);
    res.status(201).json({ job, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Update specs / brief
  app.post('/api/design-studio/jobs/:id/update-specs', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot modify design specifications.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    const body = req.body as {
      projectTitle?: string;
      siteLocation?: string;
      priority?: 'normal' | 'high' | 'urgent';
      dueDate?: string;
      designPrompt?: string;
      specs?: Partial<RackDesignSpecs>;
    };

    const nextSpecs: RackDesignSpecs = {
      ...job.specs,
      ...(body.specs || {}),
      safetyAccessories: Array.isArray(body.specs?.safetyAccessories)
        ? body.specs!.safetyAccessories.map((s) => String(s).trim()).filter(Boolean)
        : job.specs.safetyAccessories,
    };

    const updated: RackDesignJob = {
      ...job,
      projectTitle: body.projectTitle?.trim() || job.projectTitle,
      siteLocation: body.siteLocation !== undefined ? String(body.siteLocation).trim() : job.siteLocation,
      priority: body.priority || job.priority,
      dueDate: body.dueDate || job.dueDate,
      designPrompt: body.designPrompt !== undefined ? String(body.designPrompt).trim() : job.designPrompt,
      specs: nextSpecs,
      updatedAt: new Date().toISOString(),
    };
    updateJob(db, updated);
    saveDb(db);
    res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Generate Watermarked AI Draft Preview using Gemini Interactions API (gemini-3.1-flash-lite-image)
  app.post('/api/design-studio/jobs/:id/generate-ai-draft', authMiddleware, async (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot generate AI drafts.' });
      return;
    }
    if (!checkRateLimit(`design-ai:${viewer.id}`, 12)) {
      res.status(429).json({ error: 'AI image generation rate limit reached (12/min). Please wait briefly.' });
      return;
    }

    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Select a paid Gemini API key in Settings > Secrets to generate AI rack concept drafts.',
      });
      return;
    }

    const body = req.body as {
      customPrompt?: string;
      revisionFeedback?: string;
      aspectRatio?: '16:9' | '4:3' | '1:1' | '3:2';
      usePreviousImage?: boolean;
    };

    const nextVersion = job.draftVersions.length + 1;
    const latestFeedback =
      body.revisionFeedback?.trim() ||
      [...job.feedbackLog]
        .reverse()
        .find((f) => f.decision === 'revision_requested')?.message ||
      '';

    const promptText = body.customPrompt?.trim()
      ? `${buildRackDesignPrompt(job, latestFeedback)} Additional direction: ${body.customPrompt.trim()}`
      : buildRackDesignPrompt(job, latestFeedback);

    const aspectRatio =
      body.aspectRatio === '4:3' || body.aspectRatio === '1:1' || body.aspectRatio === '3:2'
        ? body.aspectRatio
        : '16:9';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const prevDraft =
        body.usePreviousImage !== false && job.draftVersions.length > 0
          ? job.draftVersions[job.draftVersions.length - 1]
          : null;

      let prevBuffer: Buffer | null = null;
      if (prevDraft) {
        const cleanPath = resolveSafeDesignPath(DESIGN_VAULT_DIR, job.id, prevDraft.cleanFilename);
        if (cleanPath && fs.existsSync(cleanPath)) {
          prevBuffer = fs.readFileSync(cleanPath);
        }
      }

      const interaction = await ai.interactions.create({
        model: AI_IMAGE_MODEL,
        input: prevBuffer
          ? [
              {
                type: 'image',
                data: prevBuffer.toString('base64'),
                mime_type: 'image/png',
              },
              {
                type: 'text',
                text: promptText,
              },
            ]
          : promptText,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        },
        store: false,
      });

      let imgData = interaction.output_image?.data || '';
      if (!imgData && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content) {
              if (block.type === 'image' && block.data) {
                imgData = block.data;
                break;
              }
            }
          }
          if (imgData) break;
        }
      }

      if (!imgData) {
        res.status(502).json({
          error: `AI model did not return an image (status: ${interaction.status || 'unknown'}). Please refine your prompt and try again.`,
        });
        return;
      }

      const rawBuffer = Buffer.from(imgData, 'base64');
      const saved = await saveDesignDraftPair({
        jobId: job.id,
        jobCode: job.jobCode,
        version: nextVersion,
        cleanBuffer: rawBuffer,
        companyName: job.companyName,
      });

      const now = new Date().toISOString();
      const draft: RackDesignDraftVersion = {
        version: nextVersion,
        source: 'gemini_ai',
        promptUsed: promptText.slice(0, 1400),
        revisionContext: latestFeedback || undefined,
        watermarkedFilename: saved.watermarkedFilename,
        cleanFilename: saved.cleanFilename,
        mimeType: saved.mimeType,
        watermarkLabel: saved.watermarkLabel,
        createdBy: viewer.nameEn,
        createdByRole: viewer.role,
        createdAt: now,
        modelName: AI_IMAGE_MODEL,
      };

      const updated: RackDesignJob = {
        ...job,
        status: 'ai_drafting',
        draftVersions: [...job.draftVersions, draft],
        activeDraftVersion: nextVersion,
        revisionCount: nextVersion > 1 ? job.revisionCount + 1 : job.revisionCount,
        updatedAt: now,
      };

      updateJob(db, updated);
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'UPDATE',
        entityType: 'RackDesignJob',
        entityId: job.id,
        summary: `Generated watermarked AI draft v${nextVersion} (${AI_IMAGE_MODEL}) for ${job.jobCode}`,
        newValue: { version: nextVersion, source: 'gemini_ai', model: AI_IMAGE_MODEL },
      });
      saveDb(db);
      res.json({ job: updated, modelUsed: AI_IMAGE_MODEL, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err) {
      const msg = (err as Error)?.message || 'AI generation request failed.';
      const status = /429|RESOURCE_EXHAUSTED|quota/i.test(msg)
        ? 429
        : /403|PERMISSION_DENIED|API_KEY/i.test(msg)
          ? 403
          : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Generate dimensional vector elevation blueprint (clearly separate from AI concept render)
  app.post('/api/design-studio/jobs/:id/generate-blueprint', authMiddleware, async (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot generate blueprints.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    try {
      const nextVersion = job.draftVersions.length + 1;
      const body = req.body as { revisionContext?: string };
      const pngBuffer = await renderDimensionalBlueprintPng({
        jobCode: job.jobCode,
        projectTitle: job.projectTitle,
        companyName: job.companyName,
        specs: job.specs,
        version: nextVersion,
      });

      const saved = await saveDesignDraftPair({
        jobId: job.id,
        jobCode: job.jobCode,
        version: nextVersion,
        cleanBuffer: pngBuffer,
        companyName: job.companyName,
      });

      const now = new Date().toISOString();
      const draft: RackDesignDraftVersion = {
        version: nextVersion,
        source: 'blueprint_svg',
        promptUsed: `Dimensional front elevation concept (${job.specs.bays} bays × ${job.specs.bayWidthMm} mm, ${job.specs.levels} levels, ${job.specs.clearHeightMm} mm height)`,
        revisionContext: body.revisionContext?.trim() || undefined,
        watermarkedFilename: saved.watermarkedFilename,
        cleanFilename: saved.cleanFilename,
        mimeType: saved.mimeType,
        watermarkLabel: saved.watermarkLabel,
        createdBy: viewer.nameEn,
        createdByRole: viewer.role,
        createdAt: now,
      };

      const updated: RackDesignJob = {
        ...job,
        status: job.status === 'intake' ? 'ai_drafting' : job.status,
        draftVersions: [...job.draftVersions, draft],
        activeDraftVersion: nextVersion,
        revisionCount: nextVersion > 1 ? job.revisionCount + 1 : job.revisionCount,
        updatedAt: now,
      };

      updateJob(db, updated);
      saveDb(db);
      res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err) {
      res.status(500).json({ error: `Blueprint rendering failed: ${(err as Error).message}` });
    }
  });

  // Upload custom draft image (auto-watermarked server-side)
  app.post('/api/design-studio/jobs/:id/upload-draft', authMiddleware, async (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot upload draft images.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    const { dataUrl, revisionContext } = req.body as { dataUrl?: string; revisionContext?: string };
    const parsed = parseDataUrl(dataUrl || '', MAX_DRAFT_UPLOAD_BYTES);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    if (!ALLOWED_IMAGE_MIMES.has(parsed.mimeType)) {
      res.status(400).json({ error: 'Only PNG, JPEG, or WebP draft images are allowed.' });
      return;
    }
    try {
      const nextVersion = job.draftVersions.length + 1;
      const saved = await saveDesignDraftPair({
        jobId: job.id,
        jobCode: job.jobCode,
        version: nextVersion,
        cleanBuffer: parsed.buffer,
        companyName: job.companyName,
      });
      const now = new Date().toISOString();
      const draft: RackDesignDraftVersion = {
        version: nextVersion,
        source: 'manual_upload',
        promptUsed: 'Manual concept image uploaded and auto-watermarked server-side',
        revisionContext: revisionContext?.trim() || undefined,
        watermarkedFilename: saved.watermarkedFilename,
        cleanFilename: saved.cleanFilename,
        mimeType: saved.mimeType,
        watermarkLabel: saved.watermarkLabel,
        createdBy: viewer.nameEn,
        createdByRole: viewer.role,
        createdAt: now,
      };
      const updated: RackDesignJob = {
        ...job,
        status: 'ai_drafting',
        draftVersions: [...job.draftVersions, draft],
        activeDraftVersion: nextVersion,
        revisionCount: nextVersion > 1 ? job.revisionCount + 1 : job.revisionCount,
        updatedAt: now,
      };
      updateJob(db, updated);
      saveDb(db);
      res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err) {
      res.status(500).json({ error: `Image processing failed: ${(err as Error).message}` });
    }
  });

  // Send watermarked draft to Client Review Link
  app.post('/api/design-studio/jobs/:id/send-to-client', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot dispatch client previews.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    if (job.draftVersions.length === 0) {
      res.status(400).json({ error: 'Generate or upload at least one watermarked draft preview before sharing with the client.' });
      return;
    }

    const body = req.body as { expiresInDays?: number; note?: string };
    const days = Math.min(60, Math.max(1, Number(body.expiresInDays || 14)));
    const token = job.clientReviewToken || generateReviewToken();
    const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
    const now = new Date().toISOString();

    const feedbackLog = body.note?.trim()
      ? [
          ...job.feedbackLog,
          {
            id: `fb-${Date.now()}`,
            version: job.activeDraftVersion,
            actor: 'marketing' as const,
            actorName: viewer.nameEn,
            decision: 'internal_note' as const,
            message: `Shared draft v${job.activeDraftVersion} with client: ${body.note.trim()}`,
            createdAt: now,
          },
        ]
      : job.feedbackLog;

    const updated: RackDesignJob = {
      ...job,
      status: 'awaiting_client_review',
      clientReviewToken: token,
      clientReviewTokenExpiresAt: expiresAt,
      feedbackLog,
      updatedAt: now,
    };

    updateJob(db, updated);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'RackDesignJob',
      entityId: job.id,
      summary: `Shared watermarked draft v${job.activeDraftVersion} of ${job.jobCode} to Client Review Portal`,
      newValue: { status: updated.status, expiresAt },
    });
    saveDb(db);
    res.json({
      job: updated,
      reviewUrl: `/design-review/${encodeURIComponent(token)}`,
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  // Rotate / revoke client review token
  app.post('/api/design-studio/jobs/:id/rotate-token', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot rotate client links.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    const days = Math.min(60, Math.max(1, Number((req.body as { expiresInDays?: number }).expiresInDays || 14)));
    const newToken = generateReviewToken();
    const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
    const updated: RackDesignJob = {
      ...job,
      clientReviewToken: newToken,
      clientReviewTokenExpiresAt: expiresAt,
      updatedAt: new Date().toISOString(),
    };
    updateJob(db, updated);
    saveDb(db);
    res.json({
      job: updated,
      reviewUrl: `/design-review/${encodeURIComponent(newToken)}`,
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  // Design Team: Upload private Master CAD / 3D / GA file (vault-only)
  app.post('/api/design-studio/jobs/:id/master-files', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot upload master CAD files.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    if (!job.clientApprovedAt) {
      res.status(400).json({
        error: 'Client must approve the watermarked AI draft preview before Design Team final CAD uploads.',
      });
      return;
    }

    const body = req.body as {
      originalName?: string;
      fileType?: RackDesignMasterFile['fileType'];
      revisionLabel?: string;
      notes?: string;
      dataUrl?: string;
    };
    const parsed = parseDataUrl(body.dataUrl || '', MAX_MASTER_FILE_BYTES);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const saved = saveVaultMasterFile({
      jobId: job.id,
      originalName: String(body.originalName || 'drawing.pdf').trim(),
      buffer: parsed.buffer,
    });
    const now = new Date().toISOString();
    const record: RackDesignMasterFile = {
      id: `mf-${Date.now()}`,
      filename: saved.filename,
      originalName: String(body.originalName || 'drawing.pdf').trim(),
      fileType: body.fileType || 'PDF_GA',
      revisionLabel: String(body.revisionLabel || 'GA-R1').trim(),
      sizeBytes: saved.sizeBytes,
      uploadedBy: viewer.nameEn,
      uploadedAt: now,
      notes: body.notes?.trim() || undefined,
    };

    const updated: RackDesignJob = {
      ...job,
      status: 'final_design',
      masterFiles: [record, ...job.masterFiles],
      assignedDesignerId: job.assignedDesignerId || viewer.id,
      assignedDesignerName: job.assignedDesignerName || viewer.nameEn,
      updatedAt: now,
    };
    updateJob(db, updated);
    saveDb(db);
    res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Design Team: Complete final engineering & pass to Costing
  app.post('/api/design-studio/jobs/:id/complete-engineering', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot sign off engineering.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    if (!job.clientApprovedAt) {
      res.status(400).json({ error: 'Client draft approval is required before completing final engineering.' });
      return;
    }

    const body = req.body as {
      drawingRevision?: string;
      safetyFactor?: number;
      verifiedSteelWeightKg?: number;
      engineeringNotes?: string;
      checklist?: RackDesignChecklistItem[];
    };

    const checklist = Array.isArray(body.checklist) ? body.checklist : job.engineeringChecklist;
    if (!checklist.every((c) => c.checked)) {
      res.status(400).json({ error: 'Please complete all structural engineering verification checklist items.' });
      return;
    }

    const weightKg = Math.max(100, Math.round(Number(body.verifiedSteelWeightKg || job.costing.steelWeightKg)));
    const sf = Math.max(1.0, Number(body.safetyFactor || 1.5));
    const now = new Date().toISOString();

    const updated: RackDesignJob = {
      ...job,
      status: 'costing',
      drawingRevision: String(body.drawingRevision || 'GA-R1').trim(),
      safetyFactor: Number(sf.toFixed(2)),
      verifiedSteelWeightKg: weightKg,
      engineeringNotes: String(body.engineeringNotes || '').trim(),
      engineeringChecklist: checklist.map((c) => ({
        ...c,
        checkedBy: c.checkedBy || viewer.nameEn,
        checkedAt: c.checkedAt || now,
      })),
      engineeringCompletedBy: viewer.nameEn,
      engineeringCompletedAt: now,
      assignedDesignerId: viewer.id,
      assignedDesignerName: viewer.nameEn,
      costing: {
        ...job.costing,
        steelWeightKg: weightKg,
      },
      feedbackLog: [
        ...job.feedbackLog,
        {
          id: `fb-eng-${Date.now()}`,
          version: job.activeDraftVersion,
          actor: 'design',
          actorName: viewer.nameEn,
          decision: 'internal_note',
          message: `Final CAD engineering completed (Rev ${body.drawingRevision || 'GA-R1'}, FoS ${sf.toFixed(2)}×, ${weightKg.toLocaleString()} kg). Routed to Costing & Discount.`,
          createdAt: now,
        },
      ],
      updatedAt: now,
    };

    updateJob(db, updated);
    createNotifications(
      db,
      ['MD', 'DIRECTOR', 'DEPT_HEAD'],
      `Costing Ready · ${job.jobCode}`,
      `Final engineering completed for ${job.companyName}. Ready for commercial costing & discount review.`,
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'APPROVE',
      entityType: 'RackDesignJob',
      entityId: job.id,
      summary: `Completed final engineering for ${job.jobCode} (${weightKg} kg, FoS ${sf.toFixed(2)})`,
      newValue: { status: updated.status, drawingRevision: updated.drawingRevision },
    });
    saveDb(db);
    res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Save Costing, BOM & Discount (and optionally submit to MD Final Approval)
  app.post('/api/design-studio/jobs/:id/costing', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot edit costing sheets.' });
      return;
    }
    if (!canViewInternalDesignCosting(viewer)) {
      res.status(403).json({ error: 'Only MD, Director, or authorized Finance/Accounts leads can edit internal costing sheets.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    const body = req.body as {
      costing?: RackDesignCosting;
      bomItems?: RackDesignBomItem[];
      submitForMdApproval?: boolean;
    };
    const now = new Date().toISOString();
    const nextCosting: RackDesignCosting = {
      ...job.costing,
      ...(body.costing || {}),
      updatedBy: viewer.nameEn,
      updatedAt: now,
    };
    const nextBom = Array.isArray(body.bomItems) ? body.bomItems : job.bomItems;

    const updated: RackDesignJob = {
      ...job,
      costing: nextCosting,
      bomItems: nextBom,
      status: body.submitForMdApproval ? 'pending_md_approval' : job.status === 'md_returned' ? 'costing' : job.status,
      updatedAt: now,
    };

    if (body.submitForMdApproval) {
      const fin = computeDesignCosting(nextCosting);
      updated.feedbackLog = [
        ...job.feedbackLog,
        {
          id: `fb-cost-${Date.now()}`,
          version: job.activeDraftVersion,
          actor: 'marketing',
          actorName: viewer.nameEn,
          decision: 'internal_note',
          message: `Submitted to MD Final Approval: Total BDT ${fin.grandTotalBdt.toLocaleString()}, Discount ${fin.effectiveDiscountPct.toFixed(2)}%, Margin ${fin.grossMarginPct.toFixed(1)}%.`,
          createdAt: now,
        },
      ];
      createNotifications(
        db,
        ['MD'],
        `MD Approval Needed · ${job.jobCode}`,
        `${job.companyName} — Net BDT ${fin.grandTotalBdt.toLocaleString()} (${fin.effectiveDiscountPct.toFixed(1)}% discount, ${fin.grossMarginPct.toFixed(1)}% margin).`,
      );
    }

    updateJob(db, updated);
    saveDb(db);
    res.json({ job: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // MD Final Approval Gate (strictly MD role)
  app.post('/api/design-studio/jobs/:id/md-decision', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD') {
      res.status(403).json({ error: 'Only the Managing Director (MD) can issue final design, discount, and factory release approval.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    const body = req.body as {
      decision?: 'approve' | 'return_costing' | 'return_design' | 'reject';
      note?: string;
      overrideDiscountPct?: number | null;
      autoReleaseToFactory?: boolean;
    };

    const now = new Date().toISOString();
    const override =
      typeof body.overrideDiscountPct === 'number' && !Number.isNaN(body.overrideDiscountPct)
        ? Math.min(40, Math.max(0, body.overrideDiscountPct))
        : null;

    let nextStatus: RackDesignJob['status'] = job.status;
    let feedbackDecision: 'md_approved' | 'sent_back' | 'rejected' = 'sent_back';
    let createdOrders: ProductionWorkOrder[] = [];

    if (body.decision === 'approve') {
      nextStatus = 'md_approved';
      feedbackDecision = 'md_approved';
    } else if (body.decision === 'return_costing') {
      nextStatus = 'md_returned';
    } else if (body.decision === 'return_design') {
      nextStatus = 'final_design';
    } else if (body.decision === 'reject') {
      nextStatus = 'rejected';
      feedbackDecision = 'rejected';
    } else {
      res.status(400).json({ error: 'Valid decision is required.' });
      return;
    }

    let updated: RackDesignJob = {
      ...job,
      status: nextStatus,
      mdOverrideDiscountPct: override !== null ? override : job.mdOverrideDiscountPct,
      mdDecisionBy: viewer.nameEn,
      mdDecisionAt: now,
      mdDecisionNote: String(body.note || '').trim() || null,
      feedbackLog: [
        ...job.feedbackLog,
        {
          id: `fb-md-${Date.now()}`,
          version: job.activeDraftVersion,
          actor: 'md',
          actorName: viewer.nameEn,
          decision: feedbackDecision,
          message:
            body.note?.trim() ||
            (body.decision === 'approve'
              ? `Approved by MD${override !== null ? ` with ${override}% discount override` : ''}.`
              : `Decision: ${body.decision}`),
          createdAt: now,
        },
      ],
      updatedAt: now,
    };

    if (body.decision === 'approve' && body.autoReleaseToFactory && job.linkedWorkOrderIds.length === 0) {
      createdOrders = releaseJobWorkOrders(db, updated, viewer);
      updated = {
        ...updated,
        status: 'released_to_factory',
        releasedAt: now,
        releasedBy: viewer.nameEn,
        linkedWorkOrderIds: createdOrders.map((o) => o.id),
        linkedWorkOrderNos: createdOrders.map((o) => o.workOrderNo),
      };
    }

    updateJob(db, updated);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: body.decision === 'approve' ? 'APPROVE' : body.decision === 'reject' ? 'REJECT' : 'RETURN',
      entityType: 'RackDesignJob',
      entityId: job.id,
      summary: `MD ${body.decision} on ${job.jobCode}${createdOrders.length > 0 ? ` — released ${createdOrders.length} factory work orders` : ''}`,
      newValue: { status: updated.status, overrideDiscountPct: updated.mdOverrideDiscountPct, workOrders: updated.linkedWorkOrderNos },
    });
    saveDb(db);
    res.json({ job: updated, createdOrders, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Explicit Release to Factory Work Orders (after MD approval)
  app.post('/api/design-studio/jobs/:id/release-to-factory', authMiddleware, (req: AuthedReq, res: Response) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot release work orders.' });
      return;
    }
    const jobs = Array.isArray(db.rackDesignJobs) ? db.rackDesignJobs : [];
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Design job not found.' });
      return;
    }
    if (job.status !== 'md_approved') {
      res.status(400).json({ error: 'MD Final Approval is strictly required before releasing to factory manufacturing.' });
      return;
    }
    if (job.linkedWorkOrderIds.length > 0) {
      res.status(409).json({ error: 'This job has already been released to the factory.' });
      return;
    }

    const now = new Date().toISOString();
    const createdOrders = releaseJobWorkOrders(db, job, viewer);
    const updated: RackDesignJob = {
      ...job,
      status: 'released_to_factory',
      releasedAt: now,
      releasedBy: viewer.nameEn,
      linkedWorkOrderIds: createdOrders.map((o) => o.id),
      linkedWorkOrderNos: createdOrders.map((o) => o.workOrderNo),
      updatedAt: now,
    };

    updateJob(db, updated);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'RackDesignJob',
      entityId: job.id,
      summary: `Released ${job.jobCode} to factory: ${createdOrders.map((o) => o.workOrderNo).join(', ')}`,
      newValue: { linkedWorkOrderNos: updated.linkedWorkOrderNos },
    });
    saveDb(db);
    res.json({ job: updated, createdOrders, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Serve watermarked draft preview (internal auth)
  app.get('/api/design-studio/preview/:jobId/:filename', authMiddleware, (req: AuthedReq, res: Response) => {
    const filePath = resolveSafeDesignPath(DESIGN_PREVIEW_DIR, req.params.jobId, req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Watermarked preview not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.type('image/png').sendFile(filePath);
  });

  // Serve private vault master CAD / clean unwatermarked image (STRICTLY auth-only, never public)
  app.get('/api/design-studio/vault/:jobId/:filename', authMiddleware, (req: AuthedReq, res: Response) => {
    const filePath = resolveSafeDesignPath(DESIGN_VAULT_DIR, req.params.jobId, req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Vault file not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
    res.sendFile(filePath);
  });

  // Public Client Portal: Fetch sanitized watermarked preview (NO costing, NO CAD master files)
  app.get('/api/public/design-review/:token', (req: Request, res: Response) => {
    const job = findJobByToken(db, req.params.token);
    if (!job) {
      res.status(404).json({ error: 'This client design review link is invalid or has expired.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ review: toPublicDesignReviewPayload(job) });
  });

  // Public Client Portal: Serve ONLY watermarked preview image for the exact token-matched job
  app.get('/api/design-studio/client-preview/:token/:filename', (req: Request, res: Response) => {
    const job = findJobByToken(db, req.params.token);
    if (!job) {
      res.status(404).json({ error: 'Invalid or expired review token.' });
      return;
    }
    const allowed = job.draftVersions.some((d) => d.watermarkedFilename === req.params.filename);
    if (!allowed) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const filePath = resolveSafeDesignPath(DESIGN_PREVIEW_DIR, job.id, req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Preview file not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=120');
    res.type('image/png').sendFile(filePath);
  });

  // Public Client Portal: Submit Revision Request OR Approve Draft Design
  app.post('/api/public/design-review/:token/respond', (req: Request, res: Response) => {
    const ip = req.ip || 'anon';
    if (!checkRateLimit(`client-review:${ip}`, 15)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a minute.' });
      return;
    }
    const job = findJobByToken(db, req.params.token);
    if (!job) {
      res.status(404).json({ error: 'This client design review link is invalid or has expired.' });
      return;
    }
    if (job.clientApprovedAt) {
      res.status(409).json({ error: 'This design draft has already been approved and forwarded to Engineering.' });
      return;
    }

    const body = req.body as {
      action?: 'request_revision' | 'approve_draft';
      clientName?: string;
      category?: RackDesignRevisionCategory;
      message?: string;
    };

    const clientName = String(body.clientName || job.clientName || 'Client').trim().slice(0, 80);
    const message = String(body.message || '').trim().slice(0, 1200);
    const now = new Date().toISOString();

    if (body.action === 'request_revision') {
      if (!message) {
        res.status(400).json({ error: 'Please describe the revisions you need before submitting.' });
        return;
      }
      const updated: RackDesignJob = {
        ...job,
        status: 'client_revision',
        feedbackLog: [
          ...job.feedbackLog,
          {
            id: `fb-cl-${Date.now()}`,
            version: job.activeDraftVersion,
            actor: 'client',
            actorName: clientName,
            decision: 'revision_requested',
            category: body.category || 'other',
            message,
            createdAt: now,
          },
        ],
        updatedAt: now,
      };
      updateJob(db, updated);
      createNotifications(
        db,
        ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD'],
        `Client Revision Requested · ${job.jobCode}`,
        `${clientName} (${job.companyName}) requested updates on draft v${job.activeDraftVersion}.`,
      );
      saveDb(db);
      res.json({ review: toPublicDesignReviewPayload(updated) });
      return;
    }

    if (body.action === 'approve_draft') {
      const updated: RackDesignJob = {
        ...job,
        status: 'client_approved',
        clientApprovedAt: now,
        clientApprovedByName: clientName,
        clientApprovedVersion: job.activeDraftVersion,
        feedbackLog: [
          ...job.feedbackLog,
          {
            id: `fb-cl-${Date.now()}`,
            version: job.activeDraftVersion,
            actor: 'client',
            actorName: clientName,
            decision: 'draft_approved',
            message: message || `Client approved watermarked AI draft v${job.activeDraftVersion} for final CAD engineering.`,
            createdAt: now,
          },
        ],
        updatedAt: now,
      };
      updateJob(db, updated);
      createNotifications(
        db,
        ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD'],
        `Client Approved Draft · ${job.jobCode}`,
        `${clientName} approved v${job.activeDraftVersion}. Unlocked for Design Team final CAD engineering.`,
      );
      saveDb(db);
      res.json({ review: toPublicDesignReviewPayload(updated) });
      return;
    }

    res.status(400).json({ error: 'Action must be request_revision or approve_draft.' });
  });
}
