import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Mail,
  Plus,
  Save,
  Search,
  Settings2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { HrPerformanceDashboard } from './HrPerformanceDashboard';
import { DEFAULT_CAREER_FORM_CONFIG } from '../config/company';
import {
  CareerCustomField,
  CareerDocumentSlot,
  CareerFieldType,
  CareerFormConfig,
  JobApplicant,
  JobOpening,
  Language,
  ThemeMode,
} from '../core/types';
import { formatDateDDMMYYYY } from '../core/locale';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface HrCareersModuleViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
}

type HrTab = 'performance' | 'applicants' | 'form-builder' | 'jobs';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const HrCareersModuleView: React.FC<HrCareersModuleViewProps> = ({
  data,
  theme = 'light',
  onUpdated,
}) => {
  const canEditHr =
    data.roleCapabilities.canManageWebsiteCms ||
    data.viewer.departmentId === 'dept-hr' ||
    data.viewer.role === 'MD' ||
    data.viewer.role === 'DIRECTOR' ||
    data.viewer.role === 'IT_ADMIN';

  const [tab, setTab] = useState<HrTab>('performance');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Applicant review drafts
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Form builder state
  const [formConfig, setFormConfig] = useState<CareerFormConfig>(
    data.careerFormConfig || DEFAULT_CAREER_FORM_CONFIG
  );
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CareerFieldType>('text');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  const [newSlotLabel, setNewSlotLabel] = useState('');
  const [newSlotDesc, setNewSlotDesc] = useState('');
  const [newSlotRequired, setNewSlotRequired] = useState(false);

  // Job Opening editor state
  const [editingJob, setEditingJob] = useState<JobOpening>({
    id: '',
    departmentId: data.departments[0]?.id || 'dept-eng',
    titleEn: '',
    titleBn: '',
    location: 'Uttara HQ / Gazipur Plant',
    employmentType: 'Full-time',
    experienceRequired: '2+ Years',
    requirements: ['Bachelor / Diploma in relevant discipline'],
    salaryRange: 'Negotiable',
    vacancies: 1,
    deadline: '2026-12-31',
    publishedToWeb: true,
    createdAt: '',
    updatedAt: '',
    syncStatus: 'synced',
  });
  const [requirementsText, setRequirementsText] = useState(
    'Bachelor / Diploma in relevant discipline\nStrong domain & safety execution'
  );

  const filteredApplicants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return data.jobApplicants.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.applicantName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        (app.jobTitleSnapshot || '').toLowerCase().includes(q)
      );
    });
  }, [data.jobApplicants, statusFilter, searchTerm]);

  const totalAttachments = useMemo(
    () => data.jobApplicants.reduce((sum, app) => sum + (app.attachments?.length || 0), 0),
    [data.jobApplicants]
  );

  async function handleUpdateApplicant(app: JobApplicant, nextStatus: JobApplicant['status']) {
    if (!canEditHr) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const notes = noteDrafts[app.id] ?? app.reviewNotes ?? '';
      const updated = await storageService.updateJobApplicantStatus(app.id, nextStatus, notes);
      onUpdated(updated);
      setMsg(`Updated "${app.applicantName}" status to ${nextStatus.toUpperCase()}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function handleAddCustomField() {
    if (!newFieldLabel.trim()) return;
    const newField: CareerCustomField = {
      id: `field_${Date.now()}`,
      labelEn: newFieldLabel.trim(),
      labelBn: newFieldLabel.trim(),
      type: newFieldType,
      placeholder: newFieldPlaceholder.trim() || `Enter ${newFieldLabel.trim()}`,
      required: newFieldRequired,
      enabled: true,
      options:
        newFieldType === 'select'
          ? newFieldOptions
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean)
          : undefined,
    };
    setFormConfig((prev) => ({
      ...prev,
      customFields: [...prev.customFields, newField],
    }));
    setNewFieldLabel('');
    setNewFieldPlaceholder('');
    setNewFieldOptions('');
    setNewFieldRequired(false);
  }

  function handleAddDocSlot() {
    if (!newSlotLabel.trim()) return;
    const slot: CareerDocumentSlot = {
      id: `doc_${Date.now()}`,
      labelEn: newSlotLabel.trim(),
      labelBn: newSlotLabel.trim(),
      description: newSlotDesc.trim() || 'Supporting document (PDF, DOC, DOCX, or Image).',
      required: newSlotRequired,
      enabled: true,
      acceptedExtensions: '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp',
    };
    setFormConfig((prev) => ({
      ...prev,
      documentSlots: [...prev.documentSlots, slot],
    }));
    setNewSlotLabel('');
    setNewSlotDesc('');
    setNewSlotRequired(false);
  }

  async function handleSaveFormConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditHr) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const updated = await storageService.saveCareerFormConfig(formConfig);
      onUpdated(updated);
      setFormConfig(updated.careerFormConfig || formConfig);
      setMsg('Careers form boxes & document upload slots synced to public /career page.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveJob(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditHr || !editingJob.titleEn.trim()) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const parsedReqs = requirementsText
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean);
      const updated = await storageService.saveJobOpening({
        ...editingJob,
        titleBn: editingJob.titleBn.trim() || editingJob.titleEn.trim(),
        requirements: parsedReqs,
      });
      onUpdated(updated);
      setMsg(`Saved job position "${editingJob.titleEn}".`);
      setEditingJob((prev) => ({
        ...prev,
        id: '',
        titleEn: '',
        titleBn: '',
      }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{formConfig.recipientEmail || 'hr@minmaxbd.net'}</span>
          </div>
          <h1 className="text-xl font-display font-bold mt-0.5">
            HR Performance Analytics, CV Intake &amp; Recruitment
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Monitor employee KPIs &amp; task completion trends, review candidate CVs, customize /career form boxes, and manage job openings.
          </p>
        </div>

        {/* Single-row Desktop Tab Bar */}
        <div className="inline-flex flex-wrap xl:flex-nowrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs shrink-0">
          <button
            type="button"
            onClick={() => setTab('performance')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'performance'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Performance &amp; KPIs</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('applicants')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'applicants'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Applicants ({data.jobApplicants.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('form-builder')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'form-builder'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Careers Form Builder</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('jobs')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'jobs'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Jobs ({data.jobOpenings.length})</span>
          </button>
        </div>
      </div>

      {/* Recruitment Summary KPIs (shown on recruitment/form tabs so Performance dashboard stays clean) */}
      {tab !== 'performance' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Total Applications</div>
            <div className="text-xl font-mono font-bold tabular-nums mt-1">{data.jobApplicants.length}</div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Shortlisted / Interview</div>
            <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {data.jobApplicants.filter((a) => a.status === 'shortlisted' || a.status === 'interview').length}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Uploaded CVs &amp; Docs</div>
            <div className="text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
              {totalAttachments}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Custom Boxes / Upload Slots</div>
            <div className="text-xl font-mono font-bold tabular-nums mt-1">
              {formConfig.customFields.filter((f) => f.enabled).length} / {formConfig.documentSlots.filter((d) => d.enabled).length}
            </div>
          </div>
        </div>
      )}

      {msg && (
        <div role="status" className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div role="alert" className="p-3 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs">
          {err}
        </div>
      )}

      {/* TAB 0: Visual HR Performance Dashboard */}
      {tab === 'performance' && <HrPerformanceDashboard data={data} theme={theme} />}

      {/* TAB 1: Applicants & Uploaded Documents */}
      {tab === 'applicants' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 text-xs">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                placeholder="Search candidates by name, email, phone, or role..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#18181b]"
              />
            </div>
            <select
              aria-label="Filter applicants by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#18181b]"
            >
              <option value="all">All Statuses</option>
              <option value="applied">Applied</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="interview">Interview</option>
              <option value="hired">Hired</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {filteredApplicants.length === 0 ? (
            <div className="p-8 text-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] text-xs text-zinc-500">
              No job applicants match your filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredApplicants.map((app) => {
                const jobTitle =
                  app.jobTitleSnapshot ||
                  data.jobOpenings.find((j) => j.id === app.jobId)?.titleEn ||
                  app.jobId;
                const answerEntries = Object.entries(app.customAnswers || {});
                const files = app.attachments || [];
                return (
                  <article
                    key={app.id}
                    className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-4 text-xs"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-display font-bold text-zinc-900 dark:text-zinc-50">
                            {app.applicantName}
                          </h2>
                          <span className="font-mono text-[11px] uppercase text-[var(--brand-interactive)]">
                            {app.status}
                          </span>
                          {app.requirementChecklistMet && (
                            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                              · Requirements Confirmed
                            </span>
                          )}
                        </div>
                        <div className="text-zinc-500">
                          Role: <strong className="text-zinc-800 dark:text-zinc-200">{jobTitle}</strong> ·{' '}
                          {app.email} · {app.phone} · {app.experienceYears} yrs exp ·{' '}
                          {formatDateDDMMYYYY(app.createdAt)}
                        </div>
                      </div>

                      {canEditHr && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Change status for ${app.applicantName}`}
                            value={app.status}
                            disabled={saving}
                            onChange={(e) =>
                              handleUpdateApplicant(app, e.target.value as JobApplicant['status'])
                            }
                            className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium"
                          >
                            <option value="applied">Applied</option>
                            <option value="shortlisted">Shortlisted</option>
                            <option value="interview">Interview</option>
                            <option value="hired">Hired</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {app.coverNote && (
                      <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-zinc-900/50 p-3 rounded border border-zinc-200 dark:border-zinc-800">
                        {app.coverNote}
                      </p>
                    )}

                    {answerEntries.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {answerEntries.map(([fieldId, value]) => {
                          const fieldDef = formConfig.customFields.find((f) => f.id === fieldId);
                          return (
                            <div
                              key={fieldId}
                              className="p-2.5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40"
                            >
                              <div className="text-[11px] text-zinc-500">
                                {fieldDef?.labelEn || fieldId}
                              </div>
                              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 break-words">
                                {value}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Uploaded CVs & Supporting Documents */}
                    <div className="space-y-1.5">
                      <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                        Uploaded CV &amp; Supporting Documents ({files.length})
                      </div>
                      {files.length === 0 ? (
                        <div className="text-zinc-500">No file attachments submitted.</div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {files.map((att) => (
                            <a
                              key={att.id}
                              href={att.dataUrl}
                              download={att.fileName}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:border-[var(--brand-primary)] transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                              <span className="font-medium">{att.label}:</span>
                              <span className="font-mono text-[11px]">{att.fileName}</span>
                              <span className="text-[10px] text-zinc-500">({formatBytes(att.sizeBytes)})</span>
                              <Download className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {canEditHr && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <input
                          type="text"
                          placeholder="Add HR interview or screening note..."
                          value={noteDrafts[app.id] ?? app.reviewNotes ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))
                          }
                          className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateApplicant(app, app.status)}
                          className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold shrink-0"
                        >
                          Save HR Note
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ERP Controlled Careers Form & Document Upload Builder */}
      {tab === 'form-builder' && (
        <form onSubmit={handleSaveFormConfig} className="space-y-6 text-xs">
          <section className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-4">
            <h2 className="text-sm font-display font-bold">
              Public Careers Page Settings &amp; Extra Document Policy
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="space-y-1">
                <span className="text-zinc-500">HR Recipient Email</span>
                <input
                  disabled={!canEditHr}
                  type="email"
                  value={formConfig.recipientEmail}
                  onChange={(e) => setFormConfig({ ...formConfig, recipientEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Max Extra Supporting Docs</span>
                <input
                  disabled={!canEditHr}
                  type="number"
                  min={0}
                  max={10}
                  value={formConfig.maxExtraUploads}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, maxExtraUploads: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-500">Max File Size Per Upload (MB)</span>
                <input
                  disabled={!canEditHr}
                  type="number"
                  min={1}
                  max={5}
                  value={formConfig.maxFileSizeMb}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, maxFileSizeMb: Number(e.target.value) || 2 })
                  }
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-5">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canEditHr}
                  checked={formConfig.allowGeneralApplication}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, allowGeneralApplication: e.target.checked })
                  }
                />
                <span>Allow &ldquo;General CV Bank&rdquo; Applications</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canEditHr}
                  checked={formConfig.allowExtraCandidateUploads}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, allowExtraCandidateUploads: e.target.checked })
                  }
                />
                <span>Allow Candidates to Add Extra Supporting Document Uploads</span>
              </label>
            </div>
          </section>

          {/* Dynamic Form Boxes Builder */}
          <section className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-bold">
                Application Form Boxes ({formConfig.customFields.length})
              </h2>
              <span className="text-zinc-500">Add, reorder, require, or toggle boxes on /career</span>
            </div>

            <div className="space-y-2.5">
              {formConfig.customFields.map((field, index) => (
                <div
                  key={field.id}
                  className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                >
                  <input
                    disabled={!canEditHr}
                    value={field.labelEn}
                    onChange={(e) => {
                      const next = formConfig.customFields.map((f, idx) =>
                        idx === index ? { ...f, labelEn: e.target.value, labelBn: e.target.value } : f
                      );
                      setFormConfig({ ...formConfig, customFields: next });
                    }}
                    className="md:col-span-4 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-medium"
                  />
                  <select
                    disabled={!canEditHr}
                    value={field.type}
                    onChange={(e) => {
                      const next = formConfig.customFields.map((f, idx) =>
                        idx === index ? { ...f, type: e.target.value as CareerFieldType } : f
                      );
                      setFormConfig({ ...formConfig, customFields: next });
                    }}
                    className="md:col-span-2 px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  >
                    <option value="text">Text</option>
                    <option value="textarea">Multi-line</option>
                    <option value="number">Number</option>
                    <option value="select">Dropdown</option>
                    <option value="url">URL</option>
                    <option value="date">Date</option>
                  </select>
                  <input
                    disabled={!canEditHr}
                    placeholder="Placeholder"
                    value={field.placeholder}
                    onChange={(e) => {
                      const next = formConfig.customFields.map((f, idx) =>
                        idx === index ? { ...f, placeholder: e.target.value } : f
                      );
                      setFormConfig({ ...formConfig, customFields: next });
                    }}
                    className="md:col-span-3 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                  <div className="md:col-span-3 flex items-center justify-end gap-3">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        disabled={!canEditHr}
                        checked={field.required}
                        onChange={(e) => {
                          const next = formConfig.customFields.map((f, idx) =>
                            idx === index ? { ...f, required: e.target.checked } : f
                          );
                          setFormConfig({ ...formConfig, customFields: next });
                        }}
                      />
                      <span>Required</span>
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        disabled={!canEditHr}
                        checked={field.enabled}
                        onChange={(e) => {
                          const next = formConfig.customFields.map((f, idx) =>
                            idx === index ? { ...f, enabled: e.target.checked } : f
                          );
                          setFormConfig({ ...formConfig, customFields: next });
                        }}
                      />
                      <span>Show</span>
                    </label>
                    {canEditHr && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormConfig({
                            ...formConfig,
                            customFields: formConfig.customFields.filter((_, idx) => idx !== index),
                          })
                        }
                        aria-label={`Remove ${field.labelEn}`}
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canEditHr && (
              <div className="p-3.5 rounded border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2.5">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  + Add New Custom Form Box
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    placeholder="Box Label (e.g., AutoCAD Experience or Preferred Shift)"
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    className="md:col-span-4 px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <select
                    aria-label="New field type"
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as CareerFieldType)}
                    className="md:col-span-2 px-2 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  >
                    <option value="text">Text</option>
                    <option value="textarea">Multi-line</option>
                    <option value="number">Number</option>
                    <option value="select">Dropdown</option>
                    <option value="url">URL</option>
                    <option value="date">Date</option>
                  </select>
                  <input
                    placeholder={
                      newFieldType === 'select'
                        ? 'Options comma-separated (Day Shift, Night Shift)'
                        : 'Placeholder text'
                    }
                    value={newFieldType === 'select' ? newFieldOptions : newFieldPlaceholder}
                    onChange={(e) =>
                      newFieldType === 'select'
                        ? setNewFieldOptions(e.target.value)
                        : setNewFieldPlaceholder(e.target.value)
                    }
                    className="md:col-span-3 px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={newFieldRequired}
                        onChange={(e) => setNewFieldRequired(e.target.checked)}
                      />
                      <span>Required</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddCustomField}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Box</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Document Upload Slots Builder */}
          <section className="p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-bold flex items-center gap-2">
                <Upload className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Document Upload Slots ({formConfig.documentSlots.length})</span>
              </h2>
            </div>

            <div className="space-y-2.5">
              {formConfig.documentSlots.map((slot, index) => (
                <div
                  key={slot.id}
                  className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                >
                  <input
                    disabled={!canEditHr}
                    value={slot.labelEn}
                    onChange={(e) => {
                      const next = formConfig.documentSlots.map((s, idx) =>
                        idx === index ? { ...s, labelEn: e.target.value, labelBn: e.target.value } : s
                      );
                      setFormConfig({ ...formConfig, documentSlots: next });
                    }}
                    className="md:col-span-4 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-medium"
                  />
                  <input
                    disabled={!canEditHr}
                    placeholder="Upload guidance description"
                    value={slot.description}
                    onChange={(e) => {
                      const next = formConfig.documentSlots.map((s, idx) =>
                        idx === index ? { ...s, description: e.target.value } : s
                      );
                      setFormConfig({ ...formConfig, documentSlots: next });
                    }}
                    className="md:col-span-5 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                  <div className="md:col-span-3 flex items-center justify-end gap-3">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        disabled={!canEditHr}
                        checked={slot.required}
                        onChange={(e) => {
                          const next = formConfig.documentSlots.map((s, idx) =>
                            idx === index ? { ...s, required: e.target.checked } : s
                          );
                          setFormConfig({ ...formConfig, documentSlots: next });
                        }}
                      />
                      <span>Required</span>
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        disabled={!canEditHr}
                        checked={slot.enabled}
                        onChange={(e) => {
                          const next = formConfig.documentSlots.map((s, idx) =>
                            idx === index ? { ...s, enabled: e.target.checked } : s
                          );
                          setFormConfig({ ...formConfig, documentSlots: next });
                        }}
                      />
                      <span>Show</span>
                    </label>
                    {canEditHr && slot.id !== 'cv_resume' && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormConfig({
                            ...formConfig,
                            documentSlots: formConfig.documentSlots.filter((_, idx) => idx !== index),
                          })
                        }
                        aria-label={`Remove slot ${slot.labelEn}`}
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canEditHr && (
              <div className="p-3.5 rounded border border-dashed border-zinc-300 dark:border-zinc-700 space-y-2.5">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  + Add Additional Document Upload Option
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    placeholder="Upload Box Title (e.g., NID / Passport Scan)"
                    value={newSlotLabel}
                    onChange={(e) => setNewSlotLabel(e.target.value)}
                    className="md:col-span-4 px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <input
                    placeholder="Instructions for candidate"
                    value={newSlotDesc}
                    onChange={(e) => setNewSlotDesc(e.target.value)}
                    className="md:col-span-5 px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={newSlotRequired}
                        onChange={(e) => setNewSlotRequired(e.target.checked)}
                      />
                      <span>Required</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddDocSlot}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Slot</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {canEditHr && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{saving ? 'Saving Configuration...' : 'Save Careers Form & Sync Public Website'}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: Open Jobs & Requirements */}
      {tab === 'jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-7 space-y-3">
            {data.jobOpenings.map((job) => (
              <div
                key={job.id}
                className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-sm">{job.titleEn}</div>
                    <div className="text-zinc-500">
                      {job.location} · {job.employmentType} · Exp: {job.experienceRequired}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[11px] ${
                        job.publishedToWeb ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {job.publishedToWeb ? 'Published' : 'Hidden'}
                    </span>
                    {canEditHr && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJob(job);
                          setRequirementsText((job.requirements || []).join('\n'));
                        }}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
                {Array.isArray(job.requirements) && job.requirements.length > 0 && (
                  <ul className="list-disc pl-4 text-zinc-600 dark:text-zinc-400 space-y-0.5">
                    {job.requirements.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {canEditHr && (
            <form
              onSubmit={handleSaveJob}
              className="lg:col-span-5 p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] space-y-3 self-start"
            >
              <h2 className="text-sm font-display font-bold">
                {editingJob.id ? 'Edit Job Opening' : 'Publish New Job Opening'}
              </h2>
              <label className="block space-y-1">
                <span className="text-zinc-500">Job Title (EN) *</span>
                <input
                  required
                  value={editingJob.titleEn}
                  onChange={(e) => setEditingJob({ ...editingJob, titleEn: e.target.value })}
                  placeholder="e.g., Powder Coating QC Supervisor"
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-zinc-500">Location</span>
                <input
                  value={editingJob.location}
                  onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-500">Experience</span>
                  <input
                    value={editingJob.experienceRequired}
                    onChange={(e) =>
                      setEditingJob({ ...editingJob, experienceRequired: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500">Salary Range</span>
                  <input
                    value={editingJob.salaryRange || ''}
                    onChange={(e) => setEditingJob({ ...editingJob, salaryRange: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-zinc-500">Job Requirements (One per line)</span>
                <textarea
                  rows={4}
                  value={requirementsText}
                  onChange={(e) => setRequirementsText(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingJob.publishedToWeb}
                  onChange={(e) =>
                    setEditingJob({ ...editingJob, publishedToWeb: e.target.checked })
                  }
                />
                <span>Published on Public Website (/career)</span>
              </label>
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold"
                >
                  {editingJob.id ? 'Update Job Role' : 'Publish Job Opening'}
                </button>
                {editingJob.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingJob({
                        ...editingJob,
                        id: '',
                        titleEn: '',
                        titleBn: '',
                      })
                    }
                    className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700"
                  >
                    New
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
