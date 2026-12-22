import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  HardHat,
  Leaf,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CertificateItem, Language } from '../../core/types';

export type IsoCertKey = 'ISO 14001:2015' | 'ISO 45001:2018';

interface IsoStandardDetail {
  key: IsoCertKey;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  summaryEn: string;
  summaryBn: string;
  scopePointsEn: string[];
  scopePointsBn: string[];
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

const ISO_STANDARDS: Record<IsoCertKey, IsoStandardDetail> = {
  'ISO 14001:2015': {
    key: 'ISO 14001:2015',
    titleEn: 'Environmental Management System',
    titleBn: 'পরিবেশ ব্যবস্থাপনা সিস্টেম (EMS)',
    subtitleEn: 'Sustainable Steel Fabrication & Powder Coating',
    subtitleBn: 'টেকসই স্টিল ফ্যাব্রিকেশন ও পাউডার কোটিং',
    summaryEn:
      'MinMax Rack Industry Ltd. operates its Hotapara, Gazipur plant under certified environmental controls covering chemical pre-treatment effluent management, powder-coat recovery, steel scrap recycling, and energy-efficient curing ovens.',
    summaryBn:
      'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড হোতাপাড়া, গাজীপুর কারখানায় রাসায়নিক বর্জ্য পরিশোধন, পাউডার-কোট রিকভারি, স্টিল স্ক্র্যাপ রিসাইক্লিং এবং পরিবেশবান্ধব উৎপাদন নিশ্চিত করে।',
    scopePointsEn: [
      '7-tank chemical pre-treatment effluent control & treatment protocol',
      'Closed-loop epoxy-polyester powder overspray reclamation',
      'Segregated steel scrap sorting and certified recycling partners',
      'Annual environmental aspect/impact audits and waste reduction KPIs',
    ],
    scopePointsBn: [
      '৭-ট্যাঙ্ক কেমিক্যাল প্রি-ট্রিটমেন্ট ও নিরাপদ পানি নিষ্কাশন ব্যবস্থা',
      'পাউডার কোটিং ওভারস্প্রে পুনর্ব্যবহার প্রযুক্তি',
      'স্টিল স্ক্র্যাপ বাছাই ও অনুমোদিত রিসাইক্লিং প্রক্রিয়া',
      'বার্ষিক পরিবেশগত অডিট ও বর্জ্য হ্রাস লক্ষ্যমাত্রা',
    ],
    accentBg: 'bg-emerald-500/10',
    accentBorder: 'border-emerald-500/35',
    accentText: 'text-emerald-700 dark:text-emerald-300',
  },
  'ISO 45001:2018': {
    key: 'ISO 45001:2018',
    titleEn: 'Occupational Health & Safety Management System',
    titleBn: 'পেশাগত স্বাস্থ্য ও নিরাপত্তা ব্যবস্থাপনা সিস্টেম (OHSMS)',
    subtitleEn: 'Zero-Harm Factory Floor & Warehouse Installation',
    subtitleBn: 'নিরাপদ কারখানা ও সাইট ইন্সটলেশন মানদণ্ড',
    summaryEn:
      'Every fabrication line in Gazipur and every client warehouse installation crew follows documented hazard identification, PPE discipline, crane/forklift safety rules, and certified emergency preparedness under ISO 45001:2018.',
    summaryBn:
      'গাজীপুরের প্রতিটি উৎপাদন লাইন এবং গ্রাহকের গুদামে র‍্যাক ইন্সটলেশন টিম ISO 45001:2018 মানদণ্ড অনুযায়ী ঝুঁকি মূল্যায়ন, PPE ব্যবহার ও জরুরি নিরাপত্তা বিধি অনুসরণ করে।',
    scopePointsEn: [
      'Mandatory PPE, welding fume extraction, and machine guarding',
      'SEMA / EN 15512 load-limit signage on every installed rack bay',
      'Regular toolbox talks, fire drills, and first-aid readiness',
      'Near-miss reporting, root-cause investigation & corrective actions',
    ],
    scopePointsBn: [
      'বাধ্যতামূলক PPE, ওয়েল্ডিং ফিউম এক্সট্রাকশন ও মেশিন গার্ডিং',
      'প্রতিটি স্থাপিত র‍্যাক বে-তে স্পষ্ট লোড-লিমিট সাইনেজ',
      'নিয়মিত সেফটি ব্রিফিং, ফায়ার ড্রিল ও ফার্স্ট-এইড প্রস্তুতি',
      'দুর্ঘটনা প্রতিরোধে ঝুঁকি রিপোর্টিং ও সংশোধনমূলক ব্যবস্থা',
    ],
    accentBg: 'bg-sky-500/10',
    accentBorder: 'border-sky-500/35',
    accentText: 'text-sky-700 dark:text-sky-300',
  },
};

interface IsoCertificateViewerModalProps {
  open: boolean;
  initialStandard: IsoCertKey;
  onClose: () => void;
  language: Language;
  certificates: CertificateItem[];
  onNavigate?: (path: string) => void;
}

export const IsoCertificateViewerModal: React.FC<IsoCertificateViewerModalProps> = ({
  open,
  initialStandard,
  onClose,
  language,
  certificates,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const [selected, setSelected] = useState<IsoCertKey>(initialStandard);

  React.useEffect(() => {
    if (open) setSelected(initialStandard);
  }, [open, initialStandard]);

  const activeStd = ISO_STANDARDS[selected];

  const matchedRecord = useMemo(
    () => certificates.find((c) => c.code.includes(selected.split(':')[0])),
    [certificates, selected]
  );

  if (!open) return null;

  const isEnv = selected === 'ISO 14001:2015';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="ISO 14001:2015 and ISO 45001:2018 Certificate Viewer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-6">
        {/* Top Navy Header */}
        <div className="px-6 py-5 bg-[#282A75] text-white flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#9CD9E7]">
              <ShieldCheck className="w-4 h-4" />
              <span>MinMax Rack Industry Ltd. · Verified Compliance</span>
            </div>
            <h2 className="text-xl font-display font-bold">
              {isBn ? 'আইএসও সনদ ও কমপ্লায়েন্স ভিউয়ার' : 'ISO Compliance & Certificate Viewer'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close certificate viewer"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Switcher Tabs */}
        <div className="px-6 pt-4 flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3 text-xs">
          {(['ISO 14001:2015', 'ISO 45001:2018'] as const).map((key) => {
            const active = selected === key;
            const Icon = key === 'ISO 14001:2015' ? Leaf : HardHat;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-semibold transition ${
                  active
                    ? key === 'ISO 14001:2015'
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                      : 'bg-sky-600 border-sky-500 text-white shadow-sm'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{key}</span>
              </button>
            );
          })}
        </div>

        {/* Certificate Sheet Body */}
        <div className="p-6 space-y-5 text-xs">
          <div className={`p-5 rounded-2xl border-2 border-dashed ${activeStd.accentBorder} ${activeStd.accentBg} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-[var(--surface-card)] border ${activeStd.accentBorder} ${activeStd.accentText}`}
                >
                  {isEnv ? <Leaf className="w-6 h-6" /> : <HardHat className="w-6 h-6" />}
                </div>
                <div>
                  <div className={`text-xs font-mono font-bold uppercase tracking-wider ${activeStd.accentText}`}>
                    {activeStd.key}
                  </div>
                  <h3 className="text-lg font-display font-bold text-[var(--text-primary)]">
                    {isBn ? activeStd.titleBn : activeStd.titleEn}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isBn ? activeStd.subtitleBn : activeStd.subtitleEn}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-card)] border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0 self-start">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {matchedRecord?.status || 'verified'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-subtle)]/70 text-[11px]">
              <div>
                <div className="text-[var(--text-secondary)]">Certified Entity</div>
                <div className="font-bold text-[var(--text-primary)]">MinMax Rack Industry Ltd.</div>
              </div>
              <div>
                <div className="text-[var(--text-secondary)]">Facility Scope</div>
                <div className="font-bold text-[var(--text-primary)]">Hotapara, Gazipur &amp; Uttara HQ</div>
              </div>
              <div>
                <div className="text-[var(--text-secondary)]">Registry / Validity</div>
                <div className="font-mono font-semibold text-[var(--text-primary)]">
                  {matchedRecord?.validUntil || 'Verify in CMS Registry'}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[var(--text-secondary)] leading-relaxed">
            {isBn ? activeStd.summaryBn : activeStd.summaryEn}
          </p>

