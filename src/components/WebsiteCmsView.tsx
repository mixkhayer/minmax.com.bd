import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  FileDown,
  FileText,
  Layers,
  MessageSquareWarning,
  Newspaper,
  Package,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CompanyProfileConfig,
  ExecutiveCommanderProfile,
  JobApplicant,
  Language,
  ProductItem,
  SiteSettings,
} from '../core/types';
import { DEFAULT_COMMANDER_PROFILE } from '../core/publicPortalSeeds';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  runGuidedUpload,
  UploadValidationRules,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { UploadProgressModal } from './UploadProgressModal';
import {
  BlogAndFaqManager,
  CaseStudiesAndCertsManager,
  IndustrySectorsManager,
  ManufacturingStagesManager,
  NewsUpdatesManager,
  StorageSolutionsManager,
} from './cms/CmsContentManagers';
import {
  BrochuresManager,
  ComplaintsManager,
  LeadershipSpotlightManager,
} from './cms/CmsComplaintsAndBrochures';

interface WebsiteCmsViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdated: (payload: ErpBootstrapPayload) => void;
}

type CmsTab = 'overview' | 'products' | 'content' | 'brochures' | 'complaints';

export const WebsiteCmsView: React.FC<WebsiteCmsViewProps> = ({ data, onUpdated }) => {
  const canEdit = data.roleCapabilities.canManageWebsiteCms;
  const canUpdateProfile = canEdit || data.roleCapabilities.canEditBrandKit;
  const [activeTab, setActiveTab] = useState<CmsTab>('overview');
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(data.products[0] ?? null);
  const [profileDraft, setProfileDraft] = useState<CompanyProfileConfig>(data.companyProfile);
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings>(data.siteSettings);
  const [commanderDraft, setCommanderDraft] = useState<ExecutiveCommanderProfile>({
    ...DEFAULT_COMMANDER_PROFILE,
    ...(data.siteSettings.commanderProfile || {}),
  });
  const [commanderUploadStatus, setCommanderUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [commanderUploadModalOpen, setCommanderUploadModalOpen] = useState(false);
  const [commanderSaveStatus, setCommanderSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const commanderFileRef = useRef<File | null>(null);
  const commanderAbortRef = useRef<AbortController | null>(null);

  const [slotsText, setSlotsText] = useState<string>(
    (data.siteSettings.consultationSlots ?? [
      'Sun–Thu · 10:00 AM – 12:00 PM (Engineering Review)',
      'Sun–Thu · 02:30 PM – 04:30 PM (Gazipur Plant / Site Survey)',
      'Sat · 11:00 AM – 01:00 PM (Executive Consultation)',
    ]).join('\n')
  );

  useEffect(() => {
    setProfileDraft(data.companyProfile);
  }, [data.companyProfile]);

  useEffect(() => {
    setSettingsDraft(data.siteSettings);
    setCommanderDraft({
      ...DEFAULT_COMMANDER_PROFILE,
      ...(data.siteSettings.commanderProfile || {}),
    });
    if (Array.isArray(data.siteSettings.consultationSlots)) {
      setSlotsText(data.siteSettings.consultationSlots.join('\n'));
    }
  }, [data.siteSettings]);

  useEffect(() => {
    setSelectedProduct((prev) => {
      if (!data.products.length) return null;
      return (prev && data.products.find((p) => p.id === prev.id)) || data.products[0];
    });
  }, [data.products]);
  const [aiTopic, setAiTopic] = useState('');
  const [aiDraft, setAiDraft] = useState<{
    titleEn?: string;
    titleBn?: string;
    summaryEn?: string;
    summaryBn?: string;
    seoMetaDescription?: string;
    altTextSuggestion?: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const health = data.websiteHealth;
  const openComplaintsCount =
    health.openComplaints ??
    (data.customerComplaints ?? []).filter((c) => c.status !== 'resolved' && c.status !== 'closed').length;
  const publishedBrochuresCount =
    health.publishedBrochures ??
    (data.brochures ?? []).filter((b) => b.publishedToWeb).length;

  function handleSaved(updated: ErpBootstrapPayload, msg: string) {
    setError(null);
    onUpdated(updated);
    setStatusMsg(msg);
  }

  async function handleSaveProduct() {
    if (!selectedProduct || !canEdit) return;
    setError(null);
    setStatusMsg(null);
    setSavingSection('product');
    try {
      const updated = await storageService.saveProduct(selectedProduct);
      handleSaved(updated, `Saved product "${selectedProduct.nameEn}".`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  async function handleSaveCompanyProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdateProfile) return;
    setError(null);
    setStatusMsg(null);
    setSavingSection('profile');
    try {
      const updated = await storageService.savePublicCompanyProfile(profileDraft);
      handleSaved(updated, 'Updated public company profile and contact metadata.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  async function handleSaveGovernanceAndPlant(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setStatusMsg(null);
    setSavingSection('settings');
    try {
      const parsedSlots = slotsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await storageService.saveSiteSettings({
        ...settingsDraft,
        commanderProfile: commanderDraft,
        consultationSlots: parsedSlots,
      });
      handleSaved(updated, 'Saved factory live telemetry, engineering policies, and portal controls.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  async function handleCommanderPortraitUpload(file: File | null) {
    commanderFileRef.current = file;
    setCommanderUploadModalOpen(true);
    commanderAbortRef.current?.abort();
    const controller = new AbortController();
    commanderAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp'],
      maxBytes: 4 * 1024 * 1024,
      minBytes: 1,
      label: 'Commander Portrait',
    };

    await runGuidedUpload({
      file,
      rules,
      context: {
        authenticated: true,
        hasPermission: canUpdateProfile,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Website CMS or BrandKit Admin permission is required to upload commander portrait.',
        activeCompanyId: data.activeCompanyId,
      },
      signal: controller.signal,
      onStatus: setCommanderUploadStatus,
      transfer: async (dataUrl, reportPct) => {
        const res = await storageService.uploadMediaAsset(
          {
            targetType: 'commander_portrait',
            companyId: data.activeCompanyId,
            base64Data: dataUrl,
            filename: file?.name || 'commander-portrait.png',
          },
          { onProgress: reportPct, signal: controller.signal }
        );
        setCommanderDraft((prev) => ({
          ...prev,
          photoDataUrl: res.sanitizedDataUrl,
          updatedAt: new Date().toISOString(),
        }));
        onUpdated(res.bootstrap);
        return res;
      },
    });
  }

  async function handleSaveCommanderProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdateProfile) {
      setCommanderSaveStatus(createFailedStatus('Permission denied to update Commander profile.', 'FORBIDDEN', false));
      return;
    }
    if (!commanderDraft.nameEn.trim() || !commanderDraft.titleEn.trim()) {
      setCommanderSaveStatus(createFailedStatus('Commander Name and Title are required.', 'VALIDATION_ERROR', false));
      return;
    }
    setCommanderSaveStatus(createProgressStatus(40, 'Publishing MinMax Family Leadership section...'));
    try {
      const updated = await storageService.saveSiteSettings({
        ...settingsDraft,
        commanderProfile: {
          ...commanderDraft,
          updatedAt: new Date().toISOString(),
        },
      });
      onUpdated(updated);
      setCommanderSaveStatus(createDoneStatus('MinMax Family Leadership section published to Home & /leadership.'));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not publish Leadership section.');
      setCommanderSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function handleAiDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!aiTopic.trim()) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await storageService.generateAiContentDraft(aiTopic, 'product_seo');
      setAiDraft(res.draft);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  const tabs: Array<{ id: CmsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Company', icon: Building2 },
    { id: 'products', label: 'Products & Solutions', icon: Layers },
    { id: 'content', label: 'Content, Plant & Projects', icon: Newspaper },
    { id: 'brochures', label: `Brochures (${publishedBrochuresCount})`, icon: FileDown },
    { id: 'complaints', label: `Complaints (${openComplaintsCount}) & HR`, icon: MessageSquareWarning },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            Website CMS, Public Portal Control &amp; Site Health
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Single ERP control plane for all public routes: Company, Leadership, Systems, Process, Case Studies, News, Brochures, Consultations &amp; Customer Complaints.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          data-testid="cms-status-banner"
          className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs"
        >
          {statusMsg}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {error}
        </div>
      )}

      {/* Website Health Dashboard (Always Visible) */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Activity className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          <span>Website Health Diagnostics (Live Audit)</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Placeholder Specs</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {health.staleProducts} / {data.products.length}
            </div>
          </div>
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Missing Photos</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {health.missingProductImages}
            </div>
          </div>
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Live Clients</div>
            <div className="text-lg font-mono font-bold tabular-nums mt-1">
              {health.publishedClients} live · {health.expiringClientLogos} exp
            </div>
          </div>
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Brochures Live</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
              {publishedBrochuresCount}
            </div>
          </div>
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Open Complaints</div>
            <div
              className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                openComplaintsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {openComplaintsCount}
            </div>
          </div>
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
            <div className="text-zinc-500">Leads / Actions</div>
            <div className="text-lg font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {health.totalConversions}
            </div>
          </div>
        </div>
      </section>

      {/* CMS Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`cms-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                active
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white font-semibold'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW, COMPANY PROFILE & GOVERNANCE */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveCompanyProfile}
              className="lg:col-span-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-display font-semibold">
                Company Identity, Taglines &amp; Public Contacts
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500">Platform / Brand Title</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.platformTitle}
                    onChange={(e) => setProfileDraft({ ...profileDraft, platformTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Legal Entity Name</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.mainLegalEntity}
                    onChange={(e) => setProfileDraft({ ...profileDraft, mainLegalEntity: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Completed Projects Stat</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.completedProjects}
                    onChange={(e) => setProfileDraft({ ...profileDraft, completedProjects: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Years Experience Stat</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.yearsExperience}
                    onChange={(e) => setProfileDraft({ ...profileDraft, yearsExperience: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Public Hotline</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.hotline}
                    onChange={(e) => setProfileDraft({ ...profileDraft, hotline: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">WhatsApp Floating Number</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.whatsappNumber}
                    onChange={(e) => setProfileDraft({ ...profileDraft, whatsappNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-zinc-500">Tagline (EN)</span>
                <input
                  disabled={!canUpdateProfile}
                  value={profileDraft.taglineEn}
                  onChange={(e) => setProfileDraft({ ...profileDraft, taglineEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-500">Company Summary (EN)</span>
                <textarea
                  rows={2}
                  disabled={!canUpdateProfile}
                  value={profileDraft.summaryEn}
                  onChange={(e) => setProfileDraft({ ...profileDraft, summaryEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500">Headquarters Address</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.hqAddress}
                    onChange={(e) => setProfileDraft({ ...profileDraft, hqAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Gazipur Plant Address</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.factoryAddress}
                    onChange={(e) => setProfileDraft({ ...profileDraft, factoryAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
              </div>
              {canUpdateProfile && (
                <button
                  type="submit"
                  disabled={savingSection === 'profile'}
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  {savingSection === 'profile' ? 'Saving Profile...' : 'Save Company Profile'}
                </button>
              )}
            </form>

            <form
              onSubmit={handleSaveGovernanceAndPlant}
              className="lg:col-span-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-display font-semibold">
                Portal Visibility, Plant Capacity &amp; Engineering Policy
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showTeamOnWebsite}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showTeamOnWebsite: e.target.checked })}
                  />
                  <span>Show Leadership &amp; Team Spotlight</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showFactoryLiveSection}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showFactoryLiveSection: e.target.checked })}
                  />
                  <span>Show Factory Live Metrics</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showNewsSection !== false}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showNewsSection: e.target.checked })}
                  />
                  <span>Show News &amp; Updates Page</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showBrochuresPage !== false}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showBrochuresPage: e.target.checked })}
                  />
                  <span>Show Download Brochure Page</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showConsultationBooking !== false}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showConsultationBooking: e.target.checked })}
                  />
                  <span>Show Book a Consultation</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settingsDraft.showComplaintsPortal !== false}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, showComplaintsPortal: e.target.checked })}
                  />
                  <span>Show Customer Complaints Portal</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500">Monthly Steel Output</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.monthlyCapacityTons ?? '450 MT / Month'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, monthlyCapacityTons: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Factory Floor Area</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.factoryFloorAreaSqft ?? '45,000+ sq ft'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, factoryFloorAreaSqft: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">CNC &amp; Roll-Forming Lines</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.cncLinesCount ?? '6 Automated Lines'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, cncLinesCount: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Complaint Response SLA (Hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    disabled={!canEdit}
                    value={settingsDraft.complaintSlaHours ?? 24}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, complaintSlaHours: Number(e.target.value || 24) })
                    }
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-zinc-500">About Mission Statement (/about &amp; /company)</span>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={settingsDraft.aboutMissionEn ?? ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, aboutMissionEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-zinc-500">Consultation Time Slots (One per line for /consultation)</span>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={slotsText}
                  onChange={(e) => setSlotsText(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
              </label>

              {canEdit && (
                <button
                  type="submit"
                  disabled={savingSection === 'settings'}
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  {savingSection === 'settings' ? 'Saving...' : 'Save Governance & Plant Specs'}
                </button>
              )}
            </form>
          </div>

          {/* MinMax Family Leadership — Single Commander Dynamic Section */}
          <form
            onSubmit={handleSaveCommanderProfile}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2 text-sm font-display font-semibold">
                <Crown className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                <span>MinMax Family Leadership (Single Commander Showcase)</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!canUpdateProfile}
                    checked={commanderDraft.showOnHome}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, showOnHome: e.target.checked })}
                  />
                  <span>Show on Public Home</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!canUpdateProfile}
                    checked={commanderDraft.showOnLeadership}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, showOnLeadership: e.target.checked })}
                  />
                  <span>Show on /leadership &amp; /company</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-4 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-3">
                <div className="aspect-[4/5] max-h-56 mx-auto rounded-md overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-[var(--surface-card)] flex items-center justify-center">
                  {commanderDraft.photoDataUrl ? (
                    <img
                      src={commanderDraft.photoDataUrl}
                      alt={commanderDraft.nameEn}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="p-4 text-center space-y-1.5 text-zinc-500">
                      <Crown className="w-7 h-7 mx-auto text-[var(--brand-interactive)]" aria-hidden="true" />
                      <div className="font-semibold text-zinc-700 dark:text-zinc-200">
                        {commanderDraft.nameEn}
                      </div>
                      <div className="text-[11px]">Upload Commander Portrait (PNG/JPG/WebP)</div>
                    </div>
                  )}
                </div>

                {canUpdateProfile && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload Commander Photo</span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        data-testid="commander-photo-input"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          handleCommanderPortraitUpload(f);
                        }}
                        className="sr-only"
                      />
                    </label>
                    {commanderDraft.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setCommanderDraft({ ...commanderDraft, photoDataUrl: null })}
                        className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 text-red-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}

                <ActionStatusNotice
                  status={commanderUploadStatus}
                  onCancel={() => commanderAbortRef.current?.abort()}
                  onRetry={() => handleCommanderPortraitUpload(commanderFileRef.current)}
                  onDismiss={() => setCommanderUploadStatus(createIdleStatus())}
                />
              </div>

              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500">Section Heading (EN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.sectionTitleEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, sectionTitleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Section Heading (BN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.sectionTitleBn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, sectionTitleBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Commander Name (EN)</span>
                  <input
                    required
                    disabled={!canUpdateProfile}
                    data-testid="commander-name-en"
                    value={commanderDraft.nameEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-semibold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Commander Name (BN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.nameBn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, nameBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Designation / Command Title (EN)</span>
                  <input
                    required
                    disabled={!canUpdateProfile}
                    value={commanderDraft.titleEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, titleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Command Tag / Tenure</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.badgeLabel}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, badgeLabel: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-zinc-500">Executive Command Statement (Quote EN)</span>
                  <textarea
                    rows={2}
                    disabled={!canUpdateProfile}
                    value={commanderDraft.quoteEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, quoteEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-zinc-500">Leadership Bio (EN)</span>
                  <textarea
                    rows={2}
                    disabled={!canUpdateProfile}
                    value={commanderDraft.bioEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, bioEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
              </div>
            </div>

            <ActionStatusNotice
              status={commanderSaveStatus}
              onDismiss={() => setCommanderSaveStatus(createIdleStatus())}
            />

            {canUpdateProfile && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="save-commander-btn"
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  Save MinMax Family Leadership Section
                </button>
              </div>
            )}
          </form>

          <LeadershipSpotlightManager
            data={data}
            canEdit={canEdit}
            onSaved={handleSaved}
            onError={setError}
          />
        </div>
      )}

      {/* TAB 2: PRODUCTS, SOLUTIONS & INDUSTRIES */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-display font-semibold">
                <Package className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Catalog Products ({data.products.length}) &amp; Spec Verification</span>
              </div>

              <select
                aria-label="Select catalog product to inspect"
                value={selectedProduct?.id ?? ''}
                onChange={(e) => setSelectedProduct(data.products.find((p) => p.id === e.target.value) ?? null)}
                className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameEn} ({p.sku}) {p.isPlaceholder ? '— [Placeholder – Verify Specs]' : '— [Verified]'}
                  </option>
                ))}
              </select>

              {selectedProduct && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-zinc-500">Product Name (EN)</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.nameEn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, nameEn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-500">Product Name (BN)</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.nameBn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, nameBn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-zinc-500">Image Alt Text (SEO)</span>
                    <input
                      disabled={!canEdit}
                      value={selectedProduct.imageAlt}
                      onChange={(e) => setSelectedProduct({ ...selectedProduct, imageAlt: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                    />
                  </label>

                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={selectedProduct.publishedToWeb}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, publishedToWeb: e.target.checked })}
                      />
                      <span>Published on Public Website</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-amber-600 dark:text-amber-400">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={selectedProduct.isPlaceholder}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, isPlaceholder: e.target.checked })}
                      />
                      <span>Mark Specs as “Placeholder – verify”</span>
                    </label>
                  </div>

                  <div className="border border-zinc-200 dark:border-zinc-800 rounded overflow-hidden">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-zinc-50 dark:bg-zinc-900 text-zinc-500">
                        <tr>
                          <th className="py-2 px-3">Engineering Parameter</th>
                          <th className="py-2 px-3">Value</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {selectedProduct.specs.map((sp, idx) => (
                          <tr key={sp.parameter}>
                            <td className="py-2 px-3 font-medium">{sp.parameter}</td>
                            <td className="py-2 px-3">
                              <input
                                disabled={!canEdit}
                                value={sp.value}
                                onChange={(e) => {
                                  const nextSpecs = selectedProduct.specs.map((row, i) =>
                                    i === idx ? { ...row, value: e.target.value } : row
                                  );
                                  setSelectedProduct({ ...selectedProduct, specs: nextSpecs });
                                }}
                                className="w-full px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => {
                                  const nextSpecs = selectedProduct.specs.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          verificationStatus:
                                            row.verificationStatus === 'verified'
                                              ? ('Placeholder – verify' as const)
                                              : ('verified' as const),
                                        }
                                      : row
                                  );
                                  setSelectedProduct({ ...selectedProduct, specs: nextSpecs });
                                }}
                                className={`font-mono ${
                                  sp.verificationStatus === 'verified' ? 'text-emerald-600' : 'text-amber-600'
                                }`}
                              >
                                {sp.verificationStatus}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={savingSection === 'product'}
                      onClick={handleSaveProduct}
                      className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                    >
                      {savingSection === 'product' ? 'Saving...' : 'Save Product Specs & Publish State'}
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 space-y-6">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-display font-semibold">
                  <Sparkles className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>AI Bilingual Content Drafter (Draft Mode Only)</span>
                </div>
                <p className="text-xs text-zinc-500">
                  Calls server-side <code className="font-mono">/api/ai/content-draft</code> to draft EN/BN copy, SEO meta, and alt text. Never auto-publishes.
                </p>
                <form onSubmit={handleAiDraft} className="flex gap-2">
                  <input
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder="e.g., Double-Deep Pallet Rack for Cold Storage"
                    className="flex-1 px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    disabled={aiBusy || !canEdit}
                    className="px-3 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white shrink-0"
                  >
                    {aiBusy ? 'Drafting...' : 'Generate Draft'}
                  </button>
                </form>
                {aiDraft && (
                  <div className="p-3 rounded border border-[#375F9C]/35 bg-[#375F9C]/5 text-xs space-y-1.5">
                    <div className="font-mono text-[10px] text-[var(--brand-interactive)]">
                      STATUS: DRAFT (HUMAN REVIEW REQUIRED)
                    </div>
                    <div>
                      <strong>EN Title:</strong> {aiDraft.titleEn}
                    </div>
                    <div>
                      <strong>BN Title:</strong> {aiDraft.titleBn}
                    </div>
                    <div>
                      <strong>EN Summary:</strong> {aiDraft.summaryEn}
                    </div>
                    <div>
                      <strong>BN Summary:</strong> {aiDraft.summaryBn}
                    </div>
                    <div>
                      <strong>Meta Desc:</strong> {aiDraft.seoMetaDescription}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-2 text-xs">
                <div className="font-semibold flex items-center gap-1.5">
                  {health.unverifiedCertificates > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  )}
                  <span>QC Certificates Published ({data.certificates.length})</span>
                </div>
                {data.certificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="flex items-center justify-between py-1 border-b border-zinc-100 dark:border-zinc-800/60 last:border-0"
                  >
                    <span>{cert.titleEn}</span>
                    <span className={`font-mono ${cert.status === 'verified' ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {cert.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <StorageSolutionsManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
            <IndustrySectorsManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
          </div>
        </div>
      )}

      {/* TAB 3: CONTENT, PLANT & PROJECTS */}
      {activeTab === 'content' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ManufacturingStagesManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
            <NewsUpdatesManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
          </div>
          <CaseStudiesAndCertsManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
          <BlogAndFaqManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
        </div>
      )}

      {/* TAB 4: BROCHURES */}
      {activeTab === 'brochures' && (
        <BrochuresManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />
      )}

      {/* TAB 5: CUSTOMER COMPLAINTS & JOB APPLICANTS */}
      {activeTab === 'complaints' && (
        <div className="space-y-6">
          <ComplaintsManager data={data} canEdit={canEdit} onSaved={handleSaved} onError={setError} />

          <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <FileText className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              <span>Website Job Applicants ({data.jobApplicants.length})</span>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-64 overflow-y-auto">
              {data.jobApplicants.map((app) => (
                <div key={app.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">{app.applicantName}</div>
                    <div className="text-zinc-500">
                      {app.email} · {app.phone} · {app.experienceYears} yrs
                      {app.attachments?.length ? ` · ${app.attachments.length} doc${app.attachments.length > 1 ? 's' : ''}` : ''}
                    </div>
                  </div>
                  <select
                    aria-label={`Status for ${app.applicantName}`}
                    disabled={!canEdit && data.viewer.departmentId !== 'dept-hr' && data.viewer.role !== 'MD'}
                    value={app.status}
                    onChange={async (e) => {
                      try {
                        const updated = await storageService.updateJobApplicantStatus(
                          app.id,
                          e.target.value as JobApplicant['status']
                        );
                        handleSaved(updated, `Updated applicant ${app.applicantName} status.`);
                      } catch (err) {
                        setError((err as Error).message);
                      }
                    }}
                    className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono text-[11px]"
                  >
                    <option value="applied">applied</option>
                    <option value="shortlisted">shortlisted</option>
                    <option value="interview">interview</option>
                    <option value="hired">hired</option>
                    <option value="rejected">rejected</option>
                  </select>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <UploadProgressModal
        isOpen={commanderUploadModalOpen}
        title="Commander Portrait Upload"
        subtitle="MinMax Family Leadership · Bound & Audit Logged"
        filename={commanderFileRef.current?.name}
        fileSizeBytes={commanderFileRef.current?.size}
        companyId={data.activeCompanyId}
        targetRecordLabel={commanderDraft.nameEn || 'MinMax Family Leadership'}
        status={commanderUploadStatus}
        onAbort={() => commanderAbortRef.current?.abort()}
        onRetry={
          commanderFileRef.current
            ? () => void handleCommanderPortraitUpload(commanderFileRef.current)
            : undefined
        }
        onClose={() => setCommanderUploadModalOpen(false)}
      />
    </div>
  );
};
