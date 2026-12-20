import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Factory,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { Language, PublicSitePayload } from '../../core/types';
import { storageService } from '../../services/storageService';
import { ClientsAndPartners } from './ClientsAndPartners';
import { MinMaxLocationsMap } from './MinMaxLocationsMap';
import { PublicCareerSection } from './PublicCareerSection';
import { PublicCompanyPages } from './PublicCompanyPages';
import { PublicSystemsPages } from './PublicSystemsPages';
import { PublicSupportPages } from './PublicSupportPages';
import { formatWhatsAppTarget } from '../../lib/scrollHelper';
import { SocialBrandLinks } from '../SocialBrandLinks';

interface SecondaryPageProps {
  route: string;
  siteData: PublicSitePayload;
  language: Language;
  onNavigate: (path: string) => void;
}

const COMPANY_ROUTES = new Set(['/about', '/company', '/leadership', '/team', '/news']);
const SYSTEMS_ROUTES = new Set(['/solutions', '/industries', '/factory', '/process', '/engineering', '/service']);
const SUPPORT_ROUTES = new Set([
  '/projects',
  '/case-studies',
  '/gallery',
  '/quality',
  '/blog',
  '/brochures',
  '/consultation',
  '/complaints',
]);

export const PublicSecondaryPages: React.FC<SecondaryPageProps> = ({
  route,
  siteData,
  language,
  onNavigate,
}) => {
  const { companyProfile } = siteData;
  const waTarget = formatWhatsAppTarget(companyProfile.whatsappNumber || '8801713001300');

  // Contact / Dealer / Survey Form state
  const [leadForm, setLeadForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    country: 'Bangladesh',
    productInterest: route === '/dealer-inquiry' ? 'Authorized Dealer / Export Partner' : 'Warehouse Pallet Rack',
    surveyDate: '',
    notes: '',
    consentGiven: false,
    website_hp: '',
  });
  const [leadSuccess, setLeadSuccess] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSubmitting, setLeadSubmitting] = useState(false);

  async function submitLead(
    source: 'contact' | 'site_survey' | 'dealer_inquiry',
    e: React.FormEvent
  ) {
    e.preventDefault();
    setLeadSubmitting(true);
    setLeadError(null);
    setLeadSuccess(null);
    try {
      const notesWithDate = leadForm.surveyDate
        ? `Preferred Site Survey Date: ${leadForm.surveyDate}. ${leadForm.notes}`
        : leadForm.notes;
      const res = await storageService.submitPublicLead({
        source,
        name: leadForm.name,
        companyName: leadForm.companyName,
        email: leadForm.email,
        phone: leadForm.phone,
        country: leadForm.country,
        productInterest: leadForm.productInterest,
        notes: notesWithDate,
        consentGiven: leadForm.consentGiven,
        website_hp: leadForm.website_hp,
      });
      setLeadSuccess(res.leadNumber);
    } catch (err) {
      setLeadError((err as Error).message);
    } finally {
      setLeadSubmitting(false);
    }
  }

  if (route === '/clients') {
    return (
      <ClientsAndPartners
        mode="full-page"
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />
    );
  }

  if (route === '/career') {
    return <PublicCareerSection siteData={siteData} language={language} />;
  }

  if (COMPANY_ROUTES.has(route)) {
    return (
      <PublicCompanyPages
        route={route}
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />
    );
  }

  if (SYSTEMS_ROUTES.has(route)) {
    return (
      <PublicSystemsPages
        route={route}
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />
    );
  }

  if (SUPPORT_ROUTES.has(route)) {
    return (
      <PublicSupportPages
        route={route}
        siteData={siteData}
        language={language}
        onNavigate={onNavigate}
      />
    );
  }

  if (route === '/privacy-policy' || route === '/terms') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6 text-sm text-zinc-600 dark:text-zinc-300">
        <h1 className="text-3xl font-display font-bold text-zinc-900 dark:text-zinc-50">
          {route === '/privacy-policy' ? 'Privacy & Cookie Policy' : 'Terms & Engineering Disclaimer'}
        </h1>
        {route === '/privacy-policy' ? (
          <div className="space-y-4 text-xs leading-relaxed">
            <p>
              <strong>{companyProfile.mainLegalEntity}</strong> collects contact and project inquiry details submitted voluntarily through our Quote, Configurator, Layout Planner, Consultation, Complaint, and Career forms exclusively for commercial quotation, service resolution, and recruitment follow-up.
            </p>
            <p>
              Public website cookie preferences default to essential storage only. No cross-site advertising trackers are embedded. Client logos appear publicly only with documented permission and zero NDA conflicts.
            </p>
            <p>Contact {companyProfile.emails.info} to update or remove submitted inquiry records.</p>
          </div>
        ) : (
          <div className="space-y-4 text-xs leading-relaxed">
            <p>
              Outputs generated by the online Rack Configurator, Engineering Deflection Preview, and Warehouse Layout &amp; ROI Planner are preliminary engineering guidance only. Final column section gauges, beam profiles, anchor sizing, and seismic bracing must be verified by MinMax Engineering after an on-site slab &amp; floor inspection.
            </p>
            <p>
              Catalog rows marked <span className="font-mono text-amber-500">Placeholder – verify</span> represent standard market ranges until specific engineering drawing sign-off.
            </p>
          </div>
        )}
      </div>
    );
  }

  // 10. /contact & /dealer-inquiry (Default Contact + Site Survey + CRM Lead form)
  const isDealer = route === '/dealer-inquiry';
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[var(--brand-interactive)]">
            {isDealer ? 'Authorized Dealer & Export Partnership' : 'Direct Engineering Sales & Site Survey Desk'}
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight text-[var(--text-primary)] mt-1">
            {isDealer ? 'Dealer & International Export Inquiry' : 'Contact MinMax Family & Book a Site Survey'}
          </h1>
        </div>
        <SocialBrandLinks
          linkedinUrl={companyProfile.socialUrls?.linkedin}
          youtubeUrl={companyProfile.socialUrls?.youtube}
          language={language}
          variant="header"
          className="shrink-0"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5 text-xs">
          <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3.5">
            <h2 className="text-sm font-display font-bold">Corporate HQ &amp; Gazipur Plant</h2>
            <div className="flex items-start gap-2.5 text-zinc-600 dark:text-zinc-300">
              <MapPin className="w-4 h-4 text-[var(--brand-interactive)] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>Uttara Head Office:</strong> {companyProfile.hqAddress}
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-zinc-600 dark:text-zinc-300">
              <Factory className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>Factory:</strong> {companyProfile.factoryAddress}
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 font-mono">
              <Phone className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>{companyProfile.hotline}</span>
            </div>
            <div className="flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 font-mono">
              <Mail className="w-4 h-4 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
              <span>{companyProfile.emails.info} · {companyProfile.emails.accounts}</span>
            </div>
            <div className="pt-2 flex gap-2">
              <a
                href={waTarget.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-emerald-600 text-white font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Chat ({waTarget.displayNumber})
              </a>
              <a
                href={waTarget.telUrl}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 font-semibold"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                Call {waTarget.displayNumber}
              </a>
            </div>
          </div>

          <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2.5">
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              Export &amp; Multi-Currency Quotes
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Formal Quotations &amp; Proforma Invoices can be issued in BDT, USD, EUR, GBP, or AED with stored exchange rates per transaction date.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-7">
          <h2 className="text-base font-display font-bold mb-4">
            {isDealer ? 'Partner Application Form' : 'Request Quote or Site Inspection'}
          </h2>

          {leadSuccess ? (
            <div className="p-5 rounded border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div>
                <strong>Inquiry Logged in MinMax ERP CRM!</strong> Reference ID:{' '}
                <span className="font-mono font-bold">{leadSuccess}</span>. Our sales engineering desk will respond promptly.
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => submitLead(isDealer ? 'dealer_inquiry' : leadForm.surveyDate ? 'site_survey' : 'contact', e)}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs"
            >
              <input
                required
                placeholder="Full Name *"
                value={leadForm.name}
                onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <input
                placeholder="Company Name"
                value={leadForm.companyName}
                onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <input
                required
                type="email"
                placeholder="Business Email *"
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <input
                required
                placeholder="Phone / WhatsApp *"
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <input
                placeholder="Country / City"
                value={leadForm.country}
                onChange={(e) => setLeadForm({ ...leadForm, country: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <select
                value={leadForm.productInterest}
                onChange={(e) => setLeadForm({ ...leadForm, productInterest: e.target.value })}
                className="px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                <option value="Warehouse Pallet Rack">Warehouse Pallet Rack</option>
                <option value="Mezzanine / Multi-Tier">Mezzanine / Multi-Tier Rack</option>
                <option value="Industrial & Lab Furniture">Industrial &amp; Lab Furniture</option>
                <option value="Guard Rail & Safety Barrier">Guard Rail &amp; Safety Barrier</option>
                <option value="Authorized Dealer / Export Partner">Authorized Dealer / Export Partner</option>
              </select>
              {!isDealer && (
                <label className="sm:col-span-2 space-y-1">
                  <span className="inline-flex items-center gap-1 text-zinc-500">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    Preferred Site Survey Date (optional)
                  </span>
                  <input
                    type="date"
                    value={leadForm.surveyDate}
                    onChange={(e) => setLeadForm({ ...leadForm, surveyDate: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
              )}
              <textarea
                rows={4}
                placeholder="Warehouse dimensions, pallet weights, required bay count, or questions..."
                value={leadForm.notes}
                onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <input
                type="text"
                tabIndex={-1}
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
                <span>I consent to {companyProfile.mainLegalEntity} contacting me regarding this inquiry.</span>
              </label>
              {leadError && <div className="sm:col-span-2 text-rose-500">{leadError}</div>}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{leadSubmitting ? 'Submitting...' : 'Submit Inquiry'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <MinMaxLocationsMap
        companyProfile={companyProfile}
        language={language}
        defaultFocus="all"
      />
    </div>
  );
};
