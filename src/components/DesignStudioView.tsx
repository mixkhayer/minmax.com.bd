import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Columns2,
  Copy,
  DraftingCompass,
  ExternalLink,
  Factory,
  FileDown,
  FileLock2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Language,
  ModuleId,
  RackDesignBomItem,
  RackDesignChecklistItem,
  RackDesignCosting,
  RackDesignJob,
  RackDesignMasterFile,
  RackDesignSpecs,
  RackDesignSystemType,
} from '../core/types';
import {
  DESIGN_WORKFLOW_STAGES,
  MARKETING_DISCOUNT_AUTHORITY_PCT,
  MINIMUM_GROSS_MARGIN_PCT,
  canViewInternalDesignCosting,
  computeDaysOpen,
  computeDesignCosting,
  estimateRackBom,
  getRevisionCategoryLabel,
  getStageIndexForStatus,
  getStatusLabel,
  parseConfiguratorLeadSpecs,
} from '../core/rackDesignStudio';
import { exportDesignApprovalDossierPdf } from '../lib/designDossierPdf';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface DesignStudioViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdate: (payload: ErpBootstrapPayload) => void;
  onNavigate?: (mod: ModuleId) => void;
  onOpenPublicPreview?: (path: string) => void;
  initialLeadId?: string | null;
  onClearInitialLead?: () => void;
  onCreateProcurementPr?: (designJobId: string) => void;
}

type StudioTab = 'drafts' | 'client' | 'engineering' | 'costing_md';
type StatusFilter = 'all' | 'drafting' | 'client' | 'engineering' | 'costing_md' | 'released';

const SYSTEM_TYPES: RackDesignSystemType[] = [
  'Selective Pallet',
  'Drive-In / Drive-Through',
  'Heavy Duty Longspan',
  'Cantilever',
  'Mezzanine Floor',
  'Slotted Angle / Shelving',
];

const INITIAL_FORM_SPECS: RackDesignSpecs = {
  systemType: 'Selective Pallet',
  warehouseLengthMm: 36000,
  warehouseWidthMm: 22000,
  clearHeightMm: 6000,
  aisleWidthMm: 3200,
  bays: 4,
  rows: 2,
  levels: 4,
  bayWidthMm: 2700,
  rackDepthMm: 1100,
  loadPerLevelKg: 2000,
  steelGrade: 'S235JR',
  finishColor: 'Signal Blue uprights (RAL 5005) & Safety Orange beams (RAL 2004)',
  deckingType: 'Wire Mesh',
  safetyAccessories: ['Column Upright Protectors', 'Back-to-Back Row Spacers', 'Load Capacity Notice Plaques'],
  siteConstraints: '',
};

function fmtBdt(value: number): string {
  return `৳${Math.round(value || 0).toLocaleString('en-US')}`;
}

