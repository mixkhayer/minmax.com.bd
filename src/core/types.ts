export type SyncStatus = 'synced' | 'pending' | 'offline';
export type Language = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light';
export type CurrencyCode = 'BDT' | 'USD' | 'EUR' | 'GBP' | 'AED';
export type DimensionUnit = 'mm' | 'in';
export type WeightUnit = 'kg' | 'lb';

export type RoleLevel =
  | 'MD'
  | 'DIRECTOR'
  | 'DEPT_HEAD'
  | 'SECTION_LEAD'
  | 'STAFF'
  | 'INTERNAL_AUDIT'
  | 'EXTERNAL_AUDITOR'
  | 'IT_ADMIN';

export type ErpAccessRole =
  | 'MD'
  | 'ACCOUNTS'
  | 'MARKETING'
  | 'DESIGN'
  | 'FACTORY'
  | 'QC'
  | 'CLIENT';

export type OrgUnit = 'HQ' | 'FACTORY' | 'EXTERNAL';

export type RequestType =
  | 'leave'
  | 'advance'
  | 'purchase_requisition'
  | 'expense_claim'
  | 'tool_material'
  | 'overtime'
  | 'transfer'
  | 'resignation'
  | 'complaint'
  | 'suggestion'
  | 'travel'
  | 'training'
  | 'id_card';

export type ApprovalActionType = 'submitted' | 'approved' | 'rejected' | 'returned' | 'escalated' | 'commented';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'returned' | 'cancelled';
export type StepStatus = 'waiting' | 'pending' | 'approved' | 'rejected' | 'returned' | 'skipped';
export type ApprovalMode = 'sequential' | 'parallel';

export type ModuleId =
  | 'home'
  | 'org-chart'
  | 'employees'
  | 'requests'
  | 'audit-log'
  | 'notifications'
  | 'settings'
  | 'brand-kit'
  | 'brand-test'
  | 'finance'
  | 'supply-chain'
  | 'production'
  | 'quality'
  | 'sales'
  | 'hr'
  | 'admin'
  | 'documents'
  | 'website-cms'
  | 'location-tracker'
  | 'command-monitor'
  | 'meetings'
  | 'chat'
  | 'reports'
  | 'integrations'
  | 'users-rbac'
  | 'cctv-monitor'
  | 'growth-queue'
  | 'mail-bridge'
  | 'design-studio'
  | 'procurement';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface CompanyEntity extends BaseEntity {
  code: string;
  nameEn: string;
  nameBn: string;
  legalName: string;
  sector: string;
  websiteUrl: string;
  hqAddress: string;
  factoryAddress: string;
  isPrimary: boolean;
  seeded: boolean;
  active: boolean;
}

export interface InterCompanyTransaction extends BaseEntity {
  fromCompanyId: string;
  toCompanyId: string;
  referenceNumber: string;
  description: string;
  amountBdt: number;
  eliminatedInConsolidation: boolean;
  transactionDate: string;
}

export interface DocumentTemplateConfig {
  id:
    | 'quotation'
    | 'proforma_invoice'
    | 'commercial_invoice'
    | 'sales_order'
    | 'purchase_order'
    | 'grn'
    | 'delivery_challan'
    | 'packing_list'
    | 'payslip'
    | 'experience_letter'
    | 'appointment_letter'
    | 'approval_print'
    | 'audit_pack_cover';
  title: string;
  headerSubtitle: string;
  footerText: string;
}

export interface BrandKitConfig {
  logoFullLightUrl: string;
  logoFullDarkUrl: string;
  logoIconUrl: string;
  logoNeedsUploadNotice: boolean;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    neutral: string;
    success: string;
    warning: string;
    danger: string;
  };
  documentHeaderText: string;
  documentFooterText: string;
  templates: DocumentTemplateConfig[];
}

export interface CompanyProfileConfig {
  brandName: string;
  brandNameBn: string;
  platformTitle: string;
  mainLegalEntity: string;
  alternateLegalName: string;
  taglineEn: string;
  taglineBn: string;
  positioningEn: string;
  positioningBn: string;
  summaryEn: string;
  summaryBn: string;
  completedProjects: string;
  projectsDiscrepancyNote: string;
  yearsExperience: string;
  isoCertification: string;
  countriesServed: string;
  hqAddress: string;
  factoryAddress: string;
  hotline: string;
  whatsappNumber: string;
  emails: {
    info: string;
    hr: string;
    accounts: string;
  };
  socialUrls: {
    facebook: string;
    linkedin: string;
    youtube: string;
    website: string;
  };
  dateFormat: 'DD-MM-YYYY';
  timezone: 'Asia/Dhaka';
  primaryKeywords: string[];
}

export interface Department extends BaseEntity {
  companyId: string;
  code: string;
  nameEn: string;
  nameBn: string;
  headEmployeeId: string | null;
  costCenterCode: string;
  annualBudgetBdt: number;
  descriptionEn: string;
}

export interface SubDepartment extends BaseEntity {
  companyId: string;
  departmentId: string;
  code: string;
  nameEn: string;
  nameBn: string;
  leadEmployeeId: string | null;
}

export interface Employee extends BaseEntity {
  companyId: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  email: string;
  phone: string;
  departmentId: string;
  subDepartmentId: string | null;
  positionTitleEn: string;
  positionTitleBn: string;
  role: RoleLevel;
  supervisorId: string | null;
  joinDate: string;
  status: 'active' | 'on_leave' | 'suspended' | 'exited';
  onLeave: boolean;
  delegateEmployeeId: string | null;
  leaveBalanceDays: number;
  salaryBdt: number;
  bankAccountMasked: string;
  nidMasked: string;
  location: string;
  kpiScore: number;
  accessExpiresAt?: string | null;
  isVacant?: boolean;
  showOnWebsite?: boolean;
  photoDataUrl?: string | null;
  bioEn?: string;
  bioBn?: string;
  credentials?: string;
  leadershipOrder?: number;
  accessRole?: ErpAccessRole;
  unit?: OrgUnit;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  mfaMethod?: 'PASSKEY' | 'TOTP' | null;
  passwordHash?: string;
  mfaSecret?: string;
  invitedBy?: string | null;
  invitedAt?: string | null;
  lastLoginAt?: string | null;
}

export interface ApprovalRuleStage {
  stageOrder: number;
  approverType: 'DIRECT_SUPERVISOR' | 'DEPT_HEAD' | 'ACCOUNTS_HEAD' | 'HR_HEAD' | 'MD';
  mode: ApprovalMode;
  slaHours: number;
}

export interface ApprovalRule extends BaseEntity {
  companyId: string;
  requestType: RequestType;
  labelEn: string;
  labelBn: string;
  minAmountBdt: number;
  maxAmountBdt: number | null;
  stages: ApprovalRuleStage[];
  active: boolean;
}

export interface ApprovalStep {
  id: string;
  stageOrder: number;
  mode: ApprovalMode;
  roleLabel: string;
  assignedApproverId: string;
  delegatedFromId: string | null;
  status: StepStatus;
  slaDeadline: string;
  actedById: string | null;
  actedAt: string | null;
  comment: string | null;
}

export interface ApprovalTimelineEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: RoleLevel;
  action: ApprovalActionType;
  comment: string;
}

