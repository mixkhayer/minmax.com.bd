import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Palette,
  Printer,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { BrandKitConfig, CompanyProfileConfig, DocumentTemplateConfig, Language } from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { formatDateDDMMYYYY, formatMoneyLocalized } from '../core/locale';
import {
  DEFAULT_LOGO_PALETTE,
  LOGO_BRAND_ASSETS,
  SAMPLED_LOGO_SWATCHES,
  computeWcagContrastPairs,
} from '../config/brand';
import { BrandLogo } from './BrandLogo';
import { SocialBrandLinks } from './SocialBrandLinks';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  runGuidedUpload,
  UploadValidationRules,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { UploadProgressModal } from './UploadProgressModal';

interface BrandKitAdminProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onOpenLogoTestSheet?: () => void;
}

export const BrandKitAdmin: React.FC<BrandKitAdminProps> = ({
  data,
  language,
  onUpdated,
  onOpenLogoTestSheet,
}) => {
  const canEdit = data.roleCapabilities.canEditBrandKit;
  const [profile, setProfile] = useState<CompanyProfileConfig>(data.companyProfile);
  const [brandKit, setBrandKit] = useState<BrandKitConfig>(data.brandKit);
  const [selectedTplId, setSelectedTplId] = useState<DocumentTemplateConfig['id']>(
    data.brandKit.templates[0]?.id ?? 'quotation'
  );
  const [printMonoStamp, setPrintMonoStamp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const lastLogoAttemptRef = useRef<{ variant: 'light' | 'dark' | 'icon'; file: File | null }>({
    variant: 'light',
    file: null,
  });
  const logoAbortRef = useRef<AbortController | null>(null);

  const effectiveFaviconUrl =
    brandKit.logoFullLightUrl === LOGO_BRAND_ASSETS.lightFullSvg
      ? LOGO_BRAND_ASSETS.faviconSvg
      : brandKit.logoFullLightUrl;

  const activeTemplate =
    brandKit.templates.find((t) => t.id === selectedTplId) ?? brandKit.templates[0];
  const contrastAudit = computeWcagContrastPairs(brandKit.colors);

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    const ctxCheck = validateActionExecutionContext({
      authenticated: true,
      hasPermission: canEdit,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'BrandKit Admin permission is required to save company profile and tokens.',
      activeCompanyId: data.activeCompanyId,
    });
    if (!ctxCheck.ok) {
      setSaveStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    setSaveStatus(createProgressStatus(35, 'Saving Company Profile...'));
    try {
      await storageService.saveCompanyProfile(profile);
      setSaveStatus(createProgressStatus(75, 'Saving BrandKit palette & templates...'));
      const updated = await storageService.saveBrandKit({
        ...brandKit,
        logoIconUrl: effectiveFaviconUrl,
      });
      onUpdated(updated);
      setMessage('Company profile, BrandKit palette, and 13 document templates saved.');
      setSaveStatus(createDoneStatus('Company profile, BrandKit palette, and 13 templates synced.'));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to save BrandKit settings.');
      setError(mapped.reason);
      setSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    } finally {
      setSaving(false);
    }
  }

  async function handleResetToLogoColors() {
    if (!canEdit) return;
    const resetKit: BrandKitConfig = {
      ...brandKit,
      logoFullLightUrl: LOGO_BRAND_ASSETS.lightFullSvg,
      logoFullDarkUrl: LOGO_BRAND_ASSETS.darkFullSvg,
      logoIconUrl: LOGO_BRAND_ASSETS.faviconSvg,
      logoNeedsUploadNotice: false,
      colors: { ...DEFAULT_LOGO_PALETTE },
    };
    setBrandKit(resetKit);
    setSaving(true);
    setError(null);
    setMessage(null);
    setSaveStatus(createProgressStatus(50, 'Restoring master MinMax Family logo assets...'));
    try {
      const updated = await storageService.saveBrandKit(resetKit);
      onUpdated(updated);
      setMessage('Reset brand colors and official MinMax oval logos to the sampled master palette.');
      setSaveStatus(createDoneStatus('Master MinMax oval logos and WCAG color palette restored.'));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Failed to reset BrandKit palette.');
      setError(mapped.reason);
      setSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoFile(variant: 'light' | 'dark' | 'icon', file: File | null) {
    lastLogoAttemptRef.current = { variant, file };
    setUploadModalOpen(true);
    logoAbortRef.current?.abort();
    const controller = new AbortController();
    logoAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
      maxBytes: 4 * 1024 * 1024,
      minBytes: 1,
      label: `${variant} logo`,
    };

    const outcome = await runGuidedUpload({
      file,
      rules,
      context: {
        authenticated: true,
        hasPermission: canEdit,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'BrandKit Admin permission is required to upload official logos.',
        activeCompanyId: data.activeCompanyId,
      },
      signal: controller.signal,
      onStatus: setUploadStatus,
      transfer: async (dataUrl, reportPct) => {
        const res = await storageService.uploadBrandLogo(
          { variant, base64Data: dataUrl, filename: file?.name || `logo-${variant}.png`, companyId: data.activeCompanyId },
          { onProgress: reportPct, signal: controller.signal }
        );
        setBrandKit(res.bootstrap.brandKit);
        onUpdated(res.bootstrap);
        setMessage(
          `Verified ${variant} logo uploaded.${res.warnings.length ? ` Note: ${res.warnings.join(' ')}` : ''}`
        );
        return res;
      },
    });
    if (!outcome.ok && outcome.reason) {
      setError(outcome.reason);
    } else {
      setError(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            MinMax Family · Company Profile, BrandKit &amp; Document Templates
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Single source of truth stored in company config and synced live across the Public Website, ERP Sidebar, and 13 Printable PDF Templates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SocialBrandLinks
            linkedinUrl={profile.socialUrls?.linkedin}
            youtubeUrl={profile.socialUrls?.youtube}
            language={language}
            variant="compact"
          />
          {onOpenLogoTestSheet && (
            <button
              type="button"
              onClick={onOpenLogoTestSheet}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Logo QA Test Sheet</span>
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetToLogoColors}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset to logo colors</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAll}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save BrandKit & Profile'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {brandKit.logoNeedsUploadNotice && (
        <div className="p-3.5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5 no-print">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Custom Upload Recommended:</strong> Click &ldquo;Reset to logo colors&rdquo; to apply the vector MinMax oval logo and sampled colors, or upload your own master files below.
          </div>
        </div>
      )}

      <ActionStatusNotice
        status={saveStatus}
        onDismiss={() => setSaveStatus(createIdleStatus())}
      />
      <ActionStatusNotice
        status={uploadStatus}
        onCancel={() => logoAbortRef.current?.abort()}
        onRetry={() => handleLogoFile(lastLogoAttemptRef.current.variant, lastLogoAttemptRef.current.file)}
        onDismiss={() => setUploadStatus(createIdleStatus())}
      />

      {message && saveStatus.status === 'idle' && uploadStatus.status === 'idle' && (
        <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {error && saveStatus.status === 'idle' && uploadStatus.status === 'idle' && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs no-print">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Company Profile & Brand Assets */}
        <form onSubmit={handleSaveAll} className="lg:col-span-7 space-y-6 no-print">
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Central Company Profile (MinMax Family)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Brand Name</span>
                <input
                  disabled={!canEdit}
                  value={profile.brandName}
                  onChange={(e) => setProfile({ ...profile, brandName: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Main Legal Entity</span>
                <input
                  disabled={!canEdit}
                  value={profile.mainLegalEntity}
                  onChange={(e) => setProfile({ ...profile, mainLegalEntity: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">
                  Completed Projects (Site showed 1,600+ vs 1,400+)
                </span>
                <input
                  disabled={!canEdit}
                  value={profile.completedProjects}
                  onChange={(e) => setProfile({ ...profile, completedProjects: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Hotline Number</span>
                <input
                  disabled={!canEdit}
                  value={profile.hotline}
                  onChange={(e) => setProfile({ ...profile, hotline: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[var(--text-secondary)]">Head Office Address</span>
                <input
                  disabled={!canEdit}
                  value={profile.hqAddress}
                  onChange={(e) => setProfile({ ...profile, hqAddress: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[var(--text-secondary)]">Gazipur Factory Address</span>
                <input
                  disabled={!canEdit}
                  value={profile.factoryAddress}
                  onChange={(e) => setProfile({ ...profile, factoryAddress: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Sales / Info Email</span>
                <input
                  disabled={!canEdit}
                  value={profile.emails.info}
                  onChange={(e) =>
                    setProfile({ ...profile, emails: { ...profile.emails, info: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">HR / Careers Email</span>
                <input
                  disabled={!canEdit}
                  value={profile.emails.hr}
                  onChange={(e) =>
                    setProfile({ ...profile, emails: { ...profile.emails, hr: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-sm font-mono"
                />
              </label>
            </div>
          </section>

          {/* Brand Logos & Logo-Derived Palette */}
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-display font-semibold">
                <Palette className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                <span>Brand Logos &amp; Logo-Derived Tokens</span>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                Sampled from minmax-logo-240.webp
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-3.5 rounded border border-slate-200 bg-white text-slate-900 space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Light Surface Logo</div>
                <BrandLogo
                  variant="light"
                  lightSrc={brandKit.logoFullLightUrl}
                  alt="Light surface brand logo"
                  imgClassName="h-11 w-auto"
                />
                {canEdit && (
                  <label className="inline-flex items-center gap-1 text-xs text-[#375F9C] font-medium cursor-pointer hover:underline">
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>Upload PNG/SVG</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        handleLogoFile('light', f);
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="p-3.5 rounded border border-slate-700 bg-[#12151C] text-slate-100 space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-400">Dark Neutral Logo</div>
                <BrandLogo
                  variant="dark"
                  darkSrc={brandKit.logoFullDarkUrl}
                  alt="Dark surface brand logo"
                  imgClassName="h-11 w-auto"
                />
                {canEdit && (
                  <label className="inline-flex items-center gap-1 text-xs text-[#9CD9E7] font-medium cursor-pointer hover:underline">
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>Upload PNG/SVG</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = '';
                        handleLogoFile('dark', f);
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2.5">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Browser Favicon (Synced Main Logo)
                </div>
                <img
                  src={effectiveFaviconUrl}
                  alt="Synced Browser Favicon"
                  className="h-11 w-auto max-w-[110px] object-contain"
                />
                <div className="text-[11px] text-[var(--text-secondary)] leading-snug">
                  Auto-synced to your main MinMax logo across all browser tabs (no separate monogram icon).
                </div>
              </div>
            </div>

            {/* Sampled Swatches Strip */}
            <div className="flex flex-wrap gap-2 pt-1">
              {SAMPLED_LOGO_SWATCHES.map((sw) => (
                <div
                  key={sw.token}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[11px] font-mono"
                >
                  <span className="w-3 h-3 rounded-xs border border-slate-400/40" style={{ backgroundColor: sw.hex }} />
                  <span>{sw.hex}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2">
              {(['primary', 'secondary', 'accent', 'success'] as const).map((key) => (
                <label key={key} className="space-y-1">
                  <span className="capitalize text-[var(--text-secondary)]">{key}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={brandKit.colors[key]}
                      onChange={(e) =>
                        setBrandKit({ ...brandKit, colors: { ...brandKit.colors, [key]: e.target.value } })
                      }
                      className="w-8 h-8 rounded cursor-pointer border border-[var(--border-subtle)]"
                    />
                    <span className="font-mono text-xs">{brandKit.colors[key]}</span>
                  </div>
                </label>
              ))}
            </div>

            {/* Live WCAG Contrast Preview */}
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-2">
                Live WCAG 2.2 AA Contrast Verification
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                {contrastAudit.slice(0, 6).map((row) => (
                  <div
                    key={row.pairName}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <span className="truncate">{row.pairName}</span>
                    <span
                      className={`font-mono font-semibold shrink-0 ${
                        row.passNormalAA
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {row.ratio}:1 {row.passNormalAA ? 'AA ✓' : 'Check'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Global PDF / Print Header Line</span>
                <input
                  disabled={!canEdit}
                  value={brandKit.documentHeaderText}
                  onChange={(e) => setBrandKit({ ...brandKit, documentHeaderText: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Global PDF / Print Footer Line</span>
                <input
                  disabled={!canEdit}
                  value={brandKit.documentFooterText}
                  onChange={(e) => setBrandKit({ ...brandKit, documentFooterText: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs"
                />
              </label>
            </div>
          </section>

          {/* MinMax Family 4 Concerns & Inter-company Elimination Summary */}
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
            <h2 className="text-sm font-display font-semibold">
              MinMax Family Group Concerns ({data.companies.length} Legal Entities)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {data.companies.map((c) => (
                <div key={c.id} className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>{c.nameEn}</span>
                    <span className="font-mono text-[11px] text-[var(--brand-interactive)]">{c.code}</span>
                  </div>
                  <div className="text-[var(--text-secondary)] mt-1">{c.sector}</div>
                  <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                    {c.seeded ? 'Seeded (Primary Entity)' : 'Empty Entity — Ready for Onboarding'}
                  </div>
                </div>
              ))}
            </div>
            {data.consolidatedMode && data.interCompanyTransactions.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div className="font-semibold mb-1.5">
                  Consolidated Inter-Company Eliminations Active
                </div>
                {data.interCompanyTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between py-1 text-[var(--text-secondary)]">
                    <span>{tx.referenceNumber}: {tx.description}</span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      -{formatMoneyLocalized(tx.amountBdt, 'BDT')} (Eliminated)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </form>

        {/* Right: 13 Printable Branded Document Templates (Transparent Logo on White Paper) */}
        <div className="lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 no-print">
            <div>
              <h2 className="text-sm font-display font-semibold">
                13 Branded Printable Templates
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Transparent master SVG on crisp white paper + mono stamp option.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              aria-label="Select printable document template"
              value={selectedTplId}
              onChange={(e) => setSelectedTplId(e.target.value as DocumentTemplateConfig['id'])}
              className="flex-1 px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
            >
              {brandKit.templates.map((tpl, idx) => (
                <option key={tpl.id} value={tpl.id}>
                  {idx + 1}. {tpl.title}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] cursor-pointer">
              <input
                type="checkbox"
                checked={printMonoStamp}
                onChange={(e) => setPrintMonoStamp(e.target.checked)}
              />
              <span>1-Color Mono Stamp</span>
            </label>
          </div>

          {activeTemplate && (
            <div className="relative rounded border border-slate-300 bg-white text-slate-900 p-5 space-y-4 text-xs shadow-sm overflow-hidden">
              {printMonoStamp && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] -rotate-12">
                  <BrandLogo variant="mono-dark" imgClassName="h-28 w-auto" />
                </div>
              )}

              <div className="relative flex items-start justify-between border-b border-slate-200 pb-3 gap-3">
                <BrandLogo
                  variant={printMonoStamp ? 'mono-dark' : 'light'}
                  lightSrc={brandKit.logoFullLightUrl}
                  alt="MinMax letterhead logo"
                  imgClassName="h-10 w-auto"
                />
                <div className="text-right">
                  <div className="font-display font-bold text-sm uppercase tracking-wide" style={{ color: brandKit.colors.secondary }}>
                    {activeTemplate.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Date: {formatDateDDMMYYYY(new Date().toISOString())} · {profile.timezone}
                  </div>
                </div>
              </div>

              <div className="relative text-[11px] font-medium text-slate-600">{brandKit.documentHeaderText}</div>
              <div className="relative text-xs text-slate-700">{activeTemplate.headerSubtitle}</div>

              <div className="relative p-3 rounded bg-slate-50 border border-slate-200 space-y-1 font-mono text-[11px]">
                <div>Entity: {profile.mainLegalEntity}</div>
                <div>HQ: {profile.hqAddress}</div>
                <div>Plant: {profile.factoryAddress}</div>
                <div>Ref: MM-DOC-2026-0041 · Status: Branded Controlled Template</div>
              </div>

              {canEdit && (
                <div className="relative space-y-2 pt-2 border-t border-slate-200 no-print">
                  <label className="block text-[11px] text-slate-600">
                    Template Subtitle
                    <input
                      value={activeTemplate.headerSubtitle}
                      onChange={(e) => {
                        const next = brandKit.templates.map((t) =>
                          t.id === activeTemplate.id ? { ...t, headerSubtitle: e.target.value } : t
                        );
                        setBrandKit({ ...brandKit, templates: next });
                      }}
                      className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                  </label>
                </div>
              )}

              <div className="relative pt-3 border-t border-slate-200 text-[10px] text-slate-500">
                <div>{activeTemplate.footerText}</div>
                <div className="mt-0.5">{brandKit.documentFooterText}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      <UploadProgressModal
        isOpen={uploadModalOpen}
        title="BrandKit Master Logo Upload"
        subtitle="Official Corporate Identity Asset · Audit Verified"
        filename={lastLogoAttemptRef.current.file?.name}
        fileSizeBytes={lastLogoAttemptRef.current.file?.size}
        companyId={data.activeCompanyId}
        targetRecordLabel={`Variant: ${lastLogoAttemptRef.current.variant}`}
        status={uploadStatus}
        onAbort={() => logoAbortRef.current?.abort()}
        onRetry={
          lastLogoAttemptRef.current.file
            ? () => void handleLogoFile(lastLogoAttemptRef.current.variant, lastLogoAttemptRef.current.file)
            : undefined
        }
        onClose={() => setUploadModalOpen(false)}
      />
    </div>
  );
};
