import {
  DEFAULT_BRAND_KIT,
  DEFAULT_CAREER_FORM_CONFIG,
  DEFAULT_COMPANIES,
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_FAQS,
} from '../config/company';
import { DEFAULT_EXCHANGE_RATES } from './currency';
import { DEFAULT_SITE_SETTINGS_EXTENSION } from './publicPortalSeeds';
import { Department, ErpAccessRole, ErpDatabaseState, OrgUnit, RoleLevel, SubDepartment } from './types';

export const ERP_ACCESS_ROLES: ErpAccessRole[] = [
  'MD',
  'ACCOUNTS',
  'MARKETING',
  'DESIGN',
  'FACTORY',
  'QC',
  'CLIENT',
];

export const ORG_UNITS: OrgUnit[] = ['HQ', 'FACTORY', 'EXTERNAL'];

export const ACCESS_ROLE_META: Record<
  ErpAccessRole,
  {
    labelEn: string;
    labelBn: string;
    defaultUnit: OrgUnit;
    mappedRoleLevel: RoleLevel;
    departmentId: string;
    descriptionEn: string;
  }
> = {
  MD: {
    labelEn: 'Managing Director',
    labelBn: 'ব্যবস্থাপনা পরিচালক',
    defaultUnit: 'HQ',
    mappedRoleLevel: 'MD',
    departmentId: 'dept-mgmt',
    descriptionEn: 'Full executive governance, RBAC administration, overrides, and audit oversight.',
  },
  ACCOUNTS: {
    labelEn: 'Accounts & Finance',
    labelBn: 'অর্থ ও হিসাব',
    defaultUnit: 'HQ',
    mappedRoleLevel: 'DEPT_HEAD',
    departmentId: 'dept-accounts',
    descriptionEn: 'Ledgers, cash/bank wallets, invoicing, payroll approvals, and commercial margins.',
  },
  MARKETING: {
    labelEn: 'Marketing & Sales',
    labelBn: 'মার্কেটিং ও বিক্রয়',
    defaultUnit: 'HQ',
    mappedRoleLevel: 'DEPT_HEAD',
    departmentId: 'dept-sales',
    descriptionEn: 'Leads, DRAFT_BRIEF submissions, client quotations, and public website CMS.',
  },
  DESIGN: {
    labelEn: 'Design & Engineering',
    labelBn: 'ডিজাইন ও ইঞ্জিনিয়ারিং',
    defaultUnit: 'HQ',
    mappedRoleLevel: 'DEPT_HEAD',
    departmentId: 'dept-eng',
    descriptionEn: 'RDR technical drawings, internal BOM/wastage review, and revision releases.',
  },
  FACTORY: {
    labelEn: 'Factory & Production',
    labelBn: 'কারখানা ও উৎপাদন',
    defaultUnit: 'FACTORY',
    mappedRoleLevel: 'SECTION_LEAD',
    departmentId: 'dept-prod',
    descriptionEn: 'Production job cards, QR floor tracking, raw store issues, and dispatch.',
  },
  QC: {
    labelEn: 'Quality Control',
    labelBn: 'মান নিয়ন্ত্রণ (কিউসি)',
    defaultUnit: 'FACTORY',
    mappedRoleLevel: 'DEPT_HEAD',
    departmentId: 'dept-qc',
    descriptionEn: 'Coating DFT checks, beam deflection inspections, NCR tracking, and release gates.',
  },
  CLIENT: {
    labelEn: 'External Client',
    labelBn: 'বহিঃস্থ ক্লায়েন্ট',
    defaultUnit: 'EXTERNAL',
    mappedRoleLevel: 'STAFF',
    departmentId: 'dept-sales',
    descriptionEn: 'Restricted client-safe portal: views approved layout previews and quotes only.',
  },
};

export function inferAccessRoleFromEmployee(emp: {
  accessRole?: ErpAccessRole;
  role: RoleLevel;
  departmentId?: string;
}): ErpAccessRole {
  if (emp.accessRole && ERP_ACCESS_ROLES.includes(emp.accessRole)) return emp.accessRole;
  if (emp.role === 'MD' || emp.role === 'DIRECTOR' || emp.role === 'IT_ADMIN') return 'MD';
  if (emp.departmentId === 'dept-accounts') return 'ACCOUNTS';
  if (emp.departmentId === 'dept-sales') return 'MARKETING';
  if (emp.departmentId === 'dept-eng') return 'DESIGN';
  if (emp.departmentId === 'dept-prod' || emp.departmentId === 'dept-mnt') return 'FACTORY';
  if (emp.departmentId === 'dept-qc') return 'QC';
  return 'MARKETING';
}

export function inferUnitFromAccessRole(role: ErpAccessRole, explicitUnit?: OrgUnit): OrgUnit {
  if (explicitUnit && ORG_UNITS.includes(explicitUnit)) return explicitUnit;
  return ACCESS_ROLE_META[role].defaultUnit;
}

export function isAdminProvisionerRole(role: RoleLevel, accessRole?: ErpAccessRole): boolean {
  return role === 'MD' || role === 'IT_ADMIN' || accessRole === 'MD';
}

