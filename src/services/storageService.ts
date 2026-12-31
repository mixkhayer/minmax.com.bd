import {
  Announcement,
  ApprovalRequest,
  ApprovalRule,
  AttendanceDecision,
  AttendancePolicyConfig,
  AttendanceRecord,
  AttendanceStatus,
  AuditLogEntry,
  BiometricDevice,
  BiometricLocation,
  BiometricMethod,
  BiometricSyncLogEntry,
  BlogArticle,
  BrandKitConfig,
  BrochureAsset,
  CareerAttachment,
  CareerFormConfig,
  CaseStudyItem,
  CctvBridgeConfigSummary,
  CctvBridgeEvent,
  CctvBridgeType,
  CctvCamera,
  CctvLocation,
  CctvProtocol,
  CertificateItem,
  ChatMessageRecord,
  ClientShowcaseRecord,
  CompanyEntity,
  CompanyProfileConfig,
  ComplaintSeverity,
  ComplaintStatus,
  CrmLead,
  CurrencyCode,
  CustomerComplaint,
  Department,
  Employee,
  ExchangeRate,
  ExplanationStatus,
  FaqEntry,
  FinanceAccount,
  FinanceEntry,
  GoodsReceiptNote,
  IndustrySectorItem,
  InterCompanyTransaction,
  JobApplicant,
  JobOpening,
  Language,
  ManufacturingStageItem,
  MarketBenchmarkRate,
  MeetingRecord,
  NewsUpdateItem,
  NotificationItem,
  PayrollPolicyComponent,
  ProcurementRfq,
  ProductCategoryNode,
  ProductItem,
  ProductionStage,
  ProductionWorkOrder,
  PublicSitePayload,
  PurchaseOrder,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  QrScanEvent,
  QualityInspectionRecord,
  QuoteTrackingRecord,
  PublicDesignReviewPayload,
  RfqAiMarketAdvice,
  VendorInvoiceRecord,
  VendorMaterialCategory,
  RackComponentCategory,
  RackComponentItem,
  RackDesignBomItem,
  RackDesignChecklistItem,
  RackDesignCosting,
  RackDesignJob,
  RackDesignMasterFile,
  RackDesignRevisionCategory,
  RackDesignSpecs,
  RackInventoryStatus,
  RequestType,
  RoleLevel,
  SiteSettings,
  StorageSolutionItem,
  SubDepartment,
  ThemeMode,
  UserLocationRecord,
  VendorReliabilityRecord,
} from '../core/types';
import { RoleCapabilities, SanitizedEmployee } from '../core/rbac';
import { AuditChainVerification } from '../core/auditTrail';
import {
  sanitizeReasonString,
  StructuredActionError,
  xhrPostJsonWithProgress,
} from '../lib/actionStatus';
import {
  validateUploadRecordCompanyBinding,
  verifyUploadedFileAuditRecord,
} from '../lib/uploadAuditValidation';

import { BlogWorkflowAction } from '../core/cmsWorkflow';
import type {
  GrowthDraftKind,
  GrowthDraftRecord,
  GrowthMicroTraining,
  GrowthMilestoneRecord,
  GrowthTransparencySnapshot,
  SignedGrowthMonthlyReport,
} from '../core/growthQueue';
import type {
  CannedEmailTemplate,
  CannedTemplateCategory,
  MailBridgeAccountPublicView,
  MailBridgeAdminTokenView,
  MailBridgeDraftTask,
  MailBridgeProvider,
  TemplateUsageAction,
} from '../core/mailBridge';

export interface GrowthOverviewPayload {
  optInEnabled: boolean;
  transparency: GrowthTransparencySnapshot;
  summary: {
    totalPoints: number;
    completedTasksPoints: number;
    sopTrainingPoints: number;
    approvedDraftPoints: number;
    completedTasksCount: number;
    sopTrainingCount: number;
    approvedDraftCount: number;
  };
  trainings: GrowthMicroTraining[];
  completedTrainingIds: string[];
  milestones: GrowthMilestoneRecord[];
  myDrafts: GrowthDraftRecord[];
  canReviewDrafts: boolean;
  reviewQueue: GrowthDraftRecord[];
}

export interface MailBridgeMePayload {
  account: MailBridgeAccountPublicView | null;
  draftTasks: MailBridgeDraftTask[];
  canAdminTokens: boolean;
}
import { logCommandFlow } from '../core/commandMonitor';
import { createOfflineReplayMutex } from '../core/offlineAuth';

const sharedOfflineReplayMutex = createOfflineReplayMutex();

export interface OrgNodeSummary {
  id: string;
  companyId: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  departmentId: string;
  subDepartmentId: string | null;
  positionTitleEn: string;
  positionTitleBn: string;
  role: RoleLevel;
  supervisorId: string | null;
  onLeave: boolean;
  delegateEmployeeId: string | null;
  status: Employee['status'];
  isVacant?: boolean;
  showOnWebsite?: boolean;
  photoDataUrl?: string | null;
  bioEn?: string;
  bioBn?: string;
  credentials?: string;
  leadershipOrder?: number;
}

export interface WebsiteHealthReport {
  staleProducts: number;
  missingProductImages: number;
  missingAltCount: number;
  expiringClientLogos: number;
  publishedClients: number;
  unverifiedCertificates: number;
  openComplaints?: number;
  publishedBrochures?: number;
  totalLeads: number;
  totalConversions: number;
  logoNeedsUploadNotice: boolean;
}

export interface ErpBootstrapPayload {
  viewer: SanitizedEmployee;
  roleCapabilities: RoleCapabilities;
  activeCompanyId: string;
  consolidatedMode: boolean;
  companies: CompanyEntity[];
  interCompanyTransactions: InterCompanyTransaction[];
  companyProfile: CompanyProfileConfig;
  brandKit: BrandKitConfig;
  siteSettings: SiteSettings;
  departments: Department[];
  subDepartments: SubDepartment[];
  employees: SanitizedEmployee[];
  orgNodes: OrgNodeSummary[];
  approvalRules: ApprovalRule[];
  requests: ApprovalRequest[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  announcements: Announcement[];
  exchangeRates: ExchangeRate[];
  productCategories: ProductCategoryNode[];
  products: ProductItem[];
  clients: ClientShowcaseRecord[];
  leads: CrmLead[];
  quoteTrackers: QuoteTrackingRecord[];
  caseStudies: CaseStudyItem[];
  certificates: CertificateItem[];
  blogArticles: BlogArticle[];
  newsUpdates?: NewsUpdateItem[];
  storageSolutions?: StorageSolutionItem[];
  industrySectors?: IndustrySectorItem[];
  manufacturingStages?: ManufacturingStageItem[];
  brochures?: BrochureAsset[];
  customerComplaints?: CustomerComplaint[];
  jobOpenings: JobOpening[];
  jobApplicants: JobApplicant[];
  careerFormConfig: CareerFormConfig;
  faqs: FaqEntry[];
  userLocations: UserLocationRecord[];
  userLocationHistoryCount?: number;
  rackComponents: RackComponentItem[];
  productionOrders: ProductionWorkOrder[];
  rackDesignJobs?: RackDesignJob[];
  qrScanEvents: QrScanEvent[];
  vendorReliabilities?: VendorReliabilityRecord[];
  marketBenchmarks?: MarketBenchmarkRate[];
  purchaseRequisitions?: PurchaseRequisition[];
  procurementRfqs?: ProcurementRfq[];
  purchaseOrders?: PurchaseOrder[];
  goodsReceipts?: GoodsReceiptNote[];
  vendorInvoices?: VendorInvoiceRecord[];
  vendorRfqFormConfig?: import('../core/types').VendorRfqFormConfig;
  financeAccounts: FinanceAccount[];
  financeEntries: FinanceEntry[];
  qualityInspections: QualityInspectionRecord[];
  payrollPolicies: PayrollPolicyComponent[];
  attendanceRecords: AttendanceRecord[];
  biometricDevices?: BiometricDevice[];
  attendancePolicy?: AttendancePolicyConfig;
  cctvCameras?: CctvCamera[];
  websiteHealth: WebsiteHealthReport;
  environment: string;
}

const TOKEN_KEY = 'minmax_erp_session_token';
const PREF_KEY = 'minmax_ui_prefs';
const CONSENT_KEY = 'minmax_cookie_consent';

let currentActiveCompanyId = 'comp-rack';
let currentConsolidatedMode = false;

export interface UiPreferences {
  language: Language;
  currency: CurrencyCode;
  theme: ThemeMode;
  activeCompanyId: string;
  consolidatedMode: boolean;
}

let hasActiveCookieSession = false;
const inFlightSessionChecks = new Map<
  string,
  Promise<
    | { status: 'ok'; bootstrap: ErpBootstrapPayload; rbacProfile: any }
    | { status: 'revoked'; httpStatus: number; reason: string }
    | { status: 'offline' }
  >
>();
const inFlightBootstrapFetches = new Map<string, Promise<ErpBootstrapPayload>>();
let authRevokedHandler: ((reason: string, httpStatus: number) => void) | null = null;

function clearLegacyTokenStorage(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

clearLegacyTokenStorage();

function getToken(): string | null {
  return null;
}

function setToken(token: string | null): void {
  hasActiveCookieSession = Boolean(token);
  clearLegacyTokenStorage();
}

function syncCompanyContextFromPrefs(): { companyId: string; consolidated: boolean } {
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      if (parsed.activeCompanyId) currentActiveCompanyId = parsed.activeCompanyId;
      currentConsolidatedMode = Boolean(parsed.consolidatedMode);
    }
  } catch {
    // ignore
  }
  return { companyId: currentActiveCompanyId, consolidated: currentConsolidatedMode };
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const ctx = syncCompanyContextFromPrefs();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Company-Id': ctx.companyId,
    'X-Consolidated-Mode': String(ctx.consolidated),
    'X-Requested-With': 'MinMaxERP',
    ...(options.headers as Record<string, string> | undefined),
  };
  let res: Response;
  try {
    res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new StructuredActionError('Operation was cancelled before completion.', 'ABORTED', 0, true);
    }
    throw new StructuredActionError(
      'Network connection interrupted. Please verify connectivity and try again.',
      'NETWORK_ERROR',
      0,
      true
    );
  }
  const rawText = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    if (
      res.status === 401 &&
      !url.startsWith('/api/auth/login') &&
      !url.startsWith('/api/auth/bootstrap-') &&
      !url.startsWith('/api/public/')
    ) {
      hasActiveCookieSession = false;
      clearLegacyTokenStorage();
      const revokeMsg =
        parsed && typeof parsed.error === 'string' && parsed.error
          ? parsed.error
          : 'Session expired or revoked.';
      authRevokedHandler?.(revokeMsg, res.status);
    }
    const errMsg = sanitizeReasonString(
      parsed && typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `Request rejected by server (${res.status}).`
    );
    const errCode =
      parsed && typeof parsed.code === 'string' && parsed.code
        ? parsed.code
        : res.status === 401
        ? 'AUTH_REQUIRED'
        : res.status === 403
        ? 'FORBIDDEN'
        : res.status === 413
        ? 'FILE_TOO_LARGE'
        : 'REQUEST_FAILED';
    throw new StructuredActionError(errMsg, errCode, res.status, res.status >= 500);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new StructuredActionError('Unexpected response from server.', 'INVALID_RESPONSE', res.status, true);
  }
  return parsed as T;
}

