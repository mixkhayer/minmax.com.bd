import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calculator, X } from 'lucide-react';
import {
  BeamProfileSpec,
  BeamStressMetrics,
  SwlCalculatorResult,
} from '../../core/safeWorkingLoad';
import { Language } from '../../core/types';

interface BeamFormulaTooltipProps {
  beam: BeamProfileSpec;
  spanMm: number;
  loadKg: number;
  result: SwlCalculatorResult;
  stress: BeamStressMetrics;
  language?: Language;
}

const E_MPA = 210_000;
const GRAVITY = 9.81;
const CONNECTOR_CREDIT = 1.08;

export const BeamFormulaTooltip: React.FC<BeamFormulaTooltipProps> = ({
  beam,
  spanMm,
  loadKg,
  result,
  stress,
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const [open, setOpen] = useState(false);
  const dialogId = useId();

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const appliedLoadN = Math.round(loadKg * GRAVITY);
  const ixxMm4 = beam.ixxPairCm4 * 10_000;
  const wxxMm3 = beam.wxxPairCm3 * 1_000;
  const udlNPerMm = appliedLoadN / Math.max(1, spanMm);
  const governs = stress.governingMode === 'DEFLECTION';

  return (
    <>
      <button
        type="button"
        data-testid="beam-formula-trigger"
        aria-expanded={open}
        aria-controls={dialogId}
        title={
          isBn
            ? 'বিম ডিফ্লেকশন ও লোড এনভেলপ সূত্র বিশ্লেষণ দেখুন'
            : 'Inspect live Euler–Bernoulli deflection & load envelope formulas'
        }
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-interactive)] text-[11px] font-mono font-semibold text-[var(--brand-interactive)] transition-colors cursor-pointer whitespace-nowrap"
      >
        <Calculator className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{isBn ? 'সূত্র বিশ্লেষণ' : 'Formula Breakdown'}</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/50"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              id={dialogId}
              role="dialog"
              aria-modal="true"
              aria-label="Engineering formula breakdown for beam deflection and load envelope"
              data-testid="beam-formula-popover"
              className="mm-formula-popover w-full max-w-[540px] max-h-[86vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl p-5 text-[11.5px] leading-relaxed text-[var(--text-primary)] space-y-3.5"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[var(--text-primary)]">
                    {isBn
                      ? 'বিম ডিফ্লেকশন ও লোড এনভেলপ সূত্র বিশ্লেষণ'
                      : 'Beam Deflection & Load Envelope Formulas'}
                  </div>
                  <div className="font-mono text-[10.5px] text-[var(--text-secondary)] mt-0.5">
                    {beam.label} · L = {spanMm.toLocaleString('en-US')} mm · {result.steelGrade} (fy ={' '}
                    {result.yieldStrengthMpa} MPa) · SF = {result.safetyFactor.toFixed(2)}×
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close formula breakdown"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Constants Row */}
              <div className="font-mono text-[10.5px] text-[var(--text-secondary)] bg-[var(--surface-canvas)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>E = {E_MPA.toLocaleString('en-US')} MPa</span>
                <span>Ixx = {beam.ixxPairCm4} cm⁴</span>
                <span>Wxx = {beam.wxxPairCm3} cm³</span>
                <span>c = {CONNECTOR_CREDIT}</span>
              </div>

              {/* 1. Euler-Bernoulli Deflection */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--brand-interactive)]">
                  01. Euler–Bernoulli Mid-Span Deflection (UDL)
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-[10.5px] space-y-1 tabular-nums">
                  <div className="text-[var(--text-primary)] font-semibold">
                    δmax = (5 · W · L³) / (384 · E · Ixx)
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    = (5 × {appliedLoadN.toLocaleString('en-US')} N × {spanMm}³) / (384 × 210,000 ×{' '}
                    {(ixxMm4 / 1e6).toFixed(2)}×10⁶)
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-secondary)] whitespace-nowrap">
                      Limit δlimit = L/200 = {result.beamDeflectionLimitMm} mm
                    </span>
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      δ = {result.beamDeflectionMm} mm
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Moment & Shear */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--brand-interactive)]">
                  02. Peak Bending Moment &amp; Shear Force
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-[10.5px] space-y-1 tabular-nums">
                  <div className="flex items-center justify-between gap-3">
                    <span>Mmax = (W · L) / 8</span>
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {stress.maxMomentKnM} kN·m
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Vmax = W / 2 (w = {udlNPerMm.toFixed(2)} N/mm)</span>
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {stress.maxShearKn} kN
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Bending Stress Check */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--brand-interactive)]">
                  03. Flexural Stress (Semi-Rigid Credit c = 1.08)
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-[10.5px] space-y-1 tabular-nums">
                  <div className="flex items-center justify-between gap-3">
                    <span>σb = Mmax / (Wxx · 1.08)</span>
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {stress.bendingStressMpa} MPa
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>
                      σallow = fy / SF = {result.yieldStrengthMpa} / {result.safetyFactor.toFixed(2)}
                    </span>
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {stress.allowableStressMpa} MPa
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                    Wxx = {(wxxMm3 / 1000).toFixed(1)} cm³ · Stress Util = {stress.stressUtilizationPct}% · Defl. Util ={' '}
                    {stress.deflectionUtilizationPct}%
                  </div>
                </div>
              </div>

              {/* 4. Load Envelope Capacity */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--brand-interactive)]">
                  04. Safe Working Load Envelope (Governing)
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2.5 font-mono text-[10.5px] space-y-1 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <span>Strength: (8 · σallow · Wxx · 1.08) / (L · g)</span>
                    <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {result.beamStrengthSwlKg.toLocaleString('en-US')} kg
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <span>Defl. (L/200): (384·E·Ixx·L/200) / (5·L³·g)</span>
                    <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {result.beamDeflectionSwlKg.toLocaleString('en-US')} kg
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-secondary)]">Safe SWL = min(Wstr, Wdef)</span>
                    <span className="font-bold text-[var(--brand-interactive)] whitespace-nowrap">
                      {result.beamSwlKg.toLocaleString('en-US')} kg ({governs ? 'Deflection' : 'Strength'})
                    </span>
                  </div>
                  {stress.crossoverSpanMm !== null && (
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      Crossover span L* = (384·E·Ixx) / (1000·8·σallow·Wxx·c) ≈{' '}
                      <strong className="text-[var(--text-primary)] whitespace-nowrap">
                        {stress.crossoverSpanMm.toLocaleString('en-US')} mm
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[10px] text-[var(--text-secondary)]">
                {isBn
                  ? 'EN 15512 প্রাথমিক রেফারেন্স সূত্র। চূড়ান্ত ডিজাইনের জন্য ইঞ্জিনিয়ারিং অনুমোদন প্রয়োজন।'
                  : 'Preliminary EN 15512 trend model (g = 9.81 m/s²). Final sign-off requires certified structural verification.'}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
