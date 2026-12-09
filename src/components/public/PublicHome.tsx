import React, { useState } from 'react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  Factory,
  Layers,
  PackageCheck,
  SearchCheck,
  Sliders,
} from 'lucide-react';
import { Language, PublicSitePayload } from '../../core/types';
import { ClientsAndPartners } from './ClientsAndPartners';

interface PublicHomeProps {
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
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

export const PublicHome: React.FC<PublicHomeProps> = ({ siteData, language, onNavigate }) => {
  const { companyProfile, products, faqs, siteSettings, factoryLiveStats } = siteData;
  const [openFaqId, setOpenFaqId] = useState<string>(faqs[0]?.id ?? '');

  const featuredProducts = products.filter((p) => p.featured).slice(0, 6);

  return (
    <div>
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-mono font-semibold text-[var(--brand-interactive)] mb-3">
              {language === 'en' ? companyProfile.taglineEn : companyProfile.taglineBn}
            </p>
            <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight [text-wrap:balance]">
              {language === 'en' ? companyProfile.positioningEn : companyProfile.positioningBn}
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {language === 'en' ? companyProfile.summaryEn : companyProfile.summaryBn}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/configurator')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md text-white transition-colors hover:opacity-95"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                <Sliders className="w-4 h-4" aria-hidden="true" />
                <span>{language === 'en' ? 'Launch Rack Configurator' : 'র‍্যাক কনফিগারেটর চালু করুন'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/products')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] transition-colors"
              >
                <span>{language === 'en' ? 'Browse Products' : 'সব পণ্য দেখুন'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--brand-secondary)] relative">
              <img
                src="/src/assets/images/rack_manufacturing_hero_1796579579387.jpg"
                alt="MinMax Rack Industry Gazipur CNC steel rack fabrication plant"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded bg-[#090F1E]/85 backdrop-blur-xs text-[11px] text-slate-100 flex items-center justify-between border border-[#498FCC]/30">
                <span>Hotapara, Gazipur Fabrication Plant · Hero slot (replace with factory photo/video)</span>
                <span className="font-mono text-[#9CD9E7]">ISO 9001:2015</span>
              </div>
            </div>
          </div>
        </div>

        {/* Quantitative Trust Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-[var(--border-subtle)] pt-8">
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Delivered Track Record</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)]">
              {companyProfile.completedProjects}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Completed Rack &amp; Furniture Projects</div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Engineering Heritage</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)]">
              {companyProfile.yearsExperience} Years
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Manufacturing in Bangladesh</div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Quality Governance</div>
            <div className="mt-1 text-2xl font-mono font-bold text-[var(--brand-interactive)]">
              ISO 9001:2015
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">Pre-treatment &amp; Powder Coating QC</div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Factory Live Status</div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]">
              {siteSettings.showFactoryLiveSection ? `${factoryLiveStats.activeDepartments} Depts` : 'ERP Connected'}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">{factoryLiveStats.monthlyCapacityTons}</div>
          </div>
        </div>
      </section>

      {/* ERP-Driven Clients & Partners Marquee & Showcase (auto-hidden when 0 published) */}
      <ClientsAndPartners
        mode="home-section"
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />

      {/* Featured Products */}
      <section className="border-t border-[var(--border-subtle)] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[var(--text-primary)]">
                {language === 'en' ? 'Featured Storage & Industrial Systems' : 'শীর্ষ স্টোরেজ ও ইন্ডাস্ট্রিয়াল সিস্টেমসমূহ'}
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Every engineering parameter is traceable to MinMax R&amp;D and marked clearly until site verification.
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
            {featuredProducts.map((prod) => (
              <article
                key={prod.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/10] bg-[var(--surface-elevated)] flex items-center justify-center overflow-hidden">
                    {prod.imageUrl ? (
                      <img src={prod.imageUrl} alt={prod.imageAlt} className="w-full h-full object-cover" />
                    ) : (
                      <div className="p-6 text-center text-xs text-[var(--text-secondary)] space-y-1">
                        <Layers className="w-6 h-6 mx-auto text-[var(--brand-interactive)]" aria-hidden="true" />
                        <div className="font-mono">Replace with factory/product photo</div>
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
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Engineering Tools Spotlight */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/60 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-3">
            <Sliders className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <h3 className="text-base font-display font-bold">Interactive Rack Configurator</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Adjust bay count, height, beam span, and pallet load with live scaled SVG drawings, instant BOM breakdown, and indicative pricing.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/configurator')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
            >
              Open Configurator →
            </button>
          </div>

          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-3">
            <Calculator className="w-5 h-5 text-[var(--brand-bright)]" aria-hidden="true" />
            <h3 className="text-base font-display font-bold">Warehouse Layout &amp; ROI Planner</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Enter warehouse L×W×H and forklift type to estimate aisle width, pallet positions, capacity gain, and payback months.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/layout-planner')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
            >
              Plan Warehouse ROI →
            </button>
          </div>

          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] space-y-3">
            <SearchCheck className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <h3 className="text-base font-display font-bold">Customer Quote &amp; Order Tracker</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Check live ERP status from Engineering Drawing and Steel Fabrication through Powder Coating and Site Installation.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/quote-tracker')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
            >
              Track Quote (Try QT-2026-1042) →
            </button>
          </div>
        </div>
      </section>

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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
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

      {/* 5-Item FAQ Accordion */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/60 py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-display font-bold">Frequently Asked Engineering &amp; Delivery Questions</h2>
            <p className="text-xs text-[var(--text-secondary)]">Synchronized with ERP Website CMS &amp; FAQPage structured data.</p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg bg-[var(--surface-card)]">
            {faqs.map((faq) => {
              const open = openFaqId === faq.id;
              return (
                <div key={faq.id} className="p-4">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqId(open ? '' : faq.id)}
                    className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[var(--text-primary)]"
                  >
                    <span>{language === 'bn' ? faq.questionBn : faq.questionEn}</span>
                    <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <p className="mt-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {language === 'bn' ? faq.answerBn : faq.answerEn}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-lg border border-[#375F9C]/35 bg-[var(--brand-tint)] p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <PackageCheck className="w-6 h-6 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-display font-bold">Need a Site Survey or Structural Quote?</div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Book an engineering inspection at your warehouse or reach {companyProfile.hotline}.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="px-4 py-2.5 text-xs font-semibold rounded text-white shrink-0 hover:opacity-95"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              Book Site Survey / Quote
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
