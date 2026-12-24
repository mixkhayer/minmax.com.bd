import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Factory,
  HardHat,
  Layers,
  MapPin,
  Ruler,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { Language, PublicSitePayload } from '../../core/types';
import { getProductPhotoBySlug, PRODUCT_PHOTO_GALLERY } from '../../core/productMedia';
import { MinMaxLocationsMap } from './MinMaxLocationsMap';

interface SystemsPageProps {
  route: string;
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
}

export const PublicSystemsPages: React.FC<SystemsPageProps> = ({
  route,
  siteData,
  language,
  onNavigate,
}) => {
  const { companyProfile, certificates, siteSettings } = siteData;
  const storageSolutions = siteData.storageSolutions || [];
  const industrySectors = siteData.industrySectors || [];
  const manufacturingStages = siteData.manufacturingStages || [];

  // Interactive Engineering Deflection Preview state for /engineering
  const [beamSpanMm, setBeamSpanMm] = useState(2700);
  const [beamLoadKg, setBeamLoadKg] = useState(2000);
  const [uprightHeightMm, setUprightHeightMm] = useState(6000);

  const engineeringCalc = useMemo(() => {
    const maxAllowedDeflectionMm = Number((beamSpanMm / 200).toFixed(2));
    // Estimated deflection ratio scaling realistically with span^3 and load for 100x50 box beam
    const estimatedDeflectionMm = Number(
      (((beamLoadKg / 2000) * Math.pow(beamSpanMm / 2700, 3)) * 10.8).toFixed(2)
    );
    const recommendedProfile =
      beamLoadKg >= 3000 || beamSpanMm >= 3000
        ? '140 × 50 × 2.0 mm Box Beam · 100 × 75 × 2.5 mm Upright'
        : beamLoadKg >= 2000
        ? '120 × 50 × 1.8 mm Box Beam · 90 × 70 × 2.0 mm Upright'
        : '100 × 50 × 1.5 mm Box Beam · 80 × 60 × 1.8 mm Upright';
    const passesL200 = estimatedDeflectionMm <= maxAllowedDeflectionMm;
    return {
      maxAllowedDeflectionMm,
      estimatedDeflectionMm,
      recommendedProfile,
      passesL200,
    };
  }, [beamSpanMm, beamLoadKg]);

  // 1. /solutions — Storage Solutions
  if (route === '/solutions') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>Application-Engineered Storage Systems</span>
            </div>
            <h1 className="text-3xl font-display font-bold">Storage Solutions</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
              Match your SKU velocity, pallet geometry, and building clear height to the right structural storage architecture.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/configurator')}
            className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white whitespace-nowrap"
          >
            Launch BOM Configurator →
          </button>
        </div>

        {storageSolutions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {storageSolutions.map((sol) => {
              const matchedPhoto = getProductPhotoBySlug(sol.linkedProductSlug);
              return (
                <article
                  key={sol.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md hover:border-[var(--brand-interactive)]/50"
                >
                  <div>
                    {matchedPhoto && (
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-[var(--border-subtle)]">
                        <img
                          src={matchedPhoto.src}
                          alt={language === 'bn' ? matchedPhoto.altBn : matchedPhoto.altEn}
                          width={1200}
                          height={896}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-[1.02]"
                        />
                      </div>
                    )}
                    <div className="p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                        <span className="text-[var(--brand-interactive)] font-semibold">{sol.loadRangeLabel}</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {sol.spaceGainLabel}
                        </span>
                      </div>
                      <h2 className="text-xl font-display font-bold">
                        {language === 'bn' ? sol.titleBn : sol.titleEn}
                      </h2>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {language === 'bn' ? sol.summaryBn : sol.summaryEn}
                      </p>
                      <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/50 text-xs">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">Ideal For: </span>
                        <span className="text-zinc-600 dark:text-zinc-400">
                          {language === 'bn' ? sol.idealForBn : sol.idealForEn}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-5 flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(sol.linkedProductSlug ? `/products/${sol.linkedProductSlug}` : '/products')
                      }
                      className="font-semibold text-[var(--brand-interactive)] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Inspect Product Specs</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span aria-hidden="true" className="text-zinc-400">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/consultation')}
                      className="text-zinc-600 dark:text-zinc-300 hover:underline"
                    >
                      Book Engineering Review
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* 6-System Documentary Product Photography Gallery */}
        <section
          aria-labelledby="product-gallery-heading"
          className={storageSolutions.length > 0 ? 'pt-4 space-y-5' : 'space-y-5'}
        >
          <div
            className={`flex flex-col sm:flex-row sm:items-end justify-between gap-3 ${
              storageSolutions.length > 0 ? 'border-t border-[var(--border-subtle)] pt-8' : ''
            }`}
          >
            <div className="space-y-1">
              <div className="text-xs font-mono text-[var(--brand-interactive)]">
                {language === 'bn' ? 'প্রোডাক্ট ফটোগ্রাফি গ্যালারি' : 'Installed Systems Gallery'}
              </div>
              <h2 id="product-gallery-heading" className="text-2xl font-display font-bold">
                {language === 'bn'
                  ? 'র‍্যাকিং, মেজানাইন ও ওয়্যারহাউস অ্যাক্সেসরিজ'
                  : 'Racking, Mezzanine & Warehouse Accessories'}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-2xl">
                {language === 'bn'
                  ? 'সম্পূর্ণ ফ্রেম ও নিরাপদ মার্জিনসহ আমাদের ৬টি মূল ইন্ডাস্ট্রিয়াল স্টোরেজ সিস্টেম।'
                  : 'Full-frame views of all six core industrial storage systems engineered and powder-coated in-house.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
            >
              {language === 'bn' ? 'সব প্রোডাক্ট দেখুন →' : 'Browse Full Catalog →'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {PRODUCT_PHOTO_GALLERY.map((item) => (
              <article
                key={item.id}
                data-testid={`product-gallery-card-${item.id}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md hover:border-[var(--brand-interactive)]/50"
              >
                <div>
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-[var(--border-subtle)]">
                    <img
                      src={item.src}
                      alt={language === 'bn' ? item.altBn : item.altEn}
                      width={1200}
                      height={896}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-[1.02]"
                    />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <div className="text-[11px] font-mono text-[var(--brand-interactive)] font-semibold">
                      {item.specLabel}
                    </div>
                    <h3 className="text-base font-display font-bold">
                      {language === 'bn' ? item.titleBn : item.titleEn}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {language === 'bn' ? item.captionBn : item.captionEn}
                    </p>
                  </div>
                </div>
                <div className="px-5 pb-4 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.ctaPath)}
                    className="font-semibold text-[var(--brand-interactive)] hover:underline inline-flex items-center gap-1"
                  >
                    <span>{language === 'bn' ? item.ctaLabelBn : item.ctaLabelEn}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/consultation')}
                    className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    {language === 'bn' ? 'পরামর্শ' : 'Consult'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // 2. /industries — Industries We Serve
  if (route === '/industries') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 space-y-2">
          <div className="text-xs font-mono text-[var(--brand-interactive)]">
            Sector-Specific Racking &amp; Cleanroom Furniture
          </div>
          <h1 className="text-3xl font-display font-bold">
            Industries We Serve Across Bangladesh &amp; Export Markets
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
            Every sector brings distinct slab conditions, humidity profiles, and pallet weights—managed dynamically through ERP industry profiles.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {industrySectors.map((ind) => (
            <article
              key={ind.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                  Load Profile: {ind.loadProfile}
                </div>
                <h2 className="text-base font-display font-bold">
                  {language === 'bn' ? ind.nameBn : ind.nameEn}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {language === 'bn' ? ind.detailBn : ind.detailEn}
                </p>
              </div>
              <div className="pt-3 border-t border-[var(--border-subtle)] text-[11px] text-zinc-500">
                <strong className="text-zinc-700 dark:text-zinc-200 block mb-0.5">
                  Recommended Systems:
                </strong>
                {ind.recommendedSystems}
              </div>
            </article>
          ))}
        </div>

        <div className="p-6 rounded-lg border border-[#375F9C]/35 bg-[#375F9C]/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs">
            <strong className="text-sm block">Need a sector-matched warehouse layout?</strong>
            Reach our team at {companyProfile.hotline} or book an engineering consultation.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/consultation')}
            className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white whitespace-nowrap"
          >
            Book a Consultation
          </button>
        </div>
      </div>
    );
  }

  // 3. /process — Manufacturing Process
  if (route === '/process') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
              <Wrench className="w-4 h-4" aria-hidden="true" />
              <span>Hotapara, Gazipur Production Workflow</span>
            </div>
            <h1 className="text-3xl font-display font-bold">6-Stage Manufacturing Process</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
              From coil inspection and servo roll forming through 7-tank chemical pre-treatment and 200°C electrostatic powder coating.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/factory')}
            className="px-4 py-2 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] whitespace-nowrap"
          >
            Inspect Our Factory →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {manufacturingStages.map((stage) => (
            <article
              key={stage.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[var(--brand-interactive)] font-bold">STAGE {stage.step}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              </div>
              <h2 className="text-base font-display font-bold">
                {language === 'bn' ? stage.nameBn : stage.nameEn}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {language === 'bn' ? stage.detailBn : stage.detailEn}
              </p>
              <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                QC Gate: {stage.qcCheckpoint}
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  // 4. /engineering — Engineering & Design
  if (route === '/engineering') {
    const stdCopy =
      language === 'bn'
        ? siteSettings.engineeringStandardsBn || companyProfile.summaryBn
        : siteSettings.engineeringStandardsEn ||
          'Beams engineered to L/200 max deflection at working load, 1.65× upright buckling safety factor, and floor anchor verification.';

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Structural Design &amp; Load Verification</span>
          </div>
          <h1 className="text-3xl font-display font-bold">Engineering &amp; Design</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">{stdCopy}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-bold flex items-center gap-2">
                <Ruler className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Interactive Beam Span &amp; L/200 Deflection Check</span>
              </h2>
              <span
                className={`text-xs font-mono font-semibold ${
                  engineeringCalc.passesL200 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'
                }`}
              >
                {engineeringCalc.passesL200 ? 'WITHIN L/200 LIMIT' : 'HEAVIER BEAM REQUIRED'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-zinc-500">Beam Span (mm)</span>
                <select
                  value={beamSpanMm}
                  onChange={(e) => setBeamSpanMm(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                >
                  <option value={1800}>1800 mm (2 pallets)</option>
                  <option value={2400}>2400 mm (2 wide)</option>
                  <option value={2700}>2700 mm (Std Euro)</option>
                  <option value={3300}>3300 mm (3 pallets)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-zinc-500">UDL Load / Level (kg)</span>
                <select
                  value={beamLoadKg}
                  onChange={(e) => setBeamLoadKg(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                >
                  <option value={1000}>1,000 kg / pair</option>
                  <option value={1500}>1,500 kg / pair</option>
                  <option value={2000}>2,000 kg / pair</option>
                  <option value={3000}>3,000 kg / pair</option>
                  <option value={4000}>4,000 kg / pair</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-zinc-500">Frame Height (mm)</span>
                <select
                  value={uprightHeightMm}
                  onChange={(e) => setUprightHeightMm(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                >
                  <option value={4500}>4,500 mm (15 ft)</option>
                  <option value={6000}>6,000 mm (20 ft)</option>
                  <option value={8000}>8,000 mm (26 ft)</option>
                  <option value={10500}>10,500 mm (34 ft)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/50">
                <div className="text-zinc-500">L/200 Allowable Max</div>
                <div className="text-lg font-mono font-bold tabular-nums mt-1">
                  {engineeringCalc.maxAllowedDeflectionMm} mm
                </div>
              </div>
              <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/50">
                <div className="text-zinc-500">Estimated Working Deflection</div>
                <div className="text-lg font-mono font-bold tabular-nums mt-1 text-[var(--brand-interactive)]">
                  {engineeringCalc.estimatedDeflectionMm} mm
                </div>
              </div>
              <div className="p-3.5 rounded border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/50">
                <div className="text-zinc-500">Bay Clear Height</div>
                <div className="text-lg font-mono font-bold tabular-nums mt-1">
                  {(uprightHeightMm / 1000).toFixed(1)} m
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded border border-[#375F9C]/35 bg-[#375F9C]/10 text-xs space-y-1">
              <div className="font-semibold text-[var(--brand-interactive)]">Recommended Section Profile</div>
              <div className="font-mono font-semibold">{engineeringCalc.recommendedProfile}</div>
            </div>
          </section>

          <section className="lg:col-span-5 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4 text-xs">
            <h2 className="text-base font-display font-bold">Full Design Deliverables</h2>
            <ul className="space-y-2.5 text-zinc-600 dark:text-zinc-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>AutoCAD 2D/3D warehouse layout drawings &amp; reach-truck aisle turning checks.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Slab punching shear &amp; anchor bolt embedment schedule (M12/M16 wedge anchors).</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Load signage plaques stamped per bay post-erection.</span>
              </li>
            </ul>

            <div className="pt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/configurator')}
                className="px-4 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold"
              >
                Open Full Rack Configurator
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/layout-planner')}
                className="px-4 py-2 rounded border border-[var(--border-subtle)] font-semibold hover:border-[var(--brand-interactive)]"
              >
                Warehouse ROI Planner
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // 5. /service — Installation & Safety Audit
  if (route === '/service') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-5 space-y-2">
          <h1 className="text-3xl font-display font-bold">
            Turnkey Survey, Installation &amp; Annual Safety Audit
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Engineered rack systems, slab anchoring, load-signage certification, and maintenance support.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: 'On-Site Laser Survey & CAD Layout',
              desc: 'Full column, sprinkler, dock, and slab level measurement before steel cutting begins.',
              icon: MapPin,
            },
            {
              title: 'Certified Erection & Floor Anchoring',
              desc: 'MinMax erection crews with torque-checked wedge anchors, plumb shimming, and beam lock pins.',
              icon: HardHat,
            },
            {
              title: 'Annual SEMA-Aligned Safety Audits',
              desc: 'Upright impact inspection, damaged bracing replacement, and updated safe working load plaques.',
              icon: ShieldCheck,
            },
          ].map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.title}
                className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2.5"
              >
                <Icon className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <h2 className="text-base font-display font-bold">{svc.title}</h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{svc.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 6. /factory — Our Factory (controlled dynamically from ERP CMS settings & manufacturing stages)
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Factory className="w-4 h-4" aria-hidden="true" />
            <span>Hotapara, Gazipur Manufacturing Facility</span>
          </div>
          <h1 className="text-3xl font-display font-bold">Our Factory &amp; Fabrication Plant</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
            Every pallet rack, industrial workbench, and guard rail is fabricated in-house at{' '}
            {companyProfile.factoryAddress} under {companyProfile.isoCertification} workflows.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/process')}
          className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white whitespace-nowrap"
        >
          View 6-Stage Process →
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-zinc-500">Monthly Steel Output</div>
          <div className="text-xl font-mono font-bold mt-1">{siteData.factoryLiveStats.monthlyCapacityTons}</div>
          <div className="text-zinc-500 mt-1">
            {siteData.factoryLiveStats.cncLinesCount || '4 Roll-Forming & CNC Press Brake Lines'}
          </div>
        </div>
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-zinc-500">Factory Floor &amp; Cranes</div>
          <div className="text-xl font-mono font-bold mt-1">
            {siteData.factoryLiveStats.factoryFloorAreaSqft || '48,000 sq. ft. (Hotapara, Gazipur)'}
          </div>
          <div className="text-zinc-500 mt-1">Dedicated raw coil bays, welding jigs &amp; curing oven</div>
        </div>
        <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="text-zinc-500">Quality &amp; Coating Standard</div>
          <div className="text-xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {companyProfile.isoCertification}
          </div>
          <div className="text-zinc-500 mt-1">
            {siteData.factoryLiveStats.powderCoatingSpec || '7-Tank Pre-treatment & Powder Coating QC'}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-display font-bold">Published Certifications &amp; Test Reports</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cert.code}</span>
                </div>
                <h3 className="text-sm font-bold">{language === 'bn' ? cert.titleBn : cert.titleEn}</h3>
                <div className="text-xs text-zinc-500">
                  Issuer: {cert.issuer} · Valid: {cert.validUntil}
                </div>
              </div>
              <span
                className={`text-[11px] font-mono shrink-0 ${
                  cert.status === 'verified' ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {cert.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      <MinMaxLocationsMap companyProfile={companyProfile} language={language} defaultFocus="factory" />
    </div>
  );
};