export interface ApprovalRequest extends BaseEntity {
  companyId: string;
  requestNumber: string;
  type: RequestType;
  title: string;
  description: string;
  requesterId: string;
  departmentId: string;
  amount: number;
  currency: CurrencyCode;
  amountBdt: number;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: RequestStatus;
  currentStageOrder: number;
  steps: ApprovalStep[];
  timeline: ApprovalTimelineEvent[];
  attachmentNames: string[];
  escalatedCount: number;
}

export interface AuditLogEntry {
  id: string;
  sequence: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: RoleLevel;
  action:
    | 'CREATE'
    | 'UPDATE'
    | 'APPROVE'
    | 'REJECT'
    | 'RETURN'
    | 'ESCALATE'
    | 'LOGIN'
    | 'ROLE_SWITCH'
    | 'ORG_RESTRUCTURE'
    | 'EXPORT'
    | 'BACKUP_IMPORT'
    | 'POLICY_CHANGE'
    | 'CLIENT_SHOWCASE'
    | 'BRAND_UPDATE'
    | 'CMS_PUBLISH'
    | 'DELETE'
    | 'QR_SCAN';
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress: string;
  deviceInfo: string;
  oldValue: unknown;
  newValue: unknown;
  previousHash: string;
  hash: string;
}

export interface NotificationItem extends BaseEntity {
  recipientId: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  category: 'approval' | 'escalation' | 'announcement' | 'security' | 'sla_alert';
  read: boolean;
  linkModule: ModuleId;
  linkEntityId?: string;
}

export interface Announcement extends BaseEntity {
  companyId: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  authorId: string;
  pinned: boolean;
}

export interface ExchangeRate {
  currency: CurrencyCode;
  rateToBdt: number;
  effectiveDate: string;
}

export interface ProductCategoryNode {
  id: string;
  slug: string;
  parentId: string | null;
  nameEn: string;
  nameBn: string;
  order: number;
}

export interface ProductSpecRow {
  parameter: string;
  value: string;
  unit?: string;
  verificationStatus: 'verified' | 'Placeholder – verify';
}

export interface ProductItem extends BaseEntity {
  companyId: string;
  sku: string;
  slug: string;
  categorySlug: string;
  categoryPath: string[];
  nameEn: string;
  nameBn: string;
  shortDescEn: string;
  shortDescBn: string;
  featured: boolean;
  isPlaceholder: boolean;
  publishedToWeb: boolean;
  imageUrl: string | null;
  imageAlt: string;
  specs: ProductSpecRow[];
  applications: string[];
  prosCons: { pros: string[]; cons: string[] };
  selectionGuidance: string;
  seoTitle: string;
  seoDescription: string;
}

export type ClientPermissionMethod = 'email' | 'signed_form' | 'contract_clause' | 'verbal_confirmed';
export type ClientLogoStatus = 'draft' | 'pending_review' | 'published' | 'taken_down' | 'expired';

export interface LogoVariantSizes {
  w160: string;
  w320: string;
  w640: string;
}

export interface ClientLogoVariants {
  webp?: LogoVariantSizes;
  avif?: LogoVariantSizes;
  grayscaleUrl?: string;
  trimmed?: boolean;
  sharpnessScore?: number;
  originalMime?: string;
  processedAt?: string;
}

export interface ClientShowcaseRecord extends BaseEntity {
  companyId: string;
  customerCode: string;
  internalAccountName: string;
  displayName: string;
  showOnWebsite: boolean;
  status: ClientLogoStatus;
  isSampleDemo: boolean;
  logoDataUrl: string | null;
  logoFormat: 'png' | 'jpg' | 'webp' | 'svg' | null;
  logoWidth: number | null;
  logoHeight: number | null;
  logoSha256: string | null;
  logoContrastWarning: string | null;
  logoVariants?: ClientLogoVariants | null;
  logoSheet?: string;
  logoSheetNumber?: number;
  websiteUrl: string;
  country: string;
  industry: string;
  projectType: string;
  firstProjectYear: number;
  featured: boolean;
  displayOrder: number;
  confidentialNda: boolean;
  linkedCaseStudyId: string | null;
  testimonial: {
    quoteEn: string;
    quoteBn: string;
    authorName: string;
    authorRole: string;
  } | null;
  permission: {
    granted: boolean;
    method: ClientPermissionMethod | null;
    grantedBy: string;
    grantedDate: string;
    attachmentRef: string;
    expiryDate: string | null;
  };
  clickCount: number;
  takedownReason: string | null;
}

export interface CrmLead extends BaseEntity {
  companyId: string;
  leadNumber: string;
  source:
    | 'website_quote'
    | 'configurator'
    | 'layout_planner'
    | 'site_survey'
    | 'dealer_inquiry'
    | 'contact'
    | 'consultation';
  name: string;
  companyName: string;
  email: string;
  phone: string;
  country: string;
  productInterest: string;
  estimatedValueBdt: number | null;
  configSummary: string;
  notes: string;
  status: 'new' | 'qualified' | 'quoted' | 'won' | 'lost';
  assignedToId: string | null;
  consentGiven: boolean;
}

export type QuoteStage =
  | 'Received'
  | 'Engineering'
  | 'Quoted'
  | 'Order'
  | 'Production'
  | 'Delivery'
  | 'Installation';

export interface QuoteTrackingRecord extends BaseEntity {
  companyId: string;
  quoteNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  projectTitle: string;
  currentStage: QuoteStage;
  estimatedDispatchDate: string;
  lastUpdatedNote: string;
  totalAmountBdt: number;
}

export interface CaseStudyItem extends BaseEntity {
  slug: string;
  titleEn: string;
  titleBn: string;
  industry: string;
  location: string;
  storageGainMetric: string;
  durationDays: string;
  summaryEn: string;
  summaryBn: string;
  publishedToWeb: boolean;
  isPlaceholder: boolean;
}

export interface CertificateItem extends BaseEntity {
  code: string;
  titleEn: string;
  titleBn: string;
  issuer: string;
  validUntil: string;
  status: 'verified' | 'Placeholder – verify';
  publishedToWeb: boolean;
}

export type BlogWorkflowStatus = 'draft' | 'pending_md_approval' | 'published' | 'rejected';

export interface BlogArticle extends BaseEntity {
  slug: string;
  titleEn: string;
  titleBn: string;
  excerptEn: string;
  excerptBn: string;
  bodyEn: string;
  authorName: string;
  publishedAt: string;
  publishedToWeb: boolean;
  seoTitle: string;
  seoDescription: string;
  workflowStatus?: BlogWorkflowStatus;
  designatedAuthorId?: string | null;
  submittedById?: string | null;
  submittedByName?: string | null;
  approvedByMdId?: string | null;
  approvedByMdName?: string | null;
  approvedAt?: string | null;
  rejectionNote?: string | null;
}

export type CareerFieldType = 'text' | 'textarea' | 'number' | 'select' | 'url' | 'date';

export interface CareerCustomField {
  id: string;
  labelEn: string;
  labelBn: string;
  type: CareerFieldType;
  placeholder: string;
  required: boolean;
  enabled: boolean;
  options?: string[];
}

export interface CareerDocumentSlot {
  id: string;
  labelEn: string;
  labelBn: string;
  description: string;
  required: boolean;
  enabled: boolean;
  acceptedExtensions: string;
}

