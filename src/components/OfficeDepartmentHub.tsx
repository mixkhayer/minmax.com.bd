import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  Cctv,
  CheckSquare,
  ClipboardList,
  DraftingCompass,
  Factory,
  FilePlus2,
  FileText,
  Globe,
  Mail,
  MessageSquare,
  Network,
  Package,
  Palette,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { Language, ModuleId } from '../core/types';
import { canAccessModule } from '../core/rbac';
import { ErpBootstrapPayload } from '../services/storageService';

interface OfficeDepartmentHubProps {
  data: ErpBootstrapPayload;
  language: Language;
  onNavigate: (mod: ModuleId) => void;
  onOpenNewRequest: () => void;
}

interface DepartmentDesk {
  id: string;
  nameEn: string;
  nameBn: string;
  locationEn: string;
  locationBn: string;
  summaryEn: string;
  summaryBn: string;
  primaryModule: ModuleId;
  metricLabelEn: string;
  metricLabelBn: string;
  metricValue: string;
  icon: React.ComponentType<{ className?: string }>;
  workflows: Array<{
    module: ModuleId;
    labelEn: string;
    labelBn: string;
  }>;
}

export const OfficeDepartmentHub: React.FC<OfficeDepartmentHubProps> = ({
  data,
  language,
  onNavigate,
  onOpenNewRequest,
}) => {
  const isBn = language === 'bn';
  const [unitFilter, setUnitFilter] = useState<'all' | 'hq' | 'factory'>('all');

  const pendingApprovals = (data.requests || []).filter((r) => r.status === 'pending').length;
  const activeEmployees = (data.employees || []).filter((e) => e.status === 'active').length;
  const activeOrders = (data.productionOrders || []).filter((o) => o.stage !== 'Completed').length;
  const openNcrCount = (data.qualityInspections || []).filter(
    (q) => q.result === 'fail' || q.result === 'ncr_open'
  ).length;
  const activeLeads = (data.leads || []).filter(
    (l) => l.status === 'new' || l.status === 'qualified'
  ).length;
  const totalAccounts = (data.financeAccounts || []).length;
  const totalRackSkus = (data.rackComponents || []).length;
  const openJobsCount = (data.jobOpenings || []).filter((j) => j.publishedToWeb).length;

  const desks = useMemo<Array<DepartmentDesk & { unit: 'hq' | 'factory' | 'both' }>>(
    () => [
      {
        id: 'exec',
        unit: 'hq',
        nameEn: 'Executive & Governance',
        nameBn: 'নির্বাহী ও পরিচালনা পর্ষদ',
        locationEn: 'Uttara Corporate HQ',
        locationBn: 'উত্তরা কর্পোরেট এইচকিউ',
        summaryEn: 'Approvals, board meetings, reporting, and policy oversight across all sister concerns.',
        summaryBn: 'সব প্রতিষ্ঠানের অনুমোদন, বোর্ড মিটিং, রিপোর্ট ও নীতিমালা তদারকি।',
        primaryModule: 'requests',
        metricLabelEn: 'Pending approvals',
        metricLabelBn: 'অপেক্ষমাণ অনুমোদন',
        metricValue: String(pendingApprovals),
        icon: ClipboardList,
        workflows: [
          { module: 'requests', labelEn: 'Approvals', labelBn: 'অনুমোদন' },
          { module: 'meetings', labelEn: 'MD Meetings', labelBn: 'এমডি মিটিং' },
          { module: 'reports', labelEn: 'Reports', labelBn: 'রিপোর্ট' },
          { module: 'audit-log', labelEn: 'Audit Log', labelBn: 'অডিট লগ' },
        ],
      },
      {
        id: 'hr',
        unit: 'both',
        nameEn: 'People, HR & Attendance',
        nameBn: 'মানবসম্পদ ও উপস্থিতি',
        locationEn: 'HQ & Gazipur Plant',
        locationBn: 'এইচকিউ ও গাজীপুর প্ল্যান্ট',
        summaryEn: 'Employee directory, org hierarchy, biometric attendance, payroll, and hiring pipelines.',
        summaryBn: 'কর্মী তালিকা, অর্গ চার্ট, বায়োমেট্রিক হাজিরা, বেতন ও নিয়োগ কার্যক্রম।',
        primaryModule: 'hr',
        metricLabelEn: 'Active staff',
        metricLabelBn: 'সক্রিয় কর্মী',
        metricValue: `${activeEmployees} · ${openJobsCount} jobs`,
        icon: Users,
        workflows: [
          { module: 'hr', labelEn: 'HR & Payroll', labelBn: 'এইচআর ও বেতন' },
          { module: 'employees', labelEn: 'Directory', labelBn: 'তালিকা' },
          { module: 'org-chart', labelEn: 'Org Chart', labelBn: 'অর্গ চার্ট' },
          { module: 'location-tracker', labelEn: 'Field Check-In', labelBn: 'লোকেশন' },
        ],
      },
      {
        id: 'finance',
        unit: 'hq',
        nameEn: 'Finance & Accounts',
        nameBn: 'অর্থ ও হিসাববিভাগ',
        locationEn: 'Uttara HQ & Plant Cash',
        locationBn: 'উত্তরা এইচকিউ ও প্ল্যান্ট ক্যাশ',
        summaryEn: 'HQ bank wallets, Gazipur petty cash, bills, vouchers, and MD-gated payment execution.',
        summaryBn: 'এইচকিউ ব্যাংক ওয়ালেট, গাজীপুর পেটি ক্যাশ, বিল ও ভাউচার ব্যবস্থাপনা।',
        primaryModule: 'finance',
        metricLabelEn: 'Configured accounts',
        metricLabelBn: 'হিসাব অ্যাকাউন্ট',
        metricValue: String(totalAccounts),
        icon: Wallet,
        workflows: [
          { module: 'finance', labelEn: 'Ledger & Cash', labelBn: 'লেজার ও ক্যাশ' },
          { module: 'requests', labelEn: 'Payment Gates', labelBn: 'পেমেন্ট গেট' },
          { module: 'reports', labelEn: 'Statements', labelBn: 'স্টেটমেন্ট' },
        ],
      },
      {
        id: 'commercial',
        unit: 'hq',
        nameEn: 'Sales, CRM & Website',
        nameBn: 'সেলস, সিআরএম ও ওয়েবসাইট',
        locationEn: 'Uttara Corporate HQ',
        locationBn: 'উত্তরা কর্পোরেট এইচকিউ',
        summaryEn: 'Manage client inquiries, quote trackers, corporate branding, and live public website CMS.',
        summaryBn: 'ক্লায়েন্ট ইনকোয়ারি, কোটেশন ট্র্যাকিং, ব্র্যান্ডিং ও পাবলিক ওয়েবসাইট পরিচালনা।',
        primaryModule: 'sales',
        metricLabelEn: 'Active leads',
        metricLabelBn: 'সক্রিয় লিড',
        metricValue: String(activeLeads),
        icon: TrendingUp,
        workflows: [
          { module: 'design-studio', labelEn: 'Design Studio', labelBn: 'ডিজাইন স্টুডিও' },
          { module: 'sales', labelEn: 'CRM & Clients', labelBn: 'সিআরএম' },
          { module: 'website-cms', labelEn: 'Website CMS', labelBn: 'ওয়েব সিএমএস' },
          { module: 'brand-kit', labelEn: 'BrandKit', labelBn: 'ব্র্যান্ডকিট' },
        ],
      },
      {
        id: 'supply',
        unit: 'both',
        nameEn: 'Procurement, Store & Admin',
        nameBn: 'ক্রয়, গুদাম ও প্রশাসন',
        locationEn: 'Central Store & Facilities',
        locationBn: 'সেন্ট্রাল স্টোর ও ফ্যাসিলিটিজ',
        summaryEn: 'Steel coil inventory, QR bin tracking, vendor SLA reviews, documents, and office facilities.',
        summaryBn: 'স্টিল ইনভেন্টরি, কিউআর বিন ট্র্যাকিং, ভেন্ডর মূল্যায়ন, নথি ও অফিস প্রশাসন।',
        primaryModule: 'supply-chain',
        metricLabelEn: 'Tracked SKUs',
        metricLabelBn: 'ট্র্যাককৃত SKU',
        metricValue: String(totalRackSkus),
        icon: Package,
        workflows: [
          { module: 'procurement', labelEn: 'Procurement Studio', labelBn: 'প্রকিউরমেন্ট স্টুডিও' },
          { module: 'supply-chain', labelEn: 'Store & QR', labelBn: 'স্টোর ও কিউআর' },
          { module: 'admin', labelEn: 'Admin Desk', labelBn: 'প্রশাসন' },
          { module: 'documents', labelEn: 'Document Vault', labelBn: 'নথিপত্র' },
        ],
      },
      {
        id: 'factory',
        unit: 'factory',
        nameEn: 'Production, QC & Security',
        nameBn: 'উৎপাদন, মান নিয়ন্ত্রণ ও নিরাপত্তা',
        locationEn: 'Hotapara, Gazipur Plant',
        locationBn: 'হোতাপাড়া, গাজীপুর প্ল্যান্ট',
        summaryEn: 'Batch work orders, pallet QR labels, ISO DFT/load QA inspections, and live CCTV monitoring.',
        summaryBn: 'ওয়ার্ক অর্ডার, প্যালেট কিউআর লেবেল, আইএসও মান পরীক্ষা ও লাইভ সিসিটিভি মনিটরিং।',
        primaryModule: 'production',
        metricLabelEn: 'Active orders',
        metricLabelBn: 'সক্রিয় অর্ডার',
        metricValue: `${activeOrders} · ${openNcrCount} NCR`,
        icon: Factory,
        workflows: [
          { module: 'production', labelEn: 'MES & Pallet QR', labelBn: 'উৎপাদন ও কিউআর' },
          { module: 'quality', labelEn: 'Quality Control', labelBn: 'মান নিয়ন্ত্রণ' },
          { module: 'cctv-monitor', labelEn: 'CCTV Bridge', labelBn: 'সিসিটিভি' },
        ],
      },
      {
        id: 'comms',
        unit: 'both',
        nameEn: 'Office Collaboration & Comms',
        nameBn: 'অফিস যোগাযোগ ও সমন্বয়',
        locationEn: 'HQ & Factory Connected',
        locationBn: 'এইচকিউ ও কারখানা সংযুক্ত',
        summaryEn: 'Internal live chat rooms, scheduled MD reviews, Google Workspace files, and alerts.',
        summaryBn: 'টিম লাইভ চ্যাট, নির্ধারিত মিটিং, গুগল ওয়ার্কস্পেস ও তাৎক্ষণিক বিজ্ঞপ্তি।',
        primaryModule: 'chat',
        metricLabelEn: 'Departments online',
        metricLabelBn: 'সক্রিয় বিভাগ',
        metricValue: String((data.departments || []).length || 6),
        icon: MessageSquare,
        workflows: [
          { module: 'chat', labelEn: 'Live Chat', labelBn: 'লাইভ চ্যাট' },
          { module: 'meetings', labelEn: 'Meetings', labelBn: 'মিটিং' },
          { module: 'mail-bridge', labelEn: 'Zero-Trust Mail', labelBn: 'মেইল ব্রিজ' },
          { module: 'growth-queue', labelEn: 'AI Growth Queue', labelBn: 'গ্রোথ কিউ' },
          { module: 'notifications', labelEn: 'Inbox Alerts', labelBn: 'বিজ্ঞপ্তি' },
        ],
      },
      {
        id: 'it',
        unit: 'hq',
        nameEn: 'Systems, RBAC & Automation',
        nameBn: 'আইটি, নিরাপত্তা ও অটোমেশন',
        locationEn: 'Digital Operations Desk',
        locationBn: 'ডিজিটাল অপারেশনস ডেস্ক',
        summaryEn: 'User access control, immutable audit logs, Antigravity automation bridge, and preferences.',
        summaryBn: 'ব্যবহারকারী অনুমতি, অডিট লগ, অ্যান্টিগ্র্যাভিটি ব্রিজ ও সিস্টেম সেটিংস।',
        primaryModule: 'settings',
        metricLabelEn: 'System status',
        metricLabelBn: 'সিস্টেম অবস্থা',
        metricValue: 'RBAC Active',
        icon: ShieldCheck,
        workflows: [
          { module: 'users-rbac', labelEn: 'Users & RBAC', labelBn: 'ব্যবহারকারী' },
          { module: 'integrations', labelEn: 'Antigravity', labelBn: 'অ্যান্টিগ্র্যাভিটি' },
          { module: 'settings', labelEn: 'Preferences', labelBn: 'সেটিংস' },
        ],
      },
    ],
    [
      pendingApprovals,
      activeEmployees,
      openJobsCount,
      totalAccounts,
      activeLeads,
      totalRackSkus,
      activeOrders,
      openNcrCount,
      data.departments,
    ]
  );

  const visibleDesks = useMemo(
    () =>
      desks
        .filter((d) => unitFilter === 'all' || d.unit === 'both' || d.unit === unitFilter)
        .map((d) => ({
          ...d,
          workflows: d.workflows.filter((w) => canAccessModule(data.viewer as any, w.module)),
        }))
        .filter((d) => d.workflows.length > 0),
    [desks, unitFilter, data.viewer]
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
            labelEn: 'Design Studio',
            labelBn: 'ডিজাইন স্টুডিও',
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

  // Unused icons silenced cleanly if future quick links added
  void CheckSquare;
  void Globe;
  void Network;
  void Palette;
  void Radio;
  void Settings;
  void UserCog;
  void Cctv;

  return (
    <section
      data-testid="office-department-hub"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--brand-interactive)]">
            {isBn ? 'মিনম্যাক্স কর্পোরেট অফিস ও প্ল্যান্ট' : 'MinMax Corporate Office & Plant Directory'}
          </p>
          <h2 className="text-lg sm:text-xl font-display font-bold text-[var(--text-primary)] tracking-tight">
            {isBn
              ? 'সকল বিভাগ, ডেস্ক ও দৈনন্দিন কর্মপ্রবাহ'
              : 'Every Department Desk & Daily Office Workflow'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {isBn
              ? 'উত্তরা এইচকিউ এবং গাজীপুর প্ল্যান্টের প্রতিটি বিভাগ এক জায়গায়—আপনার ভূমিকার অনুমতি অনুযায়ী দ্রুত কাজ শুরু করুন।'
              : 'Jump straight into your department desk across Uttara HQ and Gazipur Plant with role-filtered access.'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs shrink-0 self-start md:self-auto">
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
        <div className="flex flex-wrap items-center gap-2">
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

      {/* Clean Department Grid (Zero nested cards within cards — hairline borders on clean elevated surface) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-6 pt-1">
        {visibleDesks.map((desk) => {
          const Icon = desk.icon;
          const openTarget = desk.workflows.some((w) => w.module === desk.primaryModule)
            ? desk.primaryModule
            : desk.workflows[0].module;
          return (
            <div
              key={desk.id}
              className="flex flex-col justify-between gap-4 pt-4 border-t border-[var(--border-subtle)]"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-display font-bold text-[var(--text-primary)] truncate">
                      {isBn ? desk.nameBn : desk.nameEn}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">{isBn ? desk.locationBn : desk.locationEn}</span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap shrink-0">
                    {desk.metricValue}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isBn ? desk.summaryBn : desk.summaryEn}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                  {desk.workflows.map((wf) => (
                    <button
                      key={wf.module}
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
                  <span>{isBn ? 'ডেস্ক খুলুন' : 'Open desk'}</span>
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