export function buildBaseDepartments(nowIso: string): {
  departments: Department[];
  subDepartments: SubDepartment[];
} {
  const base = { createdAt: nowIso, updatedAt: nowIso, syncStatus: 'synced' as const };
  const companyId = 'comp-rack';
  const defs: Array<[string, string, string, string, string, string]> = [
    ['dept-mgmt', 'MGT', 'Management Office', 'ব্যবস্থাপনা দপ্তর', 'CC-100', 'Executive governance and corporate oversight.'],
    ['dept-accounts', 'ACC', 'Accounts & Finance', 'অর্থ ও হিসাব', 'CC-200', 'Ledgers, cash/bank wallets, billing, and payroll.'],
    ['dept-sales', 'SLS', 'Marketing & Sales', 'মার্কেটিং ও বিক্রয়', 'CC-300', 'Leads, quotations, client relations, and CMS.'],
    ['dept-eng', 'ENG', 'Engineering & Design', 'ডিজাইন ও ইঞ্জিনিয়ারিং', 'CC-400', 'Rack structural layout, RDR versions, and BOMs.'],
    ['dept-prod', 'PRD', 'Factory & Production', 'কারখানা ও উৎপাদন', 'CC-500', 'Gazipur plant fabrication, coating, and dispatch.'],
    ['dept-qc', 'QC', 'Quality Control', 'মান নিয়ন্ত্রণ', 'CC-600', 'Inspection gates, DFT tests, and NCR management.'],
    ['dept-hr', 'HR', 'HR & Administration', 'মানবসম্পদ ও প্রশাসন', 'CC-700', 'Staff onboarding, attendance, and facilities.'],
    ['dept-scm', 'SCM', 'Supply Chain & Store', 'সরবরাহ ও গুদাম', 'CC-800', 'Steel procurement, vendor SLAs, and store inventory.'],
  ];

  const departments: Department[] = defs.map(([id, code, nameEn, nameBn, costCenterCode, descriptionEn]) => ({
    ...base,
    id,
    companyId,
    code,
    nameEn,
    nameBn,
    headEmployeeId: null,
    costCenterCode,
    annualBudgetBdt: 0,
    descriptionEn,
  }));

  return { departments, subDepartments: [] };
}

/**
 * Clean Zero Trust production initialization.
 * ZERO demo/mock users, ZERO sample wallets, ZERO fake RDR/requests/leads/orders.
 */
export function createCleanProductionState(nowIso = new Date().toISOString()): ErpDatabaseState {
  const { departments, subDepartments } = buildBaseDepartments(nowIso);
  const companies = DEFAULT_COMPANIES.map((c) => ({
    ...c,
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced' as const,
  }));

  return {
    version: '2.0.0',
    lastUpdated: nowIso,
    companyProfile: { ...DEFAULT_COMPANY_PROFILE },
    brandKit: {
      ...DEFAULT_BRAND_KIT,
      colors: { ...DEFAULT_BRAND_KIT.colors },
      templates: DEFAULT_BRAND_KIT.templates.map((t) => ({ ...t })),
    },
    companies,
    interCompanyTransactions: [],
    departments,
    subDepartments,
    employees: [],
    approvalRules: [],
    requests: [],
    auditLogs: [],
    notifications: [],
    announcements: [],
    exchangeRates: [...DEFAULT_EXCHANGE_RATES],
    siteSettings: {
      ...DEFAULT_SITE_SETTINGS_EXTENSION,
      siteTitle: 'MinMax Rack Industry Ltd. — Industrial Warehouse Racking Systems',
      metaDescription:
        'ISO-aligned heavy-duty pallet racking, mezzanine floors, and industrial storage systems engineered in Bangladesh.',
      heroHeadlineEn: 'Engineered Industrial Racking Systems for High-Density Warehouses',
      heroHeadlineBn: 'আধুনিক ওয়্যারহাউজের জন্য নির্ভরযোগ্য ইন্ডাস্ট্রিয়াল র‍্যাকিং সিস্টেম',
      heroSubEn: 'Custom-fabricated in Gazipur. Precision load ratings, powder-coated finish, and nationwide installation.',
      heroSubBn: 'গাজীপুরে নিজস্ব কারখানায় তৈরি, নিখুঁত লোড ক্যাপাসিটি এবং সারাদেশে ইনস্টলেশন সুবিধা।',
      clientShowcasePublicEnabled: false,
      analyticsConversionCount: 0,
      consentTextEn: 'I consent to MinMax Rack Industry Ltd. processing this inquiry.',
      consentTextBn: 'আমি মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লি.-কে এই তথ্য প্রক্রিয়াকরণের সম্মতি দিচ্ছি।',
      monthlyCapacityTons: '420+ Tons / mo',
      factoryFloorAreaSqft: '48,000 sq. ft. (Hotapara, Gazipur)',
      cncLinesCount: '4 Roll-Forming & CNC Press Brake Lines',
      powderCoatingSpec: '7-Tank Chemical Pre-Treatment · 65–85 µm Epoxy-Polyester',
    } as ErpDatabaseState['siteSettings'],
    productCategories: [],
    products: [],
    clients: [],
    caseStudies: [],
    certificates: [],
    blogArticles: [],
    jobOpenings: [],
    jobApplicants: [],
    careerFormConfig: { ...DEFAULT_CAREER_FORM_CONFIG },
    faqs: DEFAULT_FAQS.map((f, idx) => ({
      ...f,
      id: `faq-${idx + 1}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced' as const,
    })),
    leads: [],
    quoteTrackers: [],
    userLocations: [],
    rackComponents: [],
    productionOrders: [],
    rackDesignJobs: [],
    qrScanEvents: [],
    vendorReliabilities: [],
    marketBenchmarks: [],
    purchaseRequisitions: [],
    procurementRfqs: [],
    purchaseOrders: [],
    goodsReceipts: [],
    vendorInvoices: [],
    storageSolutions: [],
    industrySectors: [],
    manufacturingStages: [],
    newsUpdates: [],
    brochures: [],
    customerComplaints: [],
    financeAccounts: [],
    financeEntries: [],
    qualityInspections: [],
    payrollPolicies: [],
    attendanceRecords: [],
    meetings: [],
    chatMessages: [],
    commandMonitorLogs: [],
  };
}