export const DesignStudioView: React.FC<DesignStudioViewProps> = ({
  data,
  language,
  onUpdate,
  onNavigate,
  onOpenPublicPreview,
  initialLeadId,
  onClearInitialLead,
  onCreateProcurementPr,
}) => {
  const bn = language === 'bn';
  const jobs = Array.isArray(data.rackDesignJobs) ? data.rackDesignJobs : [];
  const leads = Array.isArray(data.leads) ? data.leads : [];
  const isMd = data.viewer.role === 'MD';
  const canViewCosting = canViewInternalDesignCosting(data.viewer);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(jobs[0]?.id || null);
  const [activeTab, setActiveTab] = useState<StudioTab>('drafts');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState<'manual' | 'lead'>('manual');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [formClient, setFormClient] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSite, setFormSite] = useState('');
  const [formPriority, setFormPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [formPrompt, setFormPrompt] = useState('');
  const [formSpecs, setFormSpecs] = useState<RackDesignSpecs>({ ...INITIAL_FORM_SPECS });

  // Draft controls
  const [customPrompt, setCustomPrompt] = useState('');
  const [revisionNote, setRevisionNote] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1' | '3:2'>('16:9');
  const [usePrevImage, setUsePrevImage] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [viewVersion, setViewVersion] = useState<number>(0);
  const draftUploadRef = useRef<HTMLInputElement>(null);

  // Client share
  const [shareDays, setShareDays] = useState(14);
  const [shareNote, setShareNote] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Engineering controls
  const [masterFileType, setMasterFileType] = useState<RackDesignMasterFile['fileType']>('PDF_GA');
  const [masterRevLabel, setMasterRevLabel] = useState('GA-R1');
  const [masterNotes, setMasterNotes] = useState('');
  const masterUploadRef = useRef<HTMLInputElement>(null);
  const [engRev, setEngRev] = useState('GA-R1');
  const [engFos, setEngFos] = useState('1.55');
  const [engWeight, setEngWeight] = useState('');
  const [engNotes, setEngNotes] = useState('');
  const [checklistState, setChecklistState] = useState<RackDesignChecklistItem[]>([]);

  // Costing & MD controls
  const [costDraft, setCostDraft] = useState<RackDesignCosting | null>(null);
  const [bomDraft, setBomDraft] = useState<RackDesignBomItem[]>([]);
  const [mdNote, setMdNote] = useState('');
  const [mdOverrideDisc, setMdOverrideDisc] = useState('');
  const [mdAutoRelease, setMdAutoRelease] = useState(true);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || jobs[0] || null,
    [jobs, selectedJobId],
  );

  // Sync local editors when selectedJob changes
  const selectJob = (job: RackDesignJob) => {
    setSelectedJobId(job.id);
    setViewVersion(job.activeDraftVersion || job.draftVersions[job.draftVersions.length - 1]?.version || 0);
    setChecklistState(job.engineeringChecklist.map((c) => ({ ...c })));
    setEngRev(job.drawingRevision || 'GA-R1');
    setEngFos(String(job.safetyFactor || 1.55));
    setEngWeight(String(job.verifiedSteelWeightKg || job.costing.steelWeightKg));
    setEngNotes(job.engineeringNotes || '');
    setCostDraft({ ...job.costing });
    setBomDraft(job.bomItems.map((b) => ({ ...b })));
    setMdOverrideDisc(job.mdOverrideDiscountPct != null ? String(job.mdOverrideDiscountPct) : '');
    setCompareMode(false);
    setToast(null);
  };

  // Ensure editors hydrate on first render
  const effectiveChecklist =
    checklistState.length > 0 ? checklistState : selectedJob?.engineeringChecklist || [];
  const effectiveCosting = costDraft || selectedJob?.costing || null;
  const effectiveBom = bomDraft.length > 0 ? bomDraft : selectedJob?.bomItems || [];

  const showMsg = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (filter === 'drafting' && !['intake', 'ai_drafting'].includes(job.status)) return false;
      if (filter === 'client' && !['awaiting_client_review', 'client_revision'].includes(job.status)) return false;
      if (filter === 'engineering' && !['client_approved', 'final_design'].includes(job.status)) return false;
      if (filter === 'costing_md' && !['costing', 'pending_md_approval', 'md_returned', 'md_approved'].includes(job.status)) return false;
      if (filter === 'released' && job.status !== 'released_to_factory') return false;
      if (!q) return true;
      return (
        job.jobCode.toLowerCase().includes(q) ||
        job.companyName.toLowerCase().includes(q) ||
        job.projectTitle.toLowerCase().includes(q) ||
        job.clientName.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, filter]);

  const kpis = useMemo(() => {
    const total = jobs.length;
    const drafting = jobs.filter((j) => ['intake', 'ai_drafting'].includes(j.status)).length;
    const clientReview = jobs.filter((j) => ['awaiting_client_review', 'client_revision'].includes(j.status)).length;
    const finalEng = jobs.filter((j) => ['client_approved', 'final_design'].includes(j.status)).length;
    const pendingMd = jobs.filter((j) => j.status === 'pending_md_approval').length;
    const released = jobs.filter((j) => j.status === 'released_to_factory').length;
    const avgRev = total > 0 ? (jobs.reduce((s, j) => s + j.revisionCount, 0) / total).toFixed(1) : '0.0';
    return { total, drafting, clientReview, finalEng, pendingMd, released, avgRev };
  }, [jobs]);

  const applyLeadImport = (leadId: string) => {
    setSelectedLeadId(leadId);
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    setFormClient(lead.name || '');
    setFormCompany(lead.companyName || lead.name || '');
    setFormEmail(lead.email || '');
    setFormPhone(lead.phone || '');
    setFormTitle(`${lead.companyName || lead.name} — ${lead.productInterest || 'Warehouse Racking Concept'}`);
    setFormPrompt([lead.configSummary, lead.notes].filter(Boolean).join(' | '));
    const parsedSpecs = parseConfiguratorLeadSpecs(lead);
    if (Object.keys(parsedSpecs).length > 0) {
      setFormSpecs((prev) => ({ ...prev, ...parsedSpecs }));
    }
  };

  useEffect(() => {
    if (!initialLeadId) return;
    const existing = jobs.find((j) => j.sourceLeadId === initialLeadId);
    if (existing) {
      selectJob(existing);
      setActiveTab('drafts');
      onClearInitialLead?.();
      return;
    }
    setCreateMode('lead');
    applyLeadImport(initialLeadId);
    setShowCreateModal(true);
    onClearInitialLead?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLeadId]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create');
    try {
      const res = await storageService.createDesignJob({
        sourceLeadId: createMode === 'lead' && selectedLeadId ? selectedLeadId : undefined,
        clientName: formClient,
        companyName: formCompany || formClient,
        clientEmail: formEmail,
        clientPhone: formPhone,
        projectTitle: formTitle,
        siteLocation: formSite,
        priority: formPriority,
        designPrompt: formPrompt,
        specs: formSpecs,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      setActiveTab('drafts');
      setShowCreateModal(false);
      setFormClient('');
      setFormCompany('');
      setFormEmail('');
      setFormPhone('');
      setFormTitle('');
      setFormSite('');
      setFormPrompt('');
      showMsg('ok', bn ? `${res.job.jobCode} তৈরি হয়েছে। এখন এআই খসড়া তৈরি করুন।` : `Created ${res.job.jobCode}. Ready to generate watermarked AI draft.`);
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateAiDraft = async () => {
    if (!selectedJob) return;
    setBusyAction('ai');
    setToast(null);
    try {
      const res = await storageService.generateAiDesignDraft(selectedJob.id, {
        customPrompt: customPrompt.trim() || undefined,
        revisionFeedback: revisionNote.trim() || undefined,
        aspectRatio,
        usePreviousImage: usePrevImage,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      setRevisionNote('');
      showMsg(
        'ok',
        bn
          ? `ওয়াটারমার্ককৃত এআই খসড়া v${res.job.activeDraftVersion} তৈরি হয়েছে (${res.modelUsed})।`
          : `Generated watermarked AI draft v${res.job.activeDraftVersion} (${res.modelUsed}).`,
      );
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateBlueprint = async () => {
    if (!selectedJob) return;
    setBusyAction('blueprint');
    setToast(null);
    try {
      const res = await storageService.generateDesignBlueprint(selectedJob.id, {
        revisionContext: revisionNote.trim() || undefined,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      showMsg(
        'ok',
        bn
          ? `ডাইমেনশনাল ব্লুপ্রিন্ট v${res.job.activeDraftVersion} তৈরি ও ওয়াটারমার্ক করা হয়েছে।`
          : `Dimensional elevation blueprint v${res.job.activeDraftVersion} generated with watermark.`,
      );
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDraftFileUpload = (file: File | undefined) => {
    if (!file || !selectedJob) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      setBusyAction('upload-draft');
      try {
        const res = await storageService.uploadDesignDraftImage(selectedJob.id, {
          dataUrl,
          revisionContext: revisionNote.trim() || file.name,
        });
        onUpdate(res.bootstrap);
        selectJob(res.job);
        showMsg('ok', bn ? 'ছবি আপলোড ও ওয়াটারমার্ক সম্পন্ন হয়েছে।' : 'Draft image uploaded and watermarked server-side.');
      } catch (err) {
        showMsg('err', (err as Error).message);
      } finally {
        setBusyAction(null);
        if (draftUploadRef.current) draftUploadRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSendToClient = async () => {
    if (!selectedJob) return;
    setBusyAction('send-client');
    try {
      const res = await storageService.sendDesignToClient(selectedJob.id, {
        expiresInDays: shareDays,
        note: shareNote.trim() || undefined,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      setShareNote('');
      setActiveTab('client');
      showMsg('ok', bn ? 'নিরাপদ ক্লায়েন্ট রিভিউ লিঙ্ক প্রস্তুত হয়েছে।' : 'Client Review Portal link is live and ready to share.');
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRotateToken = async () => {
    if (!selectedJob) return;
    setBusyAction('rotate');
    try {
      const res = await storageService.rotateDesignClientToken(selectedJob.id, { expiresInDays: shareDays });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      showMsg('ok', bn ? 'পুরনো লিঙ্ক বাতিল করে নতুন লিঙ্ক তৈরি হয়েছে।' : 'Previous link revoked. New token link generated.');
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleMasterFileUpload = (file: File | undefined) => {
    if (!file || !selectedJob) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      setBusyAction('master-upload');
      try {
        const res = await storageService.uploadDesignMasterFile(selectedJob.id, {
          originalName: file.name,
          fileType: masterFileType,
          revisionLabel: masterRevLabel,
          notes: masterNotes,
          dataUrl,
        });
        onUpdate(res.bootstrap);
        selectJob(res.job);
        setMasterNotes('');
        showMsg('ok', bn ? 'চূড়ান্ত CAD ফাইল প্রাইভেট ভল্টে সংরক্ষিত হয়েছে।' : 'Master CAD file saved to private vault.');
      } catch (err) {
        showMsg('err', (err as Error).message);
      } finally {
        setBusyAction(null);
        if (masterUploadRef.current) masterUploadRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCompleteEngineering = async () => {
    if (!selectedJob) return;
    setBusyAction('eng-complete');
    try {
      const res = await storageService.completeDesignEngineering(selectedJob.id, {
        drawingRevision: engRev,
        safetyFactor: Number(engFos || 1.5),
        verifiedSteelWeightKg: Number(engWeight || selectedJob.costing.steelWeightKg),
        engineeringNotes: engNotes,
        checklist: effectiveChecklist,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      setActiveTab('costing_md');
      showMsg('ok', bn ? 'ইঞ্জিনিয়ারিং সম্পন্ন। কস্টিং ও ডিসকাউন্টে পাঠানো হয়েছে।' : 'Final engineering signed off. Routed to Costing & Discount.');
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoEstimateBom = () => {
    if (!selectedJob || !effectiveCosting) return;
    const est = estimateRackBom(selectedJob.specs);
    setBomDraft(est.items);
    setCostDraft({
      ...effectiveCosting,
      steelWeightKg: est.totalSteelWeightKg,
    });
    showMsg(
      'ok',
      bn
        ? `অটো-BOM হিসাব সম্পন্ন: ${est.totalSteelWeightKg.toLocaleString()} কেজি স্টিল (${est.items.length} আইটেম)।`
        : `Auto-BOM estimated: ${est.totalSteelWeightKg.toLocaleString()} kg steel across ${est.items.length} component groups.`,
    );
  };

  const handleSaveCosting = async (submitToMd: boolean) => {
    if (!selectedJob || !effectiveCosting) return;
    setBusyAction(submitToMd ? 'submit-md' : 'save-cost');
    try {
      const res = await storageService.saveDesignCosting(selectedJob.id, {
        costing: effectiveCosting,
        bomItems: effectiveBom,
        submitForMdApproval: submitToMd,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      showMsg(
        'ok',
        submitToMd
          ? bn
            ? 'এমডি স্যারের চূড়ান্ত অনুমোদনের জন্য পাঠানো হয়েছে।'
            : 'Submitted to Managing Director for final approval.'
          : bn
            ? 'কস্টিং ও BOM সংরক্ষিত হয়েছে।'
            : 'Costing and BOM draft saved.',
      );
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleMdDecision = async (decision: 'approve' | 'return_costing' | 'return_design' | 'reject') => {
    if (!selectedJob) return;
    setBusyAction(`md-${decision}`);
    try {
      const overrideVal = mdOverrideDisc.trim() === '' ? null : Number(mdOverrideDisc);
      const res = await storageService.submitMdDesignDecision(selectedJob.id, {
        decision,
        note: mdNote.trim() || undefined,
        overrideDiscountPct: overrideVal,
        autoReleaseToFactory: decision === 'approve' && mdAutoRelease,
      });
      onUpdate(res.bootstrap);
      selectJob(res.job);
      setMdNote('');
      showMsg(
        'ok',
        res.createdOrders.length > 0
          ? bn
            ? `এমডি অনুমোদিত! কারখানায় ${res.createdOrders.length}টি ওয়ার্ক অর্ডার তৈরি হয়েছে।`
            : `MD Approved! Automatically released ${res.createdOrders.length} work orders to Factory MES.`
          : bn
            ? 'এমডি সিদ্ধান্ত সংরক্ষিত হয়েছে।'
            : `MD decision (${decision}) recorded in audit trail.`,
      );
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleaseFactory = async () => {
    if (!selectedJob) return;
    setBusyAction('release');
    try {
      const res = await storageService.releaseDesignToFactory(selectedJob.id);
      onUpdate(res.bootstrap);
      selectJob(res.job);
      showMsg(
        'ok',
        bn
          ? `কারখানায় ${res.createdOrders.length}টি QR ওয়ার্ক অর্ডার পাঠানো হয়েছে।`
          : `Released ${res.createdOrders.length} QR work orders to Production & MES.`,
      );
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportDossier = async () => {
    if (!selectedJob) return;
    setBusyAction('pdf');
    try {
      await exportDesignApprovalDossierPdf(selectedJob);
      showMsg('ok', bn ? 'ডিজাইন ডসিয়ার PDF ডাউনলোড হয়েছে।' : 'Exported Design Approval Dossier PDF.');
    } catch (err) {
      showMsg('err', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const latestClientFeedback = selectedJob
    ? [...selectedJob.feedbackLog].reverse().find((f) => f.decision === 'revision_requested')
    : null;

  const financials = effectiveCosting
    ? computeDesignCosting(
        effectiveCosting,
        mdOverrideDisc.trim() !== '' && !Number.isNaN(Number(mdOverrideDisc))
          ? Number(mdOverrideDisc)
          : selectedJob?.mdOverrideDiscountPct,
      )
    : null;

  const activeDraft =
    selectedJob?.draftVersions.find((d) => d.version === viewVersion) ||
    selectedJob?.draftVersions[selectedJob.draftVersions.length - 1] ||
    null;

  const prevDraft =
    activeDraft && selectedJob && activeDraft.version > 1
      ? selectedJob.draftVersions.find((d) => d.version === activeDraft.version - 1) ||
        selectedJob.draftVersions[0]
      : null;

  const clientReviewPath = selectedJob?.clientReviewToken
    ? `/design-review/${encodeURIComponent(selectedJob.clientReviewToken)}`
    : null;

  const copyClientLink = async () => {
    if (!clientReviewPath) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${clientReviewPath}`);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      showMsg('err', 'Clipboard unavailable.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {bn ? 'মার্কেটিং → এআই খসড়া → ক্লায়েন্ট → ফাইনাল CAD → এমডি → কারখানা' : 'AI Concept · Client Review · CAD Vault · MD Release'}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {bn ? 'র‍্যাক ডিজাইন ও রিলিজ স্টুডিও' : 'Rack Design & Release Studio'}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {selectedJob && (
            <button
              type="button"
              onClick={handleExportDossier}
              disabled={busyAction === 'pdf'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500 transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              {bn ? 'PDF ডসিয়ার' : 'Export Dossier'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {bn ? 'নতুন ডিজাইন জব' : 'New Design Job'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: bn ? 'মোট জব' : 'Total Jobs', value: kpis.total },
          { label: bn ? 'এআই খসড়া' : 'AI Drafting', value: kpis.drafting },
          { label: bn ? 'ক্লায়েন্ট রিভিউ' : 'Client Review', value: kpis.clientReview },
          { label: bn ? 'ফাইনাল CAD' : 'Final CAD', value: kpis.finalEng },
          { label: bn ? 'এমডি অপেক্ষায়' : 'Pending MD', value: kpis.pendingMd },
          { label: bn ? 'কারখানায় প্রেরিত' : 'In Factory', value: kpis.released },
          { label: bn ? 'গড় রিভিশন' : 'Avg Revisions', value: kpis.avgRev },
        ].map((item) => (
          <div
            key={item.label}
            className="px-3.5 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Toast Notice */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-medium ${
            toast.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Job Queue */}
        <aside className="lg:col-span-4 space-y-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={bn ? 'কোড, কোম্পানি বা প্রোজেক্ট খুঁজুন...' : 'Search code, client, or project...'}
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', bn ? 'সব' : 'All'],
                ['drafting', bn ? 'AI' : 'AI'],
                ['client', bn ? 'ক্লায়েন্ট' : 'Client'],
                ['engineering', 'CAD'],
                ['costing_md', 'MD'],
                ['released', bn ? 'কারখানা' : 'Factory'],
              ] as Array<[StatusFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  filter === key
                    ? 'bg-slate-900 dark:bg-amber-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredJobs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <DraftingCompass className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {jobs.length === 0
                  ? bn
                    ? 'এখনও কোনো ডিজাইন জব তৈরি করা হয়নি।'
                    : 'No rack design jobs yet.'
                  : bn
                    ? 'ফিল্টারের সাথে কোনো জব মিলেনি।'
                    : 'No jobs match your filter.'}
              </p>
              {jobs.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium"
                >
                  {bn ? 'প্রথম ডিজাইন জব তৈরি করুন' : 'Create First Design Job'}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
              {filteredJobs.map((job) => {
                const active = selectedJob?.id === job.id;
                const days = computeDaysOpen(job.createdAt);
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => selectJob(job)}
                    className={`w-full text-left py-3 px-2.5 transition-colors rounded-lg ${
                      active
                        ? 'bg-amber-50/80 dark:bg-amber-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {job.jobCode}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {getStatusLabel(job.status, language)}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                      {job.projectTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {job.companyName} · v{job.activeDraftVersion || 0} · Rev {job.revisionCount} · {days}d
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Studio */}
        <section className="lg:col-span-8 space-y-4">
          {!selectedJob ? (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-12 text-center space-y-3">
              <Sparkles className="w-10 h-10 mx-auto text-amber-500/80" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {bn ? 'র‍্যাক ডিজাইন ওয়ার্কফ্লো শুরু করুন' : 'Start Your AI-First Rack Design Pipeline'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {bn
                  ? 'মার্কেটিং টিম নতুন জব বা CRM লিড ইমপোর্ট করবে, AI ওয়াটারমার্ককৃত খসড়া তৈরি করবে, ক্লায়েন্ট অনুমোদন দিলে ডিজাইন টিম ফাইনাল CAD করবে এবং এমডি অনুমোদনের পর সরাসরি কারখানায় যাবে।'
                  : 'Create a design job or import a CRM lead, generate watermarked AI concepts for client approval, unlock final CAD engineering, run costing guardrails, and release directly to factory MES work orders after MD sign-off.'}
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium"
              >
                <Plus className="w-4 h-4" />
                {bn ? 'নতুন ডিজাইন জব তৈরি করুন' : 'Create Design Job'}
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
              {/* Job Header */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {selectedJob.jobCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getStatusLabel(selectedJob.status, language)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Rev {selectedJob.revisionCount}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{selectedJob.priority}</span>
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                      {selectedJob.projectTitle}
                    </h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {selectedJob.companyName} ({selectedJob.clientName})
                      {selectedJob.siteLocation ? ` · ${selectedJob.siteLocation}` : ''}
                      {' · '}
                      {selectedJob.specs.rows}R × {selectedJob.specs.bays}B × {selectedJob.specs.levels}L ·{' '}
                      {selectedJob.specs.loadPerLevelKg} kg/lvl
                    </div>
                  </div>
                </div>

                {/* 6-Stage Progress Rail */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {DESIGN_WORKFLOW_STAGES.map((stage, idx) => {
                    const currentIdx = getStageIndexForStatus(selectedJob.status);
                    const done = idx < currentIdx || selectedJob.status === 'released_to_factory';
                    const active = idx === currentIdx && selectedJob.status !== 'released_to_factory';
                    return (
                      <div
                        key={stage.id}
                        className={`px-2 py-1.5 rounded-md border text-[11px] font-medium truncate text-center ${
                          active
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            : done
                              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {bn ? stage.labelBn : stage.labelEn}
                      </div>
                    );
                  })}
                </div>

                {/* Segmented Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      ['drafts', Sparkles, bn ? 'এআই খসড়া ও স্পেক' : 'AI Drafts & Spec'],
                      ['client', Send, bn ? 'ক্লায়েন্ট পোর্টাল' : 'Client Review'],
                      ['engineering', FileLock2, bn ? 'ফাইনাল CAD ভল্ট' : 'Final CAD Vault'],
                      ['costing_md', Wallet, bn ? 'কস্টিং ও এমডি রিলিজ' : 'Costing & MD Gate'],
                    ] as Array<[StudioTab, React.ComponentType<{ className?: string }>, string]>
                  ).map(([id, Icon, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        activeTab === id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: AI DRAFTS */}
              {activeTab === 'drafts' && (
                <div className="p-5 space-y-5">
                  {latestClientFeedback && !selectedJob.clientApprovedAt && (
                    <div className="border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 rounded-lg p-3.5 space-y-1">
                      <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                        {bn ? 'ক্লায়েন্টের সর্বশেষ সংশোধন অনুরোধ' : 'Latest Client Revision Request'} · v{latestClientFeedback.version} ·{' '}
                        {getRevisionCategoryLabel(latestClientFeedback.category, language)}
                      </div>
                      <p className="text-xs text-amber-900/90 dark:text-amber-200/90">{latestClientFeedback.message}</p>
                    </div>
                  )}

                  {/* AI Generator Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-8 space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {bn
                            ? 'সংশোধন / অতিরিক্ত এআই নির্দেশনা (ক্লায়েন্টের রিভিউ অনুযায়ী)'
                            : 'Revision Instructions / Extra AI Direction'}
                        </label>
                        <textarea
                          rows={2}
                          value={revisionNote}
                          onChange={(e) => setRevisionNote(e.target.value)}
                          placeholder={
                            latestClientFeedback
                              ? latestClientFeedback.message
                              : bn
                                ? 'যেমন: ফর্কলিফট আইল চওড়া করুন, নিরাপত্তা গার্ড যোগ করুন, রঙ নীল-হলুদ...'
                                : 'Example: Widen center forklift aisle, add yellow upright guards, show 5 beam levels...'
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <select
                          value={aspectRatio}
                          onChange={(e) => setAspectRatio(e.target.value as any)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        >
                          <option value="16:9">16:9 Wide</option>
                          <option value="4:3">4:3 Standard</option>
                          <option value="3:2">3:2 Landscape</option>
                          <option value="1:1">1:1 Square</option>
                        </select>
                        {selectedJob.draftVersions.length > 0 && (
                          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={usePrevImage}
                              onChange={(e) => setUsePrevImage(e.target.checked)}
                              className="accent-amber-600"
                            />
                            {bn ? 'পূর্বের ছবি রেফারেন্স হিসেবে ব্যবহার করুন' : 'Iterate from previous draft image'}
                          </label>
                        )}
                      </div>
                    </div>

                    <div className="md:col-span-4 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={handleGenerateBlueprint}
                        disabled={Boolean(busyAction)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                      >
                        {busyAction === 'blueprint' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DraftingCompass className="w-3.5 h-3.5" />}
                        {selectedJob.draftVersions.length > 0
                          ? bn
                            ? `নতুন ব্লুপ্রিন্ট তৈরি (v${selectedJob.draftVersions.length + 1})`
                            : `Render Blueprint (v${selectedJob.draftVersions.length + 1})`
                          : bn
                            ? 'ডাইমেনশনাল ব্লুপ্রিন্ট তৈরি (v1)'
                            : 'Render Blueprint (v1)'}
                      </button>
                      <input
                        ref={draftUploadRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleDraftFileUpload(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={() => draftUploadRef.current?.click()}
                        disabled={Boolean(busyAction)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium hover:border-amber-500 disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {bn ? 'ছবি আপলোড (অটো ওয়াটারমার্ক)' : 'Upload & Watermark Image'}
                      </button>
                      <button
                        type="button"
                        onClick={handleGenerateAiDraft}
                        disabled={Boolean(busyAction)}
                        title={
                          bn
                            ? 'বিলিং-সক্রিয় Gemini API Key প্রয়োজন'
                            : 'Requires a billing-enabled Gemini API key in Settings > Secrets'
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {busyAction === 'ai' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        {bn ? 'AI কনসেপ্ট (পেইড কী প্রয়োজন)' : 'AI Concept (Paid Key)'}
                      </button>
                      <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {bn
                          ? 'ব্লুপ্রিন্ট ও ছবি আপলোড কোনো পেইড কী ছাড়াই তাৎক্ষণিক ওয়াটারমার্কসহ কাজ করে।'
                          : 'Blueprint rendering and image uploads work immediately without a paid AI key.'}
                      </p>
                    </div>
                  </div>

                  {/* Version Switcher + Preview Canvas */}
                  {selectedJob.draftVersions.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {selectedJob.draftVersions.map((d) => (
                            <button
                              key={d.version}
                              type="button"
                              onClick={() => setViewVersion(d.version)}
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                                (viewVersion || selectedJob.activeDraftVersion) === d.version
                                  ? 'bg-slate-900 dark:bg-amber-600 text-white border-transparent'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              v{d.version}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          {prevDraft && (
                            <button
                              type="button"
                              onClick={() => setCompareMode((c) => !c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                            >
                              <Columns2 className="w-3.5 h-3.5" />
                              {compareMode ? 'Single' : `Compare v${prevDraft.version}`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleSendToClient}
                            disabled={Boolean(busyAction)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {bn ? 'ক্লায়েন্টকে পাঠান' : 'Send to Client'}
                          </button>
                        </div>
                      </div>

                      <div className={`grid gap-3 ${compareMode && prevDraft ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                        {compareMode && prevDraft && (
                          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                            <div className="px-3 py-1.5 text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                              Previous v{prevDraft.version}
                            </div>
                            <img
                              src={`/api/design-studio/preview/${encodeURIComponent(selectedJob.id)}/${encodeURIComponent(prevDraft.watermarkedFilename)}`}
                              alt={`Draft v${prevDraft.version}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-auto object-contain"
                            />
                          </div>
                        )}
                        {activeDraft && (
                          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                            <div className="px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                              <span>
                                v{activeDraft.version} · {activeDraft.source === 'gemini_ai' ? 'Gemini AI Draft' : activeDraft.source === 'blueprint_svg' ? 'Vector Elevation' : 'Uploaded Draft'}
                              </span>
                              <span className="font-mono">{activeDraft.createdAt.slice(0, 10)}</span>
                            </div>
                            <img
                              src={`/api/design-studio/preview/${encodeURIComponent(selectedJob.id)}/${encodeURIComponent(activeDraft.watermarkedFilename)}`}
                              alt={`Watermarked draft v${activeDraft.version}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-auto object-contain"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CLIENT REVIEW PORTAL */}
              {activeTab === 'client' && (
                <div className="p-5 space-y-5">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {bn ? 'নিরাপদ ক্লায়েন্ট রিভিউ লিঙ্ক' : 'Private Client Review Link'}
                      </div>
                      <span className="text-xs text-slate-500">
                        {bn ? 'কস্টিং বা মূল CAD ফাইল সম্পূর্ণ লুকানো থাকে' : 'Zero costing or CAD files exposed'}
                      </span>
                    </div>

                    {clientReviewPath ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="flex-1 min-w-[200px] px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono truncate">
                            {`${window.location.origin}${clientReviewPath}`}
                          </code>
                          <button
                            type="button"
                            onClick={copyClientLink}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {copiedUrl ? (bn ? 'কপি হয়েছে' : 'Copied') : bn ? 'কপি' : 'Copy'}
                          </button>
                          {onOpenPublicPreview && (
                            <button
                              type="button"
                              onClick={() => onOpenPublicPreview(clientReviewPath)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              {bn ? 'প্রিভিউ দেখুন' : 'Open Preview'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleRotateToken}
                            disabled={busyAction === 'rotate'}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {bn ? 'নতুন টোকেন' : 'Rotate Link'}
                          </button>
                        </div>
                        {selectedJob.clientReviewTokenExpiresAt && (
                          <div className="text-[11px] text-slate-500">
                            Expires: {selectedJob.clientReviewTokenExpiresAt.slice(0, 10)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={shareDays}
                          onChange={(e) => setShareDays(Number(e.target.value || 14))}
                          className="w-20 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={shareNote}
                          onChange={(e) => setShareNote(e.target.value)}
                          placeholder={bn ? 'ক্লায়েন্টের জন্য নোট (ঐচ্ছিক)...' : 'Optional note for dispatch log...'}
                          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={handleSendToClient}
                          disabled={Boolean(busyAction) || selectedJob.draftVersions.length === 0}
                          className="px-3.5 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium disabled:opacity-50"
                        >
                          {bn ? 'লিঙ্ক তৈরি ও পাঠান' : 'Generate & Send Link'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Feedback Timeline */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {bn ? 'রিভিশন ও কমিউনিকেশন লগ' : 'Revision & Communication Log'}
                    </h3>
                    {selectedJob.feedbackLog.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {bn ? 'এখনও কোনো ফিডব্যাক পাওয়া যায়নি।' : 'No feedback or status notes recorded yet.'}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {[...selectedJob.feedbackLog].reverse().map((fb) => (
                          <li key={fb.id} className="p-3.5 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                              <span>
                                <strong className="text-slate-800 dark:text-slate-100">{fb.actorName}</strong> ({fb.actor}) · v{fb.version}
                                {fb.category ? ` · ${getRevisionCategoryLabel(fb.category, language)}` : ''}
                              </span>
                              <span className="font-mono">{fb.createdAt.slice(0, 10)}</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300">{fb.message}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: FINAL CAD ENGINEERING VAULT */}
              {activeTab === 'engineering' && (
                <div className="p-5 space-y-5">
                  {!selectedJob.clientApprovedAt ? (
                    <div className="border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25 rounded-xl p-8 text-center space-y-2">
                      <Lock className="w-8 h-8 mx-auto text-amber-600" />
                      <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                        {bn ? 'ক্লায়েন্ট অনুমোদনের আগ পর্যন্ত লক করা' : 'Locked Pending Client Approval'}
                      </h3>
                      <p className="text-xs text-amber-800/80 dark:text-amber-200/80 max-w-md mx-auto">
                        {bn
                          ? 'ক্লায়েন্ট যখন ওয়াটারমার্ককৃত AI খসড়া চূড়ান্ত অনুমোদন করবে, তখনই ডিজাইন টিম এখানে ফাইনাল CAD/3D ফাইল আপলোড ও ইঞ্জিনিয়ারিং সাইন-অফ করতে পারবে।'
                          : 'Final CAD / 3D master engineering unlocks automatically once the client approves the watermarked AI draft preview.'}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/25 rounded-lg px-4 py-2.5">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <CheckCircle2 className="w-4 h-4" />
                          {bn ? 'ক্লায়েন্ট অনুমোদিত:' : 'Client Approved:'} {selectedJob.clientApprovedByName} (v{selectedJob.clientApprovedVersion})
                        </span>
                        <span className="font-mono">{selectedJob.clientApprovedAt.slice(0, 10)}</span>
                      </div>

                      {/* Private Master File Upload */}
                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {bn ? 'প্রাইভেট মাস্টার CAD / 3D ভল্ট' : 'Private Master CAD / 3D File Vault'}
                          </h3>
                          <span className="text-[11px] text-slate-500">
                            {bn ? 'শুধুমাত্র অনুমোদিত ERP টিমের জন্য' : 'Internal ERP Auth Only'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={masterFileType}
                            onChange={(e) => setMasterFileType(e.target.value as any)}
                            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="PDF_GA">GA Drawing (PDF)</option>
                            <option value="DWG">AutoCAD (DWG)</option>
                            <option value="STEP">3D Model (STEP)</option>
                            <option value="SLDASM">SolidWorks (SLDASM)</option>
                            <option value="CALC_SHEET">Structural Calc Sheet</option>
                            <option value="OTHER">Other Engineering File</option>
                          </select>
                          <input
                            type="text"
                            value={masterRevLabel}
                            onChange={(e) => setMasterRevLabel(e.target.value)}
                            className="w-24 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                            placeholder="GA-R1"
                          />
                          <input
                            type="text"
                            value={masterNotes}
                            onChange={(e) => setMasterNotes(e.target.value)}
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            placeholder={bn ? 'ফাইল নোট...' : 'Revision notes...'}
                          />
                          <input
                            ref={masterUploadRef}
                            type="file"
                            className="hidden"
                            onChange={(e) => handleMasterFileUpload(e.target.files?.[0])}
                          />
                          <button
                            type="button"
                            onClick={() => masterUploadRef.current?.click()}
                            disabled={busyAction === 'master-upload'}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {bn ? 'মাস্টার ফাইল আপলোড' : 'Upload CAD'}
                          </button>
                        </div>

                        {selectedJob.masterFiles.length > 0 && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                            {selectedJob.masterFiles.map((mf) => (
                              <div key={mf.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {mf.originalName} · <span className="font-mono">{mf.revisionLabel}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {mf.fileType} · {(mf.sizeBytes / 1024).toFixed(0)} KB · {mf.uploadedBy}
                                  </div>
                                </div>
                                <a
                                  href={`/api/design-studio/vault/${encodeURIComponent(selectedJob.id)}/${encodeURIComponent(mf.filename)}`}
                                  download={mf.originalName}
                                  className="text-amber-700 dark:text-amber-400 hover:underline font-medium whitespace-nowrap"
                                >
                                  Download
                                </a>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Structural Sign-Off Checklist */}
                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {bn ? 'স্ট্রাকচারাল ইঞ্জিনিয়ারিং চেকলিস্ট ও সাইন-অফ' : 'Structural Engineering Verification & Sign-Off'}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <label className="space-y-1">
                            <span className="text-slate-500">{bn ? 'ড্রইং রিভিশন' : 'Drawing Rev'}</span>
                            <input
                              type="text"
                              value={engRev}
                              onChange={(e) => setEngRev(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500">{bn ? 'সেফটি ফ্যাক্টর (FoS)' : 'Safety Factor (FoS)'}</span>
                            <input
                              type="number"
                              step="0.05"
                              value={engFos}
                              onChange={(e) => setEngFos(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-slate-500">{bn ? 'যাচাইকৃত স্টিল ওজন (kg)' : 'Verified Steel Weight (kg)'}</span>
                            <input
                              type="number"
                              value={engWeight}
                              onChange={(e) => setEngWeight(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                            />
                          </label>
                        </div>

                        <div className="space-y-2">
                          {effectiveChecklist.map((chk) => (
                            <label key={chk.id} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={chk.checked}
                                onChange={(e) =>
                                  setChecklistState((prev) => {
                                    const base = prev.length > 0 ? prev : selectedJob.engineeringChecklist;
                                    return base.map((item) =>
                                      item.id === chk.id ? { ...item, checked: e.target.checked } : item,
                                    );
                                  })
                                }
                                className="mt-0.5 accent-emerald-600"
                              />
                              <span>{bn ? chk.labelBn : chk.labelEn}</span>
                            </label>
                          ))}
                        </div>

                        <textarea
                          rows={2}
                          value={engNotes}
                          onChange={(e) => setEngNotes(e.target.value)}
                          placeholder={bn ? 'ইঞ্জিনিয়ারিং নোট...' : 'Structural notes for costing & factory...'}
                          className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />

                        <button
                          type="button"
                          onClick={handleCompleteEngineering}
                          disabled={Boolean(busyAction)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          {bn ? 'ফাইনাল ডিজাইন সম্পন্ন → কস্টিংয়ে পাঠান' : 'Complete Final CAD & Route to Costing'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: COSTING, DISCOUNT, MD FINAL APPROVAL & FACTORY RELEASE */}
              {activeTab === 'costing_md' && effectiveCosting && financials && (
                <div className="p-5 space-y-5">
                  {!canViewCosting ? (
                    <div className="border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 rounded-xl p-8 text-center space-y-2">
                      <Lock className="w-8 h-8 mx-auto text-slate-500" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {bn ? 'গোপনীয় কস্টিং ও মার্জিন তথ্য সংরক্ষিত' : 'Confidential Costing Restricted'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        {bn
                          ? 'কোম্পানির গোপনীয়তা রক্ষায় অভ্যন্তরীণ স্টিল দর, উৎপাদন খরচ ও প্রফিট মার্জিন শুধুমাত্র MD, Director এবং Accounts/Finance টিমের জন্য দৃশ্যমান।'
                          : 'Internal steel rates, manufacturing costs, and profit margins are restricted to MD, Director, and Finance/Accounts heads.'}
                      </p>
                      {selectedJob.costing.proposedSellingPriceBdt > 0 && (
                        <div className="pt-2 text-xs font-mono text-slate-700 dark:text-slate-300">
                          {bn ? 'প্রস্তাবিত গ্রাহক মূল্য:' : 'Customer Quote Value:'} {fmtBdt(financials.grandTotalBdt)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {bn ? 'কস্টিং, মার্জিন ও ডিসকাউন্ট শিট' : 'Commercial Costing, Margin & Discount'}
                    </h3>
                    <button
                      type="button"
                      onClick={handleAutoEstimateBom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:border-amber-500"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {bn ? 'অটো-BOM ও ওজন হিসাব' : 'Auto-Estimate BOM'}
                    </button>
                  </div>

                  {/* Guardrail Warnings */}
                  {(financials.requiresMdDiscountApproval || financials.belowMarginFloor) && (
                    <div className="border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 rounded-lg p-3 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        {bn ? 'পলিসি গার্ডরেইল সতর্কতা' : 'Approval Guardrail Triggered'}
                      </div>
                      {financials.requiresMdDiscountApproval && (
                        <div>
                          • Discount ({financials.effectiveDiscountPct.toFixed(1)}%) exceeds Marketing limit ({MARKETING_DISCOUNT_AUTHORITY_PCT}%) — requires MD sign-off.
                        </div>
                      )}
                      {financials.belowMarginFloor && (
                        <div>
                          • Gross Margin ({financials.grossMarginPct.toFixed(1)}%) is below {MINIMUM_GROSS_MARGIN_PCT}% company floor.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cost Inputs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      ['steelWeightKg', bn ? 'স্টিল ওজন (kg)' : 'Steel Weight (kg)'],
                      ['steelRatePerKgBdt', bn ? 'স্টিল দর (৳/kg)' : 'Steel Rate (৳/kg)'],
                      ['powderCoatingBdt', bn ? 'পাউডার কোটিং (৳)' : 'Coating (৳)'],
                      ['fabricationLaborBdt', bn ? 'ফ্যাব্রিকেশন শ্রম (৳)' : 'Fab Labor (৳)'],
                      ['hardwareAccessoriesBdt', bn ? 'হার্ডওয়্যার (৳)' : 'Hardware (৳)'],
                      ['transportInstallBdt', bn ? 'পরিবহন ও ইনস্টল (৳)' : 'Transport/Install (৳)'],
                      ['overheadEngineeringBdt', bn ? 'ওভারহেড (৳)' : 'Overhead (৳)'],
                      ['proposedSellingPriceBdt', bn ? 'প্রস্তাবিত বিক্রয় মূল্য (৳)' : 'Gross Selling Price (৳)'],
                      ['discountPct', bn ? 'ডিসকাউন্ট (%)' : 'Discount (%)'],
                      ['vatPct', bn ? 'ভ্যাট (%)' : 'VAT (%)'],
                      ['deliveryDays', bn ? 'ডেলিভারি (দিন)' : 'Delivery (Days)'],
                    ].map(([key, label]) => (
                      <label key={key} className="space-y-1">
                        <span className="text-slate-500 dark:text-slate-400">{label}</span>
                        <input
                          type="number"
                          value={(effectiveCosting as any)[key] ?? 0}
                          onChange={(e) =>
                            setCostDraft({
                              ...effectiveCosting,
                              [key]: Number(e.target.value || 0),
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Live Financial Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-b border-slate-100 dark:border-slate-800 py-3">
                    <div>
                      <div className="text-[11px] text-slate-500">{bn ? 'মোট উৎপাদন খরচ' : 'Mfg Cost'}</div>
                      <div className="font-mono font-semibold tabular-nums text-sm">{fmtBdt(financials.totalManufacturingCostBdt)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">{bn ? 'ডিসকাউন্ট' : 'Discount'}</div>
                      <div className="font-mono font-semibold tabular-nums text-sm text-amber-700 dark:text-amber-400">
                        -{fmtBdt(financials.effectiveDiscountBdt)} ({financials.effectiveDiscountPct.toFixed(1)}%)
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">{bn ? 'মোট কন্ট্রাক্ট (ভ্যাটসহ)' : 'Grand Total (incl. VAT)'}</div>
                      <div className="font-mono font-semibold tabular-nums text-sm">{fmtBdt(financials.grandTotalBdt)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">{bn ? 'গ্রস মার্জিন' : 'Gross Margin'}</div>
                      <div
                        className={`font-mono font-semibold tabular-nums text-sm ${
                          financials.belowMarginFloor ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {financials.grossMarginPct.toFixed(1)}% ({fmtBdt(financials.grossProfitBdt)})
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveCosting(false)}
                      disabled={Boolean(busyAction)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {bn ? 'কস্টিং সেভ করুন' : 'Save Costing Draft'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveCosting(true)}
                      disabled={Boolean(busyAction)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium hover:opacity-90"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      {bn ? 'এমডি স্যারের চূড়ান্ত অনুমোদনে পাঠান' : 'Submit to MD Final Approval'}
                    </button>
                  </div>

                  {/* MD Final Approval Gate */}
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {bn ? 'এমডি স্যার চূড়ান্ত অনুমোদন গেট' : 'Managing Director Final Approval Gate'}
                      </h4>
                      <span className="text-xs text-slate-500">
                        {isMd
                          ? bn
                            ? 'আপনি MD হিসেবে অনুমোদনের ক্ষমতাপ্রাপ্ত'
                            : 'MD Authority Active'
                          : bn
                            ? 'শুধুমাত্র MD অনুমোদন দিতে পারবেন'
                            : 'MD Role Required'}
                      </span>
                    </div>

                    {selectedJob.mdDecisionBy && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Last MD decision: <strong>{selectedJob.mdDecisionBy}</strong> ({selectedJob.mdDecisionAt?.slice(0, 10)})
                        {selectedJob.mdDecisionNote ? ` — "${selectedJob.mdDecisionNote}"` : ''}
                      </div>
                    )}

                    {isMd && selectedJob.status !== 'released_to_factory' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <label className="space-y-1">
                            <span className="text-slate-500">{bn ? 'এমডি ডিসকাউন্ট ওভাররাইড (%)' : 'MD Discount Override (%)'}</span>
                            <input
                              type="number"
                              min={0}
                              max={40}
                              step="0.5"
                              value={mdOverrideDisc}
                              onChange={(e) => setMdOverrideDisc(e.target.value)}
                              placeholder="Keep proposed"
                              className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </label>
                          <label className="sm:col-span-2 space-y-1">
                            <span className="text-slate-500">{bn ? 'এমডি মন্তব্য / নির্দেশনা' : 'MD Decision Note'}</span>
                            <input
                              type="text"
                              value={mdNote}
                              onChange={(e) => setMdNote(e.target.value)}
                              placeholder={bn ? 'অনুমোদন বা ফেরত পাঠানোর কারণ...' : 'Approval condition or reason if returning...'}
                              className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </label>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mdAutoRelease}
                            onChange={(e) => setMdAutoRelease(e.target.checked)}
                            className="accent-emerald-600"
                          />
                          {bn
                            ? 'অনুমোদনের সাথে সাথে স্বয়ংক্রিয়ভাবে কারখানায় QR ওয়ার্ক অর্ডার তৈরি করুন'
                            : 'Automatically create & release Factory MES QR work orders on approval'}
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleMdDecision('approve')}
                            disabled={Boolean(busyAction)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {mdAutoRelease
                              ? bn
                                ? 'চূড়ান্ত অনুমোদন ও কারখানায় রিলিজ'
                                : 'Approve & Release to Factory'
                              : bn
                                ? 'চূড়ান্ত অনুমোদন'
                                : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMdDecision('return_costing')}
                            disabled={Boolean(busyAction)}
                            className="px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-medium"
                          >
                            {bn ? 'কস্টিংয়ে ফেরত' : 'Return to Costing'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMdDecision('return_design')}
                            disabled={Boolean(busyAction)}
                            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium"
                          >
                            {bn ? 'ডিজাইনে ফেরত' : 'Return to Design'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMdDecision('reject')}
                            disabled={Boolean(busyAction)}
                            className="px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
                          >
                            {bn ? 'বাতিল / হোল্ড' : 'Reject / Hold'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Manual Release Button if MD approved without auto-release */}
                    {selectedJob.status === 'md_approved' && selectedJob.linkedWorkOrderIds.length === 0 && (
                      <button
                        type="button"
                        onClick={handleReleaseFactory}
                        disabled={Boolean(busyAction)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium"
                      >
                        <Factory className="w-4 h-4" />
                        {bn ? 'কারখানায় ওয়ার্ক অর্ডার রিলিজ করুন' : 'Release Work Orders to Factory'}
                      </button>
                    )}

                    {/* Linked Factory QR Work Orders & Live QC Gate Traceability */}
                    {selectedJob.linkedWorkOrderNos.length > 0 && (() => {
                      const prodOrders = Array.isArray(data.productionOrders) ? data.productionOrders : [];
                      const qcList = Array.isArray(data.qualityInspections) ? data.qualityInspections : [];
                      const linkedOrders = prodOrders.filter(
                        (o) =>
                          selectedJob.linkedWorkOrderIds.includes(o.id) ||
                          selectedJob.linkedWorkOrderNos.includes(o.workOrderNo) ||
                          o.quoteNumber === selectedJob.jobCode
                      );
                      const linkedQc = qcList.filter(
                        (q) =>
                          linkedOrders.some((o) => o.id === q.workOrderId || o.workOrderNo === q.workOrderNo) ||
                          q.batchNo === `RD-${selectedJob.jobCode}`
                      );
                      return (
                        <div
                          data-testid="design-studio-traceability-panel"
                          className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {bn ? 'লাইভ ফ্যাক্টরি QR ও QC ট্রেসিবিলিটি' : 'Live Factory QR & QC Traceability'}
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              {onCreateProcurementPr && (
                                <button
                                  type="button"
                                  data-testid="design-to-procurement-btn"
                                  onClick={() => onCreateProcurementPr(selectedJob.id)}
                                  className="inline-flex items-center gap-1 text-[var(--brand-interactive)] font-semibold hover:underline cursor-pointer"
                                >
                                  <ShoppingCart className="w-3.5 h-3.5" />
                                  {bn ? 'কাঁচামাল PR তৈরি করুন' : 'Create Material PR'}
                                </button>
                              )}
                              {onNavigate && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate('production')}
                                  className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                                >
                                  <Factory className="w-3.5 h-3.5" />
                                  {bn ? 'Production & MES' : 'Production & MES'}
                                </button>
                              )}
                              {onNavigate && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate('quality')}
                                  className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
                                >
                                  <CheckSquare className="w-3.5 h-3.5" />
                                  {bn ? 'Quality Control' : 'Quality Control'}
                                </button>
                              )}
                            </div>
                          </div>

                          {linkedOrders.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {linkedOrders.map((wo) => {
                                const woQc = linkedQc.filter(
                                  (q) => q.workOrderId === wo.id || q.workOrderNo === wo.workOrderNo
                                );
                                const pct = wo.targetQty > 0 ? Math.min(100, Math.round((wo.completedQty / wo.targetQty) * 100)) : 0;
                                return (
                                  <div
                                    key={wo.id}
                                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                                        {wo.workOrderNo} · {wo.qrCodeId}
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate">{wo.componentName}</div>
                                    </div>
                                    <div className="text-right shrink-0 space-y-0.5">
                                      <div className="font-mono text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                                        {wo.stage} ({pct}%)
                                      </div>
                                      {woQc.length > 0 && (
                                        <div className="font-mono text-[10px] text-slate-500">
                                          QC: {woQc.map((q) => q.result.toUpperCase()).join(', ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="font-mono text-slate-700 dark:text-slate-300">
                              {selectedJob.linkedWorkOrderNos.join(', ')}
                            </div>
                          )}

                          {linkedQc.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {linkedQc.map((q) => (
                                <span
                                  key={q.id}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                                    q.result === 'pass' || q.result === 'capa_closed'
                                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : q.result === 'fail' || q.result === 'ncr_open'
                                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                      : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  <CheckSquare className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {q.inspectionNo} · {q.stage}: {q.result.replace('_', ' ').toUpperCase()}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* CREATE DESIGN JOB MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                {bn ? 'নতুন কাস্টমার র‍্যাক ডিজাইন জব' : 'New Customer Rack Design Job'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCreateMode('manual')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                  createMode === 'manual' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                {bn ? 'মার্কেটিং ম্যানুয়াল এন্ট্রি' : 'Manual Marketing Entry'}
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('lead')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                  createMode === 'lead' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                {bn ? `CRM লিড ইমপোর্ট (${leads.length})` : `Import from CRM Lead (${leads.length})`}
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="space-y-4">
              {createMode === 'lead' && (
                <select
                  value={selectedLeadId}
                  onChange={(e) => applyLeadImport(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">{bn ? 'একটি CRM লিড নির্বাচন করুন...' : 'Select an inbound CRM lead...'}</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.companyName || l.name} — {l.name} ({l.source})
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'ক্লায়েন্ট নাম *' : 'Client Contact *'}</span>
                  <input required value={formClient} onChange={(e) => setFormClient(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'কোম্পানির নাম *' : 'Company Name *'}</span>
                  <input required value={formCompany} onChange={(e) => setFormCompany(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'প্রোজেক্ট শিরোনাম *' : 'Project Title *'}</span>
                  <input required value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="e.g. Gazipur Cold Storage Selective Pallet Rack" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'ইমেইল' : 'Client Email'}</span>
                  <input type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'ফোন' : 'Client Phone'}</span>
                  <input value={formPhone} onChange={(e) => setFormPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'সাইট লোকেশন' : 'Site Location'}</span>
                  <input value={formSite} onChange={(e) => setFormSite(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-400">{bn ? 'অগ্রাধিকার' : 'Priority'}</span>
                  <select value={formPriority} onChange={(e) => setFormPriority(e.target.value as any)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-3 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {bn ? 'র‍্যাক স্পেসিফিকেশন (এআই খসড়া তৈরির জন্য)' : 'Initial Rack Specs (feeds AI Generator & Auto-BOM)'}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-500">System Type</span>
                    <select value={formSpecs.systemType} onChange={(e) => setFormSpecs({ ...formSpecs, systemType: e.target.value as RackDesignSystemType })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                      {SYSTEM_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Rows</span>
                    <input type="number" min={1} value={formSpecs.rows} onChange={(e) => setFormSpecs({ ...formSpecs, rows: Number(e.target.value || 1) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Bays / Row</span>
                    <input type="number" min={1} value={formSpecs.bays} onChange={(e) => setFormSpecs({ ...formSpecs, bays: Number(e.target.value || 1) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Levels</span>
                    <input type="number" min={1} value={formSpecs.levels} onChange={(e) => setFormSpecs({ ...formSpecs, levels: Number(e.target.value || 1) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Bay Width (mm)</span>
                    <input type="number" value={formSpecs.bayWidthMm} onChange={(e) => setFormSpecs({ ...formSpecs, bayWidthMm: Number(e.target.value || 2700) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Clear Height (mm)</span>
                    <input type="number" value={formSpecs.clearHeightMm} onChange={(e) => setFormSpecs({ ...formSpecs, clearHeightMm: Number(e.target.value || 6000) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Load/Level (kg)</span>
                    <input type="number" value={formSpecs.loadPerLevelKg} onChange={(e) => setFormSpecs({ ...formSpecs, loadPerLevelKg: Number(e.target.value || 2000) })} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-slate-500">{bn ? 'ডিজাইন ব্রিফ / AI প্রম্পট নোট' : 'Design Brief / AI Prompt Notes'}</span>
                  <textarea rows={2} value={formPrompt} onChange={(e) => setFormPrompt(e.target.value)} placeholder="Describe forklift access, color theme, special aisle needs..." className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                  {bn ? 'বাতিল' : 'Cancel'}
                </button>
                <button type="submit" disabled={busyAction === 'create'} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-medium disabled:opacity-50">
                  {busyAction === 'create' ? 'Creating...' : bn ? 'জব তৈরি করুন' : 'Create Design Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
