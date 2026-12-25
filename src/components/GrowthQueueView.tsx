import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  XCircle,
} from 'lucide-react';
import { Language } from '../core/types';
import {
  GrowthDraftKind,
  GrowthDraftRecord,
  formatReportMonthLabel,
  getAvailableMilestoneMonths,
  normalizeReportMonth,
} from '../core/growthQueue';
import { GrowthOverviewPayload, storageService } from '../services/storageService';
import {
  generateAndDownloadGrowthPdf,
  triggerGrowthCsvDownload,
} from '../lib/growthReportPdfExporter';

interface GrowthQueueViewProps {
  language: Language;
}

const DRAFT_KIND_LABELS: Record<GrowthDraftKind, string> = {
  linkedin_post: 'LinkedIn Post Draft',
  blog_article: 'Technical Blog Article',
  research_note: 'Internal Research Note',
};

const STATE_BADGE_MAP = {
  ready_growth: {
    label: 'Ready / Growth State',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  focused_on_tasks: {
    label: 'Focused on Active Tasks',
    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  outside_office_hours: {
    label: 'Outside Office Hours',
    cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
  opted_out: {
    label: 'Opted Out (Paused)',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
} as const;

export const GrowthQueueView: React.FC<GrowthQueueViewProps> = ({ language }) => {
  const [overview, setOverview] = useState<GrowthOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [draftKind, setDraftKind] = useState<GrowthDraftKind>('linkedin_post');
  const [draftTopic, setDraftTopic] = useState('');
  const [submittingDraft, setSubmittingDraft] = useState(false);

  const [expandedTrainingId, setExpandedTrainingId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reportMonth, setReportMonth] = useState<string>(() => normalizeReportMonth());
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'csv' | null>(null);
  const [lastExportMeta, setLastExportMeta] = useState<{
    reportId: string;
    monthLabel: string;
    signatureShort: string;
    format: 'PDF' | 'CSV';
  } | null>(null);

  const handleExportMonthlyReport = async (format: 'pdf' | 'csv') => {
    setExportingFormat(format);
    setError(null);
    setNotice(null);
    try {
      const signedReport = await storageService.fetchGrowthMonthlyReport(reportMonth);
      if (format === 'pdf') {
        await generateAndDownloadGrowthPdf(signedReport);
      } else {
        triggerGrowthCsvDownload(signedReport);
      }
      setLastExportMeta({
        reportId: signedReport.reportId,
        monthLabel: signedReport.monthLabel,
        signatureShort: signedReport.signatureShort,
        format: format === 'pdf' ? 'PDF' : 'CSV',
      });
      setNotice(
        `Signed ${format.toUpperCase()} report downloaded (${signedReport.reportId} · HMAC-SHA256 ${signedReport.signatureShort}).`
      );
    } catch (err: any) {
      setError(err?.message || `Unable to export signed ${format.toUpperCase()} report.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.fetchGrowthOverview();
      setOverview(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Growth Queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleToggleOptIn = async () => {
    if (!overview) return;
    setBusyId('opt-in');
    setNotice(null);
    setError(null);
    try {
      const next = await storageService.updateGrowthOptIn(!overview.optInEnabled);
      setOverview(next);
      setNotice(
        next.optInEnabled
          ? 'Opt-in coaching enabled for office hours (09:00–17:00 Asia/Dhaka).'
          : 'Opt-in coaching paused. No penalties or monitoring apply.'
      );
    } catch (err: any) {
      setError(err?.message || 'Could not update preference.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteTraining = async (trainingId: string) => {
    setBusyId(trainingId);
    setNotice(null);
    setError(null);
    try {
      const res = await storageService.completeGrowthTraining(trainingId);
      setOverview(res.overview);
      setNotice(
        res.alreadyCompleted
          ? 'This micro-training is already recorded on your milestone ledger.'
          : `Micro-training completed! +${res.awardedPoints} growth points recorded.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to record micro-training.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftTopic.trim().length < 3) {
      setError('Enter a short topic (at least 3 characters).');
      return;
    }
    setSubmittingDraft(true);
    setNotice(null);
    setError(null);
    try {
      const res = await storageService.createGrowthDraft({
        kind: draftKind,
        topic: draftTopic.trim(),
      });
      setOverview(res.overview);
      setDraftTopic('');
      setNotice(
        'Draft saved and routed to the Marketing / MD approval queue. It will never auto-publish externally.'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to create draft.');
    } finally {
      setSubmittingDraft(false);
    }
  };

  const handleReviewDraft = async (
    draft: GrowthDraftRecord,
    action: 'approve' | 'return' | 'reject'
  ) => {
    setBusyId(`rev-${draft.id}`);
    setNotice(null);
    setError(null);
    try {
      const res = await storageService.reviewGrowthDraft(draft.id, {
        action,
        note: reviewNotes[draft.id] || '',
      });
      setOverview(res.overview);
      setNotice(
        action === 'approve'
          ? `Approved "${draft.title}" (+35 pts awarded to ${draft.authorName}).`
          : `Draft marked as ${action}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to review draft.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="p-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading Ethical AI Growth Queue…
        </div>
      </div>
    );
  }

  const stateMeta = overview
    ? STATE_BADGE_MAP[overview.transparency.state]
    : STATE_BADGE_MAP.outside_office_hours;

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bento Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Anti-Surveillance Governance · Opt-In Only</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {language === 'bn'
              ? 'নৈতিক এআই কোচিং ও গ্রোথ কিউ'
              : 'Ethical AI Coaching & Growth Queue'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Supportive, voluntary skill growth during office hours (09:00–17:00, Asia/Dhaka) when your assigned task queue is empty. Zero keystroke, mouse, tab, or screen-idle tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {overview && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${stateMeta.cls}`}
            >
              <Clock className="w-3.5 h-3.5" />
              {stateMeta.label}
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleOptIn}
            disabled={busyId === 'opt-in' || !overview}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-canvas)] text-sm font-semibold text-[var(--text-primary)] transition disabled:opacity-60"
          >
            {overview?.optInEnabled ? (
              <ToggleRight className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ToggleLeft className="w-5 h-5 text-[var(--text-secondary)]" />
            )}
            <span>{overview?.optInEnabled ? 'Opt-In: ON' : 'Opt-In: OFF'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-canvas)] text-[var(--text-secondary)]"
            aria-label="Refresh Growth Queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Points Summary Bento Grid */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Award className="w-4 h-4 text-amber-500" />
              Total Growth Points
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums">
              {overview.summary.totalPoints}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              Verified milestones only
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <CheckCircle2 className="w-4 h-4 text-sky-500" />
              Completed Tasks
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums">
              {overview.summary.completedTasksPoints}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {overview.summary.completedTasksCount} verified task(s)
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              SOP Micro-Trainings
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums">
              {overview.summary.sopTrainingPoints}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {overview.summary.sopTrainingCount} completed module(s)
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Sparkles className="w-4 h-4 text-violet-500" />
              Approved Drafts
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums">
              {overview.summary.approvedDraftPoints}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {overview.summary.approvedDraftCount} human-approved
            </div>
          </div>
        </div>
      )}

      {/* Transparency Audit Card */}
      {overview && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-[var(--brand-interactive)]" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Your Transparency Ledger (Exact Data Used)
              </h2>
            </div>
            <span className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
              {overview.transparency.dhakaTimeLabel} · Window {overview.transparency.officeHoursWindow} · Open Tasks: {overview.transparency.openAssignedTasksCount}
            </span>
          </div>

          <p className="text-sm text-[var(--text-secondary)]">{overview.transparency.explanation}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Allowed Signals ONLY
              </div>
              <ul className="space-y-1.5 text-sm text-[var(--text-primary)]">
                {overview.transparency.allowedSignalsUsed.map((sig) => (
                  <li key={sig} className="flex items-start gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Strictly Blocked (Never Tracked)
              </div>
              <ul className="space-y-1.5 text-sm text-[var(--text-primary)]">
                {overview.transparency.blockedSurveillanceSignals.map((sig) => (
                  <li key={sig} className="flex items-start gap-2">
                    <span className="text-rose-600 dark:text-rose-400 font-bold">×</span>
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* SOP Micro-Trainings + Draft Studio */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-500" />
                Optional SOP &amp; Skill Micro-Trainings
              </h2>
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                {overview.completedTrainingIds.length}/{overview.trainings.length} Done
              </span>
            </div>

            <div className="space-y-3">
              {overview.trainings.map((mod) => {
                const done = overview.completedTrainingIds.includes(mod.id);
                const expanded = expandedTrainingId === mod.id;
                return (
                  <div
                    key={mod.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span className="font-mono font-semibold text-[var(--text-primary)]">
                            {mod.code}
                          </span>
                          <span>·</span>
                          <span>{mod.departmentTag}</span>
                          <span>·</span>
                          <span className="tabular-nums">{mod.durationMin} min</span>
                          <span>·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            +{mod.points} pts
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {language === 'bn' ? mod.titleBn : mod.titleEn}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">{mod.summary}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedTrainingId(expanded ? null : mod.id)}
                          className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
                        >
                          {expanded ? 'Hide' : 'Read'}
                        </button>
                        <button
                          type="button"
                          disabled={done || busyId === mod.id}
                          onClick={() => void handleCompleteTraining(mod.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            done
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 cursor-default'
                              : 'bg-[var(--brand-interactive)] text-white hover:opacity-90 disabled:opacity-60'
                          }`}
                        >
                          {done ? 'Completed' : busyId === mod.id ? 'Saving…' : 'Mark Done'}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <ul className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-primary)]">
                        {mod.keyTakeaways.map((tip) => (
                          <li key={tip} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Human-in-the-Loop Content Draft Studio */}
          <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                <FileText className="w-5 h-5 text-violet-500" />
                Draft Studio (Human Gate)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Generate structured drafts routed exclusively to the Marketing / MD approval queue. Nothing ever auto-publishes externally.
              </p>
            </div>

            <form onSubmit={handleSubmitDraft} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Draft Type
                </label>
                <select
                  value={draftKind}
                  onChange={(e) => setDraftKind(e.target.value as GrowthDraftKind)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="linkedin_post">LinkedIn Post (+35 pts if approved)</option>
                  <option value="blog_article">Technical Blog Article (+35 pts if approved)</option>
                  <option value="research_note">Internal Research Note (+35 pts if approved)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Topic / Engineering Focus
                </label>
                <input
                  type="text"
                  value={draftTopic}
                  onChange={(e) => setDraftTopic(e.target.value)}
                  placeholder="e.g. Pallet rack upright anchor inspection"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  maxLength={180}
                />
              </div>
              <button
                type="submit"
                disabled={submittingDraft}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--brand-interactive)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submittingDraft ? 'Submitting to Queue…' : 'Send Draft to Marketing / MD Gate'}
              </button>
            </form>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                My Submitted Drafts ({overview.myDrafts.length})
              </div>
              {overview.myDrafts.length === 0 ? (
                <div className="text-xs text-[var(--text-secondary)] py-3">
                  No drafts submitted yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {overview.myDrafts.slice(0, 6).map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {d.title}
                        </span>
                        <span
                          className={`gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold uppercase shrink-0 mm-approval-badge-hover ${
                            d.status === 'approved'
                              ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 mm-approval-badge-emerald'
                              : d.status === 'pending_review'
                              ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300 mm-pending-badge-pulse mm-approval-badge-amber'
                              : 'border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300 mm-approval-badge-rose'
                          }`}
                        >
                          {d.status === 'pending_review' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mm-pending-dot-pulse shrink-0" aria-hidden="true" />
                          )}
                          {d.status === 'pending_review' ? 'Pending Gate' : d.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {DRAFT_KIND_LABELS[d.kind]} · Gate: MARKETING / MD
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Marketing / MD Human-in-the-Loop Approval Gate */}
      {overview && overview.canReviewDrafts && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--brand-interactive)]" />
              Marketing / MD Human Approval Queue ({overview.reviewQueue.length})
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Manual review required before external use
            </span>
          </div>

          {overview.reviewQueue.length === 0 ? (
            <div className="text-sm text-[var(--text-secondary)] py-2">
              No drafts are waiting for review right now.
            </div>
          ) : (
            <div className="space-y-4">
              {overview.reviewQueue.map((draft) => (
                <div
                  key={draft.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        {draft.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        By {draft.authorName} ({draft.authorRole}) · {DRAFT_KIND_LABELS[draft.kind]}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 w-fit">
                      Pending Human Approval
                    </span>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-3">
                    {draft.content}
                  </pre>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={reviewNotes[draft.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [draft.id]: e.target.value }))
                      }
                      placeholder="Optional reviewer note…"
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      disabled={busyId === `rev-${draft.id}`}
                      onClick={() => void handleReviewDraft(draft, 'approve')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve (+35 pts)
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `rev-${draft.id}`}
                      onClick={() => void handleReviewDraft(draft, 'return')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--surface-canvas)] disabled:opacity-60"
                    >
                      Return
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `rev-${draft.id}`}
                      onClick={() => void handleReviewDraft(draft, 'reject')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600/90 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approved Milestones Ledger & Signed Monthly Report Export */}
      {overview && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Completed Milestones Ledger (No Raw Idle Logs Stored)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Export your monthly verified milestones as an HMAC-SHA256 signed PDF (with QR seal) or CSV report.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select report month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] tabular-nums"
              >
                {getAvailableMilestoneMonths(overview.milestones).map((m) => (
                  <option key={m} value={m}>
                    {formatReportMonthLabel(m)} ({m})
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="export-growth-pdf"
                disabled={exportingFormat !== null}
                onClick={() => void handleExportMonthlyReport('pdf')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingFormat === 'pdf' ? 'Signing PDF…' : 'Export Signed PDF'}
              </button>
              <button
                type="button"
                data-testid="export-growth-csv"
                disabled={exportingFormat !== null}
                onClick={() => void handleExportMonthlyReport('csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--surface-canvas)] disabled:opacity-60 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {exportingFormat === 'csv' ? 'Signing CSV…' : 'Export Signed CSV'}
              </button>
            </div>
          </div>

          {lastExportMeta && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Latest Signed {lastExportMeta.format}: {lastExportMeta.reportId} ({lastExportMeta.monthLabel})
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                HMAC-SHA256: {lastExportMeta.signatureShort}
              </span>
            </div>
          )}

          {overview.milestones.length === 0 ? (
            <div className="text-sm text-[var(--text-secondary)]">
              Complete an SOP micro-training, finish an assigned workflow approval, or get a draft approved to record your first milestone.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {overview.milestones.slice(0, 10).map((m) => (
                <div
                  key={m.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">{m.title}</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Verified by {m.verifiedBy} · {new Date(m.completedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-lg tabular-nums w-fit">
                    +{m.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
