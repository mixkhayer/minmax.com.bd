import React from 'react';
import { CalendarClock, CheckSquare } from 'lucide-react';
import { Language, ModuleId } from '../core/types';
import { t } from '../core/i18n';

interface ModulePlaceholderProps {
  moduleId: ModuleId;
  language: Language;
  onBackHome: () => void;
}

const ROADMAP_DETAILS: Record<
  string,
  { phase: string; summary: string; deliverables: string[] }
> = {
  finance: {
    phase: 'Phase 2 — Finance & Audit Core',
    summary: 'Double-entry general ledger, departmental budget controls, three-way matching, and AI anomaly risk alerts.',
    deliverables: [
      'Chart of Accounts, Journals, Trial Balance, P&L, Balance Sheet & Cash Flow',
      'AP/AR Ageing, Bank Reconciliation, Imprest Petty Cash & VAT Registers',
      'Hard Segregation of Duties + Three-Way Match (PO ↔ GRN ↔ Invoice)',
      'Period Locking, AI Anomaly Risk Alerts & One-Click Audit Pack Export',
    ],
  },
  'supply-chain': {
    phase: 'Phase 3 — Supply Chain & Warehouse',
    summary: 'Steel coil/sheet procurement, RFQ comparisons, GRN, batch/heat numbers, and bin-level inventory.',
    deliverables: [
      'Vendor Master & Performance Ratings + RFQ / PO / GRN',
      'Import LC Tracking & Landed Cost Calculation',
      'Heat/Batch Number Traceability + QR/Barcode Labels & Reorder Alerts',
    ],
  },
  production: {
    phase: 'Phase 3 — Production & MES-lite',
    summary: 'Multi-level BOMs, ECN revisions, work orders across Cutting/Bending/Welding/Coating/Assembly, and OEE.',
    deliverables: [
      'Product Master, Multi-Level BOM & Engineering Change Orders (ECN)',
      'Work-Center Gantt Scheduling & Real-Time Shop-Floor Board',
      'Scrap/Rework Tracking & Automated Cost Posting to General Ledger',
    ],
  },
  quality: {
    phase: 'Phase 3 — Quality Control (QC/QA)',
    summary: 'Stage inspection plans, load & salt-spray test certificates, NCR, and CAPA workflows.',
    deliverables: [
      'Incoming Steel & In-Process Coating Thickness Checklists',
      'NCR & CAPA Root-Cause Workflows',
      'Batch-Linked Test Certificates (publishable to Public Website in Phase 6)',
    ],
  },
  sales: {
    phase: 'Phase 4 — CRM, Configurator & Export',
    summary: 'Interactive Rack Configurator with live BOM & cost, PDF quotations, credit limits, and export documentation.',
    deliverables: [
      'Rack Configurator (U-height, depth, load, gauge, RAL finish) → Instant BOM & Quote PDF',
      'CRM Leads, Country Price Lists, Sales Orders & Commissions',
      'Export Docs (Packing List, Commercial Invoice, HS Codes, Incoterms) & Customer Portal',
    ],
  },
  hr: {
    phase: 'Phase 5 — HR, Payroll & Admin',
    summary: 'Attendance, shift rosters, payroll processing, KPI performance reviews, recruitment, and whistleblower channel.',
    deliverables: [
      'Attendance (Manual/QR/Geo), Shifts, Overtime & Leave Policies',
      'Monthly Payroll, Payslips, Loans & Increment Approvals',
      'KPI Performance Reviews, Recruitment Pipeline & Anonymous Complaint Channel',
    ],
  },
  admin: {
    phase: 'Phase 5 — Admin & Facilities',
    summary: 'Company asset allocation, vehicle dispatch logs, visitor management, and EHS safety incident tracking.',
    deliverables: [
      'IT/Asset Allocation (Laptop, ID Card, Uniform)',
      'Vehicle Fleet Log, Office Supplies & Visitor Register',
      'EHS Safety Incidents & Sustainability Compliance',
    ],
  },
  documents: {
    phase: 'Phase 5 — Document Vault',
    summary: 'Version-controlled repository for ISO certificates, factory licenses, and CAD drawings with expiry alerts.',
    deliverables: [
      'Hierarchy-Scoped Access & Document Version History',
      'Automated Renewal & Expiry Alerts (ISO 9001/14001/45001, Trade Licenses)',
    ],
  },
  'website-cms': {
    phase: 'Phase 6 — Connected Public Website & CMS',
    summary: 'Approval-gated publishing pipeline syncing ERP products, certificates, case studies, careers, and AI drafts.',
    deliverables: [
      'Publish-to-Web Approvals (Staff → Section Lead → Marketing Head)',
      'AI Content & SEO Assistant (Draft Mode Until Human Approval)',
      'Live Global Presence Map, Dealer Locator & CRM Lead Capture',
    ],
  },
};

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({
  moduleId,
  language,
  onBackHome,
}) => {
  const copy = t(language);
  const info = ROADMAP_DETAILS[moduleId] ?? {
    phase: 'Scheduled Roadmap Module',
    summary: 'This module shell is wired into Phase 1 RBAC and navigation.',
    deliverables: [],
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="border-b border-zinc-200 dark:border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-2 text-xs text-[var(--brand-interactive)] font-medium">
          <CalendarClock className="w-4 h-4" aria-hidden="true" />
          <span>{info.phase}</span>
        </div>
        <h1 className="mt-1 text-2xl font-display font-bold text-zinc-900 dark:text-zinc-50">
          {copy.modules[moduleId]}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{info.summary}</p>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-[var(--border-subtle)] bg-white dark:bg-[#18181b] p-6 space-y-4">
        <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
          Planned Capabilities
        </h2>
        <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
          {info.deliverables.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CheckSquare className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="pt-4 border-t border-zinc-200 dark:border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">
            Connected to Phase 1 RBAC, Approval Engine, and Audit Trail.
          </span>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
          >
            Back to Employee Home
          </button>
        </div>
      </div>
    </div>
  );
};
