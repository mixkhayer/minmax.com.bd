import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCopy,
  FileCheck2,
  FileText,
  Loader2,
  Paperclip,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { Language, PublicVendorRfqSummary, VendorRfqFormConfig } from '../../core/types';
import { storageService } from '../../services/storageService';

interface PublicVendorRfqProps {
  initialRfqCode?: string;
  language: Language;
  onNavigateHome: () => void;
}

interface AttachedFileState {
  docRequirementId: string;
  docLabel: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

const ALLOWED_EXT_RE = /\.(pdf|png|jpe?g|webp)$/i;

function fmtBdt(n: number): string {
  return `৳${Math.round(n || 0).toLocaleString('en-US')}`;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PublicVendorRfq: React.FC<PublicVendorRfqProps> = ({
  initialRfqCode,
  language,
  onNavigateHome,
}) => {
  const bn = language === 'bn';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [config, setConfig] = useState<VendorRfqFormConfig | null>(null);
  const [openRfqs, setOpenRfqs] = useState<PublicVendorRfqSummary[]>([]);
  const [selectedRfqCode, setSelectedRfqCode] = useState<string>('');

  // Vendor form state
  const [vendorName, setVendorName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [quotationRef, setQuotationRef] = useState('');
  const [unitPrices, setUnitPrices] = useState<Record<string, string>>({});
  const [freightIncluded, setFreightIncluded] = useState(true);
  const [freightBdt, setFreightBdt] = useState('0');
  const [vatPct, setVatPct] = useState('15');
  const [leadTimeDays, setLeadTimeDays] = useState('10');
  const [creditDays, setCreditDays] = useState('30');
  const [paymentTerms, setPaymentTerms] = useState('30 Days Post-GRN Bank Transfer / LC');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [notes, setNotes] = useState('');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<Record<string, AttachedFileState>>({});
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [consentGiven, setConsentGiven] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    trackingRef: string;
    rfqCode: string;
    grandTotalBdt: number;
    attachmentCount: number;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedSpecSheet, setCopiedSpecSheet] = useState(false);
  const [linkedSpec, setLinkedSpec] = useState<{
    specNo: string;
    familyLabel: string;
    bays: string;
    levels: string;
    bw: string;
    depth: string;
    h: string;
    load: string;
    totalLoadKg: string;
    steelKg: string;
    frames: string;
    beams: string;
    safetyPins: string;
    anchors: string;
    rowSpacers: string;
    deckingPanels: string;
    steelGrade: string;
    yieldMpa: string;
    tensileMpa: string;
    deflectionMm: string;
    swayMm: string;
    proofLoadKg: string;
    notes: string;
    specItems: Array<{ sku: string; name: string; qty: number; unit: string }>;
  } | null>(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('src') !== 'configurator') return null;
    let specItems: Array<{ sku: string; name: string; qty: number; unit: string }> = [];
    const rawItems = p.get('specItems');
    if (rawItems) {
      try {
        const parsed = JSON.parse(rawItems);
        if (Array.isArray(parsed)) {
          specItems = parsed
            .filter((x) => x && typeof x.sku === 'string' && typeof x.name === 'string' && Number(x.qty) > 0)
            .slice(0, 12)
            .map((x) => ({
              sku: String(x.sku).slice(0, 48),
              name: String(x.name).slice(0, 80),
              qty: Math.round(Number(x.qty)),
              unit: String(x.unit || 'pcs').slice(0, 16),
            }));
        }
      } catch {
        specItems = [];
      }
    }
    const frames = p.get('frames') || '';
    const beams = p.get('beams') || '';
    const anchors = p.get('anchors') || '';
    if (specItems.length === 0 && (frames || beams || anchors)) {
      if (Number(frames) > 0) specItems.push({ sku: 'MM-UPR-FRM', name: 'Upright Frame Assembly', qty: Number(frames), unit: 'pcs' });
      if (Number(beams) > 0) specItems.push({ sku: 'MM-BM-PAIR', name: 'Box Beam Pair', qty: Number(beams), unit: 'pairs' });
      if (Number(anchors) > 0) specItems.push({ sku: 'MM-ANC-M12', name: 'M12 Wedge Anchor Bolt (Gr 8.8)', qty: Number(anchors), unit: 'pcs' });
    }
    return {
      specNo: p.get('specNo') || '',
      familyLabel: p.get('familyLabel') || p.get('family') || 'Industrial Rack System',
      bays: p.get('bays') || '',
      levels: p.get('levels') || '',
      bw: p.get('bw') || '',
      depth: p.get('depth') || '',
      h: p.get('h') || '',
      load: p.get('load') || '',
      totalLoadKg: p.get('totalLoadKg') || '',
      steelKg: p.get('steelKg') || '',
      frames,
      beams,
      safetyPins: p.get('safetyPins') || '',
      anchors,
      rowSpacers: p.get('rowSpacers') || '',
      deckingPanels: p.get('deckingPanels') || '',
      steelGrade: p.get('steelGrade') || 'S235JR / SS400',
      yieldMpa: p.get('yieldMpa') || '235',
      tensileMpa: p.get('tensileMpa') || '360–510 MPa',
      deflectionMm: p.get('deflectionMm') || '',
      swayMm: p.get('swayMm') || '',
      proofLoadKg: p.get('proofLoadKg') || '',
      notes: p.get('notes') || '',
      specItems,
    };
  });