export const storageService = {
  getPreferences(): UiPreferences {
    try {
      const raw = window.localStorage.getItem(PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UiPreferences>;
        return {
          language: parsed.language === 'bn' ? 'bn' : 'en',
          currency: parsed.currency || 'BDT',
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          activeCompanyId: parsed.activeCompanyId || 'comp-rack',
          consolidatedMode: Boolean(parsed.consolidatedMode),
        };
      }
    } catch {
      // ignore
    }
    const systemDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return {
      language: 'en',
      currency: 'BDT',
      theme: systemDark ? 'dark' : 'light',
      activeCompanyId: 'comp-rack',
      consolidatedMode: false,
    };
  },

  savePreferences(prefs: UiPreferences): void {
    currentActiveCompanyId = prefs.activeCompanyId || 'comp-rack';
    currentConsolidatedMode = Boolean(prefs.consolidatedMode);
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  },

  getActiveCompanyContext(): { companyId: string; consolidated: boolean } {
    return syncCompanyContextFromPrefs();
  },

  getCookieConsent(): 'accepted' | 'essential' | null {
    try {
      const val = window.localStorage.getItem(CONSENT_KEY);
      if (val === 'accepted' || val === 'essential') return val;
      return null;
    } catch {
      return null;
    }
  },

  saveCookieConsent(choice: 'accepted' | 'essential'): void {
    try {
      window.localStorage.setItem(CONSENT_KEY, choice);
    } catch {
      // ignore
    }
  },

  setAuthRevokedListener(cb: ((reason: string, httpStatus: number) => void) | null): void {
    authRevokedHandler = cb;
  },

  hasSession(): boolean {
    return hasActiveCookieSession;
  },

  getSessionToken(): string | null {
    return getToken();
  },

  // Public Website APIs
  async fetchPublicSiteData(): Promise<PublicSitePayload> {
    return apiFetch(`/api/public/site-data?ts=${Date.now()}`, { cache: 'no-store' });
  },

  async lookupQuoteStatus(quoteNumber: string, contact: string): Promise<{
    quote: {
      quoteNumber: string;
      projectTitle: string;
      currentStage: string;
      estimatedDispatchDate: string;
      lastUpdatedNote: string;
      updatedAt: string;
    };
  }> {
    const q = new URLSearchParams({ quoteNumber, contact }).toString();
    return apiFetch(`/api/public/quote-status?${q}`);
  },

  async submitPublicLead(payload: {
    source: CrmLead['source'];
    name: string;
    companyName: string;
    email: string;
    phone: string;
    country: string;
    productInterest: string;
    estimatedValueBdt?: number | null;
    configSummary?: string;
    notes?: string;
    consentGiven: boolean;
    website_hp?: string;
    preferredDate?: string;
    preferredSlot?: string;
    consultationType?: string;
    warehouseAreaSqft?: string;
  }): Promise<{ ok: boolean; leadNumber: string }> {
    return apiFetch('/api/public/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async applyPublicCareer(
    payload: {
      jobId: string;
      applicantName: string;
      email: string;
      phone: string;
      experienceYears: number;
      coverNote: string;
      customAnswers?: Record<string, string>;
      attachments?: CareerAttachment[];
      requirementChecklistMet?: boolean;
      website_hp?: string;
    },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<{ ok: boolean; applicationId?: string; recipientEmail?: string }> {
    return xhrPostJsonWithProgress({
      url: '/api/public/careers/apply',
      body: payload,
      signal: opts?.signal,
      timeoutMs: opts?.timeoutMs ?? 25000,
      onUploadProgress: opts?.onProgress,
    });
  },

  async trackClientClick(clientId: string): Promise<void> {
    await apiFetch('/api/public/client-click', {
      method: 'POST',
      body: JSON.stringify({ clientId }),
    }).catch(() => {});
  },

  async submitPublicComplaint(payload: {
    customerName: string;
    companyName: string;
    email: string;
    phone: string;
    orderOrQuoteRef: string;
    category: string;
    severity: ComplaintSeverity;
    subject: string;
    description: string;
    consentGiven: boolean;
    website_hp?: string;
  }): Promise<{ ok: boolean; ticketNumber: string; complaint: CustomerComplaint }> {
    return apiFetch('/api/public/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async lookupComplaintStatus(ticketNumber: string, contact: string): Promise<{
    complaint: {
      ticketNumber: string;
      subject: string;
      category: string;
      severity: ComplaintSeverity;
      status: ComplaintStatus;
      assignedDepartment: string;
      resolutionNote: string;
      resolvedAt: string | null;
      updatedAt: string;
    };
  }> {
    const q = new URLSearchParams({ ticketNumber, contact }).toString();
    return apiFetch(`/api/public/complaint-status?${q}`);
  },

  async trackBrochureDownload(brochureId: string): Promise<void> {
    await apiFetch('/api/public/brochure-download', {
      method: 'POST',
      body: JSON.stringify({ brochureId }),
    }).catch(() => {});
  },

  // Zero Trust Auth & Bootstrap (Demo accounts & role switcher permanently removed)
  async getBootstrapStatus(): Promise<{ needsBootstrap: boolean; totalUsers: number }> {
    return apiFetch('/api/auth/bootstrap-status');
  },

  async getBootstrapMfaSetup(email: string): Promise<{ secret: string; otpauthUri: string }> {
    return apiFetch(`/api/auth/bootstrap-mfa-setup?email=${encodeURIComponent(email)}`);
  },

  async bootstrapMdAccount(payload: {
    nameEn: string;
    nameBn?: string;
    email: string;
    password: string;
    mfaMethod: 'PASSKEY' | 'TOTP';
    totpCode?: string;
    passkeyProof?: string;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{
      session: { expiresAt: string; employeeId: string; issuedAt: string };
      bootstrap: ErpBootstrapPayload;
    }>('/api/auth/bootstrap-md', { method: 'POST', body: JSON.stringify(payload) });
    hasActiveCookieSession = true;
    clearLegacyTokenStorage();
    return res.bootstrap;
  },

  async login(email: string, password: string, mfaCode?: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{
      session: { expiresAt: string; employeeId: string; issuedAt: string };
      bootstrap: ErpBootstrapPayload;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(mfaCode ? { mfaCode } : {}) }),
    });
    hasActiveCookieSession = true;
    clearLegacyTokenStorage();
    return res.bootstrap;
  },

  async checkSession(
    companyId = 'comp-rack',
    consolidated = false,
    timeoutMs = 6000,
  ): Promise<
    | { status: 'ok'; bootstrap: ErpBootstrapPayload; rbacProfile: any }
    | { status: 'revoked'; httpStatus: number; reason: string }
    | { status: 'offline' }
  > {
    const key = `${companyId}::${consolidated}`;
    const existing = inFlightSessionChecks.get(key);
    if (existing) return existing;

    const reqPromise = (async () => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const q = new URLSearchParams({ companyId, consolidated: String(consolidated) }).toString();
        const res = await fetch(`/api/auth/session?${q}`, {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            'X-Requested-With': 'MinMaxERP',
            'X-Company-Id': companyId,
            'X-Consolidated-Mode': String(consolidated),
          },
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          hasActiveCookieSession = false;
          clearLegacyTokenStorage();
          let reason = 'Session expired or revoked.';
          try {
            const data = (await res.json()) as { error?: string };
            if (data?.error) reason = data.error;
          } catch {
            // ignore
          }
          return { status: 'revoked' as const, httpStatus: res.status, reason };
        }
        if (!res.ok) {
          return { status: 'offline' as const };
        }
        const data = (await res.json()) as {
          ok: boolean;
          bootstrap: ErpBootstrapPayload;
          rbacProfile: any;
        };
        hasActiveCookieSession = true;
        return { status: 'ok' as const, bootstrap: data.bootstrap, rbacProfile: data.rbacProfile };
      } catch {
        return { status: 'offline' as const };
      } finally {
        window.clearTimeout(timer);
      }
    })();

    inFlightSessionChecks.set(key, reqPromise);
    try {
      return await reqPromise;
    } finally {
      inFlightSessionChecks.delete(key);
    }
  },

  async replayOfflineMutation(item: {
    client_event_id: string;
    kind: string;
    label: string;
    payload: Record<string, unknown>;
  }): Promise<{ httpStatus: number; status: 'SYNCED' | 'CONFLICT' | 'REVOKED' | 'PENDING_SYNC'; duplicate?: boolean; error?: string }> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('/api/offline/sync', {
        method: 'POST',
        credentials: 'same-origin',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MinMaxERP',
          'Idempotency-Key': item.client_event_id,
        },
        body: JSON.stringify({
          client_event_id: item.client_event_id,
          kind: item.kind,
          label: item.label,
          payload: item.payload,
        }),
      });
      let data: { status?: string; duplicate?: boolean; error?: string } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = {};
      }
      if (res.status === 401 || res.status === 403) {
        hasActiveCookieSession = false;
        clearLegacyTokenStorage();
        return { httpStatus: res.status, status: 'REVOKED', error: data.error || 'Account revoked or session expired.' };
      }
      if (res.ok) {
        return { httpStatus: res.status, status: 'SYNCED', duplicate: Boolean(data.duplicate) };
      }
      if (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 422) {
        return { httpStatus: res.status, status: 'CONFLICT', error: data.error || `Rejected (${res.status}).` };
      }
      return { httpStatus: res.status, status: 'PENDING_SYNC', error: data.error || 'Temporary server error.' };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        httpStatus: 0,
        status: 'PENDING_SYNC',
        error: isTimeout ? 'Sync request timed out.' : 'Network unavailable.',
      };
    } finally {
      window.clearTimeout(timer);
    }
  },

  isOfflineReplayLocked(): boolean {
    return sharedOfflineReplayMutex.isLocked();
  },

  runWithOfflineReplayMutex<T>(task: () => Promise<T>): Promise<{ ran: boolean; value?: T }> {
    return sharedOfflineReplayMutex.runExclusive(task);
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ ok: boolean; bootstrap: ErpBootstrapPayload }>(
      '/api/auth/change-password',
      { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }
    );
    return res.bootstrap;
  },

  async fetchAdminUsers(): Promise<{ users: any[] }> {
    return apiFetch('/api/admin/users');
  },

  async inviteAdminUser(payload: {
    nameEn: string;
    nameBn?: string;
    email: string;
    accessRole: 'MD' | 'ACCOUNTS' | 'MARKETING' | 'DESIGN' | 'FACTORY' | 'QC' | 'CLIENT';
    unit: 'HQ' | 'FACTORY' | 'EXTERNAL';
    positionTitleEn?: string;
    phone?: string;
  }): Promise<{ user: any; temporaryPassword: string }> {
    return apiFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAdminUser(
    userId: string,
    payload: {
      accessRole?: 'MD' | 'ACCOUNTS' | 'MARKETING' | 'DESIGN' | 'FACTORY' | 'QC' | 'CLIENT';
      unit?: 'HQ' | 'FACTORY' | 'EXTERNAL';
      status?: 'active' | 'suspended' | 'exited';
    }
  ): Promise<{ user: any }> {
    return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async fetchServerCommandMonitorLogs(): Promise<{ logs: any[] }> {
    return apiFetch('/api/command-monitor/logs');
  },

  clearSession(): void {
    setToken(null);
  },

  async logout(): Promise<void> {
    hasActiveCookieSession = false;
    clearLegacyTokenStorage();
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MinMaxERP',
        },
      });
    } catch {
      // Ignore network/expiry errors during sign-out; local session is already cleared.
    }
  },

  async fetchBootstrap(companyId = 'comp-rack', consolidated = false): Promise<ErpBootstrapPayload> {
    const key = `${companyId}::${consolidated}`;
    const existing = inFlightBootstrapFetches.get(key);
    if (existing) return existing;
    const q = new URLSearchParams({ companyId, consolidated: String(consolidated) }).toString();
    const reqPromise = apiFetch<ErpBootstrapPayload>(`/api/bootstrap?${q}`);
    inFlightBootstrapFetches.set(key, reqPromise);
    try {
      return await reqPromise;
    } finally {
      inFlightBootstrapFetches.delete(key);
    }
  },

  // BrandKit & Company Profile
  async saveCompanyProfile(payload: Partial<CompanyProfileConfig>): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/company-profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async saveBrandKit(payload: Partial<BrandKitConfig>): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/brand-kit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  validateUploadRequestBinding: validateUploadRecordCompanyBinding,
  validateUploadBindingAndAudit: verifyUploadedFileAuditRecord,

  async uploadBrandLogo(
    payload: {
      variant: 'light' | 'dark' | 'icon';
      base64Data: string;
      filename: string;
      companyId?: string;
    },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<{ warnings: string[]; companyId: string; auditEntry?: AuditLogEntry; bootstrap: ErpBootstrapPayload }> {
    const ctx = syncCompanyContextFromPrefs();
    const binding = validateUploadRecordCompanyBinding({
      activeCompanyId: ctx.companyId,
      payloadCompanyId: payload.companyId,
      consolidatedMode: ctx.consolidated,
      allowCrossCompany: true,
      filename: payload.filename || `brand-${payload.variant}.png`,
    });
    if (!binding.ok || !binding.boundCompanyId) {
      throw new StructuredActionError(
        binding.reason || 'Company binding check failed for BrandKit upload.',
        binding.code || 'COMPANY_MISMATCH',
        403,
        false
      );
    }
    const afterIso = new Date().toISOString();
    const res = await xhrPostJsonWithProgress<{
      warnings: string[];
      companyId?: string;
      auditEntry?: AuditLogEntry;
      bootstrap: ErpBootstrapPayload;
    }>({
      url: '/api/brand-kit/upload-logo',
      body: { ...payload, companyId: binding.boundCompanyId },
      token: getToken(),
      activeCompanyId: binding.boundCompanyId,
      signal: opts?.signal,
      timeoutMs: opts?.timeoutMs ?? 25000,
      onUploadProgress: opts?.onProgress,
    });
    const auditCheck = verifyUploadedFileAuditRecord({
      expectedCompanyId: binding.boundCompanyId,
      responseCompanyId: res.companyId ?? res.bootstrap?.activeCompanyId,
      auditLogs: [
        ...(res.auditEntry ? [res.auditEntry] : []),
        ...(res.bootstrap?.auditLogs || []),
      ],
      expectedEntityTypes: ['BrandKitLogo'],
      targetId: payload.variant,
      filename: payload.filename,
      afterIso,
    });
    if (!auditCheck.ok) {
      throw new StructuredActionError(
        auditCheck.reason || 'BrandKit upload audit verification failed.',
        auditCheck.code || 'AUDIT_TRAIL_MISSING',
        403,
        false
      );
    }
    return {
      ...res,
      companyId: binding.boundCompanyId,
      auditEntry: auditCheck.auditEntry,
    };
  },

  // Client Showcase Pipeline
  async uploadClientLogo(
    payload: {
      clientId?: string;
      companyId?: string;
      base64Data: string;
      filename: string;
      mimeType?: string;
    },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<{
    ok: boolean;
    format?: 'png' | 'jpg' | 'webp' | 'svg';
    width?: number;
    height?: number;
    sha256?: string;
    warnings: string[];
    sanitizedDataUrl: string;
    variants?: ClientShowcaseRecord['logoVariants'];
    companyId: string;
    auditEntry?: AuditLogEntry;
    bootstrap: ErpBootstrapPayload;
  }> {
    const ctx = syncCompanyContextFromPrefs();
    const binding = validateUploadRecordCompanyBinding({
      activeCompanyId: ctx.companyId,
      payloadCompanyId: payload.companyId,
      consolidatedMode: ctx.consolidated,
      allowCrossCompany: true,
      filename: payload.filename || 'client-logo.png',
    });
    if (!binding.ok || !binding.boundCompanyId) {
      throw new StructuredActionError(
        binding.reason || 'Company binding check failed for client logo upload.',
        binding.code || 'COMPANY_MISMATCH',
        403,
        false
      );
    }
    const afterIso = new Date().toISOString();
    const res = await xhrPostJsonWithProgress<{
      ok: boolean;
      format?: 'png' | 'jpg' | 'webp' | 'svg';
      width?: number;
      height?: number;
      sha256?: string;
      warnings: string[];
      sanitizedDataUrl: string;
      variants?: ClientShowcaseRecord['logoVariants'];
      companyId?: string;
      auditEntry?: AuditLogEntry;
      bootstrap: ErpBootstrapPayload;
    }>({
      url: '/api/clients/upload-logo',
      body: { ...payload, companyId: binding.boundCompanyId },
      token: getToken(),
      activeCompanyId: binding.boundCompanyId,
      signal: opts?.signal,
      timeoutMs: opts?.timeoutMs ?? 25000,
      onUploadProgress: opts?.onProgress,
    });
    const matchedClient = payload.clientId
      ? res.bootstrap?.clients?.find((c) => c.id === payload.clientId)
      : undefined;
    const auditCheck = verifyUploadedFileAuditRecord({
      expectedCompanyId: binding.boundCompanyId,
      responseCompanyId: res.companyId ?? res.bootstrap?.activeCompanyId,
      recordCompanyId: matchedClient?.companyId,
      auditLogs: [
        ...(res.auditEntry ? [res.auditEntry] : []),
        ...(res.bootstrap?.auditLogs || []),
      ],
      expectedEntityTypes: ['ClientShowcase'],
      targetId: payload.clientId || undefined,
      filename: payload.filename,
      afterIso,
    });
    if (!auditCheck.ok) {
      throw new StructuredActionError(
        auditCheck.reason || 'Client logo upload audit verification failed.',
        auditCheck.code || 'AUDIT_TRAIL_MISSING',
        403,
        false
      );
    }
    return {
      ...res,
      companyId: binding.boundCompanyId,
      auditEntry: auditCheck.auditEntry,
    };
  },

  async uploadMediaAsset(
    payload: {
      targetType:
        | 'employee_photo'
        | 'commander_portrait'
        | 'qc_attachment'
        | 'hero_banner'
        | 'product_image'
        | 'team_photo';
      targetId?: string;
      companyId?: string;
      base64Data: string;
      filename: string;
    },
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<{
    ok: boolean;
    sanitizedDataUrl: string;
    filename: string;
    companyId: string;
    auditEntry?: AuditLogEntry;
    bootstrap: ErpBootstrapPayload;
  }> {
    const ctx = syncCompanyContextFromPrefs();
    const binding = validateUploadRecordCompanyBinding({
      activeCompanyId: ctx.companyId,
      payloadCompanyId: payload.companyId,
      consolidatedMode: ctx.consolidated,
      allowCrossCompany: true,
      filename: payload.filename || `${payload.targetType}.png`,
    });
    if (!binding.ok || !binding.boundCompanyId) {
      throw new StructuredActionError(
        binding.reason || 'Company binding validation failed before media upload.',
        binding.code || 'COMPANY_MISMATCH',
        403,
        false
      );
    }
    const afterIso = new Date().toISOString();
    const res = await xhrPostJsonWithProgress<{
      ok: boolean;
      sanitizedDataUrl: string;
      filename: string;
      companyId?: string;
      auditEntry?: AuditLogEntry;
      bootstrap: ErpBootstrapPayload;
    }>({
      url: '/api/uploads/media',
      body: { ...payload, companyId: binding.boundCompanyId },
      token: getToken(),
      activeCompanyId: binding.boundCompanyId,
      signal: opts?.signal,
      timeoutMs: opts?.timeoutMs ?? 25000,
      onUploadProgress: opts?.onProgress,
    });
    let recordCompanyId: string | undefined;
    if ((payload.targetType === 'employee_photo' || payload.targetType === 'team_photo') && payload.targetId) {
      recordCompanyId = res.bootstrap?.employees?.find((e) => e.id === payload.targetId)?.companyId;
    } else if (payload.targetType === 'qc_attachment' && payload.targetId) {
      recordCompanyId = res.bootstrap?.qualityInspections?.find((q) => q.id === payload.targetId)?.companyId;
    }
    const auditCheck = verifyUploadedFileAuditRecord({
      expectedCompanyId: binding.boundCompanyId,
      responseCompanyId: res.companyId ?? res.bootstrap?.activeCompanyId,
      recordCompanyId,
      auditLogs: [
        ...(res.auditEntry ? [res.auditEntry] : []),
        ...(res.bootstrap?.auditLogs || []),
      ],
      expectedEntityTypes: ['MediaUpload'],
      targetId: payload.targetId || payload.targetType,
      filename: payload.filename,
      afterIso,
    });
    if (!auditCheck.ok) {
      throw new StructuredActionError(
        auditCheck.reason || 'Uploaded media record could not be verified in the immutable audit trail.',
        auditCheck.code || 'AUDIT_TRAIL_MISSING',
        403,
        false
      );
    }
    return {
      ...res,
      companyId: binding.boundCompanyId,
      auditEntry: auditCheck.auditEntry,
    };
  },

  async batchProcessClientLogos(clientIds: string[]): Promise<{
    ok: boolean;
    processedCount: number;
    failedCount: number;
    results: Array<{
      clientId: string;
      displayName: string;
      ok: boolean;
      error?: string;
      sharpnessScore?: number;
    }>;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/clients/batch-process-logos', {
      method: 'POST',
      body: JSON.stringify({ clientIds }),
    });
  },

  async geocodeAddress(address: string): Promise<{
    ok: boolean;
    lat: number;
    lng: number;
    formattedAddress: string;
    placeId?: string;
    quotaExceeded?: boolean;
  }> {
    const q = new URLSearchParams({ address }).toString();
    return apiFetch(`/api/maps/geocode?${q}`);
  },

  async saveClientShowcase(record: ClientShowcaseRecord): Promise<{ client: ClientShowcaseRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/clients', {
      method: 'POST',
      body: JSON.stringify(record),
    });
  },

  async takedownClientLogo(clientId: string, reason: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/clients/${clientId}/takedown`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res.bootstrap;
  },

  async bulkClientsAction(payload: {
    reorderIds?: string[];
    bulkRows?: Array<{ internalAccountName: string; displayName: string; country: string; industry: string; projectType: string }>;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/clients/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  // CRM Leads & Quote Trackers
  async updateLeadStatus(leadId: string, status: CrmLead['status']): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/crm/leads/${leadId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    return res.bootstrap;
  },

  async saveQuoteTracker(payload: Partial<QuoteTrackingRecord>): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  // Products & Website CMS
  async saveProduct(product: ProductItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(product),
    });
    return res.bootstrap;
  },

  async saveSiteSettings(settings: Partial<SiteSettings>): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    });
    try {
      const v = res.bootstrap?.viewer;
      const areas = Object.keys(settings || {}).join(', ') || 'siteSettings';
      logCommandFlow({
        companyId: res.bootstrap?.activeCompanyId || 'comp-rack',
        module: 'CMS Actions',
        command: `Update Public Portal Control (${areas})`,
        initiatedBy: v ? `${v.nameEn} (${v.role})` : 'CMS Editor',
        routedTo: 'Public Website Portal',
        approvedBy: v ? `${v.nameEn} (${v.role})` : 'CMS Editor',
        actionTaken: 'Published Settings',
        nextUser: 'Live Public Website',
        status: 'Approved',
        progressPct: 100,
        reason: `Updated ${areas} on public website.`,
      });
    } catch {
      // non-blocking
    }
    return res.bootstrap;
  },

  async saveFaq(faq: FaqEntry): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/faq', {
      method: 'POST',
      body: JSON.stringify(faq),
    });
    return res.bootstrap;
  },

  async deleteFaq(faqId: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/cms/faq/${faqId}`, {
      method: 'DELETE',
    });
    return res.bootstrap;
  },

  async saveArticle(
    article: BlogArticle,
    action?: BlogWorkflowAction
  ): Promise<{ article: BlogArticle; bootstrap: ErpBootstrapPayload }> {
    const res = await apiFetch<{ article: BlogArticle; bootstrap: ErpBootstrapPayload }>('/api/cms/article', {
      method: 'POST',
      body: JSON.stringify({ ...article, action }),
    });
    try {
      const v = res.bootstrap?.viewer;
      const wf = res.article?.workflowStatus || 'draft';
      const isRejected = wf === 'rejected';
      const isPendingMd = wf === 'pending_md_approval';
      logCommandFlow({
        companyId: res.bootstrap?.activeCompanyId || 'comp-rack',
        module: 'CMS Actions',
        command: `Blog Workflow (${action || 'save'}): ${res.article?.titleEn || article.titleEn}`,
        referenceNo: res.article?.slug,
        initiatedBy: res.article?.submittedByName || (v ? `${v.nameEn} (${v.role})` : 'Author'),
        routedTo: isPendingMd ? 'Managing Director (MD)' : 'Public Blog Feed',
        approvedBy: res.article?.approvedByMdName
          ? `${res.article.approvedByMdName} (MD)`
          : isPendingMd
          ? 'Awaiting MD Authority'
          : v
          ? `${v.nameEn} (${v.role})`
          : 'Author',
        actionTaken: isPendingMd
          ? 'Submitted for MD Approval'
          : isRejected
          ? 'Rejected by MD'
          : wf === 'published'
          ? 'Approved & Published'
          : 'Saved Draft',
        nextUser: isPendingMd
          ? 'Managing Director (MD)'
          : isRejected
          ? `Returned to ${res.article?.submittedByName || 'Author'}`
          : wf === 'published'
          ? 'Live Public Website'
          : 'Designated Author',
        status: isRejected ? 'Rejected' : isPendingMd || wf === 'draft' ? 'Pending' : 'Approved',
        progressPct: isPendingMd ? 50 : wf === 'draft' ? 25 : 100,
        reason: res.article?.rejectionNote || `Blog status: ${wf}`,
      });
    } catch {
      // non-blocking
    }
    return res;
  },

  async deleteArticle(articleId: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/cms/article/${articleId}`, {
      method: 'DELETE',
    });
    return res.bootstrap;
  },

  async saveCaseStudy(cs: CaseStudyItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/case-study', {
      method: 'POST',
      body: JSON.stringify(cs),
    });
    return res.bootstrap;
  },

  async saveCertificate(cert: CertificateItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/certificate', {
      method: 'POST',
      body: JSON.stringify(cert),
    });
    return res.bootstrap;
  },

  async saveJobOpening(job: JobOpening): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/job', {
      method: 'POST',
      body: JSON.stringify(job),
    });
    return res.bootstrap;
  },

  async saveCareerFormConfig(config: CareerFormConfig): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/career-form', {
      method: 'POST',
      body: JSON.stringify(config),
    });
    return res.bootstrap;
  },

  async savePublicCompanyProfile(payload: Partial<CompanyProfileConfig>): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/company-profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async saveNewsUpdate(item: NewsUpdateItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/news', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return res.bootstrap;
  },

  async saveStorageSolution(item: StorageSolutionItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/solution', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return res.bootstrap;
  },

  async saveIndustrySector(item: IndustrySectorItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/industry', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return res.bootstrap;
  },

  async saveManufacturingStage(item: ManufacturingStageItem): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/process-stage', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return res.bootstrap;
  },

  async saveBrochureAsset(
    item: BrochureAsset,
    opts?: { onProgress?: (pct: number) => void; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<ErpBootstrapPayload> {
    const ctx = syncCompanyContextFromPrefs();
    const binding = validateUploadRecordCompanyBinding({
      activeCompanyId: ctx.companyId,
      payloadCompanyId: item.companyId || ctx.companyId,
      targetRecordCompanyId: item.companyId,
      consolidatedMode: ctx.consolidated,
      allowCrossCompany: true,
      filename: item.fileName || `${item.code || 'brochure'}.pdf`,
    });
    if (!binding.ok || !binding.boundCompanyId) {
      throw new StructuredActionError(
        binding.reason || 'Brochure record failed active companyId binding check.',
        binding.code || 'COMPANY_MISMATCH',
        403,
        false
      );
    }
    const afterIso = new Date().toISOString();
    const res = await xhrPostJsonWithProgress<{
      brochure?: BrochureAsset;
      companyId?: string;
      auditEntry?: AuditLogEntry;
      bootstrap: ErpBootstrapPayload;
    }>({
      url: '/api/cms/brochure',
      body: { ...item, companyId: binding.boundCompanyId },
      token: getToken(),
      activeCompanyId: binding.boundCompanyId,
      signal: opts?.signal,
      timeoutMs: opts?.timeoutMs ?? 25000,
      onUploadProgress: opts?.onProgress,
    });
    const auditCheck = verifyUploadedFileAuditRecord({
      expectedCompanyId: binding.boundCompanyId,
      responseCompanyId: res.companyId ?? res.bootstrap?.activeCompanyId,
      recordCompanyId: res.brochure?.companyId,
      auditLogs: [
        ...(res.auditEntry ? [res.auditEntry] : []),
        ...(res.bootstrap?.auditLogs || []),
      ],
      expectedEntityTypes: ['BrochureAsset'],
      targetId: res.brochure?.id || item.id || undefined,
      filename: item.fileName || item.code,
      afterIso,
    });
    if (!auditCheck.ok) {
      throw new StructuredActionError(
        auditCheck.reason || 'Brochure audit trail verification failed.',
        auditCheck.code || 'AUDIT_TRAIL_MISSING',
        403,
        false
      );
    }
    return res.bootstrap;
  },

  async deleteBrochureAsset(brochureId: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/cms/brochure/${brochureId}`, {
      method: 'DELETE',
    });
    return res.bootstrap;
  },

  async updateComplaintTicket(
    complaintId: string,
    payload: {
      status?: ComplaintStatus;
      assignedDepartment?: string;
      resolutionNote?: string;
    }
  ): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/complaints/${complaintId}/update`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async updateJobApplicantStatus(
    applicantId: string,
    status: JobApplicant['status'],
    reviewNotes?: string
  ): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/hr/applicants/${applicantId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, reviewNotes }),
    });
    return res.bootstrap;
  },

  async generateAiContentDraft(topic: string, targetType: 'product_seo' | 'blog_draft' | 'alt_text'): Promise<{
    draft: {
      titleEn?: string;
      titleBn?: string;
      summaryEn?: string;
      summaryBn?: string;
      seoMetaDescription?: string;
      altTextSuggestion?: string;
    };
    status: string;
  }> {
    return apiFetch('/api/ai/content-draft', {
      method: 'POST',
      body: JSON.stringify({ topic, targetType }),
    });
  },

  // Org Chart & Requests
  async assignMd(payload: { nameEn: string; nameBn: string; email: string }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/assign-md', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async toggleWebsiteVisibility(employeeId: string, showOnWebsite: boolean): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/toggle-website-visibility', {
      method: 'POST',
      body: JSON.stringify({ employeeId, showOnWebsite }),
    });
    return res.bootstrap;
  },

  async saveLeadershipProfile(payload: {
    employeeId: string;
    showOnWebsite?: boolean;
    positionTitleEn?: string;
    positionTitleBn?: string;
    credentials?: string;
    bioEn?: string;
    bioBn?: string;
    leadershipOrder?: number;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/leadership-profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async createDepartment(payload: {
    companyId?: string;
    code: string;
    nameEn: string;
    nameBn: string;
    costCenterCode: string;
    annualBudgetBdt: number;
    headEmployeeId: string | null;
    descriptionEn: string;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async createSubDepartment(payload: {
    companyId?: string;
    departmentId: string;
    code: string;
    nameEn: string;
    nameBn: string;
    leadEmployeeId: string | null;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/sub-departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async reassignSupervisor(payload: {
    employeeId: string;
    newSupervisorId: string | null;
    newDepartmentId?: string;
    newSubDepartmentId?: string | null;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/reassign-supervisor', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async toggleLeaveDelegation(payload: {
    employeeId: string;
    onLeave: boolean;
    delegateEmployeeId: string | null;
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/org/toggle-leave', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async createRequest(payload: {
    type: RequestType;
    title: string;
    description: string;
    amount: number;
    currency: CurrencyCode;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    attachmentNames: string[];
  }): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.bootstrap;
  },

  async actOnRequest(
    requestId: string,
    action: 'approve' | 'reject' | 'return' | 'comment',
    comment: string
  ): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/requests/${requestId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, comment }),
    });
    return res.bootstrap;
  },

  async triggerSlaEscalation(): Promise<{ escalatedCount: number; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/requests/escalate', { method: 'POST' });
  },

  async saveApprovalRule(rule: ApprovalRule): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/approval-rules', {
      method: 'POST',
      body: JSON.stringify(rule),
    });
    return res.bootstrap;
  },

  async verifyAuditChainIntegrity(): Promise<AuditChainVerification> {
    return apiFetch('/api/audit-logs/verify');
  },

  async markNotificationRead(id: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>(`/api/notifications/${id}/read`, {
      method: 'POST',
    });
    return res.bootstrap;
  },

  async exportBackupJson(): Promise<unknown> {
    return apiFetch('/api/backup/export');
  },

  async importBackupJson(jsonPayload: unknown): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(jsonPayload),
    });
    return res.bootstrap;
  },

  async reportUserLocation(payload: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    trackingMode: 'gps_auto' | 'manual_checkin';
    note?: string;
  }): Promise<{ ok: boolean; entry: UserLocationRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/locations/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async fetchAllUserLocations(): Promise<{
    latest: UserLocationRecord[];
    history: UserLocationRecord[];
  }> {
    return apiFetch('/api/locations');
  },

  async saveRackComponent(payload: {
    sku: string;
    nameEn: string;
    nameBn?: string;
    category: RackComponentCategory;
    warehouseZone: string;
    binLocation: string;
    heatBatchNumber?: string;
    stockQty: number;
    reorderLevel: number;
    unit: 'pcs' | 'sets' | 'kg';
  }): Promise<{ component: RackComponentItem; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/supply-chain/components', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async scanSupplyChainQr(payload: {
    qrPayload?: string;
    qrCodeId?: string;
    nextStatus?: RackInventoryStatus;
    qtyDelta?: number;
    nextQty?: number;
    nextBinLocation?: string;
    note?: string;
  }): Promise<{ component: RackComponentItem; scanEvent: QrScanEvent; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/supply-chain/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async recordVendorDelivery(payload: {
    vendorId: string;
    deliveredOnTime: boolean;
    unitsReceived: number;
    defectiveUnits: number;
  }): Promise<{
    vendor: VendorReliabilityRecord;
    triggeredAlertsCount: number;
    notifiedManagers: string[];
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/supply-chain/vendor-delivery', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async runSupplyChainSlaCheck(): Promise<{
    triggeredAlertsCount: number;
    notifiedManagers: string[];
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/supply-chain/run-sla-alerts', {
      method: 'POST',
    });
  },

  async saveProductionOrder(payload: {
    workOrderNo?: string;
    componentSku: string;
    componentName: string;
    quoteNumber?: string;
    targetQty: number;
    workCenter: string;
    dueDate: string;
  }): Promise<{ order: ProductionWorkOrder; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/production/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async scanProductionQr(payload: {
    qrPayload?: string;
    qrCodeId?: string;
    nextStage?: ProductionStage;
    advanceStage?: boolean;
    completedDelta?: number;
    scrapDelta?: number;
    nextWorkCenter?: string;
    note?: string;
  }): Promise<{ order: ProductionWorkOrder; scanEvent: QrScanEvent; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/production/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveEmployeeProfile(payload: Partial<Employee>): Promise<{
    employee: SanitizedEmployee;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/employees/save', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveFinanceAccount(
    payload: Partial<FinanceAccount> & { action?: 'toggle' }
  ): Promise<{ account: FinanceAccount; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/finance/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveFinanceEntry(
    payload: Partial<FinanceEntry> & {
      action?: 'settle' | 'void' | 'post' | 'md_approve_pay' | 'reject';
      rejectionReason?: string;
    }
  ): Promise<{ entry: FinanceEntry; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/finance/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveInterCompanyTransaction(payload: {
    fromCompanyId: string;
    toCompanyId: string;
    amountBdt: number;
    description: string;
  }): Promise<{ transaction: InterCompanyTransaction; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/finance/intercompany', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveQualityInspection(payload: Partial<QualityInspectionRecord>): Promise<{
    inspection: QualityInspectionRecord;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/quality/inspections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async publishQcCertificate(
    inspectionId: string
  ): Promise<{ certificate: CertificateItem; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/quality/inspections/${inspectionId}/publish-cert`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async savePayrollPolicy(payload: Partial<PayrollPolicyComponent>): Promise<{ bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/payroll-policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async recordAttendancePunch(payload: Partial<AttendanceRecord>): Promise<{ attendanceRecord: AttendanceRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-punch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveAttendancePolicy(payload: Partial<AttendancePolicyConfig>): Promise<{ attendancePolicy: AttendancePolicyConfig; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-policy', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async saveBiometricDevice(payload: Partial<BiometricDevice>): Promise<{ device: BiometricDevice; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async askAttendanceQuestion(payload: {
    id: string;
    questionText: string;
  }): Promise<{ attendanceRecord: AttendanceRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAttendanceExplanation(payload: {
    id: string;
    explanationText?: string;
    explanationStatus?: ExplanationStatus;
  }): Promise<{ attendanceRecord: AttendanceRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-explanation', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async decideAttendanceRecord(payload: {
    id: string;
    decision: Exclude<AttendanceDecision, 'none'>;
    decisionNote?: string;
    customDeductionBdt?: number | null;
  }): Promise<{ attendanceRecord: AttendanceRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/attendance-decide', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async fetchBiometricSyncLogs(): Promise<{ logs: BiometricSyncLogEntry[]; connectedClients: number }> {
    return apiFetch('/api/hr/biometric-sync-logs');
  },

  async getBiometricGatewayConfig(): Promise<{
    ingestUrl: string;
    tokenConfigured: boolean;
    tokenSource: 'env' | 'runtime' | 'none';
    maskedToken: string | null;
    lastPingAt: string | null;
  }> {
    return apiFetch('/api/hr/biometric-gateway-config');
  },

  async saveBiometricGatewayConfig(payload: {
    token: string;
  }): Promise<{
    tokenConfigured: boolean;
    tokenSource: 'env' | 'runtime' | 'none';
    maskedToken: string | null;
  }> {
    return apiFetch('/api/hr/biometric-gateway-config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async verifyBiometricGatewayToken(payload: {
    token: string;
  }): Promise<{
    ok: boolean;
    verified: boolean;
    tokenConfigured: boolean;
    tokenSource: 'env' | 'runtime' | 'none';
    maskedToken: string | null;
    verifiedAt: string;
    reason: string;
  }> {
    return apiFetch('/api/hr/biometric-gateway-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async simulateBiometricScan(payload: {
    deviceId?: string;
    location?: BiometricLocation;
    employeeId?: string;
    method?: BiometricMethod;
    date?: string;
    punchIn?: string;
    punchOut?: string;
    batchMode?: boolean;
    invalidEmployeeTest?: boolean;
  }): Promise<{
    ok: boolean;
    dispatched: number;
    connectedClients: number;
    results: Array<{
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
    }>;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/hr/biometric-simulate-scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async fetchBiometricHealth(): Promise<{
    checkedAt: string;
    wsClients: number;
    terminals: Array<{
      deviceId: string;
      deviceCode: string;
      deviceName: string;
      location: 'HQ' | 'FACTORY';
      state: 'online' | 'intermittent' | 'offline';
      lastHeartbeatAt: string | null;
      secondsSinceHeartbeat: number | null;
      lastLatencyMs: number | null;
      totalSyncCount: number;
    }>;
  }> {
    return apiFetch('/api/hr/biometric-health');
  },

  async testBiometricDevice(deviceId: string): Promise<{
    ok: boolean;
    latencyMs: number;
    device: BiometricDevice;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch(`/api/hr/biometric-devices/${encodeURIComponent(deviceId)}/test-ping`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async deleteBiometricDevice(deviceId: string): Promise<{
    ok: boolean;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch(`/api/hr/biometric-devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  },

  async approvePayrollAttendanceReview(payload: {
    monthLabel: string;
    totalBasePayrollBdt: number;
    totalDeductionBdt: number;
    warningsCount: number;
    pendingCount: number;
    note?: string;
  }): Promise<{ ok: boolean; approvedAt: string; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/hr/payroll-attendance-approve', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetDemoData(): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/demo/reset', {
      method: 'POST',
    });
    return res.bootstrap;
  },

  async fetchMeetings(): Promise<{ meetings: MeetingRecord[] }> {
    return apiFetch('/api/meetings');
  },

  async createMeeting(payload: Partial<MeetingRecord>): Promise<{ meeting: MeetingRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async attendMeeting(meetingId: string): Promise<{ meeting: MeetingRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/meetings/${meetingId}/attend`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async createInstantMeeting(payload: {
    mode: 'audio' | 'video';
    title?: string;
    invitedEmployeeIds?: string[];
  }): Promise<{ meeting: MeetingRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/meetings/instant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async startMeeting(
    meetingId: string,
    mode?: 'audio' | 'video'
  ): Promise<{ meeting: MeetingRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/meetings/${meetingId}/start`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
  },

  async endMeeting(meetingId: string): Promise<{ meeting: MeetingRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/meetings/${meetingId}/end`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async fetchChatMessages(): Promise<{ messages: ChatMessageRecord[] }> {
    return apiFetch('/api/chat/messages');
  },

  async sendChatMessage(payload: { text: string; channel?: string }): Promise<{ message: ChatMessageRecord }> {
    return apiFetch('/api/chat/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async dispatchAntigravityDraftBrief(payload: {
    rdrId?: string;
    correlationId?: string;
    clientName: string;
    rackSystemType: string;
    dimensionsMm: { length: number; width: number; height: number };
    loadCapacityKgPerLevel: number;
    shelfCount: number;
    referencePhotos: string[];
    clientRequirements: string;
  }): Promise<{
    brief: any;
    correlationId: string;
    keyVersion?: string;
    signatureVerified: boolean;
    signatureHeaders: {
      'x-ag-timestamp': string;
      'x-ag-nonce': string;
      'x-ag-event-id'?: string;
      'x-ag-correlation-id': string;
      'x-ag-signature-preview': string;
    };
    aiDraft: any;
    aiDraftForRole: any;
    replayTestToken: { nonce: string; eventId?: string; timestampIso: string };
  }> {
    return apiFetch('/api/antigravity/draft-brief', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async recordPolicyAuditEvent(payload: {
    rdrId: string;
    correlationId: string;
    event: string;
    version: string;
    oldStatus?: string | null;
    newStatus: string;
    keyVersion?: string;
    reason: string;
    overrideType?: string;
    stepUpMethod?: string;
    additionalFeeBdt?: number;
  }): Promise<{
    auditEntry: AuditLogEntry;
    chainVerification: AuditChainVerification;
  }> {
    return apiFetch('/api/antigravity/policy-audit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async testAntigravityCallbackRejection(headers: Record<string, string>, body: Record<string, unknown>): Promise<{ status: number; data: any }> {
    const res = await fetch('/api/antigravity/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  },
  async fetchAntigravityConfig(): Promise<{
    config: {
      webhookUrl: string;
      active: boolean;
      maskedToken: string | null;
      tokenConfigured: boolean;
      tokenSource: 'env' | 'runtime' | 'none';
      tokenFingerprint: string | null;
      healthStatus: 'Connected' | 'Disconnected' | 'Pending';
      lastPingAt: string | null;
      lastPingStatus: string | null;
      lastPingHttpStatus: number | null;
      lastPingLatencyMs: number | null;
      keyVersion: string;
      updatedAt: string | null;
      updatedBy: string | null;
    };
  }> {
    return apiFetch('/api/antigravity/config', { cache: 'no-store' });
  },
  async saveAntigravityConfig(payload: {
    webhookUrl?: string;
    webhookToken?: string;
    clearToken?: boolean;
    active?: boolean;
  }): Promise<{
    config: {
      webhookUrl: string;
      active: boolean;
      maskedToken: string | null;
      tokenConfigured: boolean;
      tokenSource: 'env' | 'runtime' | 'none';
      tokenFingerprint: string | null;
      healthStatus: 'Connected' | 'Disconnected' | 'Pending';
      lastPingAt: string | null;
      lastPingStatus: string | null;
      lastPingHttpStatus: number | null;
      lastPingLatencyMs: number | null;
      keyVersion: string;
      updatedAt: string | null;
      updatedBy: string | null;
    };
    auditEntry: AuditLogEntry;
    chainVerification: AuditChainVerification;
  }> {
    return apiFetch('/api/antigravity/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async pingAntigravityBridge(): Promise<{
    reachable: boolean;
    signedSelfCheckOk: boolean;
    httpStatus: number | null;
    latencyMs: number;
    correlationId: string;
    tokenAttached: boolean;
    statusMessage: string;
    config: {
      webhookUrl: string;
      active: boolean;
      maskedToken: string | null;
      tokenConfigured: boolean;
      tokenSource: 'env' | 'runtime' | 'none';
      tokenFingerprint: string | null;
      healthStatus: 'Connected' | 'Disconnected' | 'Pending';
      lastPingAt: string | null;
      lastPingStatus: string | null;
      lastPingHttpStatus: number | null;
      lastPingLatencyMs: number | null;
      keyVersion: string;
      updatedAt: string | null;
      updatedBy: string | null;
    };
    auditEntry: AuditLogEntry;
    chainVerification: AuditChainVerification;
  }> {
    return apiFetch('/api/antigravity/ping', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  // HQ & Factory CCTV Live Bridge
  getCctvWsUrl(): string | null {
    const token = getToken();
    if (!token || typeof window === 'undefined') return null;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/cctv?token=${encodeURIComponent(token)}`;
  },
  async fetchCctvCameras(): Promise<{
    cameras: Array<CctvCamera & { healthState?: 'online' | 'intermittent' | 'offline'; secondsSinceHeartbeat?: number | null }>;
    canManage: boolean;
    connectedViewers: number;
    checkedAt: string;
  }> {
    return apiFetch('/api/cctv/cameras', { cache: 'no-store' });
  },
  async saveCctvCamera(payload: {
    id?: string;
    code: string;
    name: string;
    location: CctvLocation;
    zoneLabel?: string;
    nvrBrand?: string;
    bridgeType: CctvBridgeType;
    channelNo: number;
    protocol: CctvProtocol;
    playbackUrl?: string;
    rtspRef?: string;
    resolution?: string;
    fps?: number;
    ptzSupported?: boolean;
    audioEnabled?: boolean;
    recording?: boolean;
    motionDetection?: boolean;
    status?: 'online' | 'intermittent' | 'offline';
    allowedRoles?: RoleLevel[];
    allowedDepartmentIds?: string[];
    allowedEmployeeIds?: string[];
  }): Promise<{ ok: boolean; camera: CctvCamera; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/cctv/cameras', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async deleteCctvCamera(id: string): Promise<{ ok: boolean; removedId: string; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/cctv/cameras/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async updateCctvCameraAccess(
    id: string,
    payload: { allowedRoles: RoleLevel[]; allowedDepartmentIds?: string[]; allowedEmployeeIds?: string[] }
  ): Promise<{ ok: boolean; camera: CctvCamera; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/cctv/cameras/${encodeURIComponent(id)}/access`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async pingCctvCamera(id: string): Promise<{ ok: boolean; latencyMs: number; camera: CctvCamera }> {
    return apiFetch(`/api/cctv/cameras/${encodeURIComponent(id)}/ping`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async recordCctvViewAudit(id: string, action: 'view_opened' | 'snapshot'): Promise<{ ok: boolean; recordedAt: string }> {
    return apiFetch(`/api/cctv/cameras/${encodeURIComponent(id)}/audit-view`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
  async fetchCctvEvents(): Promise<{ events: CctvBridgeEvent[]; connectedViewers: number }> {
    return apiFetch('/api/cctv/events', { cache: 'no-store' });
  },
  async fetchCctvBridgeConfig(): Promise<CctvBridgeConfigSummary> {
    return apiFetch('/api/cctv/bridge-config', { cache: 'no-store' });
  },
  async saveCctvBridgeConfig(payload: {
    relayBaseUrl?: string;
    bridgeType?: CctvBridgeType;
    token?: string;
  }): Promise<CctvBridgeConfigSummary> {
    return apiFetch('/api/cctv/bridge-config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async verifyCctvBridgeToken(token: string): Promise<{
    ok: boolean;
    verified: boolean;
    maskedToken?: string;
    verifiedAt: string;
    reason: string;
  }> {
    return apiFetch('/api/cctv/bridge-verify', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  // Ethical Idle-Time AI Coaching & Growth Queue
  async fetchGrowthOverview(): Promise<GrowthOverviewPayload> {
    return apiFetch('/api/growth/overview', { cache: 'no-store' });
  },
  async updateGrowthOptIn(enabled: boolean): Promise<GrowthOverviewPayload> {
    return apiFetch('/api/growth/opt-in', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  },
  async completeGrowthTraining(trainingId: string): Promise<{
    alreadyCompleted: boolean;
    awardedPoints: number;
    overview: GrowthOverviewPayload;
  }> {
    return apiFetch('/api/growth/training/complete', {
      method: 'POST',
      body: JSON.stringify({ trainingId }),
    });
  },
  async createGrowthDraft(payload: {
    kind: GrowthDraftKind;
    topic: string;
    title?: string;
    content?: string;
  }): Promise<{ draft: GrowthDraftRecord; overview: GrowthOverviewPayload }> {
    return apiFetch('/api/growth/drafts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async reviewGrowthDraft(
    draftId: string,
    payload: { action: 'approve' | 'return' | 'reject'; note?: string }
  ): Promise<{ draft: GrowthDraftRecord; overview: GrowthOverviewPayload }> {
    return apiFetch(`/api/growth/drafts/${encodeURIComponent(draftId)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async fetchGrowthMonthlyReport(month: string): Promise<SignedGrowthMonthlyReport> {
    return apiFetch(`/api/growth/report?month=${encodeURIComponent(month)}`, {
      cache: 'no-store',
    });
  },

  // Zero-Trust Staff Mail Setup & AI Task Triage (Passwordless Bridge)
  async fetchMailBridgeMe(): Promise<MailBridgeMePayload> {
    return apiFetch('/api/mail-bridge/me', { cache: 'no-store' });
  },
  async setupMailBridge(payload: {
    officialEmail: string;
    provider: MailBridgeProvider;
    signatureMode: 'html' | 'text';
    signatureText: string;
    signatureHtml: string;
  }): Promise<{
    account: MailBridgeAccountPublicView;
    issuedTokenFingerprint: string;
    bridgeNote: string;
  }> {
    return apiFetch('/api/mail-bridge/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async revokeMyMailBridgeToken(reason?: string): Promise<{ account: MailBridgeAccountPublicView }> {
    return apiFetch('/api/mail-bridge/me/revoke', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  async confirmMailBridgeDraft(draftId: string): Promise<{
    draft: MailBridgeDraftTask;
    request: ApprovalRequest;
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch(`/api/mail-bridge/drafts/${encodeURIComponent(draftId)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async dismissMailBridgeDraft(draftId: string): Promise<{ draft: MailBridgeDraftTask }> {
    return apiFetch(`/api/mail-bridge/drafts/${encodeURIComponent(draftId)}/dismiss`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async fetchAdminMailBridgeTokens(): Promise<{ tokens: MailBridgeAdminTokenView[] }> {
    return apiFetch('/api/mail-bridge/admin/tokens', { cache: 'no-store' });
  },
  async revokeAdminMailBridgeToken(
    userId: string,
    reason?: string
  ): Promise<{ token: MailBridgeAdminTokenView }> {
    return apiFetch(`/api/mail-bridge/admin/tokens/${encodeURIComponent(userId)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  async fetchMailBridgeTemplates(): Promise<{
    templates: CannedEmailTemplate[];
    builtInTemplates?: CannedEmailTemplate[];
  }> {
    return apiFetch('/api/mail-bridge/templates', { cache: 'no-store' });
  },
  async loadPrebuiltMailBridgeTemplates(templateId?: string): Promise<{
    templates: CannedEmailTemplate[];
    builtInTemplates: CannedEmailTemplate[];
    addedCount: number;
    skippedCount: number;
  }> {
    return apiFetch('/api/mail-bridge/templates/load-prebuilt', {
      method: 'POST',
      body: JSON.stringify(templateId ? { templateId } : {}),
    });
  },
  async saveMailBridgeTemplate(payload: {
    id?: string;
    name: string;
    category: CannedTemplateCategory;
    color?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate';
    tags?: string[];
    subject: string;
    body: string;
  }): Promise<{ template: CannedEmailTemplate }> {
    return apiFetch('/api/mail-bridge/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async importMailBridgeTemplates(payload: {
    rawJson?: string;
    templates?: unknown[];
    mode: 'merge' | 'replace';
  }): Promise<{
    templates: CannedEmailTemplate[];
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
    rejected: Array<{ index: number; error: string }>;
    mode: 'merge' | 'replace';
  }> {
    return apiFetch('/api/mail-bridge/templates/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async recordMailBridgeTemplateUse(
    id: string,
    action: TemplateUsageAction,
  ): Promise<{ template: CannedEmailTemplate }> {
    return apiFetch(`/api/mail-bridge/templates/${encodeURIComponent(id)}/use`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
  async deleteMailBridgeTemplate(id: string): Promise<{ deletedId: string }> {
    return apiFetch(`/api/mail-bridge/templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Unified System Email & WhatsApp Communications Hub
  async fetchCommsStatus(): Promise<{
    emailConfigured: boolean;
    emailProvider: 'resend' | 'relay' | 'none';
    whatsappConfigured: boolean;
    whatsappPhoneLabel: string | null;
    accessibleMailboxes: Array<{
      email: string;
      label: string;
      kind: 'personal' | 'department';
      departmentId: string | null;
    }>;
  }> {
    return apiFetch('/api/comms/status', { cache: 'no-store' });
  },
  async fetchCommsEmailMessages(params?: { mailbox?: string; folder?: 'all' | 'inbox' | 'sent' }): Promise<{
    messages: Array<{
      id: string;
      threadId: string;
      direction: 'inbound' | 'outbound';
      mailboxEmail: string;
      departmentId: string | null;
      fromEmail: string;
      fromName: string;
      toEmail: string;
      subject: string;
      bodyText: string;
      status: 'sent' | 'received' | 'queued_local' | 'failed';
      deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
      providerNote: string | null;
      externalMessageId: string | null;
      ownerUserId: string | null;
      readByUserIds: string[];
      createdAt: string;
    }>;
    accessibleMailboxes: Array<{
      email: string;
      label: string;
      kind: 'personal' | 'department';
      departmentId: string | null;
    }>;
  }> {
    const qs = new URLSearchParams();
    if (params?.mailbox) qs.set('mailbox', params.mailbox);
    if (params?.folder) qs.set('folder', params.folder);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/api/comms/email/messages${suffix}`, { cache: 'no-store' });
  },
  async sendCommsEmail(payload: {
    fromMailbox: string;
    toEmail: string;
    subject: string;
    bodyText: string;
    threadId?: string;
  }): Promise<{
    message: {
      id: string;
      threadId: string;
      direction: 'inbound' | 'outbound';
      mailboxEmail: string;
      departmentId: string | null;
      fromEmail: string;
      fromName: string;
      toEmail: string;
      subject: string;
      bodyText: string;
      status: 'sent' | 'received' | 'queued_local' | 'failed';
      deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
      providerNote: string | null;
      externalMessageId: string | null;
      ownerUserId: string | null;
      readByUserIds: string[];
      createdAt: string;
    };
    emailConfigured: boolean;
    emailProvider: 'resend' | 'relay' | 'none';
  }> {
    return apiFetch('/api/comms/email/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async markCommsEmailRead(id: string): Promise<void> {
    await apiFetch(`/api/comms/email/messages/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  },
  async fetchCommsWhatsappMessages(contactPhone?: string): Promise<{
    messages: Array<{
      id: string;
      contactPhone: string;
      contactName: string;
      direction: 'inbound' | 'outbound';
      bodyText: string;
      status: 'sent' | 'received' | 'queued_local' | 'failed';
      deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
      providerNote: string | null;
      externalMessageId: string | null;
      departmentId: string | null;
      senderUserId: string | null;
      senderName: string | null;
      createdAt: string;
    }>;
  }> {
    const suffix = contactPhone ? `?contactPhone=${encodeURIComponent(contactPhone)}` : '';
    return apiFetch(`/api/comms/whatsapp/messages${suffix}`, { cache: 'no-store' });
  },
  async sendCommsWhatsapp(payload: {
    contactPhone: string;
    contactName?: string;
    bodyText: string;
  }): Promise<{
    message: {
      id: string;
      contactPhone: string;
      contactName: string;
      direction: 'inbound' | 'outbound';
      bodyText: string;
      status: 'sent' | 'received' | 'queued_local' | 'failed';
      deliveryMode: 'live_provider' | 'queued_local' | 'inbound_webhook';
      providerNote: string | null;
      externalMessageId: string | null;
      departmentId: string | null;
      senderUserId: string | null;
      senderName: string | null;
      createdAt: string;
    };
    waMeUrl: string | null;
    whatsappConfigured: boolean;
  }> {
    return apiFetch('/api/comms/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async fetchWhatsappQuickTemplates(): Promise<{
    templates: Array<{
      id: string;
      ownerUserId: string;
      name: string;
      category: 'quote' | 'follow_up' | 'order_update' | 'dispatch' | 'support' | 'general';
      shortcut: string;
      body: string;
      variables: string[];
      isBuiltIn?: boolean;
      updatedAt: string;
    }>;
    builtInTemplates: Array<{
      id: string;
      ownerUserId: string;
      name: string;
      category: 'quote' | 'follow_up' | 'order_update' | 'dispatch' | 'support' | 'general';
      shortcut: string;
      body: string;
      variables: string[];
      isBuiltIn?: boolean;
      updatedAt: string;
    }>;
  }> {
    return apiFetch('/api/comms/whatsapp/templates', { cache: 'no-store' });
  },
  async saveWhatsappQuickTemplate(payload: {
    id?: string;
    name: string;
    category: 'quote' | 'follow_up' | 'order_update' | 'dispatch' | 'support' | 'general';
    shortcut?: string;
    body: string;
  }): Promise<{
    template: {
      id: string;
      ownerUserId: string;
      name: string;
      category: 'quote' | 'follow_up' | 'order_update' | 'dispatch' | 'support' | 'general';
      shortcut: string;
      body: string;
      variables: string[];
      updatedAt: string;
    };
  }> {
    return apiFetch('/api/comms/whatsapp/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async deleteWhatsappQuickTemplate(id: string): Promise<{ deletedId: string }> {
    return apiFetch(`/api/comms/whatsapp/templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  // Rack Design & MD Release Studio
  async listDesignJobs(): Promise<{ jobs: RackDesignJob[] }> {
    return apiFetch('/api/design-studio/jobs', { cache: 'no-store' });
  },
  async createDesignJob(payload: {
    sourceLeadId?: string;
    clientName: string;
    companyName: string;
    clientEmail?: string;
    clientPhone?: string;
    projectTitle: string;
    siteLocation?: string;
    priority?: 'normal' | 'high' | 'urgent';
    dueDate?: string;
    designPrompt?: string;
    specs?: Partial<RackDesignSpecs>;
  }): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/design-studio/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async updateDesignSpecs(
    jobId: string,
    payload: {
      projectTitle?: string;
      siteLocation?: string;
      priority?: 'normal' | 'high' | 'urgent';
      dueDate?: string;
      designPrompt?: string;
      specs?: Partial<RackDesignSpecs>;
    },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/update-specs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async generateAiDesignDraft(
    jobId: string,
    payload: {
      customPrompt?: string;
      revisionFeedback?: string;
      aspectRatio?: '16:9' | '4:3' | '1:1' | '3:2';
      usePreviousImage?: boolean;
    },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload; modelUsed: string }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/generate-ai-draft`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async generateDesignBlueprint(
    jobId: string,
    payload?: { revisionContext?: string },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/generate-blueprint`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },
  async uploadDesignDraftImage(
    jobId: string,
    payload: { dataUrl: string; revisionContext?: string },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/upload-draft`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async sendDesignToClient(
    jobId: string,
    payload?: { expiresInDays?: number; note?: string },
  ): Promise<{ job: RackDesignJob; reviewUrl: string; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/send-to-client`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },
  async rotateDesignClientToken(
    jobId: string,
    payload?: { expiresInDays?: number },
  ): Promise<{ job: RackDesignJob; reviewUrl: string; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/rotate-token`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },
  async uploadDesignMasterFile(
    jobId: string,
    payload: {
      originalName: string;
      fileType: RackDesignMasterFile['fileType'];
      revisionLabel: string;
      notes?: string;
      dataUrl: string;
    },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/master-files`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async completeDesignEngineering(
    jobId: string,
    payload: {
      drawingRevision: string;
      safetyFactor: number;
      verifiedSteelWeightKg: number;
      engineeringNotes?: string;
      checklist: RackDesignChecklistItem[];
    },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/complete-engineering`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async saveDesignCosting(
    jobId: string,
    payload: {
      costing: RackDesignCosting;
      bomItems: RackDesignBomItem[];
      submitForMdApproval?: boolean;
    },
  ): Promise<{ job: RackDesignJob; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/costing`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async submitMdDesignDecision(
    jobId: string,
    payload: {
      decision: 'approve' | 'return_costing' | 'return_design' | 'reject';
      note?: string;
      overrideDiscountPct?: number | null;
      autoReleaseToFactory?: boolean;
    },
  ): Promise<{ job: RackDesignJob; createdOrders: ProductionWorkOrder[]; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/md-decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async releaseDesignToFactory(
    jobId: string,
  ): Promise<{ job: RackDesignJob; createdOrders: ProductionWorkOrder[]; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/design-studio/jobs/${encodeURIComponent(jobId)}/release-to-factory`, {
      method: 'POST',
    });
  },
  async fetchPublicDesignReview(token: string): Promise<{ review: PublicDesignReviewPayload }> {
    return apiFetch(`/api/public/design-review/${encodeURIComponent(token)}`, { cache: 'no-store' });
  },
  async submitPublicDesignResponse(
    token: string,
    payload: {
      action: 'request_revision' | 'approve_draft';
      clientName: string;
      category?: RackDesignRevisionCategory;
      message?: string;
    },
  ): Promise<{ review: PublicDesignReviewPayload }> {
    return apiFetch(`/api/public/design-review/${encodeURIComponent(token)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  // Procurement & Smart Vendor Studio
  async saveMarketBenchmark(payload: {
    id?: string;
    skuPrefix: string;
    itemName: string;
    category: VendorMaterialCategory;
    unit: MarketBenchmarkRate['unit'];
    marketMinBdt: number;
    marketAvgBdt: number;
    marketMaxBdt: number;
    sourceNote?: string;
  }): Promise<{ benchmark: MarketBenchmarkRate; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/procurement/benchmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async createPurchaseRequisition(payload: {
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
  }): Promise<{ requisition: PurchaseRequisition; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/procurement/requisitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async submitPrMdDecision(
    prId: string,
    payload: { decision: 'approve' | 'reject'; note?: string },
  ): Promise<{ requisition: PurchaseRequisition; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/requisitions/${encodeURIComponent(prId)}/md-decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async openProcurementRfq(
    prId: string,
  ): Promise<{ rfq: ProcurementRfq; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/requisitions/${encodeURIComponent(prId)}/open-rfq`, {
      method: 'POST',
    });
  },
  async submitRfqVendorQuote(
    rfqId: string,
    payload: {
      vendorId?: string;
      vendorName?: string;
      vendorCode?: string;
      unitPrices?: Record<string, number>;
      quotedSubtotalBdt?: number;
      freightBdt?: number;
      freightIncluded?: boolean;
      vatPct?: number;
      leadTimeDays: number;
      creditDays: number;
      paymentTerms?: string;
      warrantyMonths?: number;
      quotationRef?: string;
      notes?: string;
    },
  ): Promise<{ rfq: ProcurementRfq; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/quotes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async runRfqAiMarketAdvisor(
    rfqId: string,
  ): Promise<{ advice: RfqAiMarketAdvice; rfq: ProcurementRfq; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/ai-advisor`, {
      method: 'POST',
    });
  },
  async awardRfqToPo(
    rfqId: string,
    payload: {
      quoteId: string;
      overrideReason?: string;
      discountBdt?: number;
      notes?: string;
    },
  ): Promise<{ po: PurchaseOrder; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/award-po`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async submitPoMdDecision(
    poId: string,
    payload: { decision: 'approve' | 'return' | 'reject'; note?: string },
  ): Promise<{ po: PurchaseOrder; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/pos/${encodeURIComponent(poId)}/md-decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async issuePurchaseOrder(
    poId: string,
  ): Promise<{ po: PurchaseOrder; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/pos/${encodeURIComponent(poId)}/issue`, {
      method: 'POST',
    });
  },
  async recordGoodsReceipt(
    poId: string,
    payload: {
      challanNo: string;
      heatBatchNumber: string;
      receivedDate?: string;
      notes?: string;
      lines: Array<{
        sku: string;
        receivedQty: number;
        rejectedQty?: number;
        binLocation?: string;
        warehouseZone?: string;
      }>;
    },
  ): Promise<{ grn: GoodsReceiptNote; po: PurchaseOrder; qcInspection: QualityInspectionRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/pos/${encodeURIComponent(poId)}/grn`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async recordVendorInvoice(
    poId: string,
    payload: {
      id?: string;
      invoiceNo: string;
      invoiceDate?: string;
      dueDate?: string;
      invoiceAmountBdt: number;
      paidAmountBdt?: number;
      paymentReference?: string;
      notes?: string;
    },
  ): Promise<{ invoice: VendorInvoiceRecord; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/pos/${encodeURIComponent(poId)}/invoices`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async updateVendorRfqPortalConfig(
    config: Partial<import('../core/types').VendorRfqFormConfig>,
  ): Promise<{ config: import('../core/types').VendorRfqFormConfig; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/procurement/portal-config', {
      method: 'POST',
      body: JSON.stringify(config),
    });
  },
  async publishProcurementRfqToWebsite(
    rfqId: string,
    payload: { publishToWebsite: boolean; publicTenderNote?: string; closingDate?: string },
  ): Promise<{ rfq: ProcurementRfq; bootstrap: ErpBootstrapPayload }> {
    return apiFetch(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/publish`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async getPublicVendorRfqPortal(): Promise<{
    config: import('../core/types').VendorRfqFormConfig;
    openRfqs: import('../core/types').PublicVendorRfqSummary[];
  }> {
    const res = await fetch('/api/public/vendor-rfq');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || 'Could not load Vendor RFQ Portal.');
    }
    return json;
  },
  async submitPublicVendorRfq(
    rfqCode: string,
    payload: {
      vendorName: string;
      contactPerson: string;
      contactEmail: string;
      contactPhone: string;
      unitPrices: Record<string, number>;
      freightIncluded: boolean;
      freightBdt: number;
      vatPct: number;
      leadTimeDays: number;
      creditDays: number;
      paymentTerms: string;
      warrantyMonths: number;
      quotationRef: string;
      notes: string;
      customFieldValues: Record<string, string>;
      attachments: Array<{
        docRequirementId: string;
        docLabel: string;
        originalName: string;
        mimeType: string;
        dataUrl: string;
      }>;
      consentGiven: boolean;
      website_hp?: string;
    },
  ): Promise<{ ok: boolean; trackingRef: string; rfqCode: string; grandTotalBdt: number; attachmentCount: number }> {
    const res = await fetch(`/api/public/vendor-rfq/${encodeURIComponent(rfqCode)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || 'Could not submit quotation. Please review required fields.');
    }
    return json;
  },
  async downloadProcurementAttachment(rfqId: string, storedFilename: string, originalName: string): Promise<void> {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(
      `/api/procurement/rfqs/${encodeURIComponent(rfqId)}/attachments/${encodeURIComponent(storedFilename)}`,
      { headers },
    );
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error || 'Failed to download attachment.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = originalName || storedFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
