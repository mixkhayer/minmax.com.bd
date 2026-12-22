import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Globe,
  Languages,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  Ruler,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DimensionUnit,
  Language,
  PublicSitePayload,
  ThemeMode,
  WeightUnit,
} from '../../core/types';
import { storageService } from '../../services/storageService';
import { t } from '../../core/i18n';
import { formatWhatsAppTarget } from '../../lib/scrollHelper';
import { resolveFooterControl, resolveHeaderControl } from '../../core/cmsWorkflow';
import { BrandLogo } from '../BrandLogo';
import { ScrollUpDownControl } from '../ScrollUpDownControl';
import { SocialBrandLinks } from '../SocialBrandLinks';
import {
  IsoCertKey,
  IsoCertificateViewerModal,
  IsoFooterComplianceBadges,
} from './IsoComplianceSection';

interface PublicLayoutProps {
  siteData: PublicSitePayload;
  currentPath: string;
  language: Language;
  currency: CurrencyCode;
  theme: ThemeMode;
  dimUnit: DimensionUnit;
  weightUnit: WeightUnit;
  onNavigate: (path: string) => void;
  onEnterErp: () => void;
  onToggleLanguage: () => void;
  onChangeCurrency: (c: CurrencyCode) => void;
  onToggleTheme: () => void;
  onToggleUnits: () => void;
  children: React.ReactNode;
}