  useEffect(() => {
    if (!linkedSpec) return;
    const bomSummary = linkedSpec.specItems
      .map((item) => `${item.sku}: ${item.qty} ${item.unit}`)
      .join(', ');
    const summaryLine = [
      linkedSpec.specNo ? `[Spec #${linkedSpec.specNo} — ${linkedSpec.familyLabel}]` : `[Linked Spec: ${linkedSpec.familyLabel}]`,
      linkedSpec.bays && linkedSpec.levels ? `${linkedSpec.bays} bays × ${linkedSpec.levels} levels` : '',
      linkedSpec.bw && linkedSpec.depth && linkedSpec.h
        ? `${linkedSpec.bw}×${linkedSpec.depth}×${linkedSpec.h} mm`
        : '',
      linkedSpec.load
        ? `${linkedSpec.load} kg/lvl (Proof ${linkedSpec.proofLoadKg} kg, Defl ≤${linkedSpec.deflectionMm} mm${linkedSpec.swayMm ? `, Sway ≤${linkedSpec.swayMm} mm` : ''})`
        : '',
      `Grade ${linkedSpec.steelGrade} (fy ≥${linkedSpec.yieldMpa} MPa, Rm ${linkedSpec.tensileMpa})`,
      linkedSpec.steelKg ? `Est. steel ~${linkedSpec.steelKg} kg` : '',
      bomSummary ? `Attached Qty: ${bomSummary}` : '',
      linkedSpec.notes ? `Notes: ${linkedSpec.notes}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    setNotes((prev) => (prev.trim() ? prev : summaryLine));
    setQuotationRef((prev) => (prev.trim() || !linkedSpec.specNo ? prev : `RFQ-${linkedSpec.specNo}`));
    setCustomValues((prev) =>
      prev.cf_mill_origin
        ? prev
        : {
            ...prev,
            cf_mill_origin: `${linkedSpec.steelGrade} (fy ≥${linkedSpec.yieldMpa} MPa) — ${linkedSpec.specNo || linkedSpec.familyLabel}`,
          }
    );
  }, [linkedSpec]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await storageService.getPublicVendorRfqPortal();
        if (!active) return;
        setConfig(res.config);
        setOpenRfqs(res.openRfqs);
        const preferred = initialRfqCode
          ? res.openRfqs.find((r) => r.rfqCode.toUpperCase() === initialRfqCode.toUpperCase())
          : undefined;
        setSelectedRfqCode(preferred?.rfqCode || res.openRfqs[0]?.rfqCode || '');
      } catch (err) {
        if (active) setLoadError((err as Error).message || 'Could not load Vendor RFQ Portal.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialRfqCode]);

  const activeRfq = useMemo(
    () => openRfqs.find((r) => r.rfqCode === selectedRfqCode) || openRfqs[0] || null,
    [openRfqs, selectedRfqCode]
  );

  const totals = useMemo(() => {
    if (!activeRfq) return { subtotal: 0, freight: 0, vat: 0, grandTotal: 0 };
    const subtotal = activeRfq.items.reduce((sum, item) => {
      const rate = Number(unitPrices[item.id]);
      if (!Number.isFinite(rate) || rate <= 0) return sum;
      return sum + rate * item.orderQty;
    }, 0);
    const freight = freightIncluded ? 0 : Math.max(0, Number(freightBdt) || 0);
    const vatRate = Math.min(30, Math.max(0, Number(vatPct) || 0));
    const vat = Math.round((subtotal + freight) * (vatRate / 100));
    return {
      subtotal: Math.round(subtotal),
      freight: Math.round(freight),
      vat,
      grandTotal: Math.round(subtotal + freight + vat),
    };
  }, [activeRfq, unitPrices, freightIncluded, freightBdt, vatPct]);

  function handleSelectFile(docId: string, docLabel: string, maxSizeMb: number, file: File | null | undefined) {
    if (!file) return;
    setFormError(null);
    if (!ALLOWED_EXT_RE.test(file.name)) {
      setFormError(
        bn
          ? `"${file.name}" অনুমোদিত ফরম্যাট নয়। PDF, PNG, JPG বা WEBP ফাইল দিন।`
          : `"${file.name}" is not supported. Please attach PDF, PNG, JPG, or WEBP files.`
      );
      return;
    }
    const maxBytes = Math.min(5, Math.max(1, maxSizeMb)) * 1024 * 1024;
    if (file.size > maxBytes) {
      setFormError(
        bn
          ? `"${file.name}" ফাইলটির আকার ${fmtSize(file.size)} — সর্বোচ্চ সীমা ${maxSizeMb} MB।`
          : `"${file.name}" (${fmtSize(file.size)}) exceeds the ${maxSizeMb} MB limit.`
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:')) return;
      setAttachments((prev) => ({
        ...prev,
        [docId]: {
          docRequirementId: docId,
          docLabel,
          originalName: file.name,
          mimeType: file.type || 'application/pdf',
          sizeBytes: file.size,
          dataUrl,
        },
      }));
    };
    reader.onerror = () => setFormError(`Could not read file "${file.name}".`);
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRfq || !config) return;
    setFormError(null);

    const activeFields = config.customFields.filter((f) => f.active);
    for (const f of activeFields) {
      if (f.required && !String(customValues[f.id] || '').trim()) {
        setFormError(bn ? `আবশ্যিক ঘর পূরণ করুন: ${f.labelBn}` : `Please fill required field: ${f.labelEn}`);
        return;
      }
    }

    const activeDocs = config.documentRequirements.filter((d) => d.active);
    for (const d of activeDocs) {
      if (d.required && !attachments[d.id]) {
        setFormError(bn ? `আবশ্যিক ডকুমেন্ট সংযুক্ত করুন: ${d.labelBn}` : `Please attach required document: ${d.labelEn}`);
        return;
      }
    }

    const numericPrices: Record<string, number> = {};
    for (const item of activeRfq.items) {
      const val = Number(unitPrices[item.id]);
      if (!Number.isFinite(val) || val <= 0) {
        setFormError(
          bn
            ? `"${item.name}" আইটেমের জন্য সঠিক একক মূল্য (BDT) দিন।`
            : `Enter a positive unit price (BDT) for "${item.name}".`
        );
        return;
      }
      numericPrices[item.id] = val;
    }

    if (!consentGiven) {
      setFormError(bn ? 'অনুগ্রহ করে শর্তাবলীতে সম্মতি দিন।' : 'Please confirm quotation validity & authenticity.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await storageService.submitPublicVendorRfq(activeRfq.rfqCode, {
        vendorName: vendorName.trim(),
        contactPerson: contactPerson.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        unitPrices: numericPrices,
        freightIncluded,
        freightBdt: Number(freightBdt) || 0,
        vatPct: Number(vatPct) || 0,
        leadTimeDays: Number(leadTimeDays) || 10,
        creditDays: Number(creditDays) || 0,
        paymentTerms: paymentTerms.trim(),
        warrantyMonths: Number(warrantyMonths) || 12,
        quotationRef: quotationRef.trim(),
        notes: notes.trim(),
        customFieldValues: customValues,
        attachments: Object.values(attachments).map((a) => ({
          docRequirementId: a.docRequirementId,
          docLabel: a.docLabel,
          originalName: a.originalName,
          mimeType: a.mimeType,
          dataUrl: a.dataUrl,
        })),
        consentGiven,
        website_hp: honeypot,
      });
      setReceipt(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError((err as Error).message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-20 text-center space-y-3">
        <Loader2 className="w-7 h-7 animate-spin mx-auto text-[var(--brand-interactive)]" />
        <p className="text-sm text-[var(--text-secondary)]">
          {bn ? 'ভেন্ডর RFQ পোর্টাল লোড হচ্ছে...' : 'Loading Vendor RFQ Portal...'}
        </p>
      </div>
    );
  }

  if (loadError || !config) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 mx-auto text-rose-500" />
        <h1 className="text-xl font-display font-bold">{bn ? 'পোর্টাল লোড করা যায়নি' : 'Portal Unavailable'}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{loadError || 'Unable to load tender form.'}</p>
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{bn ? 'হোমে ফিরে যান' : 'Return Home'}</span>
        </button>
      </div>
    );
  }

  const activeFields = config.customFields.filter((f) => f.active);
  const activeDocs = config.documentRequirements.filter((d) => d.active);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8" data-testid="public-vendor-rfq-portal">
      {/* Header Banner */}
      <div className="border-b border-[var(--border-subtle)] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--brand-interactive)] uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{bn ? 'মিনম্যাক্স প্রকিউরমেন্ট ডেস্ক · অফিসিয়াল টেন্ডার' : 'MinMax Procurement Desk · Official Tender Portal'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {bn ? config.portalTitleBn : config.portalTitleEn}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {bn ? config.introNoteBn : config.introNoteEn}
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-xs font-semibold self-start md:self-auto cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{bn ? 'ওয়েবসাইটে ফিরে যান' : 'Back to Website'}</span>
        </button>
      </div>

      {/* Linked Engineering Spec & Attached Quantity Schedule from Rack Configurator */}
      {linkedSpec && !receipt && (
        <div
          data-testid="vendor-rfq-linked-spec-banner"
          className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4 space-y-3 text-xs"
        >
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="inline-flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300 uppercase">
                <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                <span>{bn ? 'সংযুক্ত ইঞ্জিনিয়ারিং স্পেক ও পরিমাণ' : 'Attached Engineering Spec & Quantities'}</span>
                {linkedSpec.specNo && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-800 dark:text-sky-200">
                    {linkedSpec.specNo}
                  </span>
                )}
              </div>
              <div className="text-[var(--text-primary)] font-semibold">
                {linkedSpec.familyLabel} — {linkedSpec.bays} bays × {linkedSpec.levels} levels ({linkedSpec.bw}×{linkedSpec.depth}×{linkedSpec.h} mm)
              </div>
              <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                Grade: <strong className="text-[var(--text-primary)]">{linkedSpec.steelGrade}</strong> (fy ≥{linkedSpec.yieldMpa} MPa · Rm {linkedSpec.tensileMpa}) · Load: {linkedSpec.load} kg/lvl · Proof: {linkedSpec.proofLoadKg} kg · Defl ≤{linkedSpec.deflectionMm} mm{linkedSpec.swayMm ? ` · Sway ≤${linkedSpec.swayMm} mm` : ''} · Est. Steel: {linkedSpec.steelKg} kg
              </div>
              {linkedSpec.notes && (
                <div className="text-[11px] text-[var(--text-secondary)]">
                  <strong>Engineering Notes:</strong> {linkedSpec.notes}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const text = [
                    `Spec #: ${linkedSpec.specNo || linkedSpec.familyLabel}`,
                    `Grade: ${linkedSpec.steelGrade} | fy >= ${linkedSpec.yieldMpa} MPa | Rm ${linkedSpec.tensileMpa}`,
                    `FEA: Proof ${linkedSpec.proofLoadKg} kg | Deflection <= ${linkedSpec.deflectionMm} mm`,
                    ...linkedSpec.specItems.map((i) => `${i.sku} | ${i.name} | ${i.qty} ${i.unit}`),
                  ].join('\n');
                  navigator.clipboard?.writeText(text).catch(() => {});
                  setCopiedSpecSheet(true);
                  setTimeout(() => setCopiedSpecSheet(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-500/40 bg-[var(--surface-card)] text-sky-700 dark:text-sky-300 font-semibold text-[11px] cursor-pointer hover:bg-sky-500/10"
              >
                <ClipboardCopy className="w-3 h-3" />
                <span>{copiedSpecSheet ? 'Copied!' : bn ? 'কপি স্পেক' : 'Copy Spec Sheet'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLinkedSpec(null)}
                className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {bn ? 'সরান' : 'Dismiss'}
              </button>
            </div>
          </div>

          {linkedSpec.specItems.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-sky-500/25 bg-[var(--surface-card)]">
              <table className="w-full text-left text-[11px]" data-testid="vendor-rfq-attached-spec-table">
                <thead className="bg-sky-500/10 text-[var(--text-secondary)] font-mono">
                  <tr>
                    <th className="py-1.5 px-3">{bn ? 'স্পেক নম্বর / SKU' : 'Spec Number / SKU'}</th>
                    <th className="py-1.5 px-3">{bn ? 'কম্পোনেন্ট বিবরণ' : 'Component Description'}</th>
                    <th className="py-1.5 px-3 text-right">{bn ? 'পরিমাণ' : 'Quantity'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {linkedSpec.specItems.map((item) => (
                    <tr key={item.sku}>
                      <td className="py-1.5 px-3 font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap">{item.sku}</td>
                      <td className="py-1.5 px-3 font-sans text-[var(--text-primary)]">{item.name}</td>
                      <td className="py-1.5 px-3 text-right tabular-nums font-semibold whitespace-nowrap">
                        {item.qty.toLocaleString()} {item.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Receipt */}
      {receipt ? (
        <div
          data-testid="vendor-rfq-receipt"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-8 text-center space-y-4 max-w-2xl mx-auto"
        >
          <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600 dark:text-emerald-400" />
          <div className="space-y-1">
            <h2 className="text-xl font-display font-bold text-[var(--text-primary)]">
              {bn ? 'আপনার কোটেশন সফলভাবে জমা হয়েছে!' : 'Quotation Successfully Submitted'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {bn
                ? `টেন্ডার ${receipt.rfqCode}-এ আপনার দরপত্র ও ${receipt.attachmentCount}টি ডকুমেন্ট আমাদের প্রকিউরমেন্ট সিস্টেমে সংরক্ষিত হয়েছে।`
                : `Your sealed bid and ${receipt.attachmentCount} document(s) for ${receipt.rfqCode} have been routed directly to our Procurement & Market Comparison Desk.`}
            </p>
          </div>
          <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono">
            <span className="text-xs text-[var(--text-secondary)]">Tracking Ref:</span>
            <strong className="text-base text-[var(--brand-interactive)]">{receipt.trackingRef}</strong>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(receipt.trackingRef);
                setCopiedRef(true);
                setTimeout(() => setCopiedRef(false), 1800);
              }}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Copy Tracking Reference"
            >
              <ClipboardCopy className="w-4 h-4" />
            </button>
          </div>
          {copiedRef && <div className="text-[11px] font-mono text-emerald-600">Copied!</div>}
          <div className="text-sm font-mono font-bold tabular-nums">
            {bn ? 'মোট উদ্ধৃত মূল্য (ভ্যাটসহ): ' : 'Submitted Total (incl. VAT): '}
            <span>{fmtBdt(receipt.grandTotalBdt)}</span>
          </div>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setAttachments({});
                setUnitPrices({});
                setConsentGiven(false);
              }}
              className="px-4 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold cursor-pointer"
            >
              {bn ? 'আরেকটি দরপত্র জমা দিন' : 'Submit Another Quotation'}
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-4 py-2 rounded-md bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
            >
              {bn ? 'মূল পাতায় ফিরে যান' : 'Return Home'}
            </button>
          </div>
        </div>
      ) : !config.isPortalEnabled || openRfqs.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-12 text-center space-y-2">
          <FileText className="w-8 h-8 mx-auto text-[var(--text-secondary)] opacity-70" />
          <h2 className="text-base font-display font-bold">
            {bn ? 'এই মুহূর্তে কোনো উন্মুক্ত RFQ টেন্ডার নেই' : 'No Open Public Tenders Right Now'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            {bn
              ? 'প্রকিউরমেন্ট ডিপার্টমেন্ট নতুন RFQ প্রকাশ করলে তা এখানে দেখাবে।'
              : 'When our Procurement Department releases a new raw material tender, it will appear here immediately.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Open Tenders Selector Sidebar */}
          <aside className="lg:col-span-4 space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {bn ? `উন্মুক্ত RFQ টেন্ডারসমূহ (${openRfqs.length})` : `Open Tenders (${openRfqs.length})`}
            </h2>
            {openRfqs.map((r) => {
              const selected = activeRfq?.rfqCode === r.rfqCode;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRfqCode(r.rfqCode);
                    setUnitPrices({});
                    setFormError(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border space-y-2 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="font-bold text-[var(--brand-interactive)]">{r.rfqCode}</span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--text-secondary)]">
                      <CalendarClock className="w-3 h-3" />
                      <span>Due {r.closingDate}</span>
                    </span>
                  </div>
                  <div className="text-sm font-display font-bold text-[var(--text-primary)] leading-snug">
                    {r.title}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                    {r.items.length} line item(s) · {r.quotesCount} bid(s) received
                  </div>
                  {r.publicTenderNote && (
                    <p className="text-[11px] text-[var(--text-secondary)] border-t border-[var(--border-subtle)]/70 pt-2 leading-relaxed">
                      {r.publicTenderNote}
                    </p>
                  )}
                </button>
              );
            })}

            {/* Standard Requirements Checklist Card */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-2 text-xs">
              <div className="font-display font-bold flex items-center gap-1.5 text-[var(--text-primary)]">
                <FileCheck2 className="w-4 h-4 text-[var(--brand-interactive)]" />
                <span>{bn ? 'প্রয়োজনীয় ডকুমেন্ট চেকলিস্ট' : 'Document Checklist'}</span>
              </div>
              <ul className="space-y-1.5 text-[11px]">
                {activeDocs.map((d) => {
                  const done = Boolean(attachments[d.id]);
                  return (
                    <li key={d.id} className="flex items-start justify-between gap-2">
                      <span className={done ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-[var(--text-secondary)]'}>
                        {done ? '✓ ' : '• '}
                        {bn ? d.labelBn : d.labelEn}
                      </span>
                      {d.required && !done && (
                        <span className="font-mono text-[9.5px] text-rose-600 dark:text-rose-400 shrink-0">REQ</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* Standard Quotation Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-6 text-xs"
          >
            {/* Hidden honeypot */}
            <input
              type="text"
              name="website_hp"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div className="border-b border-[var(--border-subtle)] pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] text-[var(--brand-interactive)] font-bold">
                  {activeRfq?.rfqCode} · {bn ? 'অফিসিয়াল দরপত্র ফর্ম' : 'OFFICIAL QUOTATION FORM'}
                </div>
                <h2 className="text-base sm:text-lg font-display font-bold text-[var(--text-primary)] mt-0.5">
                  {activeRfq?.title}
                </h2>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                {bn ? 'শেষ তারিখ:' : 'Closing:'} {activeRfq?.closingDate}
              </span>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-rose-700 dark:text-rose-300 flex items-center gap-2 font-medium"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Section 1: Vendor Identity */}
            <section className="space-y-3">
              <h3 className="font-display font-bold text-sm text-[var(--text-primary)]">
                {bn ? '১. ভেন্ডর / কোম্পানির তথ্য' : '1. Supplier & Contact Information'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    {bn ? 'কোম্পানি / সরবরাহকারীর নাম *' : 'Company / Vendor Name *'}
                  </span>
                  <input
                    required
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g., BSRM Industrial Steel Supply"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    {bn ? 'দায়িত্বপ্রাপ্ত ব্যক্তির নাম *' : 'Authorized Contact Person *'}
                  </span>
                  <input
                    required
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Full name & designation"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    {bn ? 'অফিসিয়াল ইমেইল *' : 'Official Business Email *'}
                  </span>
                  <input
                    required
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="sales@company.com"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)] font-medium">
                    {bn ? 'ফোন / হোয়াটসঅ্যাপ *' : 'Phone / WhatsApp *'}
                  </span>
                  <input
                    required
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+880 1XXX-XXXXXX"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
              </div>
            </section>

            {/* Section 2: Department Custom Fields */}
            {activeFields.length > 0 && (
              <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
                <h3 className="font-display font-bold text-sm text-[var(--text-primary)]">
                  {bn ? '২. কমপ্লায়েন্স ও ডিপার্টমেন্ট নির্ধারিত তথ্য' : '2. Compliance & Technical Qualification'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="vendor-rfq-custom-fields">
                  {activeFields.map((field) => (
                    <label
                      key={field.id}
                      className={`space-y-1 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}
                    >
                      <span className="text-[var(--text-secondary)] font-medium">
                        {bn ? field.labelBn : field.labelEn}
                        {field.required ? ' *' : ''}
                      </span>
                      {field.type === 'select' ? (
                        <select
                          required={field.required}
                          value={customValues[field.id] || ''}
                          onChange={(e) => setCustomValues({ ...customValues, [field.id]: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                        >
                          <option value="">{bn ? 'নির্বাচন করুন...' : 'Select an option...'}</option>
                          {(field.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          required={field.required}
                          rows={2}
                          value={customValues[field.id] || ''}
                          onChange={(e) => setCustomValues({ ...customValues, [field.id]: e.target.value })}
                          placeholder={field.placeholder || ''}
                          className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                        />
                      ) : (
                        <input
                          required={field.required}
                          type={field.type}
                          value={customValues[field.id] || ''}
                          onChange={(e) => setCustomValues({ ...customValues, [field.id]: e.target.value })}
                          placeholder={field.placeholder || ''}
                          className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                        />
                      )}
                    </label>
                  ))}
                </div>
              </section>
            )}

            {/* Section 3: Line-Item Unit Price Table */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <h3 className="font-display font-bold text-sm text-[var(--text-primary)]">
                {bn ? '৩. পণ্যের দরপত্র ও শর্তাবলী (BDT)' : '3. Line-Item Pricing & Commercial Terms (BDT)'}
              </h3>
              <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2.5 px-3">SKU</th>
                      <th className="py-2.5 px-3">{bn ? 'মালামালের বিবরণ' : 'Material Specification'}</th>
                      <th className="py-2.5 px-3 text-right">{bn ? 'পরিমাণ' : 'Qty'}</th>
                      <th className="py-2.5 px-3 text-right">{bn ? 'একক দর (BDT) *' : 'Unit Price (BDT) *'}</th>
                      <th className="py-2.5 px-3 text-right">{bn ? 'মোট (BDT)' : 'Line Total'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                    {activeRfq?.items.map((item) => {
                      const rate = Number(unitPrices[item.id]) || 0;
                      const lineTotal = rate > 0 ? Math.round(rate * item.orderQty) : 0;
                      return (
                        <tr key={item.id}>
                          <td className="py-2.5 px-3 font-bold text-[var(--brand-interactive)]">{item.sku}</td>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="font-semibold text-[var(--text-primary)]">{item.name}</div>
                            <div className="text-[10.5px] text-[var(--text-secondary)]">{item.category}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                            {item.orderQty.toLocaleString()} {item.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              required
                              type="number"
                              min={1}
                              step="any"
                              value={unitPrices[item.id] || ''}
                              onChange={(e) => setUnitPrices({ ...unitPrices, [item.id]: e.target.value })}
                              placeholder="0.00"
                              className="w-28 px-2 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-right tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                            {lineTotal > 0 ? fmtBdt(lineTotal) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{bn ? 'কোটেশন রেফারেন্স #' : 'Quotation Ref #'}</span>
                  <input
                    type="text"
                    value={quotationRef}
                    onChange={(e) => setQuotationRef(e.target.value)}
                    placeholder="QTN-2026-..."
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{bn ? 'ডেলিভারি সময় (দিন)' : 'Lead Time (days)'}</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{bn ? 'ক্রেডিট মেয়াদ (দিন)' : 'Credit Days'}</span>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={creditDays}
                    onChange={(e) => setCreditDays(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{bn ? 'ভ্যাট (%)' : 'VAT (%)'}</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={vatPct}
                    onChange={(e) => setVatPct(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="text-[var(--text-secondary)]">{bn ? 'পেমেন্ট শর্তাবলী' : 'Payment Terms'}</span>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{bn ? 'ওয়ারেন্টি (মাস)' : 'Warranty (mo.)'}</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    className="w-full px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <div className="flex flex-col justify-end space-y-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={freightIncluded}
                      onChange={(e) => setFreightIncluded(e.target.checked)}
                    />
                    <span>{bn ? 'পরিবহন ফ্রি' : 'Freight Included'}</span>
                  </label>
                  {!freightIncluded && (
                    <input
                      type="number"
                      min={0}
                      placeholder="Freight BDT"
                      value={freightBdt}
                      onChange={(e) => setFreightBdt(e.target.value)}
                      className="w-full px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                    />
                  )}
                </div>
              </div>

              {/* Live Totals Summary Bar */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Subtotal</div>
                  <div className="font-bold tabular-nums">{fmtBdt(totals.subtotal)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Freight</div>
                  <div className="font-bold tabular-nums">{freightIncluded ? 'Included' : fmtBdt(totals.freight)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">VAT ({vatPct || 0}%)</div>
                  <div className="font-bold tabular-nums">{fmtBdt(totals.vat)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-secondary)]">Grand Total</div>
                  <div className="text-sm font-bold tabular-nums text-[var(--brand-interactive)]">
                    {fmtBdt(totals.grandTotal)}
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: Standard Essential Document Drop Box */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5" data-testid="vendor-rfq-doc-box">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-[var(--brand-interactive)]" />
                  <span>{bn ? '৪. প্রয়োজনীয় ডকুমেন্ট অ্যাটাচমেন্ট বক্স' : '4. Essential Document Attachment Box'}</span>
                </h3>
                <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                  PDF, PNG, JPG, WEBP · Max 5 MB each
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeDocs.map((doc) => {
                  const file = attachments[doc.id];
                  const isDrag = dragOverSlot === doc.id;
                  return (
                    <div
                      key={doc.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverSlot(doc.id);
                      }}
                      onDragLeave={() => setDragOverSlot(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverSlot(null);
                        const dropped = e.dataTransfer.files?.[0];
                        handleSelectFile(doc.id, doc.labelEn, doc.maxSizeMb, dropped);
                      }}
                      className={`rounded-lg border-2 border-dashed p-3.5 transition-colors space-y-2 ${
                        file
                          ? 'border-emerald-500/50 bg-emerald-500/5'
                          : isDrag
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[var(--text-primary)] leading-snug">
                            {bn ? doc.labelBn : doc.labelEn}
                            {doc.required && <span className="text-rose-600 ml-1">*</span>}
                          </div>
                          {doc.description && (
                            <p className="text-[10.5px] text-[var(--text-secondary)] mt-0.5">{doc.description}</p>
                          )}
                        </div>
                        <span className="font-mono text-[9.5px] uppercase px-1.5 py-0.5 rounded border border-[var(--border-subtle)] shrink-0">
                          {doc.required ? (bn ? 'আবশ্যিক' : 'Required') : (bn ? 'ঐচ্ছিক' : 'Optional')}
                        </span>
                      </div>

                      {file ? (
                        <div className="flex items-center justify-between gap-2 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px]">
                          <div className="min-w-0 truncate flex items-center gap-1.5">
                            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate font-medium">{file.originalName}</span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)] shrink-0">
                              ({fmtSize(file.sizeBytes)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => {
                                const next = { ...prev };
                                delete next[doc.id];
                                return next;
                              })
                            }
                            className="text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                            title="Remove file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] py-2 px-3 text-[11px] font-semibold cursor-pointer">
                          <UploadCloud className="w-3.5 h-3.5 text-[var(--brand-interactive)]" />
                          <span>{bn ? 'ফাইল বেছে নিন বা ড্র্যাগ করুন' : 'Choose File or Drag & Drop'}</span>
                          <input
                            type="file"
                            className="sr-only"
                            accept={doc.acceptedFormats || '.pdf,.png,.jpg,.jpeg,.webp'}
                            onChange={(e) => {
                              handleSelectFile(doc.id, doc.labelEn, doc.maxSizeMb, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 5: Notes & Submit */}
            <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)] font-medium">
                  {bn ? 'অতিরিক্ত মন্তব্য / ডেলিভারি নোট' : 'Additional Remarks / Technical Notes'}
                </span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mill certificate details, partial shipment capability, bank LC notes..."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-[11px] leading-relaxed">
                <input
                  required
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5"
                />
                <span>{bn ? config.termsNoteBn : config.termsNoteEn}</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {bn
                    ? 'সকল দরপত্র গোপনীয়ভাবে সংরক্ষিত ও সরাসরি ERP-তে জমা হয়।'
                    : 'Encrypted transfer · Routed directly to MinMax Procurement ERP.'}
                </span>
                <button
                  type="submit"
                  data-testid="vendor-rfq-submit-btn"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? bn
                        ? 'জমা হচ্ছে...'
                        : 'Submitting Sealed Bid...'
                      : bn
                      ? 'কোটেশন ও ডকুমেন্ট জমা দিন'
                      : 'Submit Official Quotation'}
                  </span>
                </button>
              </div>
            </section>
          </form>
        </div>
      )}
    </div>
  );
};
