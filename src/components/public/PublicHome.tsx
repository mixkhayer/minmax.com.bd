import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CalendarClock,
  Crown,
  Factory,
  FileDown,
  Layers,
  MessageSquareWarning,
  SearchCheck,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  CurrencyCode,
  DimensionUnit,
  Language,
  PublicSitePayload,
  WeightUnit,
} from '../../core/types';
import { DEFAULT_COMMANDER_PROFILE } from '../../core/publicPortalSeeds';
import { resolveHomeHeroSection } from '../../core/cmsWorkflow';
import { resolveProductPhotoUrl } from '../../core/productMedia';
import { ClientsAndPartners } from './ClientsAndPartners';
import { PublicConfigurator } from './PublicTools';
import { EnvironmentalComplianceSection } from './IsoComplianceSection';
import { PublicFaqSection } from './PublicFaqSection';

interface PublicHomeProps {
  siteData: PublicSitePayload;
  language: Language;
  currency?: CurrencyCode;
  dimUnit?: DimensionUnit;
  weightUnit?: WeightUnit;
  onNavigate: (path: string) => void;
  onChangeCurrency?: (c: CurrencyCode) => void;
  onToggleUnits?: () => void;
}

const TIMELINE_STEPS = [
  { step: '01', titleEn: 'Consultation', titleBn: 'প্রাথমিক পরামর্শ', receives: 'Requirement scope & load goal brief' },
  { step: '02', titleEn: 'Site Survey', titleBn: 'সাইট সার্ভে', receives: 'Laser floor check & slab assessment' },
  { step: '03', titleEn: 'Layout & Engineering', titleBn: 'লেআউট ও প্রকৌশল', receives: 'CAD GA drawing & structural BOM' },
  { step: '04', titleEn: 'Manufacturing', titleBn: 'কারখানায় উৎপাদন', receives: 'Gazipur CNC & powder-coated parts' },
  { step: '05', titleEn: 'Installation', titleBn: 'ইনস্টলেশন', receives: 'Anchored erection & plumb leveling' },
  { step: '06', titleEn: 'Handover', titleBn: 'হস্তান্তর ও সনদ', receives: 'QC checklist & load-limit signage' },
  { step: '07', titleEn: 'After-Sales', titleBn: 'বিক্রয়োত্তর সেবা', receives: 'Annual rack safety audits & expansion' },
];

