import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  FileDown,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  MessageSquareWarning,
  Newspaper,
  Package,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CompanyProfileConfig,
  ExecutiveCommanderProfile,
  FooterControlConfig,
  HeaderControlConfig,
  HomeHeroSectionConfig,
  JobApplicant,
  Language,
  ProductItem,
  SiteSettings,
} from '../core/types';
import {
  DEFAULT_COMMANDER_PROFILE,
  DEFAULT_FOOTER_CONTROL,
  DEFAULT_HEADER_CONTROL,
  DEFAULT_HERO_SECTION,
} from '../core/publicPortalSeeds';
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
  const [headerDraft, setHeaderDraft] = useState<HeaderControlConfig>({
    ...DEFAULT_HEADER_CONTROL,
    ...(data.siteSettings.headerControl || {}),
  });
  const [heroDraft, setHeroDraft] = useState<HomeHeroSectionConfig>({
    ...DEFAULT_HERO_SECTION,
    ...(data.siteSettings.heroSection || {}),
  });
  const [footerDraft, setFooterDraft] = useState<FooterControlConfig>({
    ...DEFAULT_FOOTER_CONTROL,
    ...(data.siteSettings.footerControl || {}),
  });
  const [commanderUploadStatus, setCommanderUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [commanderPreviewError, setCommanderPreviewError] = useState(false);
  const [heroUploadStatus, setHeroUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [productUploadStatus, setProductUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [activeUploadModalKind, setActiveUploadModalKind] = useState<'commander' | 'hero_banner' | 'product_image' | null>(null);
  const [commanderSaveStatus, setCommanderSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const [chromeSaveStatus, setChromeSaveStatus] = useState<ActionStatusState>(createIdleStatus());
  const commanderFileRef = useRef<File | null>(null);
  const commanderAbortRef = useRef<AbortController | null>(null);
  const heroFileRef = useRef<File | null>(null);
  const heroAbortRef = useRef<AbortController | null>(null);
  const productFileRef = useRef<File | null>(null);
  const productAbortRef = useRef<AbortController | null>(null);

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
    setHeaderDraft({
      ...DEFAULT_HEADER_CONTROL,
      ...(data.siteSettings.headerControl || {}),
    });
    setHeroDraft({
      ...DEFAULT_HERO_SECTION,
      ...(data.siteSettings.heroSection || {}),
    });
    setFooterDraft({
      ...DEFAULT_FOOTER_CONTROL,
      ...(data.siteSettings.footerControl || {}),
    });
    if (Array.isArray(data.siteSettings.consultationSlots)) {
      setSlotsText(data.siteSettings.consultationSlots.join('\n'));
    }
  }, [data.siteSettings]);

  useEffect(() => {
    setCommanderPreviewError(false);
  }, [commanderDraft.photoDataUrl]);

  useEffect(() => {
    setSelectedProduct((prev) => {
      if (!data.products.length) return null;
      if (prev && prev.id === '') return prev;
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
      const savedItem =
        updated.products.find((p) => p.sku === selectedProduct.sku) ||
        updated.products.find((p) => p.id === selectedProduct.id) ||
        updated.products[0] ||
        null;
      if (savedItem) setSelectedProduct(savedItem);
      handleSaved(updated, `Saved product "${selectedProduct.nameEn}".`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  function createBlankProductDraft() {
    const firstCat = data.productCategories[0];
    setSelectedProduct({
      id: '',
      companyId: data.activeCompanyId,
      sku: `MM-RACK-${String(data.products.length + 1).padStart(3, '0')}`,
      slug: '',
      categorySlug: firstCat?.slug || 'heavy-duty-pallet-rack',
      categoryPath: [firstCat?.nameEn || 'Warehouse Storage Racks'],
      nameEn: '',
      nameBn: '',
      shortDescEn: '',
      shortDescBn: '',
      featured: true,
      isPlaceholder: false,
      publishedToWeb: true,
      imageUrl: null,
      imageAlt: 'MinMax engineered industrial storage rack',
      specs: [
        { parameter: 'Load Capacity / Level', value: '2,000 kg UDL', verificationStatus: 'verified' },
        { parameter: 'Steel Grade', value: 'Q355B Structural Coil', verificationStatus: 'verified' },
        { parameter: 'Powder Coating', value: '70+ micron epoxy-polyester', verificationStatus: 'verified' },
      ],
      applications: ['Logistics & 3PL', 'RMG Warehouse'],
      prosCons: { pros: ['Modular boltless beam levels'], cons: ['Requires level concrete slab'] },
      selectionGuidance: 'Verify pallet dimensions and forklift aisle clearance before final sign-off.',
      seoTitle: '',
      seoDescription: '',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    });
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
        headerControl: headerDraft,
        heroSection: heroDraft,
        footerControl: footerDraft,
        consultationSlots: parsedSlots,
      });
      handleSaved(updated, 'Saved factory live telemetry, engineering policies, and portal controls.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSection(null);
    }
  }

  async function handleSaveHeaderHeroFooter(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) {
      setChromeSaveStatus(
        createFailedStatus('Website CMS permission is required to save Header, Hero, and Footer controls.', 'FORBIDDEN', false)
      );
      return;
    }
    if (!heroDraft.headlineEn.trim()) {
      setChromeSaveStatus(createFailedStatus('Hero Headline (EN) is required.', 'VALIDATION_ERROR', false));
      return;
    }
    setChromeSaveStatus(createProgressStatus(35, 'Syncing Header, Home 1st Section, and Footer controls...'));
    try {
      const updated = await storageService.saveSiteSettings({
        ...settingsDraft,
        headerControl: headerDraft,
        heroSection: heroDraft,
        footerControl: footerDraft,
      });
      onUpdated(updated);
      setChromeSaveStatus(createDoneStatus('Header, Home 1st Section & Footer settings published live.'));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not save Header, Hero, and Footer settings.');
      setChromeSaveStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function handleCommanderPortraitUpload(file: File | null) {
    commanderFileRef.current = file;
    setActiveUploadModalKind('commander');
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
        setCommanderPreviewError(false);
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

  async function handleHeroBannerUpload(file: File | null) {
    heroFileRef.current = file;
    setActiveUploadModalKind('hero_banner');
    heroAbortRef.current?.abort();
    const controller = new AbortController();
    heroAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp'],
      maxBytes: 4 * 1024 * 1024,
      minBytes: 1,
      label: 'Home Hero Banner',
    };

    await runGuidedUpload({
      file,
      rules,
      context: {
        authenticated: true,
        hasPermission: canEdit,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Website CMS permission is required to upload the Home Hero image.',
        activeCompanyId: data.activeCompanyId,
      },
      signal: controller.signal,
      onStatus: setHeroUploadStatus,
      transfer: async (dataUrl, reportPct) => {
        const res = await storageService.uploadMediaAsset(
          {
            targetType: 'hero_banner',
            targetId: 'home-hero-banner',
            companyId: data.activeCompanyId,
            base64Data: dataUrl,
            filename: file?.name || 'hero-banner.png',
          },
          { onProgress: reportPct, signal: controller.signal }
        );
        setHeroDraft((prev) => ({
          ...prev,
          heroImageUrl: res.sanitizedDataUrl,
        }));
        onUpdated(res.bootstrap);
        return res;
      },
    });
  }

  async function handleProductPhotoUpload(file: File | null) {
    if (!selectedProduct) return;
    productFileRef.current = file;
    setActiveUploadModalKind('product_image');
    productAbortRef.current?.abort();
    const controller = new AbortController();
    productAbortRef.current = controller;

    const rules: UploadValidationRules = {
      allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
      allowedMimePrefixesOrExact: ['image/png', 'image/jpeg', 'image/webp'],
      maxBytes: 4 * 1024 * 1024,
      minBytes: 1,
      label: 'Product Showcase Photo',
    };

    await runGuidedUpload({
      file,
      rules,
      context: {
        authenticated: true,
        hasPermission: canEdit,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Website CMS permission is required to upload product showcase photos.',
        activeCompanyId: data.activeCompanyId,
      },
      signal: controller.signal,
      onStatus: setProductUploadStatus,
      transfer: async (dataUrl, reportPct) => {
        const res = await storageService.uploadMediaAsset(
          {
            targetType: 'product_image',
            targetId: selectedProduct.id || selectedProduct.sku || 'new-product',
            companyId: selectedProduct.companyId || data.activeCompanyId,
            base64Data: dataUrl,
            filename: file?.name || 'product-photo.png',
          },
          { onProgress: reportPct, signal: controller.signal }
        );
        setSelectedProduct((prev) => (prev ? { ...prev, imageUrl: res.sanitizedDataUrl } : prev));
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            Website CMS, Public Portal Control &amp; Site Health
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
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
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Activity className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          <span>Website Health Diagnostics (Live Audit)</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Placeholder Specs</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {health.staleProducts} / {data.products.length}
            </div>
          </div>
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Missing Photos</div>
            <div className="text-lg font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {health.missingProductImages}
            </div>
          </div>
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Live Clients</div>
            <div className="text-lg font-mono font-bold tabular-nums mt-1">
              {health.publishedClients} live · {health.expiringClientLogos} exp
            </div>
          </div>
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Brochures Live</div>
            <div className="text-lg font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
              {publishedBrochuresCount}
            </div>
          </div>
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Open Complaints</div>
            <div
              className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                openComplaintsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {openComplaintsCount}
            </div>
          </div>
          <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
            <div className="text-[var(--text-secondary)]">Leads / Actions</div>
            <div className="text-lg font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {health.totalConversions}
            </div>
          </div>
        </div>
      </section>

      {/* CMS Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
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
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]'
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
              className="lg:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-display font-semibold">
                Company Identity, Taglines &amp; Public Contacts
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Platform / Brand Title</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.platformTitle}
                    onChange={(e) => setProfileDraft({ ...profileDraft, platformTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Legal Entity Name</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.mainLegalEntity}
                    onChange={(e) => setProfileDraft({ ...profileDraft, mainLegalEntity: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Completed Projects Stat</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.completedProjects}
                    onChange={(e) => setProfileDraft({ ...profileDraft, completedProjects: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Years Experience Stat</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.yearsExperience}
                    onChange={(e) => setProfileDraft({ ...profileDraft, yearsExperience: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Public Hotline</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.hotline}
                    onChange={(e) => setProfileDraft({ ...profileDraft, hotline: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">WhatsApp Floating Number</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.whatsappNumber}
                    onChange={(e) => setProfileDraft({ ...profileDraft, whatsappNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Tagline (EN)</span>
                <input
                  disabled={!canUpdateProfile}
                  value={profileDraft.taglineEn}
                  onChange={(e) => setProfileDraft({ ...profileDraft, taglineEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Company Summary (EN)</span>
                <textarea
                  rows={2}
                  disabled={!canUpdateProfile}
                  value={profileDraft.summaryEn}
                  onChange={(e) => setProfileDraft({ ...profileDraft, summaryEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Headquarters Address</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.hqAddress}
                    onChange={(e) => setProfileDraft({ ...profileDraft, hqAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Gazipur Plant Address</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={profileDraft.factoryAddress}
                    onChange={(e) => setProfileDraft({ ...profileDraft, factoryAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
              className="lg:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-display font-semibold">
                Portal Visibility, Plant Capacity &amp; Engineering Policy
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50">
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
                  <span className="text-[var(--text-secondary)]">Monthly Steel Output</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.monthlyCapacityTons ?? '450 MT / Month'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, monthlyCapacityTons: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Factory Floor Area</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.factoryFloorAreaSqft ?? '45,000+ sq ft'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, factoryFloorAreaSqft: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">CNC &amp; Roll-Forming Lines</span>
                  <input
                    disabled={!canEdit}
                    value={settingsDraft.cncLinesCount ?? '6 Automated Lines'}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, cncLinesCount: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Complaint Response SLA (Hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    disabled={!canEdit}
                    value={settingsDraft.complaintSlaHours ?? 24}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, complaintSlaHours: Number(e.target.value || 24) })
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">About Mission Statement (/about &amp; /company)</span>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={settingsDraft.aboutMissionEn ?? ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, aboutMissionEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Consultation Time Slots (One per line for /consultation)</span>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={slotsText}
                  onChange={(e) => setSlotsText(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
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
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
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
              <div className="md:col-span-4 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-3">
                <div className="aspect-square max-h-64 mx-auto rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-center">
                  {commanderDraft.photoDataUrl && !commanderPreviewError ? (
                    <img
                      src={commanderDraft.photoDataUrl}
                      alt={commanderDraft.nameEn}
                      onError={() => setCommanderPreviewError(true)}
                      className="w-full h-full object-cover object-[center_14%]"
                    />
                  ) : (
                    <div className="p-4 text-center space-y-1.5 text-[var(--text-secondary)]">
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
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium cursor-pointer hover:bg-[var(--surface-elevated)]">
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
                        className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] text-red-600"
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
                  <span className="text-[var(--text-secondary)]">Section Heading (EN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.sectionTitleEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, sectionTitleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Section Heading (BN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.sectionTitleBn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, sectionTitleBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Commander Name (EN)</span>
                  <input
                    required
                    disabled={!canUpdateProfile}
                    data-testid="commander-name-en"
                    value={commanderDraft.nameEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-semibold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Commander Name (BN)</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.nameBn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, nameBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Designation / Command Title (EN)</span>
                  <input
                    required
                    disabled={!canUpdateProfile}
                    value={commanderDraft.titleEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, titleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Command Tag / Tenure</span>
                  <input
                    disabled={!canUpdateProfile}
                    value={commanderDraft.badgeLabel}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, badgeLabel: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[var(--text-secondary)]">Executive Command Statement (Quote EN)</span>
                  <textarea
                    rows={2}
                    disabled={!canUpdateProfile}
                    value={commanderDraft.quoteEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, quoteEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[var(--text-secondary)]">Leadership Bio (EN)</span>
                  <textarea
                    rows={2}
                    disabled={!canUpdateProfile}
                    value={commanderDraft.bioEn}
                    onChange={(e) => setCommanderDraft({ ...commanderDraft, bioEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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

          {/* Header, Home Page 1st Section (Hero) & Footer CMS Control */}
          <form
            onSubmit={handleSaveHeaderHeroFooter}
            data-testid="cms-header-hero-footer-form"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-6 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-display font-semibold">
                <LayoutTemplate className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Header, Home 1st Section (Hero) &amp; Footer Control</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                Changes reflect immediately across Public Header, Home Hero &amp; Footer
              </span>
            </div>

            {/* 1. Header Control */}
            <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 space-y-3">
              <div className="font-display font-semibold text-xs text-[var(--brand-interactive)]">
                1. Public Header Section Control
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={headerDraft.showTopTrustStrip}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, showTopTrustStrip: e.target.checked })}
                  />
                  <span>Show Secondary Utility / ISO Trust Bar</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={headerDraft.showErpPortalButton}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, showErpPortalButton: e.target.checked })}
                  />
                  <span>Show &ldquo;ERP Portal&rdquo; Sign-In Button in Header</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Trust Strip Badge (EN)</span>
                  <input
                    disabled={!canEdit}
                    data-testid="cms-header-trust-en"
                    value={headerDraft.trustStripBadgeEn}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, trustStripBadgeEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Trust Strip Badge (BN)</span>
                  <input
                    disabled={!canEdit}
                    value={headerDraft.trustStripBadgeBn}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, trustStripBadgeBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Header Primary CTA (EN)</span>
                  <input
                    disabled={!canEdit}
                    data-testid="cms-header-cta-en"
                    value={headerDraft.ctaLabelEn}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, ctaLabelEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Header Primary CTA (BN)</span>
                  <input
                    disabled={!canEdit}
                    value={headerDraft.ctaLabelBn}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, ctaLabelBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Header CTA Route</span>
                  <select
                    disabled={!canEdit}
                    value={headerDraft.ctaPath}
                    onChange={(e) => setHeaderDraft({ ...headerDraft, ctaPath: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  >
                    <option value="/contact">/contact</option>
                    <option value="/consultation">/consultation</option>
                    <option value="/configurator">/configurator</option>
                    <option value="/quote-tracker">/quote-tracker</option>
                    <option value="/products">/products</option>
                  </select>
                </label>
              </div>
            </div>

            {/* 2. Home Page 1st Section (Hero) Control */}
            <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 space-y-4">
              <div className="font-display font-semibold text-xs text-[var(--brand-interactive)]">
                2. Home Page 1st Section (Hero Image &amp; Copy Control)
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-4 space-y-3">
                  <div className="aspect-[16/10] rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-center">
                    {heroDraft.heroImageUrl ? (
                      <img
                        src={heroDraft.heroImageUrl}
                        alt="Home Hero Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-zinc-400 flex flex-col items-center gap-1">
                        <ImageIcon className="w-6 h-6" aria-hidden="true" />
                        <span>No Hero Banner Set</span>
                      </div>
                    )}
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Image URL / Asset Path</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.heroImageUrl}
                      onChange={(e) => setHeroDraft({ ...heroDraft, heroImageUrl: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                    />
                  </label>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium cursor-pointer hover:bg-[var(--surface-elevated)]">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload Hero Banner</span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        data-testid="hero-banner-upload-input"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          handleHeroBannerUpload(f);
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}
                  <ActionStatusNotice
                    status={heroUploadStatus}
                    onCancel={() => heroAbortRef.current?.abort()}
                    onRetry={() => handleHeroBannerUpload(heroFileRef.current)}
                    onDismiss={() => setHeroUploadStatus(createIdleStatus())}
                  />
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Eyebrow (EN)</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.eyebrowEn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, eyebrowEn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Eyebrow (BN)</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.eyebrowBn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, eyebrowBn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Headline (EN)</span>
                    <input
                      required
                      disabled={!canEdit}
                      data-testid="cms-hero-headline-en"
                      value={heroDraft.headlineEn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, headlineEn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-semibold"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Headline (BN)</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.headlineBn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, headlineBn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[var(--text-secondary)]">Hero Subheadline (EN)</span>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={heroDraft.subheadlineEn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, subheadlineEn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[var(--text-secondary)]">Hero Subheadline (BN)</span>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={heroDraft.subheadlineBn}
                      onChange={(e) => setHeroDraft({ ...heroDraft, subheadlineBn: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Primary CTA Label (EN) &amp; Route</span>
                    <div className="flex gap-1.5">
                      <input
                        disabled={!canEdit}
                        value={heroDraft.primaryCtaLabelEn}
                        onChange={(e) => setHeroDraft({ ...heroDraft, primaryCtaLabelEn: e.target.value })}
                        className="flex-1 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                      <input
                        disabled={!canEdit}
                        value={heroDraft.primaryCtaPath}
                        onChange={(e) => setHeroDraft({ ...heroDraft, primaryCtaPath: e.target.value })}
                        className="w-36 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                      />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Secondary CTA Label (EN) &amp; Route</span>
                    <div className="flex gap-1.5">
                      <input
                        disabled={!canEdit}
                        value={heroDraft.secondaryCtaLabelEn}
                        onChange={(e) => setHeroDraft({ ...heroDraft, secondaryCtaLabelEn: e.target.value })}
                        className="flex-1 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                      <input
                        disabled={!canEdit}
                        value={heroDraft.secondaryCtaPath}
                        onChange={(e) => setHeroDraft({ ...heroDraft, secondaryCtaPath: e.target.value })}
                        className="w-32 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                      />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Image Plant Caption</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.heroBadgeLocation}
                      onChange={(e) => setHeroDraft({ ...heroDraft, heroBadgeLocation: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-secondary)]">Hero Image ISO Badge</span>
                    <input
                      disabled={!canEdit}
                      value={heroDraft.heroBadgeIso}
                      onChange={(e) => setHeroDraft({ ...heroDraft, heroBadgeIso: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 3. Footer Control */}
            <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 space-y-3">
              <div className="font-display font-semibold text-xs text-[var(--brand-interactive)]">
                3. Public Footer Section Control
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={footerDraft.showPlantAddress}
                    onChange={(e) => setFooterDraft({ ...footerDraft, showPlantAddress: e.target.checked })}
                  />
                  <span>Display Gazipur Plant Address in Footer</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={footerDraft.showConcernsColumn}
                    onChange={(e) => setFooterDraft({ ...footerDraft, showConcernsColumn: e.target.checked })}
                  />
                  <span>Show MinMax Family Concerns Column</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Footer Brand Summary (EN)</span>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={footerDraft.brandSummaryEn}
                    onChange={(e) => setFooterDraft({ ...footerDraft, brandSummaryEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Footer Brand Summary (BN)</span>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={footerDraft.brandSummaryBn}
                    onChange={(e) => setFooterDraft({ ...footerDraft, brandSummaryBn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Copyright Text</span>
                  <input
                    disabled={!canEdit}
                    data-testid="cms-footer-copyright"
                    value={footerDraft.copyrightText}
                    onChange={(e) => setFooterDraft({ ...footerDraft, copyrightText: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Legal / Engineering Notice Label (EN)</span>
                  <input
                    disabled={!canEdit}
                    value={footerDraft.legalNoteEn}
                    onChange={(e) => setFooterDraft({ ...footerDraft, legalNoteEn: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
              </div>
            </div>

            <ActionStatusNotice
              status={chromeSaveStatus}
              onDismiss={() => setChromeSaveStatus(createIdleStatus())}
            />

            {canEdit && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="save-header-hero-footer-btn"
                  className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
                >
                  Save Header, Hero &amp; Footer Controls
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 2: PRODUCTS, SOLUTIONS & INDUSTRIES */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-display font-semibold">
                  <Package className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>Catalog Products ({data.products.length}) &amp; Showcase Control</span>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    data-testid="cms-new-product-btn"
                    onClick={createBlankProductDraft}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New Product</span>
                  </button>
                )}
              </div>

              <select
                aria-label="Select catalog product to inspect"
                value={selectedProduct?.id ?? ''}
                onChange={(e) => setSelectedProduct(data.products.find((p) => p.id === e.target.value) ?? null)}
                className="w-full px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                {selectedProduct?.id === '' && <option value="">+ Creating New Showcase Product</option>}
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameEn} ({p.sku}) {p.isPlaceholder ? '— [Placeholder – Verify Specs]' : '— [Verified]'}
                  </option>
                ))}
              </select>

              {selectedProduct && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">SKU</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.sku}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, sku: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Category</span>
                      <select
                        disabled={!canEdit}
                        value={selectedProduct.categorySlug}
                        onChange={(e) => {
                          const cat = data.productCategories.find((c) => c.slug === e.target.value);
                          setSelectedProduct({
                            ...selectedProduct,
                            categorySlug: e.target.value,
                            categoryPath: cat ? [cat.nameEn] : selectedProduct.categoryPath,
                          });
                        }}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      >
                        {data.productCategories.map((cat) => (
                          <option key={cat.id} value={cat.slug}>
                            {cat.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">URL Slug</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.slug}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, slug: e.target.value })}
                        placeholder="auto-from-name"
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Product Name (EN)</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.nameEn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, nameEn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Product Name (BN)</span>
                      <input
                        disabled={!canEdit}
                        value={selectedProduct.nameBn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, nameBn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Short Summary (EN)</span>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={selectedProduct.shortDescEn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, shortDescEn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">Short Summary (BN)</span>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={selectedProduct.shortDescBn}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, shortDescBn: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                      />
                    </label>
                  </div>

                  {/* Product Showcase Image Upload */}
                  <div className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-24 h-16 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden flex items-center justify-center shrink-0">
                        {selectedProduct.imageUrl ? (
                          <img
                            src={selectedProduct.imageUrl}
                            alt={selectedProduct.imageAlt || selectedProduct.nameEn}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-zinc-400" aria-hidden="true" />
                        )}
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1.5">
                        <input
                          disabled={!canEdit}
                          placeholder="Product Image URL or upload PNG/JPG/WebP"
                          value={selectedProduct.imageUrl || ''}
                          onChange={(e) =>
                            setSelectedProduct({ ...selectedProduct, imageUrl: e.target.value || null })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {canEdit && (
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium cursor-pointer hover:bg-[var(--surface-elevated)]">
                              <Upload className="w-3 h-3" aria-hidden="true" />
                              <span>Upload Product Photo</span>
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp"
                                data-testid="product-photo-upload-input"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = '';
                                  handleProductPhotoUpload(f);
                                }}
                                className="sr-only"
                              />
                            </label>
                          )}
                          {selectedProduct.imageUrl && canEdit && (
                            <button
                              type="button"
                              onClick={() => setSelectedProduct({ ...selectedProduct, imageUrl: null })}
                              className="text-rose-600 hover:underline"
                            >
                              Clear Photo
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    <ActionStatusNotice
                      status={productUploadStatus}
                      onCancel={() => productAbortRef.current?.abort()}
                      onRetry={() => handleProductPhotoUpload(productFileRef.current)}
                      onDismiss={() => setProductUploadStatus(createIdleStatus())}
                    />
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[var(--text-secondary)]">Image Alt Text (SEO)</span>
                    <input
                      disabled={!canEdit}
                      value={selectedProduct.imageAlt}
                      onChange={(e) => setSelectedProduct({ ...selectedProduct, imageAlt: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
                    <label className="inline-flex items-center gap-2 text-[var(--brand-interactive)] font-medium">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={selectedProduct.featured}
                        onChange={(e) => setSelectedProduct({ ...selectedProduct, featured: e.target.checked })}
                      />
                      <span>Featured on Home Showcase</span>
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

                  <div className="border border-[var(--border-subtle)] rounded overflow-hidden">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                        <tr>
                          <th className="py-2 px-3">Engineering Parameter</th>
                          <th className="py-2 px-3">Value</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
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
                                className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-display font-semibold">
                  <Sparkles className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>AI Bilingual Content Drafter (Draft Mode Only)</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Calls server-side <code className="font-mono">/api/ai/content-draft</code> to draft EN/BN copy, SEO meta, and alt text. Never auto-publishes.
                </p>
                <form onSubmit={handleAiDraft} className="flex gap-2">
                  <input
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder="e.g., Double-Deep Pallet Rack for Cold Storage"
                    className="flex-1 px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-2 text-xs">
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
                    className="flex items-center justify-between py-1 border-b border-zinc-100 dark:border-[var(--border-subtle)]/60 last:border-0"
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

          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <FileText className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              <span>Website Job Applicants ({data.jobApplicants.length})</span>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto no-scrollbar">
              {data.jobApplicants.map((app) => (
                <div key={app.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">{app.applicantName}</div>
                    <div className="text-[var(--text-secondary)]">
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
                    className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[11px]"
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
        isOpen={activeUploadModalKind !== null}
        title={
          activeUploadModalKind === 'hero_banner'
            ? 'Home Page Hero Banner Upload'
            : activeUploadModalKind === 'product_image'
            ? 'Product Showcase Image Upload'
            : 'Commander Portrait Upload'
        }
        subtitle={
          activeUploadModalKind === 'hero_banner'
            ? 'Home 1st Section · Company Bound & Audit Logged'
            : activeUploadModalKind === 'product_image'
            ? 'Catalog Showcase · Company Bound & Audit Logged'
            : 'MinMax Family Leadership · Bound & Audit Logged'
        }
        filename={
          activeUploadModalKind === 'hero_banner'
            ? heroFileRef.current?.name
            : activeUploadModalKind === 'product_image'
            ? productFileRef.current?.name
            : commanderFileRef.current?.name
        }
        fileSizeBytes={
          activeUploadModalKind === 'hero_banner'
            ? heroFileRef.current?.size
            : activeUploadModalKind === 'product_image'
            ? productFileRef.current?.size
            : commanderFileRef.current?.size
        }
        companyId={data.activeCompanyId}
        targetRecordLabel={
          activeUploadModalKind === 'hero_banner'
            ? 'Home Page 1st Section Hero'
            : activeUploadModalKind === 'product_image'
            ? selectedProduct?.nameEn || selectedProduct?.sku || 'Product Showcase'
            : commanderDraft.nameEn || 'MinMax Family Leadership'
        }
        status={
          activeUploadModalKind === 'hero_banner'
            ? heroUploadStatus
            : activeUploadModalKind === 'product_image'
            ? productUploadStatus
            : commanderUploadStatus
        }
        onAbort={() => {
          if (activeUploadModalKind === 'hero_banner') heroAbortRef.current?.abort();
          else if (activeUploadModalKind === 'product_image') productAbortRef.current?.abort();
          else commanderAbortRef.current?.abort();
        }}
        onRetry={
          activeUploadModalKind === 'hero_banner' && heroFileRef.current
            ? () => void handleHeroBannerUpload(heroFileRef.current)
            : activeUploadModalKind === 'product_image' && productFileRef.current
            ? () => void handleProductPhotoUpload(productFileRef.current)
            : activeUploadModalKind === 'commander' && commanderFileRef.current
            ? () => void handleCommanderPortraitUpload(commanderFileRef.current)
            : undefined
        }
        onClose={() => setActiveUploadModalKind(null)}
      />
    </div>
  );
};
