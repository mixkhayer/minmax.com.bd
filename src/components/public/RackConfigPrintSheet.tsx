import React from 'react';
import { createPortal } from 'react-dom';
import {
  CompanyProfileConfig,
  CurrencyCode,
  DimensionUnit,
  Language,
  WeightUnit,
} from '../../core/types';
import { RackConfiguratorOutput, RackFamilyOption } from '../../core/rackEngineering';
import { formatDateDDMMYYYY, formatLength, formatMass, formatMoneyLocalized } from '../../core/locale';

const FAMILY_LABELS: Record<RackFamilyOption, string> = {
  'selective-pallet': 'Selective Heavy Duty Pallet Rack',
  'double-deep-pallet': 'Double-Deep Pallet Rack',
  'drive-in-pallet': 'Drive-In High-Density Pallet Rack',
  'longspan-shelving': 'Longspan Carton Shelving',
  'mezzanine-platform': 'Multi-Tier Mezzanine System',
};

interface RackConfigPrintSheetProps {
  company: CompanyProfileConfig;
  family: RackFamilyOption;
  bays: number;
  levels: number;
  bayWidthMm: number;
  depthMm: number;
  uprightHeightMm: number;
  loadPerLevelKg: number;
  output: RackConfiguratorOutput;
  currency: CurrencyCode;
  language: Language;
  dimUnit: DimensionUnit;
  weightUnit: WeightUnit;
  shareUrl: string;
  customNotes?: string;
}