export const PublicHome: React.FC<PublicHomeProps> = ({
  siteData,
  language,
  currency = 'BDT',
  dimUnit = 'mm',
  weightUnit = 'kg',
  onNavigate,
  onChangeCurrency,
  onToggleUnits,
}) => {
  const { companyProfile, products, faqs, siteSettings, factoryLiveStats } = siteData;
  const [commanderImgError, setCommanderImgError] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  const hero = resolveHomeHeroSection(siteSettings, companyProfile);
  const featuredProducts = products.filter((p) => p.featured).slice(0, 6);
  const commander = {
    ...DEFAULT_COMMANDER_PROFILE,
    ...(siteSettings.commanderProfile || {}),
  };
  useEffect(() => {
    setCommanderImgError(false);
  }, [commander.photoDataUrl]);
  useEffect(() => {
    setHeroImgError(false);
  }, [hero.heroImageUrl]);
  const showCommanderOnHome = commander.showOnHome !== false;
  const recentNews = (siteData.newsUpdates || []).slice(0, 2);

  function handleHeroAction(targetPath: string) {
    if (targetPath.startsWith('#')) {
      const target = document.getElementById(targetPath.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      onNavigate('/configurator');
      return;
    }
    onNavigate(targetPath || '/products');
  }

  return (
    <div>
      {/* Hero Split — Industrial Engineering Blueprint Band */}
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-gradient-to-b from-[var(--surface-card)] via-[var(--surface-canvas)] to-[var(--surface-canvas)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(ellipse 85% 75% at 65% 40%, #000 35%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 65% 40%, #000 35%, transparent 100%)',
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[var(--brand-interactive)] mb-3.5">
                <span className="inline-block h-1.5 w-6 rounded-full bg-[var(--brand-accent)] dark:bg-[#9CD9E7]" aria-hidden="true" />
                <span>{language === 'en' ? hero.eyebrowEn : hero.eyebrowBn}</span>
              </div>
              <h1
                data-testid="home-hero-headline"
                className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12] [text-wrap:balance]"
              >
                {language === 'en' ? hero.headlineEn : hero.headlineBn}
              </h1>
              <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {language === 'en' ? hero.subheadlineEn : hero.subheadlineBn}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="home-hero-primary-cta"
                  onClick={() => handleHeroAction(hero.primaryCtaPath)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md text-white shadow-sm transition-all hover:opacity-95 whitespace-nowrap"
                  style={{ backgroundColor: 'var(--brand-accent)' }}
                >
                  <Sliders className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{language === 'en' ? hero.primaryCtaLabelEn : hero.primaryCtaLabelBn}</span>
                </button>
                <button
                  type="button"
                  data-testid="home-hero-secondary-cta"
                  onClick={() => handleHeroAction(hero.secondaryCtaPath)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] transition-colors whitespace-nowrap"
                >
                  <span>{language === 'en' ? hero.secondaryCtaLabelEn : hero.secondaryCtaLabelBn}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* Core Engineering Disciplines */}
              <div className="mt-7 pt-5 border-t border-[var(--border-subtle)]/80 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-mono text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Factory className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                  <span>In-House CNC Fabrication</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Layers className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                  <span>70-Micron Powder Coating</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>EN 15512 Load Tested</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[290px] sm:min-h-[340px] rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-lg bg-[var(--brand-secondary)] relative">
                <img
                  data-testid="home-hero-image"
                  src={
                    heroImgError
                      ? '/assets/images/rack-manufacturing-hero.webp'
                      : hero.heroImageUrl
                  }
                  alt={hero.headlineEn || 'MinMax Rack Industry Gazipur CNC steel rack fabrication plant'}
                  width={1200}
                  height={670}
                  fetchPriority="high"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#090F1E]/85 via-[#090F1E]/35 to-transparent pointer-events-none"
                />
                <div className="absolute bottom-3 left-3 right-3 px-3.5 py-2.5 rounded-lg bg-[#090F1E]/85 backdrop-blur-sm text-[11px] text-slate-100 flex items-center justify-between border border-[#498FCC]/35 gap-3">
                  <span className="truncate font-medium">{hero.heroBadgeLocation}</span>
                  <span className="font-mono font-semibold text-[#9CD9E7] shrink-0 whitespace-nowrap">{hero.heroBadgeIso}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quantitative Trust Strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="min-w-0 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 shadow-2xs">
              <div className="text-xs text-[var(--text-secondary)]">Delivered Track Record</div>
              <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)]">
                {companyProfile.completedProjects}
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">Completed Rack &amp; Furniture Projects</div>
            </div>
            <div className="min-w-0 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 shadow-2xs">
              <div className="text-xs text-[var(--text-secondary)]">Engineering Heritage</div>
              <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)]">
                {companyProfile.yearsExperience} Years
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">Manufacturing in Bangladesh</div>
            </div>
            <div className="min-w-0 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 shadow-2xs">
              <div className="text-xs text-[var(--text-secondary)]">Quality, Environment &amp; Safety</div>
              <div className="mt-1 text-base sm:text-lg xl:text-xl font-mono font-bold text-[var(--brand-interactive)] leading-snug">
                ISO 9001 · 14001 · 45001
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">Quality · Environmental · OHS Certified</div>
            </div>
            <div className="min-w-0 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 shadow-2xs">
              <div className="text-xs text-[var(--text-secondary)]">Factory Live Status</div>
              <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
                {siteSettings.showFactoryLiveSection ? `${factoryLiveStats.activeDepartments} Depts` : 'ERP Connected'}
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">{factoryLiveStats.monthlyCapacityTons}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ERP-Driven Clients & Partners Marquee & Showcase */}
      <ClientsAndPartners
        mode="home-section"
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />

      {/* Interactive Rack Configurator Placed Directly Below Clients & Partners */}
      <PublicConfigurator
        embedded
        siteData={siteData}
        language={language}
        currency={currency}
        dimUnit={dimUnit}
        weightUnit={weightUnit}
        onNavigate={onNavigate}
        onChangeCurrency={onChangeCurrency}
        onToggleUnits={onToggleUnits}
      />

      {/* MinMax Family Leadership — Single Commander Dynamic Section */}
      {showCommanderOnHome && (
        <section
          data-testid="home-commander-section"
          className="border-t border-[var(--border-subtle)] py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-4">
                <div className="aspect-[4/5] max-h-80 w-full max-w-[300px] mx-auto rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-gradient-to-br from-[#282A75] to-[#375F9C] shadow-sm flex items-center justify-center">
                  {commander.photoDataUrl && !commanderImgError ? (
                    <img
                      src={commander.photoDataUrl}
                      alt={language === 'bn' ? commander.nameBn : commander.nameEn}
                      width={400}
                      height={500}
                      loading="lazy"
                      decoding="async"
                      onError={() => setCommanderImgError(true)}
                      className="w-full h-full object-cover object-[center_18%]"
                    />
                  ) : (
                    <div className="p-6 text-center text-white space-y-3">
                      <div className="w-20 h-20 mx-auto rounded-full bg-white/15 border border-white/30 flex items-center justify-center">
                        <Crown className="w-9 h-9 text-[#9CD9E7]" aria-hidden="true" />
                      </div>
                      <div className="font-display font-bold text-lg">
                        {language === 'bn' ? commander.nameBn : commander.nameEn}
                      </div>
                      <div className="text-[11px] font-mono text-[#9CD9E7]">
                        {commander.badgeLabel}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--brand-interactive)]">
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>{language === 'bn' ? commander.sectionTitleBn : commander.sectionTitleEn}</span>
                  <span aria-hidden="true">·</span>
                  <span>{commander.badgeLabel}</span>
                </div>

                <div>
                  <h2 className="text-2xl sm:text-3xl font-display font-bold text-[var(--text-primary)]">
                    {language === 'bn' ? commander.nameBn : commander.nameEn}
                  </h2>
                  <p className="text-sm font-medium text-[var(--brand-interactive)] mt-1">
                    {language === 'bn' ? commander.titleBn : commander.titleEn}
                  </p>
                </div>

                <blockquote className="text-sm sm:text-base italic text-[var(--text-primary)] border-l-2 border-[var(--brand-primary)] pl-4 leading-relaxed">
                  &ldquo;{language === 'bn' ? commander.quoteBn : commander.quoteEn}&rdquo;
                </blockquote>

                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {language === 'bn' ? commander.bioBn : commander.bioEn}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate('/leadership')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
                  >
                    <span>Explore {language === 'bn' ? commander.sectionTitleBn : commander.sectionTitleEn}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/company')}
                    className="px-4 py-2 rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] font-semibold"
                  >
                    Our Group Concerns
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Featured Products */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/40 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[var(--text-primary)]">
                {language === 'en' ? 'Featured Storage & Industrial Systems' : 'শীর্ষ স্টোরেজ ও ইন্ডাস্ট্রিয়াল সিস্টেমসমূহ'}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Every engineering parameter is traceable to MinMax R&amp;D and ERP-controlled QA logs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline shrink-0"
            >
              All {products.length} Product Families →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredProducts.map((prod) => {
              const cardImageUrl = resolveProductPhotoUrl(prod.slug, prod.imageUrl);
              return (
              <article
                key={prod.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md hover:border-[var(--brand-interactive)]/50"
              >
                <div>
                  <div className="aspect-[4/3] bg-[var(--surface-elevated)] flex items-center justify-center overflow-hidden border-b border-[var(--border-subtle)]">
                    {cardImageUrl ? (
                      <img
                        src={cardImageUrl}
                        alt={prod.imageAlt}
                        width={1200}
                        height={896}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="p-6 text-center text-xs text-[var(--text-secondary)] space-y-1">
                        <Layers className="w-6 h-6 mx-auto text-[var(--brand-interactive)]" aria-hidden="true" />
                        <div className="font-mono">Verified Catalog Drawing</div>
                        <div className="text-[11px]">{prod.sku}</div>
                      </div>
                    )}
                  </div>
                  <div className="p-5 space-y-2">
                    <div className="text-[11px] font-mono text-[var(--brand-interactive)]">
                      {prod.sku} · {prod.categoryPath[prod.categoryPath.length - 1]}
                    </div>
                    <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
                      {language === 'bn' ? prod.nameBn : prod.nameEn}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {language === 'bn' ? prod.shortDescBn : prod.shortDescEn}
                    </p>
                  </div>
                </div>
                <div className="px-5 pb-5 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/products/${prod.slug}`)}
                    className="font-semibold text-[var(--brand-interactive)] hover:underline"
                  >
                    Engineering Specs →
                  </button>
                  {prod.isPlaceholder && (
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                      Placeholder – verify
                    </span>
                  )}
                </div>
              </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Core Public Tools & ERP-Connected Customer Portals */}
      <section className="border-t border-[var(--border-subtle)] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-display font-bold">Engineering Calculators &amp; Customer Support Desk</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Plan warehouse capacity, track fabrication stages, download technical brochures, or book an engineering survey.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/quality')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>ISO Quality Assurance →</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
              <Calculator className="w-5 h-5 text-[var(--brand-bright)]" aria-hidden="true" />
              <h3 className="text-sm font-display font-bold">Warehouse Layout &amp; ROI Planner</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Estimate aisle clearance, total pallet positions, capacity gain, and investment payback months.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/layout-planner')}
                className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                Plan Warehouse ROI →
              </button>
            </div>

            <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
              <SearchCheck className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <h3 className="text-sm font-display font-bold">Customer Quote &amp; Order Tracker</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Track live ERP order stages from Engineering Drawing and CNC Stamping to Coating &amp; Installation.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/quote-tracker')}
                className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                Track Quote (Try QT-2026-1042) →
              </button>
            </div>

            <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
              <FileDown className="w-5 h-5 text-emerald-500" aria-hidden="true" />
              <h3 className="text-sm font-display font-bold">Download Technical Brochures</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Access verified MinMax Rack engineering catalogs, load charts, and QA brochures synced from ERP CMS.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/brochures')}
                className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                Download Brochures →
              </button>
            </div>

            <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
              <CalendarClock className="w-5 h-5 text-amber-500" aria-hidden="true" />
              <h3 className="text-sm font-display font-bold">Consultation &amp; Support Desk</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Schedule a Gazipur Plant tour, request a site survey, or file a tracked SLA service complaint.
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => onNavigate('/consultation')}
                  className="text-[var(--brand-interactive)] hover:underline"
                >
                  Book Consultation →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/complaints')}
                  className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <MessageSquareWarning className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Complaints</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest News & Plant Dispatch Highlights */}
      {recentNews.length > 0 && siteSettings.showNewsSection !== false && (
        <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/40 py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-display font-bold">Recent News &amp; Gazipur Factory Updates</h2>
              <button
                type="button"
                onClick={() => onNavigate('/news')}
                className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                All News &amp; Updates →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {recentNews.map((item) => (
                <article
                  key={item.id}
                  className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2"
                >
                  <div className="text-[11px] font-mono text-[var(--brand-interactive)]">
                    {item.category} · {item.publishedAt}
                  </div>
                  <h3 className="text-base font-display font-bold">
                    {language === 'bn' ? item.titleBn : item.titleEn}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {language === 'bn' ? item.summaryBn : item.summaryEn}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7-Step "How We Work" Timeline */}
      <section className="border-t border-[var(--border-subtle)] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-display font-bold">How We Deliver Turnkey Storage Systems</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Transparent 7-stage engineering &amp; execution pipeline — what you receive at every milestone.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/factory')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-interactive)]"
            >
              <Factory className="w-4 h-4" aria-hidden="true" />
              <span>Inside Hotapara Gazipur Plant →</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            {TIMELINE_STEPS.map((st) => (
              <div key={st.step} className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2">
                <div className="text-xs font-mono font-bold text-[var(--brand-interactive)]">{st.step}</div>
                <div className="text-sm font-display font-semibold">
                  {language === 'bn' ? st.titleBn : st.titleEn}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Deliverable: {st.receives}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Environmental & OHS Compliance Section (ISO 14001:2015 & ISO 45001:2018) */}
      <EnvironmentalComplianceSection
        language={language}
        certificates={siteData.certificates || []}
        onNavigate={onNavigate}
      />

      {/* Advanced Categorized Knowledge Base & FAQ */}
      <PublicFaqSection cmsFaqs={faqs} language={language} onNavigate={onNavigate} />
    </div>
  );
};
