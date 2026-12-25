import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { CaseStudyItem, ClientLogoVariants, Language, PublicSitePayload } from '../../core/types';
import {
  buildMarqueeHalfTrack,
  extractClientFilterOptions,
  filterPublicClients,
  PublicClientItem,
} from '../../core/clientShowcase';
import { storageService } from '../../services/storageService';

interface ClientsAndPartnersProps {
  mode: 'home-section' | 'full-page';
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
}

interface LazyClientLogoProps {
  src: string | null;
  variants?: ClientLogoVariants | null;
  alt: string;
  sizeClass?: string;
  shouldLoad: boolean;
}

const LazyClientLogo: React.FC<LazyClientLogoProps> = ({
  src,
  variants,
  alt,
  sizeClass = 'h-12 w-36',
  shouldLoad,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const initials = useMemo(() => {
    return alt
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }, [alt]);

  const fallbackSrc = variants?.webp?.w320 || src;

  if (!fallbackSrc || failed) {
    return (
      <div
        className={`${sizeClass} rounded border border-slate-200 bg-slate-50 flex items-center justify-center gap-2 px-3 text-slate-600 select-none`}
      >
        <Building2 className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
        <span className="font-mono text-xs font-bold tracking-wide">{initials || 'MM'}</span>
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center ${sizeClass} overflow-hidden`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded bg-slate-200/70 dark:bg-slate-700/40"
        />
      )}
      {shouldLoad && (
        <picture className="flex items-center justify-center max-h-full max-w-full">
          {variants?.avif && (
            <source
              type="image/avif"
              srcSet={`${variants.avif.w160} 160w, ${variants.avif.w320} 320w, ${variants.avif.w640} 640w`}
              sizes="(max-width: 640px) 160px, 320px"
            />
          )}
          {variants?.webp && (
            <source
              type="image/webp"
              srcSet={`${variants.webp.w160} 160w, ${variants.webp.w320} 320w, ${variants.webp.w640} 640w`}
              sizes="(max-width: 640px) 160px, 320px"
            />
          )}
          <img
            src={fallbackSrc}
            alt={alt}
            width={180}
            height={64}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`max-h-full max-w-full w-auto h-auto object-contain transition-opacity duration-200 ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </picture>
      )}
    </div>
  );
};

function sanitizeExternalUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