export const RackConfigPrintSheet: React.FC<RackConfigPrintSheetProps> = ({
  company,
  family,
  bays,
  levels,
  bayWidthMm,
  depthMm,
  uprightHeightMm,
  loadPerLevelKg,
  output,
  currency,
  language,
  dimUnit,
  weightUnit,
  shareUrl,
  customNotes,
}) => {
  if (typeof document === 'undefined') return null;

  const visibleBays = Math.min(6, bays);
  const svgWidth = 680;
  const svgHeight = 220;
  const bayPx = Math.floor(560 / visibleBays);
  const marginX = 60;
  const baseLineY = 186;
  const topY = 34;
  const levelStep = Math.floor((baseLineY - topY) / levels);

  const today = formatDateDDMMYYYY(new Date().toISOString());
  const refCode = `MM-CFG-${bays}B${levels}L-${bayWidthMm}x${depthMm}`;

  const bomRows = [
    { item: 'Upright Frames (Pre-punched Columns + Bracing + Base Plates)', qty: output.bom.uprightFrames, unit: 'Frames' },
    { item: 'Box Beam Pairs (Welded End Connectors)', qty: output.bom.pairOfBeams, unit: 'Pairs' },
    { item: 'Safety Lock Pins (Anti-uplift Retention)', qty: output.bom.safetyLockPins, unit: 'Pcs' },
    { item: 'Heavy-Duty Floor Anchor Bolts', qty: output.bom.anchorBolts, unit: 'Pcs' },
    { item: 'Back-to-Back Row Spacers', qty: output.bom.rowSpacers, unit: 'Pcs' },
    { item: 'Decking Panels (Wire Mesh / Steel Shelf)', qty: output.bom.deckingPanels, unit: 'Panels' },
  ];

  const paramRows = [
    { label: 'Rack System Family', value: FAMILY_LABELS[family] || family },
    { label: 'Bays × Beam Levels', value: `${bays} bays × ${levels} levels` },
    { label: 'Bay Width (Clear Span)', value: formatLength(bayWidthMm, dimUnit) },
    { label: 'Rack Frame Depth', value: formatLength(depthMm, dimUnit) },
    { label: 'Upright Frame Height', value: formatLength(uprightHeightMm, dimUnit) },
    { label: 'UDL Capacity / Level', value: formatMass(loadPerLevelKg, weightUnit) },
    {
      label: 'Overall Footprint (Run × H)',
      value: `${formatLength(output.totalLengthMm, dimUnit)} × ${formatLength(output.totalHeightMm, dimUnit)}`,
    },
    { label: 'Units / Currency', value: `${dimUnit} / ${weightUnit} · ${currency}` },
  ];

  return createPortal(
    <div className="mm-print-portal" data-testid="configurator-print-sheet" aria-hidden="true">
      <div className="bg-white text-slate-900 font-sans text-[11px] leading-snug max-w-[794px] mx-auto">
        {/* Letterhead Header */}
        <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-[#282A75]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/minmax-logo-240_39bcc1d6.webp"
              alt={company.mainLegalEntity}
              className="h-10 w-auto object-contain"
            />
            <div>
              <div className="text-base font-bold text-[#282A75] tracking-tight">
                {company.mainLegalEntity}
              </div>
              <div className="text-[10px] text-slate-600">{company.isoCertification}</div>
              <div className="text-[10px] text-slate-500">
                Hotline: {company.hotline} · {company.emails.info}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[#282A75]">
              Rack Configuration Summary
            </div>
            <div className="text-[10px] text-slate-600 mt-0.5 font-mono">Ref: {refCode}</div>
            <div className="text-[10px] text-slate-600 font-mono">Date: {today}</div>
          </div>
        </div>

        {/* 4-Card Summary KPI Strip */}
        <div className="grid grid-cols-[1fr_0.8fr_0.95fr_1.5fr] gap-2.5 mt-4">
          <div className="border border-slate-300 rounded px-3 py-2 bg-slate-50">
            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
              Total Load Capacity
            </div>
            <div className="text-sm font-mono font-bold text-slate-900 mt-0.5 whitespace-nowrap">
              {formatMass(output.totalLoadCapacityKg, weightUnit)}
            </div>
          </div>
          <div className="border border-slate-300 rounded px-3 py-2 bg-slate-50">
            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
              Pallet Positions
            </div>
            <div className="text-sm font-mono font-bold text-slate-900 mt-0.5 whitespace-nowrap">
              {output.estimatedPalletPositions}
            </div>
          </div>
          <div className="border border-slate-300 rounded px-3 py-2 bg-slate-50">
            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
              Est. Steel Weight
            </div>
            <div className="text-sm font-mono font-bold text-slate-900 mt-0.5 whitespace-nowrap">
              {formatMass(output.estimatedSteelWeightKg, weightUnit)}
            </div>
          </div>
          <div className="border border-[#282A75]/40 rounded px-3 py-2 bg-[#EEF4FB]">
            <div className="text-[9px] uppercase tracking-wider text-[#282A75] font-semibold">
              Indicative Price Band
            </div>
            <div className="text-[11px] font-mono font-bold text-[#282A75] mt-1 whitespace-nowrap">
              {formatMoneyLocalized(output.estimatedPriceMinBdt, currency, language)} –{' '}
              {formatMoneyLocalized(output.estimatedPriceMaxBdt, currency, language)}
            </div>
          </div>
        </div>

        {/* Live Scaled Front Elevation */}
        <div className="mt-4 border border-slate-300 rounded overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 border-b border-slate-300 text-[10px]">
            <span className="font-bold uppercase tracking-wider text-[#282A75]">
              1. Scaled Front Elevation Diagram
            </span>
            <span className="font-mono text-slate-600">
              Total Run: {formatLength(output.totalLengthMm, dimUnit)} × H:{' '}
              {formatLength(output.totalHeightMm, dimUnit)}
            </span>
          </div>
          <div className="p-2 bg-white">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-[180px]"
              role="img"
              aria-label="Configured rack front elevation summary diagram"
            >
              {/* Subtle drafting grid */}
              <g stroke="#e2e8f0" strokeWidth="0.8">
                {[140, 220, 300, 380, 460, 540].map((gx) => (
                  <line key={gx} x1={gx} y1="22" x2={gx} y2={baseLineY} />
                ))}
                {[60, 100, 140].map((gy) => (
                  <line key={gy} x1="40" y1={gy} x2={svgWidth - 40} y2={gy} />
                ))}
              </g>
              {/* Floor Slab */}
              <line x1="28" y1={baseLineY} x2={svgWidth - 28} y2={baseLineY} stroke="#334155" strokeWidth="2" />
              {/* Uprights */}
              {Array.from({ length: visibleBays + 1 }).map((_, idx) => {
                const x = marginX + idx * bayPx;
                return (
                  <g key={idx}>
                    <rect x={x - 3} y={topY} width="6" height={baseLineY - topY} fill="#282A75" />
                    <rect x={x - 6} y={baseLineY - 4} width="12" height="4" fill="#0F172A" />
                  </g>
                );
              })}
              {/* Beams & Loads */}
              {Array.from({ length: levels }).map((_, lvl) => {
                const y = baseLineY - (lvl + 1) * levelStep + 12;
                return (
                  <g key={lvl}>
                    {Array.from({ length: visibleBays }).map((__, bIdx) => {
                      const x = marginX + bIdx * bayPx + 3;
                      const w = bayPx - 6;
                      return (
                        <g key={bIdx}>
                          <rect x={x} y={y} width={w} height="6" fill="#ea580c" rx="1" />
                          <rect
                            x={x + 6}
                            y={y - Math.max(10, levelStep - 16)}
                            width={Math.max(10, w / 2 - 9)}
                            height={Math.max(8, levelStep - 18)}
                            fill="#dbeafe"
                            stroke="#375F9C"
                            strokeWidth="1"
                          />
                          <rect
                            x={x + w / 2 + 3}
                            y={y - Math.max(10, levelStep - 16)}
                            width={Math.max(10, w / 2 - 9)}
                            height={Math.max(8, levelStep - 18)}
                            fill="#dbeafe"
                            stroke="#375F9C"
                            strokeWidth="1"
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}
              <text x="30" y="18" fill="#334155" fontSize="10" fontFamily="ui-monospace, monospace" fontWeight="600">
                Showing {visibleBays} of {bays} bays · {levels} levels · {formatMass(loadPerLevelKg, weightUnit)}/level
              </text>
              <text
                x={svgWidth - 30}
                y={baseLineY + 15}
                textAnchor="end"
                fill="#475569"
                fontSize="9.5"
                fontFamily="ui-monospace, monospace"
              >
                Floor Datum (FFL ±0.00)
              </text>
            </svg>
          </div>
        </div>

        {/* Structural Parameters & Recommended Profile */}
        <div className="mt-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#282A75] mb-1.5">
            2. Structural Parameters
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <tbody>
              {Array.from({ length: Math.ceil(paramRows.length / 2) }).map((_, rIdx) => {
                const left = paramRows[rIdx * 2];
                const right = paramRows[rIdx * 2 + 1];
                return (
                  <tr key={rIdx} className="border-b border-slate-200">
                    <th className="text-left font-medium text-slate-600 bg-slate-50 px-2.5 py-1.5 border-r border-slate-200 w-[23%]">
                      {left.label}
                    </th>
                    <td className="font-mono font-semibold text-slate-900 px-2.5 py-1.5 border-r border-slate-300 w-[27%]">
                      {left.value}
                    </td>
                    {right ? (
                      <>
                        <th className="text-left font-medium text-slate-600 bg-slate-50 px-2.5 py-1.5 border-r border-slate-200 w-[23%]">
                          {right.label}
                        </th>
                        <td className="font-mono font-semibold text-slate-900 px-2.5 py-1.5 w-[27%]">
                          {right.value}
                        </td>
                      </>
                    ) : (
                      <td colSpan={2} />
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-2 px-3 py-2 border border-amber-400 bg-amber-50 rounded text-[10px] text-amber-900">
            <span className="font-bold">Recommended Steel Profile (Preliminary): </span>
            <span className="font-mono">{output.recommendedSteelSpec}</span>
          </div>
        </div>

        {/* Automated Bill of Materials Table */}
        <div className="mt-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#282A75] mb-1.5">
            3. Automated Bill of Materials (BOM)
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <thead>
              <tr className="bg-[#282A75] text-white">
                <th className="text-left px-2.5 py-1.5 w-10">#</th>
                <th className="text-left px-2.5 py-1.5">Component Description</th>
                <th className="text-right px-2.5 py-1.5 w-24">Quantity</th>
                <th className="text-left px-2.5 py-1.5 w-24">Unit</th>
              </tr>
            </thead>
            <tbody>
              {bomRows.map((row, idx) => (
                <tr key={row.item} className={idx % 2 === 1 ? 'bg-slate-50 border-t border-slate-200' : 'border-t border-slate-200'}>
                  <td className="px-2.5 py-1.5 font-mono text-slate-500">{idx + 1}</td>
                  <td className="px-2.5 py-1.5 text-slate-900 font-medium">{row.item}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold text-slate-900">{row.qty}</td>
                  <td className="px-2.5 py-1.5 text-slate-600">{row.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {customNotes && customNotes.trim() && (
          <div className="mt-3 px-3 py-2 border border-[#375F9C]/35 bg-[#EEF4FB] rounded text-[10px] text-slate-800">
            <span className="font-bold text-[#282A75]">Client Engineering Notes: </span>
            <span>{customNotes.trim()}</span>
          </div>
        )}

        {/* Footer Disclaimer & Contact */}
        <div className="mt-4 pt-3 border-t border-slate-300 text-[9.5px] text-slate-600 space-y-1.5">
          <p>
            <strong className="text-slate-800">Engineering Notice:</strong> Outputs shown on this sheet are preliminary
            sizing &amp; budget estimates. Final upright gauges, box beam profiles, floor anchor sizing, seismic bracing,
            and commercial quotation must be verified by {company.mainLegalEntity} Engineering following site/slab inspection.
          </p>
          <div className="flex items-start justify-between gap-4 pt-1">
            <div className="shrink-0">
              <div>
                <strong>HQ:</strong> {company.hqAddress}
              </div>
              <div>
                <strong>Factory:</strong> {company.factoryAddress}
              </div>
            </div>
            <div className="text-right font-mono text-[8.5px] text-slate-500 max-w-[300px] break-all">
              {shareUrl}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
