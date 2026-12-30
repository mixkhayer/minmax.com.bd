import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  ClipboardList,
  DraftingCompass,
  Factory,
  FilePlus2,
  FileText,
  Mail,
  Package,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Department, Language, ModuleId } from '../core/types';
import { canAccessModule } from '../core/rbac';
import { ErpBootstrapPayload } from '../services/storageService';

interface OfficeDepartmentHubProps {
  data: ErpBootstrapPayload;
  language: Language;
  onNavigate: (mod: ModuleId) => void;
  onOpenNewRequest: () => void;
}

interface DepartmentDeskConfig {
  unit: 'hq' | 'factory' | 'both';
  locationEn: string;
  locationBn: string;
  summaryEn: string;
  summaryBn: string;
  primaryModule: ModuleId;
  metricValue: string;
  icon: React.ComponentType<{ className?: string }>;
  workflows: Array<{
    module: ModuleId;
    labelEn: string;
    labelBn: string;
  }>;
}

const CANONICAL_DEPT_ORDER = [
  'dept-mgmt',
  'dept-hr',
  'dept-accounts',
  'dept-sales',
  'dept-eng',
  'dept-scm',
  'dept-prod',
  'dept-qc',
];

export const OfficeDepartmentHub: React.FC<OfficeDepartmentHubProps> = ({
  data,
  language,
  onNavigate,
  onOpenNewRequest,
}) => {
  const isBn = language === 'bn';
  const [unitFilter, setUnitFilter] = useState<'all' | 'hq' | 'factory'>('all');

  const {
    pendingApprovals,
    activeOrders,
    openNcrCount,
    activeLeads,
    totalAccounts,
    totalRackSkus,
    totalRackJobs,
    openJobsCount,
    openPrCount,
  } = useMemo(() => {
    let pending = 0;
    for (const r of data.requests || []) {
      if (r.status === 'pending') pending += 1;
    }
    let orders = 0;
    for (const o of data.productionOrders || []) {
      if (o.stage !== 'Completed') orders += 1;
    }
    let ncr = 0;
    for (const q of data.qualityInspections || []) {
      if (q.result === 'fail' || q.result === 'ncr_open') ncr += 1;
    }
    let leads = 0;
    for (const l of data.leads || []) {
      if (l.status === 'new' || l.status === 'qualified') leads += 1;
    }
    let jobs = 0;
    for (const j of data.jobOpenings || []) {
      if (j.publishedToWeb) jobs += 1;
    }
    let prs = 0;
    for (const p of data.purchaseRequisitions || []) {
      if (p.status !== 'closed' && p.status !== 'received') prs += 1;
    }
    return {
      pendingApprovals: pending,
      activeOrders: orders,
      openNcrCount: ncr,
      activeLeads: leads,
      totalAccounts: (data.financeAccounts || []).length,
      totalRackSkus: (data.rackComponents || []).length,
      totalRackJobs: (data.rackDesignJobs || []).length,
      openJobsCount: jobs,
      openPrCount: prs,
    };
  }, [
    data.requests,
    data.productionOrders,
    data.qualityInspections,
    data.leads,
    data.financeAccounts,
    data.rackComponents,
    data.rackDesignJobs,
    data.jobOpenings,
    data.purchaseRequisitions,
  ]);

  const employeeMap = useMemo(
    () => new Map((data.employees || []).map((e) => [e.id, e])),
    [data.employees]
  );

  const staffCountByDept = useMemo(() => {
    const counts = new Map<string, number>();
    for (const emp of data.employees || []) {
      if (emp.status === 'exited') continue;
      counts.set(emp.departmentId, (counts.get(emp.departmentId) || 0) + 1);
    }
    return counts;
  }, [data.employees]);

  const subDeptsByDept = useMemo(() => {
    const map = new Map<string, typeof data.subDepartments>();
    for (const sd of data.subDepartments || []) {
      const list = map.get(sd.departmentId) || [];
      list.push(sd);
      map.set(sd.departmentId, list);
    }
    return map;
  }, [data.subDepartments]);

  const deskConfigMap = useMemo<Record<string, DepartmentDeskConfig>>(
    () => ({
      'dept-mgmt': {
        unit: 'hq',
        locationEn: 'Uttara Corporate HQ',
        locationBn: 'উত্তরা কর্পোরেট এইচকিউ',
        summaryEn:
          'Executive governance, approvals, meetings, corporate comms, IT systems, and RBAC security.',
        summaryBn:
          'নির্বাহী পরিচালনা, অনুমোদন, মিটিং, অফিস যোগাযোগ, আইটি সিস্টেম ও নিরাপত্তা নিয়ন্ত্রণ।',
        primaryModule: 'requests',
        metricValue: isBn ? `${pendingApprovals} অপেক্ষমাণ` : `${pendingApprovals} pending`,
        icon: ClipboardList,
        workflows: [
          { module: 'requests', labelEn: 'Approvals', labelBn: 'অনুমোদন' },
          { module: 'meetings', labelEn: 'MD Meetings', labelBn: 'এমডি মিটিং' },
          { module: 'reports', labelEn: 'Reports', labelBn: 'রিপোর্ট' },
          { module: 'audit-log', labelEn: 'Audit Log', labelBn: 'অডিট লগ' },
          { module: 'chat', labelEn: 'Live Chat', labelBn: 'লাইভ চ্যাট' },
          { module: 'mail-bridge', labelEn: 'Mail Bridge', labelBn: 'মেইল ব্রিজ' },
          { module: 'growth-queue', labelEn: 'AI Growth Queue', labelBn: 'গ্রোথ কিউ' },
          { module: 'notifications', labelEn: 'Inbox Alerts', labelBn: 'বিজ্ঞপ্তি' },
          { module: 'users-rbac', labelEn: 'Users & RBAC', labelBn: 'ব্যবহারকারী' },
          { module: 'integrations', labelEn: 'Antigravity', labelBn: 'অ্যান্টিগ্র্যাভিটি' },
          { module: 'settings', labelEn: 'Settings', labelBn: 'সেটিংস' },
        ],
      },
      'dept-hr': {
        unit: 'both',
        locationEn: 'HQ & Gazipur Plant',
        locationBn: 'এইচকিউ ও গাজীপুর প্ল্যান্ট',
        summaryEn:
          'Employee directory, org chart, payroll, attendance, hiring, office admin, and document vault.',
        summaryBn:
          'কর্মী তালিকা, অর্গ চার্ট, বেতন, হাজিরা, নিয়োগ, অফিস প্রশাসন ও নথিপত্র ভাণ্ডার।',
        primaryModule: 'hr',
        metricValue: isBn ? `${openJobsCount} নিয়োগ` : `${openJobsCount} open jobs`,
        icon: Users,
        workflows: [
          { module: 'hr', labelEn: 'HR & Payroll', labelBn: 'এইচআর ও বেতন' },
          { module: 'employees', labelEn: 'Directory', labelBn: 'তালিকা' },
          { module: 'org-chart', labelEn: 'Org Chart', labelBn: 'অর্গ চার্ট' },
          { module: 'admin', labelEn: 'Admin Desk', labelBn: 'প্রশাসন' },
          { module: 'documents', labelEn: 'Document Vault', labelBn: 'নথিপত্র' },
          { module: 'location-tracker', labelEn: 'Field Check-In', labelBn: 'লোকেশন' },
        ],
      },
      'dept-accounts': {
        unit: 'hq',
        locationEn: 'Uttara Corporate HQ',
        locationBn: 'উত্তরা কর্পোরেট এইচকিউ',
        summaryEn:
          'HQ bank wallets, Gazipur petty cash, billing, receivables, payables, vouchers, and tax/VAT.',
        summaryBn:
          'এইচকিউ ব্যাংক ওয়ালেট, পেটি ক্যাশ, বিলিং, প্রাপ্য, প্রদেয়, ভাউচার ও ভ্যাট/ট্যাক্স।',
        primaryModule: 'finance',
        metricValue: isBn ? `${totalAccounts} অ্যাকাউন্ট` : `${totalAccounts} accounts`,
        icon: Wallet,
        workflows: [
          { module: 'finance', labelEn: 'Ledger & Cash', labelBn: 'লেজার ও ক্যাশ' },
          { module: 'requests', labelEn: 'Payment Gates', labelBn: 'পেমেন্ট গেট' },
          { module: 'reports', labelEn: 'Statements', labelBn: 'স্টেটমেন্ট' },
        ],
      },
      'dept-sales': {
        unit: 'hq',
        locationEn: 'Uttara Corporate HQ',
        locationBn: 'উত্তরা কর্পোরেট এইচকিউ',
        summaryEn:
          'Enterprise inquiries, CRM pipeline, quotations, corporate branding, and public website CMS.',
        summaryBn:
          'ক্লায়েন্ট ইনকোয়ারি, সিআরএম, কোটেশন ট্র্যাকিং, ব্র্যান্ডিং ও ওয়েবসাইট সিএমএস।',
        primaryModule: 'sales',
        metricValue: isBn ? `${activeLeads} লিড` : `${activeLeads} leads`,
        icon: TrendingUp,
        workflows: [
          { module: 'sales', labelEn: 'CRM & Clients', labelBn: 'সিআরএম' },
          { module: 'website-cms', labelEn: 'Website CMS', labelBn: 'ওয়েব সিএমএস' },
          { module: 'brand-kit', labelEn: 'BrandKit', labelBn: 'ব্র্যান্ডকিট' },
        ],
      },
      'dept-eng': {
        unit: 'both',
        locationEn: 'HQ & Gazipur Plant',
        locationBn: 'এইচকিউ ও গাজীপুর প্ল্যান্ট',
        summaryEn:
          'Rack Design & Release (CAD), FEA load ratings, tolerances, and internal BOM releases.',
        summaryBn:
          'র‍্যাক ডিজাইন ও রিলিজ, লোড ক্যালকুলেশন, টলারেন্স ও বিওএম রিলিজ।',
        primaryModule: 'design-studio',
        metricValue: isBn ? `${totalRackJobs} ডিজাইন` : `${totalRackJobs} jobs`,
        icon: DraftingCompass,
        workflows: [
          { module: 'design-studio', labelEn: 'Design & Release', labelBn: 'ডিজাইন ও রিলিজ' },
          { module: 'org-chart', labelEn: 'Team Structure', labelBn: 'টিম কাঠামো' },
        ],
      },
      'dept-prod': {
        unit: 'factory',
        locationEn: 'Hotapara, Gazipur Plant',
        locationBn: 'হোতাপাড়া, গাজীপুর প্ল্যান্ট',
        summaryEn:
          'Batch work orders, welding & powder coating, pallet QR labels, dispatch, and CCTV bridge.',
        summaryBn:
          'ওয়ার্ক অর্ডার, ফ্যাব্রিকেশন ও কোটিং, প্যালেট কিউআর, ডিসপ্যাচ ও সিসিটিভি মনিটরিং।',
        primaryModule: 'production',
        metricValue: isBn ? `${activeOrders} অর্ডার` : `${activeOrders} orders`,
        icon: Factory,
        workflows: [
          { module: 'production', labelEn: 'MES & Pallet QR', labelBn: 'উৎপাদন ও কিউআর' },
          { module: 'cctv-monitor', labelEn: 'CCTV Bridge', labelBn: 'সিসিটিভি' },
        ],
      },
      'dept-qc': {
        unit: 'factory',
        locationEn: 'Hotapara, Gazipur Plant',
        locationBn: 'হোতাপাড়া, গাজীপুর প্ল্যান্ট',
        summaryEn:
          'Incoming coil inspection, DFT coating thickness checks, deflection tests, and NCR release gates.',
        summaryBn:
          'আগত কাঁচামাল পরীক্ষা, DFT কোটিং চেক, লোড টেস্ট ও এনসিআর রিলিজ গেট।',
        primaryModule: 'quality',
        metricValue: `${openNcrCount} NCR`,
        icon: ShieldCheck,
        workflows: [
          { module: 'quality', labelEn: 'Quality Control', labelBn: 'মান নিয়ন্ত্রণ' },
          { module: 'reports', labelEn: 'QC Reports', labelBn: 'কিউসি রিপোর্ট' },
        ],
      },
      'dept-scm': {
        unit: 'both',
        locationEn: 'HQ & Central Store',
        locationBn: 'এইচকিউ ও সেন্ট্রাল স্টোর',
        summaryEn:
          'PR/RFQ/PO procurement desk, vendor comparison, raw steel coils, and QR bin inventory.',
        summaryBn:
          'PR/RFQ/PO ক্রয় ডেস্ক, ভেন্ডর তুলনা, র-স্টিল স্টোর ও কিউআর ইনভেন্টরি।',
        primaryModule: 'procurement',
        metricValue: isBn
          ? `${totalRackSkus} SKU · ${openPrCount} PR`
          : `${totalRackSkus} SKUs · ${openPrCount} PR`,
        icon: Package,
        workflows: [
          { module: 'procurement', labelEn: 'Procurement', labelBn: 'প্রকিউরমেন্ট' },
          { module: 'supply-chain', labelEn: 'Store & QR', labelBn: 'স্টোর ও কিউআর' },
        ],
      },
    }),
    [
      isBn,
      pendingApprovals,
      openJobsCount,
      totalAccounts,
      activeLeads,
      totalRackJobs,
      activeOrders,
      openNcrCount,
      totalRackSkus,
      openPrCount,
    ]
  );

  const visibleDepartments = useMemo(() => {
    const sorted = [...(data.departments || [])].sort((a: Department, b: Department) => {
      const ia = CANONICAL_DEPT_ORDER.indexOf(a.id);
      const ib = CANONICAL_DEPT_ORDER.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.nameEn.localeCompare(b.nameEn);
    });

    return sorted
      .map((dept) => {
        const cfg: DepartmentDeskConfig = deskConfigMap[dept.id] || {
          unit: 'hq',
          locationEn: dept.costCenterCode || 'Corporate Unit',
          locationBn: dept.costCenterCode || 'কর্পোরেট ইউনিট',
          summaryEn: dept.descriptionEn || 'Department operations and assigned team workspace.',
          summaryBn: dept.descriptionEn || 'বিভাগীয় কার্যক্রম ও নির্ধারিত টিম ডেস্ক।',
          primaryModule: 'employees',
          metricValue: dept.code,
          icon: Building2,
          workflows: [
            { module: 'employees', labelEn: 'Directory', labelBn: 'তালিকা' },
            { module: 'org-chart', labelEn: 'Org Chart', labelBn: 'অর্গ চার্ট' },
          ],
        };
        const head = dept.headEmployeeId ? employeeMap.get(dept.headEmployeeId) : undefined;
        const staffCount = staffCountByDept.get(dept.id) || 0;
        const subs = subDeptsByDept.get(dept.id) || [];
        const workflows = cfg.workflows.filter((w) => canAccessModule(data.viewer as any, w.module));
        return { dept, cfg, head, staffCount, subs, workflows };
      })
      .filter((item) => unitFilter === 'all' || item.cfg.unit === 'both' || item.cfg.unit === unitFilter)
      .filter((item) => item.workflows.length > 0);
  }, [data.departments, deskConfigMap, employeeMap, staffCountByDept, subDeptsByDept, unitFilter, data.viewer]);

  const totalStaffCount = useMemo(
    () => (data.employees || []).filter((e) => e.status !== 'exited').length,
    [data.employees]
  );

  const quickActions: Array<{
    id: string;
    labelEn: string;
    labelBn: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    ...(!data.roleCapabilities.isReadOnly
      ? [
          {
            id: 'qa-req',
            labelEn: 'New Requisition',
            labelBn: 'নতুন আবেদন',
            icon: FilePlus2,
            onClick: onOpenNewRequest,
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'production')
      ? [
          {
            id: 'qa-prod',
            labelEn: 'Pallet QR Export',
            labelBn: 'প্যালেট কিউআর',
            icon: Factory,
            onClick: () => onNavigate('production'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'hr')
      ? [
          {
            id: 'qa-hr',
            labelEn: 'Attendance & HR',
            labelBn: 'হাজিরা ও এইচআর',
            icon: Building2,
            onClick: () => onNavigate('hr'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'meetings')
      ? [
          {
            id: 'qa-meet',
            labelEn: 'Schedule Meeting',
            labelBn: 'মিটিং নির্ধারণ',
            icon: Calendar,
            onClick: () => onNavigate('meetings'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'documents')
      ? [
          {
            id: 'qa-doc',
            labelEn: 'Document Vault',
            labelBn: 'নথিপত্র ভাণ্ডার',
            icon: FileText,
            onClick: () => onNavigate('documents'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'reports')
      ? [
          {
            id: 'qa-rep',
            labelEn: 'Reports & Export',
            labelBn: 'রিপোর্ট ও এক্সপোর্ট',
            icon: BarChart3,
            onClick: () => onNavigate('reports'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'growth-queue')
      ? [
          {
            id: 'qa-growth',
            labelEn: 'AI Growth Queue',
            labelBn: 'এআই গ্রোথ কিউ',
            icon: Sparkles,
            onClick: () => onNavigate('growth-queue'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'design-studio')
      ? [
          {
            id: 'qa-design',
            labelEn: 'Design & Release',
            labelBn: 'ডিজাইন ও রিলিজ',
            icon: DraftingCompass,
            onClick: () => onNavigate('design-studio'),
          },
        ]
      : []),
    ...(canAccessModule(data.viewer as any, 'mail-bridge')
      ? [
          {
            id: 'qa-mail',
            labelEn: 'Zero-Trust Mail',
            labelBn: 'জিরো-ট্রাস্ট মেইল',
            icon: Mail,
            onClick: () => onNavigate('mail-bridge'),
          },
        ]
      : []),
  ];

  return (
    <section
      data-testid="office-department-hub"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-6 lg:p-8 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--brand-interactive)]">
            {isBn
              ? `${(data.departments || []).length}টি মূল বিভাগ · ${(data.subDepartments || []).length}টি সাব-বিভাগ · ${totalStaffCount} জন কর্মী`
              : `${(data.departments || []).length} Main Departments · ${(data.subDepartments || []).length} Sub-Departments · ${totalStaffCount} Active Staff`}
          </p>
          <h2 className="text-lg sm:text-xl font-display font-bold text-[var(--text-primary)] tracking-tight">
            {isBn
              ? 'মূল বিভাগ, সাব-বিভাগ ও দৈনন্দিন কর্মপ্রবাহ'
              : 'Main Departments, Sub-Departments & Daily Workflows'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {isBn
              ? 'যোগাযোগ, আইটি ও নিরাপত্তা মূল Management Office-এর অধীনে; ডিজাইন আলাদা Engineering বিভাগে সাজানো হয়েছে।'
              : 'Comms, IT & RBAC sit under Management Office, and Design & Release sits under Engineering & Design.'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs shrink-0 self-start md:self-auto print:hidden">
          {(
            [
              { id: 'all', labelEn: 'All Units', labelBn: 'সব ইউনিট' },
              { id: 'hq', labelEn: 'Uttara HQ', labelBn: 'উত্তরা এইচকিউ' },
              { id: 'factory', labelEn: 'Gazipur Plant', labelBn: 'গাজীপুর প্ল্যান্ট' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setUnitFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                unitFilter === tab.id
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] font-semibold shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isBn ? tab.labelBn : tab.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Daily Quick Action Strip */}
      {quickActions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1 whitespace-nowrap">
            {isBn ? 'দ্রুত কাজ:' : 'Quick start:'}
          </span>
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.id}
                type="button"
                onClick={qa.onClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)] hover:border-[var(--brand-primary)]/50 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <Icon className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                <span>{isBn ? qa.labelBn : qa.labelEn}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Real Main Departments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-6 pt-1">
        {visibleDepartments.map(({ dept, cfg, head, staffCount, subs, workflows }) => {
          const Icon = cfg.icon;
          const openTarget = workflows.some((w) => w.module === cfg.primaryModule)
            ? cfg.primaryModule
            : workflows[0].module;
          const headName = head ? (isBn ? head.nameBn || head.nameEn : head.nameEn) : null;
          return (
            <div
              key={dept.id}
              data-testid={`dept-card-${dept.id}`}
              className="flex flex-col justify-between gap-4 pt-4 border-t border-[var(--border-subtle)]"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-display font-bold text-[var(--text-primary)] truncate">
                      {isBn ? dept.nameBn : dept.nameEn}
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-[var(--text-secondary)] shrink-0">
                    {dept.code}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">
                    {headName
                      ? `${isBn ? 'প্রধান:' : 'Head:'} ${headName}`
                      : isBn
                        ? 'প্রধান: নির্ধারিত হয়নি'
                        : 'Head: Unassigned'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap shrink-0">
                    {isBn ? `${staffCount} জন` : `${staffCount} staff`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">{isBn ? cfg.locationBn : cfg.locationEn}</span>
                  <span className="font-mono tabular-nums text-[var(--brand-interactive)] whitespace-nowrap shrink-0">
                    {cfg.metricValue}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isBn ? cfg.summaryBn : cfg.summaryEn}
                </p>

                {subs.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      {isBn ? `সাব-বিভাগ (${subs.length})` : `Sub-Departments (${subs.length})`}
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                      {subs.map((sd) => (
                        <li key={sd.id} className="truncate">
                          · {isBn ? sd.nameBn || sd.nameEn : sd.nameEn}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                  {workflows.map((wf) => (
                    <button
                      key={`${dept.id}-${wf.module}-${wf.labelEn}`}
                      type="button"
                      onClick={() => onNavigate(wf.module)}
                      className="text-[var(--text-secondary)] hover:text-[var(--brand-interactive)] hover:underline transition-colors whitespace-nowrap"
                    >
                      {isBn ? wf.labelBn : wf.labelEn}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(openTarget)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-interactive)] hover:gap-1.5 transition-all whitespace-nowrap"
                >
                  <span>{isBn ? 'বিভাগ খুলুন' : 'Open department'}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
