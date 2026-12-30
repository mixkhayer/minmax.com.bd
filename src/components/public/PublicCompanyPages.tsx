import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Crown,
  ExternalLink,
  Factory,
  MapPin,
  Newspaper,
  Phone,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { Language, NewsUpdateItem, PublicSitePayload } from '../../core/types';
import { formatDateDDMMYYYY } from '../../core/locale';
import { DEFAULT_COMMANDER_PROFILE } from '../../core/publicPortalSeeds';
import { SocialBrandLinks } from '../SocialBrandLinks';
import { LeadershipTeamRelationshipSection } from './LeadershipTeamRelationshipSection';

interface CompanyPageProps {
  route: string;
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
}

export const PublicCompanyPages: React.FC<CompanyPageProps> = ({
  route,
  siteData,
  language,
  onNavigate,
}) => {
  const { companyProfile, companies, siteSettings, teamSpotlight } = siteData;
  const newsUpdates = useMemo(() => siteData.newsUpdates || [], [siteData.newsUpdates]);
  const [newsFilter, setNewsFilter] = useState<'ALL' | NewsUpdateItem['category']>('ALL');
  const [selectedNewsId, setSelectedNewsId] = useState<string | null>(null);
  const [commanderImgError, setCommanderImgError] = useState(false);
  const commander = {
    ...DEFAULT_COMMANDER_PROFILE,
    ...(siteSettings.commanderProfile || {}),
  };
  useEffect(() => {
    setCommanderImgError(false);
  }, [commander.photoDataUrl]);

  const renderCommanderShowcase = () => {
    if (commander.showOnLeadership === false) return null;
    return (
      <section
        data-testid="public-commander-card"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
      >
        <div className="md:col-span-4">
          <div className="aspect-square w-full max-w-[300px] mx-auto rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-gradient-to-br from-[#282A75] to-[#375F9C] shadow-md flex items-center justify-center ring-1 ring-black/5 dark:ring-white/10">
            {commander.photoDataUrl && !commanderImgError ? (
              <img
                src={commander.photoDataUrl}
                alt={language === 'bn' ? commander.nameBn : commander.nameEn}
                width={512}
                height={512}
                loading="lazy"
                decoding="async"
                onError={() => setCommanderImgError(true)}
                className="w-full h-full object-cover object-[center_14%]"
              />
            ) : (
              <div className="p-5 text-center text-white space-y-2">
                <Crown className="w-10 h-10 mx-auto text-[#9CD9E7]" aria-hidden="true" />
                <div className="font-display font-bold">
                  {language === 'bn' ? commander.nameBn : commander.nameEn}
                </div>
                <div className="text-[11px] font-mono text-[#9CD9E7]">{commander.badgeLabel}</div>
              </div>
            )}
          </div>
        </div>
        <div className="md:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--brand-interactive)]">
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{language === 'bn' ? commander.sectionTitleBn : commander.sectionTitleEn}</span>
            <span aria-hidden="true">·</span>
            <span>{commander.badgeLabel}</span>
          </div>
          <h2 className="text-2xl font-display font-bold">
            {language === 'bn' ? commander.nameBn : commander.nameEn}
          </h2>
          <p className="text-xs font-semibold text-[var(--brand-interactive)]">
            {language === 'bn' ? commander.titleBn : commander.titleEn}
          </p>
          <blockquote className="text-sm italic text-[var(--text-primary)] border-l-2 border-[var(--brand-primary)] pl-3">
            &ldquo;{language === 'bn' ? commander.quoteBn : commander.quoteEn}&rdquo;
          </blockquote>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {language === 'bn' ? commander.bioBn : commander.bioEn}
          </p>
        </div>
      </section>
    );
  };

  // 1. /about — About Us
  if (route === '/about') {
    const mission =
      language === 'bn'
        ? siteSettings.aboutMissionBn || companyProfile.summaryBn
        : siteSettings.aboutMissionEn || companyProfile.summaryEn;
    const vision =
      language === 'bn'
        ? siteSettings.aboutVisionBn || companyProfile.summaryBn
        : siteSettings.aboutVisionEn ||
          'To be South Asia’s most trusted structural storage partner—connecting precision Gazipur fabrication with end-to-end ERP traceability.';

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5">
            <div className="text-xs font-mono text-[var(--brand-interactive)]">
              {companyProfile.brandName} · About Us
            </div>
            <h1 className="text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
              {language === 'bn' ? 'মিনম্যাক্স ফ্যামিলি সম্পর্কে' : `About ${companyProfile.mainLegalEntity}`}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-3xl leading-relaxed">
              {language === 'bn' ? companyProfile.summaryBn : companyProfile.summaryEn}
            </p>
          </div>
          <SocialBrandLinks
            linkedinUrl={companyProfile.socialUrls?.linkedin}
            youtubeUrl={companyProfile.socialUrls?.youtube}
            language={language}
            variant="header"
            className="shrink-0"
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Years in Manufacturing</div>
            <div className="text-2xl font-mono font-bold tabular-nums mt-1.5 text-[var(--brand-interactive)]">
              {companyProfile.yearsExperience}
            </div>
          </div>
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Completed Installations</div>
            <div className="text-2xl font-mono font-bold tabular-nums mt-1.5 text-[var(--text-primary)]">
              {companyProfile.completedProjects}
            </div>
          </div>
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Quality Certification</div>
            <div className="text-lg font-mono font-bold mt-1.5 text-emerald-600 dark:text-emerald-400">
              {companyProfile.isoCertification}
            </div>
          </div>
          <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Markets Served</div>
            <div className="text-xl font-mono font-bold tabular-nums mt-1.5 text-[var(--text-primary)]">{companyProfile.countriesServed}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="p-6 sm:p-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-[var(--brand-interactive)]">
              <Target className="w-4 h-4" aria-hidden="true" />
              <span>{language === 'bn' ? 'আমাদের লক্ষ্য (Mission)' : 'Our Engineering Mission'}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{mission}</p>
          </section>

          <section className="p-6 sm:p-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{language === 'bn' ? 'আমাদের দৃষ্টিভঙ্গি (Vision)' : 'Our Strategic Vision'}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{vision}</p>
          </section>
        </div>

        <div className="p-6 rounded-lg border border-[#375F9C]/35 bg-[#375F9C]/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="text-sm font-display font-bold">Explore Our Group Structure &amp; Leadership</div>
            <p className="text-zinc-600 dark:text-zinc-300">
              Inspect our sister concerns, Hotapara Gazipur manufacturing line, and leadership directory.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('/company')}
              className="px-3.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] font-semibold hover:border-[var(--brand-interactive)] whitespace-nowrap"
            >
              Our Company
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/leadership')}
              className="px-3.5 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold whitespace-nowrap inline-flex items-center gap-1"
            >
              <span>Leadership</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. /company — Our Company & Group Concerns
  if (route === '/company') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2">
            <div className="text-xs font-mono text-[var(--brand-interactive)]">
              {companyProfile.brandName} · Group Entity Directory
            </div>
            <h1 className="text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
              Our Company &amp; MinMax Family Concerns
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-3xl leading-relaxed">
              {language === 'bn' ? companyProfile.summaryBn : companyProfile.summaryEn}
            </p>
          </div>
          <SocialBrandLinks
            linkedinUrl={companyProfile.socialUrls?.linkedin}
            youtubeUrl={companyProfile.socialUrls?.youtube}
            language={language}
            variant="header"
            className="shrink-0"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
              <MapPin className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Corporate Head Office</span>
            </div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">{companyProfile.hqAddress}</div>
          </div>
          <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
              <Factory className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              <span>Manufacturing Plant</span>
            </div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">{companyProfile.factoryAddress}</div>
          </div>
          <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
              <Phone className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
              <span>Official Contact Lines</span>
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--text-primary)]">{companyProfile.hotline}</div>
            <div className="text-[var(--text-secondary)] font-mono">{companyProfile.emails.info}</div>
          </div>
        </div>

        {renderCommanderShowcase()}

        <div className="space-y-4">
          <h2 className="text-xl font-display font-bold">Operating Business Units</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {companies.map((c) => (
              <div
                key={c.id}
                className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[var(--brand-interactive)]">{c.code}</span>
                  {c.isPrimary && (
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      Primary Manufacturing Concern
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-display font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>{language === 'bn' ? c.nameBn : c.nameEn}</span>
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">{c.sector}</p>
                <div className="text-[11px] text-zinc-500 pt-1 space-y-0.5">
                  {c.hqAddress && <div>HQ: {c.hqAddress}</div>}
                  {c.factoryAddress && <div>Plant: {c.factoryAddress}</div>}
                </div>
                {c.websiteUrl && (
                  <a
                    href={c.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-interactive)] hover:underline pt-1"
                  >
                    <span>Visit {c.websiteUrl.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 3. /leadership — Executive Leadership & Core Team
  if (route === '/leadership') {
    const hasMembers = teamSpotlight.some((m) => m.role !== 'MD');

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-mono text-[var(--brand-interactive)]">
              Executive Governance · ERP Directory Synced
            </div>
            <h1 className="text-3xl font-display font-bold">Executive Leadership</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-2xl">
              Leadership profiles below are controlled live from MinMax ERP directory visibility settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/team')}
            className="px-4 py-2 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] whitespace-nowrap"
          >
            View Full Department Team →
          </button>
        </div>

        {renderCommanderShowcase()}

        {!hasMembers && teamSpotlight.length === 0 ? (
          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-sm text-zinc-500">
            Executive spotlight is currently hidden in Website CMS settings.
          </div>
        ) : (
          <LeadershipTeamRelationshipSection
            siteData={siteData}
            language={language}
            onNavigate={onNavigate}
            heading={
              language === 'bn'
                ? 'কোর লিডারশিপ ও বিভাগীয় টিম'
                : 'Core Leadership & Full Team'
            }
          />
        )}
      </div>
    );
  }

  // 4. /team — Core Leadership & Full Team Directory
  if (route === '/team') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Leadership &amp; Department Heads</span>
            </div>
            <h1 className="text-3xl font-display font-bold">Leadership &amp; Department Team</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Browse department heads and team members synced live from MinMax ERP.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/career')}
            className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white whitespace-nowrap print:hidden"
          >
            Open Positions ({siteData.jobOpenings.length}) →
          </button>
        </div>

        {teamSpotlight.length === 0 ? (
          <div className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-sm text-zinc-500">
            Team directory is currently hidden in Website CMS settings.
          </div>
        ) : (
          <LeadershipTeamRelationshipSection
            siteData={siteData}
            language={language}
            onNavigate={onNavigate}
            heading={
              language === 'bn'
                ? 'সকল বিভাগীয় লিড ও সদস্যবৃন্দ'
                : 'Core Leadership & Department Directory'
            }
          />
        )}
      </div>
    );
  }

  // 5. /news — News & Updates
  if (siteSettings.showNewsSection === false) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold">News &amp; Updates</h1>
        <p className="text-sm text-zinc-500">
          This section is currently hidden from public view via Website CMS controls.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
        >
          Contact MinMax Desk
        </button>
      </div>
    );
  }
  const categories: Array<'ALL' | NewsUpdateItem['category']> = [
    'ALL',
    'Factory Milestone',
    'Project Handover',
    'Trade Fair',
    'Corporate Notice',
  ];
  const visibleNews =
    newsFilter === 'ALL' ? newsUpdates : newsUpdates.filter((n) => n.category === newsFilter);
  const activeNews = newsUpdates.find((n) => n.id === selectedNewsId) || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-[var(--border-subtle)] pb-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
          <Newspaper className="w-4 h-4" aria-hidden="true" />
          <span>ERP-Published Announcements</span>
        </div>
        <h1 className="text-3xl font-display font-bold">News &amp; Updates</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Plant capacity upgrades, project handovers, trade summit highlights, and corporate notices.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setNewsFilter(cat)}
            className={`px-3 py-1.5 rounded border whitespace-nowrap ${
              newsFilter === cat
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] font-semibold'
                : 'border-[var(--border-subtle)] hover:border-[var(--brand-interactive)]'
            }`}
          >
            {cat === 'ALL' ? `All Updates (${newsUpdates.length})` : cat}
          </button>
        ))}
      </div>

      {visibleNews.length === 0 ? (
        <div className="p-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-sm text-zinc-500">
          No published news updates match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleNews.map((item) => (
            <article
              key={item.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[var(--brand-interactive)] font-semibold">{item.category}</span>
                  <span className="inline-flex items-center gap-1 text-zinc-500">
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    {formatDateDDMMYYYY(item.publishedAt)}
                  </span>
                </div>
                <h2 className="text-base font-display font-bold leading-snug">
                  {language === 'bn' ? item.titleBn : item.titleEn}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {language === 'bn' ? item.summaryBn : item.summaryEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNewsId(item.id === selectedNewsId ? null : item.id)}
                className="text-left text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
              >
                {item.id === selectedNewsId ? 'Hide Full Dispatch ▲' : 'Read Full Dispatch →'}
              </button>
            </article>
          ))}
        </div>
      )}

      {activeNews && (
        <section className="p-6 rounded-lg border border-[#375F9C]/40 bg-[var(--surface-card)] space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-500">
            <span>
              {activeNews.category} · {formatDateDDMMYYYY(activeNews.publishedAt)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedNewsId(null)}
              className="text-[var(--brand-interactive)] font-semibold"
            >
              Close
            </button>
          </div>
          <h3 className="text-xl font-display font-bold">
            {language === 'bn' ? activeNews.titleBn : activeNews.titleEn}
          </h3>
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {language === 'bn' ? activeNews.bodyBn : activeNews.bodyEn}
          </p>
        </section>
      )}
    </div>
  );
};
