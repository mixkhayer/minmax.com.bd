import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Weight,
} from 'lucide-react';
import { Language } from '../../core/types';
import {
  BEAM_PROFILES,
  STEEL_GRADES,
  SWL_PRESETS,
  SteelGradeId,
  SwlCalculatorInput,
  SwlStatus,
  UPRIGHT_PROFILES,
  calculateSafeWorkingLoad,
} from '../../core/safeWorkingLoad';
import { LiveBeamEnvelopePanel } from './LiveBeamEnvelopePanel';

interface SafeWorkingLoadCalculatorProps {
  language?: Language;
  embedded?: boolean;
  onNavigate?: (path: string) => void;
}

const STATUS_STYLES: Record<SwlStatus, { badge: string; bar: string; label: string; icon: React.ReactNode }> = {
  PASS: {
    badge: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    bar: '#10b981',
    label: 'SAFE / PASS',
    icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  WARNING: {
    badge: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    bar: '#f59e0b',
    label: 'NEAR LIMIT',
    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  OVERLOAD: {
    badge: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    bar: '#ef4444',
    label: 'OVERLOAD',
    icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
};

export const SafeWorkingLoadCalculator: React.FC<SafeWorkingLoadCalculatorProps> = ({
  language = 'en',
  embedded = false,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const [input, setInput] = useState<SwlCalculatorInput>(SWL_PRESETS[0].input);
  const [activePresetId, setActivePresetId] = useState<string>(SWL_PRESETS[0].id);
  const [metricsVisible, setMetricsVisible] = useState<boolean>(
    () => !embedded || typeof IntersectionObserver === 'undefined'
  );
  const metricsAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (metricsVisible || typeof IntersectionObserver === 'undefined') return;
    const node = metricsAnchorRef.current;
    if (!node) {
      setMetricsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMetricsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [metricsVisible]);

  const springBase = metricsVisible ? 'mm-swl-spring-in' : 'mm-swl-spring-pending';
  const result = useMemo(() => calculateSafeWorkingLoad(input), [input]);

  const updateField = <K extends keyof SwlCalculatorInput>(key: K, value: SwlCalculatorInput[K]) => {
    setActivePresetId('custom');
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (presetId: string) => {
    const preset = SWL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setInput(preset.input);
  };

  const recommendedUpright = result.recommendedUprightId
    ? UPRIGHT_PROFILES.find((p) => p.id === result.recommendedUprightId) || null
    : null;
  const recommendedBeam = result.recommendedBeamId
    ? BEAM_PROFILES.find((b) => b.id === result.recommendedBeamId) || null
    : null;

  const overallStyle = STATUS_STYLES[result.overallStatus];
  const uprightStyle = STATUS_STYLES[result.uprightStatus];
  const beamStyle = STATUS_STYLES[result.beamStatus];

  const outerClass = embedded
    ? 'border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] py-14 scroll-mt-20'
    : 'py-8 scroll-mt-20';
  const innerClass = 'max-w-7xl mx-auto px-4 sm:px-6 space-y-6';

  return (
    <section
      id={embedded ? 'home-swl-calculator' : 'swl-calculator'}
      data-testid="swl-calculator-section"
      className={outerClass}
    >
      <div className={innerClass}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--brand-interactive)]">
              <Weight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'EN 15512 প্রাথমিক কাঠামোগত যাচাই' : 'Engineering Tool · EN 15512 Preliminary Check'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold mt-1 text-[var(--text-primary)]">
              {isBn
                ? 'সেফ ওয়ার্কিং লোড (SWL) ক্যালকুলেটর'
                : 'Pallet Rack Upright & Beam SWL Calculator'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
              {isBn
                ? 'আপরাইট ফ্রেম এবং বক্স বিমের নিরাপদ বহনক্ষমতা, বেন্ডিং ও ডিফ্লেকশন (L/200) তাৎক্ষণিকভাবে যাচাই করুন।'
                : 'Check safe working load capacity, frame buckling factor, and beam deflection (L/200) for pallet rack uprights and box beams.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="swl-overall-status"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-mono font-bold mm-approval-badge-hover ${
                result.overallStatus === 'PASS'
                  ? 'mm-approval-badge-emerald'
                  : result.overallStatus === 'WARNING'
                  ? 'mm-approval-badge-amber'
                  : 'mm-approval-badge-rose'
              } ${overallStyle.badge}`}
            >
              {overallStyle.icon}
              <span>{overallStyle.label}</span>
            </span>
            <button
              type="button"
              onClick={() => applyPreset(SWL_PRESETS[0].id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold hover:bg-[var(--surface-elevated)] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'রিসেট' : 'Reset'}</span>
            </button>
          </div>
        </div>

        {/* Presets Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono text-[var(--text-secondary)] mr-1">
            {isBn ? 'কুইক প্রিসেট:' : 'Quick presets:'}
          </span>
          {SWL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`swl-preset-${preset.id}`}
              onClick={() => applyPreset(preset.id)}
              className={`px-3 py-1.5 rounded-md border font-semibold transition-colors cursor-pointer ${
                activePresetId === preset.id
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-interactive)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Main Split Layout — Left & Right Top/Bottom Aligned */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Controls Column */}
          <div className="lg:col-span-5 h-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 flex flex-col justify-between gap-5 text-xs">
            {/* Upright Inputs */}
            <div className="space-y-3">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--brand-interactive)] border-b border-[var(--border-subtle)] pb-1.5">
                {isBn ? '০১. আপরাইট ফ্রেম প্যারামিটার' : '01. Upright Frame Parameters'}
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">Upright Section Profile</span>
                <select
                  data-testid="swl-upright-select"
                  value={input.uprightProfileId}
                  onChange={(e) => updateField('uprightProfileId', e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] font-mono"
                >
                  {UPRIGHT_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} · ({p.unitWeightKgPerM.toFixed(2)} kg/m)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Beam Pitch (mm)</span>
                    <span className="font-mono font-bold tabular-nums">{input.beamPitchMm}</span>
                  </div>
                  <input
                    type="range"
                    data-testid="swl-pitch-range"
                    min={1000}
                    max={3000}
                    step={50}
                    value={input.beamPitchMm}
                    onChange={(e) => updateField('beamPitchMm', Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Frame Height (mm)</span>
                    <span className="font-mono font-bold tabular-nums">{input.uprightHeightMm}</span>
                  </div>
                  <input
                    type="range"
                    data-testid="swl-height-range"
                    min={2500}
                    max={12000}
                    step={100}
                    value={input.uprightHeightMm}
                    onChange={(e) => updateField('uprightHeightMm', Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Active Loaded Beam Levels</span>
                  <span className="font-mono font-bold tabular-nums">{input.activeLevels} levels</span>
                </div>
                <input
                  type="range"
                  data-testid="swl-levels-range"
                  min={1}
                  max={8}
                  step={1}
                  value={input.activeLevels}
                  onChange={(e) => updateField('activeLevels', Number(e.target.value))}
                  className="w-full accent-[var(--brand-primary)]"
                />
              </label>
            </div>

            {/* Beam Inputs */}
            <div className="space-y-3">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--brand-interactive)] border-b border-[var(--border-subtle)] pb-1.5">
                {isBn ? '০২. বক্স বিম ও লোড প্যারামিটার' : '02. Box Beam & Load Parameters'}
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">Box Beam Pair Profile</span>
                <select
                  data-testid="swl-beam-select"
                  value={input.beamProfileId}
                  onChange={(e) => updateField('beamProfileId', e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] font-mono"
                >
                  {BEAM_PROFILES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} · (Ixx {b.ixxPairCm4} cm⁴)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Clear Span (mm)</span>
                    <span className="font-mono font-bold tabular-nums">{input.beamSpanMm}</span>
                  </div>
                  <input
                    type="range"
                    data-testid="swl-span-range"
                    min={1200}
                    max={3600}
                    step={50}
                    value={input.beamSpanMm}
                    onChange={(e) => updateField('beamSpanMm', Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Load / Level (kg)</span>
                    <span className="font-mono font-bold tabular-nums">{input.loadPerLevelKg.toLocaleString('en-US')}</span>
                  </div>
                  <input
                    type="range"
                    data-testid="swl-load-range"
                    min={300}
                    max={4500}
                    step={50}
                    value={input.loadPerLevelKg}
                    onChange={(e) => updateField('loadPerLevelKg', Number(e.target.value))}
                    className="w-full accent-[var(--brand-primary)]"
                  />
                </label>
              </div>
            </div>

            {/* Material & Safety Factor */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[var(--border-subtle)]">
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-secondary)]">Steel Grade</span>
                <select
                  data-testid="swl-grade-select"
                  value={input.steelGrade}
                  onChange={(e) => updateField('steelGrade', e.target.value as SteelGradeId)}
                  className="w-full px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] font-mono"
                >
                  {(Object.keys(STEEL_GRADES) as SteelGradeId[]).map((grade) => (
                    <option key={grade} value={grade}>
                      {STEEL_GRADES[grade].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-secondary)]">Safety Factor</span>
                <select
                  data-testid="swl-sf-select"
                  value={input.safetyFactor}
                  onChange={(e) => updateField('safetyFactor', Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)] font-mono"
                >
                  <option value={1.5}>1.50× (Standard)</option>
                  <option value={1.65}>1.65× (EN 15512 Ref)</option>
                  <option value={1.8}>1.80× (Seismic Margin)</option>
                  <option value={2.0}>2.00× (Heavy Impact)</option>
                </select>
              </label>
            </div>
          </div>

          {/* Results & Live Structural Visualization Column */}
          <div ref={metricsAnchorRef} className="lg:col-span-7 flex flex-col gap-4 h-full">
            {/* Two KPI Result Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Upright SWL Card */}
              <div
                data-testid="swl-upright-card"
                className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 ${springBase} mm-swl-delay-0`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                      UPRIGHT FRAME SWL
                    </div>
                    <div
                      data-testid="swl-upright-capacity"
                      className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5"
                    >
                      {result.uprightSwlKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold shrink-0 ${uprightStyle.badge}`}
                  >
                    {uprightStyle.label}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Applied Load (incl. dead weight)</span>
                    <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                      {result.uprightRequiredLoadKg.toLocaleString('en-US')} kg
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, result.uprightUtilizationPct)}%`,
                        backgroundColor: uprightStyle.bar,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                    <span>Utilization: <strong className="text-[var(--text-primary)]">{result.uprightUtilizationPct}%</strong></span>
                    <span>Slenderness: {result.uprightSlendernessFactor}×</span>
                  </div>
                </div>

                {recommendedUpright && (
                  <button
                    type="button"
                    data-testid="swl-apply-upright-rec"
                    onClick={() => updateField('uprightProfileId', recommendedUpright.id)}
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upgrade to {recommendedUpright.label}</span>
                  </button>
                )}
              </div>

              {/* Beam Pair SWL Card */}
              <div
                data-testid="swl-beam-card"
                className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3 ${springBase} mm-swl-delay-1`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                      BEAM PAIR SWL (UDL)
                    </div>
                    <div
                      data-testid="swl-beam-capacity"
                      className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5"
                    >
                      {result.beamSwlKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold shrink-0 ${beamStyle.badge}`}
                  >
                    {beamStyle.label}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[var(--text-secondary)]">
                    <span>Mid-Span Deflection / L/200</span>
                    <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                      {result.beamDeflectionMm} / {result.beamDeflectionLimitMm} mm
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, result.beamUtilizationPct)}%`,
                        backgroundColor: beamStyle.bar,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                    <span>Utilization: <strong className="text-[var(--text-primary)]">{result.beamUtilizationPct}%</strong></span>
                    <span>Strength Cap: {result.beamStrengthSwlKg.toLocaleString('en-US')} kg</span>
                  </div>
                </div>

                {recommendedBeam && (
                  <button
                    type="button"
                    data-testid="swl-apply-beam-rec"
                    onClick={() => updateField('beamProfileId', recommendedBeam.id)}
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-tint)] text-[var(--brand-interactive)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upgrade to {recommendedBeam.label}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Dual-Theme Beam Deflection Schematic */}
            <LiveBeamEnvelopePanel
              beam={result.beamProfile}
              spanMm={input.beamSpanMm}
              loadKg={input.loadPerLevelKg}
              result={result}
              language={language}
              animateIn={metricsVisible}
            />
          </div>
        </div>

        {/* Full-Width Engineering Notes & Sign-Off */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[var(--text-secondary)]">
            {result.notes.map((note, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                <span>{note}</span>
              </li>
            ))}
          </ul>

          {onNavigate && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                Need certified structural calculations &amp; anchor bolting specs?
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="inline-flex items-center gap-1 font-semibold text-[var(--brand-interactive)] hover:underline cursor-pointer"
              >
                <span>Request Engineer Sign-Off</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
