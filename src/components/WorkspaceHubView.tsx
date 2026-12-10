import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Presentation,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Table,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { Language } from '../core/types';
import { formatDateDDMMYYYY } from '../core/locale';
import { ErpBootstrapPayload } from '../services/storageService';
import {
  FIREBASE_OAUTH_CLIENT_ID,
  FIREBASE_PROJECT_ID,
  getWorkspaceAccessToken,
  getWorkspaceSessionMeta,
  googleSignIn,
  initWorkspaceAuth,
  logoutGoogleWorkspace,
} from '../lib/firebase';
import {
  archiveRackProjectNote,
  archiveWorkspaceLink,
  createRackProjectNote,
  deleteWorkspaceLink,
  RackProjectNoteDoc,
  saveUserWorkspacePreference,
  saveWorkspaceLinkToFirestore,
  subscribeRackProjectNotes,
  subscribeWorkspaceLinks,
  WorkspaceLinkDoc,
} from '../lib/firestoreSync';
import {
  appendGoogleDocText,
  appendSheetRow,
  ChatSpaceItem,
  ClassroomCourseDetails,
  ClassroomCourseItem,
  createClassroomCourse,
  createClassroomCourseWork,
  createDriveFolder,
  createGoogleContact,
  createGoogleDocSpec,
  createGoogleSlidesProposal,
  createGoogleSpreadsheet,
  createGoogleSurveyForm,
  DriveFileItem,
  GeneratedDocPdfResult,
  generateErpGoogleDocAndPdf,
  getClassroomCourseDetails,
  getSpreadsheetMetadata,
  GoogleContactItem,
  listClassroomCourses,
  listDriveFilesAndFolders,
  listGoogleChatMessages,
  listGoogleChatSpaces,
  listGoogleContacts,
  openGoogleDrivePicker,
  readGoogleDoc,
  readGoogleFormDetails,
  readGooglePresentation,
  readSheetValues,
  sendGoogleChatMessage,
  SpreadsheetMetadata,
  uploadDriveFile,
  WorkspaceApiError,
} from '../lib/workspaceApi';
import {
  buildErpDocumentPlan,
  ChatMessageLite,
  ChatSpaceSummary,
  computeScopeStatus,
  ConcernCode,
  ErpDocumentTemplateType,
  ErpLinkModule,
  sanitizeExternalWorkspaceUrl,
  sanitizeSafeHttpUrl,
} from '../lib/workspaceValidation';
import { EmailInboxPanel } from './EmailInboxPanel';
import { DailyScheduleCalendarPanel } from './DailyScheduleCalendarPanel';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';

interface WorkspaceHubViewProps {
  data: ErpBootstrapPayload;
  language: Language;
}

type HubTab =
  | 'drive-picker'
  | 'docs-slides'
  | 'sheets-forms'
  | 'gmail-contacts'
  | 'calendar-meet-tasks'
  | 'chat-classroom-notes';

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

const CONCERN_OPTIONS: Array<{ id: ConcernCode; label: string }> = [
  { id: 'comp-rack', label: 'MinMax Rack Industry Ltd.' },
  { id: 'comp-corp', label: 'MinMax Corporation' },
  { id: 'comp-care', label: 'MinMax Consumer Care' },
  { id: 'comp-furn', label: 'MinMax Furniture' },
];

