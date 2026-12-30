import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileDown,
  Loader2,
  Printer,
  QrCode,
  Ruler,
  SearchCheck,
  Send,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  CurrencyCode,
  DimensionUnit,
  Language,
  PublicSitePayload,
  QuoteStage,
  WeightUnit,
} from '../../core/types';
import {
  ForkliftType,
  RackFamilyOption,
  calculateRackConfiguration,
  calculateWarehouseLayoutAndRoi,
} from '../../core/rackEngineering';
import { formatDateDDMMYYYY, formatLength, formatMass, formatMoneyLocalized } from '../../core/locale';
import { storageService } from '../../services/storageService';
import { RackConfigPrintSheet } from './RackConfigPrintSheet';
import { ConfiguratorQrModal } from './ConfiguratorQrModal';
import { downloadRackSpecPdf } from '../../lib/rackSpecPdfExport';

interface ToolsCommonProps {
  siteData: PublicSitePayload;
  language: Language;
  currency: CurrencyCode;
  dimUnit: DimensionUnit;
  weightUnit: WeightUnit;
  onNavigate: (path: string) => void;
  onChangeCurrency?: (c: CurrencyCode) => void;
  onToggleUnits?: () => void;
  embedded?: boolean;
}

export const PublicConfigurator: React.FC<ToolsCommonProps> = ({
  siteData,
  currency,
  language,
  dimUnit,
  weightUnit,
  onNavigate,
  onChangeCurrency,
  onToggleUnits,
  embedded = false,
}) => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [family, setFamily] = useState<RackFamilyOption>(
    (params.get('family') as RackFamilyOption) || 'selective-pallet'
  );
  const [bays, setBays] = useState<number>(Number(params.get('bays')) || 4);
  const [levels, setLevels] = useState<number>(Number(params.get('levels')) || 4);
  const [bayWidthMm, setBayWidthMm] = useState<number>(Number(params.get('bw')) || 2700);
  const [depthMm, setDepthMm] = useState<number>(Number(params.get('depth')) || 1100);
  const [uprightHeightMm, setUprightHeightMm] = useState<number>(Number(params.get('h')) || 6000);
  const [loadPerLevelKg, setLoadPerLevelKg] = useState<number>(Number(params.get('load')) || 2000);
  const [customNotes, setCustomNotes] = useState<string>(() => params.get('notes') || '');
  const [activeCertTooltip, setActiveCertTooltip] = useState<string | null>(null);
  const [tolerancesOpen, setTolerancesOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [visitedSteps, setVisitedSteps] = useState<Record<number, boolean>>({ 1: true });
  const [pdfStatus, setPdfStatus] = useState<'idle' | 'generating' | 'done' | 'error'>('idle');
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [configVisible, setConfigVisible] = useState<boolean>(
    () => !embedded || typeof IntersectionObserver === 'undefined'
  );
  const sectionRef = useRef<HTMLElement>(null);
  const step1Ref = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const step3Ref = useRef<HTMLDivElement>(null);
  const step4Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (configVisible || typeof IntersectionObserver === 'undefined') return;
    const node = sectionRef.current;
    if (!node) {
      setConfigVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setConfigVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [configVisible]);

  const springBase = configVisible ? 'mm-swl-spring-in' : 'mm-swl-spring-pending';

  function activateStep(step: 1 | 2 | 3 | 4, scroll = false) {
    setActiveStep(step);
    setVisitedSteps((prev) => (prev[step] ? prev : { ...prev, [step]: true }));
    if (scroll) {
      const targetRef =
        step === 1 ? step1Ref : step === 2 ? step2Ref : step === 3 ? step3Ref : step4Ref;
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  const [leadForm, setLeadForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    country: 'Bangladesh',
    consentGiven: false,
    website_hp: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedLead, setSubmittedLead] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);

  const output = useMemo(
    () =>
      calculateRackConfiguration({
        family,
        bays,
        levels,
        bayWidthMm,
        depthMm,
        uprightHeightMm,
        loadPerLevelKg,
      }),
    [family, bays, levels, bayWidthMm, depthMm, uprightHeightMm, loadPerLevelKg]
  );

  const shareUrl = useMemo(() => {
    const q = new URLSearchParams({
      family,
      bays: String(bays),
      levels: String(levels),
      bw: String(bayWidthMm),
      depth: String(depthMm),
      h: String(uprightHeightMm),
      load: String(loadPerLevelKg),
    }).toString();
    return `${window.location.origin}/configurator?${q}`;
  }, [family, bays, levels, bayWidthMm, depthMm, uprightHeightMm, loadPerLevelKg]);

  const engineeringSpecs = useMemo(() => {
    const familyCodeMap: Record<RackFamilyOption, string> = {
      'selective-pallet': 'SEL',
      'double-deep-pallet': 'DDP',
      'drive-in-pallet': 'DIN',
      'longspan-shelving': 'LGS',
      'mezzanine-platform': 'MZN',
    };
    const specNo = `MM-${familyCodeMap[family]}-${bayWidthMm}x${depthMm}-H${Math.round(uprightHeightMm / 100)}-L${loadPerLevelKg}`;
    const isHeavy = loadPerLevelKg >= 2500;
    const steelGrade = isHeavy ? 'S275JR / EN 10025' : 'S235JR / SS400';
    const yieldMpa = isHeavy ? 275 : 235;
    const tensileMpa = isHeavy ? '410–560 MPa' : '360–510 MPa';
    const elongationPct = isHeavy ? '≥ 23%' : '≥ 26%';
    const gaugeTolerance = isHeavy ? '±0.10 mm (2.0–2.5 mm)' : '±0.08 mm (1.5–2.0 mm)';
    const deflectionMm = (bayWidthMm / 200).toFixed(1);
    const swayMm = (uprightHeightMm / 200).toFixed(1);
    const proofLoadKg = Math.round(loadPerLevelKg * 1.25);
    const vonMisesUtilPct = isHeavy ? '≤ 82%' : '≤ 78%';
    const specItems = [
      { sku: `MM-UPR-${depthMm}x${uprightHeightMm}`, name: 'Upright Frame Assembly', qty: output.bom.uprightFrames, unit: 'pcs' },
      { sku: `MM-BM-${bayWidthMm}-L${loadPerLevelKg}`, name: 'Box Beam Pair (Welded Connector)', qty: output.bom.pairOfBeams, unit: 'pairs' },
      { sku: 'MM-PIN-SLK04', name: 'Safety Lock Pins', qty: output.bom.safetyLockPins, unit: 'pcs' },
      { sku: 'MM-ANC-M12', name: 'M12 Wedge Anchor Bolt (Gr 8.8)', qty: output.bom.anchorBolts, unit: 'pcs' },
      ...(output.bom.rowSpacers > 0
        ? [{ sku: `MM-SPC-${depthMm}`, name: 'Back-to-Back Row Spacer', qty: output.bom.rowSpacers, unit: 'pcs' }]
        : []),
      ...(output.bom.deckingPanels > 0
        ? [{ sku: `MM-DK-${bayWidthMm}x${depthMm}`, name: 'GI Steel / Wire Mesh Deck Panel', qty: output.bom.deckingPanels, unit: 'pcs' }]
        : []),
    ];
    return {
      specNo,
      steelGrade,
      yieldMpa,
      tensileMpa,
      elongationPct,
      gaugeTolerance,
      deflectionMm,
      swayMm,
      proofLoadKg,
      vonMisesUtilPct,
      specItems,
    };
  }, [family, bayWidthMm, depthMm, uprightHeightMm, loadPerLevelKg, output.bom]);

  const vendorRfqPath = useMemo(() => {
    const familyLabelMap: Record<RackFamilyOption, string> = {
      'selective-pallet': 'Selective Heavy Duty Pallet Rack',
      'double-deep-pallet': 'Double-Deep Pallet Rack',
      'drive-in-pallet': 'Drive-In High-Density Pallet Rack',
      'longspan-shelving': 'Longspan Carton Shelving',
      'mezzanine-platform': 'Multi-Tier Mezzanine System',
    };
    const q = new URLSearchParams({
      src: 'configurator',
      specNo: engineeringSpecs.specNo,
      family,
      familyLabel: familyLabelMap[family],
      bays: String(bays),
      levels: String(levels),
      bw: String(bayWidthMm),
      depth: String(depthMm),
      h: String(uprightHeightMm),
      load: String(loadPerLevelKg),
      totalLoadKg: String(output.totalLoadCapacityKg),
      steelKg: String(output.estimatedSteelWeightKg),
      frames: String(output.bom.uprightFrames),
      beams: String(output.bom.pairOfBeams),
      safetyPins: String(output.bom.safetyLockPins),
      anchors: String(output.bom.anchorBolts),
      rowSpacers: String(output.bom.rowSpacers),
      deckingPanels: String(output.bom.deckingPanels),
      steelGrade: engineeringSpecs.steelGrade,
      yieldMpa: String(engineeringSpecs.yieldMpa),
      tensileMpa: engineeringSpecs.tensileMpa,
      deflectionMm: engineeringSpecs.deflectionMm,
      swayMm: engineeringSpecs.swayMm,
      proofLoadKg: String(engineeringSpecs.proofLoadKg),
      specItems: JSON.stringify(engineeringSpecs.specItems),
      ...(customNotes.trim() ? { notes: customNotes.trim() } : {}),
    });
    return `/vendor-rfq?${q.toString()}`;
  }, [
    engineeringSpecs,
    family,
    bays,
    levels,
    bayWidthMm,
    depthMm,
    uprightHeightMm,
    loadPerLevelKg,
    output.totalLoadCapacityKg,
    output.estimatedSteelWeightKg,
    output.bom.uprightFrames,
    output.bom.pairOfBeams,
    output.bom.safetyLockPins,
    output.bom.anchorBolts,
    output.bom.rowSpacers,
    output.bom.deckingPanels,
    customNotes,
  ]);

  function copyShareUrl() {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  function handlePrintSummary() {
    document.body.setAttribute('data-print-target', 'configurator-summary');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.removeAttribute('data-print-target');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 15000);
  }

  async function handleDownloadPdfSpec() {
    setPdfStatus('generating');
    setPdfError(null);
    try {
      await downloadRackSpecPdf({
        company: siteData.companyProfile,
        family,
        bays,
        levels,
        bayWidthMm,
        depthMm,
        uprightHeightMm,
        loadPerLevelKg,
        output,
        currency,
        dimUnit,
        weightUnit,
        shareUrl,
        customNotes: customNotes.trim() || undefined,
      });
      setPdfStatus('done');
      setTimeout(() => setPdfStatus('idle'), 3000);
    } catch (err) {
      setPdfError((err as Error)?.message || 'Could not generate PDF specification.');
      setPdfStatus('error');
    }
  }

  async function handleSubmitConfigLead(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setLeadError(null);
    try {
      const summary = `${family} | ${bays} bays × ${levels} levels | ${bayWidthMm}x${depthMm}x${uprightHeightMm}mm @ ${loadPerLevelKg}kg/lvl | Est. ${output.estimatedSteelWeightKg}kg steel`;
      const res = await storageService.submitPublicLead({
        source: 'configurator',
        name: leadForm.name,
        companyName: leadForm.companyName,
        email: leadForm.email,
        phone: leadForm.phone,
        country: leadForm.country,
        productInterest: family,
        estimatedValueBdt: Math.round((output.estimatedPriceMinBdt + output.estimatedPriceMaxBdt) / 2),
        configSummary: summary,
        notes: customNotes.trim()
          ? `Submitted from Interactive Rack Configurator | Client Engineering Notes: ${customNotes.trim()}`
          : 'Submitted directly from Interactive Rack Configurator',
        consentGiven: leadForm.consentGiven,
        website_hp: leadForm.website_hp,
      });
      setSubmittedLead(res.leadNumber);
    } catch (err) {
      setLeadError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const visibleBays = Math.min(6, bays);
  const svgWidth = 580;
  const svgHeight = 250;
  const bayPx = Math.floor(460 / visibleBays);
  const marginX = 60;
  const baseLineY = 210;
  const topY = 38;
  const levelStep = Math.floor((baseLineY - topY) / levels);

  const outerClass = embedded
    ? 'border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/40 py-14 scroll-mt-20'
    : 'scroll-mt-20';
  const innerClass = embedded
    ? 'max-w-7xl mx-auto px-4 sm:px-6 space-y-8'
    : 'max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8';

  return (
    <section
      ref={sectionRef}
      id={embedded ? 'home-rack-configurator' : undefined}
      data-testid="rack-configurator-section"
      className={outerClass}
    >
      <div className={innerClass}>
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
              <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Engineering Tool · Live BOM &amp; Sizing</span>
            </div>
            {embedded ? (
              <h2 className="text-2xl sm:text-3xl font-display font-bold mt-1 text-balance">
                {language === 'en' ? 'Interactive Rack Configurator' : 'ইন্টারেক্টিভ র‍্যাক কনফিগারেটর'}
              </h2>
            ) : (
              <h1 className="text-2xl sm:text-3xl font-display font-bold mt-1 text-balance">
                {language === 'en' ? 'Interactive Rack Configurator' : 'ইন্টারেক্টিভ র‍্যাক কনফিগারেটর'}
              </h1>
            )}
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
              Configure bay span, levels, height, and pallet load. Outputs are preliminary sizing estimates pending Gazipur Engineering check.
            </p>
          </div>
        <div className="flex flex-wrap items-center xl:justify-end gap-2 min-w-0">
          {onChangeCurrency && (
            <select
              aria-label="Configurator currency"
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="px-2.5 py-2 text-xs font-mono rounded border border-zinc-300 dark:border-zinc-700 bg-[var(--surface-card)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="BDT">BDT (৳)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="AED">AED (د.إ)</option>
            </select>
          )}
          {onToggleUnits && (
            <button
              type="button"
              onClick={onToggleUnits}
              title="Switch engineering units (mm/kg vs in/lb)"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <Ruler className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
              <span>{dimUnit}/{weightUnit}</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{copiedLink ? 'Share Link Copied' : 'Copy Share Link'}</span>
          </button>
          <button
            type="button"
            data-testid="configurator-print-btn"
            onClick={handlePrintSummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Print Summary</span>
          </button>
          <button
            type="button"
            data-testid="configurator-pdf-btn"
            disabled={pdfStatus === 'generating'}
            onClick={handleDownloadPdfSpec}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-70"
          >
            {pdfStatus === 'generating' ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : pdfStatus === 'done' ? (
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <FileDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {pdfStatus === 'generating'
                ? language === 'bn' ? 'PDF তৈরি হচ্ছে...' : 'Generating PDF...'
                : pdfStatus === 'done'
                ? language === 'bn' ? 'PDF ডাউনলোড হয়েছে' : 'PDF Downloaded'
                : language === 'bn' ? 'PDF স্পেক ডাউনলোড' : 'Download PDF Spec'}
            </span>
          </button>
        </div>
      </div>

      {pdfError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          {pdfError}
        </div>
      )}

      {/* Interactive 4-Step Engineering Workflow Indicator */}
      <nav
        aria-label="Rack configurator steps"
        data-testid="configurator-step-rail"
        className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 ${springBase} mm-swl-delay-0`}
      >
        {(
          [
            {
              step: 1 as const,
              num: '01',
              title: language === 'bn' ? 'কাঠামো প্যারামিটার' : 'Parameters',
              meta: `${bays}B × ${levels}L · ${loadPerLevelKg} kg`,
              done: Boolean(visitedSteps[1]),
            },
            {
              step: 2 as const,
              num: '02',
              title: language === 'bn' ? 'ফ্রন্ট এলিভেশন' : 'Elevation',
              meta: `${formatLength(output.totalLengthMm, dimUnit)} run`,
              done: Boolean(visitedSteps[2]),
            },
            {
              step: 3 as const,
              num: '03',
              title: language === 'bn' ? 'অটোমেটেড বিওএম' : 'BOM Schedule',
              meta: `${output.bom.uprightFrames} frames · ${output.bom.pairOfBeams} prs`,
              done: Boolean(visitedSteps[3]),
            },
            {
              step: 4 as const,
              num: '04',
              title: language === 'bn' ? 'ইঞ্জিনিয়ারিং কোটেশন' : 'Formal Quote',
              meta: submittedLead ? `Ref: ${submittedLead}` : language === 'bn' ? 'CRM-এ পাঠান' : 'Submit to CRM',
              done: Boolean(submittedLead),
            },
          ]
        ).map((item) => {
          const isActive = activeStep === item.step;
          return (
            <button
              key={item.step}
              type="button"
              data-testid={`configurator-step-${item.step}`}
              data-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => activateStep(item.step, true)}
              className={`mm-cfg-step flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left cursor-pointer ${
                isActive
                  ? 'mm-cfg-step-active text-[var(--brand-interactive)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-interactive)]/60'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-mono text-[10px] font-bold shrink-0 border ${
                  item.done && item.step === 4
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : isActive
                    ? 'border-[var(--brand-interactive)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                {item.done && item.step === 4 ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  item.num
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold truncate text-[var(--text-primary)]">
                  {item.title}
                </span>
                <span className="block text-[10px] font-mono tabular-nums truncate text-[var(--text-secondary)]">
                  {item.meta}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Controls */}
        <div
          ref={step1Ref}
          data-testid="configurator-panel-1"
          onFocusCapture={() => activateStep(1)}
          onMouseEnter={() => {
            if (activeStep !== 4) setVisitedSteps((p) => (p[1] ? p : { ...p, 1: true }));
          }}
          className={`lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 ${springBase} mm-swl-delay-1 ${
            activeStep === 1 ? 'mm-cfg-card-active' : ''
          }`}
        >
          <h2 className="text-sm font-display font-bold flex items-center justify-between gap-2">
            <span>1. Structural Parameters</span>
            <span className="font-mono text-[10px] text-[var(--brand-interactive)]">
              {activeStep === 1 ? 'Active' : 'Step 01'}
            </span>
          </h2>

          <div
            data-active={activeStep === 1 ? 'true' : 'false'}
            className="mm-cfg-option-row rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-2.5 text-xs space-y-1.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label
                htmlFor="cfg-rack-family"
                className="font-medium text-zinc-600 dark:text-zinc-300"
              >
                Rack Family
              </label>
              <div className="flex flex-wrap items-center sm:justify-end gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="cfg-row-rfq-btn"
                  onClick={() => {
                    activateStep(1);
                    onNavigate(vendorRfqPath);
                  }}
                  title={
                    language === 'bn'
                      ? `স্পেক নং (${engineeringSpecs.specNo}) ও পরিমাণ সরাসরি ভেন্ডর RFQ পোর্টালে সংযুক্ত করুন`
                      : `One-click attach spec # (${engineeringSpecs.specNo}) and BOM quantities straight into the Vendor RFQ portal`
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-0.5 rounded border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-[11px] sm:text-[10.5px] font-mono font-semibold text-sky-700 dark:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{language === 'bn' ? 'RFQ-তে সংযুক্ত' : 'Attach to RFQ'}</span>
                </button>
                <button
                  type="button"
                  data-testid="cfg-row-qr-btn"
                  onClick={() => {
                    activateStep(1);
                    setQrModalOpen(true);
                  }}
                  title={
                    language === 'bn'
                      ? 'ফ্যাক্টরি ফ্লোর স্ক্যানের জন্য স্ট্রাকচার্ড QR কোড জেনারেট করুন'
                      : 'Generate scannable factory floor QR spec label'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] sm:text-[10.5px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{language === 'bn' ? 'ফ্যাক্টরি QR' : 'Factory QR'}</span>
                </button>
                <button
                  type="button"
                  data-testid="cfg-row-pdf-btn"
                  disabled={pdfStatus === 'generating'}
                  onClick={() => {
                    activateStep(1);
                    handleDownloadPdfSpec();
                  }}
                  title={
                    language === 'bn'
                      ? 'এই কনফিগারেশনের PDF স্পেক ডাউনলোড করুন'
                      : 'Download PDF specification for this rack configuration'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-2 sm:py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-interactive)] hover:bg-[var(--brand-tint)] text-[11px] sm:text-[10.5px] font-mono font-semibold text-[var(--brand-interactive)] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-65"
                >
                  {pdfStatus === 'generating' ? (
                    <Loader2 className="w-3 h-3 shrink-0 animate-spin" aria-hidden="true" />
                  ) : pdfStatus === 'done' ? (
                    <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <FileDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {pdfStatus === 'generating'
                      ? 'PDF...'
                      : pdfStatus === 'done'
                      ? 'Saved'
                      : 'PDF Spec'}
                  </span>
                </button>
              </div>
            </div>
            <select
              id="cfg-rack-family"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value as RackFamilyOption);
                activateStep(1);
              }}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            >
              <option value="selective-pallet">Selective Heavy Duty Pallet Rack</option>
              <option value="double-deep-pallet">Double-Deep Pallet Rack</option>
              <option value="drive-in-pallet">Drive-In High-Density Pallet Rack</option>
              <option value="longspan-shelving">Longspan Carton Shelving</option>
              <option value="mezzanine-platform">Multi-Tier Mezzanine System</option>
            </select>

            {/* Engineering Certification Badges with Detail Tooltips */}
            <div
              data-testid="cfg-row-cert-badges"
              className="flex flex-wrap items-center gap-1.5 pt-1 relative"
              onMouseLeave={() => setActiveCertTooltip(null)}
            >
              {(
                [
                  {
                    id: 'iso-9001',
                    label: 'ISO 9001',
                    tone: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                    title: 'ISO 9001:2015 Quality Management',
                    detailEn: 'Documented QC checks covering steel coil traceability, robotic weld penetration, and 60–80 µm powder coating DFT.',
                    detailBn: 'স্টিল কয়েল ট্রেসিবিলিটি, রোবোটিক ওয়েল্ডিং এবং ৬০–৮০ মাইক্রন পাউডার কোটিং মান নিয়ন্ত্রণ নিশ্চিত।',
                  },
                  {
                    id: 'ce-mark',
                    label: 'CE',
                    tone: 'border-[var(--brand-interactive)]/35 bg-[var(--brand-tint)] text-[var(--brand-interactive)]',
                    title: 'CE Structural Conformity',
                    detailEn: 'Industrial steel racking designed with EN 15512 / FEM 10.2.02 principles for safe warehouse load handling.',
                    detailBn: 'নিরাপদ ওয়্যারহাউস লোড হ্যান্ডলিংয়ের জন্য EN 15512 / FEM 10.2.02 নীতিমালায় নকশাকৃত।',
                  },
                  {
                    id: 'fea-load',
                    label: 'FEA Load Certified',
                    tone: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
                    title: 'FEA Structural & Deflection Verified',
                    detailEn: 'Beam deflection checked to <= L/200 under full UDL with upright buckling factor of safety >= 1.50.',
                    detailBn: 'পূর্ণ লোডে বিম ডিফ্লেকশন L/200 সীমায় এবং আপরাইট সেফটি ফ্যাক্টর >= ১.৫০ যাচাইকৃত।',
                  },
                ] as const
              ).map((cert) => {
                const isOpen = activeCertTooltip === cert.id;
                return (
                  <div key={cert.id} className="relative">
                    <button
                      type="button"
                      data-testid={`cfg-cert-badge-${cert.id}`}
                      aria-expanded={isOpen}
                      aria-describedby={isOpen ? `cfg-cert-tip-${cert.id}` : undefined}
                      onMouseEnter={() => setActiveCertTooltip(cert.id)}
                      onFocus={() => setActiveCertTooltip(cert.id)}
                      onBlur={() => setActiveCertTooltip((curr) => (curr === cert.id ? null : curr))}
                      onClick={() => setActiveCertTooltip((curr) => (curr === cert.id ? null : cert.id))}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setActiveCertTooltip(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold leading-tight whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-interactive)]/50 ${cert.tone}`}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{cert.label}</span>
                    </button>
                    {isOpen && (
                      <div
                        id={`cfg-cert-tip-${cert.id}`}
                        role="tooltip"
                        data-testid={`cfg-cert-tooltip-${cert.id}`}
                        className="absolute left-0 bottom-full mb-1.5 z-40 w-64 max-w-[72vw] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg p-2.5 text-left space-y-1 pointer-events-none"
                      >
                        <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                          {cert.title}
                        </div>
                        <p className="text-[10.5px] leading-snug text-zinc-600 dark:text-zinc-300 font-sans">
                          {language === 'bn' ? cert.detailBn : cert.detailEn}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Inline Editable Custom Engineering Notes */}
            <div className="pt-1.5 border-t border-zinc-200/80 dark:border-zinc-700/70 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cfg-custom-notes"
                  className="text-[10.5px] font-medium text-zinc-600 dark:text-zinc-300"
                >
                  {language === 'bn'
                    ? 'বিশেষ ইঞ্জিনিয়ারিং নোট (ঐচ্ছিক)'
                    : 'Custom Engineering Notes (Optional)'}
                </label>
                <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                  {customNotes.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomNotes('')}
                      className="text-[var(--brand-interactive)] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <span>{customNotes.length}/220</span>
                </div>
              </div>
              <input
                id="cfg-custom-notes"
                data-testid="cfg-custom-notes-input"
                type="text"
                maxLength={220}
                value={customNotes}
                onChange={(e) => {
                  setCustomNotes(e.target.value);
                  activateStep(1);
                }}
                placeholder={
                  language === 'bn'
                    ? 'যেমন: কোল্ড স্টোরেজ -25°C, গ্যালভানাইজড ফিনিশ, M12 অ্যাঙ্কর'
                    : 'e.g. Cold storage -25°C, galvanized finish, M12 anchors'
                }
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] text-[var(--text-primary)] placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
              />
            </div>

            {/* Expandable Accordion: Material Tolerances, Tensile Strength Ratings & FEA Load Test Parameters */}
            <div className="pt-1.5 border-t border-zinc-200/80 dark:border-zinc-700/70">
              <button
                type="button"
                data-testid="cfg-tolerances-toggle"
                aria-expanded={tolerancesOpen}
                aria-controls="cfg-tolerances-panel"
                onClick={() => {
                  setTolerancesOpen((prev) => !prev);
                  activateStep(1);
                }}
                className="w-full flex items-center justify-between gap-2 py-1 text-left text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:text-[var(--brand-interactive)] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                  <span>
                    {language === 'bn'
                      ? 'টলারেন্স, টেনসাইল রেটিং ও FEA লোড টেস্ট'
                      : 'Material Tolerances, Tensile Strength & FEA Load Tests'}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-500 shrink-0 transition-transform duration-200 ${
                    tolerancesOpen ? 'rotate-180 text-[var(--brand-interactive)]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {tolerancesOpen && (
                <div
                  id="cfg-tolerances-panel"
                  data-testid="cfg-tolerances-panel"
                  className="mt-2 rounded-md border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900/90 p-2.5 space-y-2.5 text-[10.5px]"
                >
                  {/* Band 1: Spec Reference & Material Tolerances */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[9.5px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <span>{language === 'bn' ? '১. মেটেরিয়াল টলারেন্স' : '1. Material & Dimensional Tolerances'}</span>
                      <span className="text-[var(--brand-interactive)]">{engineeringSpecs.specNo}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono">
                      <div className="rounded bg-zinc-50 dark:bg-zinc-800/60 p-2 border border-zinc-200/70 dark:border-zinc-700/60">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Steel Grade &amp; Coil
                        </div>
                        <div className="font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {engineeringSpecs.steelGrade}
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          Gauge Tol: {engineeringSpecs.gaugeTolerance}
                        </div>
                      </div>
                      <div className="rounded bg-zinc-50 dark:bg-zinc-800/60 p-2 border border-zinc-200/70 dark:border-zinc-700/60">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Coating, Weld &amp; Pitch
                        </div>
                        <div className="font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          60–80 µm DFT
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          AWS D1.1 · Punch ±0.5 mm
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Band 2: Tensile & Yield Strength Ratings */}
                  <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-700/60 pt-2">
                    <div className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {language === 'bn' ? '২. টেনসাইল ও ইয়েল্ড স্ট্রেংথ রেটিং' : '2. Tensile & Yield Strength Ratings'}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono">
                      <div className="rounded bg-emerald-500/5 p-2 border border-emerald-500/25">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Min Yield (fy) / Elong.
                        </div>
                        <div className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                          ≥ {engineeringSpecs.yieldMpa} MPa · {engineeringSpecs.elongationPct}
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          Ultimate Tensile (Rm): {engineeringSpecs.tensileMpa}
                        </div>
                      </div>
                      <div className="rounded bg-emerald-500/5 p-2 border border-emerald-500/25">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Anchor Bolt (Gr 8.8)
                        </div>
                        <div className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                          800 MPa Tensile
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          Yield 640 MPa · M12 (65 Nm)
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Band 3: FEA Load Test Parameters */}
                  <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-700/60 pt-2">
                    <div className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {language === 'bn' ? '৩. FEA লোড টেস্ট প্যারামিটার (EN 15512)' : '3. FEA Load Test Parameters (EN 15512)'}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono">
                      <div className="rounded bg-zinc-50 dark:bg-zinc-800/60 p-2 border border-zinc-200/70 dark:border-zinc-700/60">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Max Deflection (L/200)
                        </div>
                        <div className="font-bold text-[var(--brand-interactive)] mt-0.5 tabular-nums">
                          ≤ {engineeringSpecs.deflectionMm} mm
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          Sway ≤ {engineeringSpecs.swayMm} mm (H/200)
                        </div>
                      </div>
                      <div className="rounded bg-zinc-50 dark:bg-zinc-800/60 p-2 border border-zinc-200/70 dark:border-zinc-700/60">
                        <div className="text-[9.5px] uppercase text-zinc-500 dark:text-zinc-400">
                          Proof Load (1.25× UDL)
                        </div>
                        <div className="font-bold text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
                          {engineeringSpecs.proofLoadKg.toLocaleString()} kg (2h hold)
                        </div>
                        <div className="text-[9.5px] text-zinc-500 dark:text-zinc-400">
                          Residual &lt; 0.5 mm · Util {engineeringSpecs.vonMisesUtilPct}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-700/60 text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                    <span>
                      FoS: <strong>≥ 1.50</strong> · {engineeringSpecs.specItems.length} Spec Line(s) · Steel: <strong>{output.estimatedSteelWeightKg.toLocaleString()} kg</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate(vendorRfqPath)}
                      className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                    >
                      <span>{language === 'bn' ? 'স্পেক ও পরিমাণ RFQ-তে নিন →' : 'Attach Specs & Qty to RFQ →'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span>Number of Bays ({bays})</span>
              <input
                type="range"
                min={1}
                max={24}
                value={bays}
                onChange={(e) => setBays(Number(e.target.value))}
                className="w-full accent-[#375F9C]"
              />
            </label>
            <label className="space-y-1">
              <span>Beam Levels ({levels})</span>
              <input
                type="range"
                min={2}
                max={7}
                value={levels}
                onChange={(e) => setLevels(Number(e.target.value))}
                className="w-full accent-[#375F9C]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span>Bay Width ({formatLength(bayWidthMm, dimUnit)})</span>
              <input
                type="number"
                min={1200}
                max={3600}
                step={100}
                value={bayWidthMm}
                onChange={(e) => setBayWidthMm(Number(e.target.value) || 2700)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span>Rack Depth ({formatLength(depthMm, dimUnit)})</span>
              <input
                type="number"
                min={450}
                max={1500}
                step={50}
                value={depthMm}
                onChange={(e) => setDepthMm(Number(e.target.value) || 1100)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span>Upright Height ({formatLength(uprightHeightMm, dimUnit)})</span>
              <input
                type="number"
                min={2000}
                max={12000}
                step={500}
                value={uprightHeightMm}
                onChange={(e) => setUprightHeightMm(Number(e.target.value) || 6000)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span>UDL / Level ({formatMass(loadPerLevelKg, weightUnit)})</span>
              <input
                type="number"
                min={200}
                max={4500}
                step={100}
                value={loadPerLevelKg}
                onChange={(e) => setLoadPerLevelKg(Number(e.target.value) || 2000)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>

          <div className="p-3 rounded border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Recommended Steel Profile (Placeholder – verify)
            </div>
            <div className="font-mono">{output.recommendedSteelSpec}</div>
          </div>
        </div>

        {/* Right Live SVG + BOM */}
        <div className="lg:col-span-7 space-y-5">
          <div
            ref={step2Ref}
            data-testid="configurator-panel-2"
            onClick={() => activateStep(2)}
            onMouseEnter={() => setVisitedSteps((p) => (p[2] ? p : { ...p, 2: true }))}
            className={`rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 ${springBase} mm-swl-delay-2 ${
              activeStep === 2 ? 'mm-cfg-card-active' : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <span className="font-semibold">2. Live Scaled Front Elevation</span>
              <span className="font-mono text-zinc-500">
                Total Run: {formatLength(output.totalLengthMm, dimUnit)} × H: {formatLength(output.totalHeightMm, dimUnit)}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-56 mt-3 bg-zinc-50 dark:bg-zinc-900/60 rounded"
              role="img"
              aria-label="Live configured rack elevation diagram"
            >
              {/* Floor Slab */}
              <line x1="25" y1={baseLineY} x2={svgWidth - 25} y2={baseLineY} stroke="#64748b" strokeWidth="2" />
              {/* Uprights */}
              {Array.from({ length: visibleBays + 1 }).map((_, idx) => {
                const x = marginX + idx * bayPx;
                return (
                  <g key={idx}>
                    <rect x={x - 3} y={topY} width="6" height={baseLineY - topY} fill="#375F9C" />
                    <rect x={x - 6} y={baseLineY - 4} width="12" height="4" fill="#334155" />
                  </g>
                );
              })}
              {/* Beams & Loads */}
              {Array.from({ length: levels }).map((_, lvl) => {
                const y = baseLineY - (lvl + 1) * levelStep + 14;
                return (
                  <g key={lvl}>
                    {Array.from({ length: visibleBays }).map((__, bIdx) => {
                      const x = marginX + bIdx * bayPx + 3;
                      const w = bayPx - 6;
                      return (
                        <g key={bIdx}>
                          <rect x={x} y={y} width={w} height="7" fill="#f97316" rx="1" />
                          <rect
                            x={x + 6}
                            y={y - Math.max(12, levelStep - 18)}
                            width={Math.max(10, w / 2 - 9)}
                            height={Math.max(10, levelStep - 20)}
                            fill="#6366f1"
                            fillOpacity="0.18"
                            stroke="#6366f1"
                            strokeWidth="1"
                          />
                          <rect
                            x={x + w / 2 + 3}
                            y={y - Math.max(12, levelStep - 18)}
                            width={Math.max(10, w / 2 - 9)}
                            height={Math.max(10, levelStep - 20)}
                            fill="#6366f1"
                            fillOpacity="0.18"
                            stroke="#6366f1"
                            strokeWidth="1"
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}
              <text x="16" y="20" fill="currentColor" fillOpacity="0.6" fontSize="11" fontFamily="monospace">
                Showing {visibleBays} of {bays} bays · {levels} levels · {formatMass(loadPerLevelKg, weightUnit)}/level
              </text>
            </svg>
          </div>

          {/* Metrics & BOM Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] ${springBase} mm-swl-delay-3`}>
              <div className="text-[11px] text-zinc-500">Total Load Capacity</div>
              <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
                {formatMass(output.totalLoadCapacityKg, weightUnit)}
              </div>
            </div>
            <div className={`p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] ${springBase} mm-swl-delay-3`}>
              <div className="text-[11px] text-zinc-500">Pallet Positions</div>
              <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
                {output.estimatedPalletPositions}
              </div>
            </div>
            <div className={`p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] ${springBase} mm-swl-delay-4`}>
              <div className="text-[11px] text-zinc-500">Est. Steel Weight</div>
              <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
                {formatMass(output.estimatedSteelWeightKg, weightUnit)}
              </div>
            </div>
            <div className={`p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] ${springBase} mm-swl-delay-4`}>
              <div className="text-[11px] text-zinc-500">Indicative Band (Verify)</div>
              <div className="text-sm font-mono font-bold tabular-nums mt-1 text-[var(--brand-interactive)]">
                {formatMoneyLocalized(output.estimatedPriceMinBdt, currency, language)} –{' '}
                {formatMoneyLocalized(output.estimatedPriceMaxBdt, currency, language)}
              </div>
            </div>
          </div>

          {/* BOM Breakdown */}
          <div
            ref={step3Ref}
            data-testid="configurator-panel-3"
            onClick={() => activateStep(3)}
            onMouseEnter={() => setVisitedSteps((p) => (p[3] ? p : { ...p, 3: true }))}
            className={`rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 ${springBase} mm-swl-delay-5 ${
              activeStep === 3 ? 'mm-cfg-card-active' : ''
            }`}
          >
            <h2 className="text-sm font-display font-bold mb-3 flex items-center justify-between gap-2">
              <span>3. Automated Bill of Materials (BOM)</span>
              <span className="font-mono text-[10px] text-[var(--brand-interactive)]">
                {activeStep === 3 ? 'Active' : 'Step 03'}
              </span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>Upright Frames: <strong className="font-mono">{output.bom.uprightFrames}</strong></div>
              <div>Beam Pairs: <strong className="font-mono">{output.bom.pairOfBeams}</strong></div>
              <div>Safety Lock Pins: <strong className="font-mono">{output.bom.safetyLockPins}</strong></div>
              <div>Floor Anchor Bolts: <strong className="font-mono">{output.bom.anchorBolts}</strong></div>
              <div>Row Spacers: <strong className="font-mono">{output.bom.rowSpacers}</strong></div>
              <div>Decking Panels: <strong className="font-mono">{output.bom.deckingPanels}</strong></div>
            </div>
          </div>

          {/* Request Formal Quote Form */}
          <div
            ref={step4Ref}
            data-testid="configurator-panel-4"
            onFocusCapture={() => activateStep(4)}
            onClick={() => activateStep(4)}
            className={`rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 ${springBase} mm-swl-delay-6 ${
              activeStep === 4 ? 'mm-cfg-card-active' : ''
            }`}
          >
            <h2 className="text-sm font-display font-bold flex items-center justify-between gap-2">
              <span>4. Send This Configuration to MinMax Engineering (CRM)</span>
              <span className="font-mono text-[10px] text-[var(--brand-interactive)]">
                {submittedLead ? 'Completed' : activeStep === 4 ? 'Active' : 'Step 04'}
              </span>
            </h2>

            {submittedLead ? (
              <div className="p-4 rounded border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {language === 'bn' ? (
                      <>
                        MinMax ERP CRM-এ সংরক্ষিত! রেফারেন্স:{' '}
                        <strong className="font-mono">{submittedLead}</strong>। আপনার র‍্যাক স্পেক ও নোট{' '}
                        <strong>Rack Design &amp; Release Studio</strong>-তে এক-ক্লিকে ইম্পোর্টের জন্য প্রস্তুত।
                      </>
                    ) : (
                      <>
                        Received inside MinMax ERP CRM! Reference:{' '}
                        <strong className="font-mono">{submittedLead}</strong>. Full rack specs &amp; notes are queued for one-click intake inside{' '}
                        <strong>Rack Design &amp; Release Studio</strong>.
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-emerald-600/40 bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 font-mono font-semibold cursor-pointer shrink-0 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{language === 'bn' ? 'QR লেবেল' : 'Factory QR Label'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitConfigLead} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  required
                  placeholder="Your Full Name *"
                  value={leadForm.name}
                  onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                  className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                <input
                  placeholder="Company / Warehouse Name"
                  value={leadForm.companyName}
                  onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })}
                  className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                <input
                  required
                  type="email"
                  placeholder="Work Email *"
                  value={leadForm.email}
                  onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                  className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                <input
                  required
                  placeholder="Phone / WhatsApp *"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                  className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                {/* Honeypot */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={leadForm.website_hp}
                  onChange={(e) => setLeadForm({ ...leadForm, website_hp: e.target.value })}
                  className="hidden"
                  aria-hidden="true"
                />
                <label className="sm:col-span-2 flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                  <input
                    required
                    type="checkbox"
                    checked={leadForm.consentGiven}
                    onChange={(e) => setLeadForm({ ...leadForm, consentGiven: e.target.checked })}
                  />
                  <span>I consent to MinMax Rack Industry Ltd. reviewing these specs for a formal engineering quotation.</span>
                </label>
                {leadError && <div className="sm:col-span-2 text-rose-500">{leadError}</div>}
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{submitting ? 'Submitting...' : 'Submit BOM for Formal Quote'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
      </div>
      <RackConfigPrintSheet
        company={siteData.companyProfile}
        family={family}
        bays={bays}
        levels={levels}
        bayWidthMm={bayWidthMm}
        depthMm={depthMm}
        uprightHeightMm={uprightHeightMm}
        loadPerLevelKg={loadPerLevelKg}
        output={output}
        currency={currency}
        language={language}
        dimUnit={dimUnit}
        weightUnit={weightUnit}
        shareUrl={shareUrl}
        customNotes={customNotes.trim() || undefined}
      />
      <ConfiguratorQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        language={language}
        companyName={siteData.companyProfile.mainLegalEntity}
        family={family}
        bays={bays}
        levels={levels}
        bayWidthMm={bayWidthMm}
        depthMm={depthMm}
        uprightHeightMm={uprightHeightMm}
        loadPerLevelKg={loadPerLevelKg}
        output={output}
        customNotes={customNotes.trim() || undefined}
      />
    </section>
  );
};

export const PublicLayoutPlanner: React.FC<ToolsCommonProps> = ({
  currency,
  language,
  dimUnit,
  onNavigate,
}) => {
  const [lengthM, setLengthM] = useState(40);
  const [widthM, setWidthM] = useState(24);
  const [clearHeightM, setClearHeightM] = useState(9);
  const [palletLengthMm, setPalletLengthMm] = useState(1200);
  const [palletWidthMm, setPalletWidthMm] = useState(1000);
  const [palletHeightMm, setPalletHeightMm] = useState(1450);
  const [palletWeightKg, setPalletWeightKg] = useState(1000);
  const [forklift, setForklift] = useState<ForkliftType>('reach-truck');
  const [rentPerSqft, setRentPerSqft] = useState(32);

  const roi = useMemo(
    () =>
      calculateWarehouseLayoutAndRoi({
        lengthM,
        widthM,
        clearHeightM,
        palletLengthMm,
        palletWidthMm,
        palletHeightMm,
        palletWeightKg,
        forklift,
        warehouseRentPerSqftBdt: rentPerSqft,
      }),
    [
      lengthM,
      widthM,
      clearHeightM,
      palletLengthMm,
      palletWidthMm,
      palletHeightMm,
      palletWeightKg,
      forklift,
      rentPerSqft,
    ]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-orange-500">
          <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Warehouse Capacity &amp; Space ROI Estimator</span>
        </div>
        <h1 className="text-3xl font-display font-bold mt-1">
          {language === 'en' ? 'Warehouse Layout Planner & ROI Calculator' : 'ওয়্যারহাউস লেআউট ও আরআই ক্যালকুলেটর'}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Evaluate selective pallet capacity gain versus floor stacking with transparent editable warehouse rent assumptions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs">
          <h2 className="text-sm font-display font-bold">Warehouse &amp; Forklift Inputs</h2>
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span>Length (m)</span>
              <input
                type="number"
                value={lengthM}
                onChange={(e) => setLengthM(Number(e.target.value) || 40)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span>Width (m)</span>
              <input
                type="number"
                value={widthM}
                onChange={(e) => setWidthM(Number(e.target.value) || 24)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span>Clear H (m)</span>
              <input
                type="number"
                step="0.5"
                value={clearHeightM}
                onChange={(e) => setClearHeightM(Number(e.target.value) || 9)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span>Pallet L × W (mm)</span>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  value={palletLengthMm}
                  onChange={(e) => setPalletLengthMm(Number(e.target.value) || 1200)}
                  className="px-2 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
                <input
                  type="number"
                  value={palletWidthMm}
                  onChange={(e) => setPalletWidthMm(Number(e.target.value) || 1000)}
                  className="px-2 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span>Pallet Height / Weight</span>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  value={palletHeightMm}
                  onChange={(e) => setPalletHeightMm(Number(e.target.value) || 1450)}
                  className="px-2 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
                <input
                  type="number"
                  value={palletWeightKg}
                  onChange={(e) => setPalletWeightKg(Number(e.target.value) || 1000)}
                  className="px-2 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span>MHE / Forklift Type</span>
              <select
                value={forklift}
                onChange={(e) => setForklift(e.target.value as ForkliftType)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                <option value="counterbalance">Counterbalance Forklift (3.8m aisle)</option>
                <option value="reach-truck">Reach Truck (2.85m aisle)</option>
                <option value="vna-turret">VNA Turret Truck (1.85m aisle)</option>
                <option value="manual-pallet-jack">Manual / Stacker (2.2m aisle)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span>Warehouse Rent (BDT / sqft / mo)</span>
              <input
                type="number"
                value={rentPerSqft}
                onChange={(e) => setRentPerSqft(Number(e.target.value) || 32)}
                className="w-full px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Recommended Aisle</div>
              <div className="text-2xl font-mono font-bold tabular-nums mt-1">
                {formatLength(roi.recommendedAisleWidthMm, dimUnit)}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Rack Pallet Positions</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
                {roi.proposedPalletPositions.toLocaleString()}
              </div>
              <div className="text-[11px] text-zinc-500">vs {roi.baselineFloorStackPositions} floor stack</div>
            </div>
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Capacity Gain</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                +{roi.capacityGainPercent}%
              </div>
              <div className="text-[11px] text-zinc-500">{roi.verticalLevels} vertical levels</div>
            </div>
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Rack Geometry</div>
              <div className="text-lg font-mono font-bold mt-1">
                {roi.estimatedRackRows} rows × {roi.baysPerRow} bays
              </div>
              <div className="text-[11px] text-zinc-500">{roi.floorAreaSqm} sqm ({roi.floorAreaSqft} sqft)</div>
            </div>
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Est. Investment (Verify)</div>
              <div className="text-lg font-mono font-bold tabular-nums mt-1">
                {formatMoneyLocalized(roi.indicativeInvestmentBdt, currency, language)}
              </div>
            </div>
            <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b]">
              <div className="text-xs text-zinc-500">Estimated Payback</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-orange-500 mt-1">
                {roi.estimatedPaybackMonths} months
              </div>
              <div className="text-[11px] text-zinc-500">
                ~{formatMoneyLocalized(roi.monthlySpaceSavingsBdt, currency, language)}/mo saved
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-2 text-xs">
            <div className="font-semibold">Transparent Engineering &amp; ROI Assumptions</div>
            <ul className="list-disc pl-4 space-y-1 text-zinc-600 dark:text-zinc-400">
              {roi.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
            <div className="pt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-4 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold"
              >
                Book On-Site Laser Layout Survey
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/configurator')}
                className="px-4 py-2 rounded border border-zinc-300 dark:border-zinc-700"
              >
                Open Bay BOM Configurator
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const QUOTE_STAGES: QuoteStage[] = [
  'Received',
  'Engineering',
  'Quoted',
  'Order',
  'Production',
  'Delivery',
  'Installation',
];

export const PublicQuoteTracker: React.FC<{ language: Language }> = () => {
  const [quoteNumber, setQuoteNumber] = useState('QT-2026-1042');
  const [contact, setContact] = useState('demo@client.example');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    quoteNumber: string;
    projectTitle: string;
    currentStage: string;
    estimatedDispatchDate: string;
    lastUpdatedNote: string;
    updatedAt: string;
  } | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.lookupQuoteStatus(quoteNumber.trim(), contact.trim());
      setResult(res.quote);
    } catch (err) {
      setResult(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const activeStageIndex = result
    ? Math.max(0, QUOTE_STAGES.indexOf(result.currentStage as QuoteStage))
    : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2 text-center">
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
          <SearchCheck className="w-4 h-4" aria-hidden="true" />
          <span>Live ERP Dispatch &amp; Order Tracker</span>
        </div>
        <h1 className="text-3xl font-display font-bold">Customer Quote &amp; Order Tracker</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Enter your MinMax Quotation Number and the registered email or phone number to view live Gazipur plant progress.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs"
      >
        <label className="space-y-1">
          <span className="font-medium">Quotation / Order Number</span>
          <input
            required
            value={quoteNumber}
            onChange={(e) => setQuoteNumber(e.target.value)}
            placeholder="e.g. QT-2026-1042"
            className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Email or Phone</span>
          <input
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="demo@client.example"
            className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
        >
          {loading ? 'Checking ERP...' : 'Check Live Status'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <div>
              <div className="text-xs font-mono text-[var(--brand-interactive)]">{result.quoteNumber}</div>
              <h2 className="text-lg font-display font-bold mt-0.5">{result.projectTitle}</h2>
            </div>
            <div className="text-xs text-right">
              <div className="text-zinc-500">Est. Dispatch Date</div>
              <div className="font-mono font-bold">{formatDateDDMMYYYY(result.estimatedDispatchDate)}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs">
            {QUOTE_STAGES.map((stage, idx) => {
              const done = idx <= activeStageIndex;
              const current = idx === activeStageIndex;
              return (
                <div
                  key={stage}
                  className={`p-3 rounded border text-center ${
                    current
                      ? 'border-[var(--brand-primary)] bg-[#375F9C]/15 font-bold text-[var(--brand-interactive)]'
                      : done
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-400'
                  }`}
                >
                  <div className="font-mono text-[10px]">0{idx + 1}</div>
                  <div className="mt-1">{stage}</div>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded bg-zinc-50 dark:bg-zinc-900/70 text-xs space-y-1">
            <div className="font-semibold">Latest Plant / Engineering Update:</div>
            <div className="text-zinc-600 dark:text-zinc-300">{result.lastUpdatedNote}</div>
            <div className="text-[11px] font-mono text-zinc-500 pt-1">
              Updated: {formatDateDDMMYYYY(result.updatedAt)} (Asia/Dhaka)
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
