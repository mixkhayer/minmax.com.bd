import React from 'react';
import { Building2, ExternalLink, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Language } from '../core/types';
import { t } from '../core/i18n';
import { ErpBootstrapPayload } from '../services/storageService';
import { EmailInboxPanel } from './EmailInboxPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { SocialBrandLinks } from './SocialBrandLinks';

interface AdminModuleViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onOpenWorkspaces: () => void;
}

export const AdminModuleView: React.FC<AdminModuleViewProps> = ({
  data,
  language,
  onOpenWorkspaces,
}) => {
  const copy = t(language);
  const activeCompany =
    data.companies.find((c) => c.id === data.activeCompanyId) ?? data.companies[0];

  return (
    <div className="space-y-6 mm-view-enter">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {copy.modules.admin}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Corporate facilities oversight, compliance coordination, and direct Gmail project communications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SocialBrandLinks
            linkedinUrl={data.companyProfile.socialUrls?.linkedin}
            youtubeUrl={data.companyProfile.socialUrls?.youtube}
            language={language}
            variant="compact"
          />
          <button
            type="button"
            onClick={onOpenWorkspaces}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)] transition-colors shrink-0"
          >
            <span>Open Full Workspaces Hub</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Admin & Facilities Quick Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
        <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Corporate Headquarters</span>
            <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {activeCompany?.nameEn || data.companyProfile.brandName}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {activeCompany?.hqAddress || data.companyProfile.hqAddress}
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Gazipur Manufacturing &amp; EHS</span>
            <MapPin className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {data.companyProfile.isoCertification}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {activeCompany?.factoryAddress || data.companyProfile.factoryAddress}
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>Active ERP Projects &amp; Staff Scope</span>
            <Users className="w-4 h-4 text-amber-500" aria-hidden="true" />
          </div>
          <div className="font-mono font-semibold text-sm tabular-nums text-[var(--text-primary)]">
            {data.quoteTrackers.length} Quotes · {data.employees.length} Staff
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
            <span>OAuth-protected project inbox active below</span>
          </div>
        </div>
      </div>

      {/* Embedded Project Email Inbox */}
      <ErrorBoundary fallbackTitle="Admin Email Inbox Error">
        <EmailInboxPanel
          data={data}
          title="Admin & Facilities — Project Email Inbox (Gmail API)"
        />
      </ErrorBoundary>
    </div>
  );
};
