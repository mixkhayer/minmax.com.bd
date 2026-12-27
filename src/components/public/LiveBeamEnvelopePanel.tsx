import React, { useMemo, useState } from 'react';
import {
  BeamProfileSpec,
  SwlCalculatorResult,
  computeBeamDeflectionCurve,
  computeBeamPointMetrics,
  computeBeamStressMetrics,
} from '../../core/safeWorkingLoad';
import { Language } from '../../core/types';
import { BeamFormulaTooltip } from './BeamFormulaTooltip';

interface LiveBeamEnvelopePanelProps {
  beam: BeamProfileSpec;
  spanMm: number;
  loadKg: number;
  result: SwlCalculatorResult;
  language?: Language;
  animateIn?: boolean;
}

const STATUS_HEX: Record<SwlCalculatorResult['beamStatus'], string> = {
  PASS: '#10b981',
  WARNING: '#f59e0b',
  OVERLOAD: '#ef4444',
};

export const LiveBeamEnvelopePanel: React.FC<LiveBeamEnvelopePanelProps> = ({
  beam,
  spanMm,
  loadKg,
  result,
  language = 'en',
  animateIn = true,
}) => {
  const springBase = animateIn ? 'mm-swl-spring-in' : 'mm-swl-spring-pending';
  const isBn = language === 'bn';
  const [hoverBeamRatio, setHoverBeamRatio] = useState<number | null>(null);

  const stress = useMemo(
    () =>
      computeBeamStressMetrics(
        beam,
        spanMm,
        loadKg,
        result.yieldStrengthMpa,
        result.safetyFactor
      ),
    [beam, spanMm, loadKg, result.yieldStrengthMpa, result.safetyFactor]
  );

  const curvePoints = useMemo(
    () => computeBeamDeflectionCurve(beam, spanMm, loadKg, 40),
    [beam, spanMm, loadKg]
  );

  const hoveredBeamPt = useMemo(() => {
    if (hoverBeamRatio === null) return null;
    return computeBeamPointMetrics(beam, spanMm, loadKg, hoverBeamRatio * spanMm);
  }, [beam, spanMm, loadKg, hoverBeamRatio]);

  const beamColor = STATUS_HEX[result.beamStatus];

  // Deflection Diagram Geometry (exact Euler-Bernoulli scaling)
  const dW = 640;
  const dH = 204;
  const xLeft = 64;
  const xRight = 576;
  const spanPx = xRight - xLeft;
  const datumY = 76;
  const limitY = 132; // L/200 sits exactly 56 px below datum
  const limitDeltaPx = limitY - datumY;
  const deflectionScale = limitDeltaPx / Math.max(0.5, result.beamDeflectionLimitMm);
  const maxVisualDropPx = dH - datumY - 22;

  const deflectionPathD = useMemo(() => {
    return curvePoints
      .map((pt, idx) => {
        const px = xLeft + pt.ratio * spanPx;
        const py = datumY + Math.min(maxVisualDropPx, pt.deflectionMm * deflectionScale);
        return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');
  }, [curvePoints, deflectionScale, maxVisualDropPx, spanPx]);

  const momentAreaD = useMemo(() => {
    const maxM = Math.max(0.01, stress.maxMomentKnM);
    const maxMomentHeight = 44;
    const upper = curvePoints
      .map((pt, idx) => {
        const px = xLeft + pt.ratio * spanPx;
        const py = datumY + (pt.momentKnM / maxM) * maxMomentHeight;
        return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');
    return `${upper} L ${xRight} ${datumY} L ${xLeft} ${datumY} Z`;
  }, [curvePoints, spanPx, stress.maxMomentKnM]);

  const midDropPx = Math.min(maxVisualDropPx, result.beamDeflectionMm * deflectionScale);
  const arrowLen = Math.round(14 + Math.min(1, loadKg / 4500) * 16);

  // Hover coordinates on deflection diagram
  const hoverBeamX = hoveredBeamPt ? xLeft + hoveredBeamPt.ratio * spanPx : null;
  const hoverBeamY = hoveredBeamPt
    ? datumY + Math.min(maxVisualDropPx, hoveredBeamPt.deflectionMm * deflectionScale)
    : null;

  const handleBeamPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * dW;
    const ratio = Math.max(0, Math.min(1, (relX - xLeft) / spanPx));
    setHoverBeamRatio(ratio);
  };

  return (
    <div
      data-testid="live-beam-envelope-panel"
      className={`flex-1 flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 gap-4 relative z-20 ${springBase} mm-swl-delay-2`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-sm sm:text-base text-[var(--text-primary)]">
            {isBn ? 'লাইভ বিম ডিফ্লেকশন' : 'Live Beam Deflection'}
          </h3>
          <p
            data-testid="beam-envelope-spec-label"
            className="font-mono text-[11px] text-[var(--text-secondary)] mt-0.5 truncate"
          >
            {beam.label} · {spanMm} mm span · {result.steelGrade} · SF {result.safetyFactor.toFixed(2)}×
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
          <BeamFormulaTooltip
            beam={beam}
            spanMm={spanMm}
            loadKg={loadKg}
            result={result}
            stress={stress}
            language={language}
          />
        </div>
      </div>

      {/* Live Key Structural Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div
          data-testid="swl-metric-deflection"
          className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 ${springBase} mm-swl-delay-3`}
        >
          <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Max Deflection</div>
          <div className="font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {result.beamDeflectionMm}{' '}
            <span className="text-[10px] font-normal text-[var(--text-secondary)]">
              / {result.beamDeflectionLimitMm} mm
            </span>
          </div>
        </div>
        <div
          data-testid="swl-metric-moment"
          className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 ${springBase} mm-swl-delay-4`}
        >
          <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Peak Moment</div>
          <div className="font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {stress.maxMomentKnM}{' '}
            <span className="text-[10px] font-normal text-[var(--text-secondary)]">kN·m</span>
          </div>
        </div>
        <div
          data-testid="swl-metric-stress"
          className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 ${springBase} mm-swl-delay-5`}
        >
          <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Bending Stress</div>
          <div className="font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {stress.bendingStressMpa}{' '}
            <span className="text-[10px] font-normal text-[var(--text-secondary)]">
              / {stress.allowableStressMpa} MPa
            </span>
          </div>
        </div>
        <div
          data-testid="swl-metric-governing"
          className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3 py-2 ${springBase} mm-swl-delay-6`}
        >
          <div className="text-[10px] font-mono text-[var(--text-secondary)] uppercase">Governing Check</div>
          <div className="font-mono font-bold text-[11px] mt-1 truncate" style={{ color: beamColor }}>
            {stress.governingMode === 'DEFLECTION' ? 'L/200 Deflection' : 'Bending Strength'}
          </div>
        </div>
      </div>

      {/* Dual-Theme Exact Euler-Bernoulli Deflection Schematic */}
      <div className="flex-1 flex flex-col justify-center space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="font-mono font-semibold text-[var(--text-primary)]">
            Euler–Bernoulli Elastic Curve &amp; Bending Moment
          </span>
          <span className="font-mono text-[10px] tabular-nums sm:text-right">
            {hoveredBeamPt
              ? `x=${hoveredBeamPt.xMm} mm · δ=${hoveredBeamPt.deflectionMm} mm · M=${hoveredBeamPt.momentKnM} kN·m · V=${hoveredBeamPt.shearKn} kN`
              : `Ixx = ${beam.ixxPairCm4} cm⁴ · Wxx = ${beam.wxxPairCm3} cm³ · ${isBn ? 'মাউস নিয়ে মান দেখুন' : 'Hover span to inspect'}`}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${dW} ${dH}`}
          className="w-full h-auto rounded-lg mm-beam-canvas select-none touch-none"
          role="img"
          aria-label={`Euler-Bernoulli deflection curve showing ${result.beamDeflectionMm} mm mid-span sag against ${result.beamDeflectionLimitMm} mm L/200 limit for ${beam.label} at ${spanMm} mm span`}
          onPointerMove={handleBeamPointer}
          onPointerDown={handleBeamPointer}
          onPointerLeave={() => setHoverBeamRatio(null)}
        >
          {/* Subtle blueprint grid */}
          <g stroke="var(--mm-beam-grid)" strokeWidth="1">
            {[128, 192, 256, 320, 384, 448, 512].map((gx) => (
              <line key={gx} x1={gx} y1="12" x2={gx} y2={dH - 18} />
            ))}
            {[38, 76, 114, 152].map((gy) => (
              <line key={gy} x1="40" y1={gy} x2={dW - 40} y2={gy} />
            ))}
          </g>

          {/* Upright steel columns & base plates */}
          <rect
            x="44"
            y="24"
            width="20"
            height="144"
            rx="2"
            fill="var(--mm-beam-col-fill)"
            stroke="var(--mm-beam-col-stroke)"
            strokeWidth="1.4"
          />
          <rect
            x="576"
            y="24"
            width="20"
            height="144"
            rx="2"
            fill="var(--mm-beam-col-fill)"
            stroke="var(--mm-beam-col-stroke)"
            strokeWidth="1.4"
          />
          <rect x="36" y="166" width="36" height="5" rx="1" fill="var(--mm-beam-base-fill)" />
          <rect x="568" y="166" width="36" height="5" rx="1" fill="var(--mm-beam-base-fill)" />
          {/* End connectors */}
          <rect x="61" y="66" width="7" height="20" rx="1.5" fill="var(--mm-beam-base-fill)" />
          <rect x="572" y="66" width="7" height="20" rx="1.5" fill="var(--mm-beam-base-fill)" />

          {/* Span dimension line */}
          <line x1={xLeft} y1={dH - 18} x2={xRight} y2={dH - 18} stroke="var(--mm-beam-axis)" strokeWidth="1" />
          <line x1={xLeft} y1={dH - 23} x2={xLeft} y2={dH - 13} stroke="var(--mm-beam-axis)" strokeWidth="1" />
          <line x1={xRight} y1={dH - 23} x2={xRight} y2={dH - 13} stroke="var(--mm-beam-axis)" strokeWidth="1" />
          <text
            x="320"
            y={dH - 6}
            textAnchor="middle"
            fill="var(--mm-beam-muted)"
            fontSize="9.5"
            fontFamily="ui-monospace, monospace"
          >
            Clear Span L = {spanMm.toLocaleString('en-US')} mm · Shear Vmax = {stress.maxShearKn} kN
          </text>

          {/* Bending moment parabolic shading */}
          <path
            d={momentAreaD}
            fill="var(--mm-beam-moment-fill)"
            stroke="var(--mm-beam-moment-stroke)"
            strokeWidth="1"
          />

          {/* Unloaded reference datum */}
          <line
            x1={xLeft}
            y1={datumY}
            x2={xRight}
            y2={datumY}
            stroke="var(--mm-beam-datum)"
            strokeDasharray="5 5"
            strokeWidth="1.2"
          />

          {/* Mathematically accurate EN 15512 L/200 deflection limit */}
          <line
            x1={xLeft}
            y1={limitY}
            x2={xRight}
            y2={limitY}
            stroke="var(--mm-beam-limit-line)"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text
            x={xRight - 6}
            y={limitY + 13}
            textAnchor="end"
            fill="var(--mm-beam-limit)"
            fontSize="9.5"
            fontWeight="600"
            fontFamily="ui-monospace, monospace"
          >
            L/200 Limit ({result.beamDeflectionLimitMm} mm)
          </text>

          {/* UDL load arrows scaled by magnitude */}
          {[104, 158, 212, 266, 320, 374, 428, 482, 536].map((ax) => (
            <g key={ax} stroke="var(--mm-beam-arrow)" strokeWidth="1.4" opacity="0.86">
              <line x1={ax} y1={datumY - 12 - arrowLen} x2={ax} y2={datumY - 12} />
              <polyline
                points={`${ax - 3.5},${datumY - 17} ${ax},${datumY - 11.5} ${ax + 3.5},${datumY - 17}`}
                fill="none"
              />
            </g>
          ))}
          <text
            x="320"
            y="18"
            textAnchor="middle"
            fill="var(--mm-beam-ink)"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="ui-monospace, monospace"
          >
            UDL {loadKg.toLocaleString('en-US')} kg / beam pair ({((loadKg * 9.81) / spanMm).toFixed(1)} kN/m)
          </text>

          {/* Exact Euler-Bernoulli deflected curve */}
          <path
            d={deflectionPathD}
            fill="none"
            stroke={beamColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mm-beam-curve-path"
          />

          {/* Mid-span vertical δ callout */}
          <line
            x1="320"
            y1={datumY}
            x2="320"
            y2={datumY + midDropPx}
            stroke="var(--mm-beam-ink)"
            strokeWidth="1"
            strokeDasharray="2 2"
            opacity="0.55"
          />
          <circle
            cx="320"
            cy={datumY + midDropPx}
            r="4"
            fill="var(--mm-beam-badge-bg)"
            stroke={beamColor}
            strokeWidth="2.2"
          />

          {/* Mid-span badge */}
          <g>
            <rect
              x="266"
              y={Math.min(limitY + 20, Math.max(datumY + midDropPx + 8, datumY + 20))}
              width="108"
              height="20"
              rx="10"
              fill="var(--mm-beam-badge-bg)"
              stroke="var(--mm-beam-badge-border)"
              strokeWidth="1"
            />
            <text
              x="320"
              y={Math.min(limitY + 20, Math.max(datumY + midDropPx + 8, datumY + 20)) + 13.5}
              textAnchor="middle"
              fill="var(--mm-beam-ink)"
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              δmax = {result.beamDeflectionMm} mm
            </text>
          </g>

          {/* Interactive Hover Crosshair */}
          {hoverBeamX !== null && hoverBeamY !== null && hoveredBeamPt && (
            <g pointerEvents="none">
              <line
                x1={hoverBeamX}
                y1="24"
                x2={hoverBeamX}
                y2={dH - 22}
                stroke="var(--mm-beam-crosshair)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={hoverBeamX}
                cy={hoverBeamY}
                r="4.5"
                fill={beamColor}
                stroke="var(--mm-beam-badge-bg)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