interface MegaMenuLinkItem {
  path: string;
  label: string;
  description: string;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  siteData,
  currentPath,
  language,
  currency,
  theme,
  dimUnit,
  weightUnit,
  onNavigate,
  onEnterErp,
  onToggleLanguage,
  onChangeCurrency,
  onToggleTheme,
  onToggleUnits,
  children,
}) => {
  const copy = t(language);
  const { companyProfile, brandKit, environment, siteSettings } = siteData;
  const headerCfg = resolveHeaderControl(siteSettings);
  const footerCfg = resolveFooterControl(siteSettings, companyProfile);
  const headerRef = useRef<HTMLElement | null>(null);
  const hoverOpenedAtRef = useRef<{ key: 'company' | 'systems' | 'support'; ts: number } | null>(null);
  const [openMenu, setOpenMenu] = useState<'company' | 'systems' | 'support' | null>(null);
  const [isoModalOpen, setIsoModalOpen] = useState(false);
  const [isoModalStandard, setIsoModalStandard] = useState<IsoCertKey>('ISO 14001:2015');

  function openMenuByHover(key: 'company' | 'systems' | 'support') {
    if (openMenu !== key) {
      hoverOpenedAtRef.current = { key, ts: Date.now() };
      setOpenMenu(key);
    }
  }

  function toggleMenuByClick(key: 'company' | 'systems' | 'support') {
    const hoverInfo = hoverOpenedAtRef.current;
    if (hoverInfo?.key === key && Date.now() - hoverInfo.ts < 500) {
      hoverOpenedAtRef.current = null;
      setOpenMenu(key);
      return;
    }
    hoverOpenedAtRef.current = null;
    setOpenMenu((m) => (m === key ? null : key));
  }
  const [mobileOpen, setMobileOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [cookieConsent, setCookieConsent] = useState<'accepted' | 'essential' | null>(
    () => storageService.getCookieConsent()
  );

  const waTarget = formatWhatsAppTarget(companyProfile.whatsappNumber || '8801713001300');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setWhatsappOpen(false);
        setMobileOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  const companyMenuItems: MegaMenuLinkItem[] = [
    {
      path: '/about',
      label: 'About Us',
      description: 'Group heritage, engineering mission, strategic vision, and ISO governance.',
    },
    {
      path: '/company',
      label: 'Our Company',
      description: 'MinMax Family sister concerns, Uttara corporate HQ, and plant locations.',
    },
    {
      path: '/leadership',
      label: 'Leadership',
      description: 'Managing Director, board leadership, and operational governance.',
    },
    {
      path: '/team',
      label: 'Leadership & Team',
      description: 'ERP-synced directory of engineers, sales specialists, and QA leads.',
    },
    {
      path: '/career',
      label: copy.publicNav.careers,
      description: `Open engineering & operations roles synced with ${companyProfile.emails.hr}.`,
    },
    ...(siteSettings.showNewsSection !== false
      ? [
          {
            path: '/news',
            label: 'News & Updates',
            description: 'Gazipur capacity upgrades, client handovers, and trade summit dispatches.',
          },
        ]
      : []),
    {
      path: '/contact',
      label: 'Contact Us',
      description: 'Direct sales desk, Uttara HQ & Gazipur plant directions, and survey requests.',
    },
  ];

  const systemsMenuItems: MegaMenuLinkItem[] = [
    {
      path: '/products',
      label: 'Products Catalog',
      description: 'Selective pallet racks, mezzanines, shelving, and industrial lab furniture.',
    },
    {
      path: '/solutions',
      label: 'Storage Solutions',
      description: 'Application-engineered storage setups for high-density throughput.',
    },
    {
      path: '/industries',
      label: 'Industries We Serve',
      description: 'RMG, cold-chain pharma, FMCG, 3PL warehousing, and manufacturing hubs.',
    },
    {
      path: '/factory',
      label: 'Our Factory',
      description: 'Tour our 48,000+ sq. ft. Gazipur steel fabrication & coating complex.',
    },
    {
      path: '/process',
      label: 'Manufacturing Process',
      description: '7-stage traceable workflow from Q355B coil slitting to finished dispatch.',
    },
    {
      path: '/engineering',
      label: 'Engineering & Design',
      description: 'Live deflection modeling, EN 15512 load specs, and CAD layout engineering.',
    },
    {
      path: '/layout-planner',
      label: 'Layout & ROI Planner',
      description: 'Estimate aisle width, pallet positions, capacity gain, and payback months.',
    },
  ];

  const supportMenuItems: MegaMenuLinkItem[] = [
    {
      path: '/clients',
      label: 'Clients & Partners',
      description: 'Verified enterprise deployments across logistics, pharma, and retail.',
    },
    {
      path: '/projects',
      label: 'Projects Portfolio',
      description: 'Turnkey racking, mezzanine, and factory fit-out installations nationwide.',
    },
    {
      path: '/case-studies',
      label: 'Case Studies',
      description: 'Measured storage gains, bay geometry, and project turnaround benchmarks.',
    },
    {
      path: '/quality',
      label: 'Quality Assurance',
      description: 'EN 15512 load testing, ultrasonic DFT thickness checks, and weld inspections.',
    },
    {
      path: '/blog',
      label: 'Blog & Insights',
      description: 'Technical engineering articles, slab safety checklists, and rack guides.',
    },
    ...(siteSettings.showBrochuresPage !== false
      ? [
          {
            path: '/brochures',
            label: 'Download Brochure',
            description: 'Version-controlled PDF product catalogs, load tables, and safety packs.',
          },
        ]
      : []),
    ...(siteSettings.showConsultationBooking !== false
      ? [
          {
            path: '/consultation',
            label: 'Book a Consultation',
            description: 'Schedule an online CAD walkthrough or on-site Gazipur engineer audit.',
          },
        ]
      : []),
    ...(siteSettings.showComplaintsPortal !== false
      ? [
          {
            path: '/complaints',
            label: 'Customer Complaints',
            description: '24-hour SLA ticketing routed directly to Quality Control & executive desk.',
          },
        ]
      : []),
    {
      path: '/quote-tracker',
      label: copy.publicNav.quoteTracker,
      description: 'Track live Gazipur plant fabrication & installation milestones by quote #.',
    },
  ];

  const megaMenuMeta: Record<
    'company' | 'systems' | 'support',
    {
      kicker: string;
      title: string;
      summary: string;
      ctaLabel: string;
      ctaPath: string;
      items: MegaMenuLinkItem[];
    }
  > = {
    company: {
      kicker: 'MinMax Group Governance',
      title: 'Company',
      summary: `${companyProfile.yearsExperience} years building industrial storage infrastructure, sister concerns, leadership, and careers across Bangladesh.`,
      ctaLabel: 'Request Engineering Quote',
      ctaPath: '/contact',
      items: companyMenuItems,
    },
    systems: {
      kicker: 'Gazipur Manufacturing & Governance',
      title: 'Systems & Plant',
      summary: 'In-house CNC roll-forming, robotic welding, 70-micron powder coating, and QA.',
      ctaLabel: 'Request Engineering Quote',
      ctaPath: '/contact',
      items: systemsMenuItems,
    },
    support: {
      kicker: 'Client Proof & SLA Support',
      title: 'Proof & Support',
      summary: 'Delivered installations, ISO load test verification, downloadable catalogs, and customer care.',
      ctaLabel: 'Track Active Quotation',
      ctaPath: '/quote-tracker',
      items: supportMenuItems,
    },
  };

  const activeMegaMenu = openMenu ? megaMenuMeta[openMenu] : null;
  const isCompanyActive = openMenu === 'company' || companyMenuItems.some((i) => i.path === currentPath);
  const isSystemsActive =
    openMenu === 'systems' || currentPath.startsWith('/products') || systemsMenuItems.some((i) => i.path === currentPath);
  const isSupportActive = openMenu === 'support' || supportMenuItems.some((i) => i.path === currentPath);

  function go(p: string) {
    setOpenMenu(null);
    setMobileOpen(false);
    setWhatsappOpen(false);
    onNavigate(p);
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[var(--brand-primary)] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      {environment === 'trial' && (
        <div
          className="text-white text-xs font-medium py-1.5 px-4 text-center"
          style={{ backgroundColor: 'var(--brand-secondary)' }}
        >
          {copy.trialBanner}
        </div>
      )}

      {/* Main Architectural 3-Zone Header + Full-Width Mega-Menu */}
      <header
        ref={headerRef}
        onMouseLeave={() => setOpenMenu(null)}
        className={`sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 backdrop-blur-sm transition-all ${
          scrolled ? 'h-16 shadow-sm' : 'h-16 lg:h-[76px]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded border border-[var(--border-subtle)]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                go('/');
              }}
              aria-label="MinMax Family – Home"
              className="flex items-center py-2 shrink-0 whitespace-nowrap"
            >
              <BrandLogo
                variant="auto"
                lightSrc={brandKit.logoFullLightUrl}
                darkSrc={brandKit.logoFullDarkUrl}
                alt="MinMax Family"
                brandText="MinMax Family"
                imgClassName={scrolled ? 'h-8 lg:h-10 w-auto' : 'h-8 lg:h-11 w-auto'}
              />
            </a>
          </div>

          <nav
            aria-label="Main Public Navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700 dark:text-slate-200 h-full"
          >
            {/* Company Trigger */}
            <button
              type="button"
              data-testid="nav-trigger-company"
              aria-expanded={openMenu === 'company'}
              onMouseEnter={() => openMenuByHover('company')}
              onClick={() => toggleMenuByClick('company')}
              className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'company'
                  ? 'border-[#EA580C] text-slate-950 dark:text-white font-semibold'
                  : isCompanyActive
                  ? 'border-[#EA580C] text-[var(--brand-interactive)] font-semibold'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <span>Company</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-100 ${
                  openMenu === 'company' ? 'rotate-180 text-[#EA580C]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Systems & Plant Trigger */}
            <button
              type="button"
              data-testid="nav-trigger-systems"
              aria-expanded={openMenu === 'systems'}
              onMouseEnter={() => openMenuByHover('systems')}
              onClick={() => toggleMenuByClick('systems')}
              className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'systems'
                  ? 'border-[#EA580C] text-slate-950 dark:text-white font-semibold'
                  : isSystemsActive
                  ? 'border-[#EA580C] text-[var(--brand-interactive)] font-semibold'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <span>Systems &amp; Plant</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-100 ${
                  openMenu === 'systems' ? 'rotate-180 text-[#EA580C]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Proof & Support Trigger */}
            <button
              type="button"
              data-testid="nav-trigger-support"
              aria-expanded={openMenu === 'support'}
              onMouseEnter={() => openMenuByHover('support')}
              onClick={() => toggleMenuByClick('support')}
              className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'support'
                  ? 'border-[#EA580C] text-slate-950 dark:text-white font-semibold'
                  : isSupportActive
                  ? 'border-[#EA580C] text-[var(--brand-interactive)] font-semibold'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <span>Proof &amp; Support</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-100 ${
                  openMenu === 'support' ? 'rotate-180 text-[#EA580C]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <a
              href="/configurator"
              onMouseEnter={() => setOpenMenu(null)}
              onClick={(e) => {
                e.preventDefault();
                go('/configurator');
              }}
              className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                currentPath === '/configurator'
                  ? 'border-[#EA580C] text-[var(--brand-interactive)] font-semibold'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {copy.publicNav.configurator}
            </a>
          </nav>

          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            {headerCfg.showErpPortalButton !== false && (
              <button
                type="button"
                data-testid="public-header-erp-btn"
                onClick={onEnterErp}
                className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[var(--brand-interactive)] transition-colors whitespace-nowrap shrink-0"
              >
                {copy.publicNav.erpPortal}
              </button>
            )}
            <a
              href={headerCfg.ctaPath || '/contact'}
              data-testid="public-header-cta"
              onClick={(e) => {
                e.preventDefault();
                go(headerCfg.ctaPath || '/contact');
              }}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-md bg-[#0F172A] dark:bg-slate-100 text-white dark:text-[#0F172A] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              {language === 'bn' ? headerCfg.ctaLabelBn : headerCfg.ctaLabelEn}
            </a>
          </div>
        </div>

        {/* Full-Width Architectural Mega-Menu Dropdown Panel */}
        {activeMegaMenu && (
          <div
            data-testid="public-mega-menu"
            role="region"
            aria-label={`${activeMegaMenu.title} navigation directory`}
            className="hidden lg:block absolute left-0 right-0 top-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] shadow-2xl z-50"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex items-stretch gap-8">
              {/* Left Summary Column */}
              <div className="w-72 shrink-0 pr-8 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono font-medium text-[#C2410C] dark:text-orange-400">
                    {activeMegaMenu.kicker}
                  </div>
                  <h2 className="text-xl font-display font-bold text-slate-950 dark:text-slate-50">
                    {activeMegaMenu.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {activeMegaMenu.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => go(activeMegaMenu.ctaPath)}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-[#EA580C] transition-colors self-start"
                >
                  <span>{activeMegaMenu.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Right 3-Column Unboxed Architectural Link Grid */}
              <div className="flex-1 grid grid-cols-3 gap-x-8 gap-y-5 content-start">
                {activeMegaMenu.items.map((item) => {
                  const isCurrent = currentPath === item.path;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className="group text-left space-y-1 focus-visible:outline-2 focus-visible:outline-[#EA580C] rounded-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-display font-bold transition-colors ${
                            isCurrent
                              ? 'text-[#EA580C]'
                              : 'text-slate-900 dark:text-slate-100 group-hover:text-[#EA580C]'
                          }`}
                        >
                          {item.label}
                        </span>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                            isCurrent
                              ? 'text-[#EA580C]'
                              : 'text-slate-400 dark:text-slate-500 group-hover:text-[#EA580C]'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Secondary Engineering Utility Bar */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/85 text-xs text-[var(--text-secondary)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          {headerCfg.showTopTrustStrip !== false ? (
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="public-header-trust-badge"
                className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {language === 'bn' ? headerCfg.trustStripBadgeBn : headerCfg.trustStripBadgeEn}
              </span>
              <span aria-hidden="true">·</span>
              <span>{companyProfile.yearsExperience} Years</span>
              <span aria-hidden="true">·</span>
              <span>{companyProfile.completedProjects} Projects</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline font-mono">{waTarget.displayNumber}</span>
            </div>
          ) : (
            <div className="font-mono text-[11px] text-slate-500">
              {companyProfile.brandName} · {waTarget.displayNumber}
            </div>
          )}

          <div className="flex items-center gap-2">
            <select
              aria-label="Select display currency"
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] text-slate-800 dark:text-slate-200 font-mono text-xs"
            >
              <option value="BDT">BDT (৳)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="AED">AED (د.إ)</option>
            </select>

            <button
              type="button"
              onClick={onToggleUnits}
              title="Switch engineering units (mm/kg vs in/lb)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] text-slate-800 dark:text-slate-200 font-mono"
            >
              <Ruler className="w-3 h-3" aria-hidden="true" />
              <span>{dimUnit}/{weightUnit}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] text-slate-800 dark:text-slate-200"
            >
              <Languages className="w-3 h-3" aria-hidden="true" />
              <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] text-slate-800 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main id="main-content" className="flex-1">{children}</main>

      {/* Footer on logo-matched clean surface */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-12 pb-24 md:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-slate-600 dark:text-slate-400">
          <div className={`${footerCfg.showConcernsColumn !== false ? 'md:col-span-4' : 'md:col-span-5'} space-y-3`}>
            <div className="py-1.5">
              <BrandLogo
                variant="auto"
                lightSrc={brandKit.logoFullLightUrl}
                darkSrc={brandKit.logoFullDarkUrl}
                alt="MinMax Family"
                brandText="MinMax Family"
                imgClassName="h-9 w-auto"
              />
            </div>
            <p className="leading-relaxed">
              {language === 'bn' ? footerCfg.brandSummaryBn : footerCfg.brandSummaryEn}
            </p>
            <div className="space-y-1 font-mono text-[11px] text-[var(--text-secondary)]">
              <div>HQ: {companyProfile.hqAddress}</div>
              {footerCfg.showPlantAddress !== false && <div>Plant: {companyProfile.factoryAddress}</div>}
              <div>
                WhatsApp: {waTarget.displayNumber} · {companyProfile.emails.info}
              </div>
            </div>
            <div className="pt-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                {language === 'bn' ? 'অফিসিয়াল চ্যানেলসমূহ' : 'Official Channels'}
              </div>
              <SocialBrandLinks
                linkedinUrl={companyProfile.socialUrls?.linkedin}
                youtubeUrl={companyProfile.socialUrls?.youtube}
                language={language}
                variant="footer"
              />
            </div>
          </div>

          <div className={`${footerCfg.showConcernsColumn !== false ? 'md:col-span-2' : 'md:col-span-3'} space-y-2`}>
            <div className="font-semibold text-slate-900 dark:text-slate-100">Systems &amp; Tools</div>
            <ul className="space-y-1.5">
              <li>
                <a
                  href="/solutions"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/solutions');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Storage Solutions
                </a>
              </li>
              <li>
                <a
                  href="/engineering"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/engineering');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Engineering &amp; Design
                </a>
              </li>
              <li>
                <a
                  href="/configurator"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/configurator');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Rack Configurator
                </a>
              </li>
              <li>
                <a
                  href="/layout-planner"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/layout-planner');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Warehouse Layout &amp; ROI
                </a>
              </li>
              <li>
                <a
                  href="/brochures"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/brochures');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Download Brochure
                </a>
              </li>
            </ul>
          </div>

          <div className={`${footerCfg.showConcernsColumn !== false ? 'md:col-span-3' : 'md:col-span-4'} space-y-2`}>
            <div className="font-semibold text-slate-900 dark:text-slate-100">Company &amp; Support</div>
            <ul className="space-y-1.5">
              <li>
                <a
                  href="/company"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/company');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Our Company &amp; Leadership
                </a>
              </li>
              <li>
                <a
                  href="/process"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/process');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Manufacturing Process &amp; QC
                </a>
              </li>
              <li>
                <a
                  href="/case-studies"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/case-studies');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Case Studies &amp; Projects
                </a>
              </li>
              <li>
                <a
                  href="/news"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/news');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  News, Updates &amp; Insights
                </a>
              </li>
              <li>
                <a
                  href="/consultation"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/consultation');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Book a Consultation
                </a>
              </li>
              <li>
                <a
                  href="/complaints"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/complaints');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Customer Complaints &amp; SLA
                </a>
              </li>
              <li>
                <a
                  href="/career"
                  onClick={(e) => {
                    e.preventDefault();
                    go('/career');
                  }}
                  className="hover:text-[var(--brand-interactive)]"
                >
                  Careers ({companyProfile.emails.hr})
                </a>
              </li>
            </ul>
          </div>

          {footerCfg.showConcernsColumn !== false && (
            <div className="md:col-span-3 space-y-2">
              <div className="font-semibold text-slate-900 dark:text-slate-100">MinMax Family Concerns</div>
              <ul className="space-y-1.5">
                {siteData.companies.map((c) => (
                  <li key={c.id} className="flex items-center gap-1.5">
                    <Globe className="w-3 h-3 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                    <a
                      href="/concern"
                      onClick={(e) => {
                        e.preventDefault();
                        go('/concern');
                      }}
                      className="hover:text-[var(--brand-interactive)]"
                    >
                      {c.nameEn}
                    </a>
                  </li>
                ))}
                <li className="pt-2">
                  <a
                    href="/dealer-inquiry"
                    onClick={(e) => {
                      e.preventDefault();
                      go('/dealer-inquiry');
                    }}
                    className="text-[var(--brand-interactive)] font-medium hover:underline"
                  >
                    Dealer / Export Inquiry
                  </a>
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Prominent ISO 14001:2015 & ISO 45001:2018 Compliance Badges */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8">
          <IsoFooterComplianceBadges
            language={language}
            onSelect={(std) => {
              setIsoModalStandard(std);
              setIsoModalOpen(true);
            }}
          />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div data-testid="public-footer-copyright">{footerCfg.copyrightText}</div>
          <div className="flex flex-wrap items-center gap-4">
            {(() => {
              const rawLegalNote = (language === 'bn' ? footerCfg.legalNoteBn : footerCfg.legalNoteEn)?.trim() || '';
              const duplicatesPrivacy = /^(privacy\s*policy|গোপনীয়তা\s*নীতি)$/i.test(rawLegalNote);
              return rawLegalNote && !duplicatesPrivacy ? <span>{rawLegalNote}</span> : null;
            })()}
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                go('/privacy-policy');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                go('/terms');
              }}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Terms &amp; Engineering Disclaimer
            </a>
            <SocialBrandLinks
              linkedinUrl={companyProfile.socialUrls?.linkedin}
              youtubeUrl={companyProfile.socialUrls?.youtube}
              language={language}
              variant="compact"
            />
          </div>
        </div>
      </footer>

      <IsoCertificateViewerModal
        open={isoModalOpen}
        initialStandard={isoModalStandard}
        onClose={() => setIsoModalOpen(false)}
        language={language}
        certificates={siteData.certificates || []}
        onNavigate={go}
      />

      {/* Public Website Floating WhatsApp Widget (Middle Right) */}
      <div
        data-testid="floating-whatsapp-widget"
        className="fixed right-1.5 sm:right-4 top-1/2 -translate-y-1/2 z-40 flex flex-col items-end gap-2 no-print"
      >
        {whatsappOpen && (
          <div
            role="dialog"
            aria-label="WhatsApp Chat and Call Options"
            className="w-64 rounded-lg border border-emerald-500/40 bg-white dark:bg-[#12151C] shadow-2xl p-3.5 text-xs space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display font-bold text-slate-900 dark:text-slate-50">
                  MinMax Family WhatsApp
                </div>
                <div className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                  {waTarget.displayNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappOpen(false)}
                aria-label="Close WhatsApp options"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <a
                href={waTarget.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-between px-3 py-2 rounded bg-[#15803D] hover:bg-[#166534] text-white font-semibold transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Chat on WhatsApp
                </span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
              <a
                href={waTarget.telUrl}
                className="w-full inline-flex items-center justify-between px-3 py-2 rounded border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  Call {waTarget.displayNumber}
                </span>
              </a>
            </div>
          </div>
        )}

        <button
          type="button"
          data-testid="floating-whatsapp-btn"
          aria-expanded={whatsappOpen}
          aria-label={`WhatsApp Chat or Call ${waTarget.displayNumber}`}
          title={`WhatsApp ${waTarget.displayNumber}`}
          onClick={() => setWhatsappOpen((prev) => !prev)}
          className="h-10 w-10 sm:h-12 sm:w-12 rounded-full bg-[#15803D] hover:bg-[#166534] text-white shadow-xl border border-emerald-400/40 flex items-center justify-center transition-transform duration-150 hover:scale-105"
        >
          <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
        </button>
      </div>

      {/* Right-Side Scroll Up / Down Control */}
      <ScrollUpDownControl routeKey={currentPath} />

      {/* Mobile Sticky Bottom Thumb-Friendly CTA Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[var(--border-subtle)] bg-white/95 dark:bg-[#12151C]/95 backdrop-blur-sm px-3 py-2 grid grid-cols-3 gap-2 text-xs font-semibold">
        <a
          href={waTarget.telUrl}
          className="inline-flex items-center justify-center gap-1.5 py-2 rounded border border-[var(--border-subtle)] text-slate-900 dark:text-slate-100"
        >
          <Phone className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Call</span>
        </a>
        <a
          href={waTarget.waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 py-2 rounded border border-emerald-600/40 text-emerald-700 dark:text-emerald-400"
        >
          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
        <button
          type="button"
          onClick={() => go('/contact')}
          className="inline-flex items-center justify-center py-2 rounded text-white"
          style={{ backgroundColor: 'var(--brand-accent)' }}
        >
          Get Quote
        </button>
      </div>

      {/* GDPR Cookie Consent Banner */}
      {!cookieConsent && (
        <div
          role="region"
          aria-label="Cookie Consent"
          className="fixed bottom-[60px] md:bottom-6 right-3 sm:right-4 md:right-20 left-3 sm:left-4 md:left-auto md:max-w-md z-40 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-[#181C26] shadow-2xl p-3.5 sm:p-4 text-xs space-y-2.5"
        >
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Privacy &amp; Cookie Preference
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            We store only essential session preferences by default. Analytics and quote attribution remain off until you choose Accept.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                storageService.saveCookieConsent('essential');
                setCookieConsent('essential');
              }}
              className="px-3 py-1.5 rounded border border-[var(--border-subtle)]"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => {
                storageService.saveCookieConsent('accepted');
                setCookieConsent('accepted');
              }}
              className="px-3 py-1.5 rounded text-white font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Accept All
            </button>
          </div>
        </div>
      )}

      {/* Mobile Drawer Navigation */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[60] lg:hidden bg-black/60 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="w-72 bg-[var(--surface-sidebar)] h-full p-5 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <BrandLogo
                  variant="auto"
                  lightSrc={brandKit.logoFullLightUrl}
                  darkSrc={brandKit.logoFullDarkUrl}
                  alt="MinMax Family"
                  brandText="MinMax Family"
                  imgClassName="h-8 w-auto"
                />
                <button type="button" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-4 text-sm">
                <button
                  type="button"
                  onClick={() => go('/')}
                  className={`w-full text-left px-3 py-2 rounded ${
                    currentPath === '/'
                      ? 'text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                  }`}
                  style={currentPath === '/' ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                >
                  Home
                </button>

                <div className="space-y-1">
                  <div className="px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Company</div>
                  {companyMenuItems.map((link) => (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => go(link.path)}
                      className={`w-full text-left px-3 py-1.5 rounded text-xs ${
                        currentPath === link.path
                          ? 'text-white font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                      style={currentPath === link.path ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      {link.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Systems &amp; Plant
                  </div>
                  {[
                    ...systemsMenuItems,
                    { path: '/configurator', label: copy.publicNav.configurator },
                  ].map((link) => (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => go(link.path)}
                      className={`w-full text-left px-3 py-1.5 rounded text-xs ${
                        currentPath === link.path
                          ? 'text-white font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                      style={currentPath === link.path ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      {link.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Proof &amp; Support
                  </div>
                  {supportMenuItems.map((link) => (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => go(link.path)}
                      className={`w-full text-left px-3 py-1.5 rounded text-xs ${
                        currentPath === link.path
                          ? 'text-white font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                      style={currentPath === link.path ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      {link.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onEnterErp();
              }}
              className="w-full py-2.5 rounded text-white text-xs font-semibold"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {copy.publicNav.erpPortal}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
