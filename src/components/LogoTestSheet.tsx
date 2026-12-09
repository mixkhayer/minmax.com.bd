import React from 'react';
import { CheckCircle2, Printer, ShieldAlert, ArrowLeft } from 'lucide-react';
import { ErpBootstrapPayload } from '../services/storageService';
import {
  BRAND_BLUE_SCALE,
  LOGO_BRAND_ASSETS,
  SAMPLED_LOGO_SWATCHES,
  computeWcagContrastPairs,
} from '../config/brand';
import { BrandLogo } from './BrandLogo';

interface LogoTestSheetProps {
  data: ErpBootstrapPayload;
  onBackToBrandKit: () => void;
}

const TEST_SURFACES: Array<{
  id: string;
  title: string;
  subtitle: string;
  bgStyle: React.CSSProperties;
  textColor: string;
  logoVariant: 'light' | 'dark' | 'mono-white' | 'mono-dark';
  minHeight?: string;
}> = [
  {
    id: 'white',
    title: '1. Pure White Surface',
    subtitle: '#FFFFFF · Light Header & Printable Paper',
    bgStyle: { backgroundColor: '#FFFFFF' },
    textColor: 'text-slate-700',
    logoVariant: 'light',
  },
  {
    id: 'light-gray',
    title: '2. Light Gray Neutral',
    subtitle: '#F1F5F9 · Utility Bar & Secondary Cards',
    bgStyle: { backgroundColor: '#F1F5F9' },
    textColor: 'text-slate-700',
    logoVariant: 'light',
  },
  {
    id: 'brand-tint',
    title: '3. Brand-Light Tint Surface',
    subtitle: '#EAF4FA · Highlight Panels (Safe >=3:1 contrast)',
    bgStyle: { backgroundColor: '#EAF4FA' },
    textColor: 'text-slate-800',
    logoVariant: 'light',
  },
  {
    id: 'dark-neutral',
    title: '4. Dark Neutral Header & Card',
    subtitle: '#12151C · Dark Mode Public Header & Cards',
    bgStyle: { backgroundColor: '#12151C' },
    textColor: 'text-slate-300',
    logoVariant: 'dark',
  },
  {
    id: 'near-black',
    title: '5. Strictly Neutral Dark Sidebar & Canvas',
    subtitle: '#0B0D12 · ERP Sidebar, Footer & Canvas (Zero Drop-Shadow)',
    bgStyle: { backgroundColor: '#0B0D12' },
    textColor: 'text-slate-300',
    logoVariant: 'dark',
  },
  {
    id: 'photo-scrim',
    title: '6. Photo-Style Dark Scrim Overlay',
    subtitle: 'Industrial Warehouse Backdrop + Dark 74% Scrim',
    bgStyle: {
      backgroundImage:
        'linear-gradient(135deg, rgba(11,13,18,0.82), rgba(18,21,28,0.74)), repeating-linear-gradient(90deg, #1E293B 0px, #1E293B 24px, #0F172A 24px, #0F172A 48px)',
    },
    textColor: 'text-slate-200',
    logoVariant: 'dark',
  },
];