export interface CareerFormConfig {
  recipientEmail: string;
  headlineEn: string;
  headlineBn: string;
  subtextEn: string;
  subtextBn: string;
  allowGeneralApplication: boolean;
  allowExtraCandidateUploads: boolean;
  maxExtraUploads: number;
  maxFileSizeMb: number;
  customFields: CareerCustomField[];
  documentSlots: CareerDocumentSlot[];
}

export interface CareerAttachment {
  id: string;
  slotId: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface JobOpening extends BaseEntity {
  departmentId: string;
  titleEn: string;
  titleBn: string;
  location: string;
  employmentType: string;
  experienceRequired: string;
  requirements?: string[];
  salaryRange?: string;
  vacancies?: number;
  deadline?: string;
  publishedToWeb: boolean;
}

export interface JobApplicant extends BaseEntity {
  jobId: string;
  jobTitleSnapshot?: string;
  recipientEmail?: string;
  applicantName: string;
  email: string;
  phone: string;
  experienceYears: number;
  coverNote: string;
  customAnswers?: Record<string, string>;
  attachments?: CareerAttachment[];
  requirementChecklistMet?: boolean;
  reviewNotes?: string;
  status: 'applied' | 'shortlisted' | 'interview' | 'hired' | 'rejected';
}

export interface FaqEntry {
  id: string;
  questionEn: string;
  questionBn: string;
  answerEn: string;
  answerBn: string;
  category?: string;
  order: number;
  published: boolean;
}

export interface NewsUpdateItem extends BaseEntity {
  slug: string;
  titleEn: string;
  titleBn: string;
  category: 'Factory Milestone' | 'Project Handover' | 'Trade Fair' | 'Corporate Notice';
  summaryEn: string;
  summaryBn: string;
  bodyEn: string;
  bodyBn: string;
  publishedAt: string;
  featured: boolean;
  publishedToWeb: boolean;
}

export interface StorageSolutionItem extends BaseEntity {
  slug: string;
  titleEn: string;
  titleBn: string;
  summaryEn: string;
  summaryBn: string;
  idealForEn: string;
  idealForBn: string;
  loadRangeLabel: string;
  spaceGainLabel: string;
  linkedProductSlug: string;
  order: number;
  publishedToWeb: boolean;
}

export interface IndustrySectorItem extends BaseEntity {
  slug: string;
  nameEn: string;
  nameBn: string;
  detailEn: string;
  detailBn: string;
  recommendedSystems: string;
  loadProfile: string;
  order: number;
  publishedToWeb: boolean;
}

export interface ManufacturingStageItem {
  id: string;
  step: string;
  nameEn: string;
  nameBn: string;
  detailEn: string;
  detailBn: string;
  qcCheckpoint: string;
  order: number;
  publishedToWeb: boolean;
}

export interface BrochureAsset extends BaseEntity {
  companyId?: string;
  code: string;
  titleEn: string;
  titleBn: string;
  category: 'Corporate Profile' | 'Product Catalog' | 'Engineering Spec' | 'Safety & QC';
  summaryEn: string;
  summaryBn: string;
  technicalSpecsSummary?: string;
  version: string;
  fileSizeLabel: string;
  fileDataUrl: string | null;
  fileName: string | null;
  downloadCount: number;
  publishedToWeb: boolean;
}

export type ComplaintSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ComplaintStatus = 'open' | 'investigating' | 'action_in_progress' | 'resolved' | 'closed';

export interface CustomerComplaint extends BaseEntity {
  ticketNumber: string;
  customerName: string;
  companyName: string;
  email: string;
  phone: string;
  orderOrQuoteRef: string;
  category: string;
  severity: ComplaintSeverity;
  subject: string;
  description: string;
  status: ComplaintStatus;
  assignedDepartment: string;
  resolutionNote: string;
  resolvedAt: string | null;
}

export interface HeaderControlConfig {
  showTopTrustStrip: boolean;
  trustStripBadgeEn: string;
  trustStripBadgeBn: string;
  ctaLabelEn: string;
  ctaLabelBn: string;
  ctaPath: string;
  showErpPortalButton: boolean;
}

export interface HomeHeroSectionConfig {
  eyebrowEn: string;
  eyebrowBn: string;
  headlineEn: string;
  headlineBn: string;
  subheadlineEn: string;
  subheadlineBn: string;
  primaryCtaLabelEn: string;
  primaryCtaLabelBn: string;
  primaryCtaPath: string;
  secondaryCtaLabelEn: string;
  secondaryCtaLabelBn: string;
  secondaryCtaPath: string;
  heroImageUrl: string;
  heroBadgeLocation: string;
  heroBadgeIso: string;
}

export interface FooterControlConfig {
  brandSummaryEn: string;
  brandSummaryBn: string;
  showPlantAddress: boolean;
  showConcernsColumn: boolean;
  copyrightText: string;
  legalNoteEn: string;
  legalNoteBn: string;
}

export interface SiteSettings {
  clientPublishMode: 'marketing_review_first' | 'auto_publish_with_permission';
  showTeamOnWebsite: boolean;
  showSampleClientsInTrial: boolean;
  showFactoryLiveSection: boolean;
  analyticsConversionCount: number;
  newsletterSubscribersCount: number;
  monthlyCapacityTons?: string;
  factoryFloorAreaSqft?: string;
  cncLinesCount?: string;
  powderCoatingSpec?: string;
  aboutMissionEn?: string;
  aboutMissionBn?: string;
  aboutVisionEn?: string;
  aboutVisionBn?: string;
  engineeringStandardsEn?: string;
  engineeringStandardsBn?: string;
  qualityPolicyEn?: string;
  qualityPolicyBn?: string;
  complaintSlaHours?: number;
  consultationSlots?: string[];
  showNewsSection?: boolean;
  showBrochuresPage?: boolean;
  showConsultationBooking?: boolean;
  showComplaintsPortal?: boolean;
  commanderProfile?: ExecutiveCommanderProfile;
  headerControl?: HeaderControlConfig;
  heroSection?: HomeHeroSectionConfig;
  footerControl?: FooterControlConfig;
}

export interface ExecutiveCommanderProfile {
  sectionTitleEn: string;
  sectionTitleBn: string;
  nameEn: string;
  nameBn: string;
  titleEn: string;
  titleBn: string;
  badgeLabel: string;
  quoteEn: string;
  quoteBn: string;
  bioEn: string;
  bioBn: string;
  photoDataUrl: string | null;
  showOnHome: boolean;
  showOnLeadership: boolean;
  updatedAt: string;
}

export type FinanceAccountType = 'bank' | 'cash' | 'petty_cash';
export type FinanceApprovalStatus = 'not_required' | 'pending_md' | 'md_approved' | 'rejected';

export interface FinanceAccount extends BaseEntity {
  companyId: string;
  name: string;
  type: FinanceAccountType;
  openingBalanceBdt: number;
  active: boolean;
  notes?: string;
}

export type FinanceEntryType = 'invoice_ar' | 'bill_ap' | 'expense' | 'collection' | 'journal' | 'transfer';
export type FinanceEntryStatus = 'draft' | 'posted' | 'settled' | 'void';

export interface FinanceEntry extends BaseEntity {
  entryNumber: string;
  companyId: string;
  type: FinanceEntryType;
  counterpartyName: string;
  category: string;
  referenceNo: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  amountBdt: number;
  vatBdt: number;
  status: FinanceEntryStatus;
  dueDate: string;
  settledAt: string | null;
  accountId?: string | null;
  accountName?: string | null;
  accountType?: FinanceAccountType | null;
  toAccountId?: string | null;
  toAccountName?: string | null;
  approvalStatus?: FinanceApprovalStatus;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  mdApprovalLockReason?: string | null;
  createdById: string;
  createdByName: string;
}

export type QcInspectionStage =
  | 'Incoming Steel'
  | 'Roll Forming & Punch'
  | 'Welding & Fabrication'
  | 'Powder Coating DFT'
  | 'Load & Deflection Test'
  | 'Final Release';

export type QcResultStatus = 'pass' | 'conditional' | 'fail' | 'ncr_open' | 'capa_closed';

export interface QualityInspectionRecord extends BaseEntity {
  inspectionNo: string;
  companyId: string;
  workOrderId: string | null;
  workOrderNo: string;
  complaintId: string | null;
  componentSku: string;
  batchNo: string;
  stage: QcInspectionStage;
  coatingMicronAvg: number | null;
  deflectionMm: number | null;
  loadTestedKg: number | null;
  result: QcResultStatus;
  inspectorId: string;
  inspectorName: string;
  ncrSummary: string;
  capaAction: string;
  attachmentDataUrl: string | null;
  attachmentName: string | null;
  publishSummaryToWeb: boolean;
}

export interface UserLocationRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeNameEn: string;
  employeeNameBn: string;
  employeeRole: RoleLevel;
  companyId: string;
  departmentId: string;
  departmentNameEn: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  trackingMode: 'gps_auto' | 'manual_checkin';
  note: string;
  deviceInfo: string;
  capturedAt: string;
}

