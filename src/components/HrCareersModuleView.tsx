import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Fingerprint,
  Mail,
  Plus,
  Save,
  Search,
  Settings2,
  Sliders,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { HrPerformanceDashboard } from './HrPerformanceDashboard';
import { BiometricAttendancePanel } from './BiometricAttendancePanel';
import { DepartmentKpiDeductionChart } from './DepartmentKpiDeductionChart';
import { AnimatedCounter } from './AnimatedCounter';
import { DEFAULT_CAREER_FORM_CONFIG } from '../config/company';
import { logCommandFlow } from '../core/commandMonitor';
import {
  CareerCustomField,
  CareerDocumentSlot,
  CareerFieldType,
  CareerFormConfig,
  JobApplicant,
  JobOpening,
  Language,
  PayrollPolicyComponent,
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

type HrTab = 'attendance' | 'performance' | 'applicants' | 'form-builder' | 'jobs' | 'payroll-policy';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const HrCareersModuleView: React.FC<HrCareersModuleViewProps> = ({
  data,
  language,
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

  const [newPolicyName, setNewPolicyName] = useState('');
  const [newPolicyType, setNewPolicyType] = useState<'allowance' | 'deduction' | 'bonus'>('allowance');
  const [newTargetUnit, setNewTargetUnit] = useState('HQ');
  const [newCalcType, setNewCalcType] = useState<'percentage_basic' | 'percentage_gross' | 'fixed_bdt' | 'kpi_slab'>('fixed_bdt');
  const [newAmountOrRate, setNewAmountOrRate] = useState<number>(2000);
  const [newFrequency, setNewFrequency] = useState<'monthly' | 'festival' | 'on_demand'>('monthly');
  const [newEffectiveDate, setNewEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [newNotes, setNewNotes] = useState('');

  async function handleSavePayrollPolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditHr) {
      setErr('Unauthorized: MD or HR Admin authorization required to save custom payroll policies.');
      return;
    }
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const payload: Partial<PayrollPolicyComponent> = {
        name: newPolicyName.trim(),
        type: newPolicyType,
        targetUnit: newTargetUnit,
        calculationType: newCalcType,
        amountOrRate: Number(newAmountOrRate) || 0,
        frequency: newFrequency,
        effectiveDate: newEffectiveDate,
        active: true,
        notes: newNotes.trim(),
      };
      const res = await storageService.savePayrollPolicy(payload);
      onUpdated(res.bootstrap);
      setMsg(`Successfully created/updated custom payroll policy "${newPolicyName.trim()}".`);
      setNewPolicyName('');
      setNewNotes('');
      logCommandFlow({
        module: 'Finance & Accounts',
        command: `Save Custom Payroll Policy (${newPolicyType.toUpperCase()})`,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: 'Payroll & Compensation Desk',
        approvedBy: data.viewer.nameEn,
        actionTaken: 'Created Benefit Policy',
        nextUser: 'HR & Payroll Desk',
        status: 'Approved',
        reason: `Policy: ${payload.name}, Target: ${payload.targetUnit}, Formula: ${payload.calculationType}`,
      });
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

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
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--brand-interactive)]">
            <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{formConfig.recipientEmail || 'hr@minmaxbd.net'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] leading-tight [text-wrap:balance]">
            {language === 'bn'
              ? 'মানবসম্পদ বিশ্লেষণ, সিভি গ্রহণ ও নিয়োগ'
              : 'HR Performance Analytics, CV Intake & Recruitment'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            {language === 'bn'
              ? 'কর্মীদের কেপিআই ও কাজের অগ্রগতি দেখুন, হাজিরা ও বায়োমেট্রিক যাচাই করুন, প্রার্থীর সিভি পর্যালোচনা করুন এবং নিয়োগ ও বেতন নীতি পরিচালনা করুন।'
              : 'Monitor employee KPIs and task completion trends, manage HQ and Factory biometric attendance, review candidate CVs, customize /career form boxes, and manage open jobs.'}
          </p>
        </div>

        {/* Full-width aligned single-row tab bar */}
        <nav
          aria-label="HR & Applicants sections"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs w-full"
        >
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'attendance'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'হাজিরা ও বায়োমেট্রিক' : 'Attendance & Biometric'}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({(data.attendanceRecords || []).length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('performance')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'performance'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'পারফরম্যান্স ও কেপিআই' : 'Performance & KPIs'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('applicants')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'applicants'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'আবেদনকারী' : 'Applicants'}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({data.jobApplicants.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('form-builder')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'form-builder'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'ক্যারিয়ার ফর্ম বিল্ডার' : 'Form Builder'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('jobs')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'jobs'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'খোলা পদ' : 'Open Jobs'}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({data.jobOpenings.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('payroll-policy')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'payroll-policy'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{language === 'bn' ? 'বেতন ও সুবিধা নীতি' : 'Payroll Policies'}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-75">
              ({(data.payrollPolicies || []).length})
            </span>
          </button>
        </nav>
      </div>

      {/* Recruitment Summary KPIs (shown on recruitment/form tabs so Performance & Attendance stay clean) */}
      {tab !== 'performance' && tab !== 'attendance' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="min-w-0 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Total Applications</div>
            <div className="text-xl font-mono font-bold tabular-nums mt-1">
              <AnimatedCounter value={data.jobApplicants.length} />
            </div>
          </div>
          <div className="min-w-0 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Shortlisted / Interview</div>
            <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              <AnimatedCounter
                value={data.jobApplicants.filter((a) => a.status === 'shortlisted' || a.status === 'interview').length}
              />
            </div>
          </div>
          <div className="min-w-0 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Uploaded CVs &amp; Docs</div>
            <div className="text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)] mt-1">
              <AnimatedCounter value={totalAttachments} />
            </div>
          </div>
          <div className="min-w-0 p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="text-[var(--text-secondary)]">Custom Boxes / Upload Slots</div>
            <div className="text-xl font-mono font-bold tabular-nums mt-1">
              <AnimatedCounter value={formConfig.customFields.filter((f) => f.enabled).length} /> /{' '}
              <AnimatedCounter value={formConfig.documentSlots.filter((d) => d.enabled).length} />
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

      {/* TAB: HQ & Factory Biometric Attendance (Fingerprint + Face Scan), Late Query & Salary/KPI */}
      {tab === 'attendance' && (
        <BiometricAttendancePanel data={data} language={language} onUpdated={onUpdated} />
      )}

      {/* TAB 0: Visual HR Performance Dashboard */}
      {tab === 'performance' && <HrPerformanceDashboard data={data} theme={theme} />}

      {/* TAB: PAYROLL POLICIES & BENEFIT BUILDER */}
      {tab === 'payroll-policy' && (
        <div className="space-y-6">
          <DepartmentKpiDeductionChart data={data} theme={theme} language={language} />
          <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
            <div>
              <h2 className="text-base font-display font-bold">Dynamic Custom Allowance, Deduction &amp; Bonus Builder</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                MD &amp; Authorized HR Management Policy Builder — Configure custom allowances (Mobile Bill, TA, DA, Lunch, Medical, House Rent), deductions (Security Deposit / Retention Fund, Advance Recovery), and bonuses (Festival, KPI Performance, Attendance Bonus) for MinMax Rack Industry Ltd.
              </p>
            </div>

            {!canEditHr ? (
              <div className="p-4 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs">
                Authorization required: Only MD, Director, and HR Admin can create or modify custom benefit and payroll policies.
              </div>
            ) : (
              <form onSubmit={handleSavePayrollPolicy} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="font-semibold">Policy / Benefit Name *</span>
                    <input
                      required
                      value={newPolicyName}
                      onChange={(e) => setNewPolicyName(e.target.value)}
                      placeholder="e.g., Eid-ul-Adha Festival Bonus / Mobile Allowance"
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold">Component Type *</span>
                    <select
                      value={newPolicyType}
                      onChange={(e) => setNewPolicyType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    >
                      <option value="allowance">Allowance (e.g., House Rent, Medical)</option>
                      <option value="deduction">Deduction (e.g., Security Deposit, Advance)</option>
                      <option value="bonus">Bonus / Incentive (e.g., Festival, KPI, Attendance)</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold">Target Unit / Grade *</span>
                    <select
                      value={newTargetUnit}
                      onChange={(e) => setNewTargetUnit(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    >
                      <option value="All">All Employees &amp; Workers</option>
                      <option value="HQ">HQ / Executive Staff</option>
                      <option value="Factory / Worker">Factory / Worker / Plant Staff</option>
                      <option value="Grade A Engineers">Grade A Engineers</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="font-semibold">Calculation Formula *</span>
                    <select
                      value={newCalcType}
                      onChange={(e) => setNewCalcType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    >
                      <option value="fixed_bdt">Fixed BDT Amount</option>
                      <option value="percentage_basic">% of Basic Salary</option>
                      <option value="percentage_gross">% of Gross Salary</option>
                      <option value="kpi_slab">KPI Score Slab (&gt;=90% / 80-89%)</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold">Amount / Rate Value *</span>
                    <input
                      required
                      type="number"
                      min={0}
                      value={newAmountOrRate}
                      onChange={(e) => setNewAmountOrRate(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                      placeholder="e.g., 2000 or 10 (%)"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold">Frequency *</span>
                    <select
                      value={newFrequency}
                      onChange={(e) => setNewFrequency(e.target.value as any)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                    >
                      <option value="monthly">Monthly (Auto in Payroll)</option>
                      <option value="festival">Festival / Scheduled Event</option>
                      <option value="on_demand">On-Demand / Quarterly</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold">Effective Date *</span>
                    <input
                      type="date"
                      value={newEffectiveDate}
                      onChange={(e) => setNewEffectiveDate(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-semibold">Eligibility &amp; Notes (Tenure / KPI Slabs)</span>
                  <input
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="e.g., Minimum 6 months tenure required; waives late penalty on approval."
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded text-xs font-semibold text-white bg-[var(--brand-primary)] hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    {saving ? 'Saving Policy...' : 'Save & Activate Payroll Policy'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Configured Policies Table */}
          <div className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3">
            <h3 className="text-sm font-display font-bold">Active Custom Allowance, Deduction &amp; Bonus Policies ({(data.payrollPolicies || []).length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-canvas)] text-[var(--text-secondary)] uppercase tracking-wider text-[10px] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">Policy Name</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Type</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Target Unit</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Formula &amp; Value</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Frequency</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Effective Date</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(data.payrollPolicies || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--text-secondary)]">
                        No custom payroll policies configured yet.
                      </td>
                    </tr>
                  ) : (
                    (data.payrollPolicies || []).map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--surface-elevated)]">
                        <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)]">{p.name}</td>
                        <td className="py-2.5 px-3 uppercase font-mono text-[11px] text-[var(--brand-interactive)] whitespace-nowrap">{p.type}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{p.targetUnit}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                          {p.calculationType === 'fixed_bdt' ? `BDT ${p.amountOrRate.toLocaleString()}` : `${p.amountOrRate}% (${p.calculationType})`}
                        </td>
                        <td className="py-2.5 px-3 capitalize whitespace-nowrap">{p.frequency}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{p.effectiveDate}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${p.active ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)]'}`}>
                            {p.active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
                className="w-full pl-8 pr-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
              />
            </div>
            <select
              aria-label="Filter applicants by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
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
            <div className="p-8 text-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs text-[var(--text-secondary)]">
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
                    className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4 text-xs"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-display font-bold text-[var(--text-primary)]">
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
                        <div className="text-[var(--text-secondary)]">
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
                            className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium"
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
                      <p className="text-[var(--text-secondary)] leading-relaxed bg-[var(--surface-elevated)]/50 p-3 rounded border border-[var(--border-subtle)]">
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
                              className="p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                            >
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                {fieldDef?.labelEn || fieldId}
                              </div>
                              <div className="font-medium text-[var(--text-primary)] mt-0.5 break-words">
                                {value}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Uploaded CVs & Supporting Documents */}
                    <div className="space-y-1.5">
                      <div className="font-semibold text-[var(--text-secondary)]">
                        Uploaded CV &amp; Supporting Documents ({files.length})
                      </div>
                      {files.length === 0 ? (
                        <div className="text-[var(--text-secondary)]">No file attachments submitted.</div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {files.map((att) => (
                            <a
                              key={att.id}
                              href={att.dataUrl}
                              download={att.fileName}
                              className="inline-flex items-center gap-2 max-w-full min-w-0 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-primary)] transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                              <span className="font-medium whitespace-nowrap shrink-0">{att.label}:</span>
                              <span className="font-mono text-[11px] truncate min-w-0">{att.fileName}</span>
                              <span className="text-[10px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">({formatBytes(att.sizeBytes)})</span>
                              <Download className="w-3 h-3 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {canEditHr && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[var(--border-subtle)]">
                        <input
                          type="text"
                          placeholder="Add HR interview or screening note..."
                          value={noteDrafts[app.id] ?? app.reviewNotes ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))
                          }
                          className="flex-1 px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
          <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
            <h2 className="text-sm font-display font-bold">
              Public Careers Page Settings &amp; Extra Document Policy
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">HR Recipient Email</span>
                <input
                  disabled={!canEditHr}
                  type="email"
                  value={formConfig.recipientEmail}
                  onChange={(e) => setFormConfig({ ...formConfig, recipientEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Max Extra Supporting Docs</span>
                <input
                  disabled={!canEditHr}
                  type="number"
                  min={0}
                  max={10}
                  value={formConfig.maxExtraUploads}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, maxExtraUploads: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Max File Size Per Upload (MB)</span>
                <input
                  disabled={!canEditHr}
                  type="number"
                  min={1}
                  max={5}
                  value={formConfig.maxFileSizeMb}
                  onChange={(e) =>
                    setFormConfig({ ...formConfig, maxFileSizeMb: Number(e.target.value) || 2 })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
          <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-sm font-display font-bold">
                Application Form Boxes ({formConfig.customFields.length})
              </h2>
              <span className="text-[var(--text-secondary)]">Add, reorder, require, or toggle boxes on /career</span>
            </div>

            <div className="space-y-2.5">
              {formConfig.customFields.map((field, index) => (
                <div
                  key={field.id}
                  className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-center"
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
                    className="sm:col-span-1 xl:col-span-4 min-w-0 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium"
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
                    className="sm:col-span-1 xl:col-span-2 min-w-0 px-2 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
                    className="sm:col-span-2 xl:col-span-3 min-w-0 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <div className="sm:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-start xl:justify-end gap-3">
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canEditHr && (
              <div className="p-3.5 rounded border border-dashed border-[var(--border-subtle)] space-y-2.5">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  + Add New Custom Form Box
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-center">
                  <input
                    placeholder="Box Label (e.g., AutoCAD Experience or Preferred Shift)"
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    className="sm:col-span-1 xl:col-span-4 min-w-0 px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <select
                    aria-label="New field type"
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as CareerFieldType)}
                    className="sm:col-span-1 xl:col-span-2 min-w-0 px-2 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
                    className="sm:col-span-2 xl:col-span-3 min-w-0 px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <div className="sm:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-start xl:justify-end gap-2.5">
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                      className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Add Box</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Document Upload Slots Builder */}
          <section className="p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-4">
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
                  className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/50 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-center"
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
                    className="sm:col-span-1 xl:col-span-4 min-w-0 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-medium"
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
                    className="sm:col-span-1 xl:col-span-5 min-w-0 px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <div className="sm:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-start xl:justify-end gap-3">
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canEditHr && (
              <div className="p-3.5 rounded border border-dashed border-[var(--border-subtle)] space-y-2.5">
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  + Add Additional Document Upload Option
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-center">
                  <input
                    placeholder="Upload Box Title (e.g., NID / Passport Scan)"
                    value={newSlotLabel}
                    onChange={(e) => setNewSlotLabel(e.target.value)}
                    className="sm:col-span-1 xl:col-span-4 min-w-0 px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <input
                    placeholder="Instructions for candidate"
                    value={newSlotDesc}
                    onChange={(e) => setNewSlotDesc(e.target.value)}
                    className="sm:col-span-1 xl:col-span-5 min-w-0 px-2.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                  <div className="sm:col-span-2 xl:col-span-3 flex flex-wrap items-center justify-start xl:justify-end gap-2.5">
                    <label className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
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
                      className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
                className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm">{job.titleEn}</div>
                    <div className="text-[var(--text-secondary)]">
                      {job.location} · {job.employmentType} · Exp: {job.experienceRequired}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-[11px] whitespace-nowrap ${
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
                        className="px-2.5 py-1 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
                {Array.isArray(job.requirements) && job.requirements.length > 0 && (
                  <ul className="list-disc pl-4 text-[var(--text-secondary)] space-y-0.5">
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
              className="lg:col-span-5 p-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-3 self-start"
            >
              <h2 className="text-sm font-display font-bold">
                {editingJob.id ? 'Edit Job Opening' : 'Publish New Job Opening'}
              </h2>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Job Title (EN) *</span>
                <input
                  required
                  value={editingJob.titleEn}
                  onChange={(e) => setEditingJob({ ...editingJob, titleEn: e.target.value })}
                  placeholder="e.g., Powder Coating QC Supervisor"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Location</span>
                <input
                  value={editingJob.location}
                  onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Experience</span>
                  <input
                    value={editingJob.experienceRequired}
                    onChange={(e) =>
                      setEditingJob({ ...editingJob, experienceRequired: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Salary Range</span>
                  <input
                    value={editingJob.salaryRange || ''}
                    onChange={(e) => setEditingJob({ ...editingJob, salaryRange: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Job Requirements (One per line)</span>
                <textarea
                  rows={4}
                  value={requirementsText}
                  onChange={(e) => setRequirementsText(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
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
                    className="px-3 py-2 rounded border border-[var(--border-subtle)]"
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