          <div className="space-y-2">
            <h4 className="font-bold text-[var(--text-primary)] text-xs uppercase tracking-wider">
              {isBn ? 'মূল কমপ্লায়েন্স ক্ষেত্রসমূহ' : 'Key Compliance Scope & Controls'}
            </h4>
            <ul className="space-y-2">
              {(isBn ? activeStd.scopePointsBn : activeStd.scopePointsEn).map((pt) => (
                <li key={pt} className="flex items-start gap-2 text-[var(--text-secondary)]">
                  <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${activeStd.accentText}`} />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          {matchedRecord?.issuer && (
            <div className="p-3 rounded-xl bg-[var(--surface-elevated)]/70 border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Issuer / Note:</strong> {matchedRecord.issuer}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/quality');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-interactive)] font-semibold"
                >
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                  {isBn ? 'কোয়ালিটি পেজে যান' : 'View Quality & QC Page'}
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/contact');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-interactive)] font-semibold"
                >
                  {isBn ? 'অফিসিয়াল কপি চান' : 'Request Audit Copy'}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl font-semibold text-white bg-[#282A75] hover:bg-[#1D2059] transition"
            >
              {isBn ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface IsoFooterBadgesProps {
  language: Language;
  onSelect: (key: IsoCertKey) => void;
}

export const IsoFooterComplianceBadges: React.FC<IsoFooterBadgesProps> = ({
  language,
  onSelect,
}) => {
  const isBn = language === 'bn';
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/55 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="space-y-0.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4" />
          <span>
            {isBn
              ? 'পরিবেশ ও কর্মস্থল নিরাপত্তা সনদপ্রাপ্ত'
              : 'Certified Environmental & OHS Compliance'}
          </span>
        </div>
        <p className="text-[11px] text-[var(--text-secondary)]">
          {isBn
            ? 'সনদের বিস্তারিত দেখতে নিচের ব্যাজে ক্লিক করুন।'
            : 'Click any compliance badge to inspect the MinMax Rack Industry Ltd. certification dossier.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => onSelect('ISO 14001:2015')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 transition shadow-sm"
        >
          <Leaf className="w-4 h-4 text-emerald-500" />
          <span className="text-left leading-tight">
            <span className="block font-mono text-xs font-bold">ISO 14001:2015</span>
            <span className="block text-[10px] opacity-85">
              {isBn ? 'পরিবেশ ব্যবস্থাপনা' : 'Environmental (EMS)'}
            </span>
          </span>
          <Eye className="w-3.5 h-3.5 opacity-70 ml-1" />
        </button>

        <button
          type="button"
          onClick={() => onSelect('ISO 45001:2018')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-800 dark:text-sky-200 transition shadow-sm"
        >
          <HardHat className="w-4 h-4 text-sky-500" />
          <span className="text-left leading-tight">
            <span className="block font-mono text-xs font-bold">ISO 45001:2018</span>
            <span className="block text-[10px] opacity-85">
              {isBn ? 'স্বাস্থ্য ও নিরাপত্তা' : 'Health & Safety (OHS)'}
            </span>
          </span>
          <Eye className="w-3.5 h-3.5 opacity-70 ml-1" />
        </button>
      </div>
    </div>
  );
};

interface EnvironmentalComplianceSectionProps {
  language: Language;
  certificates: CertificateItem[];
  onNavigate: (path: string) => void;
}

export const EnvironmentalComplianceSection: React.FC<EnvironmentalComplianceSectionProps> = ({
  language,
  certificates,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedStd, setSelectedStd] = useState<IsoCertKey>('ISO 14001:2015');

  const openModal = (std: IsoCertKey) => {
    setSelectedStd(std);
    setViewerOpen(true);
  };

  return (
    <section
      id="environmental-compliance"
      className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 py-14"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isBn
                  ? 'পরিবেশ ও কর্মস্থল নিরাপত্তা কমপ্লায়েন্স'
                  : 'Environmental & Workplace Safety Compliance'}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'ISO 14001:2015 ও ISO 45001:2018 সনদপ্রাপ্ত উৎপাদন ব্যবস্থা'
                : 'Certified Under ISO 14001:2015 & ISO 45001:2018 Standards'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {isBn
                ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড গাজীপুর কারখানায় পরিবেশবান্ধব উৎপাদন এবং শতভাগ নিরাপদ কর্মপরিবেশ বজায় রাখতে প্রতিশ্রুতিবদ্ধ।'
                : 'MinMax Rack Industry Ltd. combines eco-responsible powder-coating and steel recycling with zero-harm occupational safety across our Gazipur plant and nationwide installation teams.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/quality')}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-interactive)] self-start lg:self-auto whitespace-nowrap"
          >
            {isBn ? 'সকল কোয়ালিটি সনদ দেখুন →' : 'View All Quality & ISO Records →'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(['ISO 14001:2015', 'ISO 45001:2018'] as const).map((key) => {
            const std = ISO_STANDARDS[key];
            const isEnv = key === 'ISO 14001:2015';
            return (
              <div
                key={key}
                className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col justify-between gap-5 shadow-sm hover:border-[var(--brand-interactive)]/60 transition"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${std.accentBg} ${std.accentBorder} ${std.accentText}`}
                      >
                        {isEnv ? <Leaf className="w-6 h-6" /> : <HardHat className="w-6 h-6" />}
                      </div>
                      <div>
                        <span className={`inline-block font-mono text-xs font-bold uppercase tracking-wider ${std.accentText}`}>
                          {std.key}
                        </span>
                        <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
                          {isBn ? std.titleBn : std.titleEn}
                        </h3>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Certified
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {isBn ? std.summaryBn : std.summaryEn}
                  </p>

                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {(isBn ? std.scopePointsBn : std.scopePointsEn).slice(0, 3).map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${std.accentText}`} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                    MinMax Rack Industry Ltd.
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal(key)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white transition shadow-sm ${
                      isEnv ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-sky-600 hover:bg-sky-500'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {isBn ? 'সনদ বিবরণ দেখুন' : 'View Certificate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <IsoCertificateViewerModal
        open={viewerOpen}
        initialStandard={selectedStd}
        onClose={() => setViewerOpen(false)}
        language={language}
        certificates={certificates}
        onNavigate={onNavigate}
      />
    </section>
  );
};