export type RackComponentCategory =
  | 'Upright Frame'
  | 'Box Beam'
  | 'Step Beam'
  | 'Diagonal Brace'
  | 'Base Plate'
  | 'Wire Mesh Deck'
  | 'Guard Rail'
  | 'Mezzanine Decking';

export type RackInventoryStatus = 'in_stock' | 'low_stock' | 'dispatched' | 'qc_hold' | 'consumed';

export interface RackComponentItem extends BaseEntity {
  companyId: string;
  sku: string;
  qrCodeId: string;
  nameEn: string;
  nameBn: string;
  category: RackComponentCategory;
  warehouseZone: string;
  binLocation: string;
  heatBatchNumber: string;
  stockQty: number;
  reorderLevel: number;
  unit: 'pcs' | 'sets' | 'kg';
  status: RackInventoryStatus;
  lastScannedAt: string | null;
  lastScannedBy: string | null;
  linkedProductId?: string | null;
  linkedProductSlug?: string | null;
  linkedClientId?: string | null;
  linkedClientName?: string | null;
}

export type ProductionStage =
  | 'Queued'
  | 'Cutting'
  | 'Bending'
  | 'Welding'
  | 'Powder Coating'
  | 'Assembly'
  | 'QC Passed'
  | 'Completed';

export interface ProductionWorkOrder extends BaseEntity {
  companyId: string;
  workOrderNo: string;
  qrCodeId: string;
  componentSku: string;
  componentName: string;
  quoteNumber: string;
  targetQty: number;
  completedQty: number;
  scrapQty: number;
  stage: ProductionStage;
  workCenter: string;
  assignedLeadId: string | null;
  dueDate: string;
  lastScannedAt: string | null;
  lastScannedBy: string | null;
}

export interface QrScanEvent {
  id: string;
  module: 'supply-chain' | 'production';
  qrCodeId: string;
  targetId: string;
  sku: string;
  actionSummary: string;
  previousState: string;
  nextState: string;
  actorId: string;
  actorName: string;
  deviceInfo: string;
  scannedAt: string;
}

export type VendorMaterialCategory =
  | 'Steel Coil & Sections'
  | 'Coatings & Consumables'
  | 'Fasteners & Mesh';

export interface VendorReliabilityRecord extends BaseEntity {
  companyId: string;
  vendorCode: string;
  vendorName: string;
  materialCategory: VendorMaterialCategory;
  location: string;
  totalDeliveries: number;
  onTimeDeliveries: number;
  totalUnitsSupplied: number;
  defectiveUnits: number;
  onTimeDeliveryPct: number;
  defectRatePct: number;
  avgLeadTimeDays: number;
  lastDeliveryAt: string;
}

