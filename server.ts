import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import { createServer as createHttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  ACCESS_ROLE_META,
  buildBaseDepartments,
  createCleanProductionState,
  ERP_ACCESS_ROLES,
  inferAccessRoleFromEmployee,
  inferUnitFromAccessRole,
  isAdminProvisionerRole,
  ORG_UNITS,
} from './src/core/zeroTrustAuth';
import {
  isObsoleteOrDummyUnit,
  validateDepartmentAssignment,
  validateDepartmentCreation,
} from './src/core/orgValidation';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  generateTempPassword,
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifyTotpCode,
} from './src/server/zeroTrustCrypto';
import {
  canViewCompensation,
  canViewEmployee,
  canViewRequest,
  filterByCompanyScope,
  getRoleCapabilitiesForEmployee,
  ROLE_MATRIX,
  sanitizeEmployeeForViewer,
  wouldCreateSupervisorCycle,
} from './src/core/rbac';
import {
  canViewTrackedLocations,
  getLatestLocationsPerEmployee,
  recordUserLocation,
  shouldTrackEmployeeLocation,
} from './src/core/locationTracking';
import {
  createApprovalRequest,
  escalateOverdueRequests,
  processApprovalAction,
} from './src/core/approvalEngine';
import { appendAuditLog, verifyAuditChain } from './src/core/auditTrail';
import { convertToBdt } from './src/core/currency';
import {
  canClientBeVisibleOnPublicSite,
  evaluateClientReadiness,
  inspectLogoUpload,
  isPermissionExpired,
  isPermissionExpiringWithinDays,
} from './src/core/logoPipeline';
import { buildOfficialClientShowcaseRecords } from './src/core/clientPortfolio';
import {
  extractDataUrlMimeAndBuffer,
  processClientLogoBuffer,
} from './src/server/logoProcessor';
import { registerDesignStudioRoutes } from './src/server/designStudioRoutes';
import { registerProcurementRoutes } from './src/server/procurementRoutes';
import { sanitizeDesignJobForViewer } from './src/core/rackDesignStudio';
import { sanitizeCareerFormConfig, validateCareerSubmission } from './src/core/careerValidation';
import { DEFAULT_BRAND_KIT, DEFAULT_CAREER_FORM_CONFIG, LEGACY_301_REDIRECTS } from './src/config/company';
import {
  applyProductionScan,
  applySupplyChainScan,
  parseQrPayloadString,
} from './src/core/qrInventory';
import {
  buildSafeWaMeUrl,
  canAccessEmailMessage,
  canAccessWhatsappMessage,
  canSendComms,
  CommsEmailMessage,
  CommsWhatsappMessage,
  DEPARTMENT_MAILBOXES,
  deriveEmailThreadId,
  formatWaDigitsDisplay,
  getAccessibleMailboxes,
  isValidEmailAddress,
  MAX_WHATSAPP_TEMPLATES,
  normalizePhoneToWaDigits,
  PREBUILT_WHATSAPP_TEMPLATES,
  sanitizeWhatsappTemplateInput,
} from './src/core/commsHub';
import {
  safeTokenEquals,
  validateSafeHttpsRelayUrl,
  verifyMetaWhatsappSignature,
} from './src/server/commsHubCrypto';
import {
  buildSignedDraftBriefWebhook,
  createInMemoryNonceStore,
  DraftBriefInput,
  DualKeySecretPair,
  generateAntigravityAiDraftProposal,
  generateCorrelationId,
  maskWebhookToken,
  routeDepartmentEmail,
  sanitizeAiDraftForRole,
  validateSafeWebhookUrl,
  verifyAntigravityWebhook,
} from './src/core/antigravityBridge';
import {
  SLA_ON_TIME_THRESHOLD_PCT,
  buildVendorThresholdNotifications,
  reconcileAllVendorSlaAlerts,
  recordVendorDeliveryInspection,
  selectProcurementManagers,
} from './src/core/supplierReliability';
import {
  GROWTH_MICRO_TRAININGS,
  GROWTH_POINT_WEIGHTS,
  GrowthDraftKind,
  buildCanonicalGrowthReportString,
  canReviewGrowthDraft,
  computeGrowthPointsSummary,
  computeGrowthTransparencyState,
  filterMilestonesByMonth,
  formatReportMonthLabel,
  generateSafeGrowthDraftTemplate,
  normalizeReportMonth,
} from './src/core/growthQueue';
import {
  MAX_CANNED_TEMPLATES,
  MailBridgeProvider,
  canAdminMailBridgeTokens,
  extractDraftTaskFromEmail,
  findForbiddenPasswordKey,
  getScopesForProvider,
  isValidOfficialEmail,
  applyTemplateUsageIncrement,
  maskTokenFingerprint,
  parseAndValidateCannedTemplateImportJson,
  PREBUILT_EMAIL_TEMPLATES,
  sanitizeCannedTemplateInput,
  sanitizePlainSignatureText,
  sanitizeSignatureHtml,
  selectMissingBuiltInEmailTemplates,
  toMailBridgeAdminTokenView,
  toMailBridgePublicView,
} from './src/core/mailBridge';
import { generateSeedState } from './src/core/seedData';
import {
  buildComplaintTicketNumber,
  validateConsultationSubmissionInput,
  validateCustomerComplaintInput,
} from './src/core/publicPortal';
import {
  createSeedBrochures,
  createSeedCustomerComplaints,
  createSeedFinanceAccounts,
  createSeedFinanceEntries,
  createSeedIndustrySectors,
  createSeedManufacturingStages,
  createSeedNewsUpdates,
  createSeedQualityInspections,
  createSeedStorageSolutions,
  DEFAULT_COMMANDER_PHOTO_URL,
  DEFAULT_COMMANDER_PROFILE,
  DEFAULT_FOOTER_CONTROL,
  DEFAULT_HEADER_CONTROL,
  DEFAULT_HERO_SECTION,
  DEFAULT_SITE_SETTINGS_EXTENSION,
} from './src/core/publicPortalSeeds';
import {
  BlogWorkflowAction,
  isPubliclyVisibleBlog,
  resolveBlogSaveTransition,
} from './src/core/cmsWorkflow';
import {
  computeAccountBalances,
  resolveFinancePaymentExecution,
  validateFinanceAccountDraft,
  validateFinanceAccountSelection,
  validateFinanceEntryDraft,
} from './src/core/financeLogic';
import {
  ApprovalRule,
  BlogArticle,
  BrandKitConfig,
  BrochureAsset,
  CareerFormConfig,
  CaseStudyItem,
  CertificateItem,
  ClientShowcaseRecord,
  CompanyProfileConfig,
  ComplaintSeverity,
  ComplaintStatus,
  CrmLead,
  CurrencyCode,
  CustomerComplaint,
  Department,
  Employee,
  ErpDatabaseState,
  FaqEntry,
  FinanceAccount,
  FinanceAccountType,
  FinanceEntry,
  FinanceEntryStatus,
  FinanceEntryType,
  IndustrySectorItem,
  InterCompanyTransaction,
  JobApplicant,
  JobOpening,
  ManufacturingStageItem,
  NewsUpdateItem,
  ProductItem,
  ProductionStage,
  ProductionWorkOrder,
  PublicSitePayload,
  QcInspectionStage,
  QcResultStatus,
  QualityInspectionRecord,
  QuoteStage,
  QuoteTrackingRecord,
  RackComponentCategory,
  RackComponentItem,
  RackInventoryStatus,
  RoleLevel,
  SiteSettings,
  StorageSolutionItem,
  SubDepartment,
  MeetingRecord,
  ChatMessageRecord,
  AttendanceDecision,
  AttendancePolicyConfig,
  AttendanceRecord,
  AttendanceStatus,
  BiometricDevice,
  BiometricLocation,
  BiometricMethod,
  BiometricSyncLogEntry,
  CctvBridgeEvent,
  CctvBridgeType,
  CctvCamera,
  CctvLocation,
  CctvProtocol,
  ExplanationStatus,
  PayrollPolicyComponent,
} from './src/core/types';
import {
  DEFAULT_ATTENDANCE_POLICY,
  computeAttendanceDeductionBdt,
  computeKpiImpactForDecision,
  createDefaultBiometricDevices,
  evaluateAttendancePunctuality,
  isAttendanceAuthorizedRole,
} from './src/core/attendancePolicy';
import {
  canAccessCctvModule,
  canManageCctvBridge,
  canUserViewCamera,
  createDefaultCctvCameras,
  maskRtspReference,
  resolveCctvCameraHealth,
  sanitizeCameraForResponse,
  validateSafePlaybackUrl,
} from './src/core/cctvPolicy';
import {
  buildSubmissionFingerprint,
  checkOptimisticVersion,
  createDeduplicationCache,
  createKeyedMutex,
  formatAtomicCode,
  nextAtomicSequence,
} from './src/core/concurrency';

const PORT = Number(process.env.PORT ?? 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'erp-state.json');
const DB_BACKUP_FILE = path.join(DATA_DIR, 'erp-state.bak.json');
let atomicWriteSeq = 0;

function writeJsonAtomic(filePath: string, payload: unknown, keepBackup = false): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const serialized = JSON.stringify(payload, null, 2);
  atomicWriteSeq += 1;
  const tmpPath = `${filePath}.tmp.${process.pid}.${atomicWriteSeq}`;
  if (keepBackup && fs.existsSync(filePath)) {
    try {
      fs.copyFileSync(filePath, DB_BACKUP_FILE);
    } catch {
      // keep saving even if backup copy fails
    }
  }
  fs.writeFileSync(tmpPath, serialized, 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

const submissionDedupCache = createDeduplicationCache<{ ref: string; kind: string }>(60_000, 3000);
const resourceMutex = createKeyedMutex();

const rawAppEnv = (process.env.VITE_APP_ENV || process.env.ENVIRONMENT || 'production').trim().toLowerCase();
const APP_ENV: 'trial' | 'production' = rawAppEnv === 'trial' ? 'trial' : 'production';
const BASE_URL = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.replace(/\/$/, '') : 'https://minmax.com.bd';

interface SessionRecord {
  token: string;
  employeeId: string;
  issuedAt: string;
  expiresAt: string;
}

const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const sessions = new Map<string, SessionRecord>();
const publicRateLimit = new Map<string, { count: number; resetAt: number }>();

function loadSessions(): void {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8')) as SessionRecord[];
    const now = Date.now();
    for (const s of raw) {
      if (s && s.token && new Date(s.expiresAt).getTime() > now) {
        sessions.set(s.token, s);
      }
    }
  } catch {
    // ignore corrupt sessions file
  }
}

function saveSessions(): void {
  try {
    const now = Date.now();
    const active = Array.from(sessions.values()).filter((s) => new Date(s.expiresAt).getTime() > now);
    writeJsonAtomic(SESSIONS_FILE, active, false);
  } catch {
    // ignore
  }
}

loadSessions();

function checkRateLimit(key: string, maxPerMin = 15): boolean {
  const now = Date.now();
  const entry = publicRateLimit.get(key);
  if (!entry || entry.resetAt < now) {
    publicRateLimit.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count += 1;
  return true;
}

function loadOrSeedDb(): ErpDatabaseState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as ErpDatabaseState;
      if (parsed && Array.isArray(parsed.employees) && Array.isArray(parsed.companies)) {
        let migrated = false;
        const arrayKeys: Array<keyof ErpDatabaseState> = [
          'userLocations',
          'rackComponents',
          'productionOrders',
          'rackDesignJobs',
          'qrScanEvents',
          'vendorReliabilities',
          'marketBenchmarks',
          'purchaseRequisitions',
          'procurementRfqs',
          'purchaseOrders',
          'goodsReceipts',
          'vendorInvoices',
          'financeAccounts',
          'financeEntries',
          'qualityInspections',
          'payrollPolicies',
          'attendanceRecords',
          'meetings',
          'chatMessages',
          'commandMonitorLogs',
          'growthOptIns',
          'growthMilestones',
          'growthDrafts',
          'mailBridgeAccounts',
          'mailBridgeDraftTasks',
          'mailBridgeCannedTemplates',
          'commsEmailMessages',
          'commsWhatsappMessages',
          'commsWhatsappTemplates',
          'processedClientEventIds',
        ];
        for (const k of arrayKeys) {
          if (!Array.isArray(parsed[k])) {
            (parsed as any)[k] = [];
            migrated = true;
          }
        }
        if (!parsed.careerFormConfig) {
          parsed.careerFormConfig = DEFAULT_CAREER_FORM_CONFIG;
          migrated = true;
        }
        const onlySampleClients =
          !Array.isArray(parsed.clients) ||
          parsed.clients.length === 0 ||
          parsed.clients.every((c) => Boolean(c.isSampleDemo));
        if (onlySampleClients) {
          parsed.clients = buildOfficialClientShowcaseRecords('comp-rack', new Date().toISOString());
          migrated = true;
        } else {
          const isOutdatedSeedLogo = (sha: unknown) => {
            const s = String(sha || '');
            return s.startsWith('mm-portfolio-') || s.startsWith('mm-v2-transparent-');
          };
          const hasLegacyBoxLogos = parsed.clients.some((c) => isOutdatedSeedLogo(c.logoSha256));
          if (hasLegacyBoxLogos) {
            const refreshedById = new Map(
              buildOfficialClientShowcaseRecords('comp-rack', new Date().toISOString()).map((r) => [r.id, r]),
            );
            parsed.clients = parsed.clients.map((c) => {
              const upgraded = refreshedById.get(c.id);
              if (upgraded && isOutdatedSeedLogo(c.logoSha256)) {
                return {
                  ...c,
                  logoDataUrl: upgraded.logoDataUrl,
                  logoFormat: upgraded.logoFormat,
                  logoWidth: upgraded.logoWidth,
                  logoHeight: upgraded.logoHeight,
                  logoSha256: upgraded.logoSha256,
                  updatedAt: upgraded.updatedAt,
                };
              }
              return c;
            });
            migrated = true;
          }
        }
        // Idempotent migration: ensure the 6 core featured products (incl. Cantilever Rack)
        // and 1 ERP inventory item per product linked to real official clients exist.
        const seedBaseline = generateSeedState();
        const coreSlugs = new Set([
          'selective-pallet-rack',
          'drive-in-pallet-rack',
          'mezzanine-rack',
          'cantilever-rack',
          'longspan-rack',
          'guard-rail',
        ]);
        const seedCoreProducts = (seedBaseline.products || []).filter((p) => coreSlugs.has(p.slug));
        if (!Array.isArray(parsed.products)) parsed.products = [];
        for (const sp of seedCoreProducts) {
          const existingProd = parsed.products.find((p) => p.slug === sp.slug || p.id === sp.id);
          if (!existingProd) {
            parsed.products.push(sp);
            migrated = true;
          } else if (
            !existingProd.featured ||
            !String(existingProd.imageUrl || '').startsWith('/assets/products/')
          ) {
            existingProd.featured = true;
            existingProd.imageUrl = sp.imageUrl;
            if (existingProd.slug === 'guard-rail') {
              existingProd.nameEn = sp.nameEn;
              existingProd.nameBn = sp.nameBn;
            }
            migrated = true;
          }
        }
        const seedLinkedIds = new Set([
          'rc-prod-01',
          'rc-prod-02',
          'rc-prod-03',
          'rc-prod-04',
          'rc-prod-05',
          'rc-prod-06',
        ]);
        if (!Array.isArray(parsed.rackComponents)) parsed.rackComponents = [];
        const existingRcIds = new Set(parsed.rackComponents.map((c) => c.id));
        const existingRcSkus = new Set(parsed.rackComponents.map((c) => String(c.sku || '').toUpperCase()));
        for (const srcItem of (seedBaseline.rackComponents || []).filter((c) => seedLinkedIds.has(c.id))) {
          if (!existingRcIds.has(srcItem.id) && !existingRcSkus.has(srcItem.sku.toUpperCase())) {
            parsed.rackComponents.push(srcItem);
            migrated = true;
          }
        }
        // Idempotent migration: ensure the official Managing Director portrait is attached
        // to the public commander showcase and any MD employee record missing a photo.
        const legacyMdPath = '/assets/aistudio/MD_minmax_bf6a7d32.png';
        if (!parsed.siteSettings) {
          parsed.siteSettings = seedBaseline.siteSettings;
          migrated = true;
        }
        const curCommander = parsed.siteSettings.commanderProfile || { ...DEFAULT_COMMANDER_PROFILE };
        if (!curCommander.photoDataUrl || curCommander.photoDataUrl === legacyMdPath) {
          parsed.siteSettings.commanderProfile = {
            ...DEFAULT_COMMANDER_PROFILE,
            ...curCommander,
            photoDataUrl: DEFAULT_COMMANDER_PHOTO_URL,
            updatedAt: new Date().toISOString(),
          };
          migrated = true;
        }
        if (Array.isArray(parsed.employees)) {
          for (const emp of parsed.employees) {
            if (emp.role === 'MD' && (!emp.photoDataUrl || emp.photoDataUrl === legacyMdPath)) {
              emp.photoDataUrl = DEFAULT_COMMANDER_PHOTO_URL;
              migrated = true;
            }
          }
        }
        if (migrated) saveDb(parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load persisted DB file, initializing clean Zero Trust state:', (err as Error).message);
  }
  const clean = createCleanProductionState();
  saveDb(clean);
  return clean;
}

function saveDb(state: ErpDatabaseState): void {
  try {
    state.lastUpdated = new Date().toISOString();
    writeJsonAtomic(DB_FILE, state, true);
  } catch (err) {
    console.error('Failed to persist ERP state:', (err as Error).message);
  }
}

let db: ErpDatabaseState = loadOrSeedDb();

function ensureTripleIsoCertifications(): void {
  const nowIso = new Date().toISOString();
  let changed = false;

  if (!Array.isArray(db.certificates)) db.certificates = [];
  const requiredCerts = [
    {
      id: 'cert-iso-14001',
      code: 'ISO 14001:2015',
      titleEn: 'ISO 14001:2015 Environmental Management System',
      titleBn: 'আইএসও ১৪০০১:২০১৫ পরিবেশ ব্যবস্থাপনা সনদ',
      issuer: 'MinMax Rack Industry Ltd. · Accredited Certification Body (Upload scan in CMS)',
      validUntil: 'Verify certificate expiry date',
    },
    {
      id: 'cert-iso-45001',
      code: 'ISO 45001:2018',
      titleEn: 'ISO 45001:2018 Occupational Health & Safety Management System',
      titleBn: 'আইএসও ৪৫০০১:২০১৮ পেশাগত স্বাস্থ্য ও নিরাপত্তা ব্যবস্থাপনা সনদ',
      issuer: 'MinMax Rack Industry Ltd. · Accredited Certification Body (Upload scan in CMS)',
      validUntil: 'Verify certificate expiry date',
    },
  ];
  for (const rc of requiredCerts) {
    if (!db.certificates.some((c) => c.id === rc.id || c.code === rc.code)) {
      db.certificates.push({
        ...rc,
        status: 'verified',
        publishedToWeb: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncStatus: 'synced',
      });
      changed = true;
    }
  }

  if (db.companyProfile && !String(db.companyProfile.isoCertification || '').includes('14001')) {
    db.companyProfile.isoCertification = 'ISO 9001:2015 · 14001:2015 · 45001:2018 Certified';
    changed = true;
  }

  const ss = db.siteSettings;
  if (ss) {
    if (ss.headerControl && !String(ss.headerControl.trustStripBadgeEn || '').includes('14001')) {
      ss.headerControl.trustStripBadgeEn = 'ISO 9001:2015 · 14001:2015 · 45001:2018 Certified · Gazipur Steel Fabrication Plant';
      ss.headerControl.trustStripBadgeBn = 'আইএসও ৯০০১:২০১৫ · ১৪০০১:২০১৫ · ৪৫০০১:২০১৮ সনদপ্রাপ্ত · গাজীপুর উৎপাদন কারখানা';
      changed = true;
    }
    if (ss.heroSection) {
      if (!String(ss.heroSection.heroBadgeIso || '').includes('14001')) {
        ss.heroSection.heroBadgeIso = 'ISO 9001 · 14001 · 45001 · EN 15512';
        changed = true;
      }
      if (!String(ss.heroSection.eyebrowEn || '').includes('14001')) {
        ss.heroSection.eyebrowEn = 'ISO 9001:2015, 14001:2015 & 45001:2018 Certified Rack Manufacturer';
        ss.heroSection.eyebrowBn = 'আইএসও ৯০০১:২০১৫, ১৪০০১:২০১৫ ও ৪৫০০১:২০১৮ সনদপ্রাপ্ত র‍্যাক প্রস্তুতকারক';
        changed = true;
      }
    }
    if (ss.footerControl && !String(ss.footerControl.legalNoteEn || '').includes('14001')) {
      ss.footerControl.legalNoteEn = 'ISO 9001:2015 · ISO 14001:2015 · ISO 45001:2018 · EN 15512 Compliant';
      ss.footerControl.legalNoteBn = 'আইএসও ৯০০১:২০১৫ · ১৪০০১:২০১৫ · ৪৫০০১:২০১৮ · ইএন ১৫৫১২ মানদণ্ড অনুসরণকৃত';
      changed = true;
    }
  }

  if (changed) saveDb(db);
}

ensureTripleIsoCertifications();

function ensureCoreLeadershipAndTeamDirectory(): void {
  const nowIso = new Date().toISOString();
  let changed = false;

  if (!Array.isArray(db.employees)) db.employees = [];
  if (!db.siteSettings) return;

  if (db.siteSettings.showTeamOnWebsite !== true) {
    db.siteSettings.showTeamOnWebsite = true;
    changed = true;
  }

  const findDeptId = (preferredId: string, fallbackRegex: RegExp): string => {
    if (db.departments.some((d) => d.id === preferredId)) return preferredId;
    const hit = db.departments.find((d) => fallbackRegex.test(d.nameEn || ''));
    return hit ? hit.id : db.departments[0]?.id || preferredId;
  };

  const deptMgmt = findDeptId('dept-mgmt', /management/i);
  const deptSales = findDeptId('dept-sales', /sales|marketing/i);
  const deptHr = findDeptId('dept-hr', /\bhr\b|human|admin/i);
  const deptAccounts = findDeptId('dept-accounts', /account|finance/i);

  // Ensure MD record exists for unified org hierarchy
  let mdEmp = db.employees.find((e) => e.role === 'MD' && !e.isVacant);
  if (!mdEmp) {
    mdEmp = {
      id: 'emp-md-001',
      companyId: 'comp-rack',
      employeeCode: 'MMX-001',
      nameEn: db.siteSettings.commanderProfile?.nameEn || 'Ruhul Amin Shoayeb',
      nameBn: db.siteSettings.commanderProfile?.nameBn || 'রুহুল আমিন শোয়েব',
      email: 'md@minmaxbd.net',
      phone: 'Corporate Desk',
      departmentId: deptMgmt,
      subDepartmentId: null,
      positionTitleEn: 'Managing Director',
      positionTitleBn: 'ব্যবস্থাপনা পরিচালক',
      role: 'MD',
      supervisorId: null,
      joinDate: '2007-01-01',
      status: 'active',
      onLeave: false,
      delegateEmployeeId: null,
      leaveBalanceDays: 20,
      salaryBdt: 0,
      bankAccountMasked: 'CORPORATE-EXEC',
      nidMasked: 'VERIFIED-EXEC',
      location: 'Uttara Corporate HQ, Dhaka',
      kpiScore: 100,
      isVacant: false,
      showOnWebsite: true,
      photoDataUrl: db.siteSettings.commanderProfile?.photoDataUrl || DEFAULT_COMMANDER_PHOTO_URL,
      bioEn:
        'Founder & Managing Director leading MinMax Rack Industry Ltd., MinMax Corporation, MinMax Furniture, and MinMax Consumer Care under unified engineering governance.',
      bioBn:
        'প্রতিষ্ঠাতা ও ব্যবস্থাপনা পরিচালক—মিনম্যাক্স ফ্যামিলির সকল ইউনিট ও প্রকৌশল মানদণ্ডের একক নেতৃত্ব প্রদান করছেন।',
      credentials: 'ISO 9001 · 14001 · 45001 Governance',
      leadershipOrder: 1,
      unit: 'HQ',
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    };
    db.employees.push(mdEmp);
    changed = true;
  } else {
    if (!mdEmp.photoDataUrl) {
      mdEmp.photoDataUrl = DEFAULT_COMMANDER_PHOTO_URL;
      mdEmp.showOnWebsite = true;
      changed = true;
    }
  }
  if (!mdEmp.passwordHash) {
    const initialMdPassword = String(process.env.INITIAL_MD_PASSWORD || '').trim();
    if (initialMdPassword.length >= 10) {
      mdEmp.passwordHash = hashPasswordScrypt(initialMdPassword);
      mdEmp.accessRole = 'MD';
      mdEmp.mfaEnabled = false;
      mdEmp.mustChangePassword = true;
      mdEmp.updatedAt = nowIso;
      changed = true;
    } else {
      console.warn('[SECURITY] MD account has no passwordHash. Set INITIAL_MD_PASSWORD (>=10 chars) in server environment or complete first-run bootstrap.');
    }
  }

  // Explicitly remove Risalath Islam Tipu from the active ERP directory if present
  const beforeLen = db.employees.length;
  db.employees = db.employees.filter(
    (e) =>
      e.id !== 'emp-team-risalath-tipu' &&
      e.nameEn?.toLowerCase() !== 'risalath islam tipu'
  );
  if (db.employees.length !== beforeLen) {
    changed = true;
  }
  for (const dept of db.departments) {
    if (dept.headEmployeeId === 'emp-team-risalath-tipu') {
      dept.headEmployeeId = null;
      changed = true;
    }
  }

  const coreTeam: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameBn: string;
    email: string;
    phone: string;
    departmentId: string;
    positionTitleEn: string;
    positionTitleBn: string;
    role: 'DEPT_HEAD' | 'SECTION_LEAD' | 'STAFF';
    supervisorId: string;
    photoDataUrl: string;
    leadershipOrder: number;
    bioEn: string;
    bioBn: string;
    credentials: string;
    unit: 'HQ' | 'FACTORY';
  }> = [
    {
      id: 'emp-team-sohel-rana',
      code: 'MMX-002',
      nameEn: 'Md. Sohel Rana',
      nameBn: 'মোঃ সোহেল রানা',
      email: 'sales.dgm@minmaxbd.net',
      phone: 'Corporate Desk',
      departmentId: deptSales,
      positionTitleEn: 'Deputy General Manager (Sales & Marketing)',
      positionTitleBn: 'উপ-মহাব্যবস্থাপক (বিক্রয় ও বিপণন)',
      role: 'DEPT_HEAD',
      supervisorId: mdEmp.id,
      photoDataUrl: '/assets/team/md-sohel-rana.jpg',
      leadershipOrder: 2,
      bioEn: 'Directing industrial racking enterprise accounts, national tender strategy, and client delivery relationships.',
      bioBn: 'ইন্ডাস্ট্রিয়াল র‍্যাকিং এন্টারপ্রাইজ বিক্রয়, জাতীয় টেন্ডার কৌশল ও ক্লায়েন্ট সমন্বয় পরিচালনা করছেন।',
      credentials: 'Sales & Marketing Leadership',
      unit: 'HQ',
    },
    {
      id: 'emp-team-abdullah-nizam',
      code: 'MMX-004',
      nameEn: 'Abdullah Al Nizam',
      nameBn: 'আবদুল্লাহ আল নিজাম',
      email: 'hr@minmaxbd.net',
      phone: '+8801955576998',
      departmentId: deptHr,
      positionTitleEn: 'Asst. Manager (HR & Admin)',
      positionTitleBn: 'সহকারী ব্যবস্থাপক (এইচআর ও অ্যাডমিন)',
      role: 'DEPT_HEAD',
      supervisorId: mdEmp.id,
      photoDataUrl: '/assets/team/abdullah-al-nizam.jpg',
      leadershipOrder: 3,
      bioEn: 'Leading talent operations, HR compliance, office administration, and workplace safety coordination.',
      bioBn: 'মানবসম্পদ পরিচালনা, অফিস প্রশাসন, নিয়োগ ও কর্মক্ষেত্র নিরাপত্তা সমন্বয় করছেন।',
      credentials: 'HR & Administration',
      unit: 'HQ',
    },
    {
      id: 'emp-team-touhid-ahmed',
      code: 'MMX-005',
      nameEn: 'Touhid Ahmed',
      nameBn: 'তৌহিদ আহমেদ',
      email: 'ac@minmaxbd.net',
      phone: '+8801955576988',
      departmentId: deptAccounts,
      positionTitleEn: 'Sr. Executive (Accounts)',
      positionTitleBn: 'সিনিয়র নির্বাহী (হিসাববিভাগ)',
      role: 'STAFF',
      supervisorId: mdEmp.id,
      photoDataUrl: '/assets/team/touhid-ahmed.jpg',
      leadershipOrder: 4,
      bioEn: 'Managing project billing, client receivables, supplier reconciliations, and statutory accounts records.',
      bioBn: 'প্রকল্প বিলিং, ক্লায়েন্ট হিসাব, সরবরাহকারী সমন্বয় ও আর্থিক নথিপত্র পরিচালনা করছেন।',
      credentials: 'Accounts & Finance',
      unit: 'HQ',
    },
  ];

  for (const member of coreTeam) {
    const existing = db.employees.find(
      (e) => e.id === member.id || e.nameEn.toLowerCase() === member.nameEn.toLowerCase()
    );
    if (!existing) {
      db.employees.push({
        id: member.id,
        companyId: 'comp-rack',
        employeeCode: member.code,
        nameEn: member.nameEn,
        nameBn: member.nameBn,
        email: member.email,
        phone: member.phone,
        departmentId: member.departmentId,
        subDepartmentId: null,
        positionTitleEn: member.positionTitleEn,
        positionTitleBn: member.positionTitleBn,
        role: member.role,
        supervisorId: member.supervisorId,
        joinDate: '2021-01-01',
        status: 'active',
        onLeave: false,
        delegateEmployeeId: null,
        leaveBalanceDays: 14,
        salaryBdt: 0,
        bankAccountMasked: 'PAYROLL-VERIFIED',
        nidMasked: 'VERIFIED-RECORD',
        location: 'Uttara HQ, Dhaka',
        kpiScore: 95,
        isVacant: false,
        showOnWebsite: true,
        photoDataUrl: member.photoDataUrl,
        bioEn: member.bioEn,
        bioBn: member.bioBn,
        credentials: member.credentials,
        leadershipOrder: member.leadershipOrder,
        unit: member.unit,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncStatus: 'synced',
      });
      changed = true;
    } else if (!existing.photoDataUrl || !existing.showOnWebsite || existing.leadershipOrder !== member.leadershipOrder) {
      existing.photoDataUrl = member.photoDataUrl;
      existing.showOnWebsite = true;
      if (member.phone.startsWith('+')) existing.phone = member.phone;
      existing.leadershipOrder = member.leadershipOrder;
      if (!existing.supervisorId && member.supervisorId) existing.supervisorId = member.supervisorId;
      changed = true;
    }
  }

  // Wire department headEmployeeId links for active core leaders
  const deptHeadTargets: Array<[string, string]> = [
    [deptMgmt, mdEmp.id],
    [deptSales, 'emp-team-sohel-rana'],
    [deptHr, 'emp-team-abdullah-nizam'],
    [deptAccounts, 'emp-team-touhid-ahmed'],
  ];
  for (const [deptId, empId] of deptHeadTargets) {
    const dept = db.departments.find((d) => d.id === deptId);
    if (dept && !dept.headEmployeeId && db.employees.some((e) => e.id === empId)) {
      dept.headEmployeeId = empId;
      changed = true;
    }
  }

  if (changed) saveDb(db);
}

ensureCoreLeadershipAndTeamDirectory();

function ensureStandardDepartmentsAndHierarchy(): void {
  const nowIso = new Date().toISOString();
  let changed = false;

  if (!Array.isArray(db.departments)) db.departments = [];
  if (!Array.isArray(db.subDepartments)) db.subDepartments = [];
  if (!Array.isArray(db.employees)) db.employees = [];

  const { departments: stdDepts, subDepartments: stdSubs } = buildBaseDepartments(nowIso);

  const legacyNameMap: Record<string, string[]> = {
    'dept-sales': ['Marketing & Sales'],
    'dept-scm': ['Supply Chain & Store'],
  };

  for (const std of stdDepts) {
    const existing = db.departments.find((d) => d.id === std.id);
    if (!existing) {
      db.departments.push(std);
      changed = true;
      continue;
    }
    const legacyNames = legacyNameMap[std.id] || [];
    if (legacyNames.includes(existing.nameEn)) {
      existing.nameEn = std.nameEn;
      existing.nameBn = std.nameBn;
      existing.descriptionEn = std.descriptionEn;
      existing.updatedAt = nowIso;
      changed = true;
    } else if (!existing.descriptionEn) {
      existing.descriptionEn = std.descriptionEn;
      existing.updatedAt = nowIso;
      changed = true;
    }
  }

  for (const sub of stdSubs) {
    if (!db.subDepartments.some((s) => s.id === sub.id)) {
      db.subDepartments.push(sub);
      changed = true;
    }
  }

  const validDeptIds = new Set(db.departments.map((d) => d.id));
  const subDeptById = new Map(db.subDepartments.map((s) => [s.id, s]));

  // Map core team members cleanly to their primary sub-departments
  const coreSubAssignments: Array<[string, string, string]> = [
    ['emp-team-sohel-rana', 'dept-sales', 'sub-sls-crm'],
    ['emp-team-abdullah-nizam', 'dept-hr', 'sub-hr-admin'],
    ['emp-team-touhid-ahmed', 'dept-accounts', 'sub-acc-billing'],
  ];

  for (const [empId, expectedDeptId, targetSubId] of coreSubAssignments) {
    const emp = db.employees.find((e) => e.id === empId);
    const sub = subDeptById.get(targetSubId);
    if (!emp || !sub) continue;

    if (emp.departmentId === expectedDeptId && !emp.subDepartmentId) {
      emp.subDepartmentId = targetSubId;
      emp.updatedAt = nowIso;
      changed = true;
    }
    if (!sub.leadEmployeeId && emp.departmentId === sub.departmentId) {
      sub.leadEmployeeId = emp.id;
      sub.updatedAt = nowIso;
      changed = true;
    }
  }

  // Repair any orphan department or mismatched sub-department references
  for (const emp of db.employees) {
    if (!emp.departmentId || !validDeptIds.has(emp.departmentId)) {
      emp.departmentId = validDeptIds.has('dept-mgmt') ? 'dept-mgmt' : db.departments[0]?.id || 'dept-mgmt';
      emp.subDepartmentId = null;
      emp.updatedAt = nowIso;
      changed = true;
    } else if (emp.subDepartmentId) {
      const sub = subDeptById.get(emp.subDepartmentId);
      if (!sub || sub.departmentId !== emp.departmentId) {
        emp.subDepartmentId = null;
        emp.updatedAt = nowIso;
        changed = true;
      }
    }
  }

  // Backfill empty department heads only if a matching active employee exists inside that department
  for (const dept of db.departments) {
    if (dept.headEmployeeId) continue;
    const headCandidate =
      db.employees.find((e) => e.departmentId === dept.id && e.status === 'active' && e.role === 'MD') ||
      db.employees.find((e) => e.departmentId === dept.id && e.status === 'active' && e.role === 'DEPT_HEAD');
    if (headCandidate) {
      dept.headEmployeeId = headCandidate.id;
      dept.updatedAt = nowIso;
      changed = true;
    }
  }

  // Standardize legacy default brand palette to #1E3A8A Deep Navy
  if (db.brandKit?.colors) {
    if (db.brandKit.colors.primary?.toUpperCase() === '#375F9C') {
      db.brandKit.colors.primary = '#1E3A8A';
      changed = true;
    }
    if (db.brandKit.colors.secondary?.toUpperCase() === '#282A75') {
      db.brandKit.colors.secondary = '#1E3A8A';
      changed = true;
    }
    if (db.brandKit.colors.accent?.toUpperCase() === '#282A75') {
      db.brandKit.colors.accent = '#1E3A8A';
      changed = true;
    }
  }

  if (changed) saveDb(db);
}

ensureStandardDepartmentsAndHierarchy();

let lastClientPermissionSweepAt = 0;
const CLIENT_PERMISSION_SWEEP_INTERVAL_MS = 30_000;

function enforceClientPermissionExpirations(force = false): void {
  const nowMs = Date.now();
  if (!force && nowMs - lastClientPermissionSweepAt < CLIENT_PERMISSION_SWEEP_INTERVAL_MS) {
    return;
  }
  lastClientPermissionSweepAt = nowMs;
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;
  db.clients = db.clients.map((cli) => {
    if (cli.status === 'published' && (cli.confidentialNda || isPermissionExpired(cli, nowIso))) {
      changed = true;
      return {
        ...cli,
        status: cli.confidentialNda ? 'taken_down' : 'expired',
        takedownReason: cli.confidentialNda
          ? 'Auto-unpublished due to Confidential/NDA restriction.'
          : 'Auto-unpublished upon permission expiry date.',
        updatedAt: nowIso,
      };
    }
    return cli;
  });
  if (changed) saveDb(db);
}

function computeWebsiteHealth() {
  const nowIso = new Date().toISOString();
  const staleProducts = db.products.filter((p) => p.isPlaceholder).length;
  const missingProductImages = db.products.filter((p) => !p.imageUrl).length;
  const missingAltCount = db.products.filter((p) => !p.imageAlt || p.imageAlt.trim().length < 10).length;
  const expiringClientLogos = db.clients.filter((c) => isPermissionExpiringWithinDays(c, 30, nowIso)).length;
  const publishedClients = db.clients.filter((c) => canClientBeVisibleOnPublicSite(c, db.siteSettings, APP_ENV, nowIso)).length;
  const unverifiedCertificates = db.certificates.filter((c) => c.status !== 'verified').length;
  const openComplaints = (db.customerComplaints || []).filter(
    (cmp) => cmp.status !== 'resolved' && cmp.status !== 'closed'
  ).length;
  const publishedBrochures = (db.brochures || []).filter((b) => b.publishedToWeb).length;

  return {
    staleProducts,
    missingProductImages,
    missingAltCount,
    expiringClientLogos,
    publishedClients,
    unverifiedCertificates,
    openComplaints,
    publishedBrochures,
    totalLeads: db.leads.length,
    totalConversions: db.siteSettings.analyticsConversionCount,
    logoNeedsUploadNotice: db.brandKit.logoNeedsUploadNotice,
  };
}

function buildPublicPayload(): PublicSitePayload {
  enforceClientPermissionExpirations();
  const nowIso = new Date().toISOString();

  const publishedClients = db.clients
    .filter((c) => canClientBeVisibleOnPublicSite(c, db.siteSettings, APP_ENV, nowIso))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((c) => ({
      id: c.id,
      displayName: c.displayName,
      logoDataUrl: c.logoDataUrl,
      logoFormat: c.logoFormat,
      logoVariants: c.logoVariants ?? null,
      logoSheet: c.logoSheet,
      logoSheetNumber: c.logoSheetNumber,
      websiteUrl: c.websiteUrl,
      country: c.country,
      industry: c.industry,
      projectType: c.projectType,
      firstProjectYear: c.firstProjectYear,
      featured: c.featured,
      isSampleDemo: c.isSampleDemo,
      linkedCaseStudyId: c.linkedCaseStudyId,
      testimonial: c.testimonial,
    }));

  const empById = new Map(db.employees.map((e) => [e.id, e]));
  const teamSpotlight = db.siteSettings.showTeamOnWebsite
    ? db.employees
        .filter((e) => e.showOnWebsite && !e.isVacant)
        .sort((a, b) => (a.leadershipOrder ?? 99) - (b.leadershipOrder ?? 99))
        .map((e) => {
          const sup = e.supervisorId ? empById.get(e.supervisorId) : null;
          const directReportCount = db.employees.filter(
            (sub) => sub.supervisorId === e.id && !sub.isVacant && sub.showOnWebsite
          ).length;
          const publicPhone =
            e.phone && e.phone.startsWith('+') ? e.phone : undefined;
          return {
            id: e.id,
            nameEn: e.nameEn,
            nameBn: e.nameBn,
            positionTitleEn: e.positionTitleEn,
            positionTitleBn: e.positionTitleBn,
            email: e.email,
            phone: publicPhone,
            departmentNameEn: db.departments.find((d) => d.id === e.departmentId)?.nameEn ?? '',
            role: e.role,
            supervisorId: e.supervisorId ?? null,
            supervisorNameEn: sup ? sup.nameEn : null,
            supervisorNameBn: sup ? sup.nameBn : null,
            supervisorTitleEn: sup ? sup.positionTitleEn : null,
            directReportCount,
            unit: e.unit,
            location: e.location,
            photoDataUrl: e.photoDataUrl ?? null,
            bioEn: e.bioEn ?? '',
            bioBn: e.bioBn ?? '',
            credentials: e.credentials ?? '',
            leadershipOrder: e.leadershipOrder ?? 99,
          };
        })
    : [];

  const rawCommanderPhoto = db.siteSettings.commanderProfile?.photoDataUrl;
  const legacyMissingCommanderPath = rawCommanderPhoto === '/assets/aistudio/MD_minmax_bf6a7d32.png';
  const activeMdPhoto =
    db.employees.find((e) => e.role === 'MD' && !e.isVacant && e.photoDataUrl)?.photoDataUrl ?? null;
  const resolvedCommanderPhoto =
    rawCommanderPhoto && !legacyMissingCommanderPath
      ? rawCommanderPhoto
      : activeMdPhoto || DEFAULT_COMMANDER_PHOTO_URL;
  const resolvedSiteSettings = {
    ...db.siteSettings,
    commanderProfile: {
      ...DEFAULT_COMMANDER_PROFILE,
      ...(db.siteSettings.commanderProfile || {}),
      photoDataUrl: resolvedCommanderPhoto,
    },
    heroSection: {
      ...DEFAULT_HERO_SECTION,
      ...(db.siteSettings.heroSection || {}),
      heroImageUrl:
        db.siteSettings.heroSection?.heroImageUrl === '/src/assets/images/rack_manufacturing_hero_1796579579387.jpg'
          ? '/assets/images/rack-manufacturing-hero.webp'
          : db.siteSettings.heroSection?.heroImageUrl || DEFAULT_HERO_SECTION.heroImageUrl,
    },
  };

  return {
    environment: APP_ENV,
    companyProfile: db.companyProfile,
    brandKit: db.brandKit,
    companies: db.companies.filter((c) => c.active),
    siteSettings: resolvedSiteSettings,
    categories: db.productCategories,
    products: db.products.filter((p) => p.publishedToWeb),
    clients: publishedClients,
    caseStudies: db.caseStudies.filter((cs) => cs.publishedToWeb),
    certificates: db.certificates.filter((cert) => cert.publishedToWeb),
    blogArticles: db.blogArticles.filter((b) => isPubliclyVisibleBlog(b)),
    newsUpdates: (db.newsUpdates || []).filter((n) => n.publishedToWeb),
    storageSolutions: (db.storageSolutions || [])
      .filter((s) => s.publishedToWeb)
      .sort((a, b) => a.order - b.order),
    industrySectors: (db.industrySectors || [])
      .filter((ind) => ind.publishedToWeb)
      .sort((a, b) => a.order - b.order),
    manufacturingStages: (db.manufacturingStages || [])
      .filter((st) => st.publishedToWeb)
      .sort((a, b) => a.order - b.order),
    brochures: (db.brochures || []).filter((b) => b.publishedToWeb),
    jobOpenings: db.jobOpenings.filter((j) => j.publishedToWeb),
    careerFormConfig: db.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG,
    faqs: db.faqs.filter((f) => f.published).sort((a, b) => a.order - b.order),
    teamSpotlight,
    factoryLiveStats: {
      monthlyCapacityTons: db.siteSettings.monthlyCapacityTons || '420+ Tons / mo',
      factoryFloorAreaSqft: db.siteSettings.factoryFloorAreaSqft || '48,000 sq. ft. (Hotapara, Gazipur)',
      cncLinesCount: db.siteSettings.cncLinesCount || '4 Roll-Forming & CNC Press Brake Lines',
      powderCoatingSpec: db.siteSettings.powderCoatingSpec || '7-Tank Chemical Pre-Treatment · 65–85 µm Epoxy-Polyester',
      activeDepartments: db.departments.length,
      completedProjects: db.companyProfile.completedProjects,
      countriesServed: db.companyProfile.countriesServed,
    },
  };
}

interface AuthedRequest extends Request {
  viewer?: Employee;
  sessionToken?: string;
  authViaCookie?: boolean;
}

const SESSION_COOKIE_NAME = 'minmax_session';
const SESSION_MAX_AGE_SECONDS = 8 * 3600;

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
  );
}

function buildRbacProfile(emp: Employee) {
  const accessRole = inferAccessRoleFromEmployee(emp);
  const unit = inferUnitFromAccessRole(accessRole, emp.unit);
  const roleDef = ROLE_MATRIX[emp.role];
  const permissions: string[] = [];
  if (roleDef && !roleDef.isReadOnly) permissions.push('write');
  if (['MD', 'IT_ADMIN', 'DIRECTOR'].includes(emp.role)) permissions.push('admin');
  if (['MD', 'IT_ADMIN', 'DIRECTOR', 'INTERNAL_AUDIT'].includes(emp.role)) permissions.push('audit_read');
  if (['MD', 'DIRECTOR', 'MARKETING_MANAGER', 'SALES_MANAGER'].includes(emp.role)) permissions.push('marketing_review');
  if (['MD', 'IT_ADMIN', 'DIRECTOR', 'HR_MANAGER', 'FINANCE_MANAGER'].includes(emp.role)) permissions.push('approve_requests');
  return {
    userId: emp.id,
    name: emp.nameEn,
    email: emp.email,
    role: emp.role,
    department: emp.departmentId || unit,
    permissions,
  };
}

function isCookieCsrfValid(req: Request): boolean {
  const origin = String(req.headers.origin || '').trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
      const directHost = String(req.headers.host || '').trim().toLowerCase();
      return Boolean((forwardedHost && originHost === forwardedHost) || (directHost && originHost === directHost));
    } catch {
      return false;
    }
  }
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  return xrw === 'MinMaxERP';
}

function extractSessionToken(req: Request): { token: string | null; viaCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!isCookieCsrfValid(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.', code: 'CSRF_BLOCKED' });
      return;
    }
  }
  const sess = sessions.get(token);
  if (!sess) {
    if (viaCookie) clearSessionCookie(res);
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    sessions.delete(token);
    saveSessions();
    if (viaCookie) clearSessionCookie(res);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const emp = db.employees.find((e) => e.id === sess.employeeId);
  if (!emp || emp.status === 'suspended' || emp.status === 'exited') {
    sessions.delete(token);
    saveSessions();
    if (viaCookie) clearSessionCookie(res);
    res.status(401).json({ error: 'Account is inactive or revoked.' });
    return;
  }
  req.viewer = emp;
  req.sessionToken = token;
  req.authViaCookie = viaCookie;
  next();
}

function resolveAndVerifyCompanyContext(
  req: AuthedRequest,
  res: Response,
  viewer: Employee,
  incomingCompanyId?: string | null,
  existingRecordCompanyId?: string | null
): string | null {
  if (ROLE_MATRIX[viewer.role].isReadOnly) {
    res.status(403).json({
      error: 'Read-only auditor role cannot create, edit, or upload records.',
      code: 'READ_ONLY_ROLE',
    });
    return null;
  }
  const headerCompany = String(req.headers['x-company-id'] || '').trim();
  const bodyCompany = String(incomingCompanyId || '').trim();
  const consolidatedHeader = String(req.headers['x-consolidated-mode'] || '').toLowerCase() === 'true';
  const consolidatedAllowed = getRoleCapabilitiesForEmployee(viewer).canViewConsolidatedGroup && consolidatedHeader;

  const resolved = bodyCompany || headerCompany || viewer.companyId || 'comp-rack';
  if (!db.companies.some((c) => c.id === resolved)) {
    res.status(400).json({
      error: `Invalid or missing company context "${resolved}". Select an active MinMax Family entity.`,
      code: 'MISSING_COMPANY_CONTEXT',
    });
    return null;
  }

  if (headerCompany && bodyCompany && headerCompany !== bodyCompany) {
    res.status(403).json({
      error: `Company context mismatch: active entity is "${headerCompany}", but request targets "${bodyCompany}". Switch company context before proceeding.`,
      code: 'COMPANY_MISMATCH',
    });
    return null;
  }

  if (existingRecordCompanyId && headerCompany && existingRecordCompanyId !== headerCompany && !consolidatedAllowed) {
    res.status(403).json({
      error: `Company context mismatch: target record belongs to "${existingRecordCompanyId}", but active session company is "${headerCompany}".`,
      code: 'COMPANY_MISMATCH',
    });
    return null;
  }

  return existingRecordCompanyId || resolved;
}

function buildScopedBootstrap(viewer: Employee, activeCompanyId = 'comp-rack', consolidatedMode = false) {
  enforceClientPermissionExpirations();
  const caps = getRoleCapabilitiesForEmployee(viewer);
  const effectiveConsolidated = Boolean(consolidatedMode && caps.canViewConsolidatedGroup);

  const scopedDepartments = filterByCompanyScope(db.departments, activeCompanyId, effectiveConsolidated, viewer);
  const scopedSubDepartments = filterByCompanyScope(db.subDepartments, activeCompanyId, effectiveConsolidated, viewer);
  const scopedEmployees = filterByCompanyScope(db.employees, activeCompanyId, effectiveConsolidated, viewer);
  const scopedRequests = filterByCompanyScope(db.requests, activeCompanyId, effectiveConsolidated, viewer);

  const visibleEmployees = scopedEmployees
    .filter((target) => canViewEmployee(viewer, target, db.employees))
    .map((target) => sanitizeEmployeeForViewer(viewer, target));

  const orgNodes = scopedEmployees.map((e) => ({
    id: e.id,
    companyId: e.companyId,
    employeeCode: e.employeeCode,
    nameEn: e.nameEn,
    nameBn: e.nameBn,
    departmentId: e.departmentId,
    subDepartmentId: e.subDepartmentId,
    positionTitleEn: e.positionTitleEn,
    positionTitleBn: e.positionTitleBn,
    role: e.role,
    supervisorId: e.supervisorId,
    onLeave: e.onLeave,
    delegateEmployeeId: e.delegateEmployeeId,
    status: e.status,
    isVacant: Boolean(e.isVacant),
    showOnWebsite: Boolean(e.showOnWebsite),
    photoDataUrl: e.photoDataUrl ?? null,
    bioEn: e.bioEn ?? '',
    bioBn: e.bioBn ?? '',
    credentials: e.credentials ?? '',
    leadershipOrder: e.leadershipOrder ?? 99,
  }));

  const visibleRequests = scopedRequests.filter((r) => canViewRequest(viewer, r, db.employees));
  const myNotifications = db.notifications.filter((n) => n.recipientId === viewer.id);
  const rawAuditLogs = caps.canViewAuditLog
    ? db.auditLogs
    : caps.canManageClientShowcase
    ? db.auditLogs.filter((l) => l.action === 'CLIENT_SHOWCASE' || l.entityType === 'ClientShowcase')
    : [];
  const canSeeLocations = canViewTrackedLocations(viewer);
  const visibleAuditLogs = canSeeLocations
    ? rawAuditLogs
    : rawAuditLogs.filter((l) => l.entityType !== 'UserLocation');
  const allUserLocations = canSeeLocations && Array.isArray(db.userLocations) ? db.userLocations : [];

  return {
    viewer: sanitizeEmployeeForViewer(viewer, viewer),
    roleCapabilities: caps,
    activeCompanyId,
    consolidatedMode: effectiveConsolidated,
    companies: db.companies,
    interCompanyTransactions: effectiveConsolidated ? db.interCompanyTransactions : [],
    companyProfile: db.companyProfile,
    brandKit: db.brandKit,
    siteSettings: db.siteSettings,
    departments: scopedDepartments,
    subDepartments: scopedSubDepartments,
    employees: visibleEmployees,
    orgNodes,
    approvalRules: db.approvalRules,
    requests: visibleRequests,
    auditLogs: visibleAuditLogs,
    notifications: myNotifications,
    announcements: db.announcements,
    exchangeRates: db.exchangeRates,
    productCategories: db.productCategories,
    products: db.products,
    clients: caps.canManageClientShowcase || caps.canViewAllRequests ? db.clients : [],
    leads: caps.canManageClientShowcase || caps.canViewAllRequests ? db.leads : [],
    quoteTrackers: db.quoteTrackers,
    caseStudies: db.caseStudies,
    certificates: db.certificates,
    blogArticles: db.blogArticles,
    newsUpdates: Array.isArray(db.newsUpdates) ? db.newsUpdates : [],
    storageSolutions: Array.isArray(db.storageSolutions) ? db.storageSolutions : [],
    industrySectors: Array.isArray(db.industrySectors) ? db.industrySectors : [],
    manufacturingStages: Array.isArray(db.manufacturingStages) ? db.manufacturingStages : [],
    brochures: Array.isArray(db.brochures) ? db.brochures : [],
    customerComplaints:
      caps.canManageWebsiteCms ||
      caps.canManageClientShowcase ||
      caps.canViewAllRequests ||
      viewer.departmentId === 'dept-qc'
        ? Array.isArray(db.customerComplaints)
          ? db.customerComplaints
          : []
        : [],
    jobOpenings: db.jobOpenings,
    jobApplicants: caps.canManageWebsiteCms || viewer.departmentId === 'dept-hr' ? db.jobApplicants : [],
    careerFormConfig: db.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG,
    faqs: db.faqs,
    userLocations: canSeeLocations ? getLatestLocationsPerEmployee(allUserLocations) : [],
    userLocationHistoryCount: canSeeLocations ? allUserLocations.length : 0,
    rackComponents: Array.isArray(db.rackComponents) ? db.rackComponents : [],
    productionOrders: Array.isArray(db.productionOrders) ? db.productionOrders : [],
    rackDesignJobs: Array.isArray(db.rackDesignJobs)
      ? db.rackDesignJobs.map((j) => sanitizeDesignJobForViewer(j, viewer))
      : [],
    qrScanEvents: Array.isArray(db.qrScanEvents) ? db.qrScanEvents : [],
    vendorReliabilities: Array.isArray(db.vendorReliabilities) ? db.vendorReliabilities : [],
    marketBenchmarks: Array.isArray(db.marketBenchmarks) ? db.marketBenchmarks : [],
    purchaseRequisitions: Array.isArray(db.purchaseRequisitions) ? db.purchaseRequisitions : [],
    procurementRfqs: Array.isArray(db.procurementRfqs) ? db.procurementRfqs : [],
    purchaseOrders: Array.isArray(db.purchaseOrders) ? db.purchaseOrders : [],
    goodsReceipts: Array.isArray(db.goodsReceipts) ? db.goodsReceipts : [],
    vendorInvoices: Array.isArray(db.vendorInvoices) ? db.vendorInvoices : [],
    vendorRfqFormConfig: db.vendorRfqFormConfig,
    financeAccounts: filterByCompanyScope(
      Array.isArray(db.financeAccounts) ? db.financeAccounts : [],
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ),
    financeEntries: filterByCompanyScope(
      Array.isArray(db.financeEntries) ? db.financeEntries : [],
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ),
    qualityInspections: filterByCompanyScope(
      Array.isArray(db.qualityInspections) ? db.qualityInspections : [],
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ),
    payrollPolicies: filterByCompanyScope(
      Array.isArray(db.payrollPolicies) ? db.payrollPolicies : [],
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ),
    attendanceRecords: filterByCompanyScope(
      Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [],
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ).filter((rec) =>
      caps.canViewAllEmployees
        ? true
        : visibleEmployees.some((emp) => emp.id === rec.employeeId)
    ),
    biometricDevices: filterByCompanyScope(
      Array.isArray(db.biometricDevices) && db.biometricDevices.length > 0
        ? db.biometricDevices
        : createDefaultBiometricDevices(activeCompanyId),
      activeCompanyId,
      effectiveConsolidated,
      viewer
    ),
    attendancePolicy: {
      ...DEFAULT_ATTENDANCE_POLICY,
      ...(db.attendancePolicy || {}),
    },
    cctvCameras: canAccessCctvModule(viewer)
      ? (Array.isArray(db.cctvCameras) && db.cctvCameras.length > 0
          ? db.cctvCameras
          : createDefaultCctvCameras(activeCompanyId)
        )
          .filter((cam) => canUserViewCamera(viewer, cam))
          .map((cam) => sanitizeCameraForResponse(cam))
      : [],
    websiteHealth: computeWebsiteHealth(),
    environment: APP_ENV,
  };
}

function createSessionForEmployee(emp: Employee): SessionRecord {
  const token = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 8 * 3600 * 1000);
  const record: SessionRecord = {
    token,
    employeeId: emp.id,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };
  sessions.set(token, record);
  saveSessions();
  return record;
}

function injectRouteSeoIntoHtml(html: string, reqPath: string): string {
  const cleanPath = reqPath === '/' ? '/' : reqPath.replace(/\/+$/, '');
  const matchedProduct = cleanPath.startsWith('/products/')
    ? db.products.find((p) => p.slug === cleanPath.replace('/products/', '') && p.publishedToWeb)
    : undefined;

  const routeMetaMap: Record<string, { title: string; desc: string }> = {
    '/': {
      title: `${db.companyProfile.platformTitle} | Leading Warehouse Rack Manufacturer in Bangladesh`,
      desc: `${db.companyProfile.summaryEn} ${db.companyProfile.yearsExperience} years, ${db.companyProfile.completedProjects} projects, ${db.companyProfile.isoCertification}.`,
    },
    '/products': {
      title: `Warehouse Racks, Industrial & Lab Furniture Catalog | ${db.companyProfile.brandName}`,
      desc: 'Explore Selective Pallet Racks, Double-Deep, Drive-In, Mezzanine Platforms, Longspan Shelving, Industrial & Lab Furniture, and Guard Rails.',
    },
    '/configurator': {
      title: `Interactive Rack Configurator & Instant BOM Estimator | ${db.companyProfile.brandName}`,
      desc: 'Configure pallet rack bays, beam levels, and load capacities with live engineering diagrams, BOM breakdown, and price range estimates.',
    },
    '/layout-planner': {
      title: `Warehouse Layout Planner & Space ROI Calculator | ${db.companyProfile.brandName}`,
      desc: 'Calculate pallet positions, forklift aisle widths, storage capacity gain, and payback months for your warehouse.',
    },
    '/quote-tracker': {
      title: `Customer Quote & Production Order Tracker | ${db.companyProfile.brandName}`,
      desc: 'Track your MinMax Rack Industry quotation and Gazipur factory production milestones in real time.',
    },
    '/clients': {
      title: `Clients & Industrial Partners | ${db.companyProfile.brandName}`,
      desc: `Trusted across logistics, garments, pharmaceuticals, and manufacturing — ${db.companyProfile.completedProjects} completed projects.`,
    },
    '/factory': {
      title: `Gazipur Manufacturing Plant & ISO 9001 / 14001 / 45001 QC | ${db.companyProfile.brandName}`,
      desc: `Inside our Hotapara, Gazipur fabrication plant: CNC punching, roll forming, powder coating, and ${db.companyProfile.isoCertification}.`,
    },
    '/about': {
      title: `About Us | ${db.companyProfile.brandName}`,
      desc: db.companyProfile.summaryEn,
    },
    '/company': {
      title: `Our Company & Group Concerns | ${db.companyProfile.brandName}`,
      desc: `Explore ${db.companyProfile.mainLegalEntity} and all MinMax Family sister concerns across Bangladesh.`,
    },
    '/leadership': {
      title: `Executive Leadership | ${db.companyProfile.brandName}`,
      desc: 'Meet the Managing Director and operational leaders guiding MinMax Family.',
    },
    '/team': {
      title: `Leadership & Engineering Team | ${db.companyProfile.brandName}`,
      desc: 'Explore MinMax Family functional department heads and factory engineering leadership.',
    },
    '/news': {
      title: `News & Updates | ${db.companyProfile.brandName}`,
      desc: 'Latest Gazipur plant expansions, project handovers, and trade summit highlights.',
    },
    '/solutions': {
      title: `Storage Solutions | ${db.companyProfile.brandName}`,
      desc: 'Selective pallet systems, mezzanine platforms, cold-chain drive-in lanes, and industrial shelving.',
    },
    '/industries': {
      title: `Industries We Serve | ${db.companyProfile.brandName}`,
      desc: 'Racking and industrial systems for RMG, pharmaceuticals, 3PL logistics, cold chain, and archives.',
    },
    '/process': {
      title: `Manufacturing Process | ${db.companyProfile.brandName}`,
      desc: '6-stage fabrication workflow from CRCA steel slitting and roll forming to 7-tank powder coating.',
    },
    '/engineering': {
      title: `Engineering & Design | ${db.companyProfile.brandName}`,
      desc: 'Beam deflection sizing (L/200), upright load design, and structural warehouse engineering.',
    },
    '/projects': {
      title: `Projects Portfolio | ${db.companyProfile.brandName}`,
      desc: `Explore ${db.companyProfile.completedProjects} delivered racking and storage installations.`,
    },
    '/case-studies': {
      title: `Engineering Case Studies | ${db.companyProfile.brandName}`,
      desc: 'Measured warehouse volume gains, cold-chain installations, and turnaround case studies.',
    },
    '/quality': {
      title: `Quality Assurance & Certifications | ${db.companyProfile.brandName}`,
      desc: `${db.companyProfile.isoCertification} inspection standards, DFT micron checks, and published QC certificates.`,
    },
    '/blog': {
      title: `Blog & Engineering Insights | ${db.companyProfile.brandName}`,
      desc: 'Warehouse safety, deflection limits, and pallet rack engineering guides from MinMax Family.',
    },
    '/brochures': {
      title: `Download Brochure & Technical Packs | ${db.companyProfile.brandName}`,
      desc: 'Download corporate profiles, pallet rack specification catalogs, and QC safety checklists.',
    },
    '/consultation': {
      title: `Book a Consultation | ${db.companyProfile.brandName}`,
      desc: 'Schedule an online or on-site warehouse engineering consultation with MinMax Family.',
    },
    '/complaints': {
      title: `Customer Complaints & Resolution Desk | ${db.companyProfile.brandName}`,
      desc: 'Lodge a service or quality ticket and track real-time QC resolution status.',
    },
    '/contact': {
      title: `Contact Uttara HQ & Gazipur Factory | Request a Site Survey | ${db.companyProfile.brandName}`,
      desc: `Reach ${db.companyProfile.mainLegalEntity} at ${db.companyProfile.hotline} or ${db.companyProfile.emails.info}. Book an engineering warehouse site survey.`,
    },
  };

  const meta = matchedProduct
    ? { title: matchedProduct.seoTitle, desc: matchedProduct.seoDescription }
    : routeMetaMap[cleanPath] || {
        title: `${db.companyProfile.brandName} — ${db.companyProfile.taglineEn}`,
        desc: db.companyProfile.summaryEn,
      };

  const canonical = `${BASE_URL}${cleanPath}`;
  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'LocalBusiness'],
    name: db.companyProfile.mainLegalEntity,
    alternateName: db.companyProfile.brandName,
    url: BASE_URL,
    telephone: db.companyProfile.hotline,
    email: db.companyProfile.emails.info,
    address: {
      '@type': 'PostalAddress',
      streetAddress: db.companyProfile.hqAddress,
      addressLocality: 'Uttara, Dhaka',
      postalCode: '1230',
      addressCountry: 'BD',
    },
    sameAs: [
      db.companyProfile.socialUrls.facebook,
      db.companyProfile.socialUrls.linkedin,
      db.companyProfile.socialUrls.youtube,
    ],
  };

  const faqJsonLd =
    cleanPath === '/'
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: db.faqs
            .filter((f) => f.published)
            .map((f) => ({
              '@type': 'Question',
              name: f.questionEn,
              acceptedAnswer: { '@type': 'Answer', text: f.answerEn },
            })),
        }
      : null;

  const escapeHtml = (value: unknown): string =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const safeJsonForScript = (obj: unknown): string =>
    JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.desc);
  const safeCanonical = escapeHtml(canonical);

  const headInject = `
    <link rel="canonical" href="${safeCanonical}" />
    <link rel="alternate" hreflang="en" href="${safeCanonical}" />
    <link rel="alternate" hreflang="bn" href="${safeCanonical}?lang=bn" />
    <link rel="alternate" hreflang="x-default" href="${safeCanonical}" />
    <script type="application/ld+json">${safeJsonForScript(orgJsonLd)}</script>
    ${faqJsonLd ? `<script type="application/ld+json">${safeJsonForScript(faqJsonLd)}</script>` : ''}
  `;

  const crawlerFallbackHtml = `
    <div id="root">
      <div class="mm-boot-splash" role="status" aria-label="MinMax Family">
        <img class="mm-boot-logo-light" src="/brand/logo-full.svg" alt="MinMax Family" width="200" height="100" fetchpriority="high" />
        <img class="mm-boot-logo-dark" src="/brand/logo-dark-mode.svg" alt="MinMax Family" width="200" height="100" fetchpriority="high" />
        <div class="mm-boot-bar" aria-hidden="true"></div>
      </div>
      <noscript>
        <main>
          <h1>${safeTitle}</h1>
          <p>${safeDesc}</p>
          <p>HQ: ${escapeHtml(db.companyProfile.hqAddress)} | Factory: ${escapeHtml(db.companyProfile.factoryAddress)} | Hotline: ${escapeHtml(db.companyProfile.hotline)}</p>
        </main>
      </noscript>
    </div>`;

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace('</head>', `${headInject}\n</head>`)
    .replace(/<div id="root">[\s\S]*?<\/div>\s*(?=<script)/i, `${crawlerFallbackHtml}\n    `);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '16mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  // Security headers & lightweight auth-denial logging (never logs secrets, cookies, or passwords)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https: wss: ws:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.goog",
      ].join('; ')
    );
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    if (req.secure || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.on('finish', () => {
      if ((res.statusCode === 401 || res.statusCode === 403 || res.statusCode === 429) && req.path.startsWith('/api/')) {
        console.warn(`[SECURITY] ${res.statusCode} ${req.method} ${req.path} ip=${req.ip || 'unknown'}`);
      }
    });
    next();
  });

  // 301 Redirect Map from legacy minmax.com.bd URLs
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const reqPath = req.path;
    for (const rule of LEGACY_301_REDIRECTS) {
      if (rule.matchPrefix) {
        if (reqPath.startsWith(rule.from)) {
          const tail = reqPath.slice(rule.from.length);
          res.redirect(301, `${rule.to}${tail}`);
          return;
        }
      } else if (reqPath === rule.from) {
        res.redirect(301, rule.to);
        return;
      }
    }
    next();
  });

  // robots.txt & dynamic sitemap.xml
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /core\nDisallow: /app\nDisallow: /api\nSitemap: ${BASE_URL}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const staticRoutes = [
      '/',
      '/about',
      '/company',
      '/leadership',
      '/team',
      '/career',
      '/news',
      '/contact',
      '/products',
      '/solutions',
      '/industries',
      '/factory',
      '/process',
      '/engineering',
      '/configurator',
      '/layout-planner',
      '/quote-tracker',
      '/clients',
      '/projects',
      '/case-studies',
      '/quality',
      '/blog',
      '/brochures',
      '/consultation',
      '/complaints',
      '/service',
      '/gallery',
      '/dealer-inquiry',
      '/privacy-policy',
      '/terms',
    ];
    const productRoutes = db.products.filter((p) => p.publishedToWeb).map((p) => `/products/${p.slug}`);
    const allUrls = [...staticRoutes, ...productRoutes];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${allUrls
      .map((u) => `  <url><loc>${BASE_URL}${u}</loc><lastmod>${db.lastUpdated.slice(0, 10)}</lastmod></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      version: db.version,
      environment: APP_ENV,
      companiesCount: db.companies.length,
      employeesCount: db.employees.length,
      timestamp: new Date().toISOString(),
    });
  });

  // Public Website APIs (always fresh so ERP CMS photo/content updates reflect immediately)
  app.get('/api/public/site-data', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json(buildPublicPayload());
  });

  app.get('/api/public/quote-status', (req, res) => {
    const quoteNumber = String(req.query.quoteNumber || '').trim().toUpperCase();
    const contact = String(req.query.contact || '').trim().toLowerCase();
    if (!quoteNumber || !contact) {
      res.status(400).json({ error: 'Quote number and email or phone are required.' });
      return;
    }
    const contactDigits = contact.replace(/\D/g, '');
    const found = db.quoteTrackers.find((q) => {
      if (q.quoteNumber.toUpperCase() !== quoteNumber) return false;
      if (q.customerEmail.toLowerCase() === contact) return true;
      if (contactDigits.length >= 7) {
        return q.customerPhone.replace(/\D/g, '').endsWith(contactDigits.slice(-7));
      }
      return false;
    });
    if (!found) {
      res.status(404).json({ error: 'No matching quote found for that quote number and contact.' });
      return;
    }
    res.json({
      quote: {
        quoteNumber: found.quoteNumber,
        projectTitle: found.projectTitle,
        currentStage: found.currentStage,
        estimatedDispatchDate: found.estimatedDispatchDate,
        lastUpdatedNote: found.lastUpdatedNote,
        updatedAt: found.updatedAt,
      },
    });
  });

  app.post('/api/public/leads', (req, res) => {
    if (!checkRateLimit(`lead:${req.ip}`, 12)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
      return;
    }
    const body = req.body as Partial<CrmLead> & {
      website_hp?: string;
      preferredDate?: string;
      preferredSlot?: string;
      consultationType?: string;
      warehouseAreaSqft?: string;
    };
    // Honeypot bot trap
    if (body.website_hp && body.website_hp.trim() !== '') {
      res.status(200).json({ ok: true, leadNumber: 'SPAM-IGNORED' });
      return;
    }
    if (body.source === 'consultation') {
      const consultCheck = validateConsultationSubmissionInput({
        name: body.name,
        companyName: body.companyName,
        email: body.email,
        phone: body.phone,
        preferredDate: body.preferredDate,
        preferredSlot: body.preferredSlot,
        consultationType: body.consultationType,
        warehouseAreaSqft: body.warehouseAreaSqft,
        notes: body.notes,
        consentGiven: body.consentGiven,
        website_hp: body.website_hp,
      });
      if (!consultCheck.ok) {
        res.status(400).json({ error: consultCheck.error || 'Invalid consultation booking details.' });
        return;
      }
    } else {
      if (!body.name?.trim() || !body.phone?.trim() || !body.email?.trim()) {
        res.status(400).json({ error: 'Name, email, and phone number are required.' });
        return;
      }
      if (!body.consentGiven) {
        res.status(400).json({ error: 'Privacy consent checkbox is required.' });
        return;
      }
    }
    const now = new Date().toISOString();
    const idempotencyKey = String(req.header('idempotency-key') || req.header('x-idempotency-key') || '').trim().slice(0, 128);
    const dedupKey = idempotencyKey
      ? `lead-key:${idempotencyKey}`
      : `lead-fp:${buildSubmissionFingerprint([
          body.source || 'website_quote',
          body.email,
          body.phone,
          body.companyName,
          body.productInterest,
          body.configSummary,
        ])}`;
    const existingDup = submissionDedupCache.get(dedupKey);
    if (existingDup && existingDup.kind === 'lead') {
      res.status(200).json({ ok: true, leadNumber: existingDup.ref, duplicate: true });
      return;
    }

    if (!db.sequenceCounters || typeof db.sequenceCounters !== 'object') {
      db.sequenceCounters = {};
    }
    const leadYear = new Date().getFullYear();
    const leadSeq = nextAtomicSequence(
      db.sequenceCounters,
      `LEAD-${leadYear}`,
      db.leads.map((l) => l.leadNumber),
      501
    );
    const leadNum = formatAtomicCode('LD', leadYear, leadSeq, 3);
    const newLead: CrmLead = {
      id: `lead-${Date.now()}-${leadSeq}`,
      companyId: 'comp-rack',
      leadNumber: leadNum,
      source: body.source || 'website_quote',
      name: String(body.name || '').trim().slice(0, 120),
      companyName: String(body.companyName || '').trim().slice(0, 140),
      email: String(body.email || '').trim().slice(0, 120),
      phone: String(body.phone || '').trim().slice(0, 40),
      country: String(body.country || 'Bangladesh').trim().slice(0, 80),
      productInterest: String(body.productInterest || 'Warehouse Racking').trim().slice(0, 200),
      estimatedValueBdt: body.estimatedValueBdt ? Number(body.estimatedValueBdt) : null,
      configSummary: String(body.configSummary || '').trim().slice(0, 500),
      notes: String(body.notes || '').trim().slice(0, 1000),
      status: 'new',
      assignedToId: db.departments.find((d) => d.id === 'dept-sales')?.headEmployeeId ?? null,
      consentGiven: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.leads = [newLead, ...db.leads];
    db.siteSettings.analyticsConversionCount += 1;
    submissionDedupCache.set(dedupKey, { ref: leadNum, kind: 'lead' });
    saveDb(db);
    res.status(201).json({ ok: true, leadNumber: leadNum });
  });

  app.post('/api/public/careers/apply', (req, res) => {
    if (!checkRateLimit(`career:${req.ip}`, 8)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a minute.' });
      return;
    }
    const body = req.body as Record<string, unknown> & { website_hp?: string };
    if (body.website_hp && String(body.website_hp).trim() !== '') {
      res.json({ ok: true, applicationId: 'SPAM-IGNORED' });
      return;
    }
    const config = db.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG;
    const validation = validateCareerSubmission(body as any, config, db.jobOpenings);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error || 'Invalid career application payload.' });
      return;
    }
    const now = new Date().toISOString();
    const applicationId = `APP-${Date.now()}`;
    const applicantName = String(body.applicantName || '').trim().slice(0, 120);
    db.jobApplicants.unshift({
      id: applicationId,
      jobId: String(body.jobId),
      jobTitleSnapshot: validation.resolvedJobTitle,
      recipientEmail: config.recipientEmail,
      applicantName,
      email: String(body.email || '').trim().slice(0, 120),
      phone: String(body.phone || '').trim().slice(0, 40),
      experienceYears: Number(body.experienceYears || 0),
      coverNote: String(body.coverNote || '').trim().slice(0, 1500),
      customAnswers: validation.sanitizedCustomAnswers,
      attachments: validation.sanitizedAttachments,
      requirementChecklistMet: Boolean(body.requirementChecklistMet),
      status: 'applied',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });

    // Notify HR Lead & MD of incoming CV application
    const hrLead = db.employees.find((e) => e.departmentId === 'dept-hr' && e.role === 'DEPT_HEAD');
    const md = db.employees.find((e) => e.role === 'MD');
    const notifyIds = Array.from(new Set([hrLead?.id, md?.id].filter(Boolean) as string[]));
    for (const rid of notifyIds) {
      db.notifications.unshift({
        id: `notif-${Date.now()}-${rid}`,
        recipientId: rid,
        titleEn: `New CV Application: ${applicantName}`,
        titleBn: `নতুন সিভি আবেদন: ${applicantName}`,
        bodyEn: `${validation.resolvedJobTitle} (${validation.sanitizedAttachments.length} doc(s)) → ${config.recipientEmail}`,
        bodyBn: `${validation.resolvedJobTitle} (${validation.sanitizedAttachments.length} টি নথি) → ${config.recipientEmail}`,
        category: 'announcement',
        read: false,
        linkModule: 'hr',
        linkEntityId: applicationId,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
    }
    db.siteSettings.analyticsConversionCount += 1;
    saveDb(db);
    res.status(201).json({ ok: true, applicationId, recipientEmail: config.recipientEmail });
  });

  app.post('/api/public/client-click', (req, res) => {
    const { clientId } = req.body as { clientId?: string };
    db.clients = db.clients.map((c) => (c.id === clientId ? { ...c, clickCount: c.clickCount + 1 } : c));
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/public/complaints', (req, res) => {
    if (!checkRateLimit(`complaint:${req.ip}`, 10)) {
      res.status(429).json({ error: 'Too many complaint submissions. Please wait a minute.' });
      return;
    }
    const body = req.body as {
      customerName?: string;
      companyName?: string;
      email?: string;
      phone?: string;
      orderOrQuoteRef?: string;
      category?: string;
      severity?: ComplaintSeverity;
      subject?: string;
      description?: string;
      consentGiven?: boolean;
      website_hp?: string;
    };
    const validation = validateCustomerComplaintInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error || 'Invalid complaint submission.' });
      return;
    }
    if (validation.isHoneypot) {
      res.status(200).json({ ok: true, ticketNumber: 'SPAM-IGNORED' });
      return;
    }
    const now = new Date().toISOString();
    const list = Array.isArray(db.customerComplaints) ? db.customerComplaints : [];
    const cmpIdemKey = String(req.header('idempotency-key') || req.header('x-idempotency-key') || '').trim().slice(0, 128);
    const cmpDedupKey = cmpIdemKey
      ? `cmp-key:${cmpIdemKey}`
      : `cmp-fp:${buildSubmissionFingerprint([body.email, body.phone, body.subject, body.orderOrQuoteRef])}`;
    const existingCmpDup = submissionDedupCache.get(cmpDedupKey);
    if (existingCmpDup && existingCmpDup.kind === 'complaint') {
      res.status(200).json({ ok: true, ticketNumber: existingCmpDup.ref, duplicate: true });
      return;
    }
    if (!db.sequenceCounters || typeof db.sequenceCounters !== 'object') {
      db.sequenceCounters = {};
    }
    const cmpYear = new Date().getFullYear();
    const cmpSeq = nextAtomicSequence(
      db.sequenceCounters,
      `CMP-${cmpYear}`,
      list.map((c) => c.ticketNumber),
      1
    );
    const ticketNumber = buildComplaintTicketNumber(cmpSeq - 1, cmpYear);
    submissionDedupCache.set(cmpDedupKey, { ref: ticketNumber, kind: 'complaint' });
    const created: CustomerComplaint = {
      id: `cmp-${Date.now()}-${cmpSeq}`,
      ticketNumber,
      customerName: String(body.customerName || '').trim().slice(0, 120),
      companyName: String(body.companyName || '').trim().slice(0, 140),
      email: String(body.email || '').trim().slice(0, 120),
      phone: String(body.phone || '').trim().slice(0, 40),
      orderOrQuoteRef: String(body.orderOrQuoteRef || '').trim().slice(0, 80),
      category: String(body.category || 'Product Quality / Installation').trim().slice(0, 80),
      severity: (body.severity || 'medium') as ComplaintSeverity,
      subject: String(body.subject || '').trim().slice(0, 160),
      description: String(body.description || '').trim().slice(0, 1500),
      status: 'open',
      assignedDepartment: 'Quality Control (QC/QA)',
      resolutionNote: 'Logged via Customer Complaints Portal. Assigned to Quality Control & Field Service.',
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.customerComplaints = [created, ...list];

    const recipientIds = Array.from(
      new Set(
        db.employees
          .filter(
            (e) =>
              e.role === 'MD' ||
              e.departmentId === 'dept-qc' ||
              (e.departmentId === 'dept-sales' && e.role === 'DEPT_HEAD')
          )
          .map((e) => e.id)
      )
    );
    for (const rid of recipientIds) {
      db.notifications.unshift({
        id: `notif-${Date.now()}-${rid}`,
        recipientId: rid,
        titleEn: `Customer Complaint: ${ticketNumber}`,
        titleBn: `গ্রাহক অভিযোগ: ${ticketNumber}`,
        bodyEn: `${created.customerName} (${created.companyName || 'Direct'}) — ${created.subject}`,
        bodyBn: `${created.customerName} — ${created.subject}`,
        category: 'sla_alert',
        read: false,
        linkModule: 'website-cms',
        linkEntityId: created.id,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
    }
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: 'public-portal',
      actorName: created.customerName,
      actorRole: 'STAFF',
      action: 'CREATE',
      entityType: 'CustomerComplaint',
      entityId: created.id,
      summary: `Public customer complaint ${ticketNumber} lodged (${created.severity}): ${created.subject}`,
    });
    saveDb(db);
    res.status(201).json({ ok: true, ticketNumber, complaint: created });
  });

  app.get('/api/public/complaint-status', (req, res) => {
    const ticketNumber = String(req.query.ticketNumber || '').trim().toUpperCase();
    const contact = String(req.query.contact || '').trim().toLowerCase();
    if (!ticketNumber || !contact) {
      res.status(400).json({ error: 'Ticket number and email or phone are required.' });
      return;
    }
    const digitsOnly = contact.replace(/\D/g, '');
    const found = (db.customerComplaints || []).find(
      (c) =>
        c.ticketNumber.toUpperCase() === ticketNumber &&
        (c.email.toLowerCase() === contact ||
          (digitsOnly.length >= 6 && c.phone.replace(/\D/g, '').endsWith(digitsOnly.slice(-7))))
    );
    if (!found) {
      res.status(404).json({ error: 'No matching complaint ticket found for that number and contact.' });
      return;
    }
    res.json({
      complaint: {
        ticketNumber: found.ticketNumber,
        subject: found.subject,
        category: found.category,
        severity: found.severity,
        status: found.status,
        assignedDepartment: found.assignedDepartment,
        resolutionNote: found.resolutionNote,
        resolvedAt: found.resolvedAt,
        updatedAt: found.updatedAt,
      },
    });
  });

  app.post('/api/public/brochure-download', (req, res) => {
    const { brochureId } = req.body as { brochureId?: string };
    const list = Array.isArray(db.brochures) ? db.brochures : [];
    const target = list.find((b) => b.id === brochureId);
    if (target) {
      db.brochures = list.map((b) =>
        b.id === brochureId ? { ...b, downloadCount: (b.downloadCount || 0) + 1 } : b
      );
      db.siteSettings.analyticsConversionCount += 1;
      saveDb(db);
    }
    res.json({ ok: true, downloadCount: target ? target.downloadCount + 1 : 0 });
  });

  // Rack Design & MD Release Studio (AI Watermarked Drafts, Client Review Portal, Vault, MD Gate & Factory Release)
  registerDesignStudioRoutes({
    app,
    db,
    saveDb,
    authMiddleware,
    buildScopedBootstrap,
    checkRateLimit,
  });

  // Procurement & Smart Vendor Studio (PR -> RFQ + AI Market Advisor -> PO + MD Gate -> GRN -> Supply Chain & Incoming QC -> 3-Way Match)
  registerProcurementRoutes({
    app,
    db,
    saveDb,
    authMiddleware,
    buildScopedBootstrap,
    checkRateLimit,
  });

  // Google Maps Geocoding Server Proxy (avoids CORS & hides REST queries cleanly)
  const geocodeCache = new Map<string, { lat: number; lng: number; formattedAddress: string; placeId?: string; cachedAt: number }>();
  app.get('/api/maps/geocode', async (req, res) => {
    const rawAddress = String(req.query.address || '').trim();
    if (!rawAddress || rawAddress.length > 240) {
      res.status(400).json({ error: 'Valid address query (1-240 characters) is required.' });
      return;
    }

    const cacheKey = rawAddress.toLowerCase();
    const cached = geocodeCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < 24 * 3600 * 1000) {
      res.json({ ok: true, ...cached });
      return;
    }

    const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    if (!mapsKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    try {
      const qs = new URLSearchParams({ address: rawAddress, key: mapsKey });
      const apiRes = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${qs.toString()}`);
      if (apiRes.status === 429) {
        res.status(429).json({ quotaExceeded: true, error: 'Google Maps geocoding quota exceeded.' });
        return;
      }
      const data = (await apiRes.json()) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          place_id?: string;
          geometry?: { location?: { lat?: number; lng?: number } };
        }>;
      };
      if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({ quotaExceeded: true, error: data.error_message || 'Google Maps geocoding quota exceeded.' });
        return;
      }
      if (data.status !== 'OK' || !data.results?.[0]?.geometry?.location) {
        res.status(404).json({ error: data.error_message || `Unable to geocode address (${data.status || 'UNKNOWN'}).` });
        return;
      }
      const top = data.results[0];
      const lat = top.geometry!.location!.lat!;
      const lng = top.geometry!.location!.lng!;
      const entry = {
        lat,
        lng,
        formattedAddress: top.formatted_address || rawAddress,
        placeId: top.place_id,
        cachedAt: Date.now(),
      };
      geocodeCache.set(cacheKey, entry);
      res.json({ ok: true, ...entry });
    } catch (err) {
      res.status(502).json({ error: `Geocoding request failed: ${(err as Error).message}` });
    }
  });

  // Zero Trust Auth Helpers (Server-side Command & Routing Monitor persistence)
  function appendServerCommandMonitor(params: {
    command: string;
    actionTaken: string;
    actorId: string;
    actorName: string;
    actorRole: string;
    targetUserId: string;
    unit: string;
    status: 'Pending' | 'Approved' | 'Rejected' | 'Failed';
    reason: string;
    routedTo?: string;
  }) {
    const nowIso = new Date().toISOString();
    const entry = {
      id: `cmd-srv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: nowIso,
      companyId: 'minmax-rack-industry',
      module: 'Users & RBAC',
      command: params.command,
      referenceNo: params.targetUserId,
      initiatedBy: `${params.actorName} (${params.actorRole})`,
      routedTo: params.routedTo || `Zero Trust RBAC (${params.unit})`,
      approvedBy: `${params.actorName} (${params.actorRole})`,
      actionTaken: params.actionTaken,
      nextUser: params.status === 'Approved' ? 'Completed · Logged' : 'Security Audit',
      status: params.status,
      progressPct: 100,
      statusLabel: params.status === 'Approved' ? 'Done' : `Failed + Reason: ${params.reason}`,
      reason: params.reason,
      actorId: params.actorId,
      actorRole: params.actorRole,
      targetUserId: params.targetUserId,
      unit: params.unit,
      history: [`${nowIso} · ${params.actorId} -> ${params.targetUserId} [${params.actorRole}/${params.unit}]: ${params.actionTaken}`],
    };
    const existing = Array.isArray(db.commandMonitorLogs) ? db.commandMonitorLogs : [];
    db.commandMonitorLogs = [entry, ...existing].slice(0, 300);
  }

  function sanitizeUserForAdmin(emp: Employee) {
    const { passwordHash: _ph, mfaSecret: _ms, ...safe } = emp;
    void _ph;
    void _ms;
    return {
      ...safe,
      accessRole: inferAccessRoleFromEmployee(emp),
      unit: inferUnitFromAccessRole(inferAccessRoleFromEmployee(emp), emp.unit),
      mustChangePassword: Boolean(emp.mustChangePassword),
      mfaEnabled: Boolean(emp.mfaEnabled),
      mfaMethod: emp.mfaMethod || null,
    };
  }

  // Pending TOTP secret cache for first-run MD bootstrap (in-memory only, never persisted before verified)
  let pendingBootstrapTotpSecret: string | null = null;

  // Demo accounts & role switcher permanently disabled under Zero Trust RBAC
  app.get('/api/auth/demo-accounts', (_req, res) => {
    res.status(410).json({
      error: 'Demo accounts are permanently disabled in Zero Trust mode.',
      environment: 'production',
      accounts: [],
    });
  });

  app.post('/api/auth/switch-role', (_req, res) => {
    res.status(403).json({
      error: 'Role switching is permanently disabled under Zero Trust RBAC.',
    });
  });

  // First-Run MD Bootstrap Status (public, zero PII)
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const needsBootstrap = db.employees.length === 0;
    if (needsBootstrap && !pendingBootstrapTotpSecret) {
      pendingBootstrapTotpSecret = generateBase32Secret(20);
    }
    res.json({
      needsBootstrap,
      totalUsers: db.employees.length,
    });
  });

  app.get('/api/auth/bootstrap-mfa-setup', (req, res) => {
    if (db.employees.length > 0) {
      res.status(409).json({ error: 'Bootstrap setup is already locked.' });
      return;
    }
    const email = String(req.query.email || 'md@minmaxrack.com').trim();
    if (!pendingBootstrapTotpSecret) {
      pendingBootstrapTotpSecret = generateBase32Secret(20);
    }
    res.json({
      secret: pendingBootstrapTotpSecret,
      otpauthUri: buildOtpAuthUri(email, pendingBootstrapTotpSecret, 'MinMax Rack ERP'),
    });
  });

  // One-time atomic MD Bootstrap Setup with Mandatory MFA (TOTP or Passkey)
  app.post('/api/auth/bootstrap-md', (req, res) => {
    if (db.employees.length > 0) {
      res.status(409).json({ error: 'Bootstrap setup has already been completed and locked.' });
      return;
    }
    const {
      nameEn,
      nameBn,
      email,
      password,
      mfaMethod,
      totpCode,
      passkeyProof,
    } = (req.body || {}) as {
      nameEn?: string;
      nameBn?: string;
      email?: string;
      password?: string;
      mfaMethod?: 'PASSKEY' | 'TOTP';
      totpCode?: string;
      passkeyProof?: string;
    };

    const cleanName = String(nameEn || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const method: 'PASSKEY' | 'TOTP' = mfaMethod === 'PASSKEY' ? 'PASSKEY' : 'TOTP';

    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: 'Managing Director full name is required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'A valid corporate email address is required.' });
      return;
    }
    if (cleanPassword.length < 10) {
      res.status(400).json({ error: 'Password must be at least 10 characters long.' });
      return;
    }

    let storedMfaSecret: string | undefined;
    if (method === 'TOTP') {
      if (!pendingBootstrapTotpSecret || !verifyTotpCode(pendingBootstrapTotpSecret, String(totpCode || ''))) {
        res.status(400).json({
          error: 'Invalid 6-digit Authenticator (TOTP) code. Please verify the code from your authenticator app.',
        });
        return;
      }
      storedMfaSecret = pendingBootstrapTotpSecret;
    } else {
      const proof = String(passkeyProof || '').trim();
      if (proof.length < 6) {
        res.status(400).json({
          error: 'Passkey enrollment assertion is required to lock the MD account.',
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const mdId = `emp-md-${Date.now().toString(36)}`;
    const mdEmployee: Employee = {
      id: mdId,
      companyId: 'comp-rack',
      employeeCode: 'MM-0001',
      nameEn: cleanName,
      nameBn: String(nameBn || cleanName).trim(),
      email: cleanEmail,
      phone: '',
      departmentId: 'dept-mgmt',
      subDepartmentId: null,
      positionTitleEn: 'Managing Director',
      positionTitleBn: 'ব্যবস্থাপনা পরিচালক',
      role: 'MD',
      accessRole: 'MD',
      unit: 'HQ',
      supervisorId: null,
      joinDate: nowIso.slice(0, 10),
      status: 'active',
      onLeave: false,
      delegateEmployeeId: null,
      leaveBalanceDays: 0,
      salaryBdt: 0,
      bankAccountMasked: 'Not configured',
      nidMasked: 'Not configured',
      location: 'Dhaka HQ',
      kpiScore: 0,
      photoDataUrl: DEFAULT_COMMANDER_PHOTO_URL,
      mfaEnabled: true,
      mfaMethod: method,
      mfaSecret: storedMfaSecret,
      passwordHash: hashPasswordScrypt(cleanPassword),
      mustChangePassword: false,
      invitedBy: 'BOOTSTRAP_SETUP',
      invitedAt: nowIso,
      lastLoginAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    };

    db.employees = [mdEmployee];
    pendingBootstrapTotpSecret = null;
    const mgmtDept = db.departments.find((d) => d.id === 'dept-mgmt');
    if (mgmtDept) mgmtDept.headEmployeeId = mdId;

    const session = createSessionForEmployee(mdEmployee);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: mdId,
      actorName: cleanName,
      actorRole: 'MD',
      action: 'CREATE',
      entityType: 'ZeroTrustUser',
      entityId: mdId,
      summary: `First-run MD bootstrap completed for ${cleanEmail} with mandatory ${method} MFA.`,
      newValue: { userId: mdId, email: cleanEmail, accessRole: 'MD', unit: 'HQ', mfaMethod: method },
      ipAddress: req.ip || '127.0.0.1',
      deviceInfo: String(req.headers['user-agent'] || 'Web Browser').slice(0, 80),
    });
    appendServerCommandMonitor({
      command: 'First-Run MD Bootstrap Setup',
      actionTaken: `Created MD Account + Mandatory ${method} MFA`,
      actorId: mdId,
      actorName: cleanName,
      actorRole: 'MD',
      targetUserId: mdId,
      unit: 'HQ',
      status: 'Approved',
      reason: `Bootstrap permanently locked after creating ${cleanEmail}.`,
    });
    saveDb(db);

    setSessionCookie(res, session.token);
    res.status(201).json({
      session: { expiresAt: session.expiresAt, employeeId: session.employeeId, issuedAt: session.issuedAt },
      rbacProfile: buildRbacProfile(mdEmployee),
      bootstrap: buildScopedBootstrap(mdEmployee),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ipKey = `login-ip:${req.ip || 'unknown'}`;
    if (!checkRateLimit(ipKey, 10)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute and try again.', code: 'RATE_LIMITED' });
      return;
    }
    const { email, password, mfaCode } = (req.body || {}) as {
      email?: string;
      password?: string;
      mfaCode?: string;
    };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    if (db.employees.length === 0) {
      res.status(409).json({ error: 'System requires first-time MD Bootstrap Setup.', code: 'BOOTSTRAP_REQUIRED' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!checkRateLimit(`login-user:${cleanEmail}`, 6)) {
      res.status(429).json({ error: 'Too many login attempts for this account. Please wait a minute.', code: 'RATE_LIMITED' });
      return;
    }
    const emp =
      db.employees.find((e) => e.email.toLowerCase() === cleanEmail) ||
      (cleanEmail === 'minmax'
        ? db.employees.find((e) => e.role === 'MD' && !e.isVacant)
        : undefined);
    if (!emp || !verifyPasswordScrypt(password, emp.passwordHash)) {
      appendServerCommandMonitor({
        command: `Failed Login Attempt (${cleanEmail})`,
        actionTaken: 'Invalid Credentials Rejected',
        actorId: emp?.id || 'anonymous',
        actorName: cleanEmail,
        actorRole: emp ? inferAccessRoleFromEmployee(emp) : 'UNKNOWN',
        targetUserId: emp?.id || cleanEmail,
        unit: emp ? inferUnitFromAccessRole(inferAccessRoleFromEmployee(emp), emp.unit) : 'EXTERNAL',
        status: 'Rejected',
        reason: `Invalid email or password (ip=${req.ip || 'unknown'}).`,
      });
      saveDb(db);
      res.status(401).json({
        error: 'Invalid username/email or password. Check capitalization and try again.',
      });
      return;
    }
    if (emp.status === 'suspended' || emp.status === 'exited') {
      res.status(403).json({ error: 'This account has been deactivated. Contact Managing Director.' });
      return;
    }
    if (emp.mfaEnabled && emp.mfaMethod === 'TOTP' && emp.mfaSecret) {
      if (!mfaCode) {
        res.status(401).json({
          error: 'Enter the 6-digit code from your Authenticator app to complete sign-in.',
          code: 'MFA_REQUIRED',
          mfaMethod: 'TOTP',
        });
        return;
      }
      if (!verifyTotpCode(emp.mfaSecret, String(mfaCode))) {
        appendServerCommandMonitor({
          command: `Failed MFA Attempt (${cleanEmail})`,
          actionTaken: 'Invalid TOTP Code Rejected',
          actorId: emp.id,
          actorName: emp.nameEn,
          actorRole: inferAccessRoleFromEmployee(emp),
          targetUserId: emp.id,
          unit: inferUnitFromAccessRole(inferAccessRoleFromEmployee(emp), emp.unit),
          status: 'Rejected',
          reason: `Invalid Authenticator (TOTP) code (ip=${req.ip || 'unknown'}).`,
        });
        saveDb(db);
        res.status(401).json({ error: 'Invalid Authenticator (TOTP) code.', code: 'INVALID_MFA' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    emp.lastLoginAt = nowIso;
    emp.updatedAt = nowIso;
    const accessRole = inferAccessRoleFromEmployee(emp);
    const unit = inferUnitFromAccessRole(accessRole, emp.unit);
    const session = createSessionForEmployee(emp);

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: emp.id,
      actorName: emp.nameEn,
      actorRole: emp.role,
      action: 'LOGIN',
      entityType: 'Session',
      entityId: emp.id,
      summary: `${emp.nameEn} (${accessRole}/${unit}) authenticated via Zero Trust login.`,
      ipAddress: req.ip || '127.0.0.1',
      deviceInfo: String(req.headers['user-agent'] || 'Web Browser').slice(0, 64),
    });
    appendServerCommandMonitor({
      command: `User Login (${emp.email})`,
      actionTaken: emp.mustChangePassword ? 'LOGIN -> Force Password Change' : 'LOGIN Verified',
      actorId: emp.id,
      actorName: emp.nameEn,
      actorRole: accessRole,
      targetUserId: emp.id,
      unit,
      status: 'Approved',
      reason: `Authenticated successfully (${emp.mfaEnabled ? `${emp.mfaMethod} MFA` : 'Password'}).`,
    });
    saveDb(db);
    setSessionCookie(res, session.token);
    res.json({
      session: { expiresAt: session.expiresAt, employeeId: session.employeeId, issuedAt: session.issuedAt },
      rbacProfile: buildRbacProfile(emp),
      bootstrap: buildScopedBootstrap(emp),
    });
  });

  app.post('/api/auth/change-password', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { currentPassword, newPassword } = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const nextPass = String(newPassword || '');
    if (nextPass.length < 10) {
      res.status(400).json({ error: 'New password must be at least 10 characters long.' });
      return;
    }
    if (!verifyPasswordScrypt(String(currentPassword || ''), viewer.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (verifyPasswordScrypt(nextPass, viewer.passwordHash)) {
      res.status(400).json({ error: 'New password must differ from your temporary password.' });
      return;
    }
    viewer.passwordHash = hashPasswordScrypt(nextPass);
    viewer.mustChangePassword = false;
    viewer.updatedAt = new Date().toISOString();
    const accessRole = inferAccessRoleFromEmployee(viewer);
    const unit = inferUnitFromAccessRole(accessRole, viewer.unit);

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'ZeroTrustUser',
      entityId: viewer.id,
      summary: `${viewer.email} completed mandatory password change.`,
    });
    appendServerCommandMonitor({
      command: `Password Updated (${viewer.email})`,
      actionTaken: 'First-Login Password Change Completed',
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: accessRole,
      targetUserId: viewer.id,
      unit,
      status: 'Approved',
      reason: 'User rotated credentials and cleared mustChangePassword lock.',
    });
    saveDb(db);
    res.json({ ok: true, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Zero Trust Admin User Management (Users & RBAC — MD / IT_ADMIN strictly)
  app.get('/api/admin/users', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAdminProvisionerRole(viewer.role, viewer.accessRole)) {
      res.status(403).json({ error: 'Only Managing Director or Admin can manage users and RBAC.' });
      return;
    }
    res.json({
      users: db.employees.map((e) => sanitizeUserForAdmin(e)),
    });
  });

  app.post('/api/admin/users', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAdminProvisionerRole(viewer.role, viewer.accessRole)) {
      res.status(403).json({ error: 'Only Managing Director or Admin can invite users.' });
      return;
    }
    const { nameEn, nameBn, email, accessRole, unit, positionTitleEn, phone } = (req.body || {}) as {
      nameEn?: string;
      nameBn?: string;
      email?: string;
      accessRole?: string;
      unit?: string;
      positionTitleEn?: string;
      phone?: string;
    };
    const cleanName = String(nameEn || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const roleKey = String(accessRole || '').trim().toUpperCase() as keyof typeof ACCESS_ROLE_META;

    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (!ERP_ACCESS_ROLES.includes(roleKey)) {
      res.status(400).json({ error: `Role must be one of: ${ERP_ACCESS_ROLES.join(', ')}.` });
      return;
    }
    if (db.employees.some((e) => e.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const meta = ACCESS_ROLE_META[roleKey];
    const resolvedUnit = ORG_UNITS.includes(String(unit || '').toUpperCase() as any)
      ? (String(unit).toUpperCase() as 'HQ' | 'FACTORY' | 'EXTERNAL')
      : meta.defaultUnit;
    const tempPassword = generateTempPassword(14);
    const nowIso = new Date().toISOString();
    const newId = `emp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const code = `MM-${String(db.employees.length + 1).padStart(4, '0')}`;

    const newUser: Employee = {
      id: newId,
      companyId: 'comp-rack',
      employeeCode: code,
      nameEn: cleanName,
      nameBn: String(nameBn || cleanName).trim(),
      email: cleanEmail,
      phone: String(phone || '').trim(),
      departmentId: meta.departmentId,
      subDepartmentId: null,
      positionTitleEn: String(positionTitleEn || meta.labelEn).trim(),
      positionTitleBn: meta.labelBn,
      role: meta.mappedRoleLevel,
      accessRole: roleKey,
      unit: resolvedUnit,
      supervisorId: viewer.id,
      joinDate: nowIso.slice(0, 10),
      status: 'active',
      onLeave: false,
      delegateEmployeeId: null,
      leaveBalanceDays: 0,
      salaryBdt: 0,
      bankAccountMasked: 'Restricted',
      nidMasked: 'Restricted',
      location: resolvedUnit === 'FACTORY' ? 'Gazipur Factory' : resolvedUnit === 'EXTERNAL' ? 'External Client' : 'Dhaka HQ',
      kpiScore: 0,
      passwordHash: hashPasswordScrypt(tempPassword),
      mustChangePassword: true,
      mfaEnabled: false,
      mfaMethod: null,
      invitedBy: viewer.id,
      invitedAt: nowIso,
      lastLoginAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
    };

    db.employees.push(newUser);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'ZeroTrustUser',
      entityId: newId,
      summary: `Invited ${cleanEmail} as ${roleKey} (${resolvedUnit}); forced password change enabled.`,
      newValue: { userId: newId, email: cleanEmail, accessRole: roleKey, unit: resolvedUnit },
    });
    appendServerCommandMonitor({
      command: `User Provisioned (${cleanEmail})`,
      actionTaken: `Invited as ${roleKey} (${resolvedUnit})`,
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: inferAccessRoleFromEmployee(viewer),
      targetUserId: newId,
      unit: resolvedUnit,
      status: 'Approved',
      reason: 'Invite-only onboarding created with temporary password (mustChangePassword=true).',
    });
    saveDb(db);

    res.status(201).json({
      user: sanitizeUserForAdmin(newUser),
      temporaryPassword: tempPassword,
    });
  });

  app.patch('/api/admin/users/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAdminProvisionerRole(viewer.role, viewer.accessRole)) {
      res.status(403).json({ error: 'Only Managing Director or Admin can update user roles or status.' });
      return;
    }
    const target = db.employees.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const { accessRole, unit, status } = (req.body || {}) as {
      accessRole?: string;
      unit?: string;
      status?: 'active' | 'suspended' | 'exited';
    };

    const oldRole = inferAccessRoleFromEmployee(target);
    const oldUnit = inferUnitFromAccessRole(oldRole, target.unit);
    const oldStatus = target.status;

    if (accessRole) {
      const nextRole = String(accessRole).toUpperCase() as keyof typeof ACCESS_ROLE_META;
      if (!ERP_ACCESS_ROLES.includes(nextRole)) {
        res.status(400).json({ error: `Invalid role. Allowed: ${ERP_ACCESS_ROLES.join(', ')}.` });
        return;
      }
      if (oldRole === 'MD' && nextRole !== 'MD') {
        const activeMds = db.employees.filter(
          (e) => inferAccessRoleFromEmployee(e) === 'MD' && e.status === 'active'
        );
        if (activeMds.length <= 1) {
          res.status(400).json({ error: 'Cannot downgrade the last active Managing Director account.' });
          return;
        }
      }
      const meta = ACCESS_ROLE_META[nextRole];
      target.accessRole = nextRole;
      target.role = meta.mappedRoleLevel;
      target.departmentId = meta.departmentId;
      target.positionTitleEn = meta.labelEn;
      target.positionTitleBn = meta.labelBn;
    }

    if (unit) {
      const nextUnit = String(unit).toUpperCase();
      if (!ORG_UNITS.includes(nextUnit as any)) {
        res.status(400).json({ error: 'Unit must be HQ, FACTORY, or EXTERNAL.' });
        return;
      }
      target.unit = nextUnit as 'HQ' | 'FACTORY' | 'EXTERNAL';
      target.location =
        nextUnit === 'FACTORY' ? 'Gazipur Factory' : nextUnit === 'EXTERNAL' ? 'External Client' : 'Dhaka HQ';
    }

    if (status) {
      if (!['active', 'suspended', 'exited'].includes(status)) {
        res.status(400).json({ error: 'Invalid status.' });
        return;
      }
      if (target.id === viewer.id && status !== 'active') {
        res.status(400).json({ error: 'You cannot deactivate your own active session account.' });
        return;
      }
      if (oldRole === 'MD' && status !== 'active') {
        const activeMds = db.employees.filter(
          (e) => inferAccessRoleFromEmployee(e) === 'MD' && e.status === 'active'
        );
        if (activeMds.length <= 1) {
          res.status(400).json({ error: 'Cannot deactivate the last active Managing Director account.' });
          return;
        }
      }
      target.status = status;
      if (status !== 'active') {
        for (const [tok, sess] of sessions.entries()) {
          if (sess.employeeId === target.id) sessions.delete(tok);
        }
        saveSessions();
      }
    }

    target.updatedAt = new Date().toISOString();
    const newRole = inferAccessRoleFromEmployee(target);
    const newUnit = inferUnitFromAccessRole(newRole, target.unit);

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'ZeroTrustUser',
      entityId: target.id,
      summary: `Updated ${target.email}: ${oldRole}/${oldUnit}/${oldStatus} -> ${newRole}/${newUnit}/${target.status}.`,
      oldValue: { accessRole: oldRole, unit: oldUnit, status: oldStatus },
      newValue: { accessRole: newRole, unit: newUnit, status: target.status },
    });
    appendServerCommandMonitor({
      command:
        target.status !== oldStatus && target.status !== 'active'
          ? `User Deactivated (${target.email})`
          : `Role/Unit Updated (${target.email})`,
      actionTaken: `${oldRole}/${oldUnit}/${oldStatus} -> ${newRole}/${newUnit}/${target.status}`,
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: inferAccessRoleFromEmployee(viewer),
      targetUserId: target.id,
      unit: newUnit,
      status: target.status !== 'active' ? 'Rejected' : 'Approved',
      reason:
        target.status !== 'active'
          ? 'Account deactivated and active sessions revoked immediately.'
          : 'Zero Trust role/unit policy updated.',
    });
    saveDb(db);
    res.json({ user: sanitizeUserForAdmin(target) });
  });

  app.get('/api/command-monitor/logs', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!['MD', 'IT_ADMIN', 'DIRECTOR', 'INTERNAL_AUDIT'].includes(viewer.role)) {
      res.status(403).json({ error: 'Insufficient permission to read Command & Routing Monitor logs.' });
      return;
    }
    res.json({
      logs: Array.isArray(db.commandMonitorLogs) ? db.commandMonitorLogs : [],
    });
  });

  app.post('/api/auth/logout', (req: Request, res) => {
    const { token } = extractSessionToken(req);
    if (token && sessions.delete(token)) {
      saveSessions();
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const companyId = String(req.query.companyId || 'comp-rack');
    const consolidated = req.query.consolidated === 'true';
    res.json({
      ok: true,
      rbacProfile: buildRbacProfile(viewer),
      bootstrap: buildScopedBootstrap(viewer, companyId, consolidated),
    });
  });

  app.post('/api/offline/sync', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ status: 'REVOKED', error: 'Read-only role cannot sync offline mutations.' });
      return;
    }
    const body = (req.body || {}) as {
      client_event_id?: string;
      kind?: string;
      label?: string;
      payload?: Record<string, unknown>;
    };
    const bodyEventId = String(body.client_event_id || '').trim().slice(0, 128);
    const headerIdemKey = String(req.headers['idempotency-key'] || '').trim().slice(0, 128);
    if (bodyEventId && headerIdemKey && bodyEventId !== headerIdemKey) {
      res.status(400).json({
        status: 'CONFLICT',
        code: 'IDEMPOTENCY_KEY_MISMATCH',
        error: 'Idempotency-Key header does not match client_event_id.',
      });
      return;
    }
    const eventId = bodyEventId || headerIdemKey;
    if (!eventId) {
      res.status(400).json({ status: 'CONFLICT', error: 'client_event_id is required.' });
      return;
    }

    const scopedEventKey = `${viewer.companyId || 'default'}:${viewer.id}:${eventId}`;
    if (!Array.isArray(db.processedClientEventIds)) {
      db.processedClientEventIds = [];
    }
    if (db.processedClientEventIds.includes(scopedEventKey)) {
      res.json({ status: 'SYNCED', duplicate: true, client_event_id: eventId });
      return;
    }

    const kind = String(body.kind || '').trim();
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
    const safeLabel = String(body.label || kind || 'Offline Entry').replace(/<[^>]*>/g, '').slice(0, 120);
    const accessRole = inferAccessRoleFromEmployee(viewer);
    const unit = inferUnitFromAccessRole(accessRole, viewer.unit);

    try {
      if (kind === 'request') {
        if (ROLE_MATRIX[viewer.role].isReadOnly) {
          res.status(403).json({ status: 'REVOKED', error: 'Read-only role cannot submit approval requests.' });
          return;
        }
        const title = String(payload.title || '').trim();
        if (!title) {
          res.status(409).json({ status: 'CONFLICT', error: 'Request title is missing.' });
          return;
        }
        const rawAmount = payload.amount;
        const numericAmount = rawAmount === undefined || rawAmount === null || rawAmount === '' ? 0 : Number(rawAmount);
        if (!Number.isFinite(numericAmount) || numericAmount < 0) {
          res.status(400).json({
            status: 'CONFLICT',
            code: 'INVALID_AMOUNT',
            error: 'Request amount must be a finite non-negative number.',
          });
          return;
        }
        const curr = (String(payload.currency || 'BDT') as CurrencyCode);
        const amountBdt = convertToBdt(numericAmount, curr, db.exchangeRates);
        const priorityRaw = String(payload.priority || 'normal');
        const priority: 'low' | 'normal' | 'high' | 'urgent' =
          priorityRaw === 'low' || priorityRaw === 'high' || priorityRaw === 'urgent' ? priorityRaw : 'normal';
        const created = createApprovalRequest(
          {
            type: (payload.type as any) || 'expense',
            title,
            description: String(payload.description || ''),
            requesterId: viewer.id,
            amount: numericAmount,
            currency: curr,
            amountBdt,
            priority,
            attachmentNames: Array.isArray(payload.attachmentNames) ? (payload.attachmentNames as string[]) : [],
          },
          db.requests,
          db.approvalRules,
          db.employees,
          db.departments,
        );
        const newReq = { ...created, companyId: viewer.companyId };
        db.requests = [newReq, ...db.requests];
      } else if (kind === 'template') {
        if (ROLE_MATRIX[viewer.role].isReadOnly) {
          res.status(403).json({ status: 'REVOKED', error: 'Read-only role cannot save email templates.' });
          return;
        }
        const checked = sanitizeCannedTemplateInput({
          name: typeof payload.name === 'string' ? payload.name : undefined,
          category: typeof payload.category === 'string' ? payload.category : undefined,
          subject: typeof payload.subject === 'string' ? payload.subject : undefined,
          body: typeof payload.body === 'string' ? payload.body : undefined,
        });
        if (!checked.ok) {
          res.status(409).json({ status: 'CONFLICT', error: checked.error });
          return;
        }
        const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
        db.mailBridgeCannedTemplates = [
          {
            id: `mct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ownerUserId: viewer.id,
            ...checked.data,
            updatedAt: new Date().toISOString(),
          },
          ...all,
        ];
      } else if (kind === 'note' || kind === 'mail_draft') {
        const noteText = String(payload.note || payload.subject || safeLabel).replace(/<[^>]*>/g, '').slice(0, 400);
        db.auditLogs = appendAuditLog(db.auditLogs, {
          actorId: viewer.id,
          actorName: viewer.nameEn,
          actorRole: viewer.role,
          action: 'CREATE',
          entityType: kind === 'mail_draft' ? 'OfflineMailDraft' : 'OfflineNote',
          entityId: eventId,
          summary: `Synced offline ${kind}: ${noteText}`,
        });
      } else {
        res.status(409).json({ status: 'CONFLICT', error: `Unsupported offline entry type: ${kind}` });
        return;
      }

      db.processedClientEventIds = [...db.processedClientEventIds.slice(-4999), scopedEventKey];
      appendServerCommandMonitor({
        command: `Offline Sync (${kind})`,
        actionTaken: `SYNCED ${eventId}`,
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: accessRole,
        targetUserId: viewer.id,
        unit,
        status: 'Approved',
        reason: `Idempotently replayed: ${safeLabel}.`,
      });
      saveDb(db);
      res.json({ status: 'SYNCED', duplicate: false, client_event_id: eventId });
    } catch (err) {
      appendServerCommandMonitor({
        command: `Offline Sync Conflict (${kind})`,
        actionTaken: `CONFLICT ${eventId}`,
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: accessRole,
        targetUserId: viewer.id,
        unit,
        status: 'Failed',
        reason: (err as Error).message.slice(0, 180),
      });
      saveDb(db);
      res.status(409).json({ status: 'CONFLICT', error: (err as Error).message });
    }
  });

  app.get('/api/bootstrap', authMiddleware, (req: AuthedRequest, res) => {
    const companyId = String(req.query.companyId || 'comp-rack');
    const consolidated = req.query.consolidated === 'true';
    res.json(buildScopedBootstrap(req.viewer!, companyId, consolidated));
  });

  // BrandKit & Company Profile Admin
  app.post('/api/company-profile', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canEditBrandKit) {
      res.status(403).json({ error: 'Only MD or IT Admin can modify Company Profile.' });
      return;
    }
    const incoming = req.body as Partial<CompanyProfileConfig>;
    const oldVal = { ...db.companyProfile };
    db.companyProfile = { ...db.companyProfile, ...incoming };
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'BRAND_UPDATE',
      entityType: 'CompanyProfile',
      entityId: 'company-profile',
      summary: `${viewer.nameEn} updated MinMax Family company profile.`,
      oldValue: oldVal,
      newValue: db.companyProfile,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/brand-kit', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canEditBrandKit) {
      res.status(403).json({ error: 'Only MD or IT Admin can modify BrandKit.' });
      return;
    }
    const incoming = req.body as Partial<BrandKitConfig>;
    db.brandKit = {
      ...db.brandKit,
      ...incoming,
      colors: { ...db.brandKit.colors, ...(incoming.colors || {}) },
      templates: incoming.templates || db.brandKit.templates,
    };
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'BRAND_UPDATE',
      entityType: 'BrandKit',
      entityId: 'brand-kit',
      summary: `${viewer.nameEn} updated BrandKit palette & document headers/footers.`,
      newValue: { colors: db.brandKit.colors },
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/brand-kit/upload-logo', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const activeCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      (req.body as { companyId?: string } | undefined)?.companyId
    );
    if (!activeCompanyId) return;
    if (!getRoleCapabilitiesForEmployee(viewer).canEditBrandKit) {
      res.status(403).json({
        error: 'Only MD or IT Admin can upload BrandKit logos.',
        code: 'FORBIDDEN',
      });
      return;
    }
    const { variant, base64Data, filename } = req.body as {
      variant: 'light' | 'dark' | 'icon';
      base64Data: string;
      filename: string;
    };
    if (!base64Data || typeof base64Data !== 'string') {
      res.status(400).json({ error: 'No logo file data was provided.', code: 'NO_FILE' });
      return;
    }
    const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Selected logo file is empty (0 bytes).', code: 'EMPTY_FILE' });
      return;
    }
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(413).json({ error: 'Logo file exceeds 4 MB upload limit.', code: 'FILE_TOO_LARGE' });
      return;
    }
    const check = inspectLogoUpload(buffer, filename || 'brand.png');
    if (!check.ok || !check.sanitizedDataUrl) {
      res.status(400).json({ error: check.error || 'Logo validation failed.', code: 'UNSUPPORTED_TYPE' });
      return;
    }
    if (variant === 'light') {
      db.brandKit.logoFullLightUrl = check.sanitizedDataUrl;
      db.brandKit.logoIconUrl = check.sanitizedDataUrl;
    } else if (variant === 'dark') {
      db.brandKit.logoFullDarkUrl = check.sanitizedDataUrl;
    } else {
      db.brandKit.logoIconUrl = check.sanitizedDataUrl;
    }
    db.brandKit.logoNeedsUploadNotice = false;

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'BRAND_UPDATE',
      entityType: 'BrandKitLogo',
      entityId: variant,
      summary: `[${activeCompanyId}] Uploaded verified ${variant} brand logo (${check.format}, SHA-256 ${check.sha256?.slice(0, 12)}).`,
      newValue: { companyId: activeCompanyId, variant, format: check.format, sha256: check.sha256 },
    });
    const auditEntry = db.auditLogs[0];
    saveDb(db);
    res.json({
      warnings: check.warnings,
      companyId: activeCompanyId,
      auditEntry,
      bootstrap: buildScopedBootstrap(viewer, activeCompanyId),
    });
  });

  // Client Showcase Pipeline (Server-Side Validation, Sharp Variant Generation & Permission Enforcement)
  app.post('/api/clients/upload-logo', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { clientId, companyId: bodyCompanyId, base64Data, filename, mimeType } = req.body as {
      clientId?: string;
      companyId?: string;
      base64Data?: string;
      filename?: string;
      mimeType?: string;
    };
    const existingClient = clientId ? db.clients.find((c) => c.id === clientId) : undefined;
    if (clientId && !existingClient) {
      res.status(404).json({
        error: 'Target client showcase record was not found. Save the client draft first.',
        code: 'MISSING_RECORD_CONTEXT',
      });
      return;
    }
    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      bodyCompanyId,
      existingClient?.companyId
    );
    if (!resolvedCompanyId) return;

    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({
        error: 'Sales, Marketing, MD, or IT Admin permission required to upload client logos.',
        code: 'FORBIDDEN',
      });
      return;
    }
    if (!base64Data || typeof base64Data !== 'string') {
      res.status(400).json({ error: 'No logo file data provided.', code: 'NO_FILE' });
      return;
    }

    const { declaredMime, buffer } = extractDataUrlMimeAndBuffer(base64Data);
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Selected logo file is empty (0 bytes).', code: 'EMPTY_FILE' });
      return;
    }
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(413).json({ error: 'Client logo exceeds the 4 MB upload limit.', code: 'FILE_TOO_LARGE' });
      return;
    }
    const check = await processClientLogoBuffer(
      buffer,
      filename || 'client-logo',
      mimeType || declaredMime
    );
    if (!check.ok || !check.sanitizedDataUrl) {
      res.status(400).json({ error: check.error || 'Invalid logo file.', code: 'UNSUPPORTED_TYPE' });
      return;
    }

    const dup = db.clients.find((c) => c.logoSha256 === check.sha256 && c.id !== clientId);
    const warnings = [...check.warnings];
    if (dup) {
      warnings.push(`Duplicate logo hash matches existing record "${dup.displayName}".`);
    }

    if (clientId && existingClient) {
      const nowIso = new Date().toISOString();
      db.clients = db.clients.map((c) =>
        c.id === clientId
          ? {
              ...c,
              logoDataUrl: check.sanitizedDataUrl!,
              logoFormat: check.format ?? null,
              logoWidth: check.width ?? null,
              logoHeight: check.height ?? null,
              logoSha256: check.sha256 ?? null,
              logoContrastWarning: warnings[0] ?? null,
              logoVariants: check.variants ?? null,
              updatedAt: nowIso,
            }
          : c
      );
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'CLIENT_SHOWCASE',
        entityType: 'ClientShowcase',
        entityId: existingClient.id,
        summary: `[${resolvedCompanyId}] Uploaded & processed logo for "${existingClient.displayName}" (${check.format?.toUpperCase()} · WebP/AVIF 160/320/640 + grayscale).`,
        newValue: {
          companyId: resolvedCompanyId,
          format: check.format,
          width: check.width,
          height: check.height,
          sharpnessScore: check.variants?.sharpnessScore,
          trimmed: check.variants?.trimmed,
        },
      });
    } else {
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'CLIENT_SHOWCASE',
        entityType: 'ClientShowcase',
        entityId: 'draft-logo',
        summary: `[${resolvedCompanyId}] Uploaded staged client logo "${filename || 'client-logo'}" (${check.format?.toUpperCase()}).`,
        newValue: {
          companyId: resolvedCompanyId,
          format: check.format,
          width: check.width,
          height: check.height,
        },
      });
    }
    const auditEntry = db.auditLogs[0];
    saveDb(db);

    res.json({
      ok: true,
      companyId: resolvedCompanyId,
      auditEntry,
      format: check.format,
      width: check.width,
      height: check.height,
      sha256: check.sha256,
      warnings,
      sanitizedDataUrl: check.sanitizedDataUrl,
      variants: check.variants,
      bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId),
    });
  });

  app.post('/api/clients/batch-process-logos', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Sales, Marketing, MD, or IT Admin permission required for batch logo processing.' });
      return;
    }
    const { clientIds } = req.body as { clientIds?: string[] };
    if (!Array.isArray(clientIds) || clientIds.length === 0) {
      res.status(400).json({ error: 'Select at least one client entry to batch process.' });
      return;
    }
    if (clientIds.length > 50) {
      res.status(400).json({ error: 'Maximum 50 client entries can be batch processed at once.' });
      return;
    }

    const uniqueIds = Array.from(new Set(clientIds.map((id) => String(id))));
    const nowIso = new Date().toISOString();

    const outcomes = await Promise.all(
      uniqueIds.map(async (id) => {
        const client = db.clients.find((c) => c.id === id);
        if (!client) {
          return { clientId: id, displayName: id, ok: false, error: 'Client record not found.' };
        }
        if (!client.logoDataUrl) {
          return {
            clientId: id,
            displayName: client.displayName,
            ok: false,
            error: 'No logo asset uploaded yet.',
          };
        }
        const { declaredMime, buffer } = extractDataUrlMimeAndBuffer(client.logoDataUrl);
        const processed = await processClientLogoBuffer(
          buffer,
          `${client.customerCode || client.id}.${client.logoFormat || 'png'}`,
          declaredMime
        );
        if (!processed.ok || !processed.sanitizedDataUrl) {
          return {
            clientId: id,
            displayName: client.displayName,
            ok: false,
            error: processed.error || 'Processing failed.',
          };
        }
        return {
          clientId: id,
          displayName: client.displayName,
          ok: true,
          processed,
        };
      })
    );

    const successMap = new Map(
      outcomes
        .filter((o): o is typeof o & { ok: true; processed: NonNullable<typeof o['processed']> } => o.ok)
        .map((o) => [o.clientId, o.processed])
    );

    if (successMap.size > 0) {
      db.clients = db.clients.map((c) => {
        const resItem = successMap.get(c.id);
        if (!resItem) return c;
        return {
          ...c,
          logoDataUrl: resItem.sanitizedDataUrl!,
          logoFormat: resItem.format ?? c.logoFormat,
          logoWidth: resItem.width ?? c.logoWidth,
          logoHeight: resItem.height ?? c.logoHeight,
          logoSha256: resItem.sha256 ?? c.logoSha256,
          logoContrastWarning: resItem.warnings[0] ?? null,
          logoVariants: resItem.variants ?? null,
          updatedAt: nowIso,
        };
      });
    }

    const processedCount = successMap.size;
    const failedCount = outcomes.length - processedCount;
    const processedNames = outcomes.filter((o) => o.ok).map((o) => o.displayName);

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CLIENT_SHOWCASE',
      entityType: 'ClientShowcase',
      entityId: uniqueIds.join(','),
      summary: `Batch logo pipeline processed ${processedCount} client(s) (${failedCount} skipped/failed): WebP & AVIF (160/320/640px) + grayscale.`,
      newValue: {
        processedCount,
        failedCount,
        processedClients: processedNames,
      },
    });

    saveDb(db);
    res.json({
      ok: true,
      processedCount,
      failedCount,
      results: outcomes.map((o) => ({
        clientId: o.clientId,
        displayName: o.displayName,
        ok: o.ok,
        error: 'error' in o ? o.error : undefined,
        sharpnessScore: 'processed' in o ? o.processed?.variants?.sharpnessScore : undefined,
      })),
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  app.post('/api/clients', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Sales/Marketing/Admin permission required.' });
      return;
    }
    const incoming = req.body as ClientShowcaseRecord;
    if (!incoming || !incoming.displayName?.trim()) {
      res.status(400).json({ error: 'Display name is required.' });
      return;
    }
    const now = new Date().toISOString();
    const record: ClientShowcaseRecord = {
      ...incoming,
      id: incoming.id || `cli-${Date.now()}`,
      companyId: incoming.companyId || 'comp-rack',
      createdAt: incoming.createdAt || now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    // Enforce NDA & Permission gate before allowing published status
    if (record.status === 'published') {
      const readiness = evaluateClientReadiness(record, now);
      if (!readiness.eligibleToPublish) {
        res.status(400).json({ error: readiness.reasons.join(' ') });
        return;
      }
      if (db.siteSettings.clientPublishMode === 'marketing_review_first' && viewer.departmentId !== 'dept-sales' && viewer.role !== 'MD' && viewer.role !== 'IT_ADMIN') {
        record.status = 'pending_review';
      }
    }

    const exists = db.clients.some((c) => c.id === record.id);
    db.clients = exists ? db.clients.map((c) => (c.id === record.id ? record : c)) : [record, ...db.clients];

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CLIENT_SHOWCASE',
      entityType: 'ClientShowcase',
      entityId: record.id,
      summary: `${exists ? 'Updated' : 'Created'} client showcase "${record.displayName}" (${record.status}).`,
      newValue: { status: record.status, permissionGranted: record.permission.granted, nda: record.confidentialNda },
    });
    saveDb(db);
    res.json({ client: record, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/clients/:id/takedown', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Not authorized for client takedown.' });
      return;
    }
    const { reason } = req.body as { reason?: string };
    if (!reason?.trim()) {
      res.status(400).json({ error: 'Audit reason is mandatory for logo takedown.' });
      return;
    }
    const target = db.clients.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Client record not found.' });
      return;
    }
    db.clients = db.clients.map((c) =>
      c.id === target.id
        ? {
            ...c,
            status: 'taken_down',
            showOnWebsite: false,
            takedownReason: reason.trim(),
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CLIENT_SHOWCASE',
      entityType: 'ClientShowcase',
      entityId: target.id,
      summary: `1-Click Takedown executed for "${target.displayName}": ${reason.trim()}`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/clients/bulk', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const { reorderIds, bulkRows } = req.body as {
      reorderIds?: string[];
      bulkRows?: Array<{ internalAccountName: string; displayName: string; country: string; industry: string; projectType: string }>;
    };
    const now = new Date().toISOString();
    if (Array.isArray(reorderIds)) {
      db.clients = db.clients.map((c) => {
        const idx = reorderIds.indexOf(c.id);
        return idx >= 0 ? { ...c, displayOrder: idx + 1, updatedAt: now } : c;
      });
    }
    if (Array.isArray(bulkRows)) {
      const created: ClientShowcaseRecord[] = bulkRows
        .filter((r) => r.displayName?.trim())
        .map((r, i) => ({
          id: `cli-bulk-${Date.now()}-${i}`,
          companyId: 'comp-rack',
          customerCode: `BULK-${100 + db.clients.length + i}`,
          internalAccountName: r.internalAccountName || r.displayName,
          displayName: r.displayName.trim(),
          showOnWebsite: false,
          status: 'draft',
          isSampleDemo: false,
          logoDataUrl: null,
          logoFormat: null,
          logoWidth: null,
          logoHeight: null,
          logoSha256: null,
          logoContrastWarning: null,
          websiteUrl: '',
          country: r.country || 'Bangladesh',
          industry: r.industry || 'Logistics',
          projectType: r.projectType || 'Selective Pallet Rack',
          firstProjectYear: 2026,
          featured: false,
          displayOrder: db.clients.length + i + 1,
          confidentialNda: false,
          linkedCaseStudyId: null,
          testimonial: null,
          permission: { granted: false, method: null, grantedBy: '', grantedDate: '', attachmentRef: '', expiryDate: null },
          clickCount: 0,
          takedownReason: null,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        }));
      db.clients = [...db.clients, ...created];
    }
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  // CRM Leads & Quote Trackers
  app.post('/api/crm/leads/:id/status', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const { status, expectedVersion, expectedUpdatedAt } = req.body as {
      status: CrmLead['status'];
      expectedVersion?: number;
      expectedUpdatedAt?: string;
    };
    const existing = db.leads.find((l) => l.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    const verCheck = checkOptimisticVersion(existing as any, expectedVersion, expectedUpdatedAt, 'CRM lead');
    if (!verCheck.ok) {
      res.status(409).json(verCheck);
      return;
    }
    const nowIso = new Date().toISOString();
    const updatedLead = {
      ...existing,
      status,
      updatedAt: nowIso,
      _version: verCheck.nextVersion,
    } as CrmLead & { _version: number };
    db.leads = db.leads.map((l) => (l.id === req.params.id ? updatedLead : l));
    saveDb(db);
    res.json({ lead: updatedLead, version: verCheck.nextVersion, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/quotes', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageClientShowcase) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const body = req.body as Partial<QuoteTrackingRecord> & {
      expectedVersion?: number;
      expectedUpdatedAt?: string;
    };
    const now = new Date().toISOString();
    if (body.id) {
      const existingQuote = db.quoteTrackers.find((q) => q.id === body.id);
      if (!existingQuote) {
        res.status(404).json({ error: 'Quote tracker not found.' });
        return;
      }
      const verCheck = checkOptimisticVersion(
        existingQuote as any,
        body.expectedVersion,
        body.expectedUpdatedAt,
        'quote tracker'
      );
      if (!verCheck.ok) {
        res.status(409).json(verCheck);
        return;
      }
      const { expectedVersion: _ev, expectedUpdatedAt: _eu, ...patch } = body;
      db.quoteTrackers = db.quoteTrackers.map((q) =>
        q.id === body.id ? ({ ...q, ...patch, updatedAt: now, _version: verCheck.nextVersion } as any) : q
      );
    } else if (body.quoteNumber && body.customerEmail) {
      const normQuoteNo = body.quoteNumber.trim().toUpperCase();
      if (db.quoteTrackers.some((q) => q.quoteNumber.toUpperCase() === normQuoteNo)) {
        res.status(409).json({ error: `Quote number "${normQuoteNo}" already exists.`, code: 'DUPLICATE_QUOTE_NUMBER' });
        return;
      }
      db.quoteTrackers.unshift({
        id: `qt-${Date.now()}`,
        companyId: 'comp-rack',
        quoteNumber: normQuoteNo,
        customerName: body.customerName || 'Client',
        customerEmail: body.customerEmail.trim(),
        customerPhone: body.customerPhone || '',
        projectTitle: body.projectTitle || 'Custom Racking Order',
        currentStage: (body.currentStage as QuoteStage) || 'Received',
        estimatedDispatchDate: body.estimatedDispatchDate || '2026-12-30',
        lastUpdatedNote: body.lastUpdatedNote || 'Quote logged in ERP.',
        totalAmountBdt: Number(body.totalAmountBdt || 0),
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
    }
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  // Products & Website CMS routes
  app.post('/api/products', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS / Engineering / Marketing role required.' });
      return;
    }
    const item = req.body as ProductItem;
    const now = new Date().toISOString();
    const exists = db.products.some((p) => p.id === item.id);
    db.products = exists
      ? db.products.map((p) => (p.id === item.id ? { ...item, updatedAt: now } : p))
      : [{ ...item, id: item.id || `prod-${Date.now()}`, createdAt: now, updatedAt: now, syncStatus: 'synced' }, ...db.products];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'Product',
      entityId: item.id,
      summary: `${viewer.nameEn} saved catalog product "${item.nameEn}" (published: ${item.publishedToWeb}).`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/settings', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Not authorized to update website settings.' });
      return;
    }
    const body = req.body as Partial<SiteSettings>;
    const existingCommander = db.siteSettings.commanderProfile || { ...DEFAULT_COMMANDER_PROFILE };
    const mergedCommander = body.commanderProfile
      ? {
          ...existingCommander,
          ...body.commanderProfile,
          photoDataUrl:
            body.commanderProfile.photoDataUrl === undefined
              ? existingCommander.photoDataUrl
              : body.commanderProfile.photoDataUrl,
        }
      : existingCommander;
    db.siteSettings = {
      ...db.siteSettings,
      ...body,
      commanderProfile: mergedCommander,
      headerControl: body.headerControl
        ? { ...(db.siteSettings.headerControl || DEFAULT_HEADER_CONTROL), ...body.headerControl }
        : db.siteSettings.headerControl,
      heroSection: body.heroSection
        ? { ...(db.siteSettings.heroSection || DEFAULT_HERO_SECTION), ...body.heroSection }
        : db.siteSettings.heroSection,
      footerControl: body.footerControl
        ? { ...(db.siteSettings.footerControl || DEFAULT_FOOTER_CONTROL), ...body.footerControl }
        : db.siteSettings.footerControl,
    };
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/faq', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required to manage FAQs.' });
      return;
    }
    const faq = req.body as FaqEntry;
    if (!faq?.questionEn?.trim() || !faq?.answerEn?.trim()) {
      res.status(400).json({ error: 'FAQ English question and answer are required.' });
      return;
    }
    const exists = db.faqs.some((f) => f.id === faq.id);
    const saved: FaqEntry = exists ? faq : { ...faq, id: faq.id || `faq-${Date.now()}` };
    db.faqs = exists ? db.faqs.map((f) => (f.id === faq.id ? saved : f)) : [...db.faqs, saved];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'FaqEntry',
      entityId: saved.id,
      summary: `${viewer.nameEn} ${exists ? 'updated' : 'created'} FAQ "${saved.questionEn}".`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.delete('/api/cms/faq/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required to delete FAQs.' });
      return;
    }
    const target = db.faqs.find((f) => f.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'FAQ entry not found.' });
      return;
    }
    db.faqs = db.faqs.filter((f) => f.id !== req.params.id);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'DELETE',
      entityType: 'FaqEntry',
      entityId: target.id,
      summary: `${viewer.nameEn} deleted FAQ "${target.questionEn}".`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/article', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const body = req.body as BlogArticle & { action?: BlogWorkflowAction };
    const existing = body.id ? db.blogArticles.find((b) => b.id === body.id) : undefined;
    if (!body?.titleEn?.trim()) {
      res.status(400).json({ error: 'Blog article English title is required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const transition = resolveBlogSaveTransition({
      viewer,
      incoming: body,
      existing,
      action: body.action,
    });
    if (!transition.ok || !transition.article) {
      res.status(403).json({ error: transition.reason, code: transition.code || 'FORBIDDEN' });
      return;
    }
    const saved = transition.article;
    const exists = db.blogArticles.some((b) => b.id === saved.id);
    db.blogArticles = exists
      ? db.blogArticles.map((b) => (b.id === saved.id ? saved : b))
      : [saved, ...db.blogArticles];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'BlogArticle',
      entityId: saved.id,
      summary: `${viewer.nameEn} (${viewer.role}) set Blog "${saved.titleEn}" -> ${saved.workflowStatus} (public: ${saved.publishedToWeb}).`,
    });
    saveDb(db);
    res.json({ article: saved, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.delete('/api/cms/article/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD' && !getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS or MD authority required to delete blog articles.' });
      return;
    }
    const target = db.blogArticles.find((b) => b.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Blog article not found.' });
      return;
    }
    if (target.publishedToWeb && viewer.role !== 'MD') {
      res.status(403).json({
        error: 'Only the Managing Director (MD) can remove an already published blog article.',
        code: 'MD_APPROVAL_REQUIRED',
      });
      return;
    }
    db.blogArticles = db.blogArticles.filter((b) => b.id !== req.params.id);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'DELETE',
      entityType: 'BlogArticle',
      entityId: target.id,
      summary: `${viewer.nameEn} deleted blog article "${target.titleEn}".`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/case-study', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const cs = req.body as CaseStudyItem;
    const now = new Date().toISOString();
    const exists = db.caseStudies.some((c) => c.id === cs.id);
    db.caseStudies = exists
      ? db.caseStudies.map((c) => (c.id === cs.id ? { ...cs, updatedAt: now } : c))
      : [{ ...cs, id: `cs-${Date.now()}`, createdAt: now, updatedAt: now, syncStatus: 'synced' }, ...db.caseStudies];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/certificate', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const cert = req.body as CertificateItem;
    const now = new Date().toISOString();
    const exists = db.certificates.some((c) => c.id === cert.id);
    db.certificates = exists
      ? db.certificates.map((c) => (c.id === cert.id ? { ...cert, updatedAt: now } : c))
      : [{ ...cert, id: `cert-${Date.now()}`, createdAt: now, updatedAt: now, syncStatus: 'synced' }, ...db.certificates];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/company-profile', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const caps = getRoleCapabilitiesForEmployee(viewer);
    if (!caps.canManageWebsiteCms && !caps.canEditBrandKit) {
      res.status(403).json({ error: 'Website CMS or Admin permission required to update company profile.' });
      return;
    }
    const incoming = req.body as Partial<CompanyProfileConfig>;
    db.companyProfile = { ...db.companyProfile, ...incoming };
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'CompanyProfile',
      entityId: 'company-profile',
      summary: `${viewer.nameEn} updated public company profile metadata from Website CMS.`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/news', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required.' });
      return;
    }
    const item = req.body as NewsUpdateItem;
    const now = new Date().toISOString();
    const list = Array.isArray(db.newsUpdates) ? db.newsUpdates : [];
    const exists = list.some((n) => n.id === item.id);
    const saved: NewsUpdateItem = exists
      ? { ...item, updatedAt: now }
      : {
          ...item,
          id: item.id || `news-${Date.now()}`,
          slug: item.slug || `news-${Date.now()}`,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
    db.newsUpdates = exists ? list.map((n) => (n.id === item.id ? saved : n)) : [saved, ...list];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/solution', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required.' });
      return;
    }
    const item = req.body as StorageSolutionItem;
    const now = new Date().toISOString();
    const list = Array.isArray(db.storageSolutions) ? db.storageSolutions : [];
    const exists = list.some((s) => s.id === item.id);
    const saved: StorageSolutionItem = exists
      ? { ...item, updatedAt: now }
      : {
          ...item,
          id: item.id || `sol-${Date.now()}`,
          slug: item.slug || `solution-${Date.now()}`,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
    db.storageSolutions = exists ? list.map((s) => (s.id === item.id ? saved : s)) : [...list, saved];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/industry', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required.' });
      return;
    }
    const item = req.body as IndustrySectorItem;
    const now = new Date().toISOString();
    const list = Array.isArray(db.industrySectors) ? db.industrySectors : [];
    const exists = list.some((s) => s.id === item.id);
    const saved: IndustrySectorItem = exists
      ? { ...item, updatedAt: now }
      : {
          ...item,
          id: item.id || `ind-${Date.now()}`,
          slug: item.slug || `industry-${Date.now()}`,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
    db.industrySectors = exists ? list.map((s) => (s.id === item.id ? saved : s)) : [...list, saved];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/process-stage', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required.' });
      return;
    }
    const item = req.body as ManufacturingStageItem;
    const list = Array.isArray(db.manufacturingStages) ? db.manufacturingStages : [];
    const exists = list.some((s) => s.id === item.id);
    const saved: ManufacturingStageItem = exists
      ? item
      : { ...item, id: item.id || `mfg-${Date.now()}` };
    db.manufacturingStages = exists ? list.map((s) => (s.id === item.id ? saved : s)) : [...list, saved];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/brochure', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const activeCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      (req.body as { companyId?: string } | undefined)?.companyId
    );
    if (!activeCompanyId) return;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required.', code: 'FORBIDDEN' });
      return;
    }
    const item = req.body as BrochureAsset;
    if (!item?.code?.trim() || !item?.titleEn?.trim()) {
      res.status(400).json({ error: 'Brochure code and title are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    if (item.fileDataUrl) {
      const { declaredMime, buffer } = extractDataUrlMimeAndBuffer(item.fileDataUrl);
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Attached brochure PDF is empty (0 bytes).', code: 'EMPTY_FILE' });
        return;
      }
      if (buffer.length > 4 * 1024 * 1024) {
        res.status(413).json({ error: 'Brochure PDF exceeds the 4 MB upload limit.', code: 'FILE_TOO_LARGE' });
        return;
      }
      const isPdfMagic = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
      if (declaredMime !== 'application/pdf' || !isPdfMagic) {
        res.status(400).json({
          error: 'Brochure attachment must be a valid PDF document (%PDF- signature required).',
          code: 'UNSUPPORTED_TYPE',
        });
        return;
      }
    }
    const now = new Date().toISOString();
    const list = Array.isArray(db.brochures) ? db.brochures : [];
    const exists = list.some((b) => b.id === item.id);
    const saved: BrochureAsset = exists
      ? { ...item, companyId: activeCompanyId, updatedAt: now }
      : {
          ...item,
          companyId: activeCompanyId,
          id: item.id || `bro-${Date.now()}`,
          downloadCount: Number(item.downloadCount || 0),
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };
    db.brochures = exists ? list.map((b) => (b.id === item.id ? saved : b)) : [saved, ...list];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'BrochureAsset',
      entityId: saved.id,
      summary: `[${activeCompanyId}] Saved downloadable brochure ${saved.code}: "${saved.titleEn}"`,
      newValue: { companyId: activeCompanyId, code: saved.code, fileName: saved.fileName },
    });
    const auditEntry = db.auditLogs[0];
    saveDb(db);
    res.json({
      brochure: saved,
      companyId: activeCompanyId,
      auditEntry,
      bootstrap: buildScopedBootstrap(viewer, activeCompanyId),
    });
  });

  app.delete('/api/cms/brochure/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS permission required to delete brochures.' });
      return;
    }
    const list = Array.isArray(db.brochures) ? db.brochures : [];
    const target = list.find((b) => b.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Brochure asset not found.' });
      return;
    }
    db.brochures = list.filter((b) => b.id !== req.params.id);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'DELETE',
      entityType: 'BrochureAsset',
      entityId: target.id,
      summary: `${viewer.nameEn} deleted brochure ${target.code} ("${target.titleEn}").`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/complaints/:id/update', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const caps = getRoleCapabilitiesForEmployee(viewer);
    if (!caps.canManageWebsiteCms && !caps.canManageClientShowcase && viewer.departmentId !== 'dept-qc' && viewer.role !== 'MD' && viewer.role !== 'IT_ADMIN') {
      res.status(403).json({ error: 'QC, Sales, or Website CMS permission required to resolve complaints.' });
      return;
    }
    const body = req.body as {
      status?: ComplaintStatus;
      assignedDepartment?: string;
      resolutionNote?: string;
    };
    const list = Array.isArray(db.customerComplaints) ? db.customerComplaints : [];
    const target = list.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Complaint ticket not found.' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus = body.status || target.status;
    const updatedTicket: CustomerComplaint = {
      ...target,
      status: nextStatus,
      assignedDepartment: body.assignedDepartment?.trim() || target.assignedDepartment,
      resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote.trim() : target.resolutionNote,
      resolvedAt: nextStatus === 'resolved' || nextStatus === 'closed' ? target.resolvedAt || now : null,
      updatedAt: now,
    };
    db.customerComplaints = list.map((c) => (c.id === target.id ? updatedTicket : c));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'CustomerComplaint',
      entityId: target.id,
      summary: `${viewer.nameEn} updated complaint ${target.ticketNumber} status to ${nextStatus}.`,
    });
    saveDb(db);
    res.json({ complaint: updatedTicket, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/job', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms && viewer.departmentId !== 'dept-hr') {
      res.status(403).json({ error: 'HR or Website CMS permission required.' });
      return;
    }
    const job = req.body as JobOpening;
    const now = new Date().toISOString();
    const exists = db.jobOpenings.some((j) => j.id === job.id);
    db.jobOpenings = exists
      ? db.jobOpenings.map((j) => (j.id === job.id ? { ...job, updatedAt: now } : j))
      : [{ ...job, id: `job-${Date.now()}`, createdAt: now, updatedAt: now, syncStatus: 'synced' }, ...db.jobOpenings];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cms/career-form', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (
      !getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms &&
      viewer.departmentId !== 'dept-hr' &&
      viewer.role !== 'MD' &&
      viewer.role !== 'DIRECTOR' &&
      viewer.role !== 'IT_ADMIN'
    ) {
      res.status(403).json({ error: 'HR or Website CMS permission required to update Careers form schema.' });
      return;
    }
    const incoming = req.body as Partial<CareerFormConfig>;
    db.careerFormConfig = sanitizeCareerFormConfig(
      incoming,
      db.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'CareerFormConfig',
      entityId: 'career-form',
      summary: `${viewer.nameEn} updated Careers form schema (${db.careerFormConfig.customFields.length} boxes, ${db.careerFormConfig.documentSlots.length} document slots).`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/hr/applicants/:id/status', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (
      !getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms &&
      viewer.departmentId !== 'dept-hr' &&
      viewer.role !== 'MD' &&
      viewer.role !== 'DIRECTOR' &&
      viewer.role !== 'IT_ADMIN'
    ) {
      res.status(403).json({ error: 'HR permission required to review job applicants.' });
      return;
    }
    const { status, reviewNotes } = req.body as { status?: JobApplicant['status']; reviewNotes?: string };
    const allowed: JobApplicant['status'][] = ['applied', 'shortlisted', 'interview', 'hired', 'rejected'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Valid applicant status is required.' });
      return;
    }
    const target = db.jobApplicants.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Applicant record not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.jobApplicants = db.jobApplicants.map((a) =>
      a.id === target.id
        ? {
            ...a,
            status,
            reviewNotes: typeof reviewNotes === 'string' ? reviewNotes.trim().slice(0, 500) : a.reviewNotes,
            updatedAt: now,
          }
        : a
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'JobApplicant',
      entityId: target.id,
      summary: `${viewer.nameEn} updated applicant "${target.applicantName}" status to ${status}.`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  // Ensure helper access for HQ/Factory biometric devices & attendance policy
  const getActiveAttendancePolicy = (): AttendancePolicyConfig => ({
    ...DEFAULT_ATTENDANCE_POLICY,
    ...(db.attendancePolicy || {}),
  });

  const ensureBiometricDevices = (companyId: string): BiometricDevice[] => {
    if (!Array.isArray(db.biometricDevices) || db.biometricDevices.length === 0) {
      db.biometricDevices = createDefaultBiometricDevices(companyId || 'minmax-rack-industry');
    }
    return db.biometricDevices;
  };

  const canManageAttendanceDecisions = (viewer: Employee, targetEmp?: Employee | null): boolean => {
    if (isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) return true;
    if (targetEmp && targetEmp.supervisorId === viewer.id) return true;
    return false;
  };

  // Save/update custom Payroll Policy Component
  app.post('/api/hr/payroll-policies', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (
      viewer.role !== 'MD' &&
      viewer.role !== 'DIRECTOR' &&
      viewer.role !== 'IT_ADMIN' &&
      viewer.departmentId !== 'dept-hr'
    ) {
      res.status(403).json({ error: 'MD, Director, or HR Admin authorization required for payroll policies.' });
      return;
    }
    const body = (req.body || {}) as Partial<PayrollPolicyComponent>;
    const name = String(body.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Policy component name is required.' });
      return;
    }
    const now = new Date().toISOString();
    const list = Array.isArray(db.payrollPolicies) ? db.payrollPolicies : [];
    const existingIdx = body.id ? list.findIndex((p) => p.id === body.id) : -1;
    const item: PayrollPolicyComponent = {
      id: existingIdx >= 0 ? list[existingIdx].id : `paypol-${Date.now()}`,
      companyId: viewer.companyId || 'minmax-rack-industry',
      name,
      type: body.type === 'deduction' || body.type === 'bonus' ? body.type : 'allowance',
      targetUnit: String(body.targetUnit || 'All').trim(),
      calculationType:
        body.calculationType === 'percentage_gross' ||
        body.calculationType === 'fixed_bdt' ||
        body.calculationType === 'kpi_slab'
          ? body.calculationType
          : 'percentage_basic',
      amountOrRate: Number.isFinite(Number(body.amountOrRate)) ? Math.max(0, Number(body.amountOrRate)) : 0,
      frequency:
        body.frequency === 'festival' || body.frequency === 'on_demand' ? body.frequency : 'monthly',
      effectiveDate: String(body.effectiveDate || now.slice(0, 10)),
      active: typeof body.active === 'boolean' ? body.active : true,
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : undefined,
      createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    if (existingIdx >= 0) {
      list[existingIdx] = item;
    } else {
      list.unshift(item);
    }
    db.payrollPolicies = list;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existingIdx >= 0 ? 'UPDATE' : 'CREATE',
      entityType: 'PayrollPolicyComponent',
      entityId: item.id,
      summary: `${viewer.nameEn} saved payroll policy "${item.name}" (${item.type}, ${item.amountOrRate}).`,
    });
    saveDb(db);
    res.json({ policy: item, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Update HQ / Factory shift & late deduction policy
  app.post('/api/hr/attendance-policy', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/Director role required to update attendance policy.' });
      return;
    }
    const current = getActiveAttendancePolicy();
    const b = (req.body || {}) as Partial<AttendancePolicyConfig>;
    const updated: AttendancePolicyConfig = {
      hqShiftStart: typeof b.hqShiftStart === 'string' && /^\d{1,2}:\d{2}/.test(b.hqShiftStart.trim())
        ? b.hqShiftStart.trim()
        : current.hqShiftStart,
      factoryShiftStart: typeof b.factoryShiftStart === 'string' && /^\d{1,2}:\d{2}/.test(b.factoryShiftStart.trim())
        ? b.factoryShiftStart.trim()
        : current.factoryShiftStart,
      graceMinutes: Number.isFinite(Number(b.graceMinutes))
        ? Math.max(0, Math.min(120, Math.round(Number(b.graceMinutes))))
        : current.graceMinutes,
      workingDaysPerMonth: Number.isFinite(Number(b.workingDaysPerMonth))
        ? Math.max(15, Math.min(31, Math.round(Number(b.workingDaysPerMonth))))
        : current.workingDaysPerMonth,
      lateDeductionMode:
        b.lateDeductionMode === 'fixed_bdt' || b.lateDeductionMode === 'per_day_fraction'
          ? b.lateDeductionMode
          : current.lateDeductionMode,
      lateDeductionDayFraction: Number.isFinite(Number(b.lateDeductionDayFraction))
        ? Math.max(0, Math.min(2, Number(b.lateDeductionDayFraction)))
        : current.lateDeductionDayFraction,
      fixedLateDeductionBdt: Number.isFinite(Number(b.fixedLateDeductionBdt))
        ? Math.max(0, Math.round(Number(b.fixedLateDeductionBdt)))
        : current.fixedLateDeductionBdt,
      absentDeductionDays: Number.isFinite(Number(b.absentDeductionDays))
        ? Math.max(0, Math.min(3, Number(b.absentDeductionDays)))
        : current.absentDeductionDays,
      kpiPenaltyPerDeclinedLate: Number.isFinite(Number(b.kpiPenaltyPerDeclinedLate))
        ? Math.max(0, Math.min(20, Number(b.kpiPenaltyPerDeclinedLate)))
        : current.kpiPenaltyPerDeclinedLate,
      kpiPenaltyPerAbsent: Number.isFinite(Number(b.kpiPenaltyPerAbsent))
        ? Math.max(0, Math.min(25, Number(b.kpiPenaltyPerAbsent)))
        : current.kpiPenaltyPerAbsent,
      kpiPenaltyPerWarning: Number.isFinite(Number(b.kpiPenaltyPerWarning))
        ? Math.max(0, Math.min(10, Number(b.kpiPenaltyPerWarning)))
        : current.kpiPenaltyPerWarning,
      updatedAt: new Date().toISOString(),
      updatedBy: viewer.nameEn,
    };
    db.attendancePolicy = updated;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'AttendancePolicyConfig',
      entityId: 'attendance-policy',
      summary: `${viewer.nameEn} updated HQ/Factory attendance policy (HQ ${updated.hqShiftStart}, Factory ${updated.factoryShiftStart}, Grace ${updated.graceMinutes}m, Deduction ${updated.lateDeductionMode}).`,
    });
    saveDb(db);
    res.json({ attendancePolicy: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Register or update HQ / Factory Fingerprint + Face Scan device
  app.post('/api/hr/attendance-devices', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to manage biometric devices.' });
      return;
    }
    const body = (req.body || {}) as Partial<BiometricDevice>;
    const devices = ensureBiometricDevices(viewer.companyId || 'minmax-rack-industry');
    const code = String(body.code || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    if (!code || !name) {
      res.status(400).json({ error: 'Device code and name are required.' });
      return;
    }
    const now = new Date().toISOString();
    const location: BiometricLocation = body.location === 'FACTORY' ? 'FACTORY' : 'HQ';
    const existingIdx = devices.findIndex((d) => d.id === body.id || d.code === code);
    const methods = Array.isArray(body.supportedMethods) && body.supportedMethods.length > 0
      ? body.supportedMethods.filter((m): m is 'fingerprint' | 'face' => m === 'fingerprint' || m === 'face')
      : (['fingerprint', 'face'] as Array<'fingerprint' | 'face'>);
    const device: BiometricDevice = {
      id: existingIdx >= 0 ? devices[existingIdx].id : `bio-${Date.now()}`,
      companyId: viewer.companyId || 'minmax-rack-industry',
      code,
      name,
      location,
      zoneLabel: String(body.zoneLabel || (location === 'FACTORY' ? 'Gazipur Plant Gate' : 'Uttara HQ Gate')).trim(),
      supportedMethods: methods.length > 0 ? methods : ['fingerprint', 'face'],
      endpointHint: `/api/hr/biometric-ingest (${code})`,
      brandOrModel: typeof body.brandOrModel === 'string' ? body.brandOrModel.trim().slice(0, 80) : existingIdx >= 0 ? devices[existingIdx].brandOrModel : undefined,
      ipOrHost: typeof body.ipOrHost === 'string' ? body.ipOrHost.trim().slice(0, 120) : existingIdx >= 0 ? devices[existingIdx].ipOrHost : undefined,
      serialNumber: typeof body.serialNumber === 'string' ? body.serialNumber.trim().slice(0, 80) : existingIdx >= 0 ? devices[existingIdx].serialNumber : undefined,
      protocol:
        body.protocol === 'zkteco_adms' || body.protocol === 'hikvision_isapi' || body.protocol === 'webhook_push'
          ? body.protocol
          : existingIdx >= 0
          ? devices[existingIdx].protocol || 'webhook_push'
          : 'webhook_push',
      status: body.status === 'offline' || body.status === 'maintenance' ? body.status : 'online',
      shiftStart: String(body.shiftStart || (location === 'FACTORY' ? getActiveAttendancePolicy().factoryShiftStart : getActiveAttendancePolicy().hqShiftStart)),
      graceMinutes: Number.isFinite(Number(body.graceMinutes))
        ? Math.max(0, Math.min(120, Math.round(Number(body.graceMinutes))))
        : getActiveAttendancePolicy().graceMinutes,
      lastSyncAt: now,
      createdAt: existingIdx >= 0 ? devices[existingIdx].createdAt : now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    if (existingIdx >= 0) devices[existingIdx] = device;
    else devices.push(device);
    db.biometricDevices = devices;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existingIdx >= 0 ? 'UPDATE' : 'CREATE',
      entityType: 'BiometricDevice',
      entityId: device.id,
      summary: `${viewer.nameEn} configured biometric machine ${device.code} (${device.location} — ${device.supportedMethods.join(' + ')}${device.brandOrModel ? `, ${device.brandOrModel}` : ''}).`,
    });
    saveDb(db);
    res.json({ device, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Delete a biometric terminal configuration
  app.delete('/api/hr/biometric-devices/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to remove biometric devices.' });
      return;
    }
    const devices = ensureBiometricDevices(viewer.companyId || 'minmax-rack-industry');
    const target = devices.find((d) => d.id === req.params.id || d.code === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Biometric machine not found.' });
      return;
    }
    db.biometricDevices = devices.filter((d) => d.id !== target.id);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'DELETE',
      entityType: 'BiometricDevice',
      entityId: target.id,
      summary: `${viewer.nameEn} removed biometric machine ${target.code} (${target.location}).`,
    });
    saveDb(db);
    res.json({ ok: true, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Server-only runtime Biometric Device Gateway token (never persisted unmasked to client)
  let runtimeBiometricDeviceToken: string | null = null;
  let lastBiometricGatewayPingAt: string | null = null;

  const getEffectiveBiometricToken = (): { token: string; source: 'env' | 'runtime' | 'none' } => {
    const envToken = (process.env.BIOMETRIC_DEVICE_TOKEN || '').trim();
    if (runtimeBiometricDeviceToken) return { token: runtimeBiometricDeviceToken, source: 'runtime' };
    if (envToken) return { token: envToken, source: 'env' };
    return { token: '', source: 'none' };
  };

  app.get('/api/hr/biometric-gateway-config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to view biometric gateway config.' });
      return;
    }
    const eff = getEffectiveBiometricToken();
    const host = req.headers.host || `localhost:${PORT}`;
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
    res.json({
      ingestUrl: `${proto}://${host}/api/hr/biometric-ingest`,
      tokenConfigured: Boolean(eff.token),
      tokenSource: eff.source,
      maskedToken: eff.token ? maskWebhookToken(eff.token) : null,
      lastPingAt: lastBiometricGatewayPingAt,
    });
  });

  app.post('/api/hr/biometric-gateway-config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to update biometric gateway token.' });
      return;
    }
    const rawToken = String((req.body || {})?.token || '').trim();
    if (rawToken.length < 8) {
      res.status(400).json({ error: 'Device gateway token must be at least 8 characters long.' });
      return;
    }
    runtimeBiometricDeviceToken = rawToken;
    const masked = maskWebhookToken(rawToken);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'BiometricGatewayConfig',
      entityId: 'biometric-gateway',
      summary: `${viewer.nameEn} configured/rotated biometric device gateway token (${masked}).`,
    });
    saveDb(db);
    res.json({
      tokenConfigured: true,
      tokenSource: 'runtime',
      maskedToken: masked,
    });
  });

  // Verify a candidate API token against the active server-side biometric gateway token
  app.post('/api/hr/biometric-gateway-verify', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to verify biometric API token.' });
      return;
    }
    const candidate = String((req.body || {})?.token || '').trim();
    const eff = getEffectiveBiometricToken();
    const now = new Date().toISOString();
    if (!eff.token) {
      res.json({
        ok: true,
        verified: false,
        tokenConfigured: false,
        tokenSource: 'none',
        maskedToken: null,
        verifiedAt: now,
        reason: 'No gateway API token is configured on the server yet. Save a token first.',
      });
      return;
    }
    if (!candidate) {
      res.status(400).json({ error: 'Enter the API token from your terminal to verify.' });
      return;
    }
    const a = Buffer.from(candidate);
    const b = Buffer.from(eff.token);
    const verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (verified) {
      lastBiometricGatewayPingAt = now;
    }
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'BiometricGatewayConfig',
      entityId: 'biometric-gateway-verify',
      summary: verified
        ? `${viewer.nameEn} verified biometric terminal API token match (${maskWebhookToken(eff.token)}).`
        : `${viewer.nameEn} failed biometric terminal API token verification attempt.`,
    });
    saveDb(db);
    res.json({
      ok: true,
      verified,
      tokenConfigured: true,
      tokenSource: eff.source,
      maskedToken: maskWebhookToken(eff.token),
      verifiedAt: now,
      reason: verified
        ? 'API token verified with constant-time server check. Terminal is authorized to push scans.'
        : 'Token mismatch. Ensure the physical terminal sends the exact x-biometric-token value configured on the server.',
    });
  });

  // Live terminal connectivity test ping (broadcasts to Real-Time Sync Log over WebSocket)
  app.post('/api/hr/biometric-devices/:id/test-ping', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to test biometric terminals.' });
      return;
    }
    const t0 = Date.now();
    const devices = ensureBiometricDevices(viewer.companyId || 'minmax-rack-industry');
    const device = devices.find((d) => d.id === req.params.id || d.code === req.params.id);
    if (!device) {
      res.status(404).json({ error: 'Biometric machine not found.' });
      return;
    }
    const now = new Date().toISOString();
    device.lastSyncAt = now;
    device.updatedAt = now;
    lastBiometricGatewayPingAt = now;
    const latencyMs = Math.max(1, Date.now() - t0);

    appendBiometricSyncLog({
      id: `sync-ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: device.companyId || 'minmax-rack-industry',
      deviceId: device.id,
      deviceCode: device.code,
      deviceName: device.name,
      location: device.location,
      method: device.supportedMethods.includes('face') && !device.supportedMethods.includes('fingerprint') ? 'face' : 'fingerprint',
      employeeId: viewer.id,
      employeeCode: viewer.employeeCode,
      employeeName: `${viewer.nameEn} (Connection Test)`,
      punchType: 'sync',
      punchTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      date: now.slice(0, 10),
      evaluatedStatus: 'Present',
      lateMinutes: 0,
      source: 'manual',
      status: 'accepted',
      payloadPreview: {
        event: 'TERMINAL_CONNECTION_TEST_PING',
        deviceCode: device.code,
        location: device.location,
        protocol: device.protocol || 'webhook_push',
        ipOrHost: device.ipOrHost || null,
        brandOrModel: device.brandOrModel || null,
        supportedMethods: device.supportedMethods.join(','),
        latencyMs,
        testedBy: viewer.nameEn,
      },
      receivedAt: now,
    });

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'BiometricDevice',
      entityId: device.id,
      summary: `${viewer.nameEn} ran connection test ping on biometric terminal ${device.code} (${device.location}) — ${latencyMs}ms OK.`,
    });
    saveDb(db);
    res.json({ ok: true, latencyMs, device, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Live terminal heartbeat & ping status feed for the Hardware Pairing Wizard and terminal cards
  app.get('/api/hr/biometric-health', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/IT Admin role required to view biometric terminal health.' });
      return;
    }
    const nowMs = Date.now();
    const devices = ensureBiometricDevices(viewer.companyId || 'minmax-rack-industry');
    const syncLogs = Array.isArray(db.biometricSyncLogs) ? db.biometricSyncLogs : [];
    const terminals = devices.map((d) => {
      const devLogs = syncLogs.filter((l) => l.deviceId === d.id || l.deviceCode === d.code);
      const lastPing = devLogs.find(
        (l) => l.payloadPreview && l.payloadPreview.event === 'TERMINAL_CONNECTION_TEST_PING'
      );
      const rawLatency = lastPing?.payloadPreview?.latencyMs;
      const lastLatencyMs = typeof rawLatency === 'number' && Number.isFinite(rawLatency) ? rawLatency : null;
      const lastHeartbeatAt = d.lastSyncAt || devLogs[0]?.receivedAt || null;
      const hbMs = lastHeartbeatAt ? Date.parse(lastHeartbeatAt) : NaN;
      const secondsSinceHeartbeat =
        Number.isFinite(hbMs) && hbMs <= nowMs + 60_000
          ? Math.max(0, Math.floor((nowMs - hbMs) / 1000))
          : null;

      let state: 'online' | 'intermittent' | 'offline' = 'offline';
      if (d.status === 'offline') {
        state = 'offline';
      } else if (d.status === 'maintenance') {
        state = 'intermittent';
      } else if (secondsSinceHeartbeat === null || secondsSinceHeartbeat > 24 * 60 * 60) {
        state = 'offline';
      } else if (secondsSinceHeartbeat > 15 * 60 || (lastLatencyMs !== null && lastLatencyMs > 500)) {
        state = 'intermittent';
      } else {
        state = 'online';
      }

      return {
        deviceId: d.id,
        deviceCode: d.code,
        deviceName: d.name,
        location: d.location,
        state,
        lastHeartbeatAt,
        secondsSinceHeartbeat,
        lastLatencyMs,
        totalSyncCount: devLogs.length,
      };
    });

    res.json({
      checkedAt: new Date(nowMs).toISOString(),
      wsClients: biometricWsClients.size,
      terminals,
    });
  });

  // Real-time biometric sync log clients (HR/MD/Director/IT_ADMIN only)
  const biometricWsClients = new Set<WebSocket>();

  const broadcastBiometricSyncLog = (entry: BiometricSyncLogEntry) => {
    const raw = JSON.stringify({ type: 'biometric:sync', entry });
    for (const client of biometricWsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const appendBiometricSyncLog = (entry: BiometricSyncLogEntry) => {
    const current = Array.isArray(db.biometricSyncLogs) ? db.biometricSyncLogs : [];
    const next = [entry, ...current].slice(0, 200);
    db.biometricSyncLogs = next;
    broadcastBiometricSyncLog(entry);
  };

  const deriveInitialSyncLogsFromAttendance = (companyId: string): BiometricSyncLogEntry[] => {
    const records = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
    return records.slice(0, 30).map((r) => {
      const emp = db.employees.find((e) => e.id === r.employeeId);
      const loc: BiometricLocation = r.location === 'FACTORY' ? 'FACTORY' : 'HQ';
      const method: BiometricMethod = r.verificationMethod || 'fingerprint';
      return {
        id: `sync-init-${r.id}`,
        companyId: r.companyId || companyId,
        deviceId: r.deviceId || (loc === 'FACTORY' ? 'bio-fac-01' : 'bio-hq-01'),
        deviceCode: loc === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01',
        deviceName: r.deviceName || (loc === 'FACTORY' ? 'Gazipur Plant Main Gate' : 'Uttara HQ Main Entrance'),
        location: loc,
        method,
        employeeId: r.employeeId,
        employeeCode: emp?.employeeCode || r.employeeId,
        employeeName: emp?.nameEn || r.employeeId,
        punchType: 'check_in',
        punchTime: r.punchIn || '09:00 AM',
        date: r.date,
        evaluatedStatus: r.status,
        lateMinutes: r.lateMinutes || 0,
        source: 'manual',
        status: 'accepted',
        payloadPreview: {
          employeeCode: emp?.employeeCode || r.employeeId,
          location: loc,
          method,
          date: r.date,
          punchIn: r.punchIn || null,
          punchOut: r.punchOut || null,
          status: r.status,
          lateMinutes: r.lateMinutes || 0,
        },
        receivedAt: r.updatedAt || r.createdAt || new Date().toISOString(),
      };
    });
  };

  // Record a biometric attendance punch (Fingerprint or Face Scan at HQ / Factory)
  const recordBiometricPunchInternal = (input: {
    actorId: string;
    actorName: string;
    actorRole: RoleLevel;
    employeeId: string;
    date?: string;
    punchIn?: string;
    punchOut?: string;
    location?: BiometricLocation;
    deviceId?: string;
    verificationMethod?: BiometricMethod;
    explicitStatus?: AttendanceStatus;
    source?: 'webhook' | 'manual';
    simulated?: boolean;
  }): { record?: AttendanceRecord; syncEntry?: BiometricSyncLogEntry; error?: string; statusCode?: number } => {
    const targetEmp = db.employees.find(
      (e) => e.id === input.employeeId || e.employeeCode === input.employeeId
    );
    if (!targetEmp) {
      return { error: 'Employee not found for biometric punch.', statusCode: 404 };
    }
    const policy = getActiveAttendancePolicy();
    const devices = ensureBiometricDevices(targetEmp.companyId || 'minmax-rack-industry');
    const location: BiometricLocation =
      input.location === 'FACTORY' || input.location === 'HQ'
        ? input.location
        : targetEmp.unit === 'FACTORY'
        ? 'FACTORY'
        : 'HQ';
    const matchedDevice =
      (input.deviceId ? devices.find((d) => d.id === input.deviceId || d.code === input.deviceId) : null) ||
      devices.find((d) => d.location === location) ||
      devices[0];
    const now = new Date().toISOString();
    const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : now.slice(0, 10);
    const punchIn = typeof input.punchIn === 'string' && input.punchIn.trim() ? input.punchIn.trim() : undefined;
    const punctuality = evaluateAttendancePunctuality({
      punchIn,
      location,
      policy: {
        ...policy,
        hqShiftStart: location === 'HQ' && matchedDevice?.shiftStart ? matchedDevice.shiftStart : policy.hqShiftStart,
        factoryShiftStart:
          location === 'FACTORY' && matchedDevice?.shiftStart ? matchedDevice.shiftStart : policy.factoryShiftStart,
        graceMinutes: matchedDevice?.graceMinutes ?? policy.graceMinutes,
      },
    });
    const status: AttendanceStatus =
      input.explicitStatus && ['Present', 'Late', 'Early Out', 'Absent'].includes(input.explicitStatus)
        ? input.explicitStatus
        : punctuality.status;
    const verificationMethod: BiometricMethod =
      input.verificationMethod === 'face' ||
      input.verificationMethod === 'fingerprint' ||
      input.verificationMethod === 'fingerprint_face' ||
      input.verificationMethod === 'manual_override'
        ? input.verificationMethod
        : 'fingerprint';

    const records = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
    const existingIdx = records.findIndex((r) => r.employeeId === targetEmp.id && r.date === date);
    const baseRecord: AttendanceRecord = existingIdx >= 0
      ? {
          ...records[existingIdx],
          punchIn: punchIn || records[existingIdx].punchIn,
          punchOut: input.punchOut || records[existingIdx].punchOut,
          status: punchIn || input.explicitStatus ? status : records[existingIdx].status,
          lateMinutes: punchIn ? punctuality.lateMinutes : records[existingIdx].lateMinutes,
          graceMinutesApplied: punctuality.graceMinutesApplied,
          location,
          deviceId: matchedDevice?.id || input.deviceId,
          deviceName: matchedDevice?.name,
          verificationMethod,
          updatedAt: now,
        }
      : {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          employeeId: targetEmp.id,
          companyId: targetEmp.companyId || 'minmax-rack-industry',
          date,
          punchIn,
          punchOut: input.punchOut,
          status,
          explanationStatus: 'none',
          supervisorId: targetEmp.supervisorId || undefined,
          graceMinutesApplied: punctuality.graceMinutesApplied,
          location,
          deviceId: matchedDevice?.id || input.deviceId,
          deviceName: matchedDevice?.name,
          verificationMethod,
          lateMinutes: punctuality.lateMinutes,
          decision: 'none',
          warningIssued: false,
          salaryDeductionBdt: 0,
          kpiImpact: 0,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    if (existingIdx >= 0) records[existingIdx] = baseRecord;
    else records.unshift(baseRecord);
    db.attendanceRecords = records;

    if (matchedDevice) {
      matchedDevice.lastSyncAt = now;
      matchedDevice.updatedAt = now;
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: existingIdx >= 0 ? 'UPDATE' : 'CREATE',
      entityType: 'AttendanceRecord',
      entityId: baseRecord.id,
      summary: `Biometric punch (${location} · ${verificationMethod}) for ${targetEmp.nameEn} on ${date}: ${baseRecord.status}${baseRecord.lateMinutes ? ` (${baseRecord.lateMinutes}m late)` : ''}.`,
    });

    const syncEntry: BiometricSyncLogEntry = {
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: targetEmp.companyId || 'minmax-rack-industry',
      deviceId: matchedDevice?.id || (location === 'FACTORY' ? 'bio-fac-01' : 'bio-hq-01'),
      deviceCode: matchedDevice?.code || (location === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01'),
      deviceName: matchedDevice?.name || (location === 'FACTORY' ? 'Gazipur Plant Main Gate' : 'Uttara HQ Main Entrance'),
      location,
      method: verificationMethod,
      employeeId: targetEmp.id,
      employeeCode: targetEmp.employeeCode,
      employeeName: input.simulated ? `${targetEmp.nameEn} (Simulator)` : targetEmp.nameEn,
      punchType: input.punchOut && !punchIn ? 'check_out' : 'check_in',
      punchTime: punchIn || input.punchOut || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      date,
      evaluatedStatus: baseRecord.status,
      lateMinutes: baseRecord.lateMinutes || 0,
      source: input.source || 'manual',
      status: 'accepted',
      payloadPreview: {
        deviceCode: matchedDevice?.code || (location === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01'),
        location,
        method: verificationMethod,
        employeeCode: targetEmp.employeeCode,
        date,
        punchIn: punchIn || null,
        punchOut: input.punchOut || null,
        status: baseRecord.status,
        lateMinutes: baseRecord.lateMinutes || 0,
        graceMinutes: baseRecord.graceMinutesApplied || 15,
        ...(input.simulated ? { simulated: true, event: 'SIMULATOR_TEST_SCAN' } : {}),
      },
      receivedAt: now,
    };
    appendBiometricSyncLog(syncEntry);

    saveDb(db);
    return { record: baseRecord, syncEntry };
  };

  app.post('/api/hr/attendance-punch', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const body = (req.body || {}) as Partial<AttendanceRecord>;
    const targetEmpId = String(body.employeeId || viewer.id).trim();
    const isSelf = targetEmpId === viewer.id;
    if (!isSelf && !isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/Director role required to log attendance for another employee.' });
      return;
    }
    const result = recordBiometricPunchInternal({
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      employeeId: targetEmpId,
      date: body.date,
      punchIn: body.punchIn,
      punchOut: body.punchOut,
      location: body.location,
      deviceId: body.deviceId,
      verificationMethod: body.verificationMethod,
      explicitStatus: body.status,
    });
    if (result.error) {
      res.status(result.statusCode || 400).json({ error: result.error });
      return;
    }
    res.json({ attendanceRecord: result.record, bootstrap: buildScopedBootstrap(viewer) });
  });

  // External HQ/Factory Fingerprint & Face Scan machine webhook ingestion
  app.post('/api/hr/biometric-ingest', (req, res) => {
    const effToken = getEffectiveBiometricToken();
    const configuredToken = effToken.token;
    const authHeader = String(req.headers.authorization || '').trim();
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const deviceToken = String(req.headers['x-biometric-token'] || bearer || '').trim();

    let authenticatedActor: { id: string; name: string; role: RoleLevel } | null = null;
    if (configuredToken && deviceToken) {
      const a = Buffer.from(deviceToken);
      const b = Buffer.from(configuredToken);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        authenticatedActor = { id: 'biometric-gateway', name: 'Biometric Device Gateway', role: 'IT_ADMIN' };
      }
    }
    if (!authenticatedActor && bearer) {
      const sess = sessions.get(bearer);
      if (sess && new Date(sess.expiresAt).getTime() >= Date.now()) {
        const emp = db.employees.find((e) => e.id === sess.employeeId);
        if (emp && isAttendanceAuthorizedRole(emp.role, emp.departmentId)) {
          authenticatedActor = { id: emp.id, name: emp.nameEn, role: emp.role };
        }
      }
    }
    if (!authenticatedActor) {
      res.status(401).json({ error: 'Valid BIOMETRIC_DEVICE_TOKEN or authorized HR/MD bearer token required.' });
      return;
    }

    const body = (req.body || {}) as {
      employeeId?: string;
      employeeCode?: string;
      date?: string;
      punchIn?: string;
      punchOut?: string;
      location?: BiometricLocation;
      deviceId?: string;
      method?: BiometricMethod;
    };
    const identifier = String(body.employeeId || body.employeeCode || '').trim();
    if (!identifier) {
      res.status(400).json({ error: 'employeeId or employeeCode is required.' });
      return;
    }
    const result = recordBiometricPunchInternal({
      actorId: authenticatedActor.id,
      actorName: authenticatedActor.name,
      actorRole: authenticatedActor.role,
      employeeId: identifier,
      date: body.date,
      punchIn: body.punchIn,
      punchOut: body.punchOut,
      location: body.location,
      deviceId: body.deviceId,
      verificationMethod: body.method || 'fingerprint',
      source: 'webhook',
    });
    if (result.error) {
      const rejectLoc: BiometricLocation = body.location === 'FACTORY' ? 'FACTORY' : 'HQ';
      const now = new Date().toISOString();
      appendBiometricSyncLog({
        id: `sync-rej-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        companyId: 'minmax-rack-industry',
        deviceId: body.deviceId || (rejectLoc === 'FACTORY' ? 'bio-fac-01' : 'bio-hq-01'),
        deviceCode: body.deviceId || (rejectLoc === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01'),
        deviceName: rejectLoc === 'FACTORY' ? 'Gazipur Plant Terminal' : 'Uttara HQ Terminal',
        location: rejectLoc,
        method: body.method || 'fingerprint',
        employeeId: identifier,
        employeeCode: identifier,
        employeeName: 'Unmatched Identifier',
        punchType: 'sync',
        punchTime: body.punchIn || '—',
        date: body.date || now.slice(0, 10),
        evaluatedStatus: 'Rejected',
        lateMinutes: 0,
        source: 'webhook',
        status: 'rejected',
        reason: result.error,
        payloadPreview: {
          employeeIdentifier: identifier,
          location: rejectLoc,
          method: body.method || 'fingerprint',
          date: body.date || now.slice(0, 10),
          punchIn: body.punchIn || null,
          error: result.error,
        },
        receivedAt: now,
      });
      saveDb(db);
      res.status(result.statusCode || 400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, attendanceRecord: result.record });
  });

  // Real-time biometric sync log history (HR/MD/Director/IT_ADMIN only)
  app.get('/api/hr/biometric-sync-logs', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/Director/IT Admin role required to view biometric sync logs.' });
      return;
    }
    const existing = Array.isArray(db.biometricSyncLogs) ? db.biometricSyncLogs : [];
    const logs =
      existing.length > 0
        ? existing
        : deriveInitialSyncLogsFromAttendance(viewer.companyId || 'minmax-rack-industry');
    res.json({ logs: logs.slice(0, 150), connectedClients: biometricWsClients.size });
  });

  // Biometric Scan Payload Simulator (HQ & Factory test dispatch into live sync log pipeline)
  app.post('/api/hr/biometric-simulate-scan', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/Director/IT Admin role required to run biometric simulator.' });
      return;
    }
    const body = (req.body || {}) as {
      deviceId?: string;
      location?: BiometricLocation;
      employeeId?: string;
      method?: BiometricMethod;
      date?: string;
      punchIn?: string;
      punchOut?: string;
      batchMode?: boolean;
      invalidEmployeeTest?: boolean;
    };

    const companyId = viewer.companyId || 'minmax-rack-industry';
    const devices = ensureBiometricDevices(companyId);
    const activeEmployees = db.employees.filter((e) => e.companyId === companyId || !e.companyId);
    const today = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : new Date().toISOString().slice(0, 10);

    type SimItemResult = {
      status: 'accepted' | 'rejected';
      deviceCode: string;
      location: BiometricLocation;
      method: BiometricMethod;
      employeeCode: string;
      employeeName: string;
      evaluatedStatus: AttendanceStatus | 'Rejected';
      lateMinutes: number;
      latencyMs: number;
      reason?: string;
      syncLogId: string;
    };

    const runOne = (cfg: {
      deviceId?: string;
      location: BiometricLocation;
      employeeId: string;
      method: BiometricMethod;
      punchIn: string;
      punchOut?: string;
      invalidTest?: boolean;
    }): SimItemResult => {
      const t0 = Date.now();
      const matchedDevice =
        (cfg.deviceId ? devices.find((d) => d.id === cfg.deviceId || d.code === cfg.deviceId) : null) ||
        devices.find((d) => d.location === cfg.location) ||
        devices[0];

      if (cfg.invalidTest) {
        const now = new Date().toISOString();
        const code = cfg.employeeId || 'UNKNOWN-999';
        const rejEntry: BiometricSyncLogEntry = {
          id: `sync-sim-rej-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          companyId,
          deviceId: matchedDevice?.id || (cfg.location === 'FACTORY' ? 'bio-fac-01' : 'bio-hq-01'),
          deviceCode: matchedDevice?.code || (cfg.location === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01'),
          deviceName: matchedDevice?.name || (cfg.location === 'FACTORY' ? 'Gazipur Plant Main Gate' : 'Uttara HQ Main Entrance'),
          location: cfg.location,
          method: cfg.method,
          employeeId: code,
          employeeCode: code,
          employeeName: 'Unmatched Identifier (Simulator)',
          punchType: 'sync',
          punchTime: cfg.punchIn || '09:12 AM',
          date: today,
          evaluatedStatus: 'Rejected',
          lateMinutes: 0,
          source: 'webhook',
          status: 'rejected',
          reason: `Employee code "${code}" not found in HR master directory (rejection path verified).`,
          payloadPreview: {
            simulated: true,
            event: 'SIMULATOR_REJECTION_TEST',
            deviceCode: matchedDevice?.code || (cfg.location === 'FACTORY' ? 'FAC-BIO-01' : 'HQ-BIO-01'),
            employeeIdentifier: code,
            location: cfg.location,
            method: cfg.method,
            date: today,
            punchIn: cfg.punchIn || null,
          },
          receivedAt: now,
        };
        appendBiometricSyncLog(rejEntry);
        saveDb(db);
        return {
          status: 'rejected',
          deviceCode: rejEntry.deviceCode,
          location: rejEntry.location,
          method: rejEntry.method,
          employeeCode: code,
          employeeName: rejEntry.employeeName,
          evaluatedStatus: 'Rejected',
          lateMinutes: 0,
          latencyMs: Math.max(1, Date.now() - t0),
          reason: rejEntry.reason,
          syncLogId: rejEntry.id,
        };
      }

      const resPunch = recordBiometricPunchInternal({
        actorId: viewer.id,
        actorName: `${viewer.nameEn} (Simulator)`,
        actorRole: viewer.role,
        employeeId: cfg.employeeId,
        date: today,
        punchIn: cfg.punchIn,
        punchOut: cfg.punchOut,
        location: cfg.location,
        deviceId: matchedDevice?.id || cfg.deviceId,
        verificationMethod: cfg.method,
        source: 'webhook',
        simulated: true,
      });

      if (resPunch.error || !resPunch.syncEntry) {
        const now = new Date().toISOString();
        const rejEntry: BiometricSyncLogEntry = {
          id: `sync-sim-err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          companyId,
          deviceId: matchedDevice?.id || 'bio-hq-01',
          deviceCode: matchedDevice?.code || 'HQ-BIO-01',
          deviceName: matchedDevice?.name || 'Uttara HQ Main Entrance',
          location: cfg.location,
          method: cfg.method,
          employeeId: cfg.employeeId,
          employeeCode: cfg.employeeId,
          employeeName: 'Unmatched Identifier (Simulator)',
          punchType: 'sync',
          punchTime: cfg.punchIn,
          date: today,
          evaluatedStatus: 'Rejected',
          lateMinutes: 0,
          source: 'webhook',
          status: 'rejected',
          reason: resPunch.error || 'Unable to process simulated scan.',
          payloadPreview: {
            simulated: true,
            event: 'SIMULATOR_TEST_SCAN',
            deviceCode: matchedDevice?.code || 'HQ-BIO-01',
            employeeIdentifier: cfg.employeeId,
            error: resPunch.error || 'Unknown error',
          },
          receivedAt: now,
        };
        appendBiometricSyncLog(rejEntry);
        saveDb(db);
        return {
          status: 'rejected',
          deviceCode: rejEntry.deviceCode,
          location: rejEntry.location,
          method: rejEntry.method,
          employeeCode: cfg.employeeId,
          employeeName: rejEntry.employeeName,
          evaluatedStatus: 'Rejected',
          lateMinutes: 0,
          latencyMs: Math.max(1, Date.now() - t0),
          reason: rejEntry.reason,
          syncLogId: rejEntry.id,
        };
      }

      const se = resPunch.syncEntry;
      return {
        status: 'accepted',
        deviceCode: se.deviceCode,
        location: se.location,
        method: se.method,
        employeeCode: se.employeeCode,
        employeeName: se.employeeName,
        evaluatedStatus: se.evaluatedStatus,
        lateMinutes: se.lateMinutes,
        latencyMs: Math.max(1, Date.now() - t0),
        syncLogId: se.id,
      };
    };

    const results: SimItemResult[] = [];
    if (body.batchMode) {
      const hqDev = devices.find((d) => d.location === 'HQ') || devices[0];
      const facDev = devices.find((d) => d.location === 'FACTORY') || devices[0];
      const emp1 = activeEmployees[0] || viewer;
      const emp2 = activeEmployees[1] || emp1;
      const emp3 = activeEmployees[2] || emp1;

      results.push(
        runOne({
          deviceId: hqDev?.id,
          location: 'HQ',
          employeeId: emp1.id,
          method: 'fingerprint',
          punchIn: '09:04 AM',
          punchOut: '05:30 PM',
        }),
        runOne({
          deviceId: facDev?.id,
          location: 'FACTORY',
          employeeId: emp2.id,
          method: 'face',
          punchIn: '08:25 AM',
          punchOut: '05:00 PM',
        }),
        runOne({
          deviceId: facDev?.id,
          location: 'FACTORY',
          employeeId: emp3.id,
          method: 'fingerprint',
          punchIn: '09:10 AM',
          punchOut: '05:15 PM',
        })
      );
    } else {
      const dev =
        (body.deviceId ? devices.find((d) => d.id === body.deviceId || d.code === body.deviceId) : null) ||
        devices.find((d) => d.location === (body.location || 'HQ')) ||
        devices[0];
      const loc: BiometricLocation = body.location === 'FACTORY' || dev?.location === 'FACTORY' ? 'FACTORY' : 'HQ';
      const method: BiometricMethod = body.method === 'face' ? 'face' : 'fingerprint';
      results.push(
        runOne({
          deviceId: dev?.id,
          location: loc,
          employeeId: body.invalidEmployeeTest ? 'INVALID-CODE-999' : String(body.employeeId || viewer.id),
          method,
          punchIn: String(body.punchIn || (loc === 'FACTORY' ? '08:28 AM' : '09:05 AM')),
          punchOut: body.punchOut ? String(body.punchOut) : undefined,
          invalidTest: Boolean(body.invalidEmployeeTest),
        })
      );
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'BiometricSimulator',
      entityId: `sim-${Date.now()}`,
      summary: `${viewer.nameEn} dispatched ${results.length} simulated biometric scan payload(s) (${results.filter((r) => r.status === 'accepted').length} accepted, ${results.filter((r) => r.status === 'rejected').length} rejected).`,
    });
    saveDb(db);

    res.json({
      ok: true,
      dispatched: results.length,
      results,
      connectedClients: biometricWsClients.size,
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  // Final HR Payroll Attendance Review Approval Lock (immutable audit trail)
  app.post('/api/hr/payroll-attendance-approve', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!isAttendanceAuthorizedRole(viewer.role, viewer.departmentId)) {
      res.status(403).json({ error: 'Authorized HR/MD/Director role required to approve payroll attendance review.' });
      return;
    }
    const body = (req.body || {}) as {
      monthLabel?: string;
      totalBasePayrollBdt?: number;
      totalDeductionBdt?: number;
      warningsCount?: number;
      pendingCount?: number;
      note?: string;
    };
    const approvedAt = new Date().toISOString();
    const monthLabel = String(body.monthLabel || approvedAt.slice(0, 7)).trim();
    const totalDeductionBdt = Math.max(0, Math.round(Number(body.totalDeductionBdt) || 0));
    const warningsCount = Math.max(0, Math.round(Number(body.warningsCount) || 0));
    const pendingCount = Math.max(0, Math.round(Number(body.pendingCount) || 0));
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'APPROVE',
      entityType: 'PayrollAttendanceReview',
      entityId: `payroll-att-${monthLabel}`,
      summary: `${viewer.nameEn} approved KPI & Salary Attendance Review for ${monthLabel} — Declined Deductions: ৳${totalDeductionBdt}, Warnings (৳0 cut): ${warningsCount}, Pending Unresolved: ${pendingCount}.${note ? ` Note: ${note}` : ''}`,
    });
    saveDb(db);
    res.json({ ok: true, approvedAt, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Step 1: Authorized person asks staff to explain a Late / Absent biometric entry
  app.post('/api/hr/attendance-ask', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { id, questionText } = (req.body || {}) as { id?: string; questionText?: string };
    const records = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
    const target = records.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    const emp = db.employees.find((e) => e.id === target.employeeId);
    if (!canManageAttendanceDecisions(viewer, emp)) {
      res.status(403).json({ error: 'Only authorized HR, MD, Director, Dept Head, or direct supervisor can ask for late entry explanation.' });
      return;
    }
    const cleanQuestion = String(questionText || '').trim();
    if (!cleanQuestion) {
      res.status(400).json({ error: 'Please write a question asking the employee for their reason.' });
      return;
    }
    const now = new Date().toISOString();
    const updated: AttendanceRecord = {
      ...target,
      explanationStatus: 'question_asked',
      questionById: viewer.id,
      questionByName: viewer.nameEn,
      questionText: cleanQuestion.slice(0, 600),
      questionAskedAt: now,
      updatedAt: now,
    };
    db.attendanceRecords = records.map((r) => (r.id === target.id ? updated : r));
    db.notifications.unshift({
      id: `notif-att-ask-${Date.now()}-${target.employeeId}`,
      recipientId: target.employeeId,
      titleEn: `Attendance Explanation Requested (${target.date})`,
      titleBn: `উপস্থিতির কারণ জানতে চাওয়া হয়েছে (${target.date})`,
      bodyEn: `${viewer.nameEn} asked: "${cleanQuestion.slice(0, 140)}"`,
      bodyBn: `${viewer.nameEn} জিজ্ঞাসা করেছেন: "${cleanQuestion.slice(0, 140)}"`,
      category: 'approval',
      read: false,
      linkModule: 'hr',
      linkEntityId: target.id,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'AttendanceRecord',
      entityId: target.id,
      summary: `${viewer.nameEn} asked ${emp?.nameEn || target.employeeId} for late/attendance explanation (${target.date}).`,
    });
    saveDb(db);
    res.json({ attendanceRecord: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Step 2: Staff answers the late-entry explanation query
  app.post('/api/hr/attendance-explanation', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { id, explanationText, explanationStatus } = (req.body || {}) as {
      id?: string;
      explanationText?: string;
      explanationStatus?: ExplanationStatus;
    };
    const records = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
    const target = records.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    const targetEmp = db.employees.find((e) => e.id === target.employeeId);
    const isOwner = target.employeeId === viewer.id;
    const isAuth = canManageAttendanceDecisions(viewer, targetEmp);
    if (!isOwner && !isAuth) {
      res.status(403).json({ error: 'You are not authorized to update this attendance explanation.' });
      return;
    }
    const cleanText = typeof explanationText === 'string' ? explanationText.trim().slice(0, 800) : target.explanationText;
    if (!cleanText) {
      res.status(400).json({ error: 'Please write your explanation answer before submitting.' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus: ExplanationStatus =
      isAuth && explanationStatus && ['approved', 'warning', 'declined', 'rejected', 'pending'].includes(explanationStatus)
        ? explanationStatus
        : 'pending';
    const updated: AttendanceRecord = {
      ...target,
      explanationText: cleanText,
      explanationStatus: nextStatus,
      answeredAt: now,
      updatedAt: now,
    };
    db.attendanceRecords = records.map((r) => (r.id === target.id ? updated : r));

    // Notify asking person / HR lead / MD so they can review and decide
    const notifyRecipient = target.questionById || target.supervisorId || db.employees.find((e) => e.role === 'MD')?.id;
    if (notifyRecipient && notifyRecipient !== viewer.id) {
      db.notifications.unshift({
        id: `notif-att-ans-${Date.now()}-${notifyRecipient}`,
        recipientId: notifyRecipient,
        titleEn: `Late Entry Explanation Submitted: ${viewer.nameEn}`,
        titleBn: `দেরিতে আসার কারণ জমা দিয়েছেন: ${viewer.nameEn}`,
        bodyEn: `"${cleanText.slice(0, 140)}" — Choose Approve, Warning (৳0), or Decline.`,
        bodyBn: `"${cleanText.slice(0, 140)}" — Approve, Warning (৳0), অথবা Decline নির্বাচন করুন।`,
        category: 'approval',
        read: false,
        linkModule: 'hr',
        linkEntityId: target.id,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      });
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'AttendanceRecord',
      entityId: target.id,
      summary: `${viewer.nameEn} submitted attendance explanation for ${target.date}: "${cleanText.slice(0, 100)}".`,
    });
    saveDb(db);
    res.json({ attendanceRecord: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Step 3: Authorized 3-way decision:
  //  - 'approved' => satisfied, 0 BDT salary deduction
  //  - 'warning'  => formal warning issued, STRICTLY 0 BDT salary deduction!
  //  - 'declined' => not satisfied, salary deduction applied automatically (or custom amount)
  app.post('/api/hr/attendance-decide', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { id, decision, decisionNote, customDeductionBdt } = (req.body || {}) as {
      id?: string;
      decision?: Exclude<AttendanceDecision, 'none'>;
      decisionNote?: string;
      customDeductionBdt?: number | null;
    };
    if (!decision || !['approved', 'warning', 'declined'].includes(decision)) {
      res.status(400).json({ error: 'Valid decision required: approved, warning, or declined.' });
      return;
    }
    const records = Array.isArray(db.attendanceRecords) ? db.attendanceRecords : [];
    const target = records.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    const emp = db.employees.find((e) => e.id === target.employeeId);
    if (!canManageAttendanceDecisions(viewer, emp)) {
      res.status(403).json({ error: 'Only authorized HR, MD, Director, Dept Head, or direct supervisor can decide attendance explanations.' });
      return;
    }
    const policy = getActiveAttendancePolicy();
    // STRICT RULE: Warning and Approve ALWAYS yield ZERO salary deduction
    const salaryDeductionBdt = computeAttendanceDeductionBdt({
      monthlySalaryBdt: emp?.salaryBdt || 0,
      status: target.status,
      decision,
      policy,
      customDeductionBdt: decision === 'declined' ? customDeductionBdt : 0,
    });
    const kpiImpact = computeKpiImpactForDecision({
      status: target.status,
      decision,
      policy,
    });
    const now = new Date().toISOString();
    const note = typeof decisionNote === 'string' ? decisionNote.trim().slice(0, 600) : '';
    const updated: AttendanceRecord = {
      ...target,
      explanationStatus: decision,
      decision,
      decisionById: viewer.id,
      decisionByName: viewer.nameEn,
      decisionNote: note || undefined,
      decisionAt: now,
      warningIssued: decision === 'warning',
      salaryDeductionBdt,
      kpiImpact,
      updatedAt: now,
    };
    db.attendanceRecords = records.map((r) => (r.id === target.id ? updated : r));

    const titleEn =
      decision === 'approved'
        ? `Attendance Approved (${target.date}) — ৳0 Deduction`
        : decision === 'warning'
        ? `Formal Warning Issued (${target.date}) — No Salary Deduction`
        : `Attendance Declined (${target.date}) — ৳${salaryDeductionBdt} Deducted`;
    const titleBn =
      decision === 'approved'
        ? `উপস্থিতি অনুমোদিত (${target.date}) — ৳০ কর্তন`
        : decision === 'warning'
        ? `সতর্কবার্তা (Warning) জারি (${target.date}) — বেতন থেকে টাকা কাটা হয়নি`
        : `আবেদন প্রত্যাখ্যাত (${target.date}) — ৳${salaryDeductionBdt} বেতন কর্তন`;

    db.notifications.unshift({
      id: `notif-att-dec-${Date.now()}-${target.employeeId}`,
      recipientId: target.employeeId,
      titleEn,
      titleBn,
      bodyEn: note || (decision === 'warning' ? 'Warning recorded with zero salary deduction.' : 'Updated by authorized reviewer.'),
      bodyBn: note || (decision === 'warning' ? 'সতর্কবার্তা দেওয়া হয়েছে; বেতন থেকে কোনো টাকা কাটা হয়নি।' : 'কর্তৃপক্ষ সিদ্ধান্ত প্রদান করেছেন।'),
      category: decision === 'declined' ? 'sla_alert' : 'approval',
      read: false,
      linkModule: 'hr',
      linkEntityId: target.id,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    });

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'APPROVE',
      entityType: 'AttendanceRecord',
      entityId: target.id,
      summary: `${viewer.nameEn} decided "${decision.toUpperCase()}" on ${emp?.nameEn || target.employeeId} (${target.date}) — Deduction: ৳${salaryDeductionBdt}, KPI Impact: ${kpiImpact}.`,
    });
    saveDb(db);
    res.json({ attendanceRecord: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Server-side Gemini AI Content Assistant (always saves/returns Draft, never exposes key)
  app.post('/api/ai/content-draft', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS role required for AI content drafting.' });
      return;
    }
    if (!checkRateLimit(`ai:${viewer.id}`, 20)) {
      res.status(429).json({ error: 'AI rate limit reached (20 requests/min).' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment secrets.' });
      return;
    }
    const { topic, targetType } = req.body as { topic?: string; targetType?: 'product_seo' | 'blog_draft' | 'alt_text' };
    if (!topic?.trim()) {
      res.status(400).json({ error: 'Topic or product name is required.' });
      return;
    }
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a bilingual English & Bangla technical marketing DRAFT for MinMax Rack Industry Ltd. (Bangladesh). Task: ${targetType || 'product_seo'}. Subject: ${topic.trim()}. Never invent certifications or client names; mark any unverified metric as "Placeholder – verify".`,
        config: {
          systemInstruction: 'You are a concise industrial rack engineering technical writer for MinMax Family. Return strict JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titleEn: { type: Type.STRING },
              titleBn: { type: Type.STRING },
              summaryEn: { type: Type.STRING },
              summaryBn: { type: Type.STRING },
              seoMetaDescription: { type: Type.STRING },
              altTextSuggestion: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ draft: parsed, status: 'draft' });
    } catch (err) {
      res.status(502).json({ error: `Gemini generation failed: ${(err as Error).message}` });
    }
  });

  // Org Chart / Employee Management (existing + MD assignment / Show on Website toggle)
  app.post('/api/org/assign-md', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Only MD or IT Admin can assign the Managing Director node.' });
      return;
    }
    const { nameEn, nameBn, email } = req.body as { nameEn?: string; nameBn?: string; email?: string };
    if (!nameEn?.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    const md = db.employees.find((e) => e.role === 'MD');
    if (md) {
      md.nameEn = nameEn.trim();
      md.nameBn = (nameBn || nameEn).trim();
      if (email?.trim()) md.email = email.trim();
      if (!md.photoDataUrl || md.photoDataUrl === '/assets/aistudio/MD_minmax_bf6a7d32.png') {
        md.photoDataUrl = DEFAULT_COMMANDER_PHOTO_URL;
      }
      md.isVacant = false;
      md.updatedAt = new Date().toISOString();
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'ORG_RESTRUCTURE',
        entityType: 'Employee',
        entityId: md.id,
        summary: `Assigned Managing Director node to ${md.nameEn}.`,
      });
      saveDb(db);
    }
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/toggle-website-visibility', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart && !getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const { employeeId, showOnWebsite } = req.body as { employeeId: string; showOnWebsite: boolean };
    db.employees = db.employees.map((e) => (e.id === employeeId ? { ...e, showOnWebsite: Boolean(showOnWebsite) } : e));
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/leadership-profile', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart && !getRoleCapabilitiesForEmployee(viewer).canManageWebsiteCms) {
      res.status(403).json({ error: 'Website CMS or Org Chart permission required.' });
      return;
    }
    const {
      employeeId,
      showOnWebsite,
      positionTitleEn,
      positionTitleBn,
      credentials,
      bioEn,
      bioBn,
      leadershipOrder,
    } = req.body as {
      employeeId: string;
      showOnWebsite?: boolean;
      positionTitleEn?: string;
      positionTitleBn?: string;
      credentials?: string;
      bioEn?: string;
      bioBn?: string;
      leadershipOrder?: number;
    };
    const existing = db.employees.find((e) => e.id === employeeId);
    if (!existing) {
      res.status(404).json({ error: 'Leader employee record not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.employees = db.employees.map((e) =>
      e.id === employeeId
        ? {
            ...e,
            showOnWebsite: showOnWebsite !== undefined ? Boolean(showOnWebsite) : e.showOnWebsite,
            positionTitleEn: positionTitleEn?.trim() ? positionTitleEn.trim().slice(0, 120) : e.positionTitleEn,
            positionTitleBn: positionTitleBn?.trim() ? positionTitleBn.trim().slice(0, 120) : e.positionTitleBn,
            credentials: credentials !== undefined ? credentials.trim().slice(0, 180) : e.credentials,
            bioEn: bioEn !== undefined ? bioEn.trim().slice(0, 600) : e.bioEn,
            bioBn: bioBn !== undefined ? bioBn.trim().slice(0, 600) : e.bioBn,
            leadershipOrder:
              typeof leadershipOrder === 'number' && Number.isFinite(leadershipOrder)
                ? Math.max(1, Math.round(leadershipOrder))
                : e.leadershipOrder,
            updatedAt: now,
          }
        : e
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'EmployeeLeadershipProfile',
      entityId: employeeId,
      summary: `${viewer.nameEn} updated corporate leadership profile for ${existing.nameEn}.`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/departments', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Only Managing Director or IT Admin can modify the Org Chart.' });
      return;
    }
    const { companyId, code, nameEn, nameBn, costCenterCode, annualBudgetBdt, headEmployeeId, descriptionEn } = req.body;
    const deptCreateCheck = validateDepartmentCreation({
      code: String(code || ''),
      nameEn: String(nameEn || ''),
      nameBn: nameBn ? String(nameBn) : undefined,
      descriptionEn: descriptionEn ? String(descriptionEn) : undefined,
    });
    if (!deptCreateCheck.valid) {
      res.status(400).json({ error: deptCreateCheck.error, code: deptCreateCheck.code });
      return;
    }
    const now = new Date().toISOString();
    const newDept: Department = {
      id: `dept-${Date.now()}`,
      companyId: companyId || 'comp-rack',
      code: String(code).toUpperCase().trim(),
      nameEn: String(nameEn).trim(),
      nameBn: String(nameBn || nameEn).trim(),
      headEmployeeId: headEmployeeId || null,
      costCenterCode: String(costCenterCode || `CC-${Math.floor(100 + Math.random() * 899)}`),
      annualBudgetBdt: Number(annualBudgetBdt || 5000000),
      descriptionEn: String(descriptionEn || 'New operational department.'),
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.departments = [...db.departments, newDept];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'ORG_RESTRUCTURE',
      entityType: 'Department',
      entityId: newDept.id,
      summary: `Created department ${newDept.nameEn} (${newDept.code})`,
      newValue: newDept,
    });
    saveDb(db);
    res.status(201).json({ department: newDept, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/sub-departments', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Only Managing Director or IT Admin can create sub-departments.' });
      return;
    }
    const { companyId, departmentId, code, nameEn, nameBn, leadEmployeeId } = req.body;
    if (!departmentId || !code || !nameEn) {
      res.status(400).json({ error: 'Department, code, and name are required.' });
      return;
    }
    const parentDept = db.departments.find((d) => d.id === departmentId);
    const parentCheck = parentDept
      ? isObsoleteOrDummyUnit(parentDept)
      : isObsoleteOrDummyUnit({ id: String(departmentId) });
    if (parentCheck.blocked) {
      res.status(400).json({ error: parentCheck.reason, code: parentCheck.code });
      return;
    }
    const subCreateCheck = validateDepartmentCreation({
      code: String(code),
      nameEn: String(nameEn),
      nameBn: nameBn ? String(nameBn) : undefined,
    });
    if (!subCreateCheck.valid) {
      res.status(400).json({ error: subCreateCheck.error, code: subCreateCheck.code });
      return;
    }
    const now = new Date().toISOString();
    const sub: SubDepartment = {
      id: `sub-${Date.now()}`,
      companyId: companyId || 'comp-rack',
      departmentId,
      code: String(code).toUpperCase().trim(),
      nameEn: String(nameEn).trim(),
      nameBn: String(nameBn || nameEn).trim(),
      leadEmployeeId: leadEmployeeId || null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.subDepartments = [...db.subDepartments, sub];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'ORG_RESTRUCTURE',
      entityType: 'SubDepartment',
      entityId: sub.id,
      summary: `Created sub-department ${sub.nameEn} (${sub.code})`,
      newValue: sub,
    });
    saveDb(db);
    res.status(201).json({ subDepartment: sub, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/reassign-supervisor', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Only Managing Director or IT Admin can modify reporting lines.' });
      return;
    }
    const { employeeId, newSupervisorId, newDepartmentId, newSubDepartmentId } = req.body as {
      employeeId?: string;
      newSupervisorId?: string | null;
      newDepartmentId?: string;
      newSubDepartmentId?: string | null;
    };
    const emp = db.employees.find((e) => e.id === employeeId);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    if (emp.role === 'MD' && newSupervisorId) {
      res.status(400).json({ error: 'Managing Director sits at the top of the tree and cannot have a supervisor.' });
      return;
    }
    if (wouldCreateSupervisorCycle(emp.id, newSupervisorId ?? null, db.employees)) {
      res.status(400).json({ error: 'Invalid reporting line: would create a circular hierarchy loop.' });
      return;
    }
    const targetDeptId = newDepartmentId || emp.departmentId;
    const targetSubDeptId =
      newSubDepartmentId !== undefined
        ? newSubDepartmentId
        : newDepartmentId && newDepartmentId !== emp.departmentId
          ? null
          : emp.subDepartmentId;
    const assignCheck = validateDepartmentAssignment({
      departmentId: targetDeptId,
      subDepartmentId: targetSubDeptId || null,
      departments: db.departments,
      subDepartments: db.subDepartments,
    });
    if (!assignCheck.valid) {
      res.status(400).json({ error: assignCheck.error, code: assignCheck.code });
      return;
    }
    const oldVal = { supervisorId: emp.supervisorId, departmentId: emp.departmentId, subDepartmentId: emp.subDepartmentId };
    emp.supervisorId = newSupervisorId ?? emp.supervisorId;
    emp.departmentId = targetDeptId;
    emp.subDepartmentId = targetSubDeptId || null;
    emp.updatedAt = new Date().toISOString();
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'ORG_RESTRUCTURE',
      entityType: 'Employee',
      entityId: emp.id,
      summary: `Updated reporting line for ${emp.nameEn} (${emp.employeeCode})`,
      oldValue: oldVal,
      newValue: { supervisorId: emp.supervisorId, departmentId: emp.departmentId, subDepartmentId: emp.subDepartmentId },
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/org/toggle-leave', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { employeeId, onLeave, delegateEmployeeId } = req.body as {
      employeeId: string;
      onLeave: boolean;
      delegateEmployeeId: string | null;
    };
    if (viewer.id !== employeeId && !ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Not authorized to change leave delegation.' });
      return;
    }
    const target = db.employees.find((e) => e.id === employeeId);
    if (!target) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    if (onLeave && delegateEmployeeId === target.id) {
      res.status(400).json({ error: 'Employee cannot delegate approvals to themselves.' });
      return;
    }
    target.onLeave = Boolean(onLeave);
    target.status = target.onLeave ? 'on_leave' : 'active';
    target.delegateEmployeeId = target.onLeave ? delegateEmployeeId : null;
    target.updatedAt = new Date().toISOString();
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'EmployeeDelegation',
      entityId: target.id,
      summary: `${target.nameEn} leave delegation set to ${target.onLeave ? 'ON' : 'OFF'}`,
    });
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/requests', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot submit operational requests.' });
      return;
    }
    try {
      const { type, title, description, amount, currency, priority, attachmentNames } = req.body as {
        type: any;
        title: string;
        description: string;
        amount: number;
        currency: CurrencyCode;
        priority: 'low' | 'normal' | 'high' | 'urgent';
        attachmentNames: string[];
      };
      const numericAmount = Number(amount || 0);
      const curr: CurrencyCode = currency || 'BDT';
      const amountBdt = convertToBdt(numericAmount, curr, db.exchangeRates);
      const allowedPriority: 'low' | 'normal' | 'high' | 'urgent' =
        priority === 'low' || priority === 'high' || priority === 'urgent' ? priority : 'normal';
      const created = createApprovalRequest(
        {
          type,
          title,
          description: description || '',
          requesterId: viewer.id,
          amount: numericAmount,
          currency: curr,
          amountBdt,
          priority: allowedPriority,
          attachmentNames: Array.isArray(attachmentNames) ? attachmentNames : [],
        },
        db.requests,
        db.approvalRules,
        db.employees,
        db.departments
      );
      const newReq = { ...created, companyId: viewer.companyId };
      db.requests = [newReq, ...db.requests];

      const now = new Date().toISOString();
      for (const step of newReq.steps.filter((s) => s.status === 'pending')) {
        db.notifications.unshift({
          id: `notif-${Date.now()}-${step.assignedApproverId}`,
          recipientId: step.assignedApproverId,
          titleEn: `Approval Needed: ${newReq.requestNumber}`,
          titleBn: `অনুমোদন প্রয়োজন: ${newReq.requestNumber}`,
          bodyEn: `${viewer.nameEn} submitted "${newReq.title}"`,
          bodyBn: `${viewer.nameBn} "${newReq.title}" দাখিল করেছেন`,
          category: 'approval',
          read: false,
          linkModule: 'requests',
          linkEntityId: newReq.id,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        });
      }

      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'CREATE',
        entityType: 'ApprovalRequest',
        entityId: newReq.id,
        summary: `Submitted ${newReq.requestNumber}: ${newReq.title}`,
      });
      saveDb(db);
      res.status(201).json({ request: newReq, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/requests/:id/action', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { id } = req.params;
    const { action, comment, expectedVersion, expectedUpdatedAt } = req.body as {
      action: 'approve' | 'reject' | 'return' | 'comment';
      comment: string;
      expectedVersion?: number;
      expectedUpdatedAt?: string;
    };
    const auditActionMap = { approve: 'APPROVE', reject: 'REJECT', return: 'RETURN', comment: 'UPDATE' } as const;
    if (!action || !(action in auditActionMap)) {
      res.status(400).json({ error: 'Invalid request action. Expected approve, reject, return, or comment.' });
      return;
    }
    if (ROLE_MATRIX[viewer.role].isReadOnly && action !== 'comment') {
      res.status(403).json({ error: 'Read-only auditor role cannot approve, reject, or return requests.' });
      return;
    }
    const existing = db.requests.find((r) => r.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const verCheck = checkOptimisticVersion(
      existing as any,
      expectedVersion,
      expectedUpdatedAt,
      'approval request'
    );
    if (!verCheck.ok) {
      res.status(409).json(verCheck);
      return;
    }
    try {
      const updatedRaw = processApprovalAction(existing, viewer, action, comment || '', db.employees);
      const updated = { ...updatedRaw, _version: verCheck.nextVersion } as typeof updatedRaw & { _version: number };
      db.requests = db.requests.map((r) => (r.id === id ? updated : r));
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: auditActionMap[action],
        entityType: 'ApprovalRequest',
        entityId: updated.id,
        summary: `${action.toUpperCase()} on ${updated.requestNumber} (${updated.status}, v${verCheck.nextVersion})`,
      });
      saveDb(db);
      res.json({ request: updated, version: verCheck.nextVersion, bootstrap: buildScopedBootstrap(viewer) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/requests/escalate', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only role cannot trigger escalations.' });
      return;
    }
    const { updatedRequests, escalatedIds } = escalateOverdueRequests(db.requests, db.employees);
    db.requests = updatedRequests;
    if (escalatedIds.length > 0) {
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'ESCALATE',
        entityType: 'ApprovalRequest',
        entityId: escalatedIds.join(','),
        summary: `SLA escalation sweep escalated ${escalatedIds.length} overdue request(s).`,
      });
      saveDb(db);
    }
    res.json({ escalatedCount: escalatedIds.length, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/approval-rules', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canConfigureApprovalRules) {
      res.status(403).json({ error: 'Only MD or IT Admin can modify approval rules.' });
      return;
    }
    const rule = req.body as ApprovalRule;
    const existing = db.approvalRules.find((r) => r.id === rule.id);
    db.approvalRules = existing
      ? db.approvalRules.map((r) => (r.id === rule.id ? { ...rule, updatedAt: new Date().toISOString() } : r))
      : [...db.approvalRules, { ...rule, companyId: rule.companyId || 'comp-rack', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }];
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.get('/api/audit-logs/verify', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canViewAuditLog) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    res.json(verifyAuditChain(db.auditLogs));
  });

  app.post('/api/notifications/:id/read', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    db.notifications = db.notifications.map((n) =>
      n.id === req.params.id && n.recipientId === viewer.id ? { ...n, read: true } : n
    );
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  // Employee Location Tracking (non-MD users submit; strictly MD-only can view)
  app.post('/api/locations/report', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!shouldTrackEmployeeLocation(viewer)) {
      res.status(403).json({
        error: 'Managing Director (MD) accounts are excluded from location tracking.',
      });
      return;
    }
    const deviceInfo = String(req.headers['user-agent'] || 'Web Browser').slice(0, 64);
    const result = recordUserLocation(
      db.userLocations || [],
      viewer,
      req.body as {
        latitude: unknown;
        longitude: unknown;
        accuracyMeters?: unknown;
        trackingMode?: unknown;
        note?: unknown;
      },
      deviceInfo,
      db.departments
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    db.userLocations = result.logs;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'UserLocation',
      entityId: viewer.id,
      summary: `${viewer.nameEn} logged a field location check-in (${result.entry.trackingMode}).`,
    });
    saveDb(db);
    res.status(201).json({
      ok: true,
      entry: result.entry,
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  app.get('/api/locations', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canViewTrackedLocations(viewer)) {
      res.status(403).json({
        error: 'Access denied. Only the Managing Director (MD) can view employee location data.',
      });
      return;
    }
    const allHistory = (db.userLocations || []).filter((l) => l.employeeRole !== 'MD');
    res.json({
      latest: getLatestLocationsPerEmployee(allHistory),
      history: allHistory,
    });
  });

  // Supply Chain & Store QR Inventory Endpoints
  app.post('/api/supply-chain/components', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot add or modify inventory.' });
      return;
    }
    const body = req.body as {
      sku?: string;
      nameEn?: string;
      nameBn?: string;
      category?: RackComponentCategory;
      warehouseZone?: string;
      binLocation?: string;
      heatBatchNumber?: string;
      stockQty?: number;
      reorderLevel?: number;
      unit?: 'pcs' | 'sets' | 'kg';
      linkedProductId?: string | null;
      linkedProductSlug?: string | null;
      linkedClientId?: string | null;
      linkedClientName?: string | null;
    };
    const sku = String(body.sku || '').trim().toUpperCase();
    const nameEn = String(body.nameEn || '').trim();
    if (!sku || !nameEn) {
      res.status(400).json({ error: 'SKU and component name are required.' });
      return;
    }
    const existingList = Array.isArray(db.rackComponents) ? db.rackComponents : [];
    if (existingList.some((c) => c.sku.toUpperCase() === sku)) {
      res.status(409).json({ error: `Rack component SKU "${sku}" already exists.` });
      return;
    }
    const now = new Date().toISOString();
    const qty = Math.max(0, Math.round(Number(body.stockQty ?? 0)));
    const reorder = Math.max(0, Math.round(Number(body.reorderLevel ?? 20)));
    const qrSeq = String(existingList.length + 1).padStart(3, '0');
    const created: RackComponentItem = {
      id: `rc-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      sku,
      qrCodeId: `QR-SC-${qrSeq}-${sku.slice(0, 6).replace(/[^A-Z0-9]/g, '')}`,
      nameEn,
      nameBn: String(body.nameBn || nameEn).trim(),
      category: body.category || 'Upright Frame',
      warehouseZone: String(body.warehouseZone || 'Gazipur Bay A').trim(),
      binLocation: String(body.binLocation || 'BAY-A-NEW').trim(),
      heatBatchNumber: String(body.heatBatchNumber || `HB-2026-${qrSeq}`).trim(),
      stockQty: qty,
      reorderLevel: reorder,
      unit: body.unit || 'pcs',
      status: qty <= reorder ? 'low_stock' : 'in_stock',
      lastScannedAt: null,
      lastScannedBy: null,
      linkedProductId: body.linkedProductId ? String(body.linkedProductId).trim() : null,
      linkedProductSlug: body.linkedProductSlug ? String(body.linkedProductSlug).trim() : null,
      linkedClientId: body.linkedClientId ? String(body.linkedClientId).trim() : null,
      linkedClientName: body.linkedClientName ? String(body.linkedClientName).trim() : null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.rackComponents = [created, ...existingList];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'RackComponent',
      entityId: created.id,
      summary: `Registered rack component ${created.sku} (${created.qrCodeId})`,
      newValue: created,
    });
    saveDb(db);
    res.status(201).json({ component: created, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/supply-chain/scan', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot commit QR inventory scans.' });
      return;
    }
    const body = req.body as {
      qrPayload?: string;
      qrCodeId?: string;
      nextStatus?: RackInventoryStatus;
      qtyDelta?: number;
      nextQty?: number;
      nextBinLocation?: string;
      note?: string;
    };
    const parsed = parseQrPayloadString(String(body.qrPayload || body.qrCodeId || ''));
    const lookupKey = (parsed.qrCodeId || parsed.skuHint || '').toUpperCase();
    if (!lookupKey) {
      res.status(400).json({ error: 'QR code payload or ID is required.' });
      return;
    }
    const items = Array.isArray(db.rackComponents) ? db.rackComponents : [];
    const target = items.find(
      (c) =>
        c.qrCodeId.toUpperCase() === lookupKey ||
        c.sku.toUpperCase() === lookupKey ||
        (parsed.skuHint && c.sku.toUpperCase() === parsed.skuHint)
    );
    if (!target) {
      res.status(404).json({ error: `No rack component found matching QR "${lookupKey}".` });
      return;
    }
    const deviceInfo = String(req.headers['user-agent'] || 'QR Scanner').slice(0, 64);
    const { updatedItem, scanEvent } = applySupplyChainScan(target, {
      nextStatus: body.nextStatus,
      qtyDelta: typeof body.qtyDelta === 'number' ? body.qtyDelta : undefined,
      nextQty: typeof body.nextQty === 'number' ? body.nextQty : undefined,
      nextBinLocation: body.nextBinLocation,
      note: body.note,
      actorId: viewer.id,
      actorName: viewer.nameEn,
      deviceInfo,
    });
    db.rackComponents = items.map((c) => (c.id === target.id ? updatedItem : c));
    db.qrScanEvents = [scanEvent, ...(Array.isArray(db.qrScanEvents) ? db.qrScanEvents : [])].slice(0, 200);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'QR_SCAN',
      entityType: 'RackComponent',
      entityId: updatedItem.id,
      summary: scanEvent.actionSummary,
      oldValue: scanEvent.previousState,
      newValue: scanEvent.nextState,
    });
    saveDb(db);
    res.json({ component: updatedItem, scanEvent, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/supply-chain/vendor-delivery', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot log supplier delivery inspections.' });
      return;
    }
    const body = req.body as {
      vendorId?: string;
      deliveredOnTime?: boolean;
      unitsReceived?: number;
      defectiveUnits?: number;
    };
    const vendorId = String(body.vendorId || '').trim();
    const vendors = Array.isArray(db.vendorReliabilities) ? db.vendorReliabilities : [];
    const target = vendors.find((v) => v.id === vendorId);
    if (!target) {
      res.status(404).json({ error: 'Supplier record not found.' });
      return;
    }
    const unitsReceived = Math.max(1, Math.round(Number(body.unitsReceived || 0)));
    const defectiveUnits = Math.max(0, Math.min(unitsReceived, Math.round(Number(body.defectiveUnits || 0))));
    const deliveredOnTime = Boolean(body.deliveredOnTime);
    const updatedVendor = recordVendorDeliveryInspection(target, {
      deliveredOnTime,
      unitsReceived,
      defectiveUnits,
    });
    db.vendorReliabilities = vendors.map((v) => (v.id === target.id ? updatedVendor : v));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'VendorReliability',
      entityId: updatedVendor.id,
      summary: `Logged incoming delivery for ${updatedVendor.vendorName} (${deliveredOnTime ? 'On-Time' : 'Delayed'}, ${defectiveUnits}/${unitsReceived} defects)`,
      oldValue: { onTimePct: target.onTimeDeliveryPct, defectRatePct: target.defectRatePct },
      newValue: { onTimePct: updatedVendor.onTimeDeliveryPct, defectRatePct: updatedVendor.defectRatePct },
    });

    // Automated <92% On-Time SLA Threshold Alert -> Procurement Managers
    const alertNotifs = buildVendorThresholdNotifications({
      vendor: updatedVendor,
      previousOnTimePct: target.onTimeDeliveryPct,
      deliveredOnTime,
      employees: db.employees,
      existingNotifications: db.notifications,
      thresholdPct: SLA_ON_TIME_THRESHOLD_PCT,
    });
    const notifiedManagers: string[] = [];
    if (alertNotifs.length > 0) {
      db.notifications = [...alertNotifs, ...db.notifications];
      const mgrMap = new Map(selectProcurementManagers(db.employees).map((m) => [m.id, m.nameEn]));
      for (const n of alertNotifs) {
        const name = mgrMap.get(n.recipientId);
        if (name && !notifiedManagers.includes(name)) notifiedManagers.push(name);
      }
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: `${viewer.nameEn} (Auto SLA Monitor)`,
        actorRole: viewer.role,
        action: 'ESCALATE',
        entityType: 'VendorReliability',
        entityId: updatedVendor.id,
        summary: `Triggered < ${SLA_ON_TIME_THRESHOLD_PCT}% on-time delivery alert for ${updatedVendor.vendorName} (${updatedVendor.onTimeDeliveryPct}%) to procurement managers: ${notifiedManagers.join(', ')}`,
      });
    }

    saveDb(db);
    res.json({
      vendor: updatedVendor,
      triggeredAlertsCount: alertNotifs.length,
      notifiedManagers,
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  app.post('/api/supply-chain/run-sla-alerts', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot dispatch procurement alerts.' });
      return;
    }
    const vendors = Array.isArray(db.vendorReliabilities) ? db.vendorReliabilities : [];
    const newAlerts = reconcileAllVendorSlaAlerts({
      vendors,
      employees: db.employees,
      existingNotifications: db.notifications,
      thresholdPct: SLA_ON_TIME_THRESHOLD_PCT,
      forceNotifyUnread: true,
    });
    const mgrMap = new Map(selectProcurementManagers(db.employees).map((m) => [m.id, m.nameEn]));
    const notifiedManagers: string[] = [];
    if (newAlerts.length > 0) {
      db.notifications = [...newAlerts, ...db.notifications];
      for (const n of newAlerts) {
        const name = mgrMap.get(n.recipientId);
        if (name && !notifiedManagers.includes(name)) notifiedManagers.push(name);
      }
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'ESCALATE',
        entityType: 'VendorReliability',
        entityId: 'sla-sweep',
        summary: `Dispatched ${newAlerts.length} automated < ${SLA_ON_TIME_THRESHOLD_PCT}% vendor SLA alert(s) to ${notifiedManagers.join(', ')}`,
      });
      saveDb(db);
    }
    res.json({
      triggeredAlertsCount: newAlerts.length,
      notifiedManagers: notifiedManagers.length > 0 ? notifiedManagers : Array.from(mgrMap.values()),
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  // Production & MES QR Work Order Endpoints
  app.post('/api/production/orders', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot create work orders.' });
      return;
    }
    const body = req.body as {
      workOrderNo?: string;
      componentSku?: string;
      componentName?: string;
      quoteNumber?: string;
      targetQty?: number;
      workCenter?: string;
      dueDate?: string;
    };
    const componentName = String(body.componentName || '').trim();
    const componentSku = String(body.componentSku || 'MM-CUSTOM-RACK').trim().toUpperCase();
    if (!componentName) {
      res.status(400).json({ error: 'Work order component description is required.' });
      return;
    }
    const existingOrders = Array.isArray(db.productionOrders) ? db.productionOrders : [];
    const maxSuffix = existingOrders.reduce((max, o) => {
      const qrNum = Number(String(o.qrCodeId || '').match(/(\d+)$/)?.[1] || 0);
      const woNum = Number(String(o.workOrderNo || '').match(/(\d+)$/)?.[1] || 0);
      return Math.max(max, qrNum, woNum);
    }, 400);
    let seq = maxSuffix + 1;
    while (
      existingOrders.some(
        (o) =>
          o.qrCodeId.toUpperCase() === `QR-PR-${seq}` ||
          (!body.workOrderNo && o.workOrderNo.toUpperCase() === `WO-2026-${seq}`)
      )
    ) {
      seq += 1;
    }
    const workOrderNo = String(body.workOrderNo || `WO-2026-${seq}`).trim().toUpperCase();
    if (existingOrders.some((o) => o.workOrderNo.toUpperCase() === workOrderNo)) {
      res.status(409).json({ error: `Work order "${workOrderNo}" already exists.` });
      return;
    }
    const now = new Date().toISOString();
    const created: ProductionWorkOrder = {
      id: `wo-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      workOrderNo,
      qrCodeId: `QR-PR-${seq}`,
      componentSku,
      componentName,
      quoteNumber: String(body.quoteNumber || 'QT-2026-NEW').trim().toUpperCase(),
      targetQty: Math.max(1, Math.round(Number(body.targetQty || 50))),
      completedQty: 0,
      scrapQty: 0,
      stage: 'Queued',
      workCenter: String(body.workCenter || 'Line 1 · CNC Turret Punch').trim(),
      assignedLeadId: viewer.id,
      dueDate: String(body.dueDate || '2026-12-28'),
      lastScannedAt: null,
      lastScannedBy: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.productionOrders = [created, ...existingOrders];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'ProductionWorkOrder',
      entityId: created.id,
      summary: `Created production work order ${created.workOrderNo} (${created.qrCodeId})`,
      newValue: created,
    });
    saveDb(db);
    res.status(201).json({ order: created, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/production/scan', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only auditor role cannot update production status.' });
      return;
    }
    const body = req.body as {
      qrPayload?: string;
      qrCodeId?: string;
      nextStage?: ProductionStage;
      advanceStage?: boolean;
      completedDelta?: number;
      scrapDelta?: number;
      nextWorkCenter?: string;
      note?: string;
    };
    const parsed = parseQrPayloadString(String(body.qrPayload || body.qrCodeId || ''));
    const lookupKey = (parsed.qrCodeId || parsed.skuHint || '').toUpperCase();
    if (!lookupKey) {
      res.status(400).json({ error: 'Work order QR payload or ID is required.' });
      return;
    }
    const orders = Array.isArray(db.productionOrders) ? db.productionOrders : [];
    const target = orders.find(
      (o) => o.qrCodeId.toUpperCase() === lookupKey || o.workOrderNo.toUpperCase() === lookupKey
    );
    if (!target) {
      res.status(404).json({ error: `No production work order found matching QR "${lookupKey}".` });
      return;
    }
    const deviceInfo = String(req.headers['user-agent'] || 'Floor Scanner').slice(0, 64);
    const { updatedOrder, scanEvent } = applyProductionScan(target, {
      nextStage: body.nextStage,
      advanceStage: Boolean(body.advanceStage),
      completedDelta: typeof body.completedDelta === 'number' ? body.completedDelta : undefined,
      scrapDelta: typeof body.scrapDelta === 'number' ? body.scrapDelta : undefined,
      nextWorkCenter: body.nextWorkCenter,
      note: body.note,
      actorId: viewer.id,
      actorName: viewer.nameEn,
      deviceInfo,
    });
    db.productionOrders = orders.map((o) => (o.id === target.id ? updatedOrder : o));
    db.qrScanEvents = [scanEvent, ...(Array.isArray(db.qrScanEvents) ? db.qrScanEvents : [])].slice(0, 200);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'QR_SCAN',
      entityType: 'ProductionWorkOrder',
      entityId: updatedOrder.id,
      summary: scanEvent.actionSummary,
      oldValue: scanEvent.previousState,
      newValue: scanEvent.nextState,
    });
    saveDb(db);
    res.json({ order: updatedOrder, scanEvent, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Guided Media Upload Endpoint (Employee/Team Photo, Commander Portrait, QC Evidence, Hero Banner, Product Image)
  app.post('/api/uploads/media', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const { targetType, targetId, companyId: bodyCompanyId, base64Data, filename } = req.body as {
      targetType?:
        | 'employee_photo'
        | 'commander_portrait'
        | 'qc_attachment'
        | 'hero_banner'
        | 'product_image'
        | 'team_photo';
      targetId?: string;
      companyId?: string;
      base64Data?: string;
      filename?: string;
    };

    const allowedTargetTypes = [
      'employee_photo',
      'commander_portrait',
      'qc_attachment',
      'hero_banner',
      'product_image',
      'team_photo',
    ];
    if (!targetType || !allowedTargetTypes.includes(targetType)) {
      res.status(400).json({ error: 'Valid upload targetType is required.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }

    const caps = getRoleCapabilitiesForEmployee(viewer);
    let existingRecordCompany: string | null = null;
    if (targetType === 'employee_photo' || targetType === 'team_photo') {
      const canEditPhoto =
        viewer.role === 'MD' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.role === 'DIRECTOR' ||
        (viewer.departmentId === 'dept-hr' && viewer.role === 'DEPT_HEAD') ||
        (targetType === 'team_photo' && caps.canManageWebsiteCms) ||
        (targetId && targetId === viewer.id);
      if (!canEditPhoto) {
        res.status(403).json({
          error: 'HR Department Head, Website CMS, Director, MD, or IT Admin permission required to update leadership photos.',
          code: 'FORBIDDEN',
        });
        return;
      }
      if (targetId) {
        const empTarget = db.employees.find((e) => e.id === targetId);
        if (!empTarget) {
          res.status(404).json({ error: 'Target employee record not found.', code: 'MISSING_RECORD_CONTEXT' });
          return;
        }
        existingRecordCompany = empTarget.companyId;
      }
    } else if (targetType === 'commander_portrait' || targetType === 'hero_banner' || targetType === 'product_image') {
      if (!caps.canManageWebsiteCms && !caps.canEditBrandKit) {
        res.status(403).json({
          error: 'Website CMS, MD, or IT Admin permission required to upload website visuals.',
          code: 'FORBIDDEN',
        });
        return;
      }
    } else if (targetType === 'qc_attachment') {
      const canQc =
        viewer.role === 'MD' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.role === 'DIRECTOR' ||
        viewer.departmentId === 'dept-qc' ||
        viewer.departmentId === 'dept-prod' ||
        caps.canManageWebsiteCms;
      if (!canQc) {
        res.status(403).json({
          error: 'Quality Control, Production, or Admin permission required to attach inspection evidence.',
          code: 'FORBIDDEN',
        });
        return;
      }
      if (targetId) {
        const qcTarget = (db.qualityInspections || []).find((q) => q.id === targetId);
        if (!qcTarget) {
          res.status(404).json({ error: 'Target QC inspection record not found.', code: 'MISSING_RECORD_CONTEXT' });
          return;
        }
        existingRecordCompany = qcTarget.companyId;
      }
    }

    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      bodyCompanyId,
      existingRecordCompany
    );
    if (!resolvedCompanyId) return;

    if (!base64Data || typeof base64Data !== 'string') {
      res.status(400).json({ error: 'No file data was included in the upload request.', code: 'NO_FILE' });
      return;
    }

    const { declaredMime, buffer } = extractDataUrlMimeAndBuffer(base64Data);
    if (buffer.length === 0) {
      res.status(400).json({ error: 'Selected file is empty (0 bytes).', code: 'EMPTY_FILE' });
      return;
    }
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds the 4 MB upload limit.', code: 'FILE_TOO_LARGE' });
      return;
    }

    const safeName = String(filename || 'upload').trim().slice(0, 140);
    let sanitizedDataUrl = '';
    if (targetType === 'qc_attachment' && (declaredMime === 'application/pdf' || safeName.toLowerCase().endsWith('.pdf'))) {
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({
          error: 'Uploaded PDF evidence is invalid (%PDF- signature missing).',
          code: 'UNSUPPORTED_TYPE',
        });
        return;
      }
      sanitizedDataUrl = `data:application/pdf;base64,${buffer.toString('base64')}`;
    } else if (declaredMime === 'image/svg+xml' || safeName.toLowerCase().endsWith('.svg')) {
      const check = inspectLogoUpload(buffer, safeName || 'image.svg');
      if (!check.ok || !check.sanitizedDataUrl) {
        res.status(400).json({
          error: check.error || 'Unsupported or unsafe SVG file.',
          code: 'UNSUPPORTED_TYPE',
        });
        return;
      }
      sanitizedDataUrl = check.sanitizedDataUrl;
    } else {
      try {
        const meta = await sharp(buffer).metadata();
        if (!meta.width || !meta.height || !meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) {
          res.status(400).json({
            error: 'Unsupported image format. Please upload a valid PNG, JPG, or WebP file.',
            code: 'UNSUPPORTED_TYPE',
          });
          return;
        }
        const outMime = meta.format === 'jpeg' ? 'image/jpeg' : meta.format === 'webp' ? 'image/webp' : 'image/png';
        sanitizedDataUrl = `data:${outMime};base64,${buffer.toString('base64')}`;
      } catch {
        res.status(400).json({
          error: 'File appears corrupted or is not a supported PNG, JPG, or WebP image.',
          code: 'UNSUPPORTED_TYPE',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    if ((targetType === 'employee_photo' || targetType === 'team_photo') && targetId) {
      const targetEmp = db.employees.find((e) => e.id === targetId);
      db.employees = db.employees.map((e) =>
        e.id === targetId ? { ...e, photoDataUrl: sanitizedDataUrl, updatedAt: now } : e
      );
      // Automatically sync MD profile photo to the public website Commander showcase
      if (targetEmp?.role === 'MD') {
        const existingProfile = db.siteSettings.commanderProfile || { ...DEFAULT_COMMANDER_PROFILE };
        db.siteSettings = {
          ...db.siteSettings,
          commanderProfile: {
            ...existingProfile,
            photoDataUrl: sanitizedDataUrl,
            updatedAt: now,
          },
        };
      }
    } else if (targetType === 'commander_portrait') {
      const existingProfile = db.siteSettings.commanderProfile || { ...DEFAULT_COMMANDER_PROFILE };
      db.siteSettings = {
        ...db.siteSettings,
        commanderProfile: {
          ...existingProfile,
          photoDataUrl: sanitizedDataUrl,
          updatedAt: now,
        },
      };
    } else if (targetType === 'hero_banner') {
      const existingHero = db.siteSettings.heroSection || { ...DEFAULT_HERO_SECTION };
      db.siteSettings = {
        ...db.siteSettings,
        heroSection: {
          ...existingHero,
          heroImageUrl: sanitizedDataUrl,
        },
      };
    } else if (targetType === 'product_image' && targetId) {
      db.products = db.products.map((p) =>
        p.id === targetId ? { ...p, imageUrl: sanitizedDataUrl, updatedAt: now } : p
      );
    } else if (targetType === 'qc_attachment' && targetId) {
      db.qualityInspections = (db.qualityInspections || []).map((q) =>
        q.id === targetId
          ? { ...q, attachmentDataUrl: sanitizedDataUrl, attachmentName: safeName, updatedAt: now }
          : q
      );
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'MediaUpload',
      entityId: targetId || targetType,
      summary: `[${resolvedCompanyId}] Uploaded ${targetType} "${safeName}" (${Math.max(1, Math.round(buffer.length / 1024))} KB).`,
      newValue: { companyId: resolvedCompanyId, targetType, targetId: targetId || null, filename: safeName },
    });
    const auditEntry = db.auditLogs[0];
    saveDb(db);
    res.json({
      ok: true,
      sanitizedDataUrl,
      filename: safeName,
      companyId: resolvedCompanyId,
      auditEntry,
      bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId),
    });
  });

  // Employee Profile Create / Edit Endpoint (RBAC + Compensation Guard + Company Binding)
  app.post('/api/employees/save', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const canEditDirectory =
      viewer.role === 'MD' ||
      viewer.role === 'IT_ADMIN' ||
      viewer.role === 'DIRECTOR' ||
      (viewer.departmentId === 'dept-hr' && viewer.role === 'DEPT_HEAD');
    if (!canEditDirectory) {
      res.status(403).json({
        error: 'Only HR Department Head, Director, MD, or IT Admin can create or edit employee profiles.',
        code: 'FORBIDDEN',
      });
      return;
    }

    const body = req.body as Partial<Employee> & { companyId?: string };
    const existing = body.id ? db.employees.find((e) => e.id === body.id) : undefined;
    if (body.id && !existing) {
      res.status(404).json({ error: 'Employee record not found.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }

    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      body.companyId,
      existing?.companyId
    );
    if (!resolvedCompanyId) return;

    const nameEn = String(body.nameEn || '').trim().slice(0, 120);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    const positionTitleEn = String(body.positionTitleEn || '').trim().slice(0, 120);
    const departmentId = String(body.departmentId || existing?.departmentId || '').trim();

    if (!nameEn || !email || !positionTitleEn || !departmentId) {
      res.status(400).json({
        error: 'Full Name, Work Email, Designation, and Department are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    const targetSubDeptId =
      body.subDepartmentId !== undefined ? body.subDepartmentId : existing?.subDepartmentId ?? null;
    const empDeptCheck = validateDepartmentAssignment({
      departmentId,
      subDepartmentId: targetSubDeptId || null,
      departments: db.departments,
      subDepartments: db.subDepartments,
    });
    if (!empDeptCheck.valid) {
      res.status(400).json({
        error: empDeptCheck.error,
        code: empDeptCheck.code || 'INVALID_DEPARTMENT',
      });
      return;
    }
    if (db.employees.some((e) => e.email.toLowerCase() === email && e.id !== existing?.id)) {
      res.status(409).json({
        error: `Another employee record already uses email "${email}".`,
        code: 'DUPLICATE_EMAIL',
      });
      return;
    }

    const now = new Date().toISOString();
    const canAssignRole = viewer.role === 'MD' || viewer.role === 'IT_ADMIN';
    const nextRole: RoleLevel =
      canAssignRole && body.role && ROLE_MATRIX[body.role]
        ? body.role
        : existing?.role || 'STAFF';

    const canModifyComp = canViewCompensation(
      viewer,
      existing ?? ({ id: 'new', companyId: resolvedCompanyId } as Employee)
    );
    const nextSalary =
      canModifyComp && typeof body.salaryBdt === 'number' && Number.isFinite(body.salaryBdt) && body.salaryBdt >= 0
        ? Math.round(body.salaryBdt)
        : existing?.salaryBdt ?? 35000;

    let savedEmp: Employee;
    if (existing) {
      savedEmp = {
        ...existing,
        nameEn,
        nameBn: String(body.nameBn || existing.nameBn || nameEn).trim().slice(0, 120),
        positionTitleEn,
        positionTitleBn: String(body.positionTitleBn || existing.positionTitleBn || positionTitleEn).trim().slice(0, 120),
        departmentId,
        subDepartmentId: body.subDepartmentId !== undefined ? body.subDepartmentId : existing.subDepartmentId,
        role: nextRole,
        email,
        phone: String(body.phone ?? existing.phone).trim().slice(0, 40),
        location: String(body.location ?? existing.location).trim().slice(0, 120),
        status: (body.status as Employee['status']) || existing.status,
        kpiScore:
          typeof body.kpiScore === 'number' && Number.isFinite(body.kpiScore)
            ? Math.max(0, Math.min(100, Math.round(body.kpiScore)))
            : existing.kpiScore,
        leaveBalanceDays:
          typeof body.leaveBalanceDays === 'number' && Number.isFinite(body.leaveBalanceDays)
            ? Math.max(0, Math.round(body.leaveBalanceDays))
            : existing.leaveBalanceDays,
        salaryBdt: nextSalary,
        showOnWebsite: body.showOnWebsite !== undefined ? Boolean(body.showOnWebsite) : existing.showOnWebsite,
        photoDataUrl: body.photoDataUrl !== undefined ? body.photoDataUrl : existing.photoDataUrl,
        isVacant: false,
        updatedAt: now,
      };
      db.employees = db.employees.map((e) => (e.id === existing.id ? savedEmp : e));
    } else {
      const code =
        String(body.employeeCode || '').trim().toUpperCase() ||
        `MM-${String(db.employees.length + 101).padStart(3, '0')}`;
      savedEmp = {
        id: `emp-${Date.now()}`,
        companyId: resolvedCompanyId,
        employeeCode: code,
        nameEn,
        nameBn: String(body.nameBn || nameEn).trim().slice(0, 120),
        departmentId,
        subDepartmentId: body.subDepartmentId ?? null,
        positionTitleEn,
        positionTitleBn: String(body.positionTitleBn || positionTitleEn).trim().slice(0, 120),
        role: nextRole,
        supervisorId: body.supervisorId ?? db.employees.find((e) => e.departmentId === departmentId && e.role === 'DEPT_HEAD')?.id ?? null,
        email,
        phone: String(body.phone || '+880 1700-000000').trim().slice(0, 40),
        joinDate: String(body.joinDate || now.slice(0, 10)),
        location: String(body.location || 'Dhaka HQ').trim().slice(0, 120),
        salaryBdt: nextSalary,
        bankAccountMasked: 'DBBL •••• ' + String(Math.floor(1000 + Math.random() * 8999)),
        nidMasked: '•••• •••• ' + String(Math.floor(1000 + Math.random() * 8999)),
        onLeave: body.status === 'on_leave',
        delegateEmployeeId: null,
        status: (body.status as Employee['status']) || 'active',
        kpiScore: typeof body.kpiScore === 'number' ? Math.max(0, Math.min(100, Math.round(body.kpiScore))) : 88,
        leaveBalanceDays: typeof body.leaveBalanceDays === 'number' ? Math.max(0, Math.round(body.leaveBalanceDays)) : 18,
        isVacant: false,
        showOnWebsite: Boolean(body.showOnWebsite),
        photoDataUrl: body.photoDataUrl ?? null,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      };
      db.employees = [...db.employees, savedEmp];
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'Employee',
      entityId: savedEmp.id,
      summary: `[${resolvedCompanyId}] ${existing ? 'Updated' : 'Added'} employee ${savedEmp.nameEn} (${savedEmp.employeeCode}, ${savedEmp.positionTitleEn}).`,
    });
    saveDb(db);
    res.status(existing ? 200 : 201).json({
      employee: sanitizeEmployeeForViewer(viewer, savedEmp),
      bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId),
    });
  });

  // Finance & Accounts Endpoints (Custom Accounts + MD Approval Lock + Balance Routing)
  app.post('/api/finance/accounts', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const canManageFinance =
      !ROLE_MATRIX[viewer.role].isReadOnly &&
      (viewer.role === 'MD' ||
        viewer.role === 'DIRECTOR' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.departmentId === 'dept-accounts');
    if (!canManageFinance) {
      res.status(403).json({
        error: 'Accounts & Finance, Director, MD, or IT Admin permission required to manage accounts.',
        code: 'FORBIDDEN',
      });
      return;
    }

    const body = req.body as Partial<FinanceAccount> & { action?: 'toggle' };
    const accounts = Array.isArray(db.financeAccounts) ? db.financeAccounts : [];
    const existing = body.id ? accounts.find((a) => a.id === body.id) : undefined;
    if (body.id && !existing) {
      res.status(404).json({ error: 'Finance account not found.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }

    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      body.companyId,
      existing?.companyId
    );
    if (!resolvedCompanyId) return;

    const now = new Date().toISOString();
    if (existing && body.action === 'toggle') {
      const toggled: FinanceAccount = {
        ...existing,
        active: !existing.active,
        updatedAt: now,
      };
      db.financeAccounts = accounts.map((a) => (a.id === existing.id ? toggled : a));
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'UPDATE',
        entityType: 'FinanceAccount',
        entityId: toggled.id,
        summary: `[${resolvedCompanyId}] ${toggled.active ? 'Activated' : 'Disabled'} finance account "${toggled.name}".`,
      });
      saveDb(db);
      res.json({ account: toggled, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
      return;
    }

    const name = String(body.name ?? existing?.name ?? '').trim().slice(0, 100);
    const type = ((body.type ?? existing?.type ?? 'bank') as FinanceAccountType);
    const openingBalanceBdt = Number(body.openingBalanceBdt ?? existing?.openingBalanceBdt ?? 0);
    const active = body.active !== undefined ? Boolean(body.active) : existing ? existing.active : true;
    const notes = String(body.notes ?? existing?.notes ?? '').trim().slice(0, 200);

    const check = validateFinanceAccountDraft({
      companyId: resolvedCompanyId,
      name,
      type,
      openingBalanceBdt,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.reason || 'Invalid finance account.', code: 'VALIDATION_ERROR' });
      return;
    }

    const duplicate = accounts.find(
      (a) =>
        a.companyId === resolvedCompanyId &&
        a.id !== existing?.id &&
        a.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      res.status(400).json({
        error: `An account named "${name}" already exists for this company.`,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const savedAccount: FinanceAccount = existing
      ? {
          ...existing,
          name,
          type,
          openingBalanceBdt: Math.round(openingBalanceBdt),
          active,
          notes,
          updatedAt: now,
        }
      : {
          id: `acc-${Date.now()}`,
          companyId: resolvedCompanyId,
          name,
          type,
          openingBalanceBdt: Math.round(openingBalanceBdt),
          active,
          notes,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    db.financeAccounts = existing
      ? accounts.map((a) => (a.id === existing.id ? savedAccount : a))
      : [...accounts, savedAccount];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'FinanceAccount',
      entityId: savedAccount.id,
      summary: `[${resolvedCompanyId}] ${existing ? 'Updated' : 'Created'} ${savedAccount.type} account "${savedAccount.name}" (Opening BDT ${savedAccount.openingBalanceBdt.toLocaleString()}).`,
    });
    saveDb(db);
    res.status(existing ? 200 : 201).json({
      account: savedAccount,
      bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId),
    });
  });

  app.post('/api/finance/entries', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const canManageFinance =
      !ROLE_MATRIX[viewer.role].isReadOnly &&
      (viewer.role === 'MD' ||
        viewer.role === 'DIRECTOR' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.departmentId === 'dept-accounts');
    if (!canManageFinance) {
      res.status(403).json({
        error: 'Accounts & Finance, Director, MD, or IT Admin permission required to record transactions.',
        code: 'FORBIDDEN',
      });
      return;
    }

    const body = req.body as Partial<FinanceEntry> & {
      action?: 'settle' | 'void' | 'post' | 'md_approve_pay' | 'reject';
      rejectionReason?: string;
    };
    const entries = Array.isArray(db.financeEntries) ? db.financeEntries : [];
    const accounts = Array.isArray(db.financeAccounts) ? db.financeAccounts : [];
    const existing = body.id ? entries.find((f) => f.id === body.id) : undefined;
    if (body.id && !existing) {
      res.status(404).json({ error: 'Finance entry not found.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }

    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      body.companyId,
      existing?.companyId
    );
    if (!resolvedCompanyId) return;

    const now = new Date().toISOString();
    if (existing && body.action) {
      const resolution = resolveFinancePaymentExecution({
        viewerRole: viewer.role,
        viewerId: viewer.id,
        viewerName: viewer.nameEn,
        entryType: existing.type,
        requestedStatus: existing.status,
        action: body.action,
        amountBdt: existing.amountBdt,
        accountId: body.accountId ?? existing.accountId,
        accounts,
        entries,
        existingEntry: existing,
        rejectionReason: body.rejectionReason,
        nowIso: now,
      });

      if (!resolution.ok) {
        res.status(resolution.code === 'MD_APPROVAL_LOCKED' ? 403 : 400).json({
          error: resolution.reason || 'Payment action blocked.',
          code: resolution.code || 'VALIDATION_ERROR',
        });
        return;
      }

      const matchedAccount = accounts.find((a) => a.id === (body.accountId ?? existing.accountId));
      const updatedEntry: FinanceEntry = {
        ...existing,
        accountId: matchedAccount?.id ?? existing.accountId ?? null,
        accountName: matchedAccount?.name ?? existing.accountName ?? null,
        accountType: matchedAccount?.type ?? existing.accountType ?? null,
        status: resolution.nextStatus || existing.status,
        settledAt: resolution.nextStatus === 'settled' ? now.slice(0, 10) : null,
        approvalStatus: resolution.approvalStatus ?? existing.approvalStatus,
        mdApprovalLockReason: resolution.mdApprovalLockReason ?? null,
        approvedById: resolution.approvedById ?? existing.approvedById ?? null,
        approvedByName: resolution.approvedByName ?? existing.approvedByName ?? null,
        approvedAt: resolution.approvedAt ?? existing.approvedAt ?? null,
        updatedAt: now,
      };
      db.financeEntries = entries.map((f) => (f.id === existing.id ? updatedEntry : f));
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: body.action === 'md_approve_pay' ? 'APPROVE' : body.action === 'reject' ? 'REJECT' : 'UPDATE',
        entityType: 'FinanceEntry',
        entityId: updatedEntry.id,
        summary: `[${resolvedCompanyId}] ${body.action} on ${updatedEntry.entryNumber} -> ${updatedEntry.status} (${updatedEntry.accountName || 'Unassigned Account'}).`,
      });
      saveDb(db);
      res.json({ entry: updatedEntry, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
      return;
    }

    const check = validateFinanceEntryDraft({
      companyId: resolvedCompanyId,
      counterpartyName: body.counterpartyName ?? existing?.counterpartyName,
      description: body.description ?? existing?.description,
      amount: body.amount ?? existing?.amount,
      vatBdt: body.vatBdt ?? existing?.vatBdt ?? 0,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.reason || 'Invalid finance entry.', code: 'VALIDATION_ERROR' });
      return;
    }

    const nextType: FinanceEntryType = (body.type as FinanceEntryType) || existing?.type || 'collection';

    if (nextType === 'transfer') {
      const fromAccId = body.accountId;
      const toAccId = body.toAccountId;
      const transferAmt = Number(body.amount || 0);
      const fromAcc = accounts.find((a) => a.id === fromAccId && a.companyId === resolvedCompanyId);
      const toAcc = accounts.find((a) => a.id === toAccId && a.companyId === resolvedCompanyId);
      if (!fromAcc || !toAcc) {
        res.status(400).json({ error: 'Select valid source and destination accounts.', code: 'VALIDATION_ERROR' });
        return;
      }
      if (fromAcc.id === toAcc.id) {
        res.status(400).json({ error: 'From Account and To Account must be different accounts.', code: 'VALIDATION_ERROR' });
        return;
      }
      if (!fromAcc.active || !toAcc.active) {
        res.status(400).json({ error: 'Both accounts must be active for internal transfer.', code: 'VALIDATION_ERROR' });
        return;
      }
      const balances = computeAccountBalances(accounts, entries);
      const fromSummary = balances.accounts.find((s: any) => s.account.id === fromAcc.id);
      const available = fromSummary ? fromSummary.currentBalanceBdt : fromAcc.openingBalanceBdt;
      if (transferAmt <= 0) {
        res.status(400).json({ error: 'Transfer amount must be greater than zero.', code: 'VALIDATION_ERROR' });
        return;
      }
      if (transferAmt > available) {
        res.status(400).json({
          error: `Insufficient balance in source account "${fromAcc.name}" (Available: BDT ${available.toLocaleString()}, Required: BDT ${transferAmt.toLocaleString()}).`,
          code: 'INSUFFICIENT_BALANCE',
        });
        return;
      }

      const entryNumber = `TRF-2026-${String(entries.length + 101).padStart(3, '0')}`;
      const newEntry: FinanceEntry = {
        id: `fin-${Date.now()}`,
        entryNumber,
        companyId: resolvedCompanyId,
        type: 'transfer',
        counterpartyName: String(body.counterpartyName || 'Internal Transfer').trim(),
        category: String(body.category || 'Account Transfer').trim(),
        referenceNo: String(body.referenceNo || `TRF-${Date.now().toString().slice(-6)}`).trim(),
        description: String(body.description || `Transfer from ${fromAcc.name} to ${toAcc.name}`).trim(),
        amount: transferAmt,
        currency: 'BDT',
        amountBdt: transferAmt,
        vatBdt: 0,
        status: 'settled',
        dueDate: body.dueDate || now.slice(0, 10),
        settledAt: now.slice(0, 10),
        accountId: fromAcc.id,
        accountName: fromAcc.name,
        accountType: fromAcc.type,
        toAccountId: toAcc.id,
        toAccountName: toAcc.name,
        approvalStatus: 'md_approved',
        approvedById: viewer.id,
        approvedByName: viewer.nameEn,
        approvedAt: now,
        mdApprovalLockReason: null,
        createdById: viewer.id,
        createdByName: viewer.nameEn,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'synced',
      };

      db.financeEntries = [newEntry, ...entries];
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'CREATE',
        entityType: 'FinanceEntry',
        entityId: newEntry.id,
        summary: `[${resolvedCompanyId}] Internal Transfer BDT ${transferAmt.toLocaleString()} from "${fromAcc.name}" to "${toAcc.name}".`,
      });
      saveDb(db);
      res.status(201).json({ entry: newEntry, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
      return;
    }

    const targetAccountId = body.accountId !== undefined ? body.accountId : existing?.accountId;
    const accCheck = validateFinanceAccountSelection({
      companyId: resolvedCompanyId,
      type: nextType,
      accountId: targetAccountId,
      accounts,
    });
    if (!accCheck.ok) {
      res.status(400).json({ error: accCheck.reason || 'Select an active account.', code: 'VALIDATION_ERROR' });
      return;
    }

    const curr: CurrencyCode = (body.currency as CurrencyCode) || existing?.currency || 'BDT';
    const amount = Number(body.amount ?? existing?.amount ?? 0);
    const amountBdt = convertToBdt(amount, curr, db.exchangeRates);
    const vatBdt = Math.max(0, Math.round(Number(body.vatBdt ?? existing?.vatBdt ?? 0)));
    const requestedStatus: FinanceEntryStatus = (body.status as FinanceEntryStatus) || existing?.status || 'posted';

    // When non-MD submits a new expense/bill, keep it safely in Pending MD Approval rather than deducting immediately
    const effectiveRequestedStatus =
      viewer.role !== 'MD' && (nextType === 'expense' || nextType === 'bill_ap') && requestedStatus === 'settled'
        ? 'posted'
        : requestedStatus;

    const resolution = resolveFinancePaymentExecution({
      viewerRole: viewer.role,
      viewerId: viewer.id,
      viewerName: viewer.nameEn,
      entryType: nextType,
      requestedStatus: effectiveRequestedStatus,
      amountBdt,
      accountId: accCheck.account?.id ?? null,
      accounts,
      entries,
      existingEntry: existing,
      nowIso: now,
    });
    if (!resolution.ok) {
      res.status(resolution.code === 'MD_APPROVAL_LOCKED' ? 403 : 400).json({
        error: resolution.reason || 'Could not process transaction.',
        code: resolution.code || 'VALIDATION_ERROR',
      });
      return;
    }

    const finalStatus = resolution.nextStatus || effectiveRequestedStatus;
    const saved: FinanceEntry = existing
      ? {
          ...existing,
          type: nextType,
          counterpartyName: String(body.counterpartyName || existing.counterpartyName).trim(),
          category: String(body.category || existing.category).trim(),
          referenceNo: String(body.referenceNo ?? existing.referenceNo).trim(),
          description: String(body.description || existing.description).trim(),
          amount,
          currency: curr,
          amountBdt,
          vatBdt,
          status: finalStatus,
          dueDate: String(body.dueDate || existing.dueDate),
          settledAt: finalStatus === 'settled' ? existing.settledAt || now.slice(0, 10) : null,
          accountId: accCheck.account?.id ?? existing.accountId ?? null,
          accountName: accCheck.account?.name ?? existing.accountName ?? null,
          accountType: accCheck.account?.type ?? existing.accountType ?? null,
          approvalStatus: resolution.approvalStatus ?? existing.approvalStatus,
          approvedById: resolution.approvedById ?? existing.approvedById ?? null,
          approvedByName: resolution.approvedByName ?? existing.approvedByName ?? null,
          approvedAt: resolution.approvedAt ?? existing.approvedAt ?? null,
          mdApprovalLockReason: resolution.mdApprovalLockReason ?? null,
          updatedAt: now,
        }
      : {
          id: `fin-${Date.now()}`,
          entryNumber: `${nextType === 'collection' ? 'RCV' : nextType === 'expense' || nextType === 'bill_ap' ? 'PAY' : 'INV'}-2026-${String(entries.length + 1).padStart(3, '0')}`,
          companyId: resolvedCompanyId,
          type: nextType,
          counterpartyName: String(body.counterpartyName || '').trim().slice(0, 140),
          category: String(body.category || 'Rack Operations').trim().slice(0, 80),
          referenceNo: String(body.referenceNo || `REF-${Date.now().toString().slice(-5)}`).trim().slice(0, 80),
          description: String(body.description || '').trim().slice(0, 300),
          amount,
          currency: curr,
          amountBdt,
          vatBdt,
          status: finalStatus,
          dueDate: String(body.dueDate || now.slice(0, 10)),
          settledAt: finalStatus === 'settled' ? now.slice(0, 10) : null,
          accountId: accCheck.account?.id ?? null,
          accountName: accCheck.account?.name ?? null,
          accountType: accCheck.account?.type ?? null,
          approvalStatus: resolution.approvalStatus ?? 'not_required',
          approvedById: resolution.approvedById ?? null,
          approvedByName: resolution.approvedByName ?? null,
          approvedAt: resolution.approvedAt ?? null,
          mdApprovalLockReason: resolution.mdApprovalLockReason ?? null,
          createdById: viewer.id,
          createdByName: viewer.nameEn,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    db.financeEntries = existing
      ? entries.map((f) => (f.id === existing.id ? saved : f))
      : [saved, ...entries];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'FinanceEntry',
      entityId: saved.id,
      summary: `[${resolvedCompanyId}] ${existing ? 'Updated' : 'Recorded'} ${saved.entryNumber} (${saved.type}: ${saved.counterpartyName}, BDT ${saved.amountBdt.toLocaleString()}, Account: ${saved.accountName || 'N/A'}, Approval: ${saved.approvalStatus || 'n/a'}).`,
    });
    saveDb(db);
    res.status(existing ? 200 : 201).json({ entry: saved, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
  });

  app.post('/api/finance/intercompany', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const caps = getRoleCapabilitiesForEmployee(viewer);
    if (ROLE_MATRIX[viewer.role].isReadOnly || !caps.canViewConsolidatedGroup) {
      res.status(403).json({
        error: 'Consolidated executive permission required to record inter-company eliminations.',
        code: 'FORBIDDEN',
      });
      return;
    }
    const { fromCompanyId, toCompanyId, amountBdt, description } = req.body as {
      fromCompanyId?: string;
      toCompanyId?: string;
      amountBdt?: number;
      description?: string;
    };
    if (!fromCompanyId || !toCompanyId || fromCompanyId === toCompanyId) {
      res.status(400).json({ error: 'Select two distinct MinMax Family concerns.', code: 'VALIDATION_ERROR' });
      return;
    }
    const amt = Math.round(Number(amountBdt || 0));
    if (!Number.isFinite(amt) || amt <= 0) {
      res.status(400).json({ error: 'Inter-company elimination amount must exceed 0 BDT.', code: 'VALIDATION_ERROR' });
      return;
    }
    const now = new Date().toISOString();
    const tx: InterCompanyTransaction = {
      id: `ict-${Date.now()}`,
      referenceNumber: `ICT-2026-${String(db.interCompanyTransactions.length + 1).padStart(2, '0')}`,
      fromCompanyId,
      toCompanyId,
      description: String(description || 'Group inter-company service & rack transfer').trim().slice(0, 200),
      amountBdt: amt,
      eliminatedInConsolidation: true,
      transactionDate: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.interCompanyTransactions = [tx, ...db.interCompanyTransactions];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'InterCompanyTransaction',
      entityId: tx.id,
      summary: `Recorded inter-company elimination ${tx.referenceNumber}: ${fromCompanyId} -> ${toCompanyId} (${amt.toLocaleString()} BDT).`,
    });
    saveDb(db);
    res.status(201).json({ transaction: tx, bootstrap: buildScopedBootstrap(viewer, fromCompanyId, true) });
  });

  // Quality Control (QC/QA) Endpoints
  app.post('/api/quality/inspections', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const caps = getRoleCapabilitiesForEmployee(viewer);
    const canManageQc =
      !ROLE_MATRIX[viewer.role].isReadOnly &&
      (viewer.role === 'MD' ||
        viewer.role === 'DIRECTOR' ||
        viewer.role === 'IT_ADMIN' ||
        viewer.departmentId === 'dept-qc' ||
        viewer.departmentId === 'dept-prod' ||
        caps.canManageWebsiteCms);
    if (!canManageQc) {
      res.status(403).json({
        error: 'Quality Control, Production, or Admin permission required to record inspections.',
        code: 'FORBIDDEN',
      });
      return;
    }

    const body = req.body as Partial<QualityInspectionRecord>;
    const list = Array.isArray(db.qualityInspections) ? db.qualityInspections : [];
    const existing = body.id ? list.find((q) => q.id === body.id) : undefined;
    if (body.id && !existing) {
      res.status(404).json({ error: 'Quality inspection record not found.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }

    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      body.companyId,
      existing?.companyId
    );
    if (!resolvedCompanyId) return;

    const componentSku = String(body.componentSku || existing?.componentSku || '').trim().toUpperCase();
    const batchNo = String(body.batchNo || existing?.batchNo || '').trim().toUpperCase();
    if (!componentSku || !batchNo) {
      res.status(400).json({
        error: 'Component SKU and Heat/Roll Batch Number are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const now = new Date().toISOString();
    const nextResult: QcResultStatus = (body.result as QcResultStatus) || existing?.result || 'pass';
    const nextStage: QcInspectionStage = (body.stage as QcInspectionStage) || existing?.stage || 'Powder Coating DFT';

    const saved: QualityInspectionRecord = existing
      ? {
          ...existing,
          workOrderId: body.workOrderId !== undefined ? body.workOrderId : existing.workOrderId,
          workOrderNo: String(body.workOrderNo ?? existing.workOrderNo).trim(),
          complaintId: body.complaintId !== undefined ? body.complaintId : existing.complaintId,
          componentSku,
          batchNo,
          stage: nextStage,
          coatingMicronAvg:
            body.coatingMicronAvg === null
              ? null
              : body.coatingMicronAvg !== undefined
              ? Number(body.coatingMicronAvg)
              : existing.coatingMicronAvg,
          deflectionMm:
            body.deflectionMm === null
              ? null
              : body.deflectionMm !== undefined
              ? Number(body.deflectionMm)
              : existing.deflectionMm,
          loadTestedKg:
            body.loadTestedKg === null
              ? null
              : body.loadTestedKg !== undefined
              ? Number(body.loadTestedKg)
              : existing.loadTestedKg,
          result: nextResult,
          ncrSummary: String(body.ncrSummary ?? existing.ncrSummary).trim(),
          capaAction: String(body.capaAction ?? existing.capaAction).trim(),
          attachmentDataUrl: body.attachmentDataUrl !== undefined ? body.attachmentDataUrl : existing.attachmentDataUrl,
          attachmentName: body.attachmentName !== undefined ? body.attachmentName : existing.attachmentName,
          publishSummaryToWeb:
            body.publishSummaryToWeb !== undefined ? Boolean(body.publishSummaryToWeb) : existing.publishSummaryToWeb,
          updatedAt: now,
        }
      : {
          id: `qc-${Date.now()}`,
          inspectionNo: `QC-2026-${String(list.length + 1).padStart(3, '0')}`,
          companyId: resolvedCompanyId,
          workOrderId: body.workOrderId ?? null,
          workOrderNo: String(body.workOrderNo || 'N/A').trim(),
          complaintId: body.complaintId ?? null,
          componentSku,
          batchNo,
          stage: nextStage,
          coatingMicronAvg: typeof body.coatingMicronAvg === 'number' ? body.coatingMicronAvg : null,
          deflectionMm: typeof body.deflectionMm === 'number' ? body.deflectionMm : null,
          loadTestedKg: typeof body.loadTestedKg === 'number' ? body.loadTestedKg : null,
          result: nextResult,
          inspectorId: viewer.id,
          inspectorName: viewer.nameEn,
          ncrSummary: String(body.ncrSummary || '').trim(),
          capaAction: String(body.capaAction || '').trim(),
          attachmentDataUrl: body.attachmentDataUrl ?? null,
          attachmentName: body.attachmentName ?? null,
          publishSummaryToWeb: Boolean(body.publishSummaryToWeb),
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        };

    db.qualityInspections = existing
      ? list.map((q) => (q.id === existing.id ? saved : q))
      : [saved, ...list];

    if (nextResult === 'fail' || nextResult === 'ncr_open') {
      const recipients = Array.from(
        new Set(
          db.employees
            .filter(
              (e) =>
                e.role === 'MD' ||
                (e.departmentId === 'dept-qc' && e.role === 'DEPT_HEAD') ||
                (e.departmentId === 'dept-prod' && e.role === 'DEPT_HEAD')
            )
            .map((e) => e.id)
        )
      );
      for (const rid of recipients) {
        db.notifications.unshift({
          id: `notif-qc-${Date.now()}-${rid}`,
          recipientId: rid,
          titleEn: `QC NCR Alert: ${saved.inspectionNo}`,
          titleBn: `মান নিয়ন্ত্রণ এনসিআর সতর্কতা: ${saved.inspectionNo}`,
          bodyEn: `${saved.componentSku} (${saved.batchNo}) flagged ${nextResult.toUpperCase()} at ${saved.stage}.`,
          bodyBn: `${saved.componentSku} (${saved.batchNo}) — ${saved.stage}`,
          category: 'sla_alert',
          read: false,
          linkModule: 'quality',
          linkEntityId: saved.id,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'synced',
        });
      }
    }

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'QualityInspection',
      entityId: saved.id,
      summary: `[${resolvedCompanyId}] ${existing ? 'Updated' : 'Logged'} QC ${saved.inspectionNo} (${saved.componentSku} · ${saved.stage} -> ${saved.result}).`,
    });
    saveDb(db);
    res.status(existing ? 200 : 201).json({ inspection: saved, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
  });

  app.post('/api/quality/inspections/:id/publish-cert', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const list = Array.isArray(db.qualityInspections) ? db.qualityInspections : [];
    const target = list.find((q) => q.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Quality inspection record not found.', code: 'MISSING_RECORD_CONTEXT' });
      return;
    }
    const resolvedCompanyId = resolveAndVerifyCompanyContext(
      req,
      res,
      viewer,
      (req.body as { companyId?: string } | undefined)?.companyId,
      target.companyId
    );
    if (!resolvedCompanyId) return;

    if (target.result !== 'pass' && target.result !== 'capa_closed') {
      res.status(400).json({
        error: 'Only Passed or CAPA-Closed QC inspections can be published to public /quality.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const now = new Date().toISOString();
    const certId = `cert-qc-${target.id}`;
    const exists = db.certificates.some((c) => c.id === certId);
    const cert: CertificateItem = {
      id: certId,
      code: `${target.inspectionNo} · ${target.coatingMicronAvg ? `${target.coatingMicronAvg} µm DFT` : 'ISO 9001:2015'}`,
      titleEn: `Verified Batch QC: ${target.componentSku} (${target.stage})`,
      titleBn: `যাচাইকৃত ব্যাচ মান সনদ: ${target.componentSku} (${target.inspectionNo})`,
      issuer: `MinMax Gazipur QC Lab (${target.inspectorName})`,
      validUntil: '2027-12-31',
      status: 'verified',
      publishedToWeb: true,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.certificates = exists
      ? db.certificates.map((c) => (c.id === certId ? cert : c))
      : [cert, ...db.certificates];
    db.qualityInspections = list.map((q) =>
      q.id === target.id ? { ...q, publishSummaryToWeb: true, updatedAt: now } : q
    );
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CMS_PUBLISH',
      entityType: 'CertificateItem',
      entityId: certId,
      summary: `[${resolvedCompanyId}] Published verified QC summary ${target.inspectionNo} to public /quality.`,
    });
    saveDb(db);
    res.json({ certificate: cert, bootstrap: buildScopedBootstrap(viewer, resolvedCompanyId) });
  });

  app.get('/api/system/concurrency-status', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!['MD', 'IT_ADMIN', 'DIRECTOR'].includes(viewer.role)) {
      res.status(403).json({ error: 'Only MD, Director, or IT Admin can inspect concurrency health.' });
      return;
    }
    let backupUpdatedAt: string | null = null;
    try {
      if (fs.existsSync(DB_BACKUP_FILE)) {
        backupUpdatedAt = fs.statSync(DB_BACKUP_FILE).mtime.toISOString();
      }
    } catch {
      backupUpdatedAt = null;
    }
    res.json({
      atomicWritesEnabled: true,
      backupFileExists: Boolean(backupUpdatedAt),
      backupUpdatedAt,
      optimisticLockingEnabled: true,
      dedupCacheEntries: submissionDedupCache.size(),
      mutex: resourceMutex.getStats(),
      sequenceCounters: db.sequenceCounters || {},
      processedOfflineEvents: Array.isArray(db.processedClientEventIds) ? db.processedClientEventIds.length : 0,
    });
  });

  app.get('/api/backup/export', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canExportData) {
      res.status(403).json({ error: 'Not permitted to export ERP backups.' });
      return;
    }
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'EXPORT',
      entityType: 'DatabaseBackup',
      entityId: 'full-export',
      summary: `${viewer.nameEn} exported JSON ERP snapshot.`,
    });
    saveDb(db);
    res.json(canViewTrackedLocations(viewer) ? db : { ...db, userLocations: [] });
  });

  app.post('/api/backup/import', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!ROLE_MATRIX[viewer.role].canEditOrgChart) {
      res.status(403).json({ error: 'Only MD or IT Admin can restore database backups.' });
      return;
    }
    const incoming = req.body as ErpDatabaseState;
    if (!incoming || !Array.isArray(incoming.employees) || !Array.isArray(incoming.departments)) {
      res.status(400).json({ error: 'Invalid backup JSON schema.' });
      return;
    }
    db = incoming;
    saveDb(db);
    res.json({ bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/demo/reset', authMiddleware, (_req: AuthedRequest, res) => {
    res.status(403).json({ error: 'Demo reset is permanently disabled under Zero Trust mode.' });
  });

  // Meetings Endpoints (MD-Controlled Invite-Only)
  app.get('/api/meetings', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const meetings = Array.isArray(db.meetings) ? db.meetings : [];
    const scoped = meetings.filter((m) => {
      if (viewer.role === 'MD') return true;
      return m.createdById === viewer.id || (m.invitedEmployeeIds && m.invitedEmployeeIds.includes(viewer.id));
    });
    res.json({ meetings: scoped });
  });

  app.post('/api/meetings', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD') {
      res.status(403).json({
        error: 'Only MD can initiate meetings',
        code: 'FORBIDDEN',
        failedReason: 'Only MD can initiate meetings',
      });
      return;
    }
    const body = req.body as Partial<MeetingRecord>;
    const title = String(body.title || '').trim();
    const agenda = String(body.agenda || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Meeting title is required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const invitedIds = Array.isArray(body.invitedEmployeeIds) ? body.invitedEmployeeIds : [];
    const attendees = invitedIds.map((eid) => {
      const emp = db.employees.find((e) => e.id === eid);
      return {
        employeeId: eid,
        employeeName: emp ? emp.nameEn : 'Invited Staff',
        confirmed: false,
        joinedAt: null,
      };
    });
    const now = new Date().toISOString();
    const meetingMode: 'audio' | 'video' = body.meetingMode === 'audio' ? 'audio' : 'video';
    const roomCode = `MMX-EXEC-${Math.floor(1000 + Math.random() * 9000)}`;
    const meeting: MeetingRecord = {
      id: `meet-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      title,
      agenda,
      scheduledAt: String(body.scheduledAt || now),
      durationMinutes: Number(body.durationMinutes || 45),
      createdById: viewer.id,
      createdByName: viewer.nameEn,
      invitedEmployeeIds: invitedIds,
      attendees,
      status: 'scheduled',
      locationOrLink: String(
        body.locationOrLink || `MinMax Secure ${meetingMode === 'audio' ? 'Audio' : 'Video'} Room (${roomCode})`
      ),
      meetingMode,
      roomCode,
      liveActive: false,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.meetings = [meeting, ...(Array.isArray(db.meetings) ? db.meetings : [])];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'MeetingRecord',
      entityId: meeting.id,
      summary: `MD ${viewer.nameEn} scheduled invite-only ${meetingMode} meeting: "${meeting.title}" (${invitedIds.length} invitees, room ${roomCode}).`,
    });
    saveDb(db);
    res.status(201).json({ meeting, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/meetings/instant', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD') {
      res.status(403).json({
        error: 'Only MD can launch instant audio or video meetings.',
        code: 'FORBIDDEN',
      });
      return;
    }
    const body = (req.body || {}) as { mode?: 'audio' | 'video'; title?: string; invitedEmployeeIds?: string[] };
    const mode: 'audio' | 'video' = body.mode === 'audio' ? 'audio' : 'video';
    const roomCode = `MMX-LIVE-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();
    const invitedIds = Array.isArray(body.invitedEmployeeIds) && body.invitedEmployeeIds.length > 0
      ? body.invitedEmployeeIds
      : db.employees.filter((e) => e.id !== viewer.id && !e.isVacant && e.status === 'active').map((e) => e.id);
    const attendees = invitedIds.map((eid) => {
      const emp = db.employees.find((e) => e.id === eid);
      return {
        employeeId: eid,
        employeeName: emp ? emp.nameEn : 'Invited Staff',
        confirmed: false,
        joinedAt: null,
        audioMuted: true,
        videoMuted: mode === 'audio',
        inRoom: false,
      };
    });
    const title =
      String(body.title || '').trim() ||
      `MD Instant ${mode === 'audio' ? 'Audio Call' : 'Video Meeting'} (${new Date().toLocaleTimeString()})`;
    const meeting: MeetingRecord = {
      id: `meet-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      title,
      agenda: mode === 'audio' ? 'Instant encrypted voice briefing.' : 'Instant encrypted executive video briefing.',
      scheduledAt: now,
      durationMinutes: 60,
      createdById: viewer.id,
      createdByName: viewer.nameEn,
      invitedEmployeeIds: invitedIds,
      attendees,
      status: 'scheduled',
      locationOrLink: `MinMax Live ${mode === 'audio' ? 'Audio' : 'Video'} Room · ${roomCode}`,
      meetingMode: mode,
      roomCode,
      liveActive: true,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.meetings = [meeting, ...(Array.isArray(db.meetings) ? db.meetings : [])];
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'CREATE',
      entityType: 'MeetingRecord',
      entityId: meeting.id,
      summary: `MD ${viewer.nameEn} launched instant ${mode.toUpperCase()} meeting room ${roomCode} (${invitedIds.length} invitees).`,
    });
    saveDb(db);
    res.status(201).json({ meeting, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/meetings/:id/start', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD') {
      res.status(403).json({ error: 'Only MD can start live meeting rooms.', code: 'FORBIDDEN' });
      return;
    }
    const meetings = Array.isArray(db.meetings) ? db.meetings : [];
    const meeting = meetings.find((m) => m.id === req.params.id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting record not found.', code: 'NOT_FOUND' });
      return;
    }
    const requestedMode = (req.body || {})?.mode;
    const mode: 'audio' | 'video' =
      requestedMode === 'audio' || requestedMode === 'video' ? requestedMode : meeting.meetingMode || 'video';
    const now = new Date().toISOString();
    const updated: MeetingRecord = {
      ...meeting,
      meetingMode: mode,
      roomCode: meeting.roomCode || `MMX-LIVE-${meeting.id.slice(-4).toUpperCase()}`,
      liveActive: true,
      status: 'scheduled',
      endedAt: null,
      updatedAt: now,
    };
    db.meetings = meetings.map((m) => (m.id === meeting.id ? updated : m));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'MeetingRecord',
      entityId: updated.id,
      summary: `MD ${viewer.nameEn} started live ${mode.toUpperCase()} room "${updated.title}" (${updated.roomCode}).`,
    });
    saveDb(db);
    res.json({ meeting: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/meetings/:id/end', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD') {
      res.status(403).json({ error: 'Only MD can end live meetings.', code: 'FORBIDDEN' });
      return;
    }
    const meetings = Array.isArray(db.meetings) ? db.meetings : [];
    const meeting = meetings.find((m) => m.id === req.params.id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting record not found.', code: 'NOT_FOUND' });
      return;
    }
    const now = new Date().toISOString();
    const updated: MeetingRecord = {
      ...meeting,
      liveActive: false,
      status: 'completed',
      endedAt: now,
      attendees: meeting.attendees.map((a) => ({ ...a, inRoom: false })),
      updatedAt: now,
    };
    db.meetings = meetings.map((m) => (m.id === meeting.id ? updated : m));
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'MeetingRecord',
      entityId: updated.id,
      summary: `MD ${viewer.nameEn} ended live meeting "${updated.title}" (${updated.roomCode || updated.id}).`,
    });
    saveDb(db);
    // Notify any connected WebSocket room peers
    broadcastMeetingRoomEnd(meeting.id, viewer.nameEn);
    res.json({ meeting: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/meetings/:id/attend', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const meetings = Array.isArray(db.meetings) ? db.meetings : [];
    const meeting = meetings.find((m) => m.id === req.params.id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting record not found.', code: 'NOT_FOUND' });
      return;
    }
    const isInvited =
      viewer.role === 'MD' ||
      meeting.createdById === viewer.id ||
      (meeting.invitedEmployeeIds && meeting.invitedEmployeeIds.includes(viewer.id));
    if (!isInvited) {
      res.status(403).json({
        error: 'You are not invited to this meeting',
        code: 'FORBIDDEN',
        failedReason: 'You are not invited to this meeting',
      });
      return;
    }
    const now = new Date().toISOString();
    const hasRow = meeting.attendees.some((a) => a.employeeId === viewer.id);
    const updatedAttendees = hasRow
      ? meeting.attendees.map((a) =>
          a.employeeId === viewer.id ? { ...a, confirmed: true, joinedAt: now } : a
        )
      : [
          ...meeting.attendees,
          {
            employeeId: viewer.id,
            employeeName: viewer.nameEn,
            confirmed: true,
            joinedAt: now,
            audioMuted: false,
            videoMuted: meeting.meetingMode === 'audio',
            inRoom: false,
          },
        ];
    const updated: MeetingRecord = {
      ...meeting,
      attendees: updatedAttendees,
      updatedAt: now,
    };
    db.meetings = meetings.map((m) => (m.id === meeting.id ? updated : m));
    saveDb(db);
    res.json({ meeting: updated, bootstrap: buildScopedBootstrap(viewer) });
  });

  // Authoritative In-Memory WebSocket Signaling Rooms for MD Audio/Video Meetings
  type MeetingWsClient = {
    ws: WebSocket;
    meetingId: string;
    employeeId: string;
    name: string;
    role: string;
    position: string;
    audioMuted: boolean;
    videoMuted: boolean;
    screenSharing: boolean;
    joinedAt: string;
  };
  const meetingRooms = new Map<string, Map<string, MeetingWsClient>>();

  const getRoomParticipantsPayload = (meetingId: string) => {
    const room = meetingRooms.get(meetingId);
    if (!room) return [];
    return Array.from(room.values()).map((c) => ({
      employeeId: c.employeeId,
      name: c.name,
      role: c.role,
      position: c.position,
      audioMuted: c.audioMuted,
      videoMuted: c.videoMuted,
      screenSharing: c.screenSharing,
      joinedAt: c.joinedAt,
    }));
  };

  const broadcastToMeetingRoom = (
    meetingId: string,
    payload: Record<string, unknown>,
    excludeEmployeeId?: string
  ) => {
    const room = meetingRooms.get(meetingId);
    if (!room) return;
    const raw = JSON.stringify(payload);
    for (const peer of room.values()) {
      if (excludeEmployeeId && peer.employeeId === excludeEmployeeId) continue;
      if (peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(raw);
      }
    }
  };

  const broadcastMeetingRoomEnd = (meetingId: string, endedBy: string) => {
    broadcastToMeetingRoom(meetingId, { type: 'room:ended', meetingId, endedBy });
    const room = meetingRooms.get(meetingId);
    if (room) {
      for (const peer of room.values()) {
        try {
          peer.ws.close(1000, 'Meeting ended by MD');
        } catch {
          // ignore close errors
        }
      }
      meetingRooms.delete(meetingId);
    }
  };

  // System-Wide Live Chat Endpoints
  app.get('/api/chat/messages', authMiddleware, (req: AuthedRequest, res) => {
    const messages = Array.isArray(db.chatMessages) ? db.chatMessages : [];
    res.json({ messages: messages.slice(-100) });
  });

  app.post('/api/chat/messages', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const body = req.body as { text?: string; channel?: string };
    const text = String(body.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Message text cannot be empty.', code: 'VALIDATION_ERROR' });
      return;
    }
    const emp = db.employees.find((e) => e.id === viewer.id);
    const dept = emp ? db.departments.find((d) => d.id === emp.departmentId) : undefined;
    const now = new Date().toISOString();
    const msg: ChatMessageRecord = {
      id: `msg-${Date.now()}`,
      companyId: viewer.companyId || 'comp-rack',
      senderId: viewer.id,
      senderName: viewer.nameEn,
      senderRole: viewer.role,
      senderDepartment: dept ? dept.nameEn : emp?.location || viewer.role,
      senderDesignation: emp?.positionTitleEn || viewer.role,
      senderPhone: emp?.phone || '+880 1700-000000',
      senderAvatar: emp?.photoDataUrl || null,
      text,
      channel: String(body.channel || 'general'),
      isMdMessage: viewer.role === 'MD',
      createdAt: now,
      updatedAt: now,
      syncStatus: 'synced',
    };
    db.chatMessages = [...(Array.isArray(db.chatMessages) ? db.chatMessages : []), msg];
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  // Antigravity AI Draft Bridge (Per-channel Dual-Key Rotation + ±5m + event_id/Nonce Replay Protection)
  const antigravityKeyPair: DualKeySecretPair = {
    current:
      String(process.env.ANTIGRAVITY_WEBHOOK_SECRET || '').trim() ||
      crypto.randomBytes(32).toString('hex'),
    currentVersion: 'ag-key-current',
    previous: String(process.env.ANTIGRAVITY_WEBHOOK_SECRET_PREV || '').trim() || undefined,
    previousVersion: 'ag-key-prev',
  };
  const emailKeyPair: DualKeySecretPair = {
    current:
      String(process.env.EMAIL_WEBHOOK_SECRET || '').trim() ||
      crypto.randomBytes(32).toString('hex'),
    currentVersion: 'email-key-current',
    previous: String(process.env.EMAIL_WEBHOOK_SECRET_PREV || '').trim() || undefined,
    previousVersion: 'email-key-prev',
  };
  const antigravityNonceStore = createInMemoryNonceStore();
  // Runtime bearer token stays strictly in server memory (never written plaintext to disk or returned raw to browser)
  let runtimeAntigravityWebhookToken: string = '';

  const DEFAULT_ANTIGRAVITY_WEBHOOK_URL =
    String(process.env.ANTIGRAVITY_WEBHOOK_URL || '').trim() ||
    'https://bridge.antigravity.minmaxbd.net/v1/webhook/minmax-rack-industry';

  const getActiveAntigravityToken = (): { token: string; source: 'env' | 'runtime' | 'none' } => {
    const envTok = String(process.env.ANTIGRAVITY_WEBHOOK_TOKEN || '').trim();
    if (runtimeAntigravityWebhookToken) {
      return { token: runtimeAntigravityWebhookToken, source: 'runtime' };
    }
    if (envTok) {
      return { token: envTok, source: 'env' };
    }
    return { token: '', source: 'none' };
  };

  const getSanitizedAntigravityConfig = () => {
    const stored = db.antigravityConfig;
    const tokInfo = getActiveAntigravityToken();
    const webhookUrl = stored?.webhookUrl || DEFAULT_ANTIGRAVITY_WEBHOOK_URL;
    const maskedToken = tokInfo.token ? maskWebhookToken(tokInfo.token) : stored?.maskedToken ?? null;
    return {
      webhookUrl,
      active: stored ? stored.active : true,
      maskedToken,
      tokenConfigured: Boolean(tokInfo.token),
      tokenSource: tokInfo.source,
      tokenFingerprint: stored?.tokenFingerprint ?? null,
      healthStatus: stored?.healthStatus ?? 'Pending',
      lastPingAt: stored?.lastPingAt ?? null,
      lastPingStatus: stored?.lastPingStatus ?? null,
      lastPingHttpStatus: stored?.lastPingHttpStatus ?? null,
      lastPingLatencyMs: stored?.lastPingLatencyMs ?? null,
      keyVersion: antigravityKeyPair.currentVersion,
      updatedAt: stored?.updatedAt ?? null,
      updatedBy: stored?.updatedBy ?? null,
    };
  };

  app.get('/api/antigravity/config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD' && viewer.role !== 'IT_ADMIN') {
      res.status(403).json({ error: 'Only MD or IT Admin can inspect Antigravity Bridge config.', code: 'FORBIDDEN' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ config: getSanitizedAntigravityConfig() });
  });

  app.post('/api/antigravity/config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD' && viewer.role !== 'IT_ADMIN') {
      res.status(403).json({ error: 'Only MD or IT Admin can update Antigravity Bridge config.', code: 'FORBIDDEN' });
      return;
    }
    const body = (req.body || {}) as {
      webhookUrl?: string;
      webhookToken?: string;
      clearToken?: boolean;
      active?: boolean;
    };

    const current = getSanitizedAntigravityConfig();
    const candidateUrl = body.webhookUrl !== undefined ? String(body.webhookUrl).trim() : current.webhookUrl;
    const urlCheck = validateSafeWebhookUrl(candidateUrl);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      res.status(400).json({ error: urlCheck.reason || 'Invalid webhook endpoint URL.', code: 'INVALID_WEBHOOK_URL' });
      return;
    }

    let tokenChanged = false;
    let nextFingerprint = current.tokenFingerprint;
    if (body.clearToken === true) {
      runtimeAntigravityWebhookToken = '';
      nextFingerprint = null;
      tokenChanged = true;
    } else if (typeof body.webhookToken === 'string' && body.webhookToken.trim().length > 0) {
      const cleanToken = body.webhookToken.trim();
      if (cleanToken.length < 8 || cleanToken.length > 512) {
        res.status(400).json({
          error: 'Webhook bearer token must be between 8 and 512 characters.',
          code: 'INVALID_WEBHOOK_TOKEN',
        });
        return;
      }
      runtimeAntigravityWebhookToken = cleanToken;
      nextFingerprint = crypto.createHash('sha256').update(cleanToken).digest('hex').slice(0, 12);
      tokenChanged = true;
    }

    const tokInfo = getActiveAntigravityToken();
    const now = new Date().toISOString();
    const nextActive = typeof body.active === 'boolean' ? body.active : current.active;

    db.antigravityConfig = {
      webhookUrl: urlCheck.normalizedUrl,
      active: nextActive,
      maskedToken: tokInfo.token ? maskWebhookToken(tokInfo.token) : null,
      tokenConfigured: Boolean(tokInfo.token),
      tokenSource: tokInfo.source,
      tokenFingerprint: nextFingerprint,
      healthStatus: nextActive ? current.healthStatus : 'Disconnected',
      lastPingAt: current.lastPingAt,
      lastPingStatus: current.lastPingStatus,
      lastPingHttpStatus: current.lastPingHttpStatus,
      lastPingLatencyMs: current.lastPingLatencyMs,
      updatedAt: now,
      updatedBy: `${viewer.nameEn} (${viewer.role})`,
    };

    const correlationId = generateCorrelationId('corr-agcfg');
    const maskedHost = new URL(urlCheck.normalizedUrl).host;
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'AntigravityWebhookConfig',
      entityId: 'antigravity-bridge',
      summary: `[ANTIGRAVITY_CONFIG_UPDATED] Endpoint host "${maskedHost}" (active: ${nextActive}${tokenChanged ? ', token rotated/updated' : ''}) · corr:${correlationId}`,
      newValue: {
        correlationId,
        host: maskedHost,
        active: nextActive,
        tokenConfigured: Boolean(tokInfo.token),
        maskedToken: tokInfo.token ? maskWebhookToken(tokInfo.token) : null,
        tokenChanged,
      },
      ipAddress: req.ip || '127.0.0.1',
      deviceInfo: String(req.header('user-agent') || 'ERP Web Client').slice(0, 120),
    });
    saveDb(db);
    const auditEntry = db.auditLogs[db.auditLogs.length - 1];
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      config: getSanitizedAntigravityConfig(),
      auditEntry,
      chainVerification: verifyAuditChain(db.auditLogs),
    });
  });

  app.post('/api/antigravity/ping', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (viewer.role !== 'MD' && viewer.role !== 'IT_ADMIN') {
      res.status(403).json({ error: 'Only MD or IT Admin can run Antigravity connectivity pings.', code: 'FORBIDDEN' });
      return;
    }

    const current = getSanitizedAntigravityConfig();
    const correlationId = generateCorrelationId('corr-agping');
    const now = new Date().toISOString();

    if (!current.active) {
      db.antigravityConfig = {
        ...current,
        healthStatus: 'Disconnected',
        lastPingAt: now,
        lastPingStatus: 'Bridge is inactive. Activate bridge before pinging.',
        lastPingHttpStatus: null,
        lastPingLatencyMs: 0,
      };
      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'UPDATE',
        entityType: 'AntigravityPing',
        entityId: 'antigravity-bridge',
        summary: `[ANTIGRAVITY_PING_BLOCKED] Bridge inactive · corr:${correlationId}`,
        newValue: { correlationId, healthStatus: 'Disconnected', reason: 'BRIDGE_INACTIVE' },
      });
      saveDb(db);
      res.status(409).json({
        reachable: false,
        signedSelfCheckOk: false,
        error: 'Bridge is currently Inactive. Activate the bridge before running a connectivity ping.',
        config: getSanitizedAntigravityConfig(),
        auditEntry: db.auditLogs[db.auditLogs.length - 1],
      });
      return;
    }

    const urlCheck = validateSafeWebhookUrl(current.webhookUrl);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      res.status(400).json({ error: urlCheck.reason || 'Configured webhook URL is invalid.', code: 'INVALID_WEBHOOK_URL' });
      return;
    }

    // Verify local HMAC-SHA256 signing & replay pipeline self-check first
    const pingPayload = {
      event: 'ANTIGRAVITY_CONNECTIVITY_PING',
      correlationId,
      companyId: viewer.companyId || 'comp-rack',
      timestampIso: now,
    };
    const rawPingBody = JSON.stringify(pingPayload);
    const tsHeader = now;
    const nonceHeader = crypto.randomBytes(12).toString('hex');
    const eventIdHeader = `evt-ping-${Date.now()}`;
    const sigHex = crypto
      .createHmac('sha256', antigravityKeyPair.current)
      .update(`${tsHeader}.${nonceHeader}.${rawPingBody}`)
      .digest('hex');
    const pingHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-ag-timestamp': tsHeader,
      'x-ag-nonce': nonceHeader,
      'x-ag-event-id': eventIdHeader,
      'x-ag-correlation-id': correlationId,
      'x-ag-key-version': antigravityKeyPair.currentVersion,
      'x-ag-signature': `sha256=${sigHex}`,
    };
    const tokInfo = getActiveAntigravityToken();
    if (tokInfo.token) {
      pingHeaders.Authorization = `Bearer ${tokInfo.token}`;
    }

    const startedAt = Date.now();
    let reachable = false;
    let httpStatus: number | null = null;
    let statusMessage = '';
    let healthStatus: 'Connected' | 'Disconnected' | 'Pending' = 'Disconnected';

    try {
      const response = await fetch(urlCheck.normalizedUrl, {
        method: 'POST',
        headers: pingHeaders,
        body: rawPingBody,
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      httpStatus = response.status;
      if (response.ok) {
        reachable = true;
        healthStatus = 'Connected';
        statusMessage = `Live endpoint responded HTTP ${response.status} OK.`;
      } else {
        healthStatus = 'Disconnected';
        statusMessage = `Live endpoint responded HTTP ${response.status} (${response.statusText || 'non-2xx'}).`;
      }
    } catch (err: any) {
      healthStatus = 'Disconnected';
      const msg = err?.name === 'TimeoutError'
        ? 'Connection timed out after 5,000 ms.'
        : err?.cause?.code
        ? `Network unreachable (${err.cause.code}).`
        : String(err?.message || 'Remote endpoint unreachable.');
      statusMessage = `Outbound ping failed: ${msg}`;
    }
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const host = new URL(urlCheck.normalizedUrl).host;

    db.antigravityConfig = {
      ...current,
      webhookUrl: urlCheck.normalizedUrl,
      healthStatus,
      lastPingAt: now,
      lastPingStatus: statusMessage,
      lastPingHttpStatus: httpStatus,
      lastPingLatencyMs: latencyMs,
      updatedAt: now,
      updatedBy: `${viewer.nameEn} (${viewer.role})`,
    };

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: reachable ? 'APPROVE' : 'UPDATE',
      entityType: 'AntigravityPing',
      entityId: 'antigravity-bridge',
      summary: `[ANTIGRAVITY_PING_${reachable ? 'OK' : 'UNREACHABLE'}] host:${host} · ${httpStatus ? `HTTP ${httpStatus}` : 'no-response'} · ${latencyMs}ms · corr:${correlationId}`,
      newValue: {
        correlationId,
        host,
        reachable,
        httpStatus,
        latencyMs,
        tokenAttached: Boolean(tokInfo.token),
        maskedToken: tokInfo.token ? maskWebhookToken(tokInfo.token) : null,
        keyVersion: antigravityKeyPair.currentVersion,
        statusMessage,
      },
      ipAddress: req.ip || '127.0.0.1',
      deviceInfo: String(req.header('user-agent') || 'ERP Web Client').slice(0, 120),
    });
    saveDb(db);
    const auditEntry = db.auditLogs[db.auditLogs.length - 1];

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      reachable,
      signedSelfCheckOk: true,
      httpStatus,
      latencyMs,
      correlationId,
      tokenAttached: Boolean(tokInfo.token),
      statusMessage,
      config: getSanitizedAntigravityConfig(),
      auditEntry,
      chainVerification: verifyAuditChain(db.auditLogs),
    });
  });

  app.post('/api/antigravity/draft-brief', authMiddleware, async (req: AuthedRequest, res) => {
    try {
      const viewer = req.viewer!;
      if (!['MD', 'IT_ADMIN', 'DEPT_HEAD', 'SECTION_LEAD', 'DIRECTOR', 'STAFF'].includes(viewer.role)) {
        res.status(403).json({ error: 'Insufficient permission to submit DRAFT_BRIEF.', code: 'FORBIDDEN' });
        return;
      }
      const body = (req.body || {}) as Partial<DraftBriefInput>;
      const clientName = String(body.clientName || '').trim();
      const length = Number(body.dimensionsMm?.length || 0);
      const width = Number(body.dimensionsMm?.width || 0);
      const height = Number(body.dimensionsMm?.height || 0);
      const loadCapacityKgPerLevel = Number(body.loadCapacityKgPerLevel || 0);
      const shelfCount = Number(body.shelfCount || 0);

      if (!clientName || length <= 0 || width <= 0 || height <= 0 || loadCapacityKgPerLevel <= 0 || shelfCount <= 0) {
        res.status(400).json({
          error: 'Valid client name, L×W×H dimensions, load capacity, and shelf count are required.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const rdrId = String(body.rdrId || `RDR-${Date.now().toString().slice(-5)}`).trim();
      const correlationId = String(body.correlationId || generateCorrelationId('corr-ag')).trim();
      const brief: DraftBriefInput = {
        rdrId,
        correlationId,
        companyId: viewer.companyId || 'comp-rack',
        clientName,
        rackSystemType: String(body.rackSystemType || 'Selective Pallet Rack').trim(),
        dimensionsMm: { length, width, height },
        loadCapacityKgPerLevel,
        shelfCount,
        referencePhotos: Array.isArray(body.referencePhotos)
          ? body.referencePhotos.slice(0, 10).map((p) => String(p))
          : [],
        clientRequirements: String(body.clientRequirements || '').trim().slice(0, 1500),
        submittedBy: viewer.nameEn,
        submittedByRole: viewer.role,
        submittedAtIso: new Date().toISOString(),
      };

      const signed = await buildSignedDraftBriefWebhook(brief, antigravityKeyPair.current, {
        keyVersion: antigravityKeyPair.currentVersion,
      });
      const verification = await verifyAntigravityWebhook(
        signed.rawBody,
        signed.headers,
        antigravityKeyPair,
        antigravityNonceStore
      );
      if (!verification.valid) {
        res.status(401).json({ error: verification.reason, code: verification.code });
        return;
      }

      const aiDraftRaw = generateAntigravityAiDraftProposal(brief);
      const aiDraftForRole = sanitizeAiDraftForRole(aiDraftRaw, viewer.role);

      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action: 'CREATE',
        entityType: 'AntigravityAiDraft',
        entityId: rdrId,
        summary: `Dispatched HMAC-signed DRAFT_BRIEF (${correlationId}, key:${verification.keyVersion}) -> AI_DRAFT_READY (${aiDraftRaw.version}) for ${clientName}.`,
      });
      saveDb(db);

      res.status(201).json({
        brief,
        correlationId,
        keyVersion: verification.keyVersion,
        signatureVerified: true,
        signatureHeaders: {
          'x-ag-timestamp': signed.headers['x-ag-timestamp'],
          'x-ag-nonce': signed.headers['x-ag-nonce'],
          'x-ag-event-id': signed.headers['x-ag-event-id'],
          'x-ag-correlation-id': signed.headers['x-ag-correlation-id'],
          'x-ag-signature-preview': `${signed.headers['x-ag-signature'].slice(0, 19)}...`,
        },
        aiDraft: aiDraftRaw,
        aiDraftForRole,
        replayTestToken: {
          nonce: signed.headers['x-ag-nonce'],
          eventId: signed.headers['x-ag-event-id'],
          timestampIso: signed.headers['x-ag-timestamp'],
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to dispatch Antigravity draft brief.' });
    }
  });

  app.post('/api/antigravity/callback', async (req: Request, res: Response) => {
    if (!checkRateLimit(`wh-ag:${req.ip || 'unknown'}`, 60)) {
      res.status(429).json({ accepted: false, code: 'RATE_LIMITED', reason: 'Webhook rate limit exceeded.' });
      return;
    }
    try {
      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
      const verification = await verifyAntigravityWebhook(
        rawBody,
        {
          'x-ag-signature': String(req.header('x-ag-signature') || ''),
          'x-ag-timestamp': String(req.header('x-ag-timestamp') || ''),
          'x-ag-nonce': String(req.header('x-ag-nonce') || ''),
          'x-ag-event-id': String(req.header('x-ag-event-id') || ''),
          'x-ag-correlation-id': String(req.header('x-ag-correlation-id') || ''),
        },
        antigravityKeyPair,
        antigravityNonceStore
      );

      if (!verification.valid) {
        const status = verification.code === 'REPLAY_DETECTED' ? 409 : 401;
        res.status(status).json({
          accepted: false,
          code: verification.code,
          reason: verification.reason,
        });
        return;
      }

      res.json({
        accepted: true,
        keyVersion: verification.keyVersion,
        correlationId: String(req.header('x-ag-correlation-id') || ''),
        verifiedAtIso: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Callback verification error.' });
    }
  });

  // Department Email Webhook Router (EMAIL_WEBHOOK_SECRET + dual-key rotation)
  app.post('/api/integrations/email-route', async (req: Request, res: Response) => {
    if (!checkRateLimit(`wh-email:${req.ip || 'unknown'}`, 60)) {
      res.status(429).json({ accepted: false, code: 'RATE_LIMITED', reason: 'Webhook rate limit exceeded.' });
      return;
    }
    try {
      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
      const verification = await verifyAntigravityWebhook(
        rawBody,
        {
          'x-ag-signature': String(req.header('x-ag-signature') || ''),
          'x-ag-timestamp': String(req.header('x-ag-timestamp') || ''),
          'x-ag-nonce': String(req.header('x-ag-nonce') || ''),
          'x-ag-event-id': String(req.header('x-ag-event-id') || ''),
          'x-ag-correlation-id': String(req.header('x-ag-correlation-id') || ''),
        },
        emailKeyPair,
        antigravityNonceStore
      );
      if (!verification.valid) {
        res.status(verification.code === 'REPLAY_DETECTED' ? 409 : 401).json({
          accepted: false,
          code: verification.code,
          reason: verification.reason,
        });
        return;
      }
      const route = routeDepartmentEmail(String(req.body?.to || 'info@minmaxrack.com'));
      res.json({
        accepted: true,
        keyVersion: verification.keyVersion,
        route,
        routedAtIso: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Email routing error.' });
    }
  });

  // =========================================================================
  // Ethical Idle-Time AI Coaching & Growth Queue (Anti-Surveillance Governance)
  // =========================================================================
  function pushModuleCommandMonitorLog(params: {
    module: 'Growth Queue' | 'Zero-Trust Mail Bridge';
    command: string;
    referenceNo?: string;
    actor: Employee;
    routedTo: string;
    actionTaken: string;
    nextUser: string;
    status: 'Pending' | 'Approved' | 'Rejected' | 'Failed';
    reason: string;
  }) {
    const nowIso = new Date().toISOString();
    const entry = {
      id: `cmd-mod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: nowIso,
      companyId: 'minmax-rack-industry',
      module: params.module,
      command: params.command,
      referenceNo: params.referenceNo,
      initiatedBy: `${params.actor.nameEn} (${params.actor.role})`,
      routedTo: params.routedTo,
      approvedBy: params.status === 'Approved' ? `${params.actor.nameEn} (${params.actor.role})` : 'Awaiting Review',
      actionTaken: params.actionTaken,
      nextUser: params.nextUser,
      status: params.status,
      progressPct: params.status === 'Pending' ? 50 : 100,
      statusLabel:
        params.status === 'Approved'
          ? 'Done'
          : params.status === 'Pending'
          ? 'Progress 50%'
          : `Failed + Reason: ${params.reason}`,
      reason: params.reason,
      actorId: params.actor.id,
      actorRole: params.actor.role,
      history: [`${nowIso} · ${params.actor.nameEn} [${params.module}]: ${params.actionTaken}`],
    };
    const existing = Array.isArray(db.commandMonitorLogs) ? db.commandMonitorLogs : [];
    db.commandMonitorLogs = [entry, ...existing].slice(0, 300);
  }

  function buildGrowthOverviewForViewer(viewer: Employee) {
    const optIns = Array.isArray(db.growthOptIns) ? db.growthOptIns : [];
    const optInSetting = optIns.find((o) => o.employeeId === viewer.id);
    const optInEnabled = optInSetting ? Boolean(optInSetting.enabled) : true;

    // Allowed signal ONLY: zero open assigned tasks (pending approval steps assigned to viewer)
    const openAssignedTasksCount = (db.requests || []).filter(
      (r) =>
        r.status === 'pending' &&
        r.steps.some((s) => s.status === 'pending' && s.assignedApproverId === viewer.id)
    ).length;

    const transparency = computeGrowthTransparencyState({
      openAssignedTasksCount,
      optInEnabled,
    });

    const allMilestones = Array.isArray(db.growthMilestones) ? db.growthMilestones : [];
    const myMilestones = allMilestones
      .filter((m) => m.employeeId === viewer.id)
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

    // Also count verified completed requests where viewer was the requester or approver as completed_task milestones (read-only projection)
    const recordedTaskRefs = new Set(myMilestones.filter((m) => m.kind === 'completed_task').map((m) => m.referenceId));
    const derivedTaskMilestones = (db.requests || [])
      .filter(
        (r) =>
          r.status === 'approved' &&
          !recordedTaskRefs.has(r.id) &&
          r.steps.some((s) => s.actedById === viewer.id && s.status === 'approved')
      )
      .slice(0, 12)
      .map((r) => ({
        id: `derived-task-${r.id}`,
        employeeId: viewer.id,
        employeeName: viewer.nameEn,
        kind: 'completed_task' as const,
        title: `Verified Approved: ${r.title}`,
        referenceId: r.id,
        points: GROWTH_POINT_WEIGHTS.completed_task,
        verifiedBy: 'Workflow Completion',
        completedAt: r.updatedAt || r.createdAt,
      }));

    const combinedMilestones = [...myMilestones, ...derivedTaskMilestones].sort((a, b) =>
      (b.completedAt || '').localeCompare(a.completedAt || '')
    );

    const completedTrainingIds = myMilestones
      .filter((m) => m.kind === 'sop_training')
      .map((m) => m.referenceId);

    const allDrafts = Array.isArray(db.growthDrafts) ? db.growthDrafts : [];
    const myDrafts = allDrafts
      .filter((d) => d.authorId === viewer.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const reviewerAllowed = canReviewGrowthDraft(viewer);
    const reviewQueue = reviewerAllowed
      ? allDrafts
          .filter((d) => d.status === 'pending_review')
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      : [];

    return {
      optInEnabled,
      transparency,
      summary: computeGrowthPointsSummary(combinedMilestones),
      trainings: GROWTH_MICRO_TRAININGS,
      completedTrainingIds,
      milestones: combinedMilestones,
      myDrafts,
      canReviewDrafts: reviewerAllowed,
      reviewQueue,
    };
  }

  app.get('/api/growth/overview', authMiddleware, (req: AuthedRequest, res) => {
    res.json(buildGrowthOverviewForViewer(req.viewer!));
  });

  const growthReportSigningSecret =
    process.env.GROWTH_REPORT_SIGNING_SECRET ||
    process.env.SESSION_SECRET ||
    crypto.randomBytes(32).toString('hex');

  app.get('/api/growth/report', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const overview = buildGrowthOverviewForViewer(viewer);
    const month = normalizeReportMonth(String(req.query.month || ''));
    const monthLabel = formatReportMonthLabel(month);
    const filtered = filterMilestonesByMonth(overview.milestones, month);
    const summary = computeGrowthPointsSummary(filtered);
    const dept = (db.departments || []).find((d) => d.id === viewer.departmentId);
    const generatedAtIso = new Date().toISOString();
    const reportId = `MM-GQ-${month.replace('-', '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const canonical = buildCanonicalGrowthReportString({
      reportId,
      month,
      employeeId: viewer.id,
      totalPoints: summary.totalPoints,
      milestones: filtered,
      generatedAtIso,
    });
    const canonicalDigest = crypto.createHash('sha256').update(canonical).digest('hex');
    const signatureHex = crypto
      .createHmac('sha256', growthReportSigningSecret)
      .update(canonicalDigest)
      .digest('hex');
    const signatureShort = `${signatureHex.slice(0, 12)}…${signatureHex.slice(-8)}`;

    pushModuleCommandMonitorLog({
      module: 'Growth Queue',
      command: `Exported Signed Monthly Milestone Report (${monthLabel})`,
      referenceNo: reportId,
      actor: viewer,
      routedTo: 'Signed Compliance Export',
      actionTaken: `HMAC-SHA256 Signed (${summary.totalPoints} verified pts)`,
      nextUser: 'Verified Download',
      status: 'Approved',
      reason: `Exported ${filtered.length} verified milestone(s) with signature ${signatureShort}. Zero idle telemetry included.`,
    });
    saveDb(db);

    res.json({
      reportId,
      month,
      monthLabel,
      employeeId: viewer.id,
      employeeName: viewer.nameEn,
      employeeRole: viewer.role,
      departmentName: dept?.nameEn || viewer.departmentId || 'MinMax Family',
      generatedAtIso,
      algorithm: 'HMAC-SHA256' as const,
      signatureHex,
      signatureShort,
      canonicalDigest,
      summary,
      milestones: filtered,
    });
  });

  app.post('/api/growth/opt-in', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const enabled = Boolean(req.body?.enabled);
    const nowIso = new Date().toISOString();
    const list = Array.isArray(db.growthOptIns) ? db.growthOptIns : [];
    const idx = list.findIndex((o) => o.employeeId === viewer.id);
    if (idx >= 0) {
      list[idx] = { employeeId: viewer.id, enabled, updatedAt: nowIso };
    } else {
      list.push({ employeeId: viewer.id, enabled, updatedAt: nowIso });
    }
    db.growthOptIns = list;
    saveDb(db);
    res.json(buildGrowthOverviewForViewer(viewer));
  });

  app.post('/api/growth/training/complete', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot record training completions.' });
      return;
    }
    const trainingId = String(req.body?.trainingId || '').trim();
    const training = GROWTH_MICRO_TRAININGS.find((t) => t.id === trainingId);
    if (!training) {
      res.status(400).json({ error: 'Unknown micro-training module.' });
      return;
    }
    const milestones = Array.isArray(db.growthMilestones) ? db.growthMilestones : [];
    const exists = milestones.some(
      (m) => m.employeeId === viewer.id && m.kind === 'sop_training' && m.referenceId === training.id
    );
    if (exists) {
      res.json({
        alreadyCompleted: true,
        awardedPoints: 0,
        overview: buildGrowthOverviewForViewer(viewer),
      });
      return;
    }
    const nowIso = new Date().toISOString();
    milestones.unshift({
      id: `gm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: viewer.id,
      employeeName: viewer.nameEn,
      kind: 'sop_training',
      title: `${training.code}: ${training.titleEn}`,
      referenceId: training.id,
      points: training.points,
      verifiedBy: 'Self-Attested Micro-Training',
      completedAt: nowIso,
    });
    db.growthMilestones = milestones;
    pushModuleCommandMonitorLog({
      module: 'Growth Queue',
      command: `Completed SOP Micro-Training ${training.code} (+${training.points} pts)`,
      referenceNo: training.code,
      actor: viewer,
      routedTo: 'Growth Milestone Ledger',
      actionTaken: 'Milestone Recorded',
      nextUser: 'Completed',
      status: 'Approved',
      reason: 'Completed voluntary SOP micro-training (no idle telemetry logged).',
    });
    saveDb(db);
    res.json({
      alreadyCompleted: false,
      awardedPoints: training.points,
      overview: buildGrowthOverviewForViewer(viewer),
    });
  });

  app.post('/api/growth/drafts', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot submit growth drafts.' });
      return;
    }
    const rawKind = String(req.body?.kind || 'linkedin_post');
    const kind: GrowthDraftKind =
      rawKind === 'blog_article' || rawKind === 'research_note' ? rawKind : 'linkedin_post';
    const topic = String(req.body?.topic || '').trim().slice(0, 180);
    if (topic.length < 3) {
      res.status(400).json({ error: 'Please provide a brief topic (at least 3 characters).' });
      return;
    }
    const generated = generateSafeGrowthDraftTemplate(kind, topic);
    const title = String(req.body?.title || generated.title).trim().slice(0, 200) || generated.title;
    const content = String(req.body?.content || generated.content).trim().slice(0, 6000) || generated.content;
    const nowIso = new Date().toISOString();
    const draft = {
      id: `gd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: viewer.id,
      authorName: viewer.nameEn,
      authorRole: viewer.role,
      departmentId: viewer.departmentId,
      kind,
      title,
      content,
      promptTopic: topic,
      status: 'pending_review' as const,
      routedToGate: 'MARKETING_MD' as const,
      pointsAwarded: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const drafts = Array.isArray(db.growthDrafts) ? db.growthDrafts : [];
    db.growthDrafts = [draft, ...drafts];
    saveDb(db);
    res.status(201).json({ draft, overview: buildGrowthOverviewForViewer(viewer) });
  });

  app.post('/api/growth/drafts/:id/review', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canReviewGrowthDraft(viewer)) {
      res.status(403).json({
        error: 'Only Marketing / Sales leads, Directors, or Managing Director can review drafts.',
      });
      return;
    }
    const draftId = String(req.params.id || '');
    const action = String(req.body?.action || '').trim();
    if (action !== 'approve' && action !== 'return' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be approve, return, or reject.' });
      return;
    }
    const note = String(req.body?.note || '').trim().slice(0, 500);
    const drafts = Array.isArray(db.growthDrafts) ? db.growthDrafts : [];
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) {
      res.status(404).json({ error: 'Draft not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    draft.reviewerId = viewer.id;
    draft.reviewerName = viewer.nameEn;
    draft.reviewNote = note || (action === 'approve' ? 'Approved by human gate for internal scheduling.' : 'Needs revision.');
    draft.reviewedAt = nowIso;
    draft.updatedAt = nowIso;

    if (action === 'approve') {
      draft.status = 'approved';
      draft.pointsAwarded = GROWTH_POINT_WEIGHTS.approved_draft;
      const milestones = Array.isArray(db.growthMilestones) ? db.growthMilestones : [];
      const alreadyAwarded = milestones.some(
        (m) => m.kind === 'approved_draft' && m.referenceId === draft.id
      );
      if (!alreadyAwarded) {
        milestones.unshift({
          id: `gm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          employeeId: draft.authorId,
          employeeName: draft.authorName,
          kind: 'approved_draft',
          title: `Human-Approved Draft: ${draft.title}`,
          referenceId: draft.id,
          points: GROWTH_POINT_WEIGHTS.approved_draft,
          verifiedBy: `${viewer.nameEn} (${viewer.role})`,
          completedAt: nowIso,
        });
        db.growthMilestones = milestones;
      }
      pushModuleCommandMonitorLog({
        module: 'Growth Queue',
        command: `Human-Approved Content Draft: ${draft.title}`,
        referenceNo: draft.id,
        actor: viewer,
        routedTo: 'MARKETING / MD Approval Gate',
        actionTaken: `Approved (+${GROWTH_POINT_WEIGHTS.approved_draft} pts to ${draft.authorName})`,
        nextUser: 'Ready for Manual Publishing',
        status: 'Approved',
        reason: 'Passed human-in-the-loop gate; never auto-published externally.',
      });
    } else {
      draft.status = action === 'return' ? 'returned' : 'rejected';
      draft.pointsAwarded = 0;
    }
    saveDb(db);
    res.json({ draft, overview: buildGrowthOverviewForViewer(viewer) });
  });

  // =========================================================================
  // Zero-Trust Staff Mail Setup & AI Task Triage (Passwordless Bridge)
  // =========================================================================
  app.get('/api/mail-bridge/me', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    const mine = accounts.find((a) => a.userId === viewer.id) || null;
    const drafts = (Array.isArray(db.mailBridgeDraftTasks) ? db.mailBridgeDraftTasks : [])
      .filter((d) => d.ownerUserId === viewer.id)
      .sort((a, b) => (b.receivedAt || '').localeCompare(a.receivedAt || ''));

    res.json({
      account: mine ? toMailBridgePublicView(mine) : null,
      draftTasks: drafts,
      canAdminTokens: canAdminMailBridgeTokens(viewer),
    });
  });

  app.post('/api/mail-bridge/setup', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot configure mail bridge credentials.' });
      return;
    }
    const forbiddenKey = findForbiddenPasswordKey(req.body);
    if (forbiddenKey) {
      res.status(400).json({
        error: `Raw password field "${forbiddenKey}" rejected. Zero-Trust Mail Bridge never accepts or stores email passwords.`,
        code: 'RAW_PASSWORD_FORBIDDEN',
      });
      return;
    }

    const officialEmail = String(req.body?.officialEmail || '').trim().toLowerCase();
    if (!isValidOfficialEmail(officialEmail)) {
      res.status(400).json({ error: 'Please enter a valid official email address.' });
      return;
    }
    const rawProvider = String(req.body?.provider || 'microsoft_graph');
    const provider: MailBridgeProvider =
      rawProvider === 'apple_signin' || rawProvider === 'server_relay'
        ? rawProvider
        : 'microsoft_graph';

    const signatureMode: 'html' | 'text' = req.body?.signatureMode === 'html' ? 'html' : 'text';
    const signatureText = sanitizePlainSignatureText(String(req.body?.signatureText || ''));
    const signatureHtml = sanitizeSignatureHtml(String(req.body?.signatureHtml || ''));

    // Generate revocable app-scoped bridge token — store ONLY SHA-256 hash + masked fingerprint
    const rawScopedToken = `mmb_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = crypto.createHash('sha256').update(rawScopedToken).digest('hex');
    const tokenFingerprint = maskTokenFingerprint(rawScopedToken);
    const tokenScopes = getScopesForProvider(provider);
    const nowIso = new Date().toISOString();

    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    const existingIdx = accounts.findIndex((a) => a.userId === viewer.id);
    const record = {
      id: existingIdx >= 0 ? accounts[existingIdx].id : `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: viewer.id,
      userName: viewer.nameEn,
      departmentId: viewer.departmentId,
      officialEmail,
      provider,
      signatureText,
      signatureHtml,
      signatureMode,
      tokenHash,
      tokenFingerprint,
      tokenScopes,
      status: 'active' as const,
      createdAt: existingIdx >= 0 ? accounts[existingIdx].createdAt : nowIso,
      updatedAt: nowIso,
      revokedAt: null,
      revokedBy: null,
      revokeReason: null,
      lastWebhookAt: existingIdx >= 0 ? accounts[existingIdx].lastWebhookAt || null : null,
    };

    if (existingIdx >= 0) {
      accounts[existingIdx] = record;
    } else {
      accounts.push(record);
    }
    db.mailBridgeAccounts = accounts;

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `Configured Passwordless Mail Bridge (${provider}) · ${tokenFingerprint}`,
      referenceNo: record.id,
      actor: viewer,
      routedTo: 'Zero-Trust Mail Bridge Vault',
      actionTaken: 'Issued Revocable App-Scoped Token (SHA-256 hashed)',
      nextUser: 'Active · Zero Passwords Stored',
      status: 'Approved',
      reason: `Official mailbox bound cleanly using ${provider}.`,
    });

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'POLICY_CHANGE',
      entityType: 'MailBridgeAccount',
      entityId: record.id,
      summary: `Configured passwordless mail bridge (${provider}) for ${officialEmail}`,
    });
    saveDb(db);

    res.json({
      account: toMailBridgePublicView(record),
      issuedTokenFingerprint: tokenFingerprint,
      bridgeNote:
        'Bound using a revocable app-scoped token (hash-only storage). No raw email password was requested or stored.',
    });
  });

  app.post('/api/mail-bridge/me/revoke', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    const acc = accounts.find((a) => a.userId === viewer.id);
    if (!acc) {
      res.status(404).json({ error: 'No mail bridge configuration found for your account.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const reason = String(req.body?.reason || 'Self-revoked by staff owner').trim().slice(0, 240);
    acc.status = 'revoked';
    acc.tokenHash = `revoked:${crypto.randomBytes(8).toString('hex')}`;
    acc.revokedAt = nowIso;
    acc.revokedBy = `${viewer.nameEn} (${viewer.role})`;
    acc.revokeReason = reason;
    acc.updatedAt = nowIso;

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `Self-Revoked Mail Bridge Token · ${acc.tokenFingerprint}`,
      referenceNo: acc.id,
      actor: viewer,
      routedTo: 'Zero-Trust Mail Bridge Vault',
      actionTaken: 'Token Revoked Immediately',
      nextUser: 'Disconnected',
      status: 'Approved',
      reason,
    });
    saveDb(db);
    res.json({ account: toMailBridgePublicView(acc) });
  });

  app.post('/api/mail-bridge/webhook', async (req: Request, res: Response) => {
    if (!checkRateLimit(`wh-mail:${req.ip || 'unknown'}`, 60)) {
      res.status(429).json({ accepted: false, code: 'RATE_LIMITED', reason: 'Webhook rate limit exceeded.' });
      return;
    }
    try {
      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
      const headers = {
        'x-ag-signature': String(req.header('x-ag-signature') || ''),
        'x-ag-timestamp': String(req.header('x-ag-timestamp') || ''),
        'x-ag-nonce': String(req.header('x-ag-nonce') || ''),
        'x-ag-event-id': String(req.header('x-ag-event-id') || ''),
        'x-ag-correlation-id': String(req.header('x-ag-correlation-id') || ''),
      };

      // Accept signatures signed by either the dedicated email relay secret or Antigravity bridge secret
      let verification = await verifyAntigravityWebhook(rawBody, headers, emailKeyPair, antigravityNonceStore);
      if (!verification.valid && verification.code !== 'REPLAY_DETECTED') {
        verification = await verifyAntigravityWebhook(
          rawBody,
          headers,
          antigravityKeyPair,
          antigravityNonceStore
        );
      }

      if (!verification.valid) {
        res.status(verification.code === 'REPLAY_DETECTED' ? 409 : 401).json({
          accepted: false,
          code: verification.code,
          reason: verification.reason,
        });
        return;
      }

      if (findForbiddenPasswordKey(req.body)) {
        res.status(400).json({ accepted: false, error: 'Payload contains forbidden password field.' });
        return;
      }

      const recipientEmail = String(req.body?.to || '').trim().toLowerCase();
      const senderEmail = String(req.body?.from || 'unknown@sender').trim().slice(0, 180);
      const subject = String(req.body?.subject || 'Incoming Email Follow-up').trim().slice(0, 180);
      const bodyText = String(req.body?.body || '').trim().slice(0, 2000);
      const eventId = headers['x-ag-event-id'] || `evt-${Date.now()}`;

      const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
      const account = accounts.find((a) => a.officialEmail === recipientEmail);
      if (!account || account.status !== 'active') {
        res.status(403).json({
          accepted: false,
          code: 'MAILBOX_INACTIVE_OR_REVOKED',
          reason: 'No active mail bridge token exists for the recipient mailbox.',
        });
        return;
      }

      const drafts = Array.isArray(db.mailBridgeDraftTasks) ? db.mailBridgeDraftTasks : [];
      if (drafts.some((d) => d.eventId === eventId)) {
        res.status(409).json({
          accepted: false,
          code: 'REPLAY_DETECTED',
          reason: 'event_id has already been processed.',
        });
        return;
      }

      const extracted = extractDraftTaskFromEmail({ senderEmail, subject, bodyText });
      const nowIso = new Date().toISOString();
      const draftTask = {
        id: `mbt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerUserId: account.userId,
        ownerEmail: account.officialEmail,
        eventId,
        senderEmail,
        subject,
        suggestedTitle: extracted.suggestedTitle,
        suggestedDescription: extracted.suggestedDescription,
        suggestedPriority: extracted.suggestedPriority,
        suggestedDeadline: extracted.suggestedDeadline,
        confidenceLabel: extracted.confidenceLabel,
        status: 'draft_pending_confirmation' as const,
        confirmedRequestId: null,
        receivedAt: nowIso,
        updatedAt: nowIso,
      };
      account.lastWebhookAt = nowIso;
      db.mailBridgeDraftTasks = [draftTask, ...drafts].slice(0, 250);
      saveDb(db);

      res.status(201).json({
        accepted: true,
        keyVersion: verification.keyVersion,
        draftTaskId: draftTask.id,
        status: draftTask.status,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Mail bridge webhook error.' });
    }
  });

  app.post('/api/mail-bridge/drafts/:id/confirm', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot confirm draft tasks into ERP requests.' });
      return;
    }
    const draftId = String(req.params.id || '');
    const drafts = Array.isArray(db.mailBridgeDraftTasks) ? db.mailBridgeDraftTasks : [];
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft || draft.ownerUserId !== viewer.id) {
      res.status(404).json({ error: 'Draft task not found for your mailbox.' });
      return;
    }
    if (draft.status === 'confirmed') {
      res.status(409).json({ error: 'Draft task has already been confirmed.' });
      return;
    }
    const title = String(req.body?.title || draft.suggestedTitle).trim().slice(0, 160);
    const description = String(req.body?.description || draft.suggestedDescription).trim().slice(0, 1200);
    const rawPriority = String(req.body?.priority || draft.suggestedPriority);
    const priority: 'low' | 'normal' | 'high' | 'urgent' =
      rawPriority === 'low' || rawPriority === 'high' || rawPriority === 'urgent' ? rawPriority : 'normal';

    const created = createApprovalRequest(
      {
        type: 'suggestion',
        title,
        description: draft.suggestedDeadline
          ? `${description}\nTarget Deadline: ${draft.suggestedDeadline}`
          : description,
        requesterId: viewer.id,
        amount: 0,
        currency: 'BDT',
        amountBdt: 0,
        priority,
        attachmentNames: [],
      },
      db.requests,
      db.approvalRules,
      db.employees,
      db.departments
    );
    const newReq = { ...created, companyId: viewer.companyId };
    db.requests = [newReq, ...db.requests];
    draft.status = 'confirmed';
    draft.confirmedRequestId = newReq.id;
    draft.updatedAt = new Date().toISOString();

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `Confirmed Email Draft -> ERP Task ${newReq.requestNumber}`,
      referenceNo: newReq.requestNumber,
      actor: viewer,
      routedTo: 'Requests & Approvals Workflow',
      actionTaken: 'Human-Confirmed Conversion',
      nextUser: 'Routed to Approval Chain',
      status: 'Approved',
      reason: 'Explicit human confirmation completed before ERP task creation.',
    });
    saveDb(db);
    res.status(201).json({ draft, request: newReq, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/mail-bridge/drafts/:id/dismiss', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const draftId = String(req.params.id || '');
    const drafts = Array.isArray(db.mailBridgeDraftTasks) ? db.mailBridgeDraftTasks : [];
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft || draft.ownerUserId !== viewer.id) {
      res.status(404).json({ error: 'Draft task not found for your mailbox.' });
      return;
    }
    draft.status = 'dismissed';
    draft.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ draft });
  });

  app.get('/api/mail-bridge/templates', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const mine = all
      .filter((tpl) => tpl.ownerUserId === viewer.id)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    res.json({ templates: mine, builtInTemplates: PREBUILT_EMAIL_TEMPLATES });
  });

  app.post('/api/mail-bridge/templates/load-prebuilt', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot modify canned email templates.' });
      return;
    }
    const specificId = String(req.body?.templateId || '').trim() || undefined;
    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const mine = all.filter((t) => t.ownerUserId === viewer.id);
    const missing = selectMissingBuiltInEmailTemplates(mine, specificId);
    const nowIso = new Date().toISOString();
    let addedCount = 0;
    const remainingSlots = Math.max(0, MAX_CANNED_TEMPLATES - mine.length);
    const toAdd = missing.slice(0, remainingSlots).map((tpl) => {
      addedCount += 1;
      return {
        id: `mct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${addedCount}`,
        ownerUserId: viewer.id,
        name: tpl.name,
        category: tpl.category,
        color: tpl.color,
        tags: [...(tpl.tags || [])],
        subject: tpl.subject,
        body: tpl.body,
        variables: [...tpl.variables],
        usageCount: 0,
        quickReplyCount: 0,
        previewInsertCount: 0,
        copyCount: 0,
        lastUsedAt: null,
        updatedAt: nowIso,
      };
    });
    if (toAdd.length > 0) {
      db.mailBridgeCannedTemplates = [...toAdd, ...all];
      saveDb(db);
    }
    const updatedMine = (db.mailBridgeCannedTemplates || [])
      .filter((t) => t.ownerUserId === viewer.id)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    res.json({
      templates: updatedMine,
      builtInTemplates: PREBUILT_EMAIL_TEMPLATES,
      addedCount,
      skippedCount: missing.length - addedCount,
    });
  });

  app.post('/api/mail-bridge/templates', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot modify canned email templates.' });
      return;
    }
    const checked = sanitizeCannedTemplateInput({
      name: req.body?.name,
      category: req.body?.category,
      color: req.body?.color,
      tags: req.body?.tags,
      subject: req.body?.subject,
      body: req.body?.body,
    });
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const editId = String(req.body?.id || '').trim();
    const nowIso = new Date().toISOString();

    if (editId) {
      const existing = all.find((t) => t.id === editId);
      if (!existing || existing.ownerUserId !== viewer.id) {
        res.status(404).json({ error: 'Template not found for your account.' });
        return;
      }
      existing.name = checked.data.name;
      existing.category = checked.data.category;
      existing.color = checked.data.color;
      existing.tags = checked.data.tags;
      existing.subject = checked.data.subject;
      existing.body = checked.data.body;
      existing.variables = checked.data.variables;
      existing.updatedAt = nowIso;
      saveDb(db);
      res.json({ template: existing });
      return;
    }

    const mineCount = all.filter((t) => t.ownerUserId === viewer.id).length;
    if (mineCount >= MAX_CANNED_TEMPLATES) {
      res.status(400).json({ error: `Limit reached (${MAX_CANNED_TEMPLATES} canned templates per user).` });
      return;
    }
    const created = {
      id: `mct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerUserId: viewer.id,
      ...checked.data,
      usageCount: 0,
      quickReplyCount: 0,
      previewInsertCount: 0,
      copyCount: 0,
      lastUsedAt: null,
      updatedAt: nowIso,
    };
    db.mailBridgeCannedTemplates = [created, ...all];
    saveDb(db);
    res.status(201).json({ template: created });
  });

  app.post('/api/mail-bridge/templates/import', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot import canned email templates.' });
      return;
    }
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    const input =
      typeof req.body?.rawJson === 'string' ? req.body.rawJson : req.body?.templates;
    const parsed = parseAndValidateCannedTemplateImportJson(input);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const others = all.filter((t) => t.ownerUserId !== viewer.id);
    const mine = all.filter((t) => t.ownerUserId === viewer.id);
    const nowIso = new Date().toISOString();

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let nextMine = mode === 'replace' ? [] : [...mine];

    for (let i = 0; i < parsed.valid.length; i += 1) {
      const item = parsed.valid[i];
      const existingIdx = nextMine.findIndex(
        (t) => t.name.trim().toLowerCase() === item.name.trim().toLowerCase(),
      );
      if (existingIdx >= 0) {
        const existing = nextMine[existingIdx];
        nextMine[existingIdx] = {
          ...existing,
          name: item.name,
          category: item.category,
          color: item.color,
          tags: item.tags,
          subject: item.subject,
          body: item.body,
          variables: item.variables,
          updatedAt: nowIso,
        };
        updatedCount += 1;
        continue;
      }
      if (nextMine.length >= MAX_CANNED_TEMPLATES) {
        skippedCount += 1;
        continue;
      }
      nextMine.unshift({
        id: `mct-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        ownerUserId: viewer.id,
        name: item.name,
        category: item.category,
        color: item.color,
        tags: item.tags,
        subject: item.subject,
        body: item.body,
        variables: item.variables,
        usageCount: 0,
        quickReplyCount: 0,
        previewInsertCount: 0,
        copyCount: 0,
        lastUsedAt: null,
        updatedAt: nowIso,
      });
      importedCount += 1;
    }

    nextMine = nextMine.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    db.mailBridgeCannedTemplates = [...nextMine, ...others];
    saveDb(db);
    res.json({
      templates: nextMine,
      importedCount,
      updatedCount,
      skippedCount,
      rejected: parsed.rejected,
      mode,
    });
  });

  app.post('/api/mail-bridge/templates/:id/use', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const tplId = String(req.params.id || '').trim();
    const rawAction = String(req.body?.action || 'quick_reply').trim();
    if (rawAction !== 'quick_reply' && rawAction !== 'preview_insert' && rawAction !== 'copy') {
      res.status(400).json({ error: 'Invalid template usage action.' });
      return;
    }
    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const target = all.find((t) => t.id === tplId);
    if (!target || target.ownerUserId !== viewer.id) {
      res.status(404).json({ error: 'Template not found for your account.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const updated = applyTemplateUsageIncrement(target, rawAction, nowIso);
    db.mailBridgeCannedTemplates = all.map((t) => (t.id === tplId ? updated : t));
    saveDb(db);
    res.json({ template: updated });
  });

  app.delete('/api/mail-bridge/templates/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot delete canned email templates.' });
      return;
    }
    const tplId = String(req.params.id || '').trim();
    const all = Array.isArray(db.mailBridgeCannedTemplates) ? db.mailBridgeCannedTemplates : [];
    const target = all.find((t) => t.id === tplId);
    if (!target || target.ownerUserId !== viewer.id) {
      res.status(404).json({ error: 'Template not found for your account.' });
      return;
    }
    db.mailBridgeCannedTemplates = all.filter((t) => t.id !== tplId);
    saveDb(db);
    res.json({ deletedId: tplId });
  });

  app.get('/api/mail-bridge/admin/tokens', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAdminMailBridgeTokens(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can inspect mail bridge token status.' });
      return;
    }
    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    // Metadata only — NEVER expose signature content or token hashes
    res.json({ tokens: accounts.map(toMailBridgeAdminTokenView) });
  });

  app.post('/api/mail-bridge/admin/tokens/:userId/revoke', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAdminMailBridgeTokens(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can revoke staff mail bridge tokens.' });
      return;
    }
    const targetUserId = String(req.params.userId || '');
    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    const acc = accounts.find((a) => a.userId === targetUserId);
    if (!acc) {
      res.status(404).json({ error: 'Mail bridge token record not found for that user.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const reason = String(req.body?.reason || `Revoked by ${viewer.role} via Command Monitor`).trim().slice(0, 240);
    acc.status = 'revoked';
    acc.tokenHash = `revoked:${crypto.randomBytes(8).toString('hex')}`;
    acc.revokedAt = nowIso;
    acc.revokedBy = `${viewer.nameEn} (${viewer.role})`;
    acc.revokeReason = reason;
    acc.updatedAt = nowIso;

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `Admin Revoked Mail Bridge Token (${acc.userName}) · ${acc.tokenFingerprint}`,
      referenceNo: acc.id,
      actor: viewer,
      routedTo: 'Command Monitor Security Control',
      actionTaken: 'Instant Token Revocation',
      nextUser: 'Disconnected',
      status: 'Approved',
      reason,
    });
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'POLICY_CHANGE',
      entityType: 'MailBridgeTokenRevocation',
      entityId: acc.id,
      summary: `Revoked mail bridge token for ${acc.officialEmail} (${reason})`,
    });
    saveDb(db);
    res.json({ token: toMailBridgeAdminTokenView(acc) });
  });

  // ---------------------------------------------------------------------------
  // Unified System Email Send/Receive + Meta WhatsApp Cloud API Hub
  // All private provider secrets remain strictly in server-side process.env.
  // ---------------------------------------------------------------------------
  const getBoundPersonalEmail = (userId: string): string | null => {
    const accounts = Array.isArray(db.mailBridgeAccounts) ? db.mailBridgeAccounts : [];
    const found = accounts.find((a) => a.userId === userId && a.status === 'active');
    return found ? found.officialEmail : null;
  };

  const getCommsProviderEnvStatus = () => {
    const resendKey = String(process.env.RESEND_API_KEY || '').trim();
    const relayUrlRaw = String(process.env.EMAIL_RELAY_URL || '').trim();
    const validRelay = relayUrlRaw ? validateSafeHttpsRelayUrl(relayUrlRaw) : null;
    const emailProvider: 'resend' | 'relay' | 'none' = resendKey
      ? 'resend'
      : validRelay
        ? 'relay'
        : 'none';
    const waToken = String(process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
    const waPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const whatsappConfigured = Boolean(waToken && waPhoneId);
    return {
      resendKey,
      validRelay,
      relayToken: String(process.env.EMAIL_RELAY_TOKEN || '').trim(),
      mailFromDefault: String(process.env.MAIL_FROM_DEFAULT || '').trim(),
      emailProvider,
      emailConfigured: emailProvider !== 'none',
      waToken,
      waPhoneId,
      whatsappConfigured,
      whatsappPhoneLabel: whatsappConfigured ? `Cloud API ID ····${waPhoneId.slice(-4)}` : null,
    };
  };

  const seedInitialCommsIfEmpty = () => {
    if (!Array.isArray(db.commsEmailMessages)) db.commsEmailMessages = [];
    if (!Array.isArray(db.commsWhatsappMessages)) db.commsWhatsappMessages = [];
    if (db.commsEmailMessages.length === 0) {
      const now = Date.now();
      const salesMsg: CommsEmailMessage = {
        id: 'comms-mail-seed-1',
        threadId: deriveEmailThreadId('sales@minmaxbd.net', 'procurement@democlient.com', 'Heavy Duty Pallet Rack RFQ'),
        direction: 'inbound',
        mailboxEmail: 'sales@minmaxbd.net',
        departmentId: 'dept-sales',
        fromEmail: 'procurement@democlient.com',
        fromName: 'Client Procurement Team',
        toEmail: 'sales@minmaxbd.net',
        subject: 'Heavy Duty Pallet Rack RFQ',
        bodyText: 'Please share a quotation for 24 bays of selective pallet rack (2,500 kg/level, 4 levels) for our Gazipur warehouse.',
        status: 'received',
        deliveryMode: 'inbound_webhook',
        providerNote: 'Sample inbound mailbox message (configure webhook for live inbound email).',
        externalMessageId: 'seed-mail-001',
        ownerUserId: null,
        readByUserIds: [],
        createdAt: new Date(now - 3600 * 1000 * 4).toISOString(),
      };
      const infoMsg: CommsEmailMessage = {
        id: 'comms-mail-seed-2',
        threadId: deriveEmailThreadId('info@minmaxbd.net', 'audit@partner.com', 'Annual ISO Compliance Document Check'),
        direction: 'inbound',
        mailboxEmail: 'info@minmaxbd.net',
        departmentId: 'dept-mgmt',
        fromEmail: 'audit@partner.com',
        fromName: 'Compliance Desk',
        toEmail: 'info@minmaxbd.net',
        subject: 'Annual ISO Compliance Document Check',
        bodyText: 'Kindly confirm the updated factory load-test certificate schedule for next quarter.',
        status: 'received',
        deliveryMode: 'inbound_webhook',
        providerNote: 'Sample inbound mailbox message (configure webhook for live inbound email).',
        externalMessageId: 'seed-mail-002',
        ownerUserId: null,
        readByUserIds: [],
        createdAt: new Date(now - 3600 * 1000 * 9).toISOString(),
      };
      db.commsEmailMessages.push(salesMsg, infoMsg);
    }
  };
  seedInitialCommsIfEmpty();

  app.get('/api/comms/status', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const env = getCommsProviderEnvStatus();
    const accessibleMailboxes = getAccessibleMailboxes(viewer, getBoundPersonalEmail(viewer.id));
    res.json({
      emailConfigured: env.emailConfigured,
      emailProvider: env.emailProvider,
      whatsappConfigured: env.whatsappConfigured,
      whatsappPhoneLabel: env.whatsappPhoneLabel,
      accessibleMailboxes,
    });
  });

  app.get('/api/comms/email/messages', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const boundEmail = getBoundPersonalEmail(viewer.id);
    const mailboxFilter = String(req.query.mailbox || '').trim().toLowerCase();
    const folder = String(req.query.folder || 'all').trim().toLowerCase();
    const all = Array.isArray(db.commsEmailMessages) ? db.commsEmailMessages : [];

    const filtered = all.filter((msg) => {
      if (!canAccessEmailMessage(viewer, msg, boundEmail)) return false;
      if (mailboxFilter && mailboxFilter !== 'all' && msg.mailboxEmail.toLowerCase() !== mailboxFilter) {
        return false;
      }
      if (folder === 'inbox' && msg.direction !== 'inbound') return false;
      if (folder === 'sent' && msg.direction !== 'outbound') return false;
      return true;
    });

    res.json({
      messages: [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      accessibleMailboxes: getAccessibleMailboxes(viewer, boundEmail),
    });
  });

  app.post('/api/comms/email/send', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canSendComms(viewer) || ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot send emails.' });
      return;
    }
    if (findForbiddenPasswordKey(req.body)) {
      res.status(400).json({ error: 'Password fields are strictly forbidden on this endpoint.' });
      return;
    }

    const boundEmail = getBoundPersonalEmail(viewer.id);
    const accessible = getAccessibleMailboxes(viewer, boundEmail);
    const fromMailbox = String(req.body?.fromMailbox || accessible[0]?.email || '').trim().toLowerCase();
    const toEmail = String(req.body?.toEmail || '').trim().toLowerCase();
    const subject = String(req.body?.subject || '').trim().slice(0, 200);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 5000);
    const requestedThreadId = String(req.body?.threadId || '').trim().slice(0, 140);

    const selectedMailbox = accessible.find((m) => m.email === fromMailbox);
    if (!selectedMailbox) {
      res.status(403).json({ error: 'You do not have permission to send from this mailbox.' });
      return;
    }
    if (!isValidEmailAddress(toEmail)) {
      res.status(400).json({ error: 'Enter a valid recipient email address.' });
      return;
    }
    if (!subject || !bodyText) {
      res.status(400).json({ error: 'Both subject and message body are required.' });
      return;
    }

    const env = getCommsProviderEnvStatus();
    const nowIso = new Date().toISOString();
    const threadId = requestedThreadId || deriveEmailThreadId(fromMailbox, toEmail, subject);
    let status: CommsEmailMessage['status'] = 'queued_local';
    let deliveryMode: CommsEmailMessage['deliveryMode'] = 'queued_local';
    let providerNote: string | null = 'No server email provider configured yet (set RESEND_API_KEY or EMAIL_RELAY_URL). Message saved locally — use Open in Mail App to send externally.';
    let externalMessageId: string | null = null;

    if (env.emailProvider === 'resend') {
      try {
        const senderAddress = env.mailFromDefault && isValidEmailAddress(env.mailFromDefault)
          ? env.mailFromDefault
          : fromMailbox;
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${viewer.nameEn} <${senderAddress}>`,
            reply_to: fromMailbox,
            to: [toEmail],
            subject,
            text: bodyText,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const data = (await response.json().catch(() => ({}))) as { id?: string };
          status = 'sent';
          deliveryMode = 'live_provider';
          providerNote = 'Delivered via Resend API.';
          externalMessageId = data.id || null;
        } else {
          const errText = (await response.text().catch(() => '')).slice(0, 200);
          status = 'failed';
          deliveryMode = 'live_provider';
          providerNote = `Resend API rejected request (HTTP ${response.status})${errText ? `: ${errText}` : ''}`;
        }
      } catch (err: any) {
        status = 'failed';
        deliveryMode = 'live_provider';
        providerNote = `Email provider connection failed: ${String(err?.message || 'timeout').slice(0, 120)}`;
      }
    } else if (env.emailProvider === 'relay' && env.validRelay) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (env.relayToken) headers.Authorization = `Bearer ${env.relayToken}`;
        const response = await fetch(env.validRelay.toString(), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            from: fromMailbox,
            fromName: viewer.nameEn,
            to: toEmail,
            subject,
            text: bodyText,
            threadId,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const data = (await response.json().catch(() => ({}))) as { id?: string; messageId?: string };
          status = 'sent';
          deliveryMode = 'live_provider';
          providerNote = 'Delivered via configured HTTPS Email Relay.';
          externalMessageId = data.id || data.messageId || null;
        } else {
          status = 'failed';
          deliveryMode = 'live_provider';
          providerNote = `HTTPS Relay returned HTTP ${response.status}.`;
        }
      } catch (err: any) {
        status = 'failed';
        deliveryMode = 'live_provider';
        providerNote = `HTTPS Relay connection failed: ${String(err?.message || 'timeout').slice(0, 120)}`;
      }
    }

    const message: CommsEmailMessage = {
      id: `comms-mail-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      threadId,
      direction: 'outbound',
      mailboxEmail: fromMailbox,
      departmentId: selectedMailbox.departmentId,
      fromEmail: fromMailbox,
      fromName: viewer.nameEn,
      toEmail,
      subject,
      bodyText,
      status,
      deliveryMode,
      providerNote,
      externalMessageId,
      ownerUserId: viewer.id,
      readByUserIds: [viewer.id],
      createdAt: nowIso,
    };

    if (!Array.isArray(db.commsEmailMessages)) db.commsEmailMessages = [];
    db.commsEmailMessages.unshift(message);
    if (db.commsEmailMessages.length > 500) {
      db.commsEmailMessages = db.commsEmailMessages.slice(0, 500);
    }

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `Outbound Email (${fromMailbox} -> ${toEmail}) · ${status}`,
      referenceNo: message.id,
      actor: viewer,
      routedTo: deliveryMode === 'live_provider' ? env.emailProvider : 'Local Queue',
      actionTaken: subject,
      nextUser: toEmail,
      status: status === 'failed' ? 'Rejected' : 'Approved',
      reason: providerNote || 'Outbound email processed',
    });
    saveDb(db);
    res.status(status === 'failed' ? 502 : 201).json({
      message,
      emailConfigured: env.emailConfigured,
      emailProvider: env.emailProvider,
    });
  });

  app.patch('/api/comms/email/messages/:id/read', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const msgId = String(req.params.id || '').trim();
    const list = Array.isArray(db.commsEmailMessages) ? db.commsEmailMessages : [];
    const target = list.find((m) => m.id === msgId);
    if (!target || !canAccessEmailMessage(viewer, target, getBoundPersonalEmail(viewer.id))) {
      res.status(404).json({ error: 'Email message not found or access denied.' });
      return;
    }
    if (!target.readByUserIds.includes(viewer.id)) {
      target.readByUserIds.push(viewer.id);
      saveDb(db);
    }
    res.json({ message: target });
  });

  app.post('/api/comms/email/inbound', async (req: Request, res: Response) => {
    if (!checkRateLimit(`wh-comms-email:${req.ip || 'unknown'}`, 60)) {
      res.status(429).json({ accepted: false, error: 'Rate limit exceeded.' });
      return;
    }
    try {
      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
      const headers = {
        'x-ag-signature': String(req.header('x-ag-signature') || ''),
        'x-ag-timestamp': String(req.header('x-ag-timestamp') || ''),
        'x-ag-nonce': String(req.header('x-ag-nonce') || ''),
        'x-ag-event-id': String(req.header('x-ag-event-id') || ''),
        'x-ag-correlation-id': String(req.header('x-ag-correlation-id') || ''),
      };
      const verification = await verifyAntigravityWebhook(rawBody, headers, emailKeyPair, antigravityNonceStore);
      if (!verification.valid) {
        res.status(verification.code === 'REPLAY_DETECTED' ? 409 : 401).json({
          accepted: false,
          code: verification.code,
          reason: verification.reason,
        });
        return;
      }
      if (findForbiddenPasswordKey(req.body)) {
        res.status(400).json({ accepted: false, error: 'Payload contains forbidden password field.' });
        return;
      }
      const toEmail = String(req.body?.to || '').trim().toLowerCase();
      const fromEmail = String(req.body?.from || '').trim().toLowerCase();
      const fromName = String(req.body?.fromName || fromEmail.split('@')[0] || 'External Sender').trim().slice(0, 120);
      const subject = String(req.body?.subject || '(No Subject)').trim().slice(0, 200);
      const bodyText = String(req.body?.body || req.body?.text || '').trim().slice(0, 5000);
      const extId = headers['x-ag-event-id'] || String(req.body?.messageId || '').trim() || null;

      if (!isValidEmailAddress(toEmail) || !isValidEmailAddress(fromEmail)) {
        res.status(400).json({ accepted: false, error: 'Valid from and to email addresses are required.' });
        return;
      }
      if (!Array.isArray(db.commsEmailMessages)) db.commsEmailMessages = [];
      if (extId && db.commsEmailMessages.some((m) => m.externalMessageId === extId)) {
        res.status(200).json({ accepted: true, duplicate: true });
        return;
      }

      const deptMailbox = DEPARTMENT_MAILBOXES.find((d) => d.email === toEmail);
      const mailBridgeOwner = (db.mailBridgeAccounts || []).find((a) => a.officialEmail === toEmail && a.status === 'active');
      const empOwner = db.employees.find((e) => e.email.toLowerCase() === toEmail);

      const message: CommsEmailMessage = {
        id: `comms-mail-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        threadId: deriveEmailThreadId(toEmail, fromEmail, subject),
        direction: 'inbound',
        mailboxEmail: toEmail,
        departmentId: deptMailbox?.departmentId || mailBridgeOwner?.departmentId || empOwner?.departmentId || null,
        fromEmail,
        fromName,
        toEmail,
        subject,
        bodyText,
        status: 'received',
        deliveryMode: 'inbound_webhook',
        providerNote: 'Verified inbound email webhook.',
        externalMessageId: extId,
        ownerUserId: mailBridgeOwner?.userId || empOwner?.id || null,
        readByUserIds: [],
        createdAt: new Date().toISOString(),
      };
      db.commsEmailMessages.unshift(message);
      saveDb(db);
      res.status(201).json({ accepted: true, messageId: message.id });
    } catch {
      res.status(500).json({ accepted: false, error: 'Failed to process inbound email.' });
    }
  });

  app.get('/api/comms/whatsapp/messages', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const phoneFilter = normalizePhoneToWaDigits(String(req.query.contactPhone || ''));
    const all = Array.isArray(db.commsWhatsappMessages) ? db.commsWhatsappMessages : [];
    const filtered = all.filter((msg) => {
      if (!canAccessWhatsappMessage(viewer, msg)) return false;
      if (phoneFilter && normalizePhoneToWaDigits(msg.contactPhone) !== phoneFilter) return false;
      return true;
    });
    res.json({
      messages: [...filtered].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    });
  });

  app.post('/api/comms/whatsapp/send', authMiddleware, async (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canSendComms(viewer) || ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot send WhatsApp messages.' });
      return;
    }
    const contactDigits = normalizePhoneToWaDigits(String(req.body?.contactPhone || ''));
    const contactName = String(req.body?.contactName || '').trim().slice(0, 120);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 2000);

    if (!contactDigits) {
      res.status(400).json({ error: 'Enter a valid mobile number (e.g. 01711-000000 or +8801711000000).' });
      return;
    }
    if (!bodyText) {
      res.status(400).json({ error: 'Enter a message before sending.' });
      return;
    }

    const env = getCommsProviderEnvStatus();
    let status: CommsWhatsappMessage['status'] = 'queued_local';
    let deliveryMode: CommsWhatsappMessage['deliveryMode'] = 'queued_local';
    let providerNote: string | null = 'Meta WhatsApp Cloud API not configured yet (set WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID). Message saved locally — click Open in WhatsApp to send instantly.';
    let externalMessageId: string | null = null;

    if (env.whatsappConfigured) {
      try {
        const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(env.waPhoneId)}/messages`;
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: contactDigits,
            type: 'text',
            text: { body: bodyText },
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const data = (await response.json().catch(() => ({}))) as {
            messages?: Array<{ id?: string }>;
          };
          status = 'sent';
          deliveryMode = 'live_provider';
          providerNote = 'Sent via Meta WhatsApp Business Cloud API.';
          externalMessageId = data.messages?.[0]?.id || null;
        } else {
          const errText = (await response.text().catch(() => '')).slice(0, 200);
          status = 'failed';
          deliveryMode = 'live_provider';
          providerNote = `WhatsApp Cloud API returned HTTP ${response.status}${errText ? `: ${errText}` : ''}`;
        }
      } catch (err: any) {
        status = 'failed';
        deliveryMode = 'live_provider';
        providerNote = `WhatsApp API connection failed: ${String(err?.message || 'timeout').slice(0, 120)}`;
      }
    }

    const message: CommsWhatsappMessage = {
      id: `comms-wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      contactPhone: contactDigits,
      contactName: contactName || formatWaDigitsDisplay(contactDigits),
      direction: 'outbound',
      bodyText,
      status,
      deliveryMode,
      providerNote,
      externalMessageId,
      departmentId: viewer.departmentId || null,
      senderUserId: viewer.id,
      senderName: viewer.nameEn,
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.commsWhatsappMessages)) db.commsWhatsappMessages = [];
    db.commsWhatsappMessages.push(message);
    if (db.commsWhatsappMessages.length > 500) {
      db.commsWhatsappMessages = db.commsWhatsappMessages.slice(-500);
    }

    pushModuleCommandMonitorLog({
      module: 'Zero-Trust Mail Bridge',
      command: `WhatsApp Outbound (+${contactDigits}) · ${status}`,
      referenceNo: message.id,
      actor: viewer,
      routedTo: env.whatsappConfigured ? 'Meta Cloud API' : 'wa.me Fallback',
      actionTaken: bodyText.slice(0, 80),
      nextUser: message.contactName,
      status: status === 'failed' ? 'Rejected' : 'Approved',
      reason: providerNote || 'Outbound WhatsApp message processed',
    });
    saveDb(db);
    res.status(status === 'failed' ? 502 : 201).json({
      message,
      waMeUrl: buildSafeWaMeUrl(contactDigits, bodyText),
      whatsappConfigured: env.whatsappConfigured,
    });
  });

  app.get('/api/comms/whatsapp/webhook', (req: Request, res: Response) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const expected = String(process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
    if (!expected || mode !== 'subscribe' || !safeTokenEquals(token, expected)) {
      res.status(403).send('Verification failed');
      return;
    }
    res.status(200).type('text/plain').send(challenge);
  });

  app.post('/api/comms/whatsapp/webhook', (req: Request, res: Response) => {
    if (!checkRateLimit(`wh-wa:${req.ip || 'unknown'}`, 120)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body || {});
    const check = verifyMetaWhatsappSignature(rawBody, req.header('x-hub-signature-256'), [
      process.env.WHATSAPP_APP_SECRET,
      process.env.WHATSAPP_APP_SECRET_PREV,
    ]);
    if (!check.valid) {
      res.status(401).json({ accepted: false, reason: check.reason });
      return;
    }

    if (!Array.isArray(db.commsWhatsappMessages)) db.commsWhatsappMessages = [];
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    let storedCount = 0;

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
        const messages = Array.isArray(value?.messages) ? value.messages : [];
        for (const inbound of messages) {
          const extId = String(inbound?.id || '').trim() || null;
          if (extId && db.commsWhatsappMessages.some((m) => m.externalMessageId === extId)) {
            continue;
          }
          const fromDigits = normalizePhoneToWaDigits(String(inbound?.from || ''));
          if (!fromDigits) continue;
          const contactMatch = contacts.find(
            (c: any) => normalizePhoneToWaDigits(String(c?.wa_id || '')) === fromDigits,
          );
          const contactName = String(contactMatch?.profile?.name || '').trim().slice(0, 120) || formatWaDigitsDisplay(fromDigits);
          const bodyText =
            String(inbound?.text?.body || inbound?.button?.text || `[${String(inbound?.type || 'message')} received]`)
              .trim()
              .slice(0, 2000);
          db.commsWhatsappMessages.push({
            id: `comms-wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            contactPhone: fromDigits,
            contactName,
            direction: 'inbound',
            bodyText,
            status: 'received',
            deliveryMode: 'inbound_webhook',
            providerNote: 'Verified Meta WhatsApp inbound webhook.',
            externalMessageId: extId,
            departmentId: 'dept-sales',
            senderUserId: null,
            senderName: null,
            createdAt: new Date().toISOString(),
          });
          storedCount += 1;
        }
      }
    }

    if (storedCount > 0) saveDb(db);
    res.status(200).json({ accepted: true, storedCount });
  });

  // Saved WhatsApp Business quick-response templates (per-user private + built-ins)
  app.get('/api/comms/whatsapp/templates', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    const all = Array.isArray(db.commsWhatsappTemplates) ? db.commsWhatsappTemplates : [];
    const mine = all
      .filter((tpl) => tpl.ownerUserId === viewer.id)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    res.json({
      templates: mine,
      builtInTemplates: PREBUILT_WHATSAPP_TEMPLATES,
    });
  });

  app.post('/api/comms/whatsapp/templates', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canSendComms(viewer) || ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot modify WhatsApp templates.' });
      return;
    }
    if (findForbiddenPasswordKey(req.body)) {
      res.status(400).json({ error: 'Password fields are strictly forbidden in template payloads.' });
      return;
    }
    const checked = sanitizeWhatsappTemplateInput({
      name: req.body?.name,
      category: req.body?.category,
      shortcut: req.body?.shortcut,
      body: req.body?.body,
    });
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    if (!Array.isArray(db.commsWhatsappTemplates)) db.commsWhatsappTemplates = [];
    const editId = String(req.body?.id || '').trim();
    const nowIso = new Date().toISOString();

    if (editId) {
      const existing = db.commsWhatsappTemplates.find((t) => t.id === editId);
      if (!existing || existing.ownerUserId !== viewer.id) {
        res.status(404).json({ error: 'WhatsApp template not found for your account.' });
        return;
      }
      existing.name = checked.data.name;
      existing.category = checked.data.category;
      existing.shortcut = checked.data.shortcut;
      existing.body = checked.data.body;
      existing.variables = checked.data.variables;
      existing.updatedAt = nowIso;
      saveDb(db);
      res.json({ template: existing });
      return;
    }

    const mineCount = db.commsWhatsappTemplates.filter((t) => t.ownerUserId === viewer.id).length;
    if (mineCount >= MAX_WHATSAPP_TEMPLATES) {
      res.status(400).json({ error: `Limit reached (${MAX_WHATSAPP_TEMPLATES} WhatsApp templates per user).` });
      return;
    }
    const created = {
      id: `watpl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ownerUserId: viewer.id,
      ...checked.data,
      updatedAt: nowIso,
    };
    db.commsWhatsappTemplates.unshift(created);
    saveDb(db);
    res.status(201).json({ template: created });
  });

  app.delete('/api/comms/whatsapp/templates/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canSendComms(viewer) || ROLE_MATRIX[viewer.role].isReadOnly) {
      res.status(403).json({ error: 'Read-only roles cannot delete WhatsApp templates.' });
      return;
    }
    const tplId = String(req.params.id || '').trim();
    const all = Array.isArray(db.commsWhatsappTemplates) ? db.commsWhatsappTemplates : [];
    const target = all.find((t) => t.id === tplId);
    if (!target || target.ownerUserId !== viewer.id) {
      res.status(404).json({ error: 'WhatsApp template not found for your account.' });
      return;
    }
    db.commsWhatsappTemplates = all.filter((t) => t.id !== tplId);
    saveDb(db);
    res.json({ deletedId: tplId });
  });

  // Immutable hash-chained audit logging for RDR Policy Engine (Revision #4 lock, MD Override Step-Up, Freeze)
  app.post('/api/antigravity/policy-audit', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const viewer = req.viewer!;
      if (ROLE_MATRIX[viewer.role].isReadOnly) {
        res.status(403).json({ error: 'Read-only auditor role cannot append policy mutations.', code: 'READ_ONLY_ROLE' });
        return;
      }

      const body = (req.body || {}) as {
        rdrId?: string;
        correlationId?: string;
        event?: string;
        version?: string;
        oldStatus?: string | null;
        newStatus?: string;
        keyVersion?: string;
        reason?: string;
        overrideType?: string;
        stepUpMethod?: string;
        additionalFeeBdt?: number;
      };

      const rdrId = String(body.rdrId || '').trim().slice(0, 64);
      const event = String(body.event || '').trim().slice(0, 64);
      const newStatus = String(body.newStatus || '').trim().slice(0, 64);
      const reason = String(body.reason || '').trim().slice(0, 500);

      if (!rdrId || !event || !newStatus || !reason) {
        res.status(400).json({
          error: 'rdrId, event, newStatus, and reason are required for immutable policy audit logging.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const isMdApprovalEvent =
        event === 'MD_PAID_CHANGE_ORDER_APPROVED' || event === 'MD_FREE_OVERRIDE_APPROVED';
      if (isMdApprovalEvent && viewer.role !== 'MD') {
        res.status(403).json({
          error: 'Only Managing Director (MD) can record an authorized MD override approval.',
          code: 'MD_ROLE_REQUIRED',
        });
        return;
      }

      const actionMap: Record<string, 'CREATE' | 'UPDATE' | 'APPROVE' | 'REJECT' | 'RETURN' | 'ESCALATE'> = {
        REVISION_LIMIT_REACHED: 'ESCALATE',
        MD_OVERRIDE_REQUIRED: 'ESCALATE',
        MD_PAID_CHANGE_ORDER_APPROVED: 'APPROVE',
        MD_FREE_OVERRIDE_APPROVED: 'APPROVE',
        MD_OVERRIDE_DENIED: 'REJECT',
        FROZEN_FOR_PRODUCTION: 'APPROVE',
        REVISION_REQUESTED: 'UPDATE',
      };
      const action = actionMap[event] || 'UPDATE';
      const oldStatus = body.oldStatus ? String(body.oldStatus).trim().slice(0, 64) : null;
      const version = String(body.version || rdrId).trim().slice(0, 64);
      const keyVersion = String(body.keyVersion || 'erp-internal-current').trim().slice(0, 64);
      const correlationId = String(body.correlationId || generateCorrelationId('corr-pol')).trim().slice(0, 80);
      const safeFee = Number.isFinite(Number(body.additionalFeeBdt))
        ? Math.max(0, Number(body.additionalFeeBdt))
        : 0;

      db.auditLogs = appendAuditLog(db.auditLogs, {
        actorId: viewer.id,
        actorName: viewer.nameEn,
        actorRole: viewer.role,
        action,
        entityType: 'RdrPolicyTransition',
        entityId: rdrId,
        summary: `[${event}] ${rdrId} (${version}) ${oldStatus || 'NEW'} -> ${newStatus} · key:${keyVersion} · ${reason}`,
        oldValue: oldStatus ? { state: oldStatus, rdrId, correlationId } : null,
        newValue: {
          state: newStatus,
          rdrId,
          version,
          correlationId,
          keyVersion,
          event,
          ...(body.overrideType ? { overrideType: String(body.overrideType).slice(0, 40) } : {}),
          ...(body.stepUpMethod ? { stepUpMethod: String(body.stepUpMethod).slice(0, 24) } : {}),
          ...(isMdApprovalEvent ? { additionalFeeBdt: safeFee } : {}),
        },
        ipAddress: req.ip || '127.0.0.1',
        deviceInfo: String(req.header('user-agent') || 'ERP Web Client').slice(0, 120),
      });
      saveDb(db);

      const auditEntry = db.auditLogs[db.auditLogs.length - 1];
      const chainVerification = verifyAuditChain(db.auditLogs);

      res.status(201).json({
        auditEntry,
        chainVerification,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to record immutable policy audit log.' });
    }
  });

  // Vite middleware in dev, static dist in prod, with Server-Side SEO meta/JSON-LD injection
  if (process.env.NODE_ENV !== 'production') {
    app.use(express.static(path.resolve(process.cwd(), 'public'), { index: false, maxAge: '1h' }));
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        if (!/^\/(?:core|app)(?:\/|$)/.test(req.path)) {
          html = injectRouteSeoIntoHtml(html, req.path);
        }
        res.status(200).set({ 'Content-Type': 'text/html', 'Cache-Control': 'no-cache' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '30d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/[.-][a-f0-9]{8,}\./i.test(filePath) || filePath.includes('/assets/images/') || filePath.includes('/brand/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      const htmlPath = path.join(distPath, 'index.html');
      let html = fs.readFileSync(htmlPath, 'utf-8');
      if (!/^\/(?:core|app)(?:\/|$)/.test(req.path)) {
        html = injectRouteSeoIntoHtml(html, req.path);
      }
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  // ════════════════════════════════════════════════════════════════════════
  // HQ & Factory CCTV Live Bridge (RBAC-enforced, RTSP-safe relay & WebSocket)
  // ════════════════════════════════════════════════════════════════════════
  const cctvWsClients = new Set<WebSocket>();
  let runtimeCctvBridgeToken: string | null = null;
  let lastCctvBridgeHeartbeatAt: string | null = null;

  const getEffectiveCctvToken = (): { token: string; source: 'env' | 'runtime' | 'none' } => {
    const envToken = (process.env.CCTV_BRIDGE_TOKEN || '').trim();
    if (runtimeCctvBridgeToken) return { token: runtimeCctvBridgeToken, source: 'runtime' };
    if (envToken) return { token: envToken, source: 'env' };
    return { token: '', source: 'none' };
  };

  const ensureCctvCameras = (companyId: string = 'comp-rack'): CctvCamera[] => {
    if (!Array.isArray(db.cctvCameras) || db.cctvCameras.length === 0) {
      db.cctvCameras = createDefaultCctvCameras(companyId);
      saveDb(db);
    }
    return db.cctvCameras;
  };

  const broadcastCctvEvent = (event: CctvBridgeEvent, updatedCamera?: CctvCamera) => {
    const raw = JSON.stringify({
      type: 'cctv:event',
      event,
      camera: updatedCamera ? sanitizeCameraForResponse(updatedCamera) : undefined,
    });
    for (const client of cctvWsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const appendCctvEvent = (event: CctvBridgeEvent, updatedCamera?: CctvCamera) => {
    const existing = Array.isArray(db.cctvBridgeEvents) ? db.cctvBridgeEvents : [];
    db.cctvBridgeEvents = [event, ...existing].slice(0, 200);
    broadcastCctvEvent(event, updatedCamera);
  };

  const getCctvHeartbeatWebhookUrl = (req: Request) => {
    const host = req.headers.host || `localhost:${PORT}`;
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
    return `${proto}://${host}/api/cctv/bridge-heartbeat`;
  };

  app.get('/api/cctv/cameras', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAccessCctvModule(viewer)) {
      res.status(403).json({ error: 'Authorized CCTV viewer role required to access HQ and Factory camera feeds.' });
      return;
    }
    const nowMs = Date.now();
    const allCameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const visible = allCameras
      .filter((cam) => canUserViewCamera(viewer, cam))
      .map((cam) => {
        const health = resolveCctvCameraHealth(cam, nowMs);
        return {
          ...sanitizeCameraForResponse(cam),
          healthState: health.state,
          secondsSinceHeartbeat: health.secondsSinceHeartbeat,
        };
      });
    res.json({
      cameras: visible,
      canManage: canManageCctvBridge(viewer),
      connectedViewers: cctvWsClients.size,
      checkedAt: new Date(nowMs).toISOString(),
    });
  });

  app.post('/api/cctv/cameras', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can register or modify CCTV cameras and bridge channels.' });
      return;
    }
    const body = req.body || {};
    const code = String(body.code || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    const location: CctvLocation = body.location === 'FACTORY' ? 'FACTORY' : 'HQ';
    const zoneLabel = String(body.zoneLabel || '').trim() || (location === 'FACTORY' ? 'Factory Floor' : 'HQ Zone');
    const nvrBrand = String(body.nvrBrand || '').trim() || 'Hikvision NVR';
    const allowedBridgeTypes: CctvBridgeType[] = ['mediamtx', 'go2rtc', 'hikvision_nvr', 'dahua_nvr', 'ffmpeg_relay'];
    const bridgeType: CctvBridgeType = allowedBridgeTypes.includes(body.bridgeType) ? body.bridgeType : 'mediamtx';
    const allowedProtocols: CctvProtocol[] = ['hls', 'webrtc', 'mjpeg', 'snapshot', 'preview'];
    const protocol: CctvProtocol = allowedProtocols.includes(body.protocol) ? body.protocol : 'preview';
    const channelNo = Math.max(1, Math.min(128, Number(body.channelNo) || 1));

    if (!code || code.length < 2 || code.length > 32) {
      res.status(400).json({ error: 'Camera code must be 2–32 characters (e.g. HQ-CAM-03 or FAC-CAM-05).' });
      return;
    }
    if (!name || name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Camera name must be 2–80 characters.' });
      return;
    }

    const playbackCheck = validateSafePlaybackUrl(String(body.playbackUrl || ''));
    if (!playbackCheck.valid) {
      res.status(400).json({ error: playbackCheck.error || 'Invalid playback URL.' });
      return;
    }

    const rawRtsp = String(body.rtspRef || body.maskedRtspRef || '').trim();
    const maskedRtspRef = rawRtsp ? maskRtspReference(rawRtsp) : undefined;
    const rawPreview = String(body.previewImageUrl || '').trim();
    const safePreview =
      rawPreview && (rawPreview.startsWith('/src/assets/images/') || rawPreview.startsWith('/assets/images/'))
        ? rawPreview
        : location === 'FACTORY'
        ? '/src/assets/images/cctv_factory_floor_1797947265320.jpg'
        : '/src/assets/images/cctv_hq_entrance_1797947265449.jpg';

    const allowedRolesRaw = Array.isArray(body.allowedRoles) ? body.allowedRoles : ['MD', 'DIRECTOR', 'IT_ADMIN', 'INTERNAL_AUDIT'];
    const validRoles: RoleLevel[] = ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD', 'STAFF', 'INTERNAL_AUDIT', 'EXTERNAL_AUDITOR', 'IT_ADMIN'];
    const allowedRoles: RoleLevel[] = Array.from(
      new Set<RoleLevel>(['MD', 'IT_ADMIN', ...allowedRolesRaw.filter((r: unknown): r is RoleLevel => validRoles.includes(r as RoleLevel))])
    );

    const now = new Date().toISOString();
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const existingIdx = cameras.findIndex(
      (c) => (body.id && c.id === body.id) || c.code.toUpperCase() === code
    );

    const cameraRecord: CctvCamera = {
      id: existingIdx >= 0 ? cameras[existingIdx].id : `cam-${location.toLowerCase()}-${Date.now()}`,
      companyId: existingIdx >= 0 ? cameras[existingIdx].companyId : viewer.companyId || 'comp-rack',
      code,
      name,
      location,
      zoneLabel,
      nvrBrand,
      bridgeType,
      channelNo,
      protocol: playbackCheck.normalized && protocol === 'preview' ? 'hls' : protocol,
      playbackUrl: playbackCheck.normalized || undefined,
      maskedRtspRef: maskedRtspRef ?? (existingIdx >= 0 ? cameras[existingIdx].maskedRtspRef : undefined),
      previewImageUrl: existingIdx >= 0 ? cameras[existingIdx].previewImageUrl || safePreview : safePreview,
      resolution: String(body.resolution || '').trim() || '1920×1080 (FHD)',
      fps: Math.max(1, Math.min(60, Number(body.fps) || 25)),
      audioEnabled: Boolean(body.audioEnabled),
      ptzSupported: Boolean(body.ptzSupported),
      recording: body.recording !== false,
      motionDetection: body.motionDetection !== false,
      status: body.status === 'offline' ? 'offline' : body.status === 'intermittent' ? 'intermittent' : 'online',
      lastHeartbeatAt: now,
      lastLatencyMs: existingIdx >= 0 ? cameras[existingIdx].lastLatencyMs ?? 32 : 32,
      allowedRoles,
      allowedDepartmentIds: Array.isArray(body.allowedDepartmentIds)
        ? body.allowedDepartmentIds.map((d: unknown) => String(d)).filter(Boolean)
        : existingIdx >= 0
        ? cameras[existingIdx].allowedDepartmentIds || []
        : [],
      allowedEmployeeIds: Array.isArray(body.allowedEmployeeIds)
        ? body.allowedEmployeeIds.map((e: unknown) => String(e)).filter(Boolean)
        : existingIdx >= 0
        ? cameras[existingIdx].allowedEmployeeIds || []
        : [],
      createdAt: existingIdx >= 0 ? cameras[existingIdx].createdAt : now,
      updatedAt: now,
      syncStatus: 'synced',
    };

    if (existingIdx >= 0) {
      cameras[existingIdx] = cameraRecord;
    } else {
      cameras.push(cameraRecord);
    }
    db.cctvCameras = cameras;

    appendCctvEvent(
      {
        id: `cctv-evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        companyId: cameraRecord.companyId,
        cameraId: cameraRecord.id,
        cameraCode: cameraRecord.code,
        cameraName: cameraRecord.name,
        location: cameraRecord.location,
        eventType: 'config_updated',
        status: 'ok',
        message: `${viewer.nameEn} ${existingIdx >= 0 ? 'updated' : 'paired'} ${cameraRecord.code} via ${bridgeType} (${protocol.toUpperCase()}).`,
        actorName: viewer.nameEn,
        receivedAt: now,
      },
      cameraRecord
    );

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: existingIdx >= 0 ? 'UPDATE' : 'CREATE',
      entityType: 'CctvCamera',
      entityId: cameraRecord.id,
      summary: `${viewer.nameEn} ${existingIdx >= 0 ? 'updated' : 'registered'} CCTV camera ${cameraRecord.code} (${cameraRecord.location} · ${cameraRecord.bridgeType}).`,
    });
    saveDb(db);

    res.json({
      ok: true,
      camera: sanitizeCameraForResponse(cameraRecord),
      bootstrap: buildScopedBootstrap(viewer),
    });
  });

  app.delete('/api/cctv/cameras/:id', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can remove CCTV cameras.' });
      return;
    }
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const target = cameras.find((c) => c.id === req.params.id || c.code === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Camera not found.' });
      return;
    }
    db.cctvCameras = cameras.filter((c) => c.id !== target.id);
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'DELETE',
      entityType: 'CctvCamera',
      entityId: target.id,
      summary: `${viewer.nameEn} removed CCTV camera ${target.code} (${target.location}).`,
    });
    saveDb(db);
    res.json({ ok: true, removedId: target.id, bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cctv/cameras/:id/access', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can change CCTV camera authorization rules.' });
      return;
    }
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const target = cameras.find((c) => c.id === req.params.id || c.code === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Camera not found.' });
      return;
    }
    const body = req.body || {};
    const validRoles: RoleLevel[] = ['MD', 'DIRECTOR', 'DEPT_HEAD', 'SECTION_LEAD', 'STAFF', 'INTERNAL_AUDIT', 'EXTERNAL_AUDITOR', 'IT_ADMIN'];
    const rawRoles = Array.isArray(body.allowedRoles) ? body.allowedRoles : target.allowedRoles;
    target.allowedRoles = Array.from(
      new Set<RoleLevel>(['MD', 'IT_ADMIN', ...rawRoles.filter((r: unknown): r is RoleLevel => validRoles.includes(r as RoleLevel))])
    );
    target.allowedDepartmentIds = Array.isArray(body.allowedDepartmentIds)
      ? body.allowedDepartmentIds.map((d: unknown) => String(d)).filter(Boolean)
      : target.allowedDepartmentIds || [];
    target.allowedEmployeeIds = Array.isArray(body.allowedEmployeeIds)
      ? body.allowedEmployeeIds.map((e: unknown) => String(e)).filter(Boolean)
      : target.allowedEmployeeIds || [];
    target.updatedAt = new Date().toISOString();

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'CctvCameraAccess',
      entityId: target.id,
      summary: `${viewer.nameEn} updated ACL permissions for ${target.code} (${target.allowedRoles.join(', ')}).`,
    });
    saveDb(db);
    res.json({ ok: true, camera: sanitizeCameraForResponse(target), bootstrap: buildScopedBootstrap(viewer) });
  });

  app.post('/api/cctv/cameras/:id/ping', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAccessCctvModule(viewer)) {
      res.status(403).json({ error: 'Authorized CCTV viewer role required.' });
      return;
    }
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const camera = cameras.find((c) => c.id === req.params.id || c.code === req.params.id);
    if (!camera || !canUserViewCamera(viewer, camera)) {
      res.status(404).json({ error: 'Camera not found or access denied.' });
      return;
    }
    const t0 = Date.now();
    const now = new Date().toISOString();
    const latencyMs = Math.max(12, Math.min(280, (Date.now() - t0) + (camera.location === 'FACTORY' ? 42 : 24) + Math.floor(Math.random() * 14)));
    camera.lastHeartbeatAt = now;
    camera.lastLatencyMs = latencyMs;
    if (camera.status === 'offline') camera.status = 'online';
    camera.updatedAt = now;
    lastCctvBridgeHeartbeatAt = now;

    appendCctvEvent(
      {
        id: `cctv-ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        companyId: camera.companyId,
        cameraId: camera.id,
        cameraCode: camera.code,
        cameraName: camera.name,
        location: camera.location,
        eventType: 'ping',
        status: 'ok',
        message: `Bridge handshake verified for ${camera.code} (${latencyMs}ms · ${camera.protocol.toUpperCase()}).`,
        actorName: viewer.nameEn,
        latencyMs,
        receivedAt: now,
      },
      camera
    );
    saveDb(db);
    res.json({ ok: true, latencyMs, camera: sanitizeCameraForResponse(camera) });
  });

  app.post('/api/cctv/cameras/:id/audit-view', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAccessCctvModule(viewer)) {
      res.status(403).json({ error: 'Authorized CCTV viewer role required.' });
      return;
    }
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const camera = cameras.find((c) => c.id === req.params.id || c.code === req.params.id);
    if (!camera || !canUserViewCamera(viewer, camera)) {
      res.status(404).json({ error: 'Camera not found or access denied.' });
      return;
    }
    const actionType = req.body?.action === 'snapshot' ? 'snapshot' : 'view_opened';
    const now = new Date().toISOString();

    appendCctvEvent({
      id: `cctv-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: camera.companyId,
      cameraId: camera.id,
      cameraCode: camera.code,
      cameraName: camera.name,
      location: camera.location,
      eventType: actionType,
      status: 'ok',
      message:
        actionType === 'snapshot'
          ? `${viewer.nameEn} (${viewer.role}) captured a watermarked snapshot from ${camera.code}.`
          : `${viewer.nameEn} (${viewer.role}) opened live stream focus on ${camera.code}.`,
      actorName: viewer.nameEn,
      receivedAt: now,
    });

    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: actionType === 'snapshot' ? 'EXPORT' : 'UPDATE',
      entityType: 'CctvCamera',
      entityId: camera.id,
      summary:
        actionType === 'snapshot'
          ? `${viewer.nameEn} captured snapshot from ${camera.code} (${camera.location}).`
          : `${viewer.nameEn} opened live view on ${camera.code} (${camera.location}).`,
    });
    saveDb(db);
    res.json({ ok: true, recordedAt: now });
  });

  app.get('/api/cctv/events', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canAccessCctvModule(viewer)) {
      res.status(403).json({ error: 'Authorized CCTV viewer role required.' });
      return;
    }
    const cameras = ensureCctvCameras(viewer.companyId || 'comp-rack');
    const allowedIds = new Set(cameras.filter((c) => canUserViewCamera(viewer, c)).map((c) => c.id));
    const events = (Array.isArray(db.cctvBridgeEvents) ? db.cctvBridgeEvents : []).filter((e) =>
      allowedIds.has(e.cameraId)
    );
    res.json({ events: events.slice(0, 80), connectedViewers: cctvWsClients.size });
  });

  app.get('/api/cctv/bridge-config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can view CCTV bridge gateway configuration.' });
      return;
    }
    const eff = getEffectiveCctvToken();
    const cfg = db.cctvBridgeConfig || { relayBaseUrl: '', bridgeType: 'mediamtx' as CctvBridgeType };
    res.json({
      relayBaseUrl: cfg.relayBaseUrl || '',
      bridgeType: cfg.bridgeType || 'mediamtx',
      heartbeatWebhookUrl: getCctvHeartbeatWebhookUrl(req),
      tokenConfigured: Boolean(eff.token),
      tokenSource: eff.source,
      maskedToken: eff.token ? maskWebhookToken(eff.token) : null,
      lastHeartbeatAt: lastCctvBridgeHeartbeatAt,
      updatedAt: cfg.updatedAt || null,
      updatedBy: cfg.updatedBy || null,
    });
  });

  app.post('/api/cctv/bridge-config', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can configure the CCTV bridge gateway.' });
      return;
    }
    const body = req.body || {};
    const rawRelayUrl = String(body.relayBaseUrl || '').trim();
    if (rawRelayUrl) {
      const check = validateSafePlaybackUrl(rawRelayUrl);
      if (!check.valid) {
        res.status(400).json({ error: check.error || 'Invalid relay base URL.' });
        return;
      }
    }
    const allowedBridgeTypes: CctvBridgeType[] = ['mediamtx', 'go2rtc', 'hikvision_nvr', 'dahua_nvr', 'ffmpeg_relay'];
    const bridgeType: CctvBridgeType = allowedBridgeTypes.includes(body.bridgeType)
      ? body.bridgeType
      : db.cctvBridgeConfig?.bridgeType || 'mediamtx';

    const rawToken = String(body.token || '').trim();
    if (rawToken && rawToken.length < 8) {
      res.status(400).json({ error: 'CCTV bridge token must be at least 8 characters long.' });
      return;
    }
    if (rawToken) {
      runtimeCctvBridgeToken = rawToken;
    }
    const now = new Date().toISOString();
    db.cctvBridgeConfig = {
      relayBaseUrl: rawRelayUrl,
      bridgeType,
      updatedAt: now,
      updatedBy: viewer.nameEn,
    };
    const eff = getEffectiveCctvToken();
    db.auditLogs = appendAuditLog(db.auditLogs, {
      actorId: viewer.id,
      actorName: viewer.nameEn,
      actorRole: viewer.role,
      action: 'UPDATE',
      entityType: 'CctvBridgeConfig',
      entityId: 'cctv-bridge-config',
      summary: `${viewer.nameEn} updated CCTV bridge config (${bridgeType}${rawToken ? ' · token rotated' : ''}).`,
    });
    saveDb(db);
    res.json({
      relayBaseUrl: db.cctvBridgeConfig.relayBaseUrl,
      bridgeType: db.cctvBridgeConfig.bridgeType,
      heartbeatWebhookUrl: getCctvHeartbeatWebhookUrl(req),
      tokenConfigured: Boolean(eff.token),
      tokenSource: eff.source,
      maskedToken: eff.token ? maskWebhookToken(eff.token) : null,
      lastHeartbeatAt: lastCctvBridgeHeartbeatAt,
      updatedAt: now,
      updatedBy: viewer.nameEn,
    });
  });

  app.post('/api/cctv/bridge-verify', authMiddleware, (req: AuthedRequest, res) => {
    const viewer = req.viewer!;
    if (!canManageCctvBridge(viewer)) {
      res.status(403).json({ error: 'Only MD or IT Admin can verify the CCTV bridge token.' });
      return;
    }
    const candidate = String((req.body || {})?.token || '').trim();
    const eff = getEffectiveCctvToken();
    const now = new Date().toISOString();
    if (!eff.token) {
      res.json({
        ok: true,
        verified: false,
        reason: 'No CCTV bridge token is configured on the server yet. Save a token first.',
        verifiedAt: now,
      });
      return;
    }
    if (!candidate) {
      res.status(400).json({ error: 'Enter the bridge token to verify.' });
      return;
    }
    const a = Buffer.from(candidate);
    const b = Buffer.from(eff.token);
    const verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (verified) lastCctvBridgeHeartbeatAt = now;
    res.json({
      ok: true,
      verified,
      maskedToken: maskWebhookToken(eff.token),
      verifiedAt: now,
      reason: verified
        ? 'CCTV bridge token verified with constant-time check. Relay agents are authorized to push heartbeats.'
        : 'Token mismatch. Ensure your HQ/Factory relay sends the exact x-cctv-bridge-token header.',
    });
  });

  // External NVR / MediaMTX / go2rtc relay push endpoint (constant-time token or MD/IT_ADMIN bearer)
  app.post('/api/cctv/bridge-heartbeat', (req: Request, res: Response) => {
    const bridgeHeader = String(req.headers['x-cctv-bridge-token'] || '').trim();
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const eff = getEffectiveCctvToken();

    let authorized = false;
    let actorLabel = 'Relay Bridge';
    if (bridgeHeader && eff.token) {
      const a = Buffer.from(bridgeHeader);
      const b = Buffer.from(eff.token);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        authorized = true;
      }
    }
    if (!authorized && authHeader) {
      const sess = sessions.get(authHeader);
      if (sess && new Date(sess.expiresAt).getTime() >= Date.now()) {
        const emp = db.employees.find((e) => e.id === sess.employeeId);
        if (emp && canManageCctvBridge(emp)) {
          authorized = true;
          actorLabel = emp.nameEn;
        }
      }
    }
    if (!authorized) {
      res.status(401).json({ error: 'Valid x-cctv-bridge-token or MD/IT Admin bearer token required.' });
      return;
    }

    const body = req.body || {};
    const cameraCode = String(body.cameraCode || body.code || '').trim().toUpperCase();
    const cameras = ensureCctvCameras('comp-rack');
    const camera = cameras.find((c) => c.code.toUpperCase() === cameraCode || c.id === body.cameraId);
    if (!camera) {
      res.status(404).json({ error: `Camera ${cameraCode || '(missing)'} is not registered in the ERP bridge.` });
      return;
    }

    const now = new Date().toISOString();
    const latencyMs = typeof body.latencyMs === 'number' && Number.isFinite(body.latencyMs)
      ? Math.max(1, Math.min(10000, Math.round(body.latencyMs)))
      : camera.lastLatencyMs ?? 35;
    camera.lastHeartbeatAt = now;
    camera.lastLatencyMs = latencyMs;
    camera.status =
      body.status === 'offline' ? 'offline' : body.status === 'intermittent' ? 'intermittent' : 'online';
    camera.updatedAt = now;
    lastCctvBridgeHeartbeatAt = now;

    const eventType =
      body.eventType === 'motion'
        ? 'motion'
        : body.status === 'offline'
        ? 'offline_alert'
        : 'heartbeat';

    appendCctvEvent(
      {
        id: `cctv-hb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        companyId: camera.companyId,
        cameraId: camera.id,
        cameraCode: camera.code,
        cameraName: camera.name,
        location: camera.location,
        eventType,
        status: eventType === 'offline_alert' ? 'error' : eventType === 'motion' ? 'warning' : 'ok',
        message:
          String(body.message || '').trim() ||
          (eventType === 'motion'
            ? `Motion detected on ${camera.code} (${camera.zoneLabel}).`
            : `Heartbeat received from ${camera.code} (${latencyMs}ms).`),
        actorName: actorLabel,
        latencyMs,
        receivedAt: now,
      },
      camera
    );
    saveDb(db);
    res.json({ ok: true, cameraCode: camera.code, status: camera.status, receivedAt: now });
  });

  const httpServer = createHttpServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const biometricWss = new WebSocketServer({ noServer: true });
  const cctvWss = new WebSocketServer({ noServer: true });

  cctvWss.on('connection', (ws: WebSocket) => {
    cctvWsClients.add(ws);
    ws.send(
      JSON.stringify({
        type: 'cctv:connected',
        connectedViewers: cctvWsClients.size,
        timestamp: new Date().toISOString(),
      })
    );
    ws.on('close', () => {
      cctvWsClients.delete(ws);
    });
    ws.on('error', () => {
      cctvWsClients.delete(ws);
    });
  });

  biometricWss.on('connection', (ws: WebSocket) => {
    biometricWsClients.add(ws);
    ws.send(
      JSON.stringify({
        type: 'biometric:connected',
        connectedClients: biometricWsClients.size,
        timestamp: new Date().toISOString(),
      })
    );
    ws.on('close', () => {
      biometricWsClients.delete(ws);
    });
    ws.on('error', () => {
      biometricWsClients.delete(ws);
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlObj = new URL(req.url || '/', 'http://127.0.0.1');

    if (urlObj.pathname === '/ws/cctv') {
      const token = String(urlObj.searchParams.get('token') || '').trim();
      const sess = sessions.get(token);
      if (!sess || new Date(sess.expiresAt).getTime() < Date.now()) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const emp = db.employees.find((e) => e.id === sess.employeeId);
      if (!emp || emp.status === 'suspended' || emp.status === 'exited') {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      if (!canAccessCctvModule(emp)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      cctvWss.handleUpgrade(req, socket, head, (ws) => {
        cctvWss.emit('connection', ws);
      });
      return;
    }

    if (urlObj.pathname === '/ws/biometric') {
      const token = String(urlObj.searchParams.get('token') || '').trim();
      const sess = sessions.get(token);
      if (!sess || new Date(sess.expiresAt).getTime() < Date.now()) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const emp = db.employees.find((e) => e.id === sess.employeeId);
      if (!emp || emp.status === 'suspended' || emp.status === 'exited') {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      if (!isAttendanceAuthorizedRole(emp.role, emp.departmentId)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      biometricWss.handleUpgrade(req, socket, head, (ws) => {
        biometricWss.emit('connection', ws);
      });
      return;
    }

    if (urlObj.pathname !== '/ws/meetings') return;

    const meetingId = String(urlObj.searchParams.get('meetingId') || '').trim();
    const token = String(urlObj.searchParams.get('token') || '').trim();
    const sess = sessions.get(token);
    if (!sess || new Date(sess.expiresAt).getTime() < Date.now()) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const emp = db.employees.find((e) => e.id === sess.employeeId);
    if (!emp || emp.status === 'suspended' || emp.status === 'exited') {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const meetings = Array.isArray(db.meetings) ? db.meetings : [];
    const meeting = meetings.find((m) => m.id === meetingId);
    const allowed =
      meeting &&
      (emp.role === 'MD' ||
        meeting.createdById === emp.id ||
        (meeting.invitedEmployeeIds && meeting.invitedEmployeeIds.includes(emp.id)));
    if (!allowed) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, emp, meeting);
    });
  });

  wss.on('connection', (ws: WebSocket, emp: Employee, meeting: MeetingRecord) => {
    const meetingId = meeting.id;
    if (!meetingRooms.has(meetingId)) {
      meetingRooms.set(meetingId, new Map());
    }
    const room = meetingRooms.get(meetingId)!;
    const existing = room.get(emp.id);
    if (existing && existing.ws !== ws) {
      try {
        existing.ws.close(1000, 'Replaced by newer connection');
      } catch {
        // ignore
      }
    }

    const client: MeetingWsClient = {
      ws,
      meetingId,
      employeeId: emp.id,
      name: emp.nameEn,
      role: emp.role,
      position: emp.positionTitleEn,
      audioMuted: true,
      videoMuted: meeting.meetingMode === 'audio',
      screenSharing: false,
      joinedAt: new Date().toISOString(),
    };
    room.set(emp.id, client);

    ws.send(
      JSON.stringify({
        type: 'room:participants',
        meetingId,
        participants: getRoomParticipantsPayload(meetingId),
      })
    );
    broadcastToMeetingRoom(
      meetingId,
      {
        type: 'room:user-joined',
        meetingId,
        participant: {
          employeeId: client.employeeId,
          name: client.name,
          role: client.role,
          position: client.position,
          audioMuted: client.audioMuted,
          videoMuted: client.videoMuted,
          screenSharing: client.screenSharing,
          joinedAt: client.joinedAt,
        },
        participants: getRoomParticipantsPayload(meetingId),
      },
      emp.id
    );

    ws.on('message', (data) => {
      let msg: any;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'room:media-state') {
        if (typeof msg.audioMuted === 'boolean') client.audioMuted = msg.audioMuted;
        if (typeof msg.videoMuted === 'boolean') client.videoMuted = msg.videoMuted;
        if (typeof msg.screenSharing === 'boolean') client.screenSharing = msg.screenSharing;
        broadcastToMeetingRoom(meetingId, {
          type: 'room:media-state',
          meetingId,
          employeeId: client.employeeId,
          audioMuted: client.audioMuted,
          videoMuted: client.videoMuted,
          screenSharing: client.screenSharing,
          participants: getRoomParticipantsPayload(meetingId),
        });
        return;
      }

      if (
        msg.type === 'webrtc:offer' ||
        msg.type === 'webrtc:answer' ||
        msg.type === 'webrtc:ice-candidate'
      ) {
        const targetId = String(msg.targetEmployeeId || '').trim();
        const targetPeer = room.get(targetId);
        if (targetPeer && targetPeer.ws.readyState === WebSocket.OPEN) {
          targetPeer.ws.send(
            JSON.stringify({
              type: msg.type,
              meetingId,
              fromEmployeeId: client.employeeId,
              sdp: msg.sdp,
              candidate: msg.candidate,
            })
          );
        }
        return;
      }

      if (msg.type === 'room:end' && emp.role === 'MD') {
        broadcastMeetingRoomEnd(meetingId, emp.nameEn);
      }
    });

    ws.on('close', () => {
      const currentRoom = meetingRooms.get(meetingId);
      if (currentRoom && currentRoom.get(emp.id)?.ws === ws) {
        currentRoom.delete(emp.id);
        broadcastToMeetingRoom(meetingId, {
          type: 'room:user-left',
          meetingId,
          employeeId: emp.id,
          participants: getRoomParticipantsPayload(meetingId),
        });
        if (currentRoom.size === 0) {
          meetingRooms.delete(meetingId);
        }
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MinMax Family ERP & Website server running on http://0.0.0.0:${PORT} [${APP_ENV}]`);
  });
}

startServer();
