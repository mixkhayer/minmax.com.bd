import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  FileText,
  Mail,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_CAREER_FORM_CONFIG } from '../../config/company';
import { formatWhatsAppTarget } from '../../lib/scrollHelper';
import { CareerAttachment, Language, PublicSitePayload } from '../../core/types';
import { storageService } from '../../services/storageService';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  readFileAsDataUrlWithProgress,
  UploadValidationRules,
  validateUploadFile,
} from '../../lib/actionStatus';
import { ActionStatusNotice } from '../ActionStatusNotice';

interface PublicCareerSectionProps {
  siteData: PublicSitePayload;
  language: Language;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PublicCareerSection: React.FC<PublicCareerSectionProps> = ({
  siteData,
  language,
}) => {
  const { companyProfile, jobOpenings } = siteData;
  const careerConfig = siteData.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG;
  const recipientEmail = careerConfig.recipientEmail || companyProfile.emails.hr || 'hr@minmaxbd.net';
  const waTarget = formatWhatsAppTarget(companyProfile.whatsappNumber || '8801713001300');

  const formRef = useRef<HTMLFormElement | null>(null);
  const [applyJobId, setApplyJobId] = useState<string | null>(jobOpenings[0]?.id ?? null);
  const [applicantName, setApplicantName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [experienceYears, setExperienceYears] = useState<number>(2);
  const [coverNote, setCoverNote] = useState('');
  const [websiteHp, setWebsiteHp] = useState('');
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<CareerAttachment[]>([]);
  const [requirementChecklistMet, setRequirementChecklistMet] = useState(true);
  const [extraDocLabel, setExtraDocLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [careerSuccess, setCareerSuccess] = useState<{ applicationId: string; recipientEmail: string } | null>(null);
  const [careerErr, setCareerErr] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<ActionStatusState>(createIdleStatus());
  const [submitStatus, setSubmitStatus] = useState<ActionStatusState>(createIdleStatus());
  const submitAbortRef = useRef<AbortController | null>(null);
  const readAbortRef = useRef<AbortController | null>(null);

  const selectedJob = useMemo(
    () => jobOpenings.find((j) => j.id === applyJobId) ?? null,
    [jobOpenings, applyJobId]
  );

  const enabledCustomFields = useMemo(
    () => careerConfig.customFields.filter((f) => f.enabled),
    [careerConfig.customFields]
  );

  const enabledDocSlots = useMemo(
    () => careerConfig.documentSlots.filter((s) => s.enabled),
    [careerConfig.documentSlots]
  );

  const extraAttachments = useMemo(
    () => attachments.filter((a) => a.slotId.startsWith('extra')),
    [attachments]
  );

  const maxBytes = (careerConfig.maxFileSizeMb || 2) * 1024 * 1024;

  function openApplyForm(jobId: string) {
    setApplyJobId(jobId);
    setCareerSuccess(null);
    setCareerErr(null);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  const CAREER_DOC_RULES: UploadValidationRules = useMemo(
    () => ({
      allowedExtensions: ['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg', '.webp', '.txt'],
      allowedMimePrefixesOrExact: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png',
        'image/jpeg',
        'image/webp',
        'text/plain',
      ],
      maxBytes,
      minBytes: 1,
      label: 'Career Attachment',
    }),
    [maxBytes]
  );

  async function handleSlotFileChange(slotId: string, slotLabel: string, file: File | null) {
    setCareerErr(null);
    const check = validateUploadFile(file, CAREER_DOC_RULES);
    if (!check.ok || !file) {
      setUploadStatus(createFailedStatus(check.reason!, check.code, false));
      setCareerErr(check.reason!);
      return;
    }

    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;
    setUploadStatus(createProgressStatus(15, `Reading ${file.name}...`));
    try {
      const dataUrl = await readFileAsDataUrlWithProgress(
        file,
        (pct) => setUploadStatus(createProgressStatus(20 + Math.round(pct * 0.75), `Preparing ${file.name} (${pct}%)...`)),
        controller.signal
      );
      const attachment: CareerAttachment = {
        id: `att-${slotId}-${Date.now()}`,
        slotId,
        label: slotLabel,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
      };
      setAttachments((prev) => [...prev.filter((a) => a.slotId !== slotId), attachment]);
      setUploadStatus(createDoneStatus(`${file.name} attached to ${slotLabel}.`));
    } catch (err) {
      const mapped = mapErrorToActionReason(err, `Failed to read "${file.name}".`);
      setUploadStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      setCareerErr(mapped.reason);
    }
  }

  async function handleExtraFileAdd(files: FileList | null) {
    if (!files || files.length === 0) return;
    setCareerErr(null);
    const remainingSlots = Math.max(0, careerConfig.maxExtraUploads - extraAttachments.length);
    if (remainingSlots <= 0) {
      const msg = `Maximum ${careerConfig.maxExtraUploads} extra document uploads allowed.`;
      setUploadStatus(createFailedStatus(msg, 'LIMIT_REACHED', false));
      setCareerErr(msg);
      return;
    }

    const chosen = Array.from(files).slice(0, remainingSlots);
    const nextItems: CareerAttachment[] = [];
    readAbortRef.current?.abort();
    const controller = new AbortController();
    readAbortRef.current = controller;

    for (let i = 0; i < chosen.length; i++) {
      const file = chosen[i];
      const check = validateUploadFile(file, CAREER_DOC_RULES);
      if (!check.ok) {
        setUploadStatus(createFailedStatus(check.reason!, check.code, false));
        setCareerErr(check.reason!);
        return;
      }
      setUploadStatus(
        createProgressStatus(Math.round(((i + 0.3) / chosen.length) * 90), `Reading ${file.name}...`)
      );
      try {
        const dataUrl = await readFileAsDataUrlWithProgress(
          file,
          (pct) =>
            setUploadStatus(
              createProgressStatus(
                Math.round(((i + pct / 100) / chosen.length) * 95),
                `Preparing ${file.name} (${pct}%)...`
              )
            ),
          controller.signal
        );
        nextItems.push({
          id: `att-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          slotId: `extra-${Date.now()}-${nextItems.length}`,
          label: extraDocLabel.trim() || 'Additional Supporting Document',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, `Failed to attach "${file.name}".`);
        setUploadStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
        setCareerErr(mapped.reason);
        return;
      }
    }

    setAttachments((prev) => [...prev, ...nextItems]);
    setExtraDocLabel('');
    setUploadStatus(createDoneStatus(`Attached ${nextItems.length} additional supporting document(s).`));
  }

  function removeAttachment(attachmentId: string) {
    setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
  }

  async function executeSubmitCareer() {
    if (!applyJobId) return;
    setCareerErr(null);
    setCareerSuccess(null);

    for (const field of enabledCustomFields) {
      if (field.required && !String(customAnswers[field.id] ?? '').trim()) {
        const msg = `Please complete required field: ${field.labelEn}`;
        setSubmitStatus(createFailedStatus(msg, 'VALIDATION_ERROR', false));
        setCareerErr(msg);
        return;
      }
    }
    for (const slot of enabledDocSlots) {
      if (slot.required && !attachments.some((a) => a.slotId === slot.id)) {
        const msg = `Please upload the required document: ${slot.labelEn}`;
        setSubmitStatus(createFailedStatus(msg, 'VALIDATION_ERROR', false));
        setCareerErr(msg);
        return;
      }
    }

    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;

    setSubmitting(true);
    setSubmitStatus(createProgressStatus(15, 'Validating CV & applicant details...'));
    try {
      const res = await storageService.applyPublicCareer(
        {
          jobId: applyJobId,
          applicantName,
          email,
          phone,
          experienceYears: Number(experienceYears) || 0,
          coverNote,
          customAnswers,
          attachments,
          requirementChecklistMet,
          website_hp: websiteHp,
        },
        {
          onProgress: (pct) =>
            setSubmitStatus(createProgressStatus(20 + Math.round(pct * 0.75), `Sending CV & documents (${pct}%)...`)),
          signal: controller.signal,
        }
      );
      setSubmitStatus(
        createDoneStatus(
          `Application ${res.applicationId || ''} delivered to ${res.recipientEmail || recipientEmail}.`
        )
      );
      setCareerSuccess({
        applicationId: res.applicationId || `APP-${Date.now()}`,
        recipientEmail: res.recipientEmail || recipientEmail,
      });
      setApplicantName('');
      setEmail('');
      setPhone('');
      setExperienceYears(2);
      setCoverNote('');
      setCustomAnswers({});
      setAttachments([]);
      setWebsiteHp('');
      setUploadStatus(createIdleStatus());
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not submit application. Please retry.');
      setSubmitStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      setCareerErr(mapped.reason);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitCareerApplication(e: React.FormEvent) {
    e.preventDefault();
    await executeSubmitCareer();
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-[var(--brand-interactive)]">
            <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{recipientEmail}</span>
            <span aria-hidden="true">·</span>
            <span>{waTarget.displayNumber}</span>
          </div>
          <h1 className="text-3xl font-display font-bold">
            {language === 'bn' ? careerConfig.headlineBn : careerConfig.headlineEn}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-3xl">
            {language === 'bn' ? careerConfig.subtextBn : careerConfig.subtextEn}
          </p>
        </div>

        {careerConfig.allowGeneralApplication && (
          <button
            type="button"
            onClick={() => openApplyForm('general-cv')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-md border border-[var(--brand-primary)] text-[var(--brand-interactive)] hover:bg-[var(--brand-tint)] shrink-0 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Submit General CV</span>
          </button>
        )}
      </div>

      {/* Open Roles + Requirements */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <h2 className="text-base font-display font-bold text-zinc-900 dark:text-zinc-100">
            Open Positions ({jobOpenings.length})
          </h2>
          <span>Direct HR Sync → {recipientEmail}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {jobOpenings.map((job) => {
            const isSelected = applyJobId === job.id;
            return (
              <div
                key={job.id}
                className={`p-5 rounded-lg border bg-white dark:bg-[#18181b] flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'border-[var(--brand-primary)]'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-display font-bold">
                      {language === 'bn' ? job.titleBn : job.titleEn}
                    </h3>
                    {job.vacancies ? (
                      <span className="text-[11px] font-mono text-[var(--brand-interactive)] shrink-0">
                        {job.vacancies} {job.vacancies === 1 ? 'Vacancy' : 'Vacancies'}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-zinc-500 flex flex-wrap gap-x-2 gap-y-1">
                    <span>{job.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.employmentType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Exp: {job.experienceRequired}</span>
                  </div>
                  {(job.salaryRange || job.deadline) && (
                    <div className="text-[11px] font-mono text-zinc-500 flex flex-wrap gap-x-3">
                      {job.salaryRange && <span>Salary: {job.salaryRange}</span>}
                      {job.deadline && <span>Deadline: {job.deadline}</span>}
                    </div>
                  )}
                  {Array.isArray(job.requirements) && job.requirements.length > 0 && (
                    <div className="pt-1 space-y-1">
                      <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                        Key Requirements:
                      </div>
                      <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                        {job.requirements.map((req, idx) => (
                          <li key={idx}>{req}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                  <a
                    href={`mailto:${recipientEmail}?subject=${encodeURIComponent(`Application: ${job.titleEn}`)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 hover:text-[var(--brand-interactive)]"
                  >
                    <Mail className="w-3 h-3" aria-hidden="true" />
                    <span>{recipientEmail}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => openApplyForm(job.id)}
                    className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white shrink-0"
                  >
                    {isSelected ? 'Selected Below' : 'Apply Now'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* CV & Requirement Application Form */}
      {applyJobId && (
        <form
          ref={formRef}
          onSubmit={submitCareerApplication}
          data-testid="career-application-form"
          className="p-6 sm:p-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-6 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <div>
              <div className="text-[11px] font-mono text-[var(--brand-interactive)]">
                HR RECRUITMENT INTAKE · {recipientEmail}
              </div>
              <h2 className="text-lg font-display font-bold mt-0.5">
                {selectedJob
                  ? `Apply for ${language === 'bn' ? selectedJob.titleBn : selectedJob.titleEn}`
                  : 'Submit General CV & Credentials'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setApplyJobId(null)}
              aria-label="Close application form"
              className="self-start sm:self-auto p-1.5 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {careerSuccess && (
            <div
              role="status"
              data-testid="career-submit-success"
              className="p-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-semibold text-sm">
                  Application &amp; CV Received by MinMax HR ERP
                </div>
                <div>
                  Reference ID: <span className="font-mono font-bold">{careerSuccess.applicationId}</span> · Routed to{' '}
                  <span className="font-mono">{careerSuccess.recipientEmail}</span>.
                </div>
              </div>
            </div>
          )}

          {/* Role Selector & Requirements Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <label className="lg:col-span-6 space-y-1">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                Position Applied For *
              </span>
              <select
                value={applyJobId}
                onChange={(e) => setApplyJobId(e.target.value)}
                className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                {jobOpenings.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.titleEn} ({job.location})
                  </option>
                ))}
                {careerConfig.allowGeneralApplication && (
                  <option value="general-cv">General Application / Future Talent Bank</option>
                )}
              </select>
            </label>

            {selectedJob && Array.isArray(selectedJob.requirements) && selectedJob.requirements.length > 0 && (
              <div className="lg:col-span-6 p-3.5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-1.5">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Role Requirements Checklist
                </div>
                <ul className="space-y-1 text-[11px] text-zinc-600 dark:text-zinc-400 list-disc pl-4">
                  {selectedJob.requirements.map((req, idx) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Core Applicant Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Full Name *</span>
              <input
                required
                placeholder="e.g., Tanvir Ahmed"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Email Address *</span>
              <input
                required
                type="email"
                placeholder="candidate@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Phone / WhatsApp Number *</span>
              <input
                required
                placeholder="+880 17XX-XXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Total Years of Experience *</span>
              <input
                required
                type="number"
                min={0}
                max={45}
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
          </div>

          {/* ERP-Controlled Dynamic Form Boxes */}
          {enabledCustomFields.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Qualifications, Skills &amp; Requirement Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {enabledCustomFields.map((field) => {
                  const val = customAnswers[field.id] ?? '';
                  const labelText = `${language === 'bn' ? field.labelBn : field.labelEn}${
                    field.required ? ' *' : ''
                  }`;
                  const isWide = field.type === 'textarea';
                  return (
                    <label
                      key={field.id}
                      className={`space-y-1 ${isWide ? 'sm:col-span-2' : ''}`}
                    >
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {labelText}
                      </span>
                      {field.type === 'textarea' ? (
                        <textarea
                          rows={3}
                          required={field.required}
                          placeholder={field.placeholder}
                          value={val}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                        />
                      ) : field.type === 'select' ? (
                        <select
                          required={field.required}
                          value={val}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                        >
                          <option value="">{field.placeholder || 'Select an option'}</option>
                          {(field.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={field.type}
                          required={field.required}
                          placeholder={field.placeholder}
                          value={val}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Cover Note */}
          <label className="block space-y-1">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Cover Summary / Key Achievements
            </span>
            <textarea
              rows={3}
              placeholder="Summarize relevant factory, engineering, CAD, sales, or operations projects..."
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>

          {/* CV & ERP-Configured Document Upload Slots */}
          <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                CV &amp; Supporting Document Uploads
              </div>
              <span className="font-mono text-[11px] text-zinc-500">
                Max {careerConfig.maxFileSizeMb} MB per file (PDF, DOC, DOCX, PNG, JPG)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {enabledDocSlots.map((slot) => {
                const uploaded = attachments.find((a) => a.slotId === slot.id);
                const slotLabel = language === 'bn' ? slot.labelBn : slot.labelEn;
                return (
                  <div
                    key={slot.id}
                    className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {slotLabel} {slot.required ? <span className="text-rose-500">*</span> : null}
                        </div>
                        {slot.description && (
                          <div className="text-[11px] text-zinc-500 mt-0.5">{slot.description}</div>
                        )}
                      </div>
                    </div>

                    {uploaded ? (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate font-medium">{uploaded.fileName}</span>
                          <span className="font-mono text-[10px] shrink-0">
                            ({formatFileSize(uploaded.sizeBytes)})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAttachment(uploaded.id)}
                          aria-label={`Remove ${uploaded.fileName}`}
                          className="p-1 rounded hover:bg-emerald-500/20 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded border border-dashed border-zinc-400 dark:border-zinc-600 bg-white dark:bg-[#12151C] hover:border-[var(--brand-primary)] cursor-pointer font-medium">
                        <Upload className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                        <span>Choose File</span>
                        <input
                          type="file"
                          accept={slot.acceptedExtensions || '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp'}
                          onChange={(e) => {
                            handleSlotFileChange(slot.id, slot.labelEn, e.target.files?.[0] ?? null);
                            e.currentTarget.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Extra Ad-Hoc Document Upload Option */}
            {careerConfig.allowExtraCandidateUploads && (
              <div className="p-4 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Additional Supporting Documents ({extraAttachments.length} / {careerConfig.maxExtraUploads})
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Optionally upload extra documents (Recommendation Letter, Trade Certificate, NID, CAD Portfolio).
                    </div>
                  </div>
                </div>

                {extraAttachments.length > 0 && (
                  <div className="space-y-1.5">
                    {extraAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151C]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                          <span className="font-semibold truncate">{att.label}:</span>
                          <span className="truncate text-zinc-600 dark:text-zinc-300">{att.fileName}</span>
                          <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                            ({formatFileSize(att.sizeBytes)})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAttachment(att.id)}
                          aria-label={`Remove extra document ${att.fileName}`}
                          className="p-1 rounded text-rose-600 hover:bg-rose-500/10 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {extraAttachments.length < careerConfig.maxExtraUploads && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Document title (e.g., Recommendation Letter / Experience Cert)"
                      value={extraDocLabel}
                      onChange={(e) => setExtraDocLabel(e.target.value)}
                      className="flex-1 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold cursor-pointer hover:opacity-90 shrink-0">
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Extra Document</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                        onChange={(e) => {
                          handleExtraFileAdd(e.target.files);
                          e.currentTarget.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          <input
            type="text"
            tabIndex={-1}
            value={websiteHp}
            onChange={(e) => setWebsiteHp(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <label className="flex items-start gap-2 text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={requirementChecklistMet}
              onChange={(e) => setRequirementChecklistMet(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I confirm my qualifications match the selected role requirements and authorize MinMax Family HR ({recipientEmail}) to review my CV and attachments.
            </span>
          </label>

          <ActionStatusNotice
            status={uploadStatus}
            onCancel={() => readAbortRef.current?.abort()}
            onDismiss={() => setUploadStatus(createIdleStatus())}
          />

          <ActionStatusNotice
            status={submitStatus}
            onCancel={() => submitAbortRef.current?.abort()}
            onRetry={() => executeSubmitCareer()}
            onDismiss={() => setSubmitStatus(createIdleStatus())}
          />

          {careerErr && uploadStatus.status === 'idle' && submitStatus.status === 'idle' && (
            <div role="alert" className="p-3 rounded border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium">
              {careerErr}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-mono text-zinc-500">
              Attachments queued: {attachments.length} file(s) · Destination: {recipientEmail}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-white font-semibold"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{submitting ? 'Submitting CV & Application...' : 'Submit Application & CV to HR'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
