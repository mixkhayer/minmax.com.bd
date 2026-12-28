import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Columns2,
  MessageSquarePlus,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Layers,
  Loader2,
} from 'lucide-react';
import type {
  Language,
  PublicDesignReviewPayload,
  RackDesignRevisionCategory,
} from '../../core/types';
import {
  getRevisionCategoryLabel,
  getStatusLabel,
} from '../../core/rackDesignStudio';
import { storageService } from '../../services/storageService';

interface PublicDesignReviewProps {
  token: string;
  language: Language;
  onNavigateHome?: () => void;
}

const REVISION_CATEGORIES: RackDesignRevisionCategory[] = [
  'height_levels',
  'aisle_width',
  'capacity_beam',
  'color_finish',
  'safety_guards',
  'layout_orientation',
  'other',
];

export const PublicDesignReview: React.FC<PublicDesignReviewProps> = ({
  token,
  language,
  onNavigateHome,
}) => {
  const bn = language === 'bn';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<PublicDesignReviewPayload | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<number>(0);
  const [compareMode, setCompareMode] = useState(false);

  const [mode, setMode] = useState<'revision' | 'approve'>('revision');
  const [clientName, setClientName] = useState('');
  const [category, setCategory] = useState<RackDesignRevisionCategory>('height_levels');
  const [message, setMessage] = useState('');
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    storageService
      .fetchPublicDesignReview(token)
      .then((res) => {
        if (!active) return;
        setReview(res.review);
        setClientName(res.review.clientName || '');
        setSelectedVersion(
          res.review.activeDraftVersion ||
            res.review.drafts[res.review.drafts.length - 1]?.version ||
            0,
        );
      })
      .catch((err) => {
        if (!active) return;
        setError((err as Error)?.message || 'Review link is invalid or expired.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!review) return;
    setSubmitError(null);
    setSubmitNotice(null);

    if (mode === 'revision' && !message.trim()) {
      setSubmitError(
        bn
          ? 'অনুগ্রহ করে কী কী পরিবর্তন দরকার তা স্পষ্টভাবে লিখুন।'
          : 'Please describe the requested changes before submitting.',
      );
      return;
    }
    if (mode === 'approve' && !confirmApprove) {
      setSubmitError(
        bn
          ? 'চূড়ান্ত ইঞ্জিনিয়ারিংয়ের জন্য অনুমোদনের টিক বক্সটি নিশ্চিত করুন।'
          : 'Please tick the confirmation box to approve this concept draft.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await storageService.submitPublicDesignResponse(token, {
        action: mode === 'approve' ? 'approve_draft' : 'request_revision',
        clientName: clientName.trim() || review.clientName,
        category: mode === 'revision' ? category : undefined,
        message: message.trim(),
      });
      setReview(res.review);
      setMessage('');
      setConfirmApprove(false);
      setSubmitNotice(
        mode === 'approve'
          ? bn
            ? 'ডিজাইন অনুমোদিত হয়েছে। আমাদের ডিজাইন টিম এখন চূড়ান্ত CAD ড্রইং প্রস্তুত করবে।'
            : 'Draft approved! Our engineering team will now prepare the final production CAD drawing.'
          : bn
            ? 'আপনার সংশোধনের অনুরোধ মার্কেটিং টিমের কাছে পাঠানো হয়েছে। শীঘ্রই নতুন এআই খসড়া পাবেন।'
            : 'Your revision request has been sent. We will prepare an updated watermarked draft shortly.',
      );
    } catch (err) {
      setSubmitError((err as Error)?.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
          <span>{bn ? 'ক্লায়েন্ট ডিজাইন প্রিভিউ লোড হচ্ছে...' : 'Loading design review preview...'}</span>
        </div>
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6 py-16">
        <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {bn ? 'রিভিউ লিঙ্কটি পাওয়া যায়নি' : 'Design Review Link Unavailable'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {error ||
              (bn
                ? 'এই লিঙ্কটির মেয়াদ শেষ হয়ে গেছে অথবা পরিবর্তন করা হয়েছে।'
                : 'This review link has expired or been rotated. Please ask our marketing team for a fresh link.')}
          </p>
          {onNavigateHome && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium hover:opacity-90 transition-opacity"
            >
              {bn ? 'হোম পেজে ফিরুন' : 'Return to Website'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeDraft =
    review.drafts.find((d) => d.version === selectedVersion) ||
    review.drafts[review.drafts.length - 1];
  const previousDraft =
    activeDraft && activeDraft.version > 1
      ? review.drafts.find((d) => d.version === activeDraft.version - 1) ||
        review.drafts[0]
      : null;
  const isApproved = Boolean(review.clientApprovedAt);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Summary */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">{review.jobCode}</span>
              <span aria-hidden="true">·</span>
              <span>{getStatusLabel(review.status, language)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {bn ? 'সক্রিয় সংস্করণ' : 'Active Draft'} v{review.activeDraftVersion}
              </span>
              {review.tokenExpiresAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {bn ? 'মেয়াদ:' : 'Valid until'} {review.tokenExpiresAt.slice(0, 10)}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {review.projectTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {review.companyName}
              {review.siteLocation ? ` — ${review.siteLocation}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {bn
                ? 'ওয়াটারমার্ককৃত খসড়া প্রিভিউ (চূড়ান্ত CAD নয়)'
                : 'Watermarked Concept Preview (Not for Fabrication)'}
            </span>
          </div>
        </header>

        {/* Version Toolbar + Viewer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                {review.drafts.map((d) => (
                  <button
                    key={d.version}
                    type="button"
                    onClick={() => setSelectedVersion(d.version)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedVersion === d.version
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    v{d.version}
                    {d.version === review.activeDraftVersion ? (bn ? ' (সর্বশেষ)' : ' (Latest)') : ''}
                  </button>
                ))}
              </div>

              {previousDraft && (
                <button
                  type="button"
                  onClick={() => setCompareMode((c) => !c)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    compareMode
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-500'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  {compareMode
                    ? bn
                      ? 'একক ভিউ'
                      : 'Single View'
                    : bn
                      ? `তুলনা (v${previousDraft.version} বনাম v${activeDraft?.version})`
                      : `Compare v${previousDraft.version} vs v${activeDraft?.version}`}
                </button>
              )}
            </div>

            {activeDraft ? (
              <div
                className={`grid gap-4 ${compareMode && previousDraft ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}
              >
                {compareMode && previousDraft && (
                  <figure className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        v{previousDraft.version} ({bn ? 'আগের সংস্করণ' : 'Previous'})
                      </span>
                      <span className="font-mono">{previousDraft.createdAt.slice(0, 10)}</span>
                    </div>
                    <img
                      src={previousDraft.previewUrl}
                      alt={`Rack design draft v${previousDraft.version}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto object-contain bg-slate-100 dark:bg-slate-950"
                      onContextMenu={(e) => e.preventDefault()}
                    />
                  </figure>
                )}

                <figure className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {bn ? 'খসড়া সংস্করণ' : 'Draft Version'} v{activeDraft.version} ·{' '}
                      {activeDraft.source === 'gemini_ai'
                        ? bn
                          ? 'এআই কনসেপ্ট রেন্ডার'
                          : 'AI Concept Render'
                        : activeDraft.source === 'blueprint_svg'
                          ? bn
                            ? 'ডাইমেনশনাল ব্লুপ্রিন্ট'
                            : 'Dimensional Blueprint'
                          : bn
                            ? 'আপলোডকৃত কনসেপ্ট'
                            : 'Concept Preview'}
                    </span>
                    <span className="font-mono tabular-nums">{activeDraft.createdAt.slice(0, 10)}</span>
                  </div>
                  <img
                    src={activeDraft.previewUrl}
                    alt={`Watermarked rack design preview v${activeDraft.version}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-contain bg-slate-100 dark:bg-slate-950 select-none"
                    onContextMenu={(e) => e.preventDefault()}
                  />
                  {activeDraft.revisionContext && (
                    <figcaption className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {bn ? 'পরিবর্তন নোট: ' : 'Revision applied: '}
                      </span>
                      {activeDraft.revisionContext}
                    </figcaption>
                  )}
                </figure>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-12 text-center text-sm text-slate-500">
                <Layers className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                {bn ? 'এখনও কোনো খসড়া ছবি আপলোড হয়নি।' : 'No draft previews are available yet.'}
              </div>
            )}

            {/* Technical Specification Summary */}
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {bn ? 'প্রস্তাবিত র‍্যাক স্পেসিফিকেশন' : 'Proposed Rack Specifications'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-3 gap-x-4 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'সিস্টেম' : 'System'}</div>
                  <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{review.specs.systemType}</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'কনফিগারেশন' : 'Layout'}</div>
                  <div className="font-mono font-medium tabular-nums mt-0.5">
                    {review.specs.rows}R × {review.specs.bays}B × {review.specs.levels}L
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'বে প্রস্থ × গভীরতা' : 'Bay × Depth'}</div>
                  <div className="font-mono font-medium tabular-nums mt-0.5">
                    {review.specs.bayWidthMm} × {review.specs.rackDepthMm} mm
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'উচ্চতা / আইল' : 'Height / Aisle'}</div>
                  <div className="font-mono font-medium tabular-nums mt-0.5">
                    {review.specs.clearHeightMm} / {review.specs.aisleWidthMm} mm
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'লোড প্রতি লেভেল' : 'Load / Level'}</div>
                  <div className="font-mono font-medium tabular-nums mt-0.5">
                    {review.specs.loadPerLevelKg.toLocaleString()} kg
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'স্টিল গ্রেড' : 'Steel Grade'}</div>
                  <div className="font-mono font-medium mt-0.5">{review.specs.steelGrade}</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'ডেকিং' : 'Decking'}</div>
                  <div className="font-medium mt-0.5">{review.specs.deckingType}</div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{bn ? 'রঙ ও ফিনিশ' : 'Finish'}</div>
                  <div className="font-medium mt-0.5 truncate" title={review.specs.finishColor}>
                    {review.specs.finishColor}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Response & History Column */}
          <aside className="lg:col-span-4 space-y-5">
            {isApproved && (
              <div className="border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{bn ? 'ডিজাইন চূড়ান্তভাবে অনুমোদিত' : 'Design Draft Approved'}</span>
                </div>
                <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
                  {bn
                    ? `${review.clientApprovedByName} সংস্করণ v${review.clientApprovedVersion} অনুমোদন করেছেন (${review.clientApprovedAt?.slice(0, 10)})। এখন আমাদের ইঞ্জিনিয়ারিং টিম চূড়ান্ত CAD ও কস্টিং প্রস্তুত করছে।`
                    : `Approved by ${review.clientApprovedByName} on draft v${review.clientApprovedVersion} (${review.clientApprovedAt?.slice(0, 10)}). Forwarded to Design Engineering for final CAD & quotation.`}
                </p>
              </div>
            )}

            {review.approvedCustomerOffer && (
              <div
                data-testid="client-approved-offer-card"
                className="border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
              >
                <div className="space-y-0.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    {bn ? 'এমডি অনুমোদিত অফিসিয়াল কোটেশন' : 'MD-Approved Official Quotation'}
                  </div>
                  <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                    ৳{Math.round(review.approvedCustomerOffer.grandTotalBdt).toLocaleString('en-US')}
                  </div>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">{bn ? 'বেস প্রাইস' : 'Quoted Price'}</dt>
                    <dd className="font-mono tabular-nums">৳{Math.round(review.approvedCustomerOffer.quotedSubtotalBdt).toLocaleString('en-US')}</dd>
                  </div>
                  {review.approvedCustomerOffer.discountBdt > 0 && (
                    <div className="flex justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                      <dt>{bn ? 'অনুমোদিত ছাড়' : 'Approved Discount'} ({review.approvedCustomerOffer.discountPct.toFixed(1)}%)</dt>
                      <dd className="font-mono tabular-nums">-৳{Math.round(review.approvedCustomerOffer.discountBdt).toLocaleString('en-US')}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">{bn ? `ভ্যাট (${review.approvedCustomerOffer.vatPct}%)` : `VAT (${review.approvedCustomerOffer.vatPct}%)`}</dt>
                    <dd className="font-mono tabular-nums">৳{Math.round(review.approvedCustomerOffer.vatAmountBdt).toLocaleString('en-US')}</dd>
                  </div>
                  <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <dt className="text-slate-500">{bn ? 'ডেলিভারি সময়' : 'Estimated Delivery'}</dt>
                    <dd className="font-medium">{review.approvedCustomerOffer.deliveryDays} {bn ? 'দিন' : 'days'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">{bn ? 'মেয়াদ' : 'Offer Validity'}</dt>
                    <dd className="font-medium">{review.approvedCustomerOffer.validityDays} {bn ? 'দিন' : 'days'}</dd>
                  </div>
                </dl>
                {review.approvedCustomerOffer.paymentTerms && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {review.approvedCustomerOffer.paymentTerms}
                  </p>
                )}
              </div>
            )}

            {!isApproved && (
              <form
                onSubmit={handleSubmit}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setMode('revision')}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors ${
                      mode === 'revision'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    {bn ? 'সংশোধন চান' : 'Request Revision'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('approve')}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors ${
                      mode === 'approve'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {bn ? 'অনুমোদন দিন' : 'Approve Draft'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {bn ? 'আপনার নাম' : 'Your Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    placeholder={bn ? 'পূর্ণ নাম লিখুন' : 'Authorized reviewer name'}
                  />
                </div>

                {mode === 'revision' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {bn ? 'কোন অংশে পরিবর্তন দরকার?' : 'Revision Area'}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as RackDesignRevisionCategory)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    >
                      {REVISION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {getRevisionCategoryLabel(c, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {mode === 'revision'
                      ? bn
                        ? 'সংশোধনের বিস্তারিত নির্দেশনা'
                        : 'Revision Instructions'
                      : bn
                        ? 'ঐচ্ছিক মন্তব্য'
                        : 'Optional Approval Note'}
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required={mode === 'revision'}
                    placeholder={
                      mode === 'revision'
                        ? bn
                          ? 'যেমন: লেভেল ৪ থেকে ৫ করুন, আইল প্রস্থ ৩.৫ মিটার রাখুন, রঙ নীল-হলুদ করুন...'
                          : 'Example: Increase beam levels from 4 to 5, widen aisle to 3500 mm, change beam color to yellow...'
                        : bn
                          ? 'যেকোনো চূড়ান্ত নির্দেশনা...'
                          : 'Any final remark for the engineering team...'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                {mode === 'approve' && (
                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmApprove}
                      onChange={(e) => setConfirmApprove(e.target.checked)}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <span>
                      {bn
                        ? `আমি খসড়া সংস্করণ v${review.activeDraftVersion} অনুমোদন করছি এবং চূড়ান্ত ইঞ্জিনিয়ারিং ও কোটেশনের জন্য পাঠানোর সম্মতি দিচ্ছি।`
                        : `I approve concept draft v${review.activeDraftVersion} to proceed to final CAD engineering and commercial costing.`}
                    </span>
                  </label>
                )}

                {submitError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{submitError}</p>
                )}
                {submitNotice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{submitNotice}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium text-white transition-colors inline-flex items-center justify-center gap-2 ${
                    mode === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-slate-900 dark:bg-amber-600 hover:opacity-90'
                  } disabled:opacity-50`}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'approve'
                    ? bn
                      ? 'ডিজাইন অনুমোদন নিশ্চিত করুন'
                      : 'Confirm Draft Approval'
                    : bn
                      ? 'সংশোধন অনুরোধ পাঠান'
                      : 'Submit Revision Request'}
                </button>
              </form>
            )}

            {/* Review History */}
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                {bn ? 'রিভিউ ইতিহাস' : 'Review History'}
              </h3>
              {review.feedbackLog.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {bn ? 'এখনও কোনো মন্তব্য নেই।' : 'No comments submitted yet.'}
                </p>
              ) : (
                <ul className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {[...review.feedbackLog].reverse().map((fb) => (
                    <li key={fb.id} className="pt-3 first:pt-0 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{fb.actorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>v{fb.version}</span>
                        {fb.category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{getRevisionCategoryLabel(fb.category, language)}</span>
                          </>
                        )}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{fb.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