export const LogoTestSheet: React.FC<LogoTestSheetProps> = ({ data, onBackToBrandKit }) => {
  const isAdmin =
    data.viewer.role === 'MD' ||
    data.viewer.role === 'DIRECTOR' ||
    data.viewer.role === 'IT_ADMIN';

  if (!isAdmin) {
    return (
      <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-600 dark:text-red-400 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <div className="font-semibold">Admin Access Only</div>
          <p className="text-xs mt-1">
            The Logo QA Test Sheet (/app/brand/test) is restricted to Managing Director, Director, and IT Admin roles.
          </p>
        </div>
      </div>
    );
  }

  const contrastRows = computeWcagContrastPairs(data.brandKit.colors);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4 no-print">
        <div>
          <button
            type="button"
            onClick={onBackToBrandKit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-interactive)] hover:underline mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to BrandKit &amp; Document Templates</span>
          </button>
          <h1 className="text-xl font-display font-bold">
            MinMax Logo QA Test Sheet &amp; WCAG 2.2 AA Audit
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Admin verification across 6 surfaces, desktop (48px) &amp; mobile (36px) scales, mono variants, 16px favicons, and theme contrast pairs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md text-white shrink-0"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print White-Paper Test</span>
        </button>
      </div>

      {/* Section 1: Original WebP vs Rebuilt Vector SVG */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold">
              Source Raster vs. Rebuilt Vector SVG Fidelity Check
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Attached raster (240×118 WebP) compared alongside pure-path vector SVG (488×244, zero web font dependency).
            </p>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
            Aspect Ratio Locked: 2:1 (488×244)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded border border-slate-200 bg-white p-5 flex flex-col items-center gap-3 text-slate-800">
            <span className="text-[11px] font-mono text-slate-500">
              Original Attached WebP (240×118)
            </span>
            <img
              src={LOGO_BRAND_ASSETS.sourceOriginalWebp}
              alt="Original attached MinMax WebP"
              width={240}
              height={118}
              className="h-16 w-auto object-contain"
            />
          </div>
          <div className="rounded border border-slate-200 bg-white p-5 flex flex-col items-center gap-3 text-slate-800">
            <span className="text-[11px] font-mono text-slate-500">
              Rebuilt Transparent Vector SVG (488×244)
            </span>
            <BrandLogo variant="light" imgClassName="h-16 w-auto" />
          </div>
        </div>
      </section>

      {/* Section 2: 6 Background Surfaces at Desktop (48px) & Mobile (36px) */}
      <section className="space-y-3">
        <h2 className="text-sm font-display font-semibold">
          6 Surface Contrast Tests (Desktop 48px &amp; Mobile 36px Scales)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {TEST_SURFACES.map((surface) => (
            <div
              key={surface.id}
              style={surface.bgStyle}
              className="rounded-lg border border-slate-300/40 dark:border-slate-700/60 p-5 space-y-5"
            >
              <div>
                <div className={`text-xs font-semibold ${surface.textColor}`}>{surface.title}</div>
                <div className={`text-[11px] font-mono opacity-80 ${surface.textColor}`}>
                  {surface.subtitle}
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className={`text-[10px] font-mono uppercase opacity-75 ${surface.textColor}`}>
                    Desktop Header (48px tall · &gt;=25% clear space)
                  </div>
                  <div className="py-3">
                    <BrandLogo variant={surface.logoVariant} imgClassName="h-12 w-auto" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className={`text-[10px] font-mono uppercase opacity-75 ${surface.textColor}`}>
                    Mobile Header (36px tall · &gt;=32px floor)
                  </div>
                  <div className="py-2">
                    <BrandLogo variant={surface.logoVariant} imgClassName="h-9 w-auto" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Monochrome Versions & Print View */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-[var(--border-subtle)] p-5 space-y-4" style={{ backgroundColor: '#375F9C' }}>
          <div className="text-xs font-semibold text-white">
            Monochrome White on Brand-Blue Surface (#375F9C)
          </div>
          <p className="text-[11px] text-sky-100">
            Color oval logos are NEVER placed on brand-blue surfaces. Where a brand-blue surface must display the mark, use logo-mono-white.svg.
          </p>
          <div className="py-2">
            <BrandLogo variant="mono-white" imgClassName="h-12 w-auto" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-300 bg-white text-slate-900 p-5 space-y-4">
          <div className="text-xs font-semibold">
            White Paper Print Preview (Full Color + Mono Dark Stamp)
          </div>
          <p className="text-[11px] text-slate-600">
            Quotation, Proforma Invoice, Packing List, and Audit Cover Sheets print cleanly on white paper using logo-full.svg, with logo-mono-dark.svg for one-color stamps/watermarks.
          </p>
          <div className="flex flex-wrap items-center gap-6 py-2">
            <BrandLogo variant="light" imgClassName="h-11 w-auto" />
            <BrandLogo variant="mono-dark" imgClassName="h-11 w-auto opacity-85" />
          </div>
        </div>
      </section>

      {/* Section 4: Favicon Comparison (M Icon vs Full Oval) */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-display font-semibold">
            Browser Tab Favicon Comparison: Compact &ldquo;M&rdquo; vs. Full Oval Wordmark
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            At 16×16px, &ldquo;MinMax&rdquo; (6 letters wide) loses legibility. Primary favicon uses the bold &ldquo;M&rdquo; inside the exact logo gradient oval + swoosh (<code className="font-mono">favicon.svg</code>). Both options are rendered below at 16px, 32px, and 48px.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Recommended: Compact &ldquo;M&rdquo; Badge (favicon.svg)</span>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">Active Default</span>
            </div>
            <div className="flex items-end gap-5">
              {[16, 32, 48].map((sz) => (
                <div key={sz} className="flex flex-col items-center gap-1.5">
                  <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-center">
                    <img src="/brand/favicon.svg" alt={`M favicon ${sz}px`} width={sz} height={sz} />
                  </div>
                  <div className="p-2 rounded bg-[#181C26] border border-slate-700 flex items-center justify-center">
                    <img src="/brand/favicon.svg" alt={`M favicon dark ${sz}px`} width={sz} height={sz} />
                  </div>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">{sz}×{sz}px</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Alternative: Full Oval Scaled (favicon-full-badge.svg)</span>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">Reference Only</span>
            </div>
            <div className="flex items-end gap-5">
              {[16, 32, 48].map((sz) => (
                <div key={sz} className="flex flex-col items-center gap-1.5">
                  <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-center">
                    <img src="/brand/favicon-full-badge.svg" alt={`Full badge favicon ${sz}px`} width={sz} height={sz} />
                  </div>
                  <div className="p-2 rounded bg-[#181C26] border border-slate-700 flex items-center justify-center">
                    <img src="/brand/favicon-full-badge.svg" alt={`Full badge favicon dark ${sz}px`} width={sz} height={sz} />
                  </div>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">{sz}×{sz}px</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Sampled Brand Colors & Blue Scale */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <h2 className="text-sm font-display font-semibold">
          Sampled Logo Colors (HEX / RGB / HSL) &amp; 50–900 Scale
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SAMPLED_LOGO_SWATCHES.map((sw) => (
            <div
              key={sw.token}
              className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 flex items-start gap-3"
            >
              <div
                className="w-10 h-10 rounded border border-slate-300/60 shrink-0"
                style={{ backgroundColor: sw.hex }}
              />
              <div className="min-w-0 text-xs space-y-0.5">
                <div className="font-semibold truncate">{sw.label}</div>
                <div className="font-mono text-[11px]">
                  {sw.hex} · {sw.rgb}
                </div>
                <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {sw.hsl} ({sw.token})
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-2">
          {(Object.entries(BRAND_BLUE_SCALE) as Array<[string, string]>).map(([step, hex]) => (
            <div key={step} className="text-center space-y-1">
              <div className="h-9 rounded border border-slate-300/40" style={{ backgroundColor: hex }} />
              <div className="font-mono text-[10px] font-semibold">{step}</div>
              <div className="font-mono text-[10px] text-[var(--text-secondary)]">{hex}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 6: WCAG 2.2 AA Contrast Verification Table */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
        <h2 className="text-sm font-display font-semibold">
          WCAG 2.2 AA Contrast Audit (Light &amp; Dark Themes)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <th className="py-2 pr-4 font-semibold">UI Pair</th>
                <th className="py-2 pr-4 font-semibold">Theme</th>
                <th className="py-2 pr-4 font-semibold">FG / BG</th>
                <th className="py-2 pr-4 font-semibold">Ratio</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {contrastRows.map((row) => (
                <tr key={row.pairName}>
                  <td className="py-2 pr-4 font-medium">{row.pairName}</td>
                  <td className="py-2 pr-4 font-mono uppercase text-[11px]">{row.theme}</td>
                  <td className="py-2 pr-4 font-mono text-[11px]">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs mr-1 border border-slate-400/50 align-middle" style={{ backgroundColor: row.foreground }} />
                    {row.foreground} /{' '}
                    <span className="inline-block w-2.5 h-2.5 rounded-xs mx-1 border border-slate-400/50 align-middle" style={{ backgroundColor: row.background }} />
                    {row.background}
                  </td>
                  <td className="py-2 pr-4 font-mono tabular-nums font-semibold">
                    {row.ratio}:1
                  </td>
                  <td className="py-2">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {row.passNormalAA ? 'AA Pass (Normal + Large)' : row.passLargeOrUiAA ? 'AA Pass (Large/UI)' : 'Review'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
