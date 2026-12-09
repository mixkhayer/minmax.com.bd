import {
  Announcement,
  ApprovalRequest,
  ApprovalRule,
  AuditLogEntry,
  BlogArticle,
  BrandKitConfig,
  BrochureAsset,
  CareerAttachment,
  CareerFormConfig,
  CaseStudyItem,
  CertificateItem,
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
  FaqEntry,
  IndustrySectorItem,
  InterCompanyTransaction,
  JobApplicant,
  JobOpening,
  Language,
  ManufacturingStageItem,
  NewsUpdateItem,
  NotificationItem,
  ProductCategoryNode,
  ProductItem,
  ProductionStage,
  ProductionWorkOrder,
  PublicSitePayload,
  QrScanEvent,
  QuoteTrackingRecord,
  RackComponentCategory,
  RackComponentItem,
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
  qrScanEvents: QrScanEvent[];
  vendorReliabilities?: VendorReliabilityRecord[];
  websiteHealth: WebsiteHealthReport;
  environment: string;
}

export interface DemoAccountHint {
  id: string;
  email: string;
  nameEn: string;
  nameBn: string;
  role: RoleLevel;
  positionTitleEn: string;
  departmentId: string;
}

const TOKEN_KEY = 'minmax_erp_session_token';
const PREF_KEY = 'minmax_ui_prefs';
const CONSENT_KEY = 'minmax_cookie_consent';

export interface UiPreferences {
  language: Language;
  currency: CurrencyCode;
  theme: ThemeMode;
  activeCompanyId: string;
  consolidatedMode: boolean;
}

function getToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token: string | null): void {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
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
    if (res.status === 401) {
      setToken(null);
    }
    const errMsg =
      parsed && typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Unexpected non-JSON response from ${url}`);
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
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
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

  hasSession(): boolean {
    return Boolean(getToken());
  },

  // Public Website APIs
  async fetchPublicSiteData(): Promise<PublicSitePayload> {
    return apiFetch('/api/public/site-data');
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

  async applyPublicCareer(payload: {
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
  }): Promise<{ ok: boolean; applicationId?: string; recipientEmail?: string }> {
    return apiFetch('/api/public/careers/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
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

  // Auth & Bootstrap
  async getDemoAccounts(): Promise<{ environment: string; accounts: DemoAccountHint[] }> {
    const res = await apiFetch<{ environment?: string; accounts?: DemoAccountHint[] }>('/api/auth/demo-accounts');
    return {
      environment: typeof res.environment === 'string' && res.environment ? res.environment : 'trial',
      accounts: Array.isArray(res.accounts) ? res.accounts : [],
    };
  },

  async login(email: string, password: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ session: { token: string }; bootstrap: ErpBootstrapPayload }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
    setToken(res.session.token);
    return res.bootstrap;
  },

  async switchDemoRole(employeeId: string): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ session: { token: string }; bootstrap: ErpBootstrapPayload }>(
      '/api/auth/switch-role',
      { method: 'POST', body: JSON.stringify({ employeeId }) }
    );
    setToken(res.session.token);
    return res.bootstrap;
  },

  clearSession(): void {
    setToken(null);
  },

  async logout(): Promise<void> {
    const token = getToken();
    setToken(null);
    if (!token) return;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Ignore network/expiry errors during sign-out; local session is already cleared.
    }
  },

  async fetchBootstrap(companyId = 'comp-rack', consolidated = false): Promise<ErpBootstrapPayload> {
    const q = new URLSearchParams({ companyId, consolidated: String(consolidated) }).toString();
    return apiFetch(`/api/bootstrap?${q}`);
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

  async uploadBrandLogo(payload: {
    variant: 'light' | 'dark' | 'icon';
    base64Data: string;
    filename: string;
  }): Promise<{ warnings: string[]; bootstrap: ErpBootstrapPayload }> {
    return apiFetch('/api/brand-kit/upload-logo', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Client Showcase Pipeline
  async uploadClientLogo(payload: {
    clientId?: string;
    base64Data: string;
    filename: string;
    mimeType?: string;
  }): Promise<{
    ok: boolean;
    format?: 'png' | 'jpg' | 'webp' | 'svg';
    width?: number;
    height?: number;
    sha256?: string;
    warnings: string[];
    sanitizedDataUrl: string;
    variants?: ClientShowcaseRecord['logoVariants'];
    bootstrap: ErpBootstrapPayload;
  }> {
    return apiFetch('/api/clients/upload-logo', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return res.bootstrap;
  },

  async saveFaq(faq: FaqEntry): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/faq', {
      method: 'POST',
      body: JSON.stringify(faq),
    });
    return res.bootstrap;
  },

  async saveArticle(article: BlogArticle): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/article', {
      method: 'POST',
      body: JSON.stringify(article),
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

  async saveBrochureAsset(item: BrochureAsset): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/cms/brochure', {
      method: 'POST',
      body: JSON.stringify(item),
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
    priority: 'normal' | 'high' | 'urgent';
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

  async resetDemoData(): Promise<ErpBootstrapPayload> {
    const res = await apiFetch<{ bootstrap: ErpBootstrapPayload }>('/api/demo/reset', {
      method: 'POST',
    });
    return res.bootstrap;
  },
};