export interface ErpDatabaseState {
  version: string;
  lastUpdated: string;
  companies: CompanyEntity[];
  interCompanyTransactions: InterCompanyTransaction[];
  companyProfile: CompanyProfileConfig;
  brandKit: BrandKitConfig;
  siteSettings: SiteSettings;
  departments: Department[];
  subDepartments: SubDepartment[];
  employees: Employee[];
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
  jobOpenings: JobOpening[];
  jobApplicants: JobApplicant[];
  careerFormConfig?: CareerFormConfig;
  faqs: FaqEntry[];
  userLocations?: UserLocationRecord[];
  rackComponents?: RackComponentItem[];
  productionOrders?: ProductionWorkOrder[];
  rackDesignJobs?: RackDesignJob[];
  qrScanEvents?: QrScanEvent[];
  vendorReliabilities?: VendorReliabilityRecord[];
  marketBenchmarks?: MarketBenchmarkRate[];
  purchaseRequisitions?: PurchaseRequisition[];
  procurementRfqs?: ProcurementRfq[];
  purchaseOrders?: PurchaseOrder[];
  goodsReceipts?: GoodsReceiptNote[];
  vendorInvoices?: VendorInvoiceRecord[];
  vendorRfqFormConfig?: VendorRfqFormConfig;
  newsUpdates?: NewsUpdateItem[];
  storageSolutions?: StorageSolutionItem[];
  industrySectors?: IndustrySectorItem[];
  manufacturingStages?: ManufacturingStageItem[];
  brochures?: BrochureAsset[];
  customerComplaints?: CustomerComplaint[];
  financeAccounts?: FinanceAccount[];
  financeEntries?: FinanceEntry[];
  qualityInspections?: QualityInspectionRecord[];
  payrollPolicies?: PayrollPolicyComponent[];
  attendanceRecords?: AttendanceRecord[];
  biometricDevices?: BiometricDevice[];
  attendancePolicy?: AttendancePolicyConfig;
  biometricSyncLogs?: BiometricSyncLogEntry[];
  cctvCameras?: CctvCamera[];
  cctvBridgeEvents?: CctvBridgeEvent[];
  cctvBridgeConfig?: {
    relayBaseUrl: string;
    bridgeType: CctvBridgeType;
    updatedAt?: string;
    updatedBy?: string;
  };
  meetings?: MeetingRecord[];
  chatMessages?: ChatMessageRecord[];
  antigravityConfig?: {
    webhookUrl: string;
    active: boolean;
    maskedToken: string | null;
    tokenConfigured: boolean;
    tokenSource: 'env' | 'runtime' | 'none';
    tokenFingerprint?: string | null;
    healthStatus: 'Connected' | 'Disconnected' | 'Pending';
    lastPingAt?: string | null;
    lastPingStatus?: string | null;
    lastPingHttpStatus?: number | null;
    lastPingLatencyMs?: number | null;
    updatedAt?: string | null;
    updatedBy?: string | null;
  };
  commandMonitorLogs?: Array<{
    id: string;
    timestamp: string;
    companyId: string;
    module: string;
    command: string;
    referenceNo?: string;
    initiatedBy: string;
    routedTo: string;
    approvedBy: string;
    actionTaken: string;
    nextUser: string;
    status: 'Pending' | 'Approved' | 'Rejected' | 'Failed';
    progressPct: number;
    statusLabel: string;
    reason: string;
    actorId?: string;
    actorRole?: string;
    targetUserId?: string;
    unit?: string;
    history: string[];
  }>;
  growthOptIns?: Array<{
    employeeId: string;
    enabled: boolean;
    updatedAt: string;
  }>;
  growthMilestones?: Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    kind: 'completed_task' | 'sop_training' | 'approved_draft';
    title: string;
    referenceId: string;
    points: number;
    verifiedBy: string;
    completedAt: string;
  }>;
  growthDrafts?: Array<{
    id: string;
    authorId: string;
    authorName: string;
    authorRole: string;
    departmentId: string;
    kind: 'linkedin_post' | 'blog_article' | 'research_note';
    title: string;
    content: string;
    promptTopic: string;
    status: 'pending_review' | 'approved' | 'returned' | 'rejected';
    routedToGate: 'MARKETING_MD';
    reviewerId?: string;
    reviewerName?: string;
    reviewNote?: string;
    pointsAwarded: number;
    createdAt: string;
    updatedAt: string;
    reviewedAt?: string;
  }>;
  mailBridgeAccounts?: Array<{
    id: string;
    userId: string;
    userName: string;
    departmentId: string;
    officialEmail: string;
    provider: 'microsoft_graph' | 'apple_signin' | 'server_relay';
    signatureText: string;
    signatureHtml: string;
    signatureMode: 'html' | 'text';
    tokenHash: string;
    tokenFingerprint: string;
    tokenScopes: string[];
    status: 'active' | 'revoked';
    createdAt: string;
    updatedAt: string;
    revokedAt?: string | null;
    revokedBy?: string | null;
    revokeReason?: string | null;
    lastWebhookAt?: string | null;
  }>;
  commsEmailMessages?: Array<{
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
  commsWhatsappMessages?: Array<{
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
  commsWhatsappTemplates?: Array<{
    id: string;
    ownerUserId: string;
    name: string;
    category: 'quote' | 'follow_up' | 'order_update' | 'dispatch' | 'support' | 'general';
    shortcut: string;
    body: string;
    variables: string[];
    updatedAt: string;
  }>;
  mailBridgeDraftTasks?: Array<{
    id: string;
    ownerUserId: string;
    ownerEmail: string;
    eventId: string;
    senderEmail: string;
    subject: string;
    suggestedTitle: string;
    suggestedDescription: string;
    suggestedPriority: 'low' | 'normal' | 'high' | 'urgent';
    suggestedDeadline: string | null;
    confidenceLabel: 'High' | 'Medium' | 'Low';
    status: 'draft_pending_confirmation' | 'confirmed' | 'dismissed';
    confirmedRequestId?: string | null;
    receivedAt: string;
    updatedAt: string;
  }>;
  mailBridgeCannedTemplates?: Array<{
    id: string;
    ownerUserId: string;
    name: string;
    category: 'sales_rfq' | 'support_sla' | 'dispatch' | 'internal' | 'general';
    color?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate';
    tags?: string[];
    subject: string;
    body: string;
    variables: string[];
    updatedAt: string;
    usageCount?: number;
    quickReplyCount?: number;
    previewInsertCount?: number;
    copyCount?: number;
    lastUsedAt?: string | null;
  }>;
  processedClientEventIds?: string[];
  sequenceCounters?: Record<string, number>;
}

export interface PublicSitePayload {
  environment: string;
  companyProfile: CompanyProfileConfig;
  brandKit: BrandKitConfig;
  companies: CompanyEntity[];
  siteSettings: SiteSettings;
  categories: ProductCategoryNode[];
  products: ProductItem[];
  clients: Array<
    Pick<
      ClientShowcaseRecord,
      | 'id'
      | 'displayName'
      | 'logoDataUrl'
      | 'logoFormat'
      | 'logoVariants'
      | 'logoSheet'
      | 'logoSheetNumber'
      | 'websiteUrl'
      | 'country'
      | 'industry'
      | 'projectType'
      | 'firstProjectYear'
      | 'featured'
      | 'isSampleDemo'
      | 'linkedCaseStudyId'
      | 'testimonial'
    >
  >;
  caseStudies: CaseStudyItem[];
  certificates: CertificateItem[];
  blogArticles: BlogArticle[];
  newsUpdates?: NewsUpdateItem[];
  storageSolutions?: StorageSolutionItem[];
  industrySectors?: IndustrySectorItem[];
  manufacturingStages?: ManufacturingStageItem[];
  brochures?: BrochureAsset[];
  jobOpenings: JobOpening[];
  careerFormConfig?: CareerFormConfig;
  faqs: FaqEntry[];
  teamSpotlight: Array<{
    id: string;
    nameEn: string;
    nameBn: string;
    positionTitleEn: string;
    positionTitleBn: string;
    email: string;
    phone?: string;
    departmentNameEn: string;
    role?: RoleLevel;
    supervisorId?: string | null;
    supervisorNameEn?: string | null;
    supervisorNameBn?: string | null;
    supervisorTitleEn?: string | null;
    directReportCount?: number;
    unit?: OrgUnit;
    location?: string;
    photoDataUrl?: string | null;
    bioEn?: string;
    bioBn?: string;
    credentials?: string;
    leadershipOrder?: number;
  }>;
  factoryLiveStats: {
    monthlyCapacityTons: string;
    factoryFloorAreaSqft?: string;
    cncLinesCount?: string;
    powderCoatingSpec?: string;
    activeDepartments: number;
    completedProjects: string;
    countriesServed: string;
  };
}

export interface UserSession {
  token: string;
  employeeId: string;
  issuedAt: string;
  expiresAt: string;
}

export type PayrollPolicyComponentType = 'allowance' | 'deduction' | 'bonus';
export type PayrollPolicyFrequency = 'monthly' | 'festival' | 'on_demand';
export type PayrollPolicyCalcType = 'percentage_basic' | 'percentage_gross' | 'fixed_bdt' | 'kpi_slab';
export type TargetUnitGrade = 'HQ' | 'Factory / Worker' | 'All' | string;

export interface PayrollPolicyComponent extends BaseEntity {
  companyId: string;
  name: string;
  type: PayrollPolicyComponentType;
  targetUnit: TargetUnitGrade;
  calculationType: PayrollPolicyCalcType;
  amountOrRate: number;
  frequency: PayrollPolicyFrequency;
  effectiveDate: string;
  active: boolean;
  notes?: string;
}

export type AttendanceStatus = 'Present' | 'Late' | 'Early Out' | 'Absent';
export type ExplanationStatus =
  | 'none'
  | 'question_asked'
  | 'pending'
  | 'approved'
  | 'warning'
  | 'declined'
  | 'rejected';

export type BiometricLocation = 'HQ' | 'FACTORY';
export type BiometricMethod = 'fingerprint' | 'face' | 'fingerprint_face' | 'manual_override';
export type AttendanceDecision = 'none' | 'approved' | 'warning' | 'declined';

export interface BiometricDevice extends BaseEntity {
  companyId: string;
  code: string;
  name: string;
  location: BiometricLocation;
  zoneLabel: string;
  supportedMethods: Array<'fingerprint' | 'face'>;
  endpointHint?: string;
  brandOrModel?: string;
  ipOrHost?: string;
  serialNumber?: string;
  protocol?: 'webhook_push' | 'zkteco_adms' | 'hikvision_isapi';
  status: 'online' | 'offline' | 'maintenance';
  shiftStart: string;
  graceMinutes: number;
  lastSyncAt: string;
}

export interface BiometricSyncLogEntry {
  id: string;
  companyId: string;
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  location: BiometricLocation;
  method: BiometricMethod;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  punchType: 'check_in' | 'check_out' | 'sync';
  punchTime: string;
  date: string;
  evaluatedStatus: AttendanceStatus | 'Rejected';
  lateMinutes: number;
  source: 'webhook' | 'manual';
  status: 'accepted' | 'rejected';
  reason?: string;
  payloadPreview: Record<string, string | number | boolean | null>;
  receivedAt: string;
}

export interface AttendancePolicyConfig {
  hqShiftStart: string;
  factoryShiftStart: string;
  graceMinutes: number;
  workingDaysPerMonth: number;
  lateDeductionMode: 'per_day_fraction' | 'fixed_bdt';
  lateDeductionDayFraction: number;
  fixedLateDeductionBdt: number;
  absentDeductionDays: number;
  kpiPenaltyPerDeclinedLate: number;
  kpiPenaltyPerAbsent: number;
  kpiPenaltyPerWarning: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type CctvLocation = 'HQ' | 'FACTORY';
export type CctvProtocol = 'hls' | 'webrtc' | 'mjpeg' | 'snapshot' | 'preview';
export type CctvBridgeType = 'mediamtx' | 'go2rtc' | 'hikvision_nvr' | 'dahua_nvr' | 'ffmpeg_relay';
export type CctvCameraStatus = 'online' | 'intermittent' | 'offline';

export interface CctvCamera extends BaseEntity {
  companyId: string;
  code: string;
  name: string;
  location: CctvLocation;
  zoneLabel: string;
  nvrBrand: string;
  bridgeType: CctvBridgeType;
  channelNo: number;
  protocol: CctvProtocol;
  /** Safe browser-playable stream URL (http/https only; never contains raw RTSP passwords). */
  playbackUrl?: string;
  /** Sanitized display reference for the physical RTSP source (credentials masked server-side). */
  maskedRtspRef?: string;
  /** Local high-res preview frame URL used while relay stream is pending or unreachable. */
  previewImageUrl?: string;
  resolution: string;
  fps: number;
  audioEnabled: boolean;
  ptzSupported: boolean;
  recording: boolean;
  motionDetection: boolean;
  status: CctvCameraStatus;
  lastHeartbeatAt: string | null;
  lastLatencyMs?: number | null;
  /** Authorization ACL: which roles / departments / employee IDs may view this camera. */
  allowedRoles: RoleLevel[];
  allowedDepartmentIds?: string[];
  allowedEmployeeIds?: string[];
}

export interface CctvBridgeEvent {
  id: string;
  companyId: string;
  cameraId: string;
  cameraCode: string;
  cameraName: string;
  location: CctvLocation;
  eventType: 'heartbeat' | 'ping' | 'motion' | 'view_opened' | 'snapshot' | 'offline_alert' | 'config_updated';
  status: 'ok' | 'warning' | 'error';
  message: string;
  actorName?: string;
  latencyMs?: number | null;
  receivedAt: string;
}

export interface CctvBridgeConfigSummary {
  relayBaseUrl: string;
  bridgeType: CctvBridgeType;
  heartbeatWebhookUrl: string;
  tokenConfigured: boolean;
  tokenSource: 'env' | 'runtime' | 'none';
  maskedToken: string | null;
  lastHeartbeatAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}


export interface AttendanceRecord extends BaseEntity {
  employeeId: string;
  companyId: string;
  date: string;
  punchIn?: string;
  punchOut?: string;
  status: AttendanceStatus;
  explanationStatus: ExplanationStatus;
  explanationText?: string;
  supervisorId?: string;
  graceMinutesApplied?: number;
  // Biometric machine metadata (HQ & Factory Fingerprint + Face Scan)
  location?: BiometricLocation;
  deviceId?: string;
  deviceName?: string;
  verificationMethod?: BiometricMethod;
  lateMinutes?: number;
  // Late entry query -> staff answer workflow
  questionById?: string;
  questionByName?: string;
  questionText?: string;
  questionAskedAt?: string;
  answeredAt?: string;
  // 3-way authorized outcome: approved (0 deduction) | warning (0 deduction) | declined (deducts salary)
  decision?: AttendanceDecision;
  decisionById?: string;
  decisionByName?: string;
  decisionNote?: string;
  decisionAt?: string;
  warningIssued?: boolean;
  salaryDeductionBdt?: number;
  kpiImpact?: number;
}

export interface MeetingAttendee {
  employeeId: string;
  employeeName: string;
  confirmed: boolean;
  joinedAt?: string | null;
  audioMuted?: boolean;
  videoMuted?: boolean;
  inRoom?: boolean;
}

export interface MeetingRecord extends BaseEntity {
  companyId: string;
  title: string;
  agenda: string;
  scheduledAt: string;
  durationMinutes: number;
  createdById: string;
  createdByName: string;
  invitedEmployeeIds: string[];
  attendees: MeetingAttendee[];
  status: 'scheduled' | 'completed' | 'cancelled';
  locationOrLink: string;
  meetingMode?: 'audio' | 'video';
  roomCode?: string;
  liveActive?: boolean;
  endedAt?: string | null;
}

export interface ChatMessageRecord extends BaseEntity {
  companyId: string;
  senderId: string;
  senderName: string;
  senderRole: RoleLevel;
  senderDepartment: string;
  senderDesignation: string;
  senderPhone: string;
  senderAvatar?: string | null;
  text: string;
  channel: string;
  isMdMessage?: boolean;
}

export type RackDesignStatus =
  | 'intake'
  | 'ai_drafting'
  | 'awaiting_client_review'
  | 'client_revision'
  | 'client_approved'
  | 'final_design'
  | 'costing'
  | 'pending_md_approval'
  | 'md_returned'
  | 'md_approved'
  | 'rejected'
  | 'released_to_factory';

export type RackDesignSystemType =
  | 'Selective Pallet'
  | 'Drive-In / Drive-Through'
  | 'Heavy Duty Longspan'
  | 'Cantilever'
  | 'Mezzanine Floor'
  | 'Slotted Angle / Shelving';

export type RackDesignRevisionCategory =
  | 'height_levels'
  | 'aisle_width'
  | 'capacity_beam'
  | 'color_finish'
  | 'safety_guards'
  | 'layout_orientation'
  | 'other';

export interface RackDesignSpecs {
  systemType: RackDesignSystemType;
  warehouseLengthMm: number;
  warehouseWidthMm: number;
  clearHeightMm: number;
  aisleWidthMm: number;
  bays: number;
  rows: number;
  levels: number;
  bayWidthMm: number;
  rackDepthMm: number;
  loadPerLevelKg: number;
  steelGrade: 'Q235B' | 'S235JR' | 'S355JR';
  finishColor: string;
  deckingType: 'None (Open Pallet)' | 'Wire Mesh' | 'GI Steel Panel' | 'Timber / Plywood';
  safetyAccessories: string[];
  siteConstraints: string;
}

export interface RackDesignDraftVersion {
  version: number;
  source: 'gemini_ai' | 'blueprint_svg' | 'manual_upload';
  promptUsed: string;
  revisionContext?: string;
  watermarkedFilename: string;
  cleanFilename: string;
  mimeType: string;
  watermarkLabel: string;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
  modelName?: string;
}

export interface RackDesignFeedbackEntry {
  id: string;
  version: number;
  actor: 'client' | 'marketing' | 'design' | 'md';
  actorName: string;
  decision: 'revision_requested' | 'draft_approved' | 'internal_note' | 'sent_back' | 'md_approved' | 'rejected';
  category?: RackDesignRevisionCategory;
  message: string;
  createdAt: string;
}

export interface RackDesignMasterFile {
  id: string;
  filename: string;
  originalName: string;
  fileType: 'DWG' | 'STEP' | 'PDF_GA' | 'SLDASM' | 'CALC_SHEET' | 'OTHER';
  revisionLabel: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  notes?: string;
}

export interface RackDesignChecklistItem {
  id: string;
  labelEn: string;
  labelBn: string;
  checked: boolean;
  checkedBy?: string;
  checkedAt?: string;
}

export interface RackDesignBomItem {
  sku: string;
  name: string;
  qty: number;
  unit: 'pcs' | 'sets' | 'kg';
  unitCostBdt: number;
  workCenter: string;
}

export interface RackDesignCosting {
  steelWeightKg: number;
  steelRatePerKgBdt: number;
  powderCoatingBdt: number;
  fabricationLaborBdt: number;
  hardwareAccessoriesBdt: number;
  transportInstallBdt: number;
  overheadEngineeringBdt: number;
  proposedSellingPriceBdt: number;
  discountPct: number;
  discountBdt: number;
  vatPct: number;
  currency: CurrencyCode;
  paymentTerms: string;
  deliveryDays: number;
  validityDays: number;
  costingNotes: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface RackDesignJob extends BaseEntity {
  companyId: string;
  jobCode: string;
  sourceLeadId?: string | null;
  sourceType: 'manual_marketing' | 'crm_lead' | 'configurator';
  clientName: string;
  companyName: string;
  clientEmail: string;
  clientPhone: string;
  projectTitle: string;
  siteLocation: string;
  priority: 'normal' | 'high' | 'urgent';
  status: RackDesignStatus;
  specs: RackDesignSpecs;
  designPrompt: string;
  draftVersions: RackDesignDraftVersion[];
  activeDraftVersion: number;
  feedbackLog: RackDesignFeedbackEntry[];
  clientReviewToken?: string | null;
  clientReviewTokenExpiresAt?: string | null;
  clientApprovedAt?: string | null;
  clientApprovedByName?: string | null;
  clientApprovedVersion?: number | null;
  masterFiles: RackDesignMasterFile[];
  engineeringChecklist: RackDesignChecklistItem[];
  drawingRevision?: string;
  safetyFactor?: number;
  verifiedSteelWeightKg?: number;
  engineeringNotes?: string;
  engineeringCompletedBy?: string | null;
  engineeringCompletedAt?: string | null;
  bomItems: RackDesignBomItem[];
  costing: RackDesignCosting;
  mdDecisionBy?: string | null;
  mdDecisionAt?: string | null;
  mdDecisionNote?: string | null;
  mdOverrideDiscountPct?: number | null;
  releasedAt?: string | null;
  releasedBy?: string | null;
  linkedWorkOrderIds: string[];
  linkedWorkOrderNos: string[];
  assignedMarketingId?: string | null;
  assignedMarketingName?: string | null;
  assignedDesignerId?: string | null;
  assignedDesignerName?: string | null;
  dueDate?: string;
  revisionCount: number;
}

export interface PublicDesignReviewPayload {
  jobCode: string;
  projectTitle: string;
  companyName: string;
  clientName: string;
  siteLocation: string;
  status: RackDesignStatus;
  specs: RackDesignSpecs;
  activeDraftVersion: number;
  drafts: Array<{
    version: number;
    source: 'gemini_ai' | 'blueprint_svg' | 'manual_upload';
    previewUrl: string;
    watermarkLabel: string;
    createdAt: string;
    revisionContext?: string;
  }>;
  feedbackLog: Array<{
    id: string;
    version: number;
    actor: 'client' | 'marketing';
    actorName: string;
    decision: 'revision_requested' | 'draft_approved';
    category?: RackDesignRevisionCategory;
    message: string;
    createdAt: string;
  }>;
  clientApprovedAt?: string | null;
  clientApprovedByName?: string | null;
  clientApprovedVersion?: number | null;
  tokenExpiresAt?: string | null;
  /** Strictly customer-safe final quote shown ONLY after MD approval (never contains internal cost, steel rate, or margin). */
  approvedCustomerOffer?: {
    currency: CurrencyCode;
    quotedSubtotalBdt: number;
    discountPct: number;
    discountBdt: number;
    netBeforeVatBdt: number;
    vatPct: number;
    vatAmountBdt: number;
    grandTotalBdt: number;
    deliveryDays: number;
    validityDays: number;
    paymentTerms: string;
    mdApprovedAt: string;
  } | null;
}

/* ==========================================================================
   Procurement & Smart Vendor Studio (PR -> RFQ -> PO -> GRN -> 3-Way Match)
   ========================================================================== */

export interface MarketBenchmarkRate extends BaseEntity {
  companyId: string;
  skuPrefix: string;
  itemName: string;
  category: VendorMaterialCategory;
  unit: 'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm';
  marketMinBdt: number;
  marketAvgBdt: number;
  marketMaxBdt: number;
  lastHistoricalPaidBdt: number | null;
  sourceNote: string;
  effectiveDate: string;
}

export type PurchaseRequisitionStatus =
  | 'draft'
  | 'submitted'
  | 'pending_md_approval'
  | 'approved'
  | 'rfq_open'
  | 'po_issued'
  | 'received'
  | 'closed'
  | 'rejected';

export interface PurchaseRequisitionItem {
  id: string;
  sku: string;
  name: string;
  category: VendorMaterialCategory;
  unit: 'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm';
  requiredQty: number;
  inStockQty: number;
  shortfallQty: number;
  estimatedMarketRateBdt: number;
  estimatedTotalBdt: number;
  workCenter?: string;
}

export interface PurchaseRequisition extends BaseEntity {
  companyId: string;
  prCode: string;
  title: string;
  sourceType: 'design_studio' | 'low_stock' | 'manual';
  designJobId?: string | null;
  designJobCode?: string | null;
  clientCompanyName?: string | null;
  priority: 'normal' | 'high' | 'urgent';
  requiredByDate: string;
  status: PurchaseRequisitionStatus;
  items: PurchaseRequisitionItem[];
  estimatedTotalBdt: number;
  requestedById: string;
  requestedByName: string;
  departmentId: string;
  justification: string;
  requiresMdApproval: boolean;
  mdDecisionBy?: string | null;
  mdDecisionAt?: string | null;
  mdDecisionNote?: string | null;
  linkedRfqId?: string | null;
  linkedPoId?: string | null;
}

export interface RfqVendorQuoteLine {
  itemId: string;
  sku: string;
  unitPriceBdt: number;
  lineTotalBdt: number;
}

export interface RfqVendorQuote {
  id: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  unitTotalNote?: string;
  linePrices: RfqVendorQuoteLine[];
  quotedSubtotalBdt: number;
  freightBdt: number;
  freightIncluded: boolean;
  vatPct: number;
  grandTotalBdt: number;
  leadTimeDays: number;
  creditDays: number;
  paymentTerms: string;
  warrantyMonths: number;
  validUntil: string;
  quotationRef: string;
  notes: string;
  submittedAt: string;
  submittedVia?: 'internal' | 'public_website';
  trackingRef?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactPerson?: string;
  customFieldValues?: Record<string, string>;
  attachments?: RfqQuoteAttachment[];
}

export type VendorRfqFieldType = 'text' | 'email' | 'tel' | 'number' | 'select' | 'textarea';

export interface VendorRfqFormField {
  id: string;
  labelEn: string;
  labelBn: string;
  type: VendorRfqFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  active: boolean;
}

export interface VendorRfqDocRequirement {
  id: string;
  labelEn: string;
  labelBn: string;
  description?: string;
  required: boolean;
  acceptedFormats: string; // e.g. ".pdf,.png,.jpg"
  maxSizeMb: number;
  active: boolean;
}

export interface VendorRfqFormConfig {
  isPortalEnabled: boolean;
  portalTitleEn: string;
  portalTitleBn: string;
  introNoteEn: string;
  introNoteBn: string;
  termsNoteEn: string;
  termsNoteBn: string;
  requireEmailOtpNote?: string;
  customFields: VendorRfqFormField[];
  documentRequirements: VendorRfqDocRequirement[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface RfqQuoteAttachment {
  id: string;
  docRequirementId: string;
  docLabel: string;
  originalName: string;
  storedFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface PublicVendorRfqSummary {
  id: string;
  rfqCode: string;
  prCode: string;
  title: string;
  closingDate: string;
  publicTenderNote?: string;
  items: Array<{
    id: string;
    sku: string;
    name: string;
    category: VendorMaterialCategory;
    unit: 'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm';
    orderQty: number;
  }>;
  quotesCount: number;
}

export interface RfqVendorScoreBreakdown {
  quoteId: string;
  vendorId: string;
  vendorName: string;
  totalScore: number; // 0..100
  priceScore: number; // 0..100
  reliabilityScore: number; // 0..100
  qualityScore: number; // 0..100
  leadTimeScore: number; // 0..100
  creditScore: number; // 0..100
  marketVariancePct: number; // negative = cheaper than market avg
  marketPosition: 'below_market' | 'fair_market' | 'above_market';
  savingsVsMarketBdt: number;
  savingsVsHighestBdt: number;
  onTimeDeliveryPct: number | null;
  defectRatePct: number | null;
  riskFlags: string[];
  recommended: boolean;
  rank: number;
}

export interface RfqAiMarketAdvice {
  generatedAt: string;
  model: string;
  recommendedVendorName: string;
  summary: string;
  marketTrendNote: string;
  negotiationTargetNote: string;
  riskAssessment: string;
  sources: Array<{ url: string; title?: string }>;
}

export interface ProcurementRfq extends BaseEntity {
  companyId: string;
  rfqCode: string;
  prId: string;
  prCode: string;
  title: string;
  designJobCode?: string | null;
  status: 'open' | 'evaluated' | 'awarded' | 'cancelled';
  closingDate: string;
  items: PurchaseRequisitionItem[];
  quotes: RfqVendorQuote[];
  selectedQuoteId?: string | null;
  overrideReason?: string | null;
  aiMarketAdvice?: RfqAiMarketAdvice | null;
  linkedPoId?: string | null;
  publishToWebsite?: boolean;
  publicTenderNote?: string | null;
}

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_md_approval'
  | 'md_returned'
  | 'approved'
  | 'issued'
  | 'partially_received'
  | 'received'
  | 'closed'
  | 'rejected'
  | 'cancelled';

export interface PurchaseOrder extends BaseEntity {
  companyId: string;
  poCode: string;
  prId: string;
  prCode: string;
  rfqId?: string | null;
  rfqCode?: string | null;
  designJobId?: string | null;
  designJobCode?: string | null;
  clientCompanyName?: string | null;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  vendorLocation: string;
  items: Array<{
    sku: string;
    name: string;
    category: VendorMaterialCategory;
    unit: 'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm';
    orderedQty: number;
    receivedQty: number;
    unitPriceBdt: number;
    lineTotalBdt: number;
    marketBenchmarkBdt: number;
  }>;
  subtotalBdt: number;
  discountBdt: number;
  freightBdt: number;
  vatPct: number;
  vatAmountBdt: number;
  grandTotalBdt: number;
  benchmarkTotalBdt: number;
  savingsVsMarketBdt: number;
  deliveryDueDate: string;
  paymentTerms: string;
  creditDays: number;
  status: PurchaseOrderStatus;
  createdById: string;
  createdByName: string;
  isVendorOverride: boolean;
  overrideReason?: string | null;
  requiresMdApproval: boolean;
  mdApprovalReasons: string[];
  mdDecisionBy?: string | null;
  mdDecisionAt?: string | null;
  mdDecisionNote?: string | null;
  issuedAt?: string | null;
  quotationRef?: string | null;
  notes: string;
}

export interface GoodsReceiptLineItem {
  sku: string;
  name: string;
  category: VendorMaterialCategory;
  unit: 'kg' | 'pcs' | 'sets' | 'ltr' | 'sqm';
  orderedQty: number;
  receivedQty: number;
  rejectedQty: number;
  acceptedQty: number;
  unitPriceBdt: number;
  acceptedValueBdt: number;
  binLocation: string;
  warehouseZone: string;
}

export interface GoodsReceiptNote extends BaseEntity {
  companyId: string;
  grnCode: string;
  poId: string;
  poCode: string;
  designJobCode?: string | null;
  vendorId: string;
  vendorName: string;
  challanNo: string;
  heatBatchNumber: string;
  receivedDate: string;
  receivedById: string;
  receivedByName: string;
  onTimeDelivery: boolean;
  lines: GoodsReceiptLineItem[];
  totalAcceptedQty: number;
  totalRejectedQty: number;
  totalAcceptedValueBdt: number;
  linkedComponentIds: string[];
  linkedQcInspectionIds: string[];
  notes: string;
}

export interface VendorInvoiceRecord extends BaseEntity {
  companyId: string;
  invoiceNo: string;
  poId: string;
  poCode: string;
  vendorId: string;
  vendorName: string;
  invoiceDate: string;
  dueDate: string;
  invoiceAmountBdt: number;
  paidAmountBdt: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  paymentReference?: string | null;
  paidAt?: string | null;
  recordedById: string;
  recordedByName: string;
  notes: string;
  linkedFinanceEntryId?: string | null;
}



