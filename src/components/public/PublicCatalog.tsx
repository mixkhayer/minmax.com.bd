import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Layers,
  Printer,
  Search,
  Sliders,
} from 'lucide-react';
import { DimensionUnit, Language, ProductItem, PublicSitePayload, WeightUnit } from '../../core/types';
import { resolveProductPhotoUrl } from '../../core/productMedia';

interface PublicCatalogProps {
  siteData: PublicSitePayload;
  language: Language;
  dimUnit: DimensionUnit;
  weightUnit: WeightUnit;
  slug?: string;
  initialCategorySlug?: string;
  onNavigate: (path: string) => void;
}

export const PublicCatalog: React.FC<PublicCatalogProps> = ({
  siteData,
  language,
  slug,
  initialCategorySlug = '',
  onNavigate,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategorySlug);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'isometric' | 'front'>('isometric');
  const [rightRackFilter, setRightRackFilter] = useState<'pallet' | 'carton' | 'archival' | 'lab' | 'hospital'>('pallet');

  const selectedProduct: ProductItem | undefined = useMemo(() => {
    if (!slug) return undefined;
    return siteData.products.find((p) => p.slug === slug);
  }, [slug, siteData.products]);

  const filteredProducts = useMemo(() => {
    return siteData.products.filter((p) => {
      if (selectedCategory) {
        const catObj = siteData.categories.find((c) => c.slug === selectedCategory);
        const matchesCat =
          p.categorySlug === selectedCategory ||
          (catObj &&
            p.categoryPath.some((cp) =>
              cp.toLowerCase().includes(catObj.nameEn.split(' ')[0].toLowerCase())
            ));
        if (!matchesCat) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${p.nameEn} ${p.nameBn} ${p.sku} ${p.shortDescEn} ${p.applications.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [siteData.products, siteData.categories, selectedCategory, searchQuery]);

  // Product Detail View (/products/:slug)
  if (slug) {
    if (!selectedProduct) {
      return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-4">
          <h1 className="text-2xl font-display font-bold">Product Not Found</h1>
          <p className="text-sm text-zinc-500">
            No published MinMax catalog item matched slug "{slug}".
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to All Products
          </button>
        </div>
      );
    }

    const related = siteData.products
      .filter((p) => p.id !== selectedProduct.id)
      .slice(0, 3);

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[var(--brand-interactive)]">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" onClick={() => onNavigate('/products')} className="hover:text-[var(--brand-interactive)]">
              Products
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-900 dark:text-zinc-100 font-medium">
              {language === 'bn' ? selectedProduct.nameBn : selectedProduct.nameEn}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print Datasheet (PDF)</span>
            </button>
          </div>
        </div>

        {/* Hero Engineering Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] p-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800 text-xs">
                <span className="font-mono text-zinc-500">
                  CAD / Schematic Viewer · {selectedProduct.sku}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('isometric')}
                    className={`px-2 py-1 rounded text-[11px] font-medium ${
                      viewMode === 'isometric'
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Isometric Frame
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('front')}
                    className={`px-2 py-1 rounded text-[11px] font-medium ${
                      viewMode === 'front'
                        ? 'bg-[var(--brand-primary)] text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Front Elevation
                  </button>
                </div>
              </div>

              {resolveProductPhotoUrl(selectedProduct.slug, selectedProduct.imageUrl) ? (
                <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl mt-3 bg-zinc-100 dark:bg-zinc-900">
                  <img
                    src={resolveProductPhotoUrl(selectedProduct.slug, selectedProduct.imageUrl) as string}
                    alt={selectedProduct.imageAlt}
                    width={1200}
                    height={896}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              ) : (
                <div className="mt-3 rounded bg-zinc-50 dark:bg-zinc-900/70 p-4">
                  <svg
                    viewBox="0 0 520 260"
                    className="w-full h-64"
                    role="img"
                    aria-label={`${selectedProduct.nameEn} engineering schematic`}
                  >
                    <defs>
                      <pattern id="eng-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                        <path
                          d="M 20 0 L 0 0 0 20"
                          fill="none"
                          stroke="currentColor"
                          strokeOpacity="0.08"
                          strokeWidth="1"
                        />
                      </pattern>
                    </defs>
                    <rect width="520" height="260" fill="url(#eng-grid)" />
                    {viewMode === 'isometric' ? (
                      <g stroke="currentColor" strokeWidth="2" fill="none">
                        {/* Back uprights */}
                        <line x1="150" y1="40" x2="150" y2="210" stroke="#6366f1" strokeWidth="3" />
                        <line x1="330" y1="40" x2="330" y2="210" stroke="#6366f1" strokeWidth="3" />
                        {/* Front uprights */}
                        <line x1="110" y1="65" x2="110" y2="235" stroke="#375F9C" strokeWidth="4" />
                        <line x1="290" y1="65" x2="290" y2="235" stroke="#375F9C" strokeWidth="4" />
                        <line x1="410" y1="65" x2="410" y2="235" stroke="#375F9C" strokeWidth="4" />
                        {/* Diagonal bracing */}
                        <polyline points="110,75 150,105 110,145 150,185 110,220" stroke="#94a3b8" strokeWidth="1.5" />
                        <polyline points="290,75 330,105 290,145 330,185 290,220" stroke="#94a3b8" strokeWidth="1.5" />
                        {/* Box beams in Safety Orange */}
                        {[85, 145, 205].map((y) => (
                          <g key={y}>
                            <line x1="110" y1={y} x2="410" y2={y} stroke="#f97316" strokeWidth="5" />
                            <line x1="150" y1={y - 25} x2="330" y2={y - 25} stroke="#fb923c" strokeWidth="3" strokeDasharray="4 2" />
                            <line x1="110" y1={y} x2="150" y2={y - 25} stroke="#94a3b8" strokeWidth="1.5" />
                            <line x1="290" y1={y} x2="330" y2={y - 25} stroke="#94a3b8" strokeWidth="1.5" />
                          </g>
                        ))}
                        {/* Load indicators */}
                        <rect x="135" y="112" width="58" height="28" fill="#6366f1" fillOpacity="0.16" stroke="#6366f1" strokeWidth="1.2" />
                        <rect x="210" y="112" width="58" height="28" fill="#6366f1" fillOpacity="0.16" stroke="#6366f1" strokeWidth="1.2" />
                        <rect x="315" y="112" width="70" height="28" fill="#6366f1" fillOpacity="0.16" stroke="#6366f1" strokeWidth="1.2" />
                      </g>
                    ) : (
                      <g stroke="currentColor" fill="none">
                        {[80, 220, 360, 440].map((x) => (
                          <rect key={x} x={x} y="35" width="8" height="195" fill="#375F9C" stroke="none" />
                        ))}
                        {[60, 125, 190].map((y) => (
                          <g key={y}>
                            <rect x="88" y={y} width="132" height="9" fill="#f97316" stroke="none" />
                            <rect x="228" y={y} width="132" height="9" fill="#f97316" stroke="none" />
                            <rect x="368" y={y} width="72" height="9" fill="#f97316" stroke="none" />
                          </g>
                        ))}
                        <line x1="80" y1="242" x2="448" y2="242" stroke="#64748b" strokeWidth="1.5" />
                      </g>
                    )}
                    <text x="16" y="24" fill="currentColor" fillOpacity="0.55" fontSize="11" fontFamily="monospace">
                      {selectedProduct.sku} · CAD 3D (GLTF) slot ready · Replace with factory photo
                    </text>
                  </svg>
                </div>
              )}
            </div>
            <div className="text-[11px] text-zinc-500">
              Alt text stored in ERP: "{selectedProduct.imageAlt}"
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-mono text-[var(--brand-interactive)]">
                {selectedProduct.categoryPath.join(' / ')}
              </div>
              <h1 className="text-3xl font-display font-bold text-zinc-900 dark:text-zinc-50">
                {language === 'bn' ? selectedProduct.nameBn : selectedProduct.nameEn}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {language === 'bn' ? selectedProduct.shortDescBn : selectedProduct.shortDescEn}
              </p>
            </div>

            {selectedProduct.isPlaceholder && (
              <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>Engineering Verification Notice:</strong> Indicative dimensions and gauges below carry a{' '}
                  <span className="font-mono">Placeholder – verify</span> tag until confirmed by MinMax R&amp;D for your warehouse slab and load.
                </div>
              </div>
            )}

            {/* Engineering Spec Table */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold">
                Technical Specifications
              </div>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {selectedProduct.specs.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2.5 font-medium text-zinc-700 dark:text-zinc-300">
                        {row.parameter}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                        {row.value}
                        {row.unit && !row.value.toLowerCase().includes(row.unit.toLowerCase()) ? ` ${row.unit}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={`font-mono text-[11px] ${
                            row.verificationStatus === 'verified'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {row.verificationStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/configurator')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
              >
                <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                Configure Bay &amp; Get BOM
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Request Engineering Quote
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Applications, Pros/Cons, and Selection Guidance */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-3">
            <h2 className="text-sm font-display font-bold">Typical Applications</h2>
            <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              {selectedProduct.applications.map((app, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{app}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-3">
            <h2 className="text-sm font-display font-bold">Strengths &amp; Trade-Offs</h2>
            <div className="text-xs space-y-2">
              <div>
                <div className="font-semibold text-emerald-600 dark:text-emerald-400">Advantages</div>
                <ul className="list-disc pl-4 text-zinc-600 dark:text-zinc-300 mt-1 space-y-1">
                  {selectedProduct.prosCons.pros.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-amber-600 dark:text-amber-400">Limitations</div>
                <ul className="list-disc pl-4 text-zinc-600 dark:text-zinc-300 mt-1 space-y-1">
                  {selectedProduct.prosCons.cons.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-3">
            <h2 className="text-sm font-display font-bold">Selection Guidance</h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {selectedProduct.selectionGuidance}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/layout-planner')}
              className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
            >
              Test in Warehouse Layout Planner →
            </button>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h2 className="text-lg font-display font-bold">Related Engineered Systems</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {related.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onNavigate(`/products/${r.slug}`)}
                  className="text-left p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] hover:border-[#375F9C]/60 transition-colors"
                >
                  <div className="text-[11px] font-mono text-[var(--brand-interactive)]">{r.sku}</div>
                  <div className="text-sm font-semibold mt-1">{language === 'bn' ? r.nameBn : r.nameEn}</div>
                  <div className="text-xs text-zinc-500 mt-1 line-clamp-2">{r.shortDescEn}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Catalog Explorer View (/products)
  const guideRecommendations: Record<typeof rightRackFilter, { title: string; slug: string; note: string }> = {
    pallet: {
      title: 'Selective Heavy Duty Pallet Rack',
      slug: 'selective-pallet-rack',
      note: 'Best when every pallet SKU requires 100% direct forklift selectivity.',
    },
    carton: {
      title: 'Longspan & Mezzanine Carton Shelving',
      slug: 'mezzanine-rack',
      note: 'Best for RMG accessories, e-commerce picking, and hand-loaded cartons.',
    },
    archival: {
      title: 'Longspan & Heavy Industrial Shelving',
      slug: 'longspan-rack',
      note: 'Wide-span modular shelving for bulky boxes, hardware, and commercial archives.',
    },
    lab: {
      title: 'Industrial Lab Furniture & Workstations',
      slug: 'lab-furniture',
      note: 'Chemical-resistant worktops built for QC labs, garments testing, and pharma rooms.',
    },
    hospital: {
      title: 'Medical Ward & Hospital Furniture',
      slug: 'hospital-furniture',
      note: 'SS-304 hygienic surfaces for hospitals, clinics, and cleanroom supply corridors.',
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--brand-interactive)]">
            MinMax Rack Industry Ltd. · Product Catalog
          </p>
          <h1 className="text-3xl font-display font-bold mt-1">
            {language === 'en' ? 'Racks, Industrial Furniture & Safety Systems' : 'র‍্যাক, ইন্ডাস্ট্রিয়াল ফার্নিচার ও সেফটি সিস্টেম'}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
            Organized across 6 engineered product families. All unverified catalog metrics are explicitly labeled until Gazipur engineering sign-off.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter SKU, load, sector..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
          />
        </div>
      </div>

      {/* Category Tree Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('')}
          className={`px-3 py-1.5 text-xs font-medium rounded border ${
            selectedCategory === ''
              ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
              : 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          All ({siteData.products.length})
        </button>
        {siteData.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.slug)}
            className={`px-3 py-1.5 text-xs font-medium rounded border ${
              selectedCategory === cat.slug
                ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                : 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {language === 'bn' ? cat.nameBn : cat.nameEn}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map((prod) => {
          const cardImageUrl = resolveProductPhotoUrl(prod.slug, prod.imageUrl);
          return (
          <article
            key={prod.id}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-md hover:border-[var(--brand-interactive)]/50"
          >
            <div>
              <div className="aspect-[4/3] bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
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
                  <div className="text-center p-4 text-xs text-zinc-500 space-y-1">
                    <Layers className="w-6 h-6 mx-auto text-zinc-400" aria-hidden="true" />
                    <div className="font-mono">{prod.sku}</div>
                    <div>Replace with product photo</div>
                  </div>
                )}
              </div>
              <div className="p-5 space-y-2">
                <div className="text-[11px] font-mono text-[var(--brand-interactive)]">
                  {prod.categoryPath.join(' › ')}
                </div>
                <h2 className="text-base font-display font-bold">
                  {language === 'bn' ? prod.nameBn : prod.nameEn}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {language === 'bn' ? prod.shortDescBn : prod.shortDescEn}
                </p>
                {prod.specs[0] && (
                  <div className="pt-2 text-[11px] font-mono text-zinc-500">
                    {prod.specs[0].parameter}: {prod.specs[0].value} ({prod.specs[0].verificationStatus})
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 pb-5 pt-2 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
              <button
                type="button"
                onClick={() => onNavigate(`/products/${prod.slug}`)}
                className="font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                Specs &amp; Schematic →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/configurator')}
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Configure
              </button>
            </div>
          </article>
          );
        })}
      </div>

      {/* Which Rack is Right for Me? Selector Widget */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold">Which System Is Right For Your Facility?</h2>
            <p className="text-xs text-zinc-500">Pick your primary storage or facility workload for a quick engineering match.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {(
              [
                ['pallet', 'Forklift Pallets'],
                ['carton', 'Cartons & Mezzanine'],
                ['archival', 'Long Pipes / Files'],
                ['lab', 'Testing Lab'],
                ['hospital', 'Hospital / Cleanroom'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRightRackFilter(key)}
                className={`px-3 py-1.5 rounded border ${
                  rightRackFilter === key
                    ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white font-semibold'
                    : 'border-zinc-300 dark:border-zinc-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">{guideRecommendations[rightRackFilter].title}</div>
            <div className="text-xs text-zinc-500 mt-0.5">{guideRecommendations[rightRackFilter].note}</div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/products/${guideRecommendations[rightRackFilter].slug}`)}
            className="px-3.5 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white shrink-0"
          >
            Inspect System →
          </button>
        </div>
      </div>
    </div>
  );
};
