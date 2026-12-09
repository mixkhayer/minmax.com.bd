import React from 'react';
import { Building2, ExternalLink, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Language } from '../core/types';
import { t } from '../core/i18n';
import { ErpBootstrapPayload } from '../services/storageService';
import { EmailInboxPanel } from './EmailInboxPanel';
import { ErrorBoundary } from './ErrorBoundary';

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules.admin}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Corporate facilities oversight, compliance coordination, and direct Gmail project communications.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenWorkspaces}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
        >
          <span>Open Full Workspaces Hub</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Admin & Facilities Quick Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span>Corporate Headquarters</span>
            <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          </div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            {activeCompany?.nameEn || data.companyProfile.brandName}
          </div>
          <div className="text-[11px] text-zinc-500">
            {activeCompany?.hqAddress || data.companyProfile.hqAddress}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span>Gazipur Manufacturing &amp; EHS</span>
            <MapPin className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          </div>
          <div className="font-semibold text-zinc-900 dark:text-zinc-100">
            {data.companyProfile.isoCertification}
          </div>
          <div className="text-[11px] text-zinc-500">
            {activeCompany?.factoryAddress || data.companyProfile.factoryAddress}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-1">
          <div className="flex items-center justify-between text-zinc-500">
            <span>Active ERP Projects &amp; Staff Scope</span>
            <Users className="w-4 h-4 text-amber-500" aria-hidden="true" />
          </div>
          <div className="font-mono font-semibold text-sm text-zinc-900 dark:text-zinc-100">
            {data.quoteTrackers.length} Quotes · {data.employees.length} Staff
          </div>
          <div className="text-[11px] text-zinc-500 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-500" aria-hidden="true" />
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