export const ClientsAndPartners: React.FC<ClientsAndPartnersProps> = ({
  mode,
  siteData,
  language,
  onNavigate,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState<boolean>(mode === 'full-page');
  const [clients, setClients] = useState<PublicClientItem[]>(siteData.clients);
  const [caseStudies, setCaseStudies] = useState<CaseStudyItem[]>(siteData.caseStudies);
  const [environment, setEnvironment] = useState<string>(siteData.environment);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [marqueePaused, setMarqueePaused] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedProjectType, setSelectedProjectType] = useState<string>('');
  const [selectedSheet, setSelectedSheet] = useState<number | null>(null);
  const [featuredOnly, setFeaturedOnly] = useState<boolean>(false);
  const [homePage, setHomePage] = useState<number>(0);
  const [activeClient, setActiveClient] = useState<PublicClientItem | null>(null);

  // Keep local state aligned if parent siteData refreshes
  useEffect(() => {
    setClients(siteData.clients);
    setCaseStudies(siteData.caseStudies);
    setEnvironment(siteData.environment);
  }, [siteData]);

  // IntersectionObserver for lazy-loading images cleanly when scrolled near viewport
  useEffect(() => {
    if (inView || !sectionRef.current || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [inView]);

  // Fetch latest ERP-approved client records on mount (reconciles real-time CMS/Sales changes)
  async function syncFromErp() {
    setSyncing(true);
    setSyncError(null);
    try {
      const fresh = await storageService.fetchPublicSiteData();
      setClients(fresh.clients);
      setCaseStudies(fresh.caseStudies);
      setEnvironment(fresh.environment);
    } catch (err) {
      setSyncError((err as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    let active = true;
    storageService
      .fetchPublicSiteData()
      .then((fresh) => {
        if (!active) return;
        setClients(fresh.clients);
        setCaseStudies(fresh.caseStudies);
        setEnvironment(fresh.environment);
      })
      .catch(() => {
        // Initial hydrated siteData.clients remains available cleanly
      });
    return () => {
      active = false;
    };
  }, []);

  // Close client modal with Escape key
  useEffect(() => {
    if (!activeClient) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveClient(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeClient]);

  const filterOptions = useMemo(() => extractClientFilterOptions(clients), [clients]);

  const filteredClients = useMemo(
    () =>
      filterPublicClients(clients, {
        industry: selectedIndustry,
        country: selectedCountry,
        projectType: selectedProjectType,
        sheetNumber: selectedSheet,
        search: searchQuery,
        featuredOnly,
      }),
    [clients, selectedIndustry, selectedCountry, selectedProjectType, selectedSheet, searchQuery, featuredOnly]
  );

  const availableSheets = useMemo(() => {
    const counts = new Map<number, { label: string; count: number }>();
    for (const c of clients) {
      if (typeof c.logoSheetNumber === 'number') {
        const existing = counts.get(c.logoSheetNumber);
        if (existing) existing.count += 1;
        else counts.set(c.logoSheetNumber, { label: c.logoSheet || `Sheet ${c.logoSheetNumber}`, count: 1 });
      }
    }
    return Array.from(counts.entries()).sort((a, b) => a[0] - b[0]);
  }, [clients]);

  const marqueeHalf = useMemo(() => buildMarqueeHalfTrack(clients, 6), [clients]);

  const hasActiveFilters = Boolean(
    selectedIndustry || selectedCountry || selectedProjectType || selectedSheet || searchQuery.trim() || featuredOnly
  );

  function resetFilters() {
    setSearchQuery('');
    setSelectedIndustry('');
    setSelectedCountry('');
    setSelectedProjectType('');
    setSelectedSheet(null);
    setFeaturedOnly(false);
    setHomePage(0);
  }

  // Always reset to page 1 when switching industry or other filters
  useEffect(() => {
    setHomePage(0);
  }, [selectedIndustry, selectedCountry, selectedProjectType, selectedSheet, searchQuery, featuredOnly]);

  function handleSelectClient(client: PublicClientItem) {
    storageService.trackClientClick(client.id);
    setActiveClient(client);
  }

  const caseStudyById = useMemo(() => {
    const map = new Map<string, CaseStudyItem>();
    for (const cs of caseStudies) {
      map.set(cs.id, cs);
    }
    return map;
  }, [caseStudies]);

  // ERP workflow rule: hide public Home showcase cleanly if 0 published/approved clients exist
  if (mode === 'home-section' && clients.length === 0) {
    return null;
  }

  const isBn = language === 'bn';
  const HOME_CARDS_PER_PAGE = 8;
  const totalHomePages = Math.max(1, Math.ceil(filteredClients.length / HOME_CARDS_PER_PAGE));
  const safeHomePage = Math.min(homePage, totalHomePages - 1);
  const homePageStart = safeHomePage * HOME_CARDS_PER_PAGE;
  const displayedCards =
    mode === 'home-section'
      ? filteredClients.slice(homePageStart, homePageStart + HOME_CARDS_PER_PAGE)
      : filteredClients;
  const showHomePager = mode === 'home-section' && totalHomePages > 1;
  const rangeStart = filteredClients.length === 0 ? 0 : homePageStart + 1;
  const rangeEnd = Math.min(filteredClients.length, homePageStart + displayedCards.length);

  function goPrevHomePage() {
    setHomePage((prev) => (prev - 1 + totalHomePages) % totalHomePages);
  }

  function goNextHomePage() {
    setHomePage((prev) => (prev + 1) % totalHomePages);
  }
  const activeCaseStudy =
    activeClient?.linkedCaseStudyId ? caseStudyById.get(activeClient.linkedCaseStudyId) ?? null : null;
  const activeSafeUrl = activeClient ? sanitizeExternalUrl(activeClient.websiteUrl) : null;

  return (
    <section
      ref={sectionRef}
      aria-label={isBn ? 'ক্লায়েন্ট ও পার্টনার' : 'Clients and Partners'}
      className={
        mode === 'home-section'
          ? 'border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-12'
          : 'max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8'
      }
    >
      <div className={mode === 'home-section' ? 'max-w-7xl mx-auto px-4 sm:px-6 space-y-7' : 'space-y-8'}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--brand-interactive)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isBn
                  ? 'ইআরপি অনুমোদিত ও এনডিএ-মুক্ত ক্লায়েন্ট প্রদর্শনী'
                  : 'ERP-Verified Partner Showcase · NDA-Free & Permissioned'}
              </span>
            </div>

            {mode === 'home-section' ? (
              <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--text-primary)] [text-wrap:balance]">
                {isBn
                  ? 'লজিস্টিকস, আরএমজি, ফার্মা ও ইন্ডাস্ট্রিয়াল পার্টনারবৃন্দ'
                  : 'Clients & Partners Across Logistics, RMG & Industry'}
              </h2>
            ) : (
              <h1 className="text-3xl font-display font-bold text-[var(--text-primary)] [text-wrap:balance]">
                {isBn ? 'আমাদের ক্লায়েন্ট ও প্রজেক্টসমূহ' : 'Clients & Partners'}
              </h1>
            )}

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {isBn
                ? 'প্রতিটি লোগো ও কেস স্টাডি ইআরপি সেলস-কেস ওয়ার্কফ্লো থেকে সরাসরি সিঙ্ক হয়—লিখিত অনুমোদন ও মেয়াদ যাচাইকৃত।'
                : 'Synced directly from MinMax ERP with signed display permission, expiry tracking, and zero exposure of NDA accounts.'}
              {environment === 'trial' && clients.some((c) => c.isSampleDemo) && (
                <span className="ml-1.5 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                  (Includes labeled trial sample entries)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMarqueePaused((p) => !p)}
              aria-pressed={marqueePaused}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap shrink-0"
            >
              {marqueePaused ? (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBn ? 'মার্কি চালু করুন' : 'Resume Marquee'}</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBn ? 'মার্কি থামান' : 'Pause Marquee'}</span>
                </>
              )}
            </button>

            {mode === 'full-page' && (
              <button
                type="button"
                onClick={syncFromErp}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isBn ? 'ইআরপি সিঙ্ক' : 'Refresh ERP Data'}</span>
              </button>
            )}

            {mode === 'home-section' && (
              <button
                type="button"
                onClick={() => onNavigate('/clients')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <span>{isBn ? 'সব পার্টনার দেখুন' : `Explore All (${clients.length})`}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {syncError && (
          <div className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>Unable to refresh live ERP client data: {syncError}</span>
            <button
              type="button"
              onClick={syncFromErp}
              className="px-2.5 py-1 rounded border border-red-500/40 font-semibold hover:bg-red-500/10 whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        )}

        {/* 1. Auto-Scrolling Logo Marquee */}
        {clients.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
              <span>
                {isBn
                  ? 'স্বয়ংক্রিয় পার্টনার লোগো স্ট্রিপ · বিস্তারিত জানতে লোগোতে ক্লিক করুন'
                  : 'Approved Partner Strip · Hover to pause, click any logo for installation specs'}
              </span>
              <span className="tabular-nums">{clients.length} Approved</span>
            </div>

            <div
              className="mm-marquee-container relative overflow-hidden bg-transparent py-5"
              data-testid="clients-marquee"
              style={{
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)',
                maskImage:
                  'linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)',
              }}
            >
              <div
                className="mm-marquee-track gap-5 px-2"
                data-paused={marqueePaused ? 'true' : 'false'}
                style={{
                  animationDuration: `${Math.max(60, Math.round(marqueeHalf.length * 6.2))}s`,
                }}
              >
                {marqueeHalf.map((cli, idx) => (
                  <button
                    key={`m1-${cli.id}-${idx}`}
                    type="button"
                    onClick={() => handleSelectClient(cli)}
                    className="shrink-0 w-64 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] p-3 flex items-center gap-3 text-left transition-colors focus-visible:outline-2"
                  >
                    <div className="bg-transparent dark:bg-white rounded-md px-1.5 py-1 shrink-0 flex items-center justify-center">
                      <LazyClientLogo
                        src={cli.logoDataUrl}
                        variants={cli.logoVariants}
                        alt={cli.displayName}
                        sizeClass="h-10 w-24"
                        shouldLoad={inView}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {cli.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {cli.industry}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--brand-interactive)] tabular-nums truncate whitespace-nowrap">
                        {cli.country} · {cli.firstProjectYear}
                      </div>
                    </div>
                  </button>
                ))}

                {/* Seamless duplicate half for infinite -50% CSS marquee loop */}
                {marqueeHalf.map((cli, idx) => (
                  <button
                    key={`m2-${cli.id}-${idx}`}
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => handleSelectClient(cli)}
                    className="shrink-0 w-64 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] p-3 flex items-center gap-3 text-left transition-colors"
                  >
                    <div className="bg-transparent dark:bg-white rounded-md px-1.5 py-1 shrink-0 flex items-center justify-center">
                      <LazyClientLogo
                        src={cli.logoDataUrl}
                        variants={cli.logoVariants}
                        alt={cli.displayName}
                        sizeClass="h-10 w-24"
                        shouldLoad={inView}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {cli.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {cli.industry}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--brand-interactive)] tabular-nums truncate whitespace-nowrap">
                        {cli.country} · {cli.firstProjectYear}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. Filter Bar */}
        {clients.length > 0 && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3.5 space-y-3">
            {mode === 'full-page' ? (
              <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center text-xs">
                <div className="lg:col-span-4 relative">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label={isBn ? 'ক্লায়েন্ট খুঁজুন' : 'Search clients, rack systems, or industries'}
                    placeholder={isBn ? 'নাম, খাত বা প্রজেক্ট খুঁজুন...' : 'Search partner, industry, or rack system...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  />
                </div>

                <div className="lg:col-span-2">
                  <select
                    aria-label="Filter by industry"
                    value={selectedIndustry}
                    onChange={(e) => setSelectedIndustry(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  >
                    <option value="">All Industries</option>
                    {filterOptions.industries.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <select
                    aria-label="Filter by country"
                    value={selectedCountry}
                    onChange={(e) => setSelectedCountry(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  >
                    <option value="">All Countries</option>
                    {filterOptions.countries.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <select
                    aria-label="Filter by project type"
                    value={selectedProjectType}
                    onChange={(e) => setSelectedProjectType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]"
                  >
                    <option value="">All Systems</option>
                    {filterOptions.projectTypes.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={featuredOnly}
                    onClick={() => setFeaturedOnly((f) => !f)}
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      featuredOnly
                        ? 'text-white border-transparent'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                    }`}
                    style={featuredOnly ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Featured</span>
                  </button>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              {availableSheets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <span className="text-[11px] font-mono text-[var(--text-secondary)] mr-1">
                    {isBn ? 'লোগো শীট:' : 'Logo Sheet:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSheet(null)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedSheet === null
                        ? 'text-white border-transparent'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={selectedSheet === null ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                  >
                    All ({clients.length})
                  </button>
                  {availableSheets.map(([num, meta]) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setSelectedSheet(selectedSheet === num ? null : num)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                        selectedSheet === num
                          ? 'text-white border-transparent'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                      style={selectedSheet === num ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      Sheet {num} ({meta.count})
                    </button>
                  ))}
                  <span className="ml-auto text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                    Showing {filteredClients.length} of {clients.length}
                  </span>
                </div>
              )}
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter partners by industry">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] mr-1">
                    <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBn ? 'খাত:' : 'Industry:'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIndustry('')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedIndustry === ''
                        ? 'text-white'
                        : 'bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={selectedIndustry === '' ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                  >
                    All ({clients.length})
                  </button>
                  {filterOptions.industries.map((ind) => (
                    <button
                      key={ind}
                      type="button"
                      onClick={() => setSelectedIndustry(ind)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedIndustry === ind
                          ? 'text-white'
                          : 'bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                      style={selectedIndustry === ind ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      {ind}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)] tabular-nums shrink-0">
                  <span>
                    {showHomePager
                      ? `Showing ${rangeStart}–${rangeEnd} of ${filteredClients.length}`
                      : `Showing ${displayedCards.length} of ${filteredClients.length}`}
                  </span>
                  {showHomePager && (
                    <div className="inline-flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        data-testid="clients-prev-top-btn"
                        aria-label={isBn ? 'পূর্ববর্তী ক্লায়েন্ট' : 'Previous 8 partners'}
                        onClick={goPrevHomePage}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-testid="clients-next-top-btn"
                        aria-label={isBn ? 'পরবর্তী ক্লায়েন্ট' : 'Next 8 partners'}
                        onClick={goNextHomePage}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Filterable Logo Grid & Client-Specific Detail Cards */}
        {displayedCards.length === 0 ? (
          <div className="p-10 text-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {clients.length === 0
                ? 'No published partner installations are visible right now.'
                : 'No published partners match your active filters.'}
            </div>
            <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto">
              {clients.length === 0
                ? 'In production mode, trial demo logos are automatically hidden until verified customer logo permissions are approved inside Sales CRM.'
                : 'Adjust or reset your industry, country, or search filters to view all approved MinMax client installations.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-semibold rounded-md text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="relative">
              {/* Floating Left / Right Side Arrow Controls (Desktop) */}
              {showHomePager && (
              <>
                <button
                  type="button"
                  data-testid="clients-prev-btn"
                  aria-label={isBn ? 'পূর্ববর্তী ৮টি পার্টনার দেখুন' : 'Previous 8 partners'}
                  onClick={goPrevHomePage}
                  className="hidden lg:inline-flex items-center justify-center h-11 w-11 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 text-[var(--text-primary)] shadow-md backdrop-blur-sm hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] hover:scale-105 active:scale-95 transition-all absolute -left-5 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="clients-next-btn"
                  aria-label={isBn ? 'পরবর্তী ৮টি পার্টনার দেখুন' : 'Next 8 partners'}
                  onClick={goNextHomePage}
                  className="hidden lg:inline-flex items-center justify-center h-11 w-11 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 text-[var(--text-primary)] shadow-md backdrop-blur-sm hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] hover:scale-105 active:scale-95 transition-all absolute -right-5 top-1/2 -translate-y-1/2 z-10 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </>
            )}

            <div
              key={`${selectedIndustry || 'all'}-${safeHomePage}`}
              className={`mm-view-enter grid grid-cols-1 ${
                displayedCards.length === 1
                  ? 'max-w-md'
                  : displayedCards.length === 2
                  ? 'md:grid-cols-2'
                  : displayedCards.length === 3
                  ? 'sm:grid-cols-2 lg:grid-cols-3'
                  : 'sm:grid-cols-2 lg:grid-cols-4'
              } gap-4`}
              data-testid="clients-grid"
            >
              {displayedCards.map((cli) => {
                const linkedCs = cli.linkedCaseStudyId ? caseStudyById.get(cli.linkedCaseStudyId) : undefined;
                return (
                  <article
                    key={cli.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] transition-all duration-200 hover:shadow-md flex flex-col justify-between p-4 space-y-3.5 min-w-0"
                  >
                    <div className="space-y-3.5 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="bg-transparent dark:bg-white rounded-lg px-2 py-1.5 inline-flex items-center justify-center">
                          <LazyClientLogo
                            src={cli.logoDataUrl}
                            variants={cli.logoVariants}
                            alt={cli.displayName}
                            sizeClass="h-14 w-40"
                            shouldLoad={inView}
                          />
                        </div>
                        {cli.featured && (
                          <span className="text-[11px] font-mono text-[var(--brand-interactive)] shrink-0">
                            Featured
                          </span>
                        )}
                      </div>

                      {/* Clean unboxed metadata kicker (Zero-pill discipline) */}
                      <div className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                        <span>{cli.industry}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{cli.country}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Since {cli.firstProjectYear}</span>
                      </div>

                      <div>
                        <h3 className="text-base font-display font-bold text-[var(--text-primary)] leading-snug">
                          {cli.displayName}
                        </h3>
                        <div className="mt-1 text-xs font-medium text-[var(--brand-interactive)]">
                          {cli.projectType}
                        </div>
                      </div>

                      {cli.testimonial && (
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2 italic">
                          &ldquo;{isBn ? cli.testimonial.quoteBn : cli.testimonial.quoteEn}&rdquo;
                        </p>
                      )}

                      {linkedCs && (
                        <div className="pt-2.5 border-t border-[var(--border-subtle)] text-[11px] space-y-0.5 min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">
                            {isBn ? linkedCs.titleBn : linkedCs.titleEn}
                          </div>
                          <div className="font-mono text-emerald-700 dark:text-emerald-400 truncate tabular-nums">
                            {linkedCs.storageGainMetric}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => handleSelectClient(cli)}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
                      >
                        <span>{isBn ? 'প্রজেক্ট বিস্তারিত' : 'View Partner Card'}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {cli.isSampleDemo && (
                        <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">
                          Sample Record
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            </div>

            {/* Bottom Progress Bar & Prev / Next Controls */}
            {showHomePager && (
              <div
                data-testid="clients-pager-bar"
                className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1 text-xs"
              >
                <div className="text-[var(--text-secondary)] font-mono tabular-nums">
                  {isBn
                    ? `দেখানো হচ্ছে ${rangeStart}–${rangeEnd} / মোট ${filteredClients.length} পার্টনার`
                    : `Showing ${rangeStart}–${rangeEnd} of ${filteredClients.length} partners`}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={goPrevHomePage}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] font-medium transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBn ? 'আগে' : 'Prev'}</span>
                  </button>

                  <div className="flex items-center gap-2 min-w-[120px]">
                    <div
                      aria-hidden="true"
                      className="h-1.5 flex-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${((safeHomePage + 1) / totalHomePages) * 100}%`,
                          backgroundColor: 'var(--brand-primary)',
                        }}
                      />
                    </div>
                    <span
                      data-testid="clients-page-indicator"
                      className="font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums shrink-0"
                    >
                      {safeHomePage + 1} / {totalHomePages}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={goNextHomePage}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-interactive)] font-medium transition-colors cursor-pointer"
                  >
                    <span>{isBn ? 'পরে' : 'Next'}</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Client-Specific Detail Card Modal */}
      {activeClient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-detail-modal-title"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveClient(null);
          }}
        >
          <div className="max-w-xl w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
                  {activeClient.industry} · {activeClient.country} · Since {activeClient.firstProjectYear}
                </div>
                <h2
                  id="client-detail-modal-title"
                  className="text-xl font-display font-bold text-[var(--text-primary)]"
                >
                  {activeClient.displayName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveClient(null)}
                aria-label="Close partner detail modal"
                className="p-1.5 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4">
              <div className="bg-white rounded-lg px-3 py-2 inline-flex items-center justify-center border border-slate-200/70 dark:border-transparent">
                <LazyClientLogo
                  src={activeClient.logoDataUrl}
                  variants={activeClient.logoVariants}
                  alt={activeClient.displayName}
                  sizeClass="h-16 w-48"
                  shouldLoad={true}
                />
              </div>
              <div className="space-y-1 text-xs">
                <div className="text-[var(--text-secondary)]">Delivered Rack / Storage Scope</div>
                <div className="font-semibold text-[var(--text-primary)]">{activeClient.projectType}</div>
                {activeSafeUrl && (
                  <a
                    href={activeSafeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline pt-1"
                  >
                    <span>Visit Client Website</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {activeClient.testimonial && (
              <blockquote className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-2 text-xs text-[var(--text-primary)]">
                <p className="leading-relaxed italic">
                  &ldquo;{isBn ? activeClient.testimonial.quoteBn : activeClient.testimonial.quoteEn}&rdquo;
                </p>
                <footer className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  — {activeClient.testimonial.authorName}, {activeClient.testimonial.authorRole}
                </footer>
              </blockquote>
            )}

            {activeCaseStudy && (
              <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 space-y-2">
                <div className="text-[11px] font-mono text-[var(--brand-interactive)]">
                  Linked Engineering Case Study · {activeCaseStudy.location}
                </div>
                <div className="text-sm font-display font-bold text-[var(--text-primary)]">
                  {isBn ? activeCaseStudy.titleBn : activeCaseStudy.titleEn}
                </div>
                <div className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {activeCaseStudy.storageGainMetric} · {activeCaseStudy.durationDays}
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isBn ? activeCaseStudy.summaryBn : activeCaseStudy.summaryEn}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveClient(null);
                      onNavigate('/projects');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
                  >
                    <span>Explore Full Case Studies</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                Verified ERP display permission · NDA cleared
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveClient(null);
                    onNavigate('/contact');
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-md text-white hover:opacity-95 whitespace-nowrap"
                  style={{ backgroundColor: 'var(--brand-accent)' }}
                >
                  Request Similar Rack Quote
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
