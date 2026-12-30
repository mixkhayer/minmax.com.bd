import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Mail,
  Phone,
  Users,
} from 'lucide-react';
import { Language, PublicSitePayload } from '../../core/types';

type TeamMember = PublicSitePayload['teamSpotlight'][number];

interface LeadershipTeamRelationshipSectionProps {
  siteData: PublicSitePayload;
  language: Language;
  onNavigate?: (path: string) => void;
  compact?: boolean;
  heading?: string;
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'MM'
  );
}

function MemberPortrait({
  member,
  sizeClass = 'w-16 h-20',
}: {
  member: Pick<TeamMember, 'nameEn' | 'photoDataUrl'>;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (member.photoDataUrl && !failed) {
    return (
      <div
        className={`${sizeClass} rounded-lg border border-[var(--border-subtle)] bg-white overflow-hidden shrink-0 flex items-center justify-center`}
      >
        <img
          src={member.photoDataUrl}
          alt={member.nameEn}
          width={240}
          height={260}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shrink-0 flex items-center justify-center font-display font-bold text-sm text-[var(--brand-interactive)]`}
    >
      {getInitials(member.nameEn)}
    </div>
  );
}

function MemberCard({
  member,
  language,
}: {
  member: TeamMember;
  language: Language;
}) {
  const isBn = language === 'bn';
  const roleLabel =
    member.role === 'MD'
      ? isBn ? 'ব্যবস্থাপনা পরিচালক' : 'Managing Director'
      : member.role === 'DEPT_HEAD'
      ? isBn ? 'বিভাগীয় প্রধান' : 'Department Lead'
      : member.role === 'SECTION_LEAD'
      ? isBn ? 'টিম লিড' : 'Section Lead'
      : isBn ? 'সিনিয়র নির্বাহী' : 'Executive Team';

  return (
    <article
      data-testid={`team-member-card-${member.id}`}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 flex flex-col justify-between gap-4 transition-shadow duration-200 hover:shadow-sm"
    >
      <div className="flex items-start gap-4">
        <MemberPortrait member={member} sizeClass="w-16 h-20" />
        <div className="min-w-0 space-y-1">
          <div className="space-y-0.5 leading-tight">
            <div className="text-[11px] font-medium text-[var(--brand-interactive)] truncate">
              {member.departmentNameEn || (isBn ? 'মিনম্যাক্স ফ্যামিলি' : 'MinMax Family')}
            </div>
            <div className="text-[10px] font-mono text-[var(--text-secondary)]">
              {roleLabel}
            </div>
          </div>
          <h3 className="text-base font-display font-bold text-[var(--text-primary)] leading-snug">
            {isBn ? member.nameBn || member.nameEn : member.nameEn}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-snug">
            {isBn ? member.positionTitleBn || member.positionTitleEn : member.positionTitleEn}
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-1 text-[11px] font-mono text-[var(--text-secondary)]">
        {member.phone && (
          <a
            href={`tel:${member.phone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 hover:text-[var(--brand-interactive)] transition-colors truncate"
          >
            <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">{member.phone}</span>
          </a>
        )}
        {member.email && (
          <a
            href={`mailto:${member.email}`}
            className="inline-flex items-center gap-1.5 hover:text-[var(--brand-interactive)] transition-colors truncate"
          >
            <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{member.email}</span>
          </a>
        )}
      </div>
    </article>
  );
}

export const LeadershipTeamRelationshipSection: React.FC<LeadershipTeamRelationshipSectionProps> = ({
  siteData,
  language,
  onNavigate,
  compact = false,
  heading,
}) => {
  const isBn = language === 'bn';
  const [deptFilter, setDeptFilter] = useState<string>('ALL');

  const teamSpotlight = siteData.teamSpotlight || [];

  // Exclude MD from child grid since MD sits prominently in the Executive Showcase above
  const teamMembers = useMemo(
    () => teamSpotlight.filter((m) => m.role !== 'MD'),
    [teamSpotlight]
  );

  const departments = useMemo(
    () => Array.from(new Set(teamMembers.map((m) => m.departmentNameEn).filter(Boolean))),
    [teamMembers]
  );

  const filteredMembers = useMemo(
    () =>
      deptFilter === 'ALL'
        ? teamMembers
        : teamMembers.filter((m) => m.departmentNameEn === deptFilter),
    [deptFilter, teamMembers]
  );

  if (teamMembers.length === 0) return null;

  return (
    <div
      data-testid="leadership-employee-relationship"
      className={compact ? 'mt-8 space-y-5' : 'space-y-6'}
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isBn
                ? 'কোর লিডারশিপ ও বিভাগীয় টিম · ERP ডিরেক্টরি সংযুক্ত'
                : 'Core Leadership & Department Team · ERP Directory Synced'}
            </span>
          </div>
          <h3
            className={
              compact
                ? 'text-xl font-display font-bold text-[var(--text-primary)]'
                : 'text-2xl font-display font-bold text-[var(--text-primary)]'
            }
          >
            {heading || (isBn ? 'আমাদের মূল বিভাগীয় টিম' : 'Core Leadership & Full Team')}
          </h3>
        </div>

        {compact && onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('/team')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-interactive)] hover:underline whitespace-nowrap"
          >
            <span>{isBn ? 'সম্পূর্ণ টিম' : 'Full Team'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {departments.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs print:hidden">
          <button
            type="button"
            onClick={() => setDeptFilter('ALL')}
            className={`px-3 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
              deptFilter === 'ALL'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isBn ? 'সকল বিভাগ' : 'All Departments'} ({teamMembers.length})
          </button>
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDeptFilter(dept)}
              className={`px-3 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
                deptFilter === dept
                  ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredMembers.map((member) => (
          <MemberCard key={member.id} member={member} language={language} />
        ))}
      </div>
    </div>
  );
};