export const WorkspaceHubView: React.FC<WorkspaceHubViewProps> = ({ data }) => {
  const [authReady, setAuthReady] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [sessionMeta, setSessionMeta] = useState(() => getWorkspaceSessionMeta());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showScopesPanel, setShowScopesPanel] = useState(false);

  const [activeTab, setActiveTab] = useState<HubTab>('drive-picker');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chatNotConfigured, setChatNotConfigured] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  // Firestore synchronized collections
  const [links, setLinks] = useState<WorkspaceLinkDoc[]>([]);
  const [notes, setNotes] = useState<RackProjectNoteDoc[]>([]);

  // Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [newFolderName, setNewFolderName] = useState('MinMax Project Specs');
  const [uploadSpecName, setUploadSpecName] = useState('minmax-dispatch-manifest.txt');
  const [uploadSpecBody, setUploadSpecBody] = useState('MinMax Rack Dispatch Manifest\nPlant: Gazipur\nQuality Check: Passed');
  const [driveUploadStatus, setDriveUploadStatus] = useState<ActionStatusState>(createIdleStatus());

  // Docs & Slides state
  const [docTitle, setDocTitle] = useState('MinMax Selective Pallet Rack Technical Specification');
  const [docBody, setDocBody] = useState(
    'Project: Gazipur Export Warehouse Racking\nUpright Height: 6000 mm | Bay Load: 2000 kg\nFinish: 7-Tank Pre-Treatment + RAL 5015 Powder Coating'
  );
  const [inspectDocId, setInspectDocId] = useState('');
  const [appendDocText, setAppendDocText] = useState('Revision Note: Certified per ISO 9001:2015.');
  const [docPreview, setDocPreview] = useState<{ title: string; text: string } | null>(null);

  // ERP-Driven Google Docs Quote & Project Brief PDF Generator state
  const [docGenType, setDocGenType] = useState<ErpDocumentTemplateType>('quote');
  const [docSourceKind, setDocSourceKind] = useState<'quote' | 'lead' | 'client'>(() =>
    data.quoteTrackers.length > 0 ? 'quote' : data.leads.length > 0 ? 'lead' : 'client'
  );
  const [selectedQuoteId, setSelectedQuoteId] = useState(() => data.quoteTrackers[0]?.id || '');
  const [selectedLeadId, setSelectedLeadId] = useState(() => data.leads[0]?.id || '');
  const [selectedClientId, setSelectedClientId] = useState(() => data.clients[0]?.id || '');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(() =>
    data.products.slice(0, 2).map((p) => p.id)
  );
  const [docValidityDays, setDocValidityDays] = useState(30);
  const [docTimelineDraft, setDocTimelineDraft] = useState(
    () => data.quoteTrackers[0]?.estimatedDispatchDate || '14-21 Days Ex-Gazipur Plant'
  );
  const [docNotesDraft, setDocNotesDraft] = useState(
    () => data.quoteTrackers[0]?.lastUpdatedNote || data.leads[0]?.notes || ''
  );
  const [generatedDocResult, setGeneratedDocResult] = useState<
    (GeneratedDocPdfResult & { pdfObjectUrl: string | null }) | null
  >(null);

  const [slideTitle, setSlideTitle] = useState('MinMax Rack Industry — Customer Engineering Proposal');
  const [slideSubtitle, setSlideSubtitle] = useState(
    'ISO 9001:2015 Certified Manufacturing · Gazipur Plant & Uttara Corporate HQ'
  );
  const [inspectSlideId, setInspectSlideId] = useState('');
  const [slidePreview, setSlidePreview] = useState<{ title: string; slideCount: number } | null>(null);

  // Sheets & Forms state
  const [sheetTitle, setSheetTitle] = useState('MinMax Rack BOM & Stock Schedule');
  const [inspectSheetId, setInspectSheetId] = useState('');
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMetadata | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState('');
  const [sheetTable, setSheetTable] = useState<{
    range: string;
    headers: string[];
    rows: Array<Record<string, string>>;
  } | null>(null);
  const [newSheetRowCsv, setNewSheetRowCsv] = useState('MM-UP-6000,6000mm Upright Frame,Production,14500,Active');

  const [formTitle, setFormTitle] = useState('MinMax Site Survey & Rack Load Requirement Form');
  const [inspectFormId, setInspectFormId] = useState('');
  const [formPreview, setFormPreview] = useState<{
    title: string;
    questionCount: number;
    responseCount: number;
  } | null>(null);

  // Contacts state
  const [contacts, setContacts] = useState<GoogleContactItem[]>([]);
  const [contactGivenName, setContactGivenName] = useState('');
  const [contactFamilyName, setContactFamilyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactOrg, setContactOrg] = useState('');

  // Chat, Classroom & Notes state
  const [chatSpaces, setChatSpaces] = useState<ChatSpaceItem[]>([]);
  const [selectedSpace, setSelectedSpace] = useState('');
  const [chatMessageText, setChatMessageText] = useState('');
  const [chatSummaryData, setChatSummaryData] = useState<{
    messages: ChatMessageLite[];
    summary: ChatSpaceSummary;
  } | null>(null);

  const [courses, setCourses] = useState<ClassroomCourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [courseDetails, setCourseDetails] = useState<ClassroomCourseDetails | null>(null);
  const [newCourseName, setNewCourseName] = useState('MinMax Factory Welding & 7-Tank QA Training');
  const [newCourseWorkTitle, setNewCourseWorkTitle] = useState('Powder Coat Thickness & Safety SOP Quiz');

  // Firestore Project Notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteConcern, setNoteConcern] = useState<ConcernCode>(
    (CONCERN_OPTIONS.some((c) => c.id === data.activeCompanyId)
      ? data.activeCompanyId
      : 'comp-rack') as ConcernCode
  );
  const [noteSummary, setNoteSummary] = useState('');
  const [noteLinkedDocId, setNoteLinkedDocId] = useState('');
  const [targetModule, setTargetModule] = useState<ErpLinkModule>('documents');

  useEffect(() => {
    const unsub = initWorkspaceAuth(
      (user, tok) => {
        setGoogleUser(user);
        setAccessToken(tok);
        setSessionMeta(getWorkspaceSessionMeta());
        setAuthReady(true);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setSessionMeta(getWorkspaceSessionMeta());
        setAuthReady(true);
      }
    );
    return unsub;
  }, []);

  const uid = googleUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setLinks([]);
      setNotes([]);
      return;
    }
    const unsubLinks = subscribeWorkspaceLinks(uid, setLinks, (err) => setErrorMessage(err.message));
    const unsubNotes = subscribeRackProjectNotes(uid, setNotes, (err) => setErrorMessage(err.message));
    return () => {
      unsubLinks();
      unsubNotes();
    };
  }, [authReady, uid]);

  useEffect(() => {
    const objectUrl = generatedDocResult?.pdfObjectUrl;
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [generatedDocResult?.pdfObjectUrl]);

  function handleWorkspaceError(err: unknown) {
    const typed = err as WorkspaceApiError;
    if (typed.isChatNotConfigured) setChatNotConfigured(true);
    if (typed.isInsufficientScope) setNeedsReauth(true);
    setErrorMessage(typed.message || 'Workspace request failed.');
  }

  async function handleGoogleSignIn(options?: {
    forceAccountSelect?: boolean;
    incrementalScopes?: readonly string[];
  }) {
    setIsSigningIn(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setNeedsReauth(false);
    try {
      const res = await googleSignIn(options);
      setGoogleUser(res.user);
      setAccessToken(res.accessToken);
      setSessionMeta(getWorkspaceSessionMeta());
      await saveUserWorkspacePreference(res.user.displayName || 'MinMax Member', noteConcern);
      setStatusMessage(
        `Connected Google account (${res.user.email}) with ${res.grantedScopes.length} authorized scope(s).`
      );
    } catch (err) {
      handleWorkspaceError(err);
    } finally {
      setIsSigningIn(false);
    }
  }

  async function handleGoogleSignOut() {
    await logoutGoogleWorkspace();
    setGoogleUser(null);
    setAccessToken(null);
    setSessionMeta(getWorkspaceSessionMeta());
    setChatSpaces([]);
    setDriveFiles([]);
    setContacts([]);
    setCourses([]);
    setStatusMessage('Signed out from Google Workspace.');
  }

  function requireToken(): string {
    if (!accessToken) {
      setNeedsReauth(true);
      throw new Error('Click "Sign in with Google" or "Refresh Token" to authorize Workspace APIs.');
    }
    return accessToken;
  }

  async function runWithBusy(task: () => Promise<void>) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setChatNotConfigured(false);
    setNeedsReauth(false);
    try {
      await task();
    } catch (err) {
      handleWorkspaceError(err);
    } finally {
      setBusy(false);
    }
  }

  async function runConfirmedAction() {
    if (!pendingConfirm) return;
    const action = pendingConfirm.onConfirm;
    setPendingConfirm(null);
    await runWithBusy(action);
  }

  const scopeReport = computeScopeStatus(
    sessionMeta.grantedScopes,
    sessionMeta.tokenPresent,
    sessionMeta.isExpired
  );
  const readyScopeCount = scopeReport.filter((s) => s.status === 'ready').length;
  const expiryMinutes =
    sessionMeta.expiresAt !== null
      ? Math.max(0, Math.round((sessionMeta.expiresAt - Date.now()) / 60000))
      : null;

  const activeQuote =
    data.quoteTrackers.find((q) => q.id === selectedQuoteId) ?? data.quoteTrackers[0] ?? null;
  const activeLead = data.leads.find((l) => l.id === selectedLeadId) ?? data.leads[0] ?? null;
  const activeClient =
    data.clients.find((c) => c.id === selectedClientId) ?? data.clients[0] ?? null;

  function syncDraftFieldsForSource(
    nextKind: 'quote' | 'lead' | 'client',
    quoteId = selectedQuoteId,
    leadId = selectedLeadId,
    clientId = selectedClientId
  ) {
    if (nextKind === 'quote') {
      const q = data.quoteTrackers.find((item) => item.id === quoteId) ?? data.quoteTrackers[0];
      if (q) {
        setDocTimelineDraft(q.estimatedDispatchDate || '14-21 Days Ex-Gazipur Plant');
        setDocNotesDraft(q.lastUpdatedNote || '');
      }
    } else if (nextKind === 'lead') {
      const l = data.leads.find((item) => item.id === leadId) ?? data.leads[0];
      if (l) {
        setDocTimelineDraft('Target Site Survey within 5 Business Days');
        setDocNotesDraft([l.configSummary, l.notes].filter(Boolean).join(' · '));
      }
    } else {
      const c = data.clients.find((item) => item.id === clientId) ?? data.clients[0];
      if (c) {
        setDocTimelineDraft('Scheduled Production & Site Execution Window');
        setDocNotesDraft(`${c.industry} — ${c.projectType}`);
      }
    }
  }

  function toggleSelectedProduct(productId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }

  function triggerPdfDownload(objectUrl: string, filename: string) {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const erpDocumentPlan = React.useMemo(() => {
    let referenceCode = 'MM-DOC-001';
    let customerOrClientName = 'Valued Partner';
    let contactEmail = '';
    let contactPhone = '';
    let projectTitle = 'Industrial Racking & Warehouse Automation';
    let stageOrStatus = 'Draft';
    let totalAmountBdt: number | null = null;
    let sourceCompanyId = data.activeCompanyId;

    if (docSourceKind === 'quote' && activeQuote) {
      referenceCode = activeQuote.quoteNumber;
      customerOrClientName = activeQuote.customerName;
      contactEmail = activeQuote.customerEmail;
      contactPhone = activeQuote.customerPhone;
      projectTitle = activeQuote.projectTitle;
      stageOrStatus = `Quote Stage: ${activeQuote.currentStage}`;
      totalAmountBdt = activeQuote.totalAmountBdt;
      sourceCompanyId = activeQuote.companyId;
    } else if (docSourceKind === 'lead' && activeLead) {
      referenceCode = activeLead.leadNumber;
      customerOrClientName = activeLead.companyName || activeLead.name;
      contactEmail = activeLead.email;
      contactPhone = activeLead.phone;
      projectTitle = activeLead.productInterest || activeLead.configSummary || projectTitle;
      stageOrStatus = `CRM Lead: ${activeLead.status.toUpperCase()}`;
      totalAmountBdt = activeLead.estimatedValueBdt;
      sourceCompanyId = activeLead.companyId;
    } else if (activeClient) {
      referenceCode = activeClient.customerCode;
      customerOrClientName = activeClient.displayName || activeClient.internalAccountName;
      projectTitle = `${activeClient.projectType || 'Industrial Storage'} (${activeClient.industry})`;
      stageOrStatus = `Client Account: ${activeClient.status}`;
      sourceCompanyId = activeClient.companyId;
    }

    const companyObj =
      data.companies.find((c) => c.id === sourceCompanyId) ||
      data.companies.find((c) => c.id === data.activeCompanyId) ||
      data.companies[0];
    const deptObj =
      data.departments.find((d) => d.id === data.viewer.departmentId) || data.departments[0];
    const chosenProducts = data.products
      .filter((p) => selectedProductIds.includes(p.id))
      .map((p) => ({
        sku: p.sku,
        nameEn: p.nameEn,
        shortDescEn: p.shortDescEn,
        specs: p.specs.map((s) => ({
          parameter: s.parameter,
          value: s.value,
          unit: s.unit,
        })),
      }));

    return buildErpDocumentPlan({
      templateType: docGenType,
      referenceCode,
      customerOrClientName,
      contactEmail,
      contactPhone,
      projectTitle,
      concernName: companyObj?.nameEn || data.companyProfile.brandName,
      departmentName: deptObj?.nameEn || 'Sales & Engineering',
      preparedBy: data.viewer.nameEn,
      preparedByRole: data.viewer.positionTitleEn || data.viewer.role,
      companyLegalName: companyObj?.legalName || data.companyProfile.mainLegalEntity,
      hqAddress: companyObj?.hqAddress || data.companyProfile.hqAddress,
      factoryAddress: companyObj?.factoryAddress || data.companyProfile.factoryAddress,
      hotline: data.companyProfile.hotline,
      isoCertification: data.companyProfile.isoCertification,
      stageOrStatus,
      estimatedDispatchOrTimeline: docTimelineDraft,
      totalAmountBdt,
      validityDays: docValidityDays,
      notes: docNotesDraft,
      products: chosenProducts,
      generatedDateLabel: formatDateDDMMYYYY(new Date().toISOString()),
    });
  }, [
    activeClient,
    activeLead,
    activeQuote,
    data.activeCompanyId,
    data.companies,
    data.companyProfile.brandName,
    data.companyProfile.factoryAddress,
    data.companyProfile.hotline,
    data.companyProfile.hqAddress,
    data.companyProfile.isoCertification,
    data.companyProfile.mainLegalEntity,
    data.departments,
    data.products,
    data.viewer.departmentId,
    data.viewer.nameEn,
    data.viewer.positionTitleEn,
    data.viewer.role,
    docGenType,
    docNotesDraft,
    docSourceKind,
    docTimelineDraft,
    docValidityDays,
    selectedProductIds,
  ]);

  return (
    <div className="space-y-6">
      {/* Header & Self-Serve OAuth Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            Document Vault &amp; Google Workspace Hub
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Self-serve OAuth 2.0 integration across Drive, Picker, Docs, Slides, Sheets, Forms, Gmail, Calendar, Meet, Tasks, Contacts, Chat &amp; Classroom.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {googleUser ? (
            <div className="flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-semibold truncate max-w-[170px]">{googleUser.displayName || 'Google User'}</div>
                <div className="text-[11px] font-mono text-zinc-500 truncate max-w-[200px]">
                  {googleUser.email}
                  {accessToken && expiryMinutes !== null ? ` · ${expiryMinutes}m` : ' · Refresh needed'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleGoogleSignIn()}
                disabled={isSigningIn}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--brand-primary)] text-white text-[11px] font-semibold"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>{accessToken ? 'Refresh Token' : 'Grant Token'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleGoogleSignIn({ forceAccountSelect: true })}
                disabled={isSigningIn}
                className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Switch Account
              </button>
              <button
                type="button"
                onClick={handleGoogleSignOut}
                aria-label="Sign out of Google Workspace"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleGoogleSignIn()}
              disabled={isSigningIn}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('docs-slides')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--brand-accent)] text-white text-xs font-semibold hover:opacity-95"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quote / Brief PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowScopesPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>OAuth Scopes ({readyScopeCount}/12 active)</span>
            {showScopesPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Self-Serve OAuth Scope Inspector */}
      {showScopesPanel && (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <div>
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                Per-Service Self-Serve OAuth Readiness &amp; Incremental Grants
              </div>
              <div className="text-[11px] text-zinc-500 font-mono">
                Project: {FIREBASE_PROJECT_ID} · Client ID: {FIREBASE_OAUTH_CLIENT_ID || 'Managed by Firebase Auth'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleGoogleSignIn({ forceAccountSelect: true })}
              disabled={isSigningIn}
              className="px-2.5 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold text-[11px]"
            >
              Authorize All Workspace Scopes
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {scopeReport.map((item) => (
              <div
                key={item.key}
                className="p-2.5 rounded border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{item.label}</div>
                  {item.enterpriseNote && (
                    <div className="text-[10px] text-zinc-500 mt-0.5 leading-snug">{item.enterpriseNote}</div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded uppercase ${
                      item.status === 'ready'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : item.status === 'partial' || item.status === 'expired'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                  {(item.status === 'missing' || item.status === 'partial') && item.missingScopes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn({ incrementalScopes: item.missingScopes })}
                      className="text-[10px] text-[var(--brand-interactive)] underline font-semibold"
                    >
                      Grant Scope
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs space-y-2">
          <div>{errorMessage}</div>
          {needsReauth && (
            <div>
              <button
                type="button"
                onClick={() => handleGoogleSignIn({ forceAccountSelect: true })}
                className="px-3 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold"
              >
                Re-authorize &amp; Grant Missing Permissions
              </button>
            </div>
          )}
          {chatNotConfigured && (
            <div>
              Google Chat requires a Business or Enterprise Google Workspace account and one-time Chat App configuration in{' '}
              <a
                href={`https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${encodeURIComponent(FIREBASE_PROJECT_ID)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Google Cloud Console → Chat API Configuration
              </a>
              .
            </div>
          )}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 text-xs" role="tablist" aria-label="Workspace services">
        {[
          { id: 'drive-picker' as HubTab, label: `Drive & Picker (${links.length})`, icon: FolderOpen },
          { id: 'docs-slides' as HubTab, label: 'Docs, Quote PDF & Slides', icon: FileText },
          { id: 'sheets-forms' as HubTab, label: 'Sheets & Forms', icon: Table },
          { id: 'gmail-contacts' as HubTab, label: 'Email Inbox & Contacts', icon: Mail },
          { id: 'calendar-meet-tasks' as HubTab, label: 'Daily Schedule & Calendar', icon: Calendar },
          { id: 'chat-classroom-notes' as HubTab, label: `Chat, Classroom & Notes (${notes.length})`, icon: MessageSquare },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                active
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: GOOGLE DRIVE & PICKER */}
      {activeTab === 'drive-picker' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Google Picker & Drive Browser */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-display font-bold">Google Picker &amp; Drive Explorer</h2>
                <select
                  aria-label="Bind picked item to ERP module"
                  value={targetModule}
                  onChange={(e) => setTargetModule(e.target.value as ErpLinkModule)}
                  className="px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                >
                  <option value="documents">Document Vault</option>
                  <option value="sales">Sales &amp; CRM</option>
                  <option value="quality">Quality Control</option>
                  <option value="production">Production &amp; BOM</option>
                  <option value="website-cms">Website CMS</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  disabled={busy || !accessToken}
                  onClick={() =>
                    runWithBusy(async () => {
                      const picked = await openGoogleDrivePicker(requireToken(), 'all');
                      if (!picked) return;
                      await saveWorkspaceLinkToFirestore({
                        workspaceType: picked.workspaceType,
                        googleFileId: picked.id,
                        title: picked.name,
                        erpModule: targetModule,
                        webViewUrl: picked.url,
                      });
                      setStatusMessage(`Linked "${picked.name}" via Google Picker.`);
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-accent)] text-white font-semibold disabled:opacity-40"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pick Drive File</span>
                </button>
                <button
                  type="button"
                  disabled={busy || !accessToken}
                  onClick={() =>
                    runWithBusy(async () => {
                      const picked = await openGoogleDrivePicker(requireToken(), 'folders');
                      if (!picked) return;
                      await saveWorkspaceLinkToFirestore({
                        workspaceType: 'drive_file',
                        googleFileId: picked.id,
                        title: `[Folder] ${picked.name}`,
                        erpModule: targetModule,
                        webViewUrl: picked.url,
                      });
                      setStatusMessage(`Linked folder "${picked.name}" via Google Picker.`);
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pick Folder</span>
                </button>
              </div>

              <div className="flex gap-2 text-xs pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <input
                  type="text"
                  placeholder="Search Drive filename..."
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken}
                  onClick={() =>
                    runWithBusy(async () => {
                      const files = await listDriveFilesAndFolders(requireToken(), driveSearch);
                      setDriveFiles(files);
                      setStatusMessage(`Loaded ${files.length} Drive file(s).`);
                    })
                  }
                  className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                >
                  List Drive
                </button>
              </div>

              {driveFiles.length > 0 && (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-56 overflow-y-auto text-xs">
                  {driveFiles.map((f) => {
                    const safeHref = f.webViewLink ? sanitizeExternalWorkspaceUrl(f.webViewLink) : null;
                    return (
                      <div key={f.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{f.name}</div>
                          <div className="text-[10px] font-mono text-zinc-500 truncate">{f.mimeType}</div>
                        </div>
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 shrink-0"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Drive Folder Creation & File Upload */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs">
              <h2 className="text-sm font-display font-bold">Create Folder or Upload to Google Drive</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="New Drive folder name"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !newFolderName.trim()}
                  onClick={() =>
                    setPendingConfirm({
                      title: `Create Drive Folder "${newFolderName.trim()}"?`,
                      description: 'Creates a new folder in your Google Drive.',
                      confirmLabel: 'Create Folder',
                      onConfirm: async () => {
                        const created = await createDriveFolder(requireToken(), newFolderName);
                        setDriveFiles((prev) => [created, ...prev]);
                        setStatusMessage(`Created Drive folder "${created.name}".`);
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Folder</span>
                </button>
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="font-semibold text-zinc-700 dark:text-zinc-300">Upload Dispatch Spec / Manifest</div>
                <input
                  type="text"
                  aria-label="Upload filename"
                  value={uploadSpecName}
                  onChange={(e) => setUploadSpecName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                />
                <textarea
                  rows={2}
                  aria-label="Upload file content"
                  value={uploadSpecBody}
                  onChange={(e) => setUploadSpecBody(e.target.value)}
                  className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !uploadSpecName.trim()}
                  onClick={() =>
                    setPendingConfirm({
                      title: `Upload "${uploadSpecName.trim()}" to Google Drive?`,
                      description: 'Uploads this manifest file to your Google Drive.',
                      confirmLabel: 'Upload File',
                      onConfirm: async () => {
                        const ctxCheck = validateActionExecutionContext({
                          authenticated: Boolean(accessToken),
                          hasPermission: !data.roleCapabilities.isReadOnly,
                          isReadOnly: data.roleCapabilities.isReadOnly,
                          activeCompanyId: data.activeCompanyId,
                        });
                        if (!ctxCheck.ok) {
                          setDriveUploadStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
                          throw new Error(ctxCheck.reason!);
                        }
                        if (!uploadSpecName.trim() || !uploadSpecBody.trim()) {
                          const msg = 'Filename and content cannot be empty when uploading to Drive.';
                          setDriveUploadStatus(createFailedStatus(msg, 'EMPTY_FILE', false));
                          throw new Error(msg);
                        }
                        setDriveUploadStatus(createProgressStatus(35, `Uploading "${uploadSpecName.trim()}" to Drive...`));
                        try {
                          const created = await uploadDriveFile(requireToken(), {
                            name: uploadSpecName.trim(),
                            content: uploadSpecBody,
                            mimeType: 'text/plain',
                          });
                          setDriveFiles((prev) => [created, ...prev]);
                          setStatusMessage(`Uploaded "${created.name}" to Google Drive.`);
                          setDriveUploadStatus(
                            createDoneStatus(`Uploaded "${created.name}" for ${data.activeCompanyId}.`)
                          );
                        } catch (err) {
                          const mapped = mapErrorToActionReason(err, 'Google Drive upload failed.');
                          setDriveUploadStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
                          throw err;
                        }
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload to Drive</span>
                </button>
                <ActionStatusNotice
                  status={driveUploadStatus}
                  onDismiss={() => setDriveUploadStatus(createIdleStatus())}
                />
              </div>
            </div>
          </div>

          {/* Firestore Linked Assets */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3">
            <h2 className="text-sm font-display font-bold">Firestore Linked Workspace Index ({links.length})</h2>
            {!googleUser ? (
              <div className="p-4 rounded border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500">
                Sign in with Google above to view and manage your private Firestore document index.
              </div>
            ) : links.length === 0 ? (
              <div className="p-4 rounded border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500">
                No Workspace items linked yet. Use Google Picker or create a Doc, Slide Deck, Sheet, or Form.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {links.map((item) => {
                  const safeHref = sanitizeSafeHttpUrl(item.webViewUrl);
                  return (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{item.title}</div>
                        <div className="text-[11px] font-mono text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="uppercase">{item.workspaceType}</span>
                          <span>· {item.erpModule}</span>
                          <span>· {item.status}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                        {item.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: `Archive "${item.title}"?`,
                                description: 'Archiving locks this Firestore Workspace link against future edits.',
                                confirmLabel: 'Confirm Archive',
                                onConfirm: () => archiveWorkspaceLink(item.id),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-500/40 text-amber-600 dark:text-amber-400"
                          >
                            <Archive className="w-3 h-3" aria-hidden="true" />
                            <span>Archive</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              title: `Remove link "${item.title}" from Firestore?`,
                              description: 'Removes the Firestore index link (your Drive file remains untouched).',
                              confirmLabel: 'Confirm Delete',
                              danger: true,
                              onConfirm: () => deleteWorkspaceLink(item.id),
                            })
                          }
                          aria-label={`Delete link ${item.title}`}
                          className="p-1.5 rounded border border-red-500/40 text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GOOGLE DOCS, ERP PDF GENERATOR & SLIDES */}
      {activeTab === 'docs-slides' && (
        <div className="space-y-6">
          {/* ERP Database -> Google Docs API Commercial Quote & Project Brief PDF Generator */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-interactive)]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Google Docs API + Drive PDF Export</span>
                </div>
                <h2 className="text-base font-display font-bold text-zinc-900 dark:text-zinc-50 mt-0.5">
                  ERP Commercial Quote &amp; Project Brief PDF Generator
                </h2>
                <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Select live ERP database records (Quotes, CRM Leads, Clients, and Product SKUs) to generate a styled Google Doc and export a ready-to-send PDF.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0" role="group" aria-label="Document template type">
                <button
                  type="button"
                  onClick={() => setDocGenType('quote')}
                  className={`px-3 py-1.5 rounded-md font-semibold border transition-colors ${
                    docGenType === 'quote'
                      ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                      : 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Commercial Quote (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => setDocGenType('project_brief')}
                  className={`px-3 py-1.5 rounded-md font-semibold border transition-colors ${
                    docGenType === 'project_brief'
                      ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                      : 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Project Brief (PDF)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Left: ERP Database Record Selectors */}
              <div className="xl:col-span-6 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-zinc-500 font-medium">ERP Data Source</span>
                    <select
                      aria-label="ERP Data Source"
                      value={docSourceKind}
                      onChange={(e) => {
                        const next = e.target.value as 'quote' | 'lead' | 'client';
                        setDocSourceKind(next);
                        syncDraftFieldsForSource(next);
                      }}
                      className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                    >
                      <option value="quote">ERP Quote Tracker ({data.quoteTrackers.length})</option>
                      <option value="lead">CRM Sales Lead ({data.leads.length})</option>
                      <option value="client">Verified Client Account ({data.clients.length})</option>
                    </select>
                  </label>

                  {docSourceKind === 'quote' && (
                    <label className="block">
                      <span className="text-zinc-500 font-medium">Select ERP Quote Record</span>
                      <select
                        aria-label="Select ERP Quote Record"
                        value={activeQuote?.id || ''}
                        onChange={(e) => {
                          setSelectedQuoteId(e.target.value);
                          syncDraftFieldsForSource('quote', e.target.value, selectedLeadId, selectedClientId);
                        }}
                        className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                      >
                        {data.quoteTrackers.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.quoteNumber} — {q.customerName} (BDT {q.totalAmountBdt.toLocaleString()})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {docSourceKind === 'lead' && (
                    <label className="block">
                      <span className="text-zinc-500 font-medium">Select CRM Lead Record</span>
                      <select
                        aria-label="Select CRM Lead Record"
                        value={activeLead?.id || ''}
                        onChange={(e) => {
                          setSelectedLeadId(e.target.value);
                          syncDraftFieldsForSource('lead', selectedQuoteId, e.target.value, selectedClientId);
                        }}
                        className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                      >
                        {data.leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.leadNumber} — {l.companyName || l.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {docSourceKind === 'client' && (
                    <label className="block">
                      <span className="text-zinc-500 font-medium">Select Client Account</span>
                      <select
                        aria-label="Select Client Account"
                        value={activeClient?.id || ''}
                        onChange={(e) => {
                          setSelectedClientId(e.target.value);
                          syncDraftFieldsForSource('client', selectedQuoteId, selectedLeadId, e.target.value);
                        }}
                        className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                      >
                        {data.clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.customerCode} — {c.displayName || c.internalAccountName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {/* Product SKUs Multi-Select */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-zinc-500 font-medium">
                      Include Engineering Products from ERP Catalog ({selectedProductIds.length} selected)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 rounded border border-zinc-200 dark:border-zinc-800">
                    {data.products.map((prod) => {
                      const checked = selectedProductIds.includes(prod.id);
                      return (
                        <label
                          key={prod.id}
                          className={`flex items-start gap-2 p-2 rounded border cursor-pointer transition-colors ${
                            checked
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/5'
                              : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectedProduct(prod.id)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{prod.nameEn}</div>
                            <div className="text-[10px] font-mono text-zinc-500">{prod.sku}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="block sm:col-span-2">
                    <span className="text-zinc-500 font-medium">Target Schedule / Dispatch</span>
                    <input
                      type="text"
                      value={docTimelineDraft}
                      onChange={(e) => setDocTimelineDraft(e.target.value)}
                      className="mt-1 w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                    />
                  </label>
                  {docGenType === 'quote' && (
                    <label className="block">
                      <span className="text-zinc-500 font-medium">Validity (Days)</span>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={docValidityDays}
                        onChange={(e) => setDocValidityDays(Number(e.target.value) || 30)}
                        className="mt-1 w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                      />
                    </label>
                  )}
                </div>

                <label className="block">
                  <span className="text-zinc-500 font-medium">Commercial / Engineering Notes</span>
                  <textarea
                    rows={2}
                    value={docNotesDraft}
                    onChange={(e) => setDocNotesDraft(e.target.value)}
                    placeholder="Optional installation constraints, payment milestones, or rack bay specs..."
                    className="mt-1 w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy || !accessToken}
                    onClick={() =>
                      setPendingConfirm({
                        title: `Generate Google Doc & Export PDF (${docGenType === 'quote' ? 'Commercial Quote' : 'Project Brief'})?`,
                        description: `Creates "${erpDocumentPlan.title}" via Google Docs API, downloads "${erpDocumentPlan.pdfFilename}" via Drive PDF export, and registers it in Firestore.`,
                        confirmLabel: 'Generate Doc & PDF',
                        onConfirm: async () => {
                          const token = requireToken();
                          const res = await generateErpGoogleDocAndPdf(token, erpDocumentPlan);
                          await saveWorkspaceLinkToFirestore({
                            workspaceType: 'doc',
                            googleFileId: res.documentId,
                            title: res.title,
                            erpModule: docGenType === 'quote' ? 'sales' : 'production',
                            webViewUrl: res.webViewUrl,
                          });
                          const pdfObjectUrl = res.pdfBlob ? URL.createObjectURL(res.pdfBlob) : null;
                          setGeneratedDocResult({ ...res, pdfObjectUrl });
                          setInspectDocId(res.documentId);
                          if (pdfObjectUrl) {
                            triggerPdfDownload(pdfObjectUrl, res.pdfFilename);
                            setStatusMessage(
                              `Generated Google Doc "${res.title}" and exported PDF "${res.pdfFilename}".`
                            );
                          } else {
                            setNeedsReauth(true);
                            setStatusMessage(
                              `Created Google Doc "${res.title}". Grant Drive Read scope to enable PDF export (${res.pdfExportError || 'Drive permission required'}).`
                            );
                          }
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Generate Google Doc &amp; PDF</span>
                  </button>

                  {!accessToken && (
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn()}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <span>Sign in with Google to Export</span>
                    </button>
                  )}
                </div>

                {generatedDocResult && (
                  <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 space-y-2">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                      Ready: {generatedDocResult.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {generatedDocResult.pdfObjectUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerPdfDownload(
                              generatedDocResult.pdfObjectUrl!,
                              generatedDocResult.pdfFilename
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download {generatedDocResult.pdfFilename}</span>
                        </button>
                      )}
                      {sanitizeSafeHttpUrl(generatedDocResult.webViewUrl) && (
                        <a
                          href={generatedDocResult.webViewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-emerald-600/40 font-semibold hover:bg-emerald-500/10"
                        >
                          <span>Open Google Doc</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    {generatedDocResult.pdfExportError && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        PDF export note: {generatedDocResult.pdfExportError}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Live Document Structure & Text Preview */}
              <div className="xl:col-span-6 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 flex flex-col space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">
                      Live Google Docs BatchUpdate Preview · {erpDocumentPlan.docsBatchRequests.length} API Requests
                    </div>
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {erpDocumentPlan.title}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                    {erpDocumentPlan.pdfFilename}
                  </span>
                </div>
                <pre
                  data-testid="erp-doc-preview"
                  className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300 max-h-80 overflow-y-auto"
                >
                  {erpDocumentPlan.previewText}
                </pre>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
              <h2 className="text-sm font-display font-bold">Custom Google Doc Drafts</h2>
            <label className="block">
              <span className="text-zinc-500">Document Title</span>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-zinc-500">Initial Engineering Spec / SOP</span>
              <textarea
                rows={3}
                value={docBody}
                onChange={(e) => setDocBody(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
            </label>
            <button
              type="button"
              disabled={busy || !accessToken || !docTitle.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: `Create Google Doc "${docTitle.trim()}"?`,
                  description: 'Creates a Google Doc in Drive, writes the initial spec, and registers it in Firestore.',
                  confirmLabel: 'Create Google Doc',
                  onConfirm: async () => {
                    const created = await createGoogleDocSpec(requireToken(), docTitle.trim(), docBody);
                    await saveWorkspaceLinkToFirestore({
                      workspaceType: 'doc',
                      googleFileId: created.documentId,
                      title: created.title,
                      erpModule: targetModule,
                      webViewUrl: created.webViewUrl,
                    });
                    setInspectDocId(created.documentId);
                    setStatusMessage(`Created Google Doc "${created.title}".`);
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Google Doc</span>
            </button>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="font-semibold">Read or Append Clause to Existing Doc</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Google Document ID..."
                  value={inspectDocId}
                  onChange={(e) => setInspectDocId(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !inspectDocId.trim()}
                  onClick={() =>
                    runWithBusy(async () => {
                      const res = await readGoogleDoc(requireToken(), inspectDocId);
                      setDocPreview(res);
                    })
                  }
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  Read Doc
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Clause to append..."
                  value={appendDocText}
                  onChange={(e) => setAppendDocText(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !inspectDocId.trim() || !appendDocText.trim()}
                  onClick={() =>
                    setPendingConfirm({
                      title: 'Append Revision Text to Google Doc?',
                      description: `Appends "${appendDocText.trim().slice(0, 80)}" to document ${inspectDocId.trim()}.`,
                      confirmLabel: 'Append Text',
                      onConfirm: async () => {
                        const updated = await appendGoogleDocText(requireToken(), inspectDocId, appendDocText);
                        setDocPreview(updated);
                        setStatusMessage(`Appended revision to "${updated.title}".`);
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded bg-[var(--brand-accent)] text-white font-semibold disabled:opacity-40"
                >
                  Append
                </button>
              </div>
              {docPreview && (
                <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-1">
                  <div className="font-semibold">{docPreview.title}</div>
                  <pre className="whitespace-pre-wrap font-sans text-zinc-600 dark:text-zinc-300">
                    {docPreview.text || '(Empty body)'}
                  </pre>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-display font-bold">Google Slides Proposal Decks</h2>
            <label className="block">
              <span className="text-zinc-500">Presentation Title</span>
              <input
                type="text"
                value={slideTitle}
                onChange={(e) => setSlideTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-zinc-500">Cover Slide Subtitle</span>
              <input
                type="text"
                value={slideSubtitle}
                onChange={(e) => setSlideSubtitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
            </label>
            <button
              type="button"
              disabled={busy || !accessToken || !slideTitle.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: `Create Google Slides Deck "${slideTitle.trim()}"?`,
                  description: 'Creates a Google Slides deck in Drive and links it to Sales & CRM in Firestore.',
                  confirmLabel: 'Create Presentation',
                  onConfirm: async () => {
                    const created = await createGoogleSlidesProposal(requireToken(), slideTitle.trim(), slideSubtitle);
                    await saveWorkspaceLinkToFirestore({
                      workspaceType: 'slide',
                      googleFileId: created.presentationId,
                      title: created.title,
                      erpModule: 'sales',
                      webViewUrl: created.webViewUrl,
                    });
                    setInspectSlideId(created.presentationId);
                    setStatusMessage(`Created Google Slides deck "${created.title}".`);
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
            >
              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Proposal Deck</span>
            </button>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="font-semibold">Inspect Existing Presentation</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Google Presentation ID..."
                  value={inspectSlideId}
                  onChange={(e) => setInspectSlideId(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !inspectSlideId.trim()}
                  onClick={() =>
                    runWithBusy(async () => {
                      const res = await readGooglePresentation(requireToken(), inspectSlideId);
                      setSlidePreview(res);
                    })
                  }
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  Inspect Deck
                </button>
              </div>
              {slidePreview && (
                <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
                  <div className="font-semibold">{slidePreview.title}</div>
                  <div className="font-mono text-zinc-500 mt-1">Total Slides: {slidePreview.slideCount}</div>
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* TAB 3: GOOGLE SHEETS & FORMS */}
      {activeTab === 'sheets-forms' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Google Sheets */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-display font-bold">Google Sheets (BOM, Ledger &amp; Row Sync)</h2>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="New spreadsheet title"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                className="flex-1 px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
              <button
                type="button"
                disabled={busy || !accessToken || !sheetTitle.trim()}
                onClick={() =>
                  setPendingConfirm({
                    title: `Create Spreadsheet "${sheetTitle.trim()}"?`,
                    description: 'Creates a Google Sheet with pre-formatted BOM columns and links it in Firestore.',
                    confirmLabel: 'Create Sheet',
                    onConfirm: async () => {
                      const created = await createGoogleSpreadsheet(requireToken(), sheetTitle);
                      await saveWorkspaceLinkToFirestore({
                        workspaceType: 'sheet',
                        googleFileId: created.spreadsheetId,
                        title: created.title,
                        erpModule: 'production',
                        webViewUrl: created.spreadsheetUrl,
                      });
                      setInspectSheetId(created.spreadsheetId);
                      setSheetMeta(created);
                      setSelectedSheetTab(created.sheets[0]?.title || '');
                      setStatusMessage(`Created spreadsheet "${created.title}".`);
                    },
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
              >
                <Table className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Create Sheet</span>
              </button>
            </div>

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Spreadsheet ID..."
                  value={inspectSheetId}
                  onChange={(e) => setInspectSheetId(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !inspectSheetId.trim()}
                  onClick={() =>
                    runWithBusy(async () => {
                      const meta = await getSpreadsheetMetadata(requireToken(), inspectSheetId);
                      setSheetMeta(meta);
                      const firstTab = meta.sheets[0]?.title || '';
                      setSelectedSheetTab(firstTab);
                      if (firstTab) {
                        const rowsData = await readSheetValues(requireToken(), meta.spreadsheetId, firstTab);
                        setSheetTable(rowsData);
                      }
                      setStatusMessage(`Loaded metadata & tabs for "${meta.title}".`);
                    })
                  }
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  Load Tabs
                </button>
              </div>

              {sheetMeta && (
                <div className="space-y-2">
                  <div className="flex gap-2 items-center">
                    <select
                      aria-label="Select worksheet tab"
                      value={selectedSheetTab}
                      onChange={(e) => setSelectedSheetTab(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                    >
                      {sheetMeta.sheets.map((s) => (
                        <option key={s.sheetId} value={s.title}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !selectedSheetTab}
                      onClick={() =>
                        runWithBusy(async () => {
                          const dataRes = await readSheetValues(
                            requireToken(),
                            sheetMeta.spreadsheetId,
                            selectedSheetTab
                          );
                          setSheetTable(dataRes);
                        })
                      }
                      className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold"
                    >
                      Read Tab
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Comma-separated row values to append"
                      value={newSheetRowCsv}
                      onChange={(e) => setNewSheetRowCsv(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                    />
                    <button
                      type="button"
                      disabled={busy || !selectedSheetTab || !newSheetRowCsv.trim()}
                      onClick={() =>
                        setPendingConfirm({
                          title: `Append Row to "${selectedSheetTab}"?`,
                          description: `Writes row [${newSheetRowCsv}] to ${sheetMeta.title}.`,
                          confirmLabel: 'Append Row',
                          onConfirm: async () => {
                            const vals = newSheetRowCsv.split(',').map((c) => c.trim());
                            await appendSheetRow(requireToken(), sheetMeta.spreadsheetId, selectedSheetTab, vals);
                            const refreshed = await readSheetValues(
                              requireToken(),
                              sheetMeta.spreadsheetId,
                              selectedSheetTab
                            );
                            setSheetTable(refreshed);
                            setStatusMessage('Appended row to Google Sheet.');
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded bg-[var(--brand-accent)] text-white font-semibold"
                    >
                      Append Row
                    </button>
                  </div>
                </div>
              )}

              {sheetTable && (
                <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded">
                  <table className="min-w-full text-left text-[11px]">
                    <thead className="bg-zinc-50 dark:bg-zinc-900">
                      <tr>
                        {sheetTable.headers.map((h, i) => (
                          <th key={`${h}-${i}`} className="px-2 py-1.5 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {sheetTable.rows.slice(0, 8).map((row, rIdx) => (
                        <tr key={rIdx}>
                          {sheetTable.headers.map((h, cIdx) => (
                            <td key={cIdx} className="px-2 py-1 font-mono">
                              {row[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {sheetTable.rows.length === 0 && (
                        <tr>
                          <td colSpan={Math.max(1, sheetTable.headers.length)} className="px-2 py-3 text-center text-zinc-500">
                            Header row loaded. Append data rows above.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Google Forms */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-display font-bold">Google Forms (Site Survey &amp; Intake)</h2>
            <label className="block">
              <span className="text-zinc-500">Survey Form Title</span>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
            </label>
            <button
              type="button"
              disabled={busy || !accessToken || !formTitle.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: `Create Google Form "${formTitle.trim()}"?`,
                  description: 'Creates a warehouse survey Google Form in Drive and stores its link in Firestore.',
                  confirmLabel: 'Create Google Form',
                  onConfirm: async () => {
                    const created = await createGoogleSurveyForm(requireToken(), formTitle.trim());
                    await saveWorkspaceLinkToFirestore({
                      workspaceType: 'form',
                      googleFileId: created.formId,
                      title: created.title,
                      erpModule: 'sales',
                      webViewUrl: created.editUrl,
                    });
                    setInspectFormId(created.formId);
                    setStatusMessage(`Created Google Form "${created.title}".`);
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Survey Form</span>
            </button>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="font-semibold">Check Form Structure &amp; Responses</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Google Form ID..."
                  value={inspectFormId}
                  onChange={(e) => setInspectFormId(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !inspectFormId.trim()}
                  onClick={() =>
                    runWithBusy(async () => {
                      const res = await readGoogleFormDetails(requireToken(), inspectFormId);
                      setFormPreview(res);
                    })
                  }
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  Load Responses
                </button>
              </div>
              {formPreview && (
                <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-1">
                  <div className="font-semibold">{formPreview.title}</div>
                  <div className="font-mono text-zinc-500">
                    Questions: {formPreview.questionCount} · Responses: {formPreview.responseCount}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PROJECT EMAIL INBOX & GOOGLE CONTACTS */}
      {activeTab === 'gmail-contacts' && (
        <div className="space-y-6">
          <EmailInboxPanel
            data={data}
            accessToken={accessToken}
            googleUser={googleUser}
            onAuthChanged={(u, tok) => {
              setGoogleUser(u);
              setAccessToken(tok);
              setSessionMeta(getWorkspaceSessionMeta());
            }}
          />

          {/* Google Contacts */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold">Google Contacts Sync</h2>
              <button
                type="button"
                disabled={busy || !accessToken}
                onClick={() =>
                  runWithBusy(async () => {
                    const list = await listGoogleContacts(requireToken());
                    setContacts(list);
                    setStatusMessage(`Synced ${list.length} Google Contact(s).`);
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sync Contacts</span>
              </button>
            </div>

            {contacts.length > 0 && (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-52 overflow-y-auto">
                {contacts.map((c) => (
                  <div key={c.resourceName} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{c.displayName}</div>
                      <div className="text-[11px] font-mono text-zinc-500 truncate">
                        {[c.organization, c.email, c.phone].filter(Boolean).join(' · ') || 'No metadata'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="font-semibold">Create Client or Vendor Contact</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="First Name *"
                  value={contactGivenName}
                  onChange={(e) => setContactGivenName(e.target.value)}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <input
                  type="text"
                  placeholder="Last Name"
                  value={contactFamilyName}
                  onChange={(e) => setContactFamilyName(e.target.value)}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  placeholder="Email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <input
                  type="text"
                  placeholder="Phone (+880...)"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
              </div>
              <input
                type="text"
                placeholder="Company / Organization"
                value={contactOrg}
                onChange={(e) => setContactOrg(e.target.value)}
                className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
              <button
                type="button"
                disabled={busy || !accessToken || !contactGivenName.trim()}
                onClick={() =>
                  setPendingConfirm({
                    title: `Add "${contactGivenName.trim()} ${contactFamilyName.trim()}" to Google Contacts?`,
                    description: 'Creates a synced contact in your Google account.',
                    confirmLabel: 'Create Contact',
                    onConfirm: async () => {
                      const created = await createGoogleContact(requireToken(), {
                        givenName: contactGivenName,
                        familyName: contactFamilyName,
                        email: contactEmail,
                        phone: contactPhone,
                        organization: contactOrg,
                      });
                      setContacts((prev) => [created, ...prev]);
                      setContactGivenName('');
                      setContactFamilyName('');
                      setContactEmail('');
                      setContactPhone('');
                      setContactOrg('');
                      setStatusMessage(`Created contact "${created.displayName}".`);
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Create Contact</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DAILY TASK SCHEDULE & GOOGLE CALENDAR */}
      {activeTab === 'calendar-meet-tasks' && (
        <DailyScheduleCalendarPanel
          data={data}
          accessToken={accessToken}
          googleUser={googleUser}
          onAuthChanged={(u, tok) => {
            setGoogleUser(u);
            setAccessToken(tok);
            setSessionMeta(getWorkspaceSessionMeta());
          }}
        />
      )}

      {/* TAB 6: GOOGLE CHAT, CLASSROOM, KEEP NOTICE & FIRESTORE NOTES */}
      {activeTab === 'chat-classroom-notes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Google Chat */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-bold">Google Chat Spaces &amp; Summary</h2>
                <button
                  type="button"
                  disabled={busy || !accessToken}
                  onClick={() =>
                    runWithBusy(async () => {
                      const spaces = await listGoogleChatSpaces(requireToken());
                      setChatSpaces(spaces);
                      if (spaces[0]?.name && !selectedSpace) setSelectedSpace(spaces[0].name);
                      setStatusMessage(`Loaded ${spaces.length} Google Chat space(s).`);
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>Load Spaces</span>
                </button>
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Target Chat Space"
                  value={selectedSpace}
                  onChange={(e) => setSelectedSpace(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                >
                  <option value="">Select space...</option>
                  {chatSpaces.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.displayName || s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !accessToken || !selectedSpace}
                  onClick={() =>
                    runWithBusy(async () => {
                      const res = await listGoogleChatMessages(requireToken(), selectedSpace);
                      setChatSummaryData(res);
                      setStatusMessage(`Summarized ${res.summary.messageCount} messages.`);
                    })
                  }
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  Summarize Space
                </button>
              </div>

              {chatSummaryData && (
                <div className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-1">
                  <div className="font-semibold">
                    {chatSummaryData.summary.messageCount} Messages · {chatSummaryData.summary.participants.length} Participant(s)
                  </div>
                  {chatSummaryData.summary.highlights.map((line, idx) => (
                    <div key={idx} className="text-zinc-600 dark:text-zinc-300">
                      • {line}
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={chatMessageText}
                onChange={(e) => setChatMessageText(e.target.value)}
                placeholder="Write a dispatch or engineering update..."
                className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
              <button
                type="button"
                disabled={busy || !accessToken || !selectedSpace || !chatMessageText.trim()}
                onClick={() =>
                  setPendingConfirm({
                    title: 'Send Google Chat Message?',
                    description: `Post "${chatMessageText.trim().slice(0, 80)}" to "${selectedSpace}"?`,
                    confirmLabel: 'Send Chat Message',
                    onConfirm: async () => {
                      await sendGoogleChatMessage(requireToken(), selectedSpace, chatMessageText.trim());
                      setChatMessageText('');
                      setStatusMessage('Sent message to Google Chat space.');
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send to Chat</span>
              </button>
            </div>

            {/* Google Classroom */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-display font-bold">Google Classroom (Safety &amp; QA Training)</h2>
                <button
                  type="button"
                  disabled={busy || !accessToken}
                  onClick={() =>
                    runWithBusy(async () => {
                      const list = await listClassroomCourses(requireToken());
                      setCourses(list);
                      if (list[0]?.id && !selectedCourseId) setSelectedCourseId(list[0].id);
                      setStatusMessage(`Loaded ${list.length} Classroom course(s).`);
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Load Courses</span>
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="New Classroom course name"
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <button
                  type="button"
                  disabled={busy || !accessToken || !newCourseName.trim()}
                  onClick={() =>
                    setPendingConfirm({
                      title: `Create Classroom Course "${newCourseName.trim()}"?`,
                      description: 'Creates a training course in Google Classroom.',
                      confirmLabel: 'Create Course',
                      onConfirm: async () => {
                        const created = await createClassroomCourse(requireToken(), {
                          name: newCourseName,
                          section: 'MinMax Gazipur QA & Safety',
                        });
                        setCourses((prev) => [created, ...prev]);
                        setSelectedCourseId(created.id);
                        setStatusMessage(`Created Classroom course "${created.name}".`);
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                >
                  New Course
                </button>
              </div>

              {courses.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex gap-2">
                    <select
                      aria-label="Select Classroom course"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.courseState || 'ACTIVE'})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || !selectedCourseId}
                      onClick={() =>
                        runWithBusy(async () => {
                          const det = await getClassroomCourseDetails(requireToken(), selectedCourseId);
                          setCourseDetails(det);
                        })
                      }
                      className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold"
                    >
                      Inspect Roster
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Coursework title"
                      value={newCourseWorkTitle}
                      onChange={(e) => setNewCourseWorkTitle(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                    />
                    <button
                      type="button"
                      disabled={busy || !selectedCourseId || !newCourseWorkTitle.trim()}
                      onClick={() =>
                        setPendingConfirm({
                          title: `Publish Coursework "${newCourseWorkTitle.trim()}"?`,
                          description: 'Publishes a safety/SOP assignment to the selected Classroom course.',
                          confirmLabel: 'Publish Assignment',
                          onConfirm: async () => {
                            await createClassroomCourseWork(requireToken(), selectedCourseId, {
                              title: newCourseWorkTitle,
                              description: 'Mandatory MinMax Gazipur manufacturing safety & QA module.',
                            });
                            const det = await getClassroomCourseDetails(requireToken(), selectedCourseId);
                            setCourseDetails(det);
                            setStatusMessage('Published Classroom coursework.');
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded bg-[var(--brand-accent)] text-white font-semibold"
                    >
                      Add Assignment
                    </button>
                  </div>

                  {courseDetails && (
                    <div className="p-2.5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 font-mono text-[11px]">
                      Enrolled Trainees: {courseDetails.studentCount} · Published Modules: {courseDetails.courseWork.length}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Google Keep Enterprise Notice + Firestore Synced Engineering & Idea Notes */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold">
                Engineering Idea Notes (Google Keep Compatible · Firestore Synced)
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Keep REST API: Enterprise Domain Delegation Only
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Google Keep&apos;s REST API requires Enterprise Workspace domain-wide delegation. All consumer &amp; ERP project notes below persist automatically in Firebase Firestore (`rack_project_notes`) per signed-in user.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Note Title *"
                aria-label="Project note title"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
              <select
                aria-label="Business concern"
                value={noteConcern}
                onChange={(e) => setNoteConcern(e.target.value as ConcernCode)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              >
                {CONCERN_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Linked Google File ID (optional)"
                aria-label="Linked Google File ID"
                value={noteLinkedDocId}
                onChange={(e) => setNoteLinkedDocId(e.target.value)}
                className="px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Summary / action items *"
              aria-label="Project note summary"
              value={noteSummary}
              onChange={(e) => setNoteSummary(e.target.value)}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
            />
            <button
              type="button"
              disabled={busy || !googleUser || !noteTitle.trim() || !noteSummary.trim()}
              onClick={() =>
                runWithBusy(async () => {
                  await createRackProjectNote({
                    title: noteTitle,
                    concernCode: noteConcern,
                    summary: noteSummary,
                    linkedDocId: noteLinkedDocId,
                  });
                  setNoteTitle('');
                  setNoteSummary('');
                  setNoteLinkedDocId('');
                  setStatusMessage('Saved note to Firestore.');
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Project Note</span>
            </button>

            {notes.length > 0 && (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-60 overflow-y-auto pt-2">
                {notes.map((n) => (
                  <div key={n.id} className="py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">{n.title}</div>
                      <p className="text-zinc-600 dark:text-zinc-300 mt-0.5">{n.summary}</p>
                      <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                        {n.concernCode} · {n.status}
                        {n.linkedDocId ? ` · Doc: ${n.linkedDocId}` : ''}
                      </div>
                    </div>
                    {n.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirm({
                            title: `Archive note "${n.title}"?`,
                            description: 'Archiving locks this note in Firestore.',
                            confirmLabel: 'Confirm Archive',
                            onConfirm: () => archiveRackProjectNote(n.id),
                          })
                        }
                        className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] shrink-0"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
        >
          <div className="w-full max-w-md rounded-lg bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  pendingConfirm.danger ? 'text-red-500' : 'text-amber-500'
                }`}
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">{pendingConfirm.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={runConfirmedAction}
                className={`px-3 py-1.5 rounded font-semibold text-white ${
                  pendingConfirm.danger ? 'bg-red-600' : 'bg-[var(--brand-primary)]'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
