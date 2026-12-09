import { ComplaintSeverity, ComplaintStatus } from './types';

export interface ComplaintSubmissionInput {
  customerName?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  orderOrQuoteRef?: string;
  category?: string;
  severity?: ComplaintSeverity;
  subject?: string;
  description?: string;
  consentGiven?: boolean;
  website_hp?: string;
}

export interface ConsultationSubmissionInput {
  name?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  country?: string;
  consultationType?: string;
  preferredDate?: string;
  preferredSlot?: string;
  warehouseAreaSqft?: string;
  notes?: string;
  consentGiven?: boolean;
  website_hp?: string;
}

export function buildComplaintTicketNumber(existingCount: number, year = 2026): string {
  return `CMP-${year}-${String(201 + Math.max(0, existingCount)).padStart(4, '0')}`;
}

export function validateCustomerComplaintInput(input: ComplaintSubmissionInput): {
  ok: boolean;
  error?: string;
  isHoneypot?: boolean;
} {
  if (input.website_hp && input.website_hp.trim() !== '') {
    return { ok: true, isHoneypot: true };
  }
  if (!input.customerName?.trim()) {
    return { ok: false, error: 'Customer contact name is required.' };
  }
  if (!input.phone?.trim() && !input.email?.trim()) {
    return { ok: false, error: 'At least an email address or phone number is required.' };
  }
  if (input.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!input.subject?.trim() || input.subject.trim().length < 4) {
    return { ok: false, error: 'Please enter a concise complaint subject (at least 4 characters).' };
  }
  if (!input.description?.trim() || input.description.trim().length < 10) {
    return { ok: false, error: 'Please describe the issue or rack location (at least 10 characters).' };
  }
  if (!input.consentGiven) {
    return { ok: false, error: 'Please confirm privacy consent so our engineering QC desk can follow up.' };
  }
  return { ok: true };
}

export function validateConsultationSubmissionInput(input: ConsultationSubmissionInput): {
  ok: boolean;
  error?: string;
  isHoneypot?: boolean;
} {
  if (input.website_hp && input.website_hp.trim() !== '') {
    return { ok: true, isHoneypot: true };
  }
  if (!input.name?.trim()) {
    return { ok: false, error: 'Full name is required.' };
  }
  if (!input.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { ok: false, error: 'A valid business email address is required.' };
  }
  if (!input.phone?.trim()) {
    return { ok: false, error: 'Phone or WhatsApp number is required.' };
  }
  if (!input.preferredDate?.trim()) {
    return { ok: false, error: 'Please select a preferred consultation date.' };
  }
  if (!input.consentGiven) {
    return { ok: false, error: 'Please confirm privacy consent to schedule your consultation.' };
  }
  return { ok: true };
}

export const COMPLAINT_STATUS_ORDER: ComplaintStatus[] = [
  'open',
  'investigating',
  'action_in_progress',
  'resolved',
  'closed',
];

export function formatComplaintStatusLabel(status: ComplaintStatus): string {
  switch (status) {
    case 'open':
      return 'Open / Logged';
    case 'investigating':
      return 'QC Investigating';
    case 'action_in_progress':
      return 'Field Action in Progress';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
  }
}

export function normalizePublicRoutePath(pathname: string): string {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const aliases: Record<string, string> = {
    '/careers': '/career',
    '/insights': '/blog',
    '/downloads': '/brochures',
    '/concern': '/company',
    '/about-us': '/about',
    '/case-studies': '/case-studies',
  };
  return aliases[clean] || clean;
}
