import React, { useEffect, useState } from 'react';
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
import { BrandLogo } from '../BrandLogo';
import { ScrollUpDownControl } from '../ScrollUpDownControl';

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
  const [openMenu, setOpenMenu] = useState<'company' | 'systems' | 'support' | null>(null);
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
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const companyMenuItems = [
    { path: '/about', label: 'About Us' },
    { path: '/company', label: 'Our Company' },
    { path: '/leadership', label: 'Leadership' },
    { path: '/team', label: 'Leadership & Team' },
    { path: '/career', label: copy.publicNav.careers },
    ...(siteSettings.showNewsSection !== false ? [{ path: '/news', label: 'News & Updates' }] : []),
    { path: '/contact', label: 'Contact Us' },
  ];

  const systemsMenuItems = [
    { path: '/products', label: 'Products Catalog' },
    { path: '/solutions', label: 'Storage Solutions' },
    { path: '/industries', label: 'Industries We Serve' },
    { path: '/factory', label: 'Our Factory' },
    { path: '/process', label: 'Manufacturing Process' },
    { path: '/engineering', label: 'Engineering & Design' },
  ];

  const supportMenuItems = [
    { path: '/clients', label: 'Clients & Partners' },
    { path: '/projects', label: 'Projects Portfolio' },
    { path: '/case-studies', label: 'Case Studies' },
    { path: '/quality', label: 'Quality Assurance' },
    { path: '/blog', label: 'Blog & Insights' },
    ...(siteSettings.showBrochuresPage !== false ? [{ path: '/brochures', label: 'Download Brochure' }] : []),
    ...(siteSettings.showConsultationBooking !== false ? [{ path: '/consultation', label: 'Book a Consultation' }] : []),
    ...(siteSettings.showComplaintsPortal !== false ? [{ path: '/complaints', label: 'Customer Complaints' }] : []),
    { path: '/quote-tracker', label: copy.publicNav.quoteTracker },
  ];

  function go(p: string) {
    setOpenMenu(null);
    setMobileOpen(false);
    setWhatsappOpen(false);
    onNavigate(p);
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      {environment === 'trial' && (
        <div
          className="text-white text-xs font-medium py-1.5 px-4 text-center"
          style={{ backgroundColor: 'var(--brand-secondary)' }}
        >
          {copy.trialBanner}
        </div>
      )}

      {/* Main 3-Zone Header: Brand (Logo + MinMax Family) — 3 Structured Groups + Essential Links — ERP Portal */}
      <header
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
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {/* Company Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('company')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'company' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'company'}
                onClick={() => setOpenMenu((m) => (m === 'company' ? null : 'company'))}
                className={`inline-flex items-center gap-1 py-2 transition-colors whitespace-nowrap shrink-0 hover:text-[var(--brand-interactive)] ${
                  companyMenuItems.some((i) => i.path === currentPath) ? 'text-[var(--brand-interactive)] font-semibold' : ''
                }`}
              >
                <span>Company</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {openMenu === 'company' && (
                <div className="absolute left-0 top-full w-60 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] shadow-2xl p-2 z-50 space-y-0.5">
                  {companyMenuItems.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                        currentPath === item.path
                          ? 'bg-[#375F9C]/15 text-[var(--brand-interactive)] font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Systems & Plant Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('systems')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'systems' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'systems'}
                onClick={() => setOpenMenu((m) => (m === 'systems' ? null : 'systems'))}
                className={`inline-flex items-center gap-1 py-2 transition-colors whitespace-nowrap shrink-0 hover:text-[var(--brand-interactive)] ${
                  currentPath.startsWith('/products') || systemsMenuItems.some((i) => i.path === currentPath)
                    ? 'text-[var(--brand-interactive)] font-semibold'
                    : ''
                }`}
              >
                <span>Systems &amp; Plant</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {openMenu === 'systems' && (
                <div className="absolute left-0 top-full w-64 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] shadow-2xl p-2 z-50 space-y-0.5">
                  {systemsMenuItems.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                        currentPath === item.path
                          ? 'bg-[#375F9C]/15 text-[var(--brand-interactive)] font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <div className="pt-1.5 mt-1 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => go('/layout-planner')}
                      className="w-full text-left px-3 py-1.5 rounded text-xs text-[var(--brand-interactive)] font-semibold hover:bg-slate-100 dark:hover:bg-[#181C26]"
                    >
                      {copy.publicNav.planner} →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Proof & Support Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('support')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'support' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'support'}
                onClick={() => setOpenMenu((m) => (m === 'support' ? null : 'support'))}
                className={`inline-flex items-center gap-1 py-2 transition-colors whitespace-nowrap shrink-0 hover:text-[var(--brand-interactive)] ${
                  supportMenuItems.some((i) => i.path === currentPath) ? 'text-[var(--brand-interactive)] font-semibold' : ''
                }`}
              >
                <span>Proof &amp; Support</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {openMenu === 'support' && (
                <div className="absolute left-0 top-full w-64 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] shadow-2xl p-2 z-50 space-y-0.5">
                  {supportMenuItems.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                        currentPath === item.path
                          ? 'bg-[#375F9C]/15 text-[var(--brand-interactive)] font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <a
              href="/configurator"
              onClick={(e) => {
                e.preventDefault();
                go('/configurator');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-[var(--brand-interactive)] ${
                currentPath === '/configurator' ? 'text-[var(--brand-interactive)] font-semibold' : ''
              }`}
            >
              {copy.publicNav.configurator}
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                go('/contact');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-[var(--brand-interactive)] ${
                currentPath === '/contact' ? 'text-[var(--brand-interactive)] font-semibold' : ''
              }`}
            >
              {copy.publicNav.contact}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onEnterErp}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md text-white transition-colors whitespace-nowrap shrink-0 hover:opacity-95"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <span>{copy.publicNav.erpPortal}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Engineering Utility Bar */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/85 text-xs text-[var(--text-secondary)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {companyProfile.isoCertification}
            </span>
            <span aria-hidden="true">·</span>
            <span>{companyProfile.yearsExperience} Years</span>
            <span aria-hidden="true">·</span>
            <span>{companyProfile.completedProjects} Projects</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline font-mono">{waTarget.displayNumber}</span>
          </div>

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
      <main className="flex-1">{children}</main>

      {/* Footer on logo-matched clean surface */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-12 pb-24 md:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-slate-600 dark:text-slate-400">
          <div className="md:col-span-4 space-y-3">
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
              {language === 'bn' ? companyProfile.summaryBn : companyProfile.summaryEn}
            </p>
            <div className="space-y-1 font-mono text-[11px]">
              <div>HQ: {companyProfile.hqAddress}</div>
              <div>Plant: {companyProfile.factoryAddress}</div>
              <div>
                WhatsApp: {waTarget.displayNumber} · {companyProfile.emails.info}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 space-y-2">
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

          <div className="md:col-span-3 space-y-2">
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
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div>2007-2026 · MinMax Family</div>
          <div className="flex items-center gap-4">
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
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Terms &amp; Engineering Disclaimer
            </a>
          </div>
        </div>
      </footer>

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
        <div className="fixed inset-0 z-50 lg:hidden bg-black/60 flex">
          <div className="w-72 bg-[var(--surface-sidebar)] h-full p-5 flex flex-col justify-between overflow-y-auto">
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
                    { path: '/layout-planner', label: copy.publicNav.planner },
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
