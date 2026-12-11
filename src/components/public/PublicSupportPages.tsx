import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  BrochureAsset,
  ComplaintSeverity,
  Language,
  PublicSitePayload,
} from '../../core/types';
import { formatDateDDMMYYYY } from '../../core/locale';
import { formatComplaintStatusLabel } from '../../core/publicPortal';
import { storageService } from '../../services/storageService';

interface SupportPageProps {
  route: string;
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
}

export const PublicSupportPages: React.FC<SupportPageProps> = ({
  route,
  siteData,
  language,
  onNavigate,
}) => {
  const {
    companyProfile,
    caseStudies,
    certificates,
    blogArticles,
    siteSettings,
  } = siteData;
  const brochures = siteData.brochures || [];
  const manufacturingStages = siteData.manufacturingStages || [];

  // Filter / modal state for Projects & Blog
  const [industryFilter, setIndustryFilter] = useState('ALL');
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(null);

  // Consultation booking state (/consultation)
  const slots = siteSettings.consultationSlots?.length
    ? siteSettings.consultationSlots
    : ['10:00 AM – 11:00 AM', '12:00 PM – 01:00 PM', '03:00 PM – 04:00 PM'];
  const [consultForm, setConsultForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    country: 'Bangladesh',
    consultationType: 'On-Site Warehouse Engineering Audit',
    preferredDate: '',
    preferredSlot: slots[0],
    warehouseAreaSqft: '',
    notes: '',
    consentGiven: false,
    website_hp: '',
  });
  const [consultBusy, setConsultBusy] = useState(false);
  const [consultRef, setConsultRef] = useState<string | null>(null);
  const [consultErr, setConsultErr] = useState<string | null>(null);

  // Customer Complaints state (/complaints)
  const [complaintForm, setComplaintForm] = useState({
    customerName: '',
    companyName: '',
    email: '',
    phone: '',
    orderOrQuoteRef: '',
    category: 'Coating & Finish',
    severity: 'medium' as ComplaintSeverity,
    subject: '',
    description: '',
    consentGiven: false,
    website_hp: '',
  });
  const [cmpBusy, setCmpBusy] = useState(false);
  const [cmpTicketResult, setCmpTicketResult] = useState<string | null>(null);
  const [cmpErr, setCmpErr] = useState<string | null>(null);

  const [lookupTicket, setLookupTicket] = useState('CMP-2026-0201');
  const [lookupContact, setLookupContact] = useState('ops@apexcold.example');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    ticketNumber: string;
    subject: string;
    category: string;
    severity: ComplaintSeverity;
    status: string;
    assignedDepartment: string;
    resolutionNote: string;
    resolvedAt: string | null;
    updatedAt: string;
  } | null>(null);
  const [lookupErr, setLookupErr] = useState<string | null>(null);
  const [downloadBanner, setDownloadBanner] = useState<string | null>(null);

  const industriesList = useMemo(
    () => Array.from(new Set(caseStudies.map((c) => c.industry))),
    [caseStudies]
  );

  async function handleDownloadBrochure(item: BrochureAsset) {
    setDownloadBanner(null);
    await storageService.trackBrochureDownload(item.id);
    if (item.fileDataUrl) {
      const a = document.createElement('a');
      a.href = item.fileDataUrl;
      a.download = item.fileName || `${item.code}.pdf`;
      a.click();
      setDownloadBanner(`Downloading "${item.titleEn}" (${item.version}).`);
      return;
    }
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFillColor(16, 42, 76);
    doc.rect(0, 0, 595, 86, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text('MinMax Family — Technical Brochure', 40, 42);
    doc.setFontSize(10);
    doc.text(`${companyProfile.mainLegalEntity} · ${companyProfile.isoCertification}`, 40, 64);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(15);
    doc.text(item.titleEn, 40, 125, { maxWidth: 515 });
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Document Code: ${item.code}   |   Category: ${item.category}   |   Release: ${item.version}`, 40, 162);
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(11);
    doc.text(item.summaryEn, 40, 198, { maxWidth: 515, lineHeightFactor: 1.5 });
    if (item.technicalSpecsSummary) {
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`Technical Specifications: ${item.technicalSpecsSummary}`, 40, 260, {
        maxWidth: 515,
        lineHeightFactor: 1.4,
      });
    }
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Head Office: ${companyProfile.hqAddress}`, 40, 325, { maxWidth: 515 });
    doc.text(`Factory: ${companyProfile.factoryAddress}`, 40, 345, { maxWidth: 515 });
    doc.text(`Hotline: ${companyProfile.hotline}   |   Email: ${companyProfile.emails.info}`, 40, 365);
    doc.save(item.fileName || `${item.code}.pdf`);
    setDownloadBanner(`Generated and downloaded PDF brochure pack "${item.titleEn}".`);
  }

  async function submitConsultation(e: React.FormEvent) {
    e.preventDefault();
    setConsultBusy(true);
    setConsultErr(null);
    setConsultRef(null);
    try {
      const summary = `${consultForm.consultationType} · ${consultForm.preferredDate} (${consultForm.preferredSlot})${
        consultForm.warehouseAreaSqft ? ` · Area: ${consultForm.warehouseAreaSqft} sqft` : ''
      }`;
      const res = await storageService.submitPublicLead({
        source: 'consultation',
        name: consultForm.name,
        companyName: consultForm.companyName,
        email: consultForm.email,
        phone: consultForm.phone,
        country: consultForm.country,
        productInterest: consultForm.consultationType,
        configSummary: summary,
        notes: consultForm.notes,
        consentGiven: consultForm.consentGiven,
        website_hp: consultForm.website_hp,
        preferredDate: consultForm.preferredDate,
        preferredSlot: consultForm.preferredSlot,
        consultationType: consultForm.consultationType,
        warehouseAreaSqft: consultForm.warehouseAreaSqft,
      });
      setConsultRef(res.leadNumber);
    } catch (err) {
      setConsultErr((err as Error).message);
    } finally {
      setConsultBusy(false);
    }
  }

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setCmpBusy(true);
    setCmpErr(null);
    setCmpTicketResult(null);
    try {
      const res = await storageService.submitPublicComplaint(complaintForm);
      setCmpTicketResult(res.ticketNumber);
      setLookupTicket(res.ticketNumber);
      setLookupContact(complaintForm.email || complaintForm.phone);
    } catch (err) {
      setCmpErr((err as Error).message);
    } finally {
      setCmpBusy(false);
    }
  }

  async function checkComplaintStatus(e: React.FormEvent) {
    e.preventDefault();
    setLookupBusy(true);
    setLookupErr(null);
    try {
      const res = await storageService.lookupComplaintStatus(lookupTicket, lookupContact);
      setLookupResult(res.complaint);
    } catch (err) {
      setLookupErr((err as Error).message);
      setLookupResult(null);
    } finally {
      setLookupBusy(false);
    }
  }

  // 1. /projects, /case-studies, /gallery
  if (route === '/projects' || route === '/case-studies' || route === '/gallery') {
    const isCaseStudies = route === '/case-studies';
    const filteredStudies =
      industryFilter === 'ALL'
        ? caseStudies
        : caseStudies.filter((cs) => cs.industry === industryFilter);

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-[var(--brand-interactive)]">
              {companyProfile.completedProjects} Completed Projects Across Logistics, RMG &amp; Pharma
            </div>
            <h1 className="text-3xl font-display font-bold mt-1">
              {route === '/gallery'
                ? 'Installation & Factory Media Gallery'
                : isCaseStudies
                ? 'Engineering Case Studies'
                : 'Projects Portfolio'}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isCaseStudies ? '/projects' : '/case-studies')}
            className="px-3.5 py-2 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] whitespace-nowrap"
          >
            {isCaseStudies ? 'View Full Projects Portfolio →' : 'View Detailed Case Studies →'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIndustryFilter('ALL')}
            className={`px-3 py-1.5 rounded border whitespace-nowrap ${
              industryFilter === 'ALL'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] font-semibold'
                : 'border-[var(--border-subtle)] hover:border-[var(--brand-interactive)]'
            }`}
          >
            All Sectors ({caseStudies.length})
          </button>
          {industriesList.map((ind) => (
            <button
              key={ind}
              type="button"
              onClick={() => setIndustryFilter(ind)}
              className={`px-3 py-1.5 rounded border whitespace-nowrap ${
                industryFilter === ind
                  ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] font-semibold'
                  : 'border-[var(--border-subtle)] hover:border-[var(--brand-interactive)]'
              }`}
            >
              {ind}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredStudies.map((cs) => (
            <article
              key={cs.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden"
            >
              <div className="h-44 bg-zinc-100 dark:bg-zinc-900 flex flex-col items-center justify-center text-xs text-zinc-500 gap-1">
                <ImageIcon className="w-6 h-6 text-zinc-400" aria-hidden="true" />
                <span>Site Documentation Slot · {cs.location}</span>
              </div>
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-[var(--brand-interactive)]">
                  <span>{cs.industry}</span>
                  <span>{cs.durationDays}</span>
                </div>
                <h2 className="text-lg font-display font-bold">
                  {language === 'bn' ? cs.titleBn : cs.titleEn}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {language === 'bn' ? cs.summaryBn : cs.summaryEn}
                </p>
                <div className="pt-2 flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    Outcome: {cs.storageGainMetric}
                  </span>
                  {cs.isPlaceholder && (
                    <span className="font-mono text-[11px] text-amber-500">Placeholder – verify</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  // 2. /quality — Quality Assurance
  if (route === '/quality') {
    const qcPolicy =
      language === 'bn'
        ? siteSettings.qualityPolicyBn || companyProfile.summaryBn
        : siteSettings.qualityPolicyEn ||
          'Zero uninspected steel coils enter roll forming. Every batch passes weld inspection, 7-tank chemical pre-treatment pH logs, and DFT coating checks.';

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{companyProfile.isoCertification} Quality Management</span>
            </div>
            <h1 className="text-3xl font-display font-bold">Quality Assurance &amp; Testing</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">{qcPolicy}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/complaints')}
            className="px-4 py-2 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] whitespace-nowrap"
          >
            After-Sales QC &amp; Complaints Desk →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cert.code}</span>
                </div>
                <h2 className="text-sm font-bold">{language === 'bn' ? cert.titleBn : cert.titleEn}</h2>
                <div className="text-xs text-zinc-500">
                  Issuer: {cert.issuer} · Valid: {cert.validUntil}
                </div>
              </div>
              <span
                className={`text-[11px] font-mono shrink-0 ${
                  cert.status === 'verified' ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {cert.status}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <h2 className="text-xl font-display font-bold">In-Line Factory QC Checkpoints</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {manufacturingStages.map((st) => (
              <div
                key={st.id}
                className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5"
              >
                <div className="font-mono font-bold text-[var(--brand-interactive)]">STAGE {st.step}</div>
                <div className="font-semibold text-sm">{language === 'bn' ? st.nameBn : st.nameEn}</div>
                <div className="text-emerald-600 dark:text-emerald-400 font-mono">{st.qcCheckpoint}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 3. /blog — Blog & Insights
  if (route === '/blog') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-5 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Technical Knowledge Base · ERP CMS Synced</span>
          </div>
          <h1 className="text-3xl font-display font-bold">Blog &amp; Engineering Insights</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Practical specification notes, safety checklists, and warehouse engineering guides published directly from MinMax ERP.
          </p>
        </div>

        <div className="space-y-5">
          {blogArticles.map((art) => {
            const isOpen = expandedArticleId === art.id;
            return (
              <article
                key={art.id}
                className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3"
              >
                <div className="text-xs font-mono text-zinc-500">
                  {formatDateDDMMYYYY(art.publishedAt)} · {art.authorName}
                </div>
                <h2 className="text-xl font-display font-bold">
                  {language === 'bn' ? art.titleBn : art.titleEn}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {isOpen ? art.bodyEn : language === 'bn' ? art.excerptBn : art.excerptEn}
                </p>
                <button
                  type="button"
                  onClick={() => setExpandedArticleId(isOpen ? null : art.id)}
                  className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline"
                >
                  {isOpen ? 'Collapse Article ▲' : 'Read Full Technical Guide →'}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. /brochures — Download Brochure
  if (route === '/brochures') {
    if (siteSettings.showBrochuresPage === false) {
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
          <h1 className="text-2xl font-display font-bold">Download Brochure</h1>
          <p className="text-sm text-zinc-500">
            Brochure downloads are currently disabled via ERP Website CMS.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
          >
            Request Brochure via Contact Desk
          </button>
        </div>
      );
    }
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="border-b border-[var(--border-subtle)] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-[var(--brand-interactive)]">
              ERP Brochure Vault · Version Controlled Packs
            </div>
            <h1 className="text-3xl font-display font-bold mt-1">
              Download Brochure &amp; Technical Specifications
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1">
              Download corporate brochures, pallet load catalogs, mezzanine planning guides, and QC audit checklists.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="px-3.5 py-2 text-xs font-semibold rounded border border-[var(--border-subtle)] hover:border-[var(--brand-interactive)] whitespace-nowrap"
          >
            Browse Product Catalog →
          </button>
        </div>

        {downloadBanner && (
          <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
            {downloadBanner}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {brochures.map((doc) => (
            <article
              key={doc.id}
              className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[var(--brand-interactive)] font-semibold">{doc.category}</span>
                  <span className="text-zinc-500">
                    {doc.version} · {doc.fileSizeLabel}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-[var(--brand-interactive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <h2 className="text-sm font-display font-bold">
                    {language === 'bn' ? doc.titleBn : doc.titleEn}
                  </h2>
                </div>
                <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {language === 'bn' ? doc.summaryBn : doc.summaryEn}
                </p>
                {doc.technicalSpecsSummary && (
                  <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 pt-1">
                    Specs: {doc.technicalSpecsSummary}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {doc.downloadCount} downloads · {doc.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleDownloadBrochure(doc)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  // 5. /consultation — Book a Consultation
  if (route === '/consultation') {
    if (siteSettings.showConsultationBooking === false) {
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
          <h1 className="text-2xl font-display font-bold">Book a Consultation</h1>
          <p className="text-sm text-zinc-500">
            Online consultation scheduling is currently paused in ERP Website CMS.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/contact')}
            className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
          >
            Reach Sales Engineering Desk
          </button>
        </div>
      );
    }
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-[var(--border-subtle)] pb-5 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Calendar className="w-4 h-4" aria-hidden="true" />
            <span>Direct Engineering Calendar · CRM Linked</span>
          </div>
          <h1 className="text-3xl font-display font-bold">Book a Warehouse Engineering Consultation</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Schedule an online CAD walkthrough, warehouse floor laser inspection, or Gazipur plant tour directly with MinMax engineers.
          </p>
        </div>

        {consultRef ? (
          <div className="p-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-display font-bold">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              <span>Consultation Scheduled in MinMax ERP CRM!</span>
            </div>
            <p className="text-xs">
              Booking Reference: <strong className="font-mono">{consultRef}</strong> for{' '}
              <strong>{consultForm.preferredDate}</strong> ({consultForm.preferredSlot}). Our engineering sales lead will confirm shortly.
            </p>
          </div>
        ) : (
          <form
            onSubmit={submitConsultation}
            className="p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
          >
            <label className="space-y-1">
              <span className="text-zinc-500">Your Full Name *</span>
              <input
                required
                value={consultForm.name}
                onChange={(e) => setConsultForm({ ...consultForm, name: e.target.value })}
                placeholder="e.g. Tariqul Islam"
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Company / Warehouse Name</span>
              <input
                value={consultForm.companyName}
                onChange={(e) => setConsultForm({ ...consultForm, companyName: e.target.value })}
                placeholder="e.g. Padma 3PL Logistics"
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Business Email *</span>
              <input
                required
                type="email"
                value={consultForm.email}
                onChange={(e) => setConsultForm({ ...consultForm, email: e.target.value })}
                placeholder="name@company.com"
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Phone / WhatsApp *</span>
              <input
                required
                value={consultForm.phone}
                onChange={(e) => setConsultForm({ ...consultForm, phone: e.target.value })}
                placeholder="+88017..."
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Consultation Format</span>
              <select
                value={consultForm.consultationType}
                onChange={(e) => setConsultForm({ ...consultForm, consultationType: e.target.value })}
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                <option value="On-Site Warehouse Engineering Audit">On-Site Warehouse Engineering Audit</option>
                <option value="Online CAD & Load Consultation">Online CAD &amp; Load Consultation</option>
                <option value="Hotapara Gazipur Plant Inspection Visit">Hotapara Gazipur Plant Inspection Visit</option>
                <option value="Annual SEMA Rack Safety Audit">Annual SEMA Rack Safety Audit</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Approx. Floor Area (sq. ft.)</span>
              <input
                value={consultForm.warehouseAreaSqft}
                onChange={(e) => setConsultForm({ ...consultForm, warehouseAreaSqft: e.target.value })}
                placeholder="e.g. 25,000"
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Preferred Date *</span>
              <input
                required
                type="date"
                value={consultForm.preferredDate}
                onChange={(e) => setConsultForm({ ...consultForm, preferredDate: e.target.value })}
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Time Slot (ERP Configurable)</span>
              <select
                value={consultForm.preferredSlot}
                onChange={(e) => setConsultForm({ ...consultForm, preferredSlot: e.target.value })}
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                {slots.map((sl) => (
                  <option key={sl} value={sl}>
                    {sl}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="text-zinc-500">Project Scope / Pallet Weight / Aisle Constraints</span>
              <textarea
                rows={3}
                value={consultForm.notes}
                onChange={(e) => setConsultForm({ ...consultForm, notes: e.target.value })}
                placeholder="Share clear height, pallet size, or current storage challenge..."
                className="w-full px-3 py-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <input
              type="text"
              tabIndex={-1}
              value={consultForm.website_hp}
              onChange={(e) => setConsultForm({ ...consultForm, website_hp: e.target.value })}
              className="hidden"
              aria-hidden="true"
            />
            <label className="sm:col-span-2 flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
              <input
                required
                type="checkbox"
                checked={consultForm.consentGiven}
                onChange={(e) => setConsultForm({ ...consultForm, consentGiven: e.target.checked })}
              />
              <span>I agree to receive confirmation from {companyProfile.mainLegalEntity}.</span>
            </label>
            {consultErr && (
              <div role="alert" className="sm:col-span-2 text-rose-500 font-medium">
                {consultErr}
              </div>
            )}
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={consultBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{consultBusy ? 'Booking...' : 'Confirm Consultation Slot'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // 6. /complaints — Customer Complaints & Live Ticket Tracking
  if (siteSettings.showComplaintsPortal === false) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold">Customer Complaints &amp; Service Resolution</h1>
        <p className="text-sm text-zinc-500">
          The self-service complaints portal is currently managed via direct hotline {companyProfile.hotline}.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white"
        >
          Contact Customer Care
        </button>
      </div>
    );
  }
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-[var(--border-subtle)] pb-5 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-600 dark:text-amber-400">
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
          <span>
            ERP Customer Care &amp; QC Resolution Desk · Target Response SLA: {siteSettings.complaintSlaHours || 24} Hours
          </span>
        </div>
        <h1 className="text-3xl font-display font-bold">Customer Complaints &amp; Service Resolution</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-3xl">
          Every ticket logged here alerts MinMax Quality Control, Sales Head, and Managing Director in real time inside the ERP.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Lodge New Complaint */}
        <section className="lg:col-span-7 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
          <h2 className="text-base font-display font-bold">Log a Quality or Installation Complaint</h2>

          {cmpTicketResult ? (
            <div className="p-5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <span>Complaint Ticket Logged in ERP!</span>
              </div>
              <p>
                Ticket Number: <strong className="font-mono text-sm">{cmpTicketResult}</strong>. Our QC team has been notified. Use the status tracker on the right at any time.
              </p>
            </div>
          ) : (
            <form onSubmit={submitComplaint} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <label className="space-y-1">
                <span className="text-zinc-500">Customer Name *</span>
                <input
                  required
                  value={complaintForm.customerName}
                  onChange={(e) => setComplaintForm({ ...complaintForm, customerName: e.target.value })}
                  placeholder="Full name"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Company / Warehouse</span>
                <input
                  value={complaintForm.companyName}
                  onChange={(e) => setComplaintForm({ ...complaintForm, companyName: e.target.value })}
                  placeholder="Organization name"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Email *</span>
                <input
                  required
                  type="email"
                  value={complaintForm.email}
                  onChange={(e) => setComplaintForm({ ...complaintForm, email: e.target.value })}
                  placeholder="email@company.com"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Phone / WhatsApp *</span>
                <input
                  required
                  value={complaintForm.phone}
                  onChange={(e) => setComplaintForm({ ...complaintForm, phone: e.target.value })}
                  placeholder="+88017..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Quote / Invoice Ref (Optional)</span>
                <input
                  value={complaintForm.orderOrQuoteRef}
                  onChange={(e) => setComplaintForm({ ...complaintForm, orderOrQuoteRef: e.target.value })}
                  placeholder="e.g. QT-2026-1042"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Category</span>
                <select
                  value={complaintForm.category}
                  onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  <option value="Coating & Finish">Coating &amp; Finish</option>
                  <option value="Structural / Welding">Structural / Welding</option>
                  <option value="Installation & Anchoring">Installation &amp; Anchoring</option>
                  <option value="Delivery Shortage">Delivery Shortage / Transit</option>
                  <option value="After-Sales Service SLA">After-Sales Service SLA</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Severity</span>
                <select
                  value={complaintForm.severity}
                  onChange={(e) =>
                    setComplaintForm({ ...complaintForm, severity: e.target.value as ComplaintSeverity })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  <option value="low">Low — Minor cosmetic note</option>
                  <option value="medium">Medium — Scheduled inspection</option>
                  <option value="high">High — Operational bottleneck</option>
                  <option value="critical">Critical — Immediate safety review</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Subject *</span>
                <input
                  required
                  value={complaintForm.subject}
                  onChange={(e) => setComplaintForm({ ...complaintForm, subject: e.target.value })}
                  placeholder="Concise summary of the issue"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-zinc-500">Issue Details, Bay Location &amp; Affected Components *</span>
                <textarea
                  required
                  rows={4}
                  value={complaintForm.description}
                  onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                  placeholder="Describe affected rack bay, QR tag if visible, and expected corrective action..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <input
                type="text"
                tabIndex={-1}
                value={complaintForm.website_hp}
                onChange={(e) => setComplaintForm({ ...complaintForm, website_hp: e.target.value })}
                className="hidden"
                aria-hidden="true"
              />
              <label className="sm:col-span-2 flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                <input
                  required
                  type="checkbox"
                  checked={complaintForm.consentGiven}
                  onChange={(e) => setComplaintForm({ ...complaintForm, consentGiven: e.target.checked })}
                />
                <span>I confirm this report for ERP Quality Control investigation.</span>
              </label>
              {cmpErr && (
                <div role="alert" className="sm:col-span-2 text-rose-500 font-medium">
                  {cmpErr}
                </div>
              )}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={cmpBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cmpBusy ? 'Submitting Ticket...' : 'Submit Complaint Ticket'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Live Ticket Status Tracker */}
        <section className="lg:col-span-5 p-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4 text-xs">
          <h2 className="text-base font-display font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Track Existing Complaint Ticket</span>
          </h2>
          <form onSubmit={checkComplaintStatus} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-zinc-500">Ticket Number</span>
              <input
                required
                value={lookupTicket}
                onChange={(e) => setLookupTicket(e.target.value)}
                placeholder="CMP-2026-0201"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-zinc-500">Registered Email or Phone</span>
              <input
                required
                value={lookupContact}
                onChange={(e) => setLookupContact(e.target.value)}
                placeholder="ops@apexcold.example"
                className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              />
            </label>
            <button
              type="submit"
              disabled={lookupBusy}
              className="w-full py-2 rounded border border-[var(--brand-interactive)] text-[var(--brand-interactive)] hover:bg-[#375F9C]/10 font-semibold"
            >
              {lookupBusy ? 'Checking ERP...' : 'Check Resolution Status'}
            </button>
          </form>

          {lookupErr && <div className="text-rose-500">{lookupErr}</div>}

          {lookupResult && (
            <div className="p-4 rounded border border-[var(--border-subtle)] bg-zinc-50 dark:bg-zinc-900/60 space-y-2">
              <div className="flex items-center justify-between font-mono">
                <span className="font-bold text-[var(--brand-interactive)]">{lookupResult.ticketNumber}</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {formatComplaintStatusLabel(lookupResult.status as any)}
                </span>
              </div>
              <div className="font-semibold text-sm">{lookupResult.subject}</div>
              <div className="text-zinc-500">
                Assigned: {lookupResult.assignedDepartment} · Severity: {lookupResult.severity.toUpperCase()}
              </div>
              <div className="p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] text-zinc-700 dark:text-zinc-200 leading-relaxed">
                {lookupResult.resolutionNote}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
