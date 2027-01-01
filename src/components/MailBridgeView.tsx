import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  Eye,
  FileText,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { Language } from '../core/types';
import type { CommsProviderStatus } from '../core/commsHub';
import { EmailInboxComposePanel, WhatsappHubPanel } from './CommsHubPanels';
import {
  applyTemplateUsageIncrement,
  buildCannedTemplateExportBundle,
  buildDefaultTemplatePreviewValues,
  CANNED_TEMPLATE_CATEGORY_COLORS,
  CANNED_TEMPLATE_CATEGORY_LABELS,
  CANNED_TEMPLATE_COLOR_LABELS,
  CANNED_TEMPLATE_COLOR_OPTIONS,
  CannedEmailTemplate,
  CannedTemplateCategory,
  CannedTemplateColor,
  computeCannedTemplateStats,
  extractTemplateVariables,
  filterAndSortCannedTemplates,
  formatRelativeUsageTime,
  interpolateTemplateText,
  MailBridgeProvider,
  MAX_CANNED_TEMPLATES,
  MAX_TEMPLATE_TAGS,
  normalizeTemplateTags,
  parseAndValidateCannedTemplateImportJson,
  PREBUILT_EMAIL_TEMPLATES,
  renderTemplatePreviewSegments,
  resolveTemplateColor,
  sanitizePlainSignatureText,
  sanitizeSignatureHtml,
  selectMissingBuiltInEmailTemplates,
  TemplateSortKey,
  TemplateUsageAction,
} from '../core/mailBridge';
import {
  countMergeTagResolution,
  DYNAMIC_MERGE_TAGS,
  FEATURED_MERGE_TAGS,
  insertMergeTagAtCursor,
  resolveMergeTags,
} from '../core/mergeTags';
import { HighlightedMergePreview } from './HighlightedMergePreview';
import { buildQuickReplyContent, sanitizePlainText } from '../core/offlineAuth';
import { enqueueMutation, updateMutationStatus } from '../lib/offlineAuthCache';
import {
  ErpBootstrapPayload,
  MailBridgeMePayload,
  storageService,
} from '../services/storageService';

interface MailBridgeViewProps {
  language: Language;
  data?: ErpBootstrapPayload;
  onBootstrapUpdated: (next: ErpBootstrapPayload) => void;
}

const PROVIDER_META: Record<
  MailBridgeProvider,
  { title: string; subtitle: string; authTag: string; badge: string }
> = {
  microsoft_graph: {
    title: 'Microsoft Graph OAuth 2.0',
    subtitle: 'Scoped Entra identity token — no raw password required.',
    authTag: 'OAuth 2.0',
    badge: 'M',
  },
  apple_signin: {
    title: 'Apple Sign-In',
    subtitle: 'Passwordless federated identity & private relay verification.',
    authTag: 'Federated OAuth',
    badge: 'A',
  },
  server_relay: {
    title: 'Server-Side Relay Bridge',
    subtitle: 'Network-secret SMTP/IMAP relay with HMAC-signed webhooks.',
    authTag: 'HMAC Relay',
    badge: 'R',
  },
};

const TEMPLATE_COLOR_STYLES: Record<
  CannedTemplateColor,
  {
    dot: string;
    cardAccent: string;
    activeChip: string;
    badge: string;
    ring: string;
  }
> = {
  indigo: {
    dot: 'bg-indigo-500',
    cardAccent: 'border-l-indigo-500',
    activeChip: 'border-indigo-500 bg-indigo-500 text-white',
    badge: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    ring: 'ring-indigo-500/40',
  },
  emerald: {
    dot: 'bg-emerald-500',
    cardAccent: 'border-l-emerald-500',
    activeChip: 'border-emerald-500 bg-emerald-500 text-white',
    badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    ring: 'ring-emerald-500/40',
  },
  amber: {
    dot: 'bg-amber-500',
    cardAccent: 'border-l-amber-500',
    activeChip: 'border-amber-500 bg-amber-500 text-white',
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    ring: 'ring-amber-500/40',
  },
  rose: {
    dot: 'bg-rose-500',
    cardAccent: 'border-l-rose-500',
    activeChip: 'border-rose-500 bg-rose-500 text-white',
    badge: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    ring: 'ring-rose-500/40',
  },
  sky: {
    dot: 'bg-sky-500',
    cardAccent: 'border-l-sky-500',
    activeChip: 'border-sky-500 bg-sky-500 text-white',
    badge: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    ring: 'ring-sky-500/40',
  },
  violet: {
    dot: 'bg-violet-500',
    cardAccent: 'border-l-violet-500',
    activeChip: 'border-violet-500 bg-violet-500 text-white',
    badge: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    ring: 'ring-violet-500/40',
  },
  slate: {
    dot: 'bg-slate-500',
    cardAccent: 'border-l-slate-500',
    activeChip: 'border-slate-600 bg-slate-600 text-white',
    badge: 'border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300',
    ring: 'ring-slate-500/40',
  },
};

const QUICK_TAG_SUGGESTIONS = ['rfq', 'urgent', 'follow-up', 'vip', 'dispatch', 'export'];

export const MailBridgeView: React.FC<MailBridgeViewProps> = ({
  language,
  data,
  onBootstrapUpdated,
}) => {
  const [hubTab, setHubTab] = useState<'mail' | 'whatsapp' | 'setup'>('mail');
  const [commsStatus, setCommsStatus] = useState<CommsProviderStatus | null>(null);
  const [payload, setPayload] = useState<MailBridgeMePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Onboarding form state — STRICTLY ZERO password fields
  const [officialEmail, setOfficialEmail] = useState('');
  const [provider, setProvider] = useState<MailBridgeProvider>('microsoft_graph');
  const [signatureMode, setSignatureMode] = useState<'text' | 'html'>('text');
  const [signatureText, setSignatureText] = useState('');
  const [signatureHtml, setSignatureHtml] = useState('');

  // Reusable Canned Email Response Templates state
  const [templates, setTemplates] = useState<CannedEmailTemplate[]>([]);
  const [templateFilter, setTemplateFilter] = useState<'all' | CannedTemplateCategory>('all');
  const [templateColorFilter, setTemplateColorFilter] = useState<'all' | CannedTemplateColor>('all');
  const [templateTagFilter, setTemplateTagFilter] = useState<string>('all');
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateSort, setTemplateSort] = useState<TemplateSortKey>('recent');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<CannedTemplateCategory>('sales_rfq');
  const [tplColor, setTplColor] = useState<CannedTemplateColor>('indigo');
  const [tplTags, setTplTags] = useState<string[]>([]);
  const [tplTagInput, setTplTagInput] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplSaving, setTplSaving] = useState(false);
  const [copiedTplId, setCopiedTplId] = useState<string | null>(null);

  // Active Quick-Reply Compose View state
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeIncludeSig, setComposeIncludeSig] = useState(true);
  const [composeSourceName, setComposeSourceName] = useState<string | null>(null);
  const [composeSubmitting, setComposeSubmitting] = useState(false);
  const composeCardRef = useRef<HTMLDivElement | null>(null);

  // Rich Live Template Preview Modal state
  const [previewTemplate, setPreviewTemplate] = useState<CannedEmailTemplate | null>(null);
  const [previewVars, setPreviewVars] = useState<Record<string, string>>({});
  const [previewHighlightVars, setPreviewHighlightVars] = useState(true);
  const [previewIncludeSig, setPreviewIncludeSig] = useState(true);
  const [previewCopied, setPreviewCopied] = useState(false);

  // JSON Export / Import Modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importRawJson, setImportRawJson] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);
  const [loadingPrebuiltId, setLoadingPrebuiltId] = useState<string | null>(null);
  const [presetGroupFilter, setPresetGroupFilter] = useState<'all' | 'quote' | 'follow_up'>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [presetMergeValues, setPresetMergeValues] = useState<Record<string, string>>({});
  const [showPresetCards, setShowPresetCards] = useState(true);
  const [showMorePresetTags, setShowMorePresetTags] = useState(false);
  const [insertedPresetId, setInsertedPresetId] = useState<string | null>(null);
  const [composePulseKey, setComposePulseKey] = useState(0);
  const [activeComposeField, setActiveComposeField] = useState<'subject' | 'body'>('body');
  const composeSubjectRef = useRef<HTMLInputElement | null>(null);
  const composeBodyRef = useRef<HTMLTextAreaElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!previewTemplate && !importModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewTemplate(null);
        setImportModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewTemplate, importModalOpen]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, tplRes, commsRes] = await Promise.all([
        storageService.fetchMailBridgeMe(),
        storageService.fetchMailBridgeTemplates().catch(() => ({ templates: [] as CannedEmailTemplate[] })),
        storageService.fetchCommsStatus().catch(() => null),
      ]);
      setPayload(res);
      setTemplates(tplRes.templates || []);
      if (commsRes) setCommsStatus(commsRes);
      if (res.account) {
        setOfficialEmail(res.account.officialEmail);
        setProvider(res.account.provider);
        setSignatureMode(res.account.signatureMode);
        setSignatureText(res.account.signatureText);
        setSignatureHtml(res.account.signatureHtml);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Zero-Trust Mail Bridge.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const missingPrebuiltTemplates = useMemo(
    () => selectMissingBuiltInEmailTemplates(templates),
    [templates],
  );

  const filteredPresetOptions = useMemo(() => {
    const combined = [
      ...PREBUILT_EMAIL_TEMPLATES.map((t) => ({ ...t, isPresetBuiltIn: true })),
      ...templates.map((t) => ({ ...t, isPresetBuiltIn: false })),
    ];
    if (presetGroupFilter === 'all') return combined;
    return combined.filter((t) => {
      const tags = (t.tags || []).map((x) => x.toLowerCase());
      const haystack = `${t.name} ${t.subject} ${tags.join(' ')}`.toLowerCase();
      if (presetGroupFilter === 'quote') {
        return tags.includes('quote') || tags.includes('rfq') || haystack.includes('quot');
      }
      return tags.includes('follow-up') || haystack.includes('follow') || haystack.includes('survey') || haystack.includes('check-in');
    });
  }, [presetGroupFilter, templates]);

  const handleLoadPrebuiltEmailTemplates = async (templateId?: string) => {
    setLoadingPrebuiltId(templateId || 'all');
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.loadPrebuiltMailBridgeTemplates(templateId);
      setTemplates(res.templates || []);
      setNotice(
        res.addedCount > 0
          ? `Added ${res.addedCount} pre-built quote/follow-up email template${res.addedCount === 1 ? '' : 's'} to your saved library.`
          : 'All selected pre-built templates are already in your saved library.',
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to load pre-built email templates.');
    } finally {
      setLoadingPrebuiltId(null);
    }
  };

  const resetTemplateForm = () => {
    setEditingTemplateId(null);
    setTplName('');
    setTplCategory('sales_rfq');
    setTplColor('indigo');
    setTplTags([]);
    setTplTagInput('');
    setTplSubject('');
    setTplBody('');
  };

  const handleAddDraftTags = (rawValue: string) => {
    const merged = normalizeTemplateTags([...tplTags, ...rawValue.split(',')]);
    setTplTags(merged);
    setTplTagInput('');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplSaving(true);
    setError(null);
    setNotice(null);
    const finalTags = tplTagInput.trim()
      ? normalizeTemplateTags([...tplTags, ...tplTagInput.split(',')])
      : tplTags;
    try {
      const saved = await storageService.saveMailBridgeTemplate({
        id: editingTemplateId || undefined,
        name: tplName.trim(),
        category: tplCategory,
        color: tplColor,
        tags: finalTags,
        subject: tplSubject.trim(),
        body: tplBody.trim(),
      });
      setTemplates((prev) => {
        const exists = prev.some((t) => t.id === saved.template.id);
        return exists
          ? prev.map((t) => (t.id === saved.template.id ? saved.template : t))
          : [saved.template, ...prev];
      });
      setNotice(editingTemplateId ? 'Canned template updated.' : 'Reusable canned template saved.');
      resetTemplateForm();
    } catch (err: any) {
      setError(err?.message || 'Unable to save canned email template.');
    } finally {
      setTplSaving(false);
    }
  };

  const handleEditTemplate = (tpl: CannedEmailTemplate) => {
    setEditingTemplateId(tpl.id);
    setTplName(tpl.name);
    setTplCategory(tpl.category);
    setTplColor(resolveTemplateColor(tpl));
    setTplTags(normalizeTemplateTags(tpl.tags));
    setTplTagInput('');
    setTplSubject(tpl.subject);
    setTplBody(tpl.body);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setBusyId(`del-tpl-${tplId}`);
    setError(null);
    setNotice(null);
    try {
      await storageService.deleteMailBridgeTemplate(tplId);
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
      if (editingTemplateId === tplId) resetTemplateForm();
      setNotice('Canned template deleted.');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete canned email template.');
    } finally {
      setBusyId(null);
    }
  };

  const trackTemplateUse = useCallback((tplId: string, action: TemplateUsageAction) => {
    const nowIso = new Date().toISOString();
    setTemplates((prev) =>
      prev.map((t) => (t.id === tplId ? applyTemplateUsageIncrement(t, action, nowIso) : t)),
    );
    storageService
      .recordMailBridgeTemplateUse(tplId, action)
      .then((res) => {
        setTemplates((prev) =>
          prev.map((t) => (t.id === res.template.id ? res.template : t)),
        );
      })
      .catch(() => {
        // Optimistic count remains visible for this session if offline
      });
  }, []);

  const handleCopyTemplate = (tpl: CannedEmailTemplate) => {
    const content = `Subject: ${tpl.subject}\n\n${tpl.body}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(content).then(() => {
        setCopiedTplId(tpl.id);
        trackTemplateUse(tpl.id, 'copy');
        setTimeout(() => setCopiedTplId(null), 1800);
      }).catch(() => {});
    }
  };

  const templateStats = useMemo(() => computeCannedTemplateStats(templates), [templates]);

  const filteredTemplates = useMemo(
    () =>
      filterAndSortCannedTemplates(templates, {
        category: templateFilter,
        color: templateColorFilter,
        tag: templateTagFilter,
        query: templateSearch,
        sortBy: templateSort,
      }),
    [templates, templateFilter, templateColorFilter, templateTagFilter, templateSearch, templateSort],
  );

  const availableTemplateTags = useMemo(
    () =>
      Object.entries(templateStats.tagCounts || {}).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      ),
    [templateStats.tagCounts],
  );

  const hasTemplateFilters =
    templateFilter !== 'all' ||
    templateColorFilter !== 'all' ||
    templateTagFilter !== 'all' ||
    templateSearch.trim().length > 0;

  const importPreview = useMemo(() => {
    if (!importRawJson.trim()) return null;
    return parseAndValidateCannedTemplateImportJson(importRawJson);
  }, [importRawJson]);

  const handleExportTemplatesJson = () => {
    if (templates.length === 0) return;
    const bundle = buildCannedTemplateExportBundle(templates);
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const datePart = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `minmax-mail-templates-${datePart}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${templates.length} canned template${templates.length === 1 ? '' : 's'} to JSON.`);
  };

  const handleImportFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512_000) {
      setError('Selected JSON file exceeds the 512 KB limit.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImportRawJson(String(reader.result || ''));
      setError(null);
    };
    reader.onerror = () => setError('Unable to read the selected JSON file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImportTemplates = async () => {
    if (!importPreview || !importPreview.ok) return;
    setImporting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.importMailBridgeTemplates({
        rawJson: importRawJson,
        mode: importMode,
      });
      setTemplates(res.templates);
      setImportModalOpen(false);
      setImportRawJson('');
      setNotice(
        `JSON import complete (${res.mode}): ${res.importedCount} added, ${res.updatedCount} updated${
          res.skippedCount > 0 ? `, ${res.skippedCount} skipped (limit)` : ''
        }.`,
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to import canned email templates.');
    } finally {
      setImporting(false);
    }
  };

  const detectedDraftVars = extractTemplateVariables(`${tplSubject}\n${tplBody}`);

  const handleSaveBridge = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.setupMailBridge({
        officialEmail: officialEmail.trim(),
        provider,
        signatureMode,
        signatureText,
        signatureHtml,
      });
      setPayload((prev) =>
        prev
          ? { ...prev, account: res.account }
          : { account: res.account, draftTasks: [], canAdminTokens: false }
      );
      setNotice(
        `Bridge connected cleanly (${res.issuedTokenFingerprint}). ${res.bridgeNote}`
      );
    } catch (err: any) {
      setError(err?.message || 'Could not save mail bridge configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeMine = async () => {
    setBusyId('revoke-me');
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.revokeMyMailBridgeToken('Self-revoked by staff owner');
      setPayload((prev) => (prev ? { ...prev, account: res.account } : prev));
      setNotice('Your mail bridge token has been revoked immediately.');
    } catch (err: any) {
      setError(err?.message || 'Unable to revoke token.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDraft = async (draftId: string) => {
    setBusyId(`confirm-${draftId}`);
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.confirmMailBridgeDraft(draftId);
      onBootstrapUpdated(res.bootstrap);
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              draftTasks: prev.draftTasks.map((d) => (d.id === draftId ? res.draft : d)),
            }
          : prev
      );
      setNotice(
        `Confirmed draft as official ERP task ${res.request.requestNumber} and routed to the approval workflow.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to confirm draft task.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissDraft = async (draftId: string) => {
    setBusyId(`dismiss-${draftId}`);
    setError(null);
    setNotice(null);
    try {
      const res = await storageService.dismissMailBridgeDraft(draftId);
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              draftTasks: prev.draftTasks.map((d) => (d.id === draftId ? res.draft : d)),
            }
          : prev
      );
      setNotice('Draft suggestion dismissed.');
    } catch (err: any) {
      setError(err?.message || 'Unable to dismiss draft.');
    } finally {
      setBusyId(null);
    }
  };

  // Safe preview strips tags/scripts so untrusted HTML never executes in the DOM
  const safeSignaturePreviewLines =
    signatureMode === 'html'
      ? sanitizeSignatureHtml(signatureHtml)
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(?:p|div|li|tr)>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .trim()
      : sanitizePlainSignatureText(signatureText);

  const handleOpenTemplatePreview = (tpl: CannedEmailTemplate) => {
    const vars = Array.from(
      new Set([
        ...tpl.variables,
        ...extractTemplateVariables(`${tpl.subject}\n${tpl.body}`),
      ]),
    );
    const defaults = buildDefaultTemplatePreviewValues(vars);
    const merged: Record<string, string> = { ...defaults };
    for (const v of vars) {
      const userVal = presetMergeValues[v]?.trim();
      if (userVal) {
        merged[v] = userVal;
      } else if (v === 'client_company' && presetMergeValues.client_name?.trim()) {
        merged[v] = presetMergeValues.client_name.trim();
      } else if (v === 'amount' && presetMergeValues.quote_amount?.trim()) {
        merged[v] = presetMergeValues.quote_amount.trim();
      }
    }
    setPreviewVars(merged);
    setPreviewIncludeSig(composeIncludeSig);
    setPreviewCopied(false);
    setPreviewTemplate(tpl);
  };

  const handleInsertResolvedPreview = () => {
    if (!previewTemplate) return;
    const resolvedSubject = interpolateTemplateText(previewTemplate.subject, previewVars);
    const resolvedBody = interpolateTemplateText(previewTemplate.body, previewVars);
    const built = buildQuickReplyContent({
      templateSubject: resolvedSubject,
      templateBody: resolvedBody,
      includeSignature: previewIncludeSig,
      signatureText: safeSignaturePreviewLines,
    });
    setComposeSubject(built.subject);
    setComposeBody(built.body);
    setComposeIncludeSig(previewIncludeSig);
    setComposeSourceName(previewTemplate.name);
    trackTemplateUse(previewTemplate.id, 'preview_insert');
    setNotice(`Inserted formatted "${previewTemplate.name}" into active compose view.`);
    setPreviewTemplate(null);
    setTimeout(() => {
      composeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  const handleCopyResolvedPreview = async () => {
    if (!previewTemplate) return;
    const resolvedSubject = interpolateTemplateText(previewTemplate.subject, previewVars);
    const resolvedBody = interpolateTemplateText(previewTemplate.body, previewVars);
    const built = buildQuickReplyContent({
      templateSubject: resolvedSubject,
      templateBody: resolvedBody,
      includeSignature: previewIncludeSig,
      signatureText: safeSignaturePreviewLines,
    });
    const text = `Subject: ${built.subject}\n\n${built.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setPreviewCopied(true);
      trackTemplateUse(previewTemplate.id, 'copy');
      setTimeout(() => setPreviewCopied(false), 1800);
    } catch {
      setError('Clipboard copy unavailable in this browser context.');
    }
  };

  const handleQuickReplyInsert = (tpl: CannedEmailTemplate, applyMergeTags = false) => {
    const rawSubject = applyMergeTags
      ? resolveMergeTags(tpl.subject, presetMergeValues)
      : tpl.subject;
    const rawBody = applyMergeTags
      ? resolveMergeTags(tpl.body, presetMergeValues)
      : tpl.body;
    const built = buildQuickReplyContent({
      templateSubject: rawSubject,
      templateBody: rawBody,
      includeSignature: composeIncludeSig,
      signatureText: safeSignaturePreviewLines,
    });
    setComposeSubject(built.subject);
    setComposeBody(built.body);
    setComposeSourceName(tpl.name);
    setSelectedPresetId(tpl.id);
    setInsertedPresetId(tpl.id);
    setComposePulseKey((k) => k + 1);
    window.setTimeout(() => {
      setInsertedPresetId((prev) => (prev === tpl.id ? null : prev));
    }, 1200);
    trackTemplateUse(tpl.id, 'quick_reply');
    setNotice(
      applyMergeTags
        ? `Inserted "${tpl.name}" with dynamic merge tags into active compose view.`
        : `Inserted "${tpl.name}" into active compose view.`,
    );
    setTimeout(() => {
      composeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  const handleInsertTagIntoCompose = (token: string) => {
    if (activeComposeField === 'subject') {
      const el = composeSubjectRef.current;
      const { nextText, nextCursor } = insertMergeTagAtCursor(
        composeSubject,
        token,
        el?.selectionStart,
        el?.selectionEnd,
      );
      setComposeSubject(nextText);
      requestAnimationFrame(() => {
        if (composeSubjectRef.current) {
          composeSubjectRef.current.focus();
          composeSubjectRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      });
      return;
    }
    const el = composeBodyRef.current;
    const { nextText, nextCursor } = insertMergeTagAtCursor(
      composeBody,
      token,
      el?.selectionStart,
      el?.selectionEnd,
    );
    setComposeBody(nextText);
    requestAnimationFrame(() => {
      if (composeBodyRef.current) {
        composeBodyRef.current.focus();
        composeBodyRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const filledPresetTagCount = useMemo(
    () => Object.values(presetMergeValues).filter((v) => v && v.trim().length > 0).length,
    [presetMergeValues],
  );

  const extraPresetTags = useMemo(
    () =>
      DYNAMIC_MERGE_TAGS.filter((t) =>
        ['quote_no', 'quote_amount', 'lead_time', 'site_location', 'sender_name', 'dispatch_date'].includes(t.key),
      ),
    [],
  );

  const composeTagChips = useMemo(
    () =>
      DYNAMIC_MERGE_TAGS.filter((t) =>
        ['client_name', 'project_no', 'rack_capacity', 'quote_no', 'quote_amount', 'lead_time', 'site_location'].includes(t.key),
      ),
    [],
  );

  const handleQueueComposeDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const to = sanitizePlainText(composeTo, 180);
    const subject = sanitizePlainText(composeSubject, 200);
    const body = sanitizePlainText(composeBody, 3800);
    if (!subject || !body) {
      setError('Enter both a subject and message body before queuing a reply draft.');
      return;
    }
    setComposeSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const mutation = await enqueueMutation({
        kind: 'mail_draft',
        label: `Reply Draft: ${subject}`,
        payload: {
          to,
          subject,
          body,
          fromEmail: officialEmail || payload?.account?.officialEmail || '',
          templateName: composeSourceName || undefined,
        },
      });
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const lockedRun = await storageService.runWithOfflineReplayMutex(async () => {
          const res = await storageService.replayOfflineMutation(mutation);
          await updateMutationStatus(mutation.client_event_id, res.status, res.error);
          return res;
        });
        if (!lockedRun.ran) {
          setNotice(`Saved Offline (Pending Sync) — "${subject}" will sync with the active replay batch.`);
        } else if (lockedRun.value?.status === 'SYNCED') {
          setNotice(`Reply draft "${subject}" logged securely to the Mail Bridge audit trail.`);
        } else {
          setNotice(`Saved Offline (Pending Sync) — "${subject}" will sync automatically on reconnect.`);
        }
      } else {
        setNotice(`Saved Offline (Pending Sync) — "${subject}" queued for auto-sync.`);
      }
      setComposeTo('');
      setComposeSubject('');
      setComposeBody('');
      setComposeSourceName(null);
    } catch (err) {
      setError((err as Error).message || 'Could not queue reply draft.');
    } finally {
      setComposeSubmitting(false);
    }
  };

  const pendingDrafts = (payload?.draftTasks || []).filter(
    (d) => d.status === 'draft_pending_confirmation'
  );
  const processedDrafts = (payload?.draftTasks || []).filter(
    (d) => d.status !== 'draft_pending_confirmation'
  );

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bento Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Zero-Trust Passwordless Bridge · Strict Owner RBAC</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {language === 'bn'
              ? 'মেইল ও হোয়াটসঅ্যাপ কমিউনিকেশন হাব'
              : 'Mail & WhatsApp Communications Hub'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Send and receive personal or department shared emails, message clients on WhatsApp, and manage passwordless mailbox setup from one workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {payload?.account && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                payload.account.status === 'active'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {payload.account.status === 'active' ? 'Token Active' : 'Token Revoked'}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-canvas)] text-[var(--text-secondary)]"
            aria-label="Refresh Mail and WhatsApp Hub"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary Hub Tabs */}
      <div
        role="tablist"
        aria-label="Communications Hub Sections"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'mail'}
          onClick={() => setHubTab('mail')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
            hubTab === 'mail'
              ? 'bg-[var(--brand-interactive)] text-white shadow-sm'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Mail className="w-4 h-4" aria-hidden="true" />
          {language === 'bn' ? 'ইমেইল ইনবক্স ও সেন্ড' : 'Send & Inbox'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'whatsapp'}
          onClick={() => setHubTab('whatsapp')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
            hubTab === 'whatsapp'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
          }`}
        >
          <MessageCircle className="w-4 h-4" aria-hidden="true" />
          {language === 'bn' ? 'হোয়াটসঅ্যাপ হাব' : 'WhatsApp'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'setup'}
          onClick={() => setHubTab('setup')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
            hubTab === 'setup'
              ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
          }`}
        >
          <KeyRound className="w-4 h-4" aria-hidden="true" />
          {language === 'bn' ? 'সেটআপ, টেমপ্লেট ও টোকেন' : 'Setup & Templates'}
        </button>
      </div>

      {hubTab === 'mail' && (
        <EmailInboxComposePanel
          language={language}
          viewer={data?.viewer || null}
          status={commsStatus}
          templates={templates}
          employees={data?.employees || []}
          leads={data?.leads || []}
          onRefreshStatus={() => void loadData()}
        />
      )}

      {hubTab === 'whatsapp' && (
        <WhatsappHubPanel
          language={language}
          viewer={data?.viewer || null}
          status={commsStatus}
          employees={data?.employees || []}
          leads={data?.leads || []}
          onRefreshStatus={() => void loadData()}
        />
      )}

      {hubTab === 'setup' && (
      <>
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Passwordless Guarantee Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Zero Raw Passwords</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Never collected in UI state, browser storage, or backend records.
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Revocable Token Vault</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Only SHA-256 hashes &amp; masked fingerprints stored server-side.
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-violet-500 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">Draft-Only AI Triage</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              HMAC-verified webhooks suggest drafts; humans confirm ERP tasks.
            </div>
          </div>
        </div>
      </div>

      {/* Onboarding & Signature Preferences + Token Status */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={handleSaveBridge}
          className="lg:col-span-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Mail className="w-5 h-5 text-[var(--brand-interactive)]" />
              Official Mailbox &amp; Signature Setup
            </h2>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              Passwordless
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Official Corporate Email ID
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
              placeholder="name@minmaxrack.com"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Authentication Bridge
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(Object.keys(PROVIDER_META) as MailBridgeProvider[]).map((key) => {
                const meta = PROVIDER_META[key];
                const selected = provider === key;
                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`mail-provider-${key}`}
                    onClick={() => setProvider(key)}
                    className={`text-left rounded-2xl border p-3.5 transition flex items-start gap-3 ${
                      selected
                        ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/10'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-canvas)]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center text-xs font-bold ${
                        selected
                          ? 'bg-[var(--brand-interactive)] text-white'
                          : 'bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      {meta.badge}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--brand-interactive)]">
                        {meta.authTag}
                      </div>
                      <div className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
                        {meta.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        {meta.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Outgoing Email Signature Preference
              </label>
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSignatureMode('text')}
                  className={`px-3 py-1 rounded-lg font-semibold ${
                    signatureMode === 'text'
                      ? 'bg-[var(--brand-interactive)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Plain Text
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureMode('html')}
                  className={`px-3 py-1 rounded-lg font-semibold ${
                    signatureMode === 'html'
                      ? 'bg-[var(--brand-interactive)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Sanitized HTML
                </button>
              </div>
            </div>

            {signatureMode === 'text' ? (
              <textarea
                rows={4}
                value={signatureText}
                onChange={(e) => setSignatureText(e.target.value)}
                placeholder={'Best regards,\nYour Name · Department\nMinMax Rack Industry Ltd.'}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              />
            ) : (
              <textarea
                rows={4}
                value={signatureHtml}
                onChange={(e) => setSignatureHtml(e.target.value)}
                placeholder={'<p><strong>Your Name</strong><br/>MinMax Rack Industry Ltd.</p>'}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)]"
              />
            )}

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Safe Text-Only Preview (Scripts &amp; Event Handlers Stripped)
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] min-h-[2.5rem]">
                {safeSignaturePreviewLines || 'No signature entered yet.'}
              </pre>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--brand-interactive)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            {saving ? 'Binding Token…' : 'Save & Issue Revocable Bridge Token'}
          </button>
        </form>

        {/* Personal Vault Status */}
        <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Your Private Mailbox Vault
          </h2>
          {!payload?.account ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-sm text-[var(--text-secondary)]">
              Not connected yet. Save your official email ID and signature preferences to issue a revocable passwordless bridge token.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Official Email</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {payload.account.officialEmail}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Provider</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {PROVIDER_META[payload.account.provider].title}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Token Fingerprint</span>
                  <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                    {payload.account.tokenFingerprint}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Status</span>
                  <span
                    className={`font-bold uppercase ${
                      payload.account.status === 'active'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {payload.account.status}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Granted App Scopes
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {payload.account.tokenScopes.map((scope) => (
                    <span
                      key={scope}
                      className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[11px] font-mono text-[var(--text-primary)]"
                    >
                      {scope}
                    </span>
                  ))}
                </div>
              </div>

              {payload.account.status === 'active' && (
                <button
                  type="button"
                  disabled={busyId === 'revoke-me'}
                  onClick={() => void handleRevokeMine()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/20 disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {busyId === 'revoke-me' ? 'Revoking…' : 'Revoke My Bridge Token Immediately'}
                </button>
              )}

              {payload.canAdminTokens && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Admin Tip: Manage organization-wide masked token status and emergency revocations inside Command Monitor.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Draft-Only AI Task Triage Queue */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-violet-500" />
              Incoming Email AI Task Triage (Drafts Requiring Confirmation)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Incoming emails verified by HMAC-SHA256 webhook appear here strictly as private drafts. Nothing becomes an official ERP task until you confirm.
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            {pendingDrafts.length} Pending Confirmation
          </span>
        </div>

        {pendingDrafts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-secondary)]">
            No pending draft tasks extracted from your private mailbox webhook yet.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingDrafts.map((draft) => (
              <div
                key={draft.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {draft.suggestedTitle}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
                      {draft.suggestedPriority}
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      Confidence: {draft.confidenceLabel}
                    </span>
                    {draft.suggestedDeadline && (
                      <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                        Due {draft.suggestedDeadline}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{draft.suggestedDescription}</p>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    From: {draft.senderEmail} · Subject: {draft.subject}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === `confirm-${draft.id}`}
                    onClick={() => void handleConfirmDraft(draft.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirm as ERP Task
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `dismiss-${draft.id}`}
                    onClick={() => void handleDismissDraft(draft.id)}
                    className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--surface-canvas)] disabled:opacity-60"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {processedDrafts.length > 0 && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Recent Decisions ({processedDrafts.length})
            </div>
            <div className="space-y-1.5">
              {processedDrafts.slice(0, 5).map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] py-1"
                >
                  <span className="truncate text-[var(--text-primary)]">{d.suggestedTitle}</span>
                  <span className="uppercase font-semibold text-[10px]">{d.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Reusable Canned Email Response Templates */}
      <div
        data-testid="canned-templates-section"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[var(--brand-interactive)]" />
              {language === 'bn'
                ? 'পুনরায় ব্যবহারযোগ্য ইমেইল রেসপন্স টেমপ্লেট'
                : 'Reusable Canned Email Response Templates'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Create private, reusable reply templates with placeholders like{' '}
              <code className="font-mono">{'{{client_name}}'}</code> or{' '}
              <code className="font-mono">{'{{quote_no}}'}</code>. Strictly scoped to your mailbox owner profile.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums mr-1">
              {templates.length} / {MAX_CANNED_TEMPLATES} Saved
            </span>
            <button
              type="button"
              data-testid="export-templates-json-btn"
              disabled={templates.length === 0}
              onClick={handleExportTemplatesJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)] hover:bg-[var(--surface-card)] transition disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              data-testid="import-templates-json-btn"
              onClick={() => {
                setError(null);
                setImportModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--brand-interactive)]/40 bg-[var(--brand-interactive)]/10 text-xs font-semibold text-[var(--brand-interactive)] hover:bg-[var(--brand-interactive)]/20 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import JSON</span>
            </button>
          </div>
        </div>

        {/* Pre-Built Professional Outbound Quote & Client Follow-Up Library */}
        <div
          data-testid="prebuilt-email-templates-section"
          className="rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.04] p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? 'প্রি-বিল্ট প্রফেশনাল কোট ও ক্লায়েন্ট ফলো-আপ টেমপ্লেট'
                    : 'Pre-Built Outbound Quote & Client Follow-Up Templates'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Ready-to-use templates for formal rack quotations, follow-ups, revisions, site surveys, and post-delivery care.
              </p>
            </div>
            <button
              type="button"
              data-testid="load-all-prebuilt-email-btn"
              disabled={loadingPrebuiltId !== null || missingPrebuiltTemplates.length === 0}
              onClick={() => void handleLoadPrebuiltEmailTemplates()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {loadingPrebuiltId === 'all'
                  ? 'Loading...'
                  : missingPrebuiltTemplates.length === 0
                  ? 'All Added to Vault'
                  : `Add All (${missingPrebuiltTemplates.length})`}
              </span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PREBUILT_EMAIL_TEMPLATES.map((tpl) => {
              const alreadySaved = templates.some(
                (t) => t.name.trim().toLowerCase() === tpl.name.trim().toLowerCase(),
              );
              return (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{tpl.name}</div>
                    <div className="text-[10px] font-mono text-[var(--text-secondary)] truncate">
                      {tpl.subject}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleQuickReplyInsert(tpl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)] cursor-pointer"
                    >
                      <CornerUpLeft className="w-3 h-3" aria-hidden="true" />
                      <span>Use</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenTemplatePreview(tpl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      disabled={alreadySaved || loadingPrebuiltId !== null}
                      onClick={() => void handleLoadPrebuiltEmailTemplates(tpl.id)}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-50 cursor-pointer"
                    >
                      {alreadySaved ? 'Saved' : loadingPrebuiltId === tpl.id ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSaveTemplate}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[var(--brand-interactive)]" />
              <span>{editingTemplateId ? 'Edit Template' : 'Add Canned Template'}</span>
            </div>
            {editingTemplateId && (
              <button
                type="button"
                onClick={resetTemplateForm}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template name (e.g. RFQ Acknowledgement)"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <select
              aria-label="Template category"
              value={tplCategory}
              onChange={(e) => {
                const nextCat = e.target.value as CannedTemplateCategory;
                setTplCategory(nextCat);
                if (!editingTemplateId) {
                  setTplColor(CANNED_TEMPLATE_CATEGORY_COLORS[nextCat]);
                }
              }}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {(Object.keys(CANNED_TEMPLATE_CATEGORY_LABELS) as CannedTemplateCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CANNED_TEMPLATE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              minLength={2}
              maxLength={160}
              value={tplSubject}
              onChange={(e) => setTplSubject(e.target.value)}
              placeholder="Subject (e.g. Re: Quotation {{quote_no}})"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <textarea
            rows={4}
            required
            minLength={5}
            maxLength={4000}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            placeholder={'Dear {{client_name}},\n\nThank you for contacting MinMax Rack Industry Ltd. We received your inquiry for {{project_name}} and will share our engineering quotation by {{deadline}}.'}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
          />

          {/* Color-Coded Badge & Custom Tags Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
            <div className="lg:col-span-5 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Color-Coded Category Accent
              </div>
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Template color accent">
                {CANNED_TEMPLATE_COLOR_OPTIONS.map((colorKey) => {
                  const st = TEMPLATE_COLOR_STYLES[colorKey];
                  const selected = tplColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`Color ${CANNED_TEMPLATE_COLOR_LABELS[colorKey]}`}
                      data-testid={`tpl-color-${colorKey}`}
                      onClick={() => setTplColor(colorKey)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                        selected
                          ? `${st.badge} ring-2 ${st.ring} font-semibold`
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} aria-hidden="true" />
                      <span>{CANNED_TEMPLATE_COLOR_LABELS[colorKey]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <Tag className="w-3 h-3" aria-hidden="true" />
                  <span>Custom Tags ({tplTags.length} / {MAX_TEMPLATE_TAGS})</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {QUICK_TAG_SUGGESTIONS.filter((s) => !tplTags.includes(s)).slice(0, 4).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => handleAddDraftTags(sug)}
                      className="text-[10px] font-mono text-[var(--brand-interactive)] hover:underline cursor-pointer"
                    >
                      +{sug}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  data-testid="tpl-tag-input"
                  value={tplTagInput}
                  onChange={(e) => setTplTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      if (tplTagInput.trim()) handleAddDraftTags(tplTagInput);
                    }
                  }}
                  placeholder="Type tag & press Enter (e.g. cold-chain, urgent)"
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (tplTagInput.trim()) handleAddDraftTags(tplTagInput);
                  }}
                  disabled={!tplTagInput.trim() || tplTags.length >= MAX_TEMPLATE_TAGS}
                  className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)] disabled:opacity-50 cursor-pointer"
                >
                  Add
                </button>
              </div>
              {tplTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {tplTags.map((tag) => (
                    <span
                      key={tag}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-mono ${TEMPLATE_COLOR_STYLES[tplColor].badge}`}
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => setTplTags((prev) => prev.filter((t) => t !== tag))}
                        className="hover:opacity-75 cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <span>Placeholders:</span>
              {detectedDraftVars.length === 0 ? (
                <span className="italic">None detected (use {'{{variable}}'})</span>
              ) : (
                detectedDraftVars.map((v) => (
                  <span
                    key={v}
                    className="px-2 py-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[10px] text-[var(--brand-interactive)]"
                  >
                    {`{{${v}}}`}
                  </span>
                ))
              )}
            </div>
            <button
              type="submit"
              disabled={tplSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {tplSaving
                ? 'Saving…'
                : editingTemplateId
                ? 'Update Template'
                : 'Save Template'}
            </button>
          </div>
        </form>

        {/* Template Usage Statistics Summary Strip */}
        <div
          data-testid="template-usage-summary"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Total Insertions
              </div>
              <div className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                {templateStats.totalInsertions}
              </div>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-interactive)]/10 text-[var(--brand-interactive)] flex items-center justify-center shrink-0">
              <CornerUpLeft className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Most Used Template
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] truncate mt-1">
                {templateStats.mostUsedTemplateName
                  ? `${templateStats.mostUsedTemplateName} (${templateStats.maxUsageCount})`
                  : 'No insertions yet'}
              </div>
            </div>
            <span className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Clipboard Copies
              </div>
              <div className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                {templateStats.totalCopies}
              </div>
            </div>
            <span className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Copy className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
        </div>

        {/* Quick-Search Filter Bar */}
        <div
          data-testid="template-quick-search-bar"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Quick search canned email templates"
                data-testid="template-search-input"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Quick search by keyword, category, subject, body, or {{variable}}…"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-interactive)]"
              />
              {templateSearch && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => setTemplateSearch('')}
                  className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label className="sr-only" htmlFor="template-sort-select">
                Sort templates
              </label>
              <select
                id="template-sort-select"
                aria-label="Sort templates"
                data-testid="template-sort-select"
                value={templateSort}
                onChange={(e) => setTemplateSort(e.target.value as TemplateSortKey)}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="recent">Sort: Most Recent</option>
                <option value="most_used">Sort: Most Used</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>

              {hasTemplateFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setTemplateFilter('all');
                    setTemplateColorFilter('all');
                    setTemplateTagFilter('all');
                    setTemplateSearch('');
                  }}
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTemplateFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition tabular-nums cursor-pointer ${
                  templateFilter === 'all'
                    ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All ({templates.length})
              </button>
              {(Object.keys(CANNED_TEMPLATE_CATEGORY_LABELS) as CannedTemplateCategory[]).map((cat) => {
                const catColor = CANNED_TEMPLATE_CATEGORY_COLORS[cat];
                const st = TEMPLATE_COLOR_STYLES[catColor];
                const isActive = templateFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`filter-cat-${cat}`}
                    onClick={() => setTemplateFilter(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition tabular-nums cursor-pointer ${
                      isActive
                        ? st.activeChip
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : st.dot}`}
                      aria-hidden="true"
                    />
                    <span>
                      {CANNED_TEMPLATE_CATEGORY_LABELS[cat]} ({templateStats.categoryCounts[cat] || 0})
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
              Showing {filteredTemplates.length} of {templates.length}
            </span>
          </div>

          {/* Color-Coded & Custom Tag Filter Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mr-0.5">
                Color:
              </span>
              <button
                type="button"
                onClick={() => setTemplateColorFilter('all')}
                className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium cursor-pointer transition ${
                  templateColorFilter === 'all'
                    ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/15 text-[var(--brand-interactive)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All
              </button>
              {CANNED_TEMPLATE_COLOR_OPTIONS.map((colorKey) => {
                const count = templateStats.colorCounts?.[colorKey] || 0;
                const st = TEMPLATE_COLOR_STYLES[colorKey];
                const isActive = templateColorFilter === colorKey;
                if (count === 0 && !isActive) return null;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    data-testid={`filter-color-${colorKey}`}
                    onClick={() => setTemplateColorFilter(isActive ? 'all' : colorKey)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium tabular-nums cursor-pointer transition ${
                      isActive
                        ? st.activeChip
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : st.dot}`}
                      aria-hidden="true"
                    />
                    <span>{CANNED_TEMPLATE_COLOR_LABELS[colorKey]} ({count})</span>
                  </button>
                );
              })}
            </div>

            {availableTemplateTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <Tag className="w-3 h-3" aria-hidden="true" />
                  <span>Tags:</span>
                </span>
                {availableTemplateTags.map(([tag, count]) => {
                  const isActive = templateTagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      data-testid={`filter-tag-${tag}`}
                      onClick={() => setTemplateTagFilter(isActive ? 'all' : tag)}
                      className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono tabular-nums cursor-pointer transition ${
                        isActive
                          ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)] text-white font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-interactive)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      #{tag} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {filteredTemplates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-secondary)]">
            {templates.length === 0
              ? 'No canned email templates saved yet. Create your first reusable response above.'
              : 'No templates match your current keyword or category filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTemplates.map((tpl) => {
              const usageCount = Math.max(0, Number(tpl.usageCount) || 0);
              const quickReplyCount = Math.max(0, Number(tpl.quickReplyCount) || 0);
              const previewInsertCount = Math.max(0, Number(tpl.previewInsertCount) || 0);
              const copyCount = Math.max(0, Number(tpl.copyCount) || 0);
              const isTopUsed =
                usageCount > 0 && templateStats.mostUsedTemplateId === tpl.id;
              const freqPct =
                templateStats.maxUsageCount > 0
                  ? Math.round((usageCount / templateStats.maxUsageCount) * 100)
                  : 0;

              const tplColorKey = resolveTemplateColor(tpl);
              const colorStyle = TEMPLATE_COLOR_STYLES[tplColorKey];
              const tplTagList = normalizeTemplateTags(tpl.tags);

              return (
                <div
                  key={tpl.id}
                  data-testid={`template-card-${tpl.id}`}
                  className={`group relative rounded-2xl border border-l-4 border-[var(--border-subtle)] ${colorStyle.cardAccent} bg-[var(--surface-elevated)] p-4 flex flex-col justify-between gap-3 transition-all duration-300 ease-out hover:scale-[1.02] hover:border-[var(--brand-interactive)] hover:ring-1 hover:ring-[var(--brand-interactive)]/30 hover:bg-[var(--surface-card)] hover:shadow-lg will-change-transform`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--brand-interactive)] transition-colors duration-200 truncate">
                            {tpl.name}
                          </div>
                          {isTopUsed && (
                            <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 shrink-0">
                              Top Used
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold mt-0.5">
                          <span className={`w-2 h-2 rounded-full ${colorStyle.dot}`} aria-hidden="true" />
                          <span className="text-[var(--text-secondary)]">
                            {CANNED_TEMPLATE_CATEGORY_LABELS[tpl.category]}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--text-secondary)] tabular-nums shrink-0">
                        {new Date(tpl.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      Subject: {tpl.subject}
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--text-secondary)] bg-[var(--surface-card)] border border-[var(--border-subtle)] group-hover:border-[var(--brand-interactive)]/30 rounded-xl p-3 line-clamp-4 transition-colors duration-200">
                      {tpl.body}
                    </pre>
                    {tplTagList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tplTagList.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setTemplateTagFilter((prev) => (prev === tag ? 'all' : tag))
                            }
                            className={`px-2 py-0.5 rounded-lg border font-mono text-[10px] transition cursor-pointer hover:opacity-80 ${colorStyle.badge}`}
                            title={`Filter by #${tag}`}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                    {tpl.variables.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tpl.variables.map((v) => (
                          <span
                            key={v}
                            className="px-2 py-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] font-mono text-[10px] text-[var(--text-secondary)]"
                          >
                            {`{{${v}}}`}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Usage Statistics & Insertion Frequency Strip */}
                    <div
                      data-testid={`template-stats-${tpl.id}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]/80 px-3 py-2 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] tabular-nums">
                          <BarChart3 className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                          <span>
                            {usageCount} {usageCount === 1 ? 'insertion' : 'insertions'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)] tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{formatRelativeUsageTime(tpl.lastUsedAt)}</span>
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden"
                        aria-hidden="true"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isTopUsed ? 'bg-emerald-500' : 'bg-[var(--brand-interactive)]'
                          }`}
                          style={{ width: `${freqPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-[var(--text-secondary)] tabular-nums">
                        <span>Quick Reply: {quickReplyCount}</span>
                        <span aria-hidden="true">·</span>
                        <span>Preview: {previewInsertCount}</span>
                        <span aria-hidden="true">·</span>
                        <span>Copies: {copyCount}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => handleOpenTemplatePreview(tpl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--brand-interactive)]/40 bg-[var(--brand-interactive)]/10 text-[var(--brand-interactive)] text-xs font-semibold hover:bg-[var(--brand-interactive)]/20 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickReplyInsert(tpl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                    >
                      <CornerUpLeft className="w-3.5 h-3.5" />
                      <span>Quick Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyTemplate(tpl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
                    >
                      {copiedTplId === tpl.id ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedTplId === tpl.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditTemplate(tpl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `del-tpl-${tpl.id}`}
                      onClick={() => void handleDeleteTemplate(tpl.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/20 disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Quick-Reply Compose View */}
      <div
        key={composePulseKey}
        ref={composeCardRef}
        className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4 ${
          composePulseKey > 0 ? 'mm-compose-pulse' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[var(--brand-interactive)]" />
              Active Compose View
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Fill dynamic merge tags below, then click any preset card or choose from the dropdown to populate subject &amp; body instantly.
            </p>
          </div>
          {composeSourceName && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-[var(--brand-interactive)]/30 bg-[var(--brand-interactive)]/10 text-[11px] font-semibold text-[var(--brand-interactive)] self-start">
              Template: {composeSourceName}
            </span>
          )}
        </div>

        {/* Outbound Quote & Follow-Up Preset Selector with Dynamic Merge Tags */}
        <div
          data-testid="compose-preset-selector"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'আউটবাউন্ড কোট ও ফলো-আপ প্রিসেট সিলেক্টর'
                  : 'Outbound Quote & Follow-Up Preset Selector'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preset category filter">
              {([
                { id: 'all', label: 'All Presets' },
                { id: 'quote', label: 'Outbound Quotes' },
                { id: 'follow_up', label: 'Follow-Ups' },
              ] as const).map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => {
                    setPresetGroupFilter(grp.id);
                    setSelectedPresetId('');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                    presetGroupFilter === grp.id
                      ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {grp.label}
                </button>
              ))}
              <button
                type="button"
                aria-expanded={showPresetCards}
                data-testid="toggle-preset-cards-btn"
                onClick={() => setShowPresetCards((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--brand-interactive)] transition cursor-pointer"
              >
                <span>{showPresetCards ? 'Hide Cards' : 'Show Cards'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${showPresetCards ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Dynamic Merge Tags Bar */}
          <div
            data-testid="mailbridge-merge-tags"
            className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
                <Tag className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>
                  {language === 'bn' ? 'ডায়নামিক মার্জ ট্যাগ' : 'Dynamic Merge Tags'}
                </span>
                <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                  (auto-applied on preset insert)
                </span>
              </div>
              <div className="flex items-center gap-2">
                {filledPresetTagCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setPresetMergeValues({})}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Clear ({filledPresetTagCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={showMorePresetTags}
                  onClick={() => setShowMorePresetTags((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--brand-interactive)] hover:underline cursor-pointer"
                >
                  <span>{showMorePresetTags ? 'Fewer tags' : 'More tags'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${showMorePresetTags ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FEATURED_MERGE_TAGS.map((tag) => (
                <label key={tag.key} className="block space-y-1">
                  <span className="flex items-center justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
                    <span>{language === 'bn' ? tag.labelBn : tag.label}</span>
                    <code className="font-mono text-[var(--brand-interactive)]">{tag.token}</code>
                  </span>
                  <input
                    type="text"
                    data-testid={`mailbridge-merge-input-${tag.key}`}
                    value={presetMergeValues[tag.key] || ''}
                    onChange={(e) =>
                      setPresetMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                    }
                    placeholder={tag.placeholder}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-interactive)] transition"
                  />
                </label>
              ))}
            </div>

            <div className="mm-preset-accordion" data-open={showMorePresetTags ? 'true' : 'false'}>
              <div className="mm-preset-accordion-inner">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5">
                  {extraPresetTags.map((tag) => (
                    <label key={tag.key} className="block space-y-1">
                      <span className="flex items-center justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
                        <span>{language === 'bn' ? tag.labelBn : tag.label}</span>
                        <code className="font-mono text-[var(--text-secondary)]">{tag.token}</code>
                      </span>
                      <input
                        type="text"
                        data-testid={`mailbridge-merge-input-${tag.key}`}
                        value={presetMergeValues[tag.key] || ''}
                        onChange={(e) =>
                          setPresetMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                        }
                        placeholder={tag.placeholder}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-interactive)] transition"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <label htmlFor="mailbridge-preset-select" className="sr-only">
              Select outbound quote or follow-up preset
            </label>
            <select
              id="mailbridge-preset-select"
              data-testid="mailbridge-preset-select"
              value={selectedPresetId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedPresetId(id);
                const found = filteredPresetOptions.find((t) => t.id === id);
                if (found) {
                  handleQuickReplyInsert(found, true);
                }
              }}
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="">Choose an outbound quote or follow-up preset...</option>
              {filteredPresetOptions.some((t) => t.isPresetBuiltIn) && (
                <optgroup label="Pre-Built Professional Presets">
                  {filteredPresetOptions
                    .filter((t) => t.isPresetBuiltIn)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </optgroup>
              )}
              {filteredPresetOptions.some((t) => !t.isPresetBuiltIn) && (
                <optgroup label="My Saved Templates">
                  {filteredPresetOptions
                    .filter((t) => !t.isPresetBuiltIn)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </optgroup>
              )}
            </select>

            <button
              type="button"
              disabled={!selectedPresetId}
              onClick={() => {
                const found = filteredPresetOptions.find((t) => t.id === selectedPresetId);
                if (found) handleOpenTemplatePreview(found);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)] disabled:opacity-50 cursor-pointer shrink-0 transition"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Preview &amp; Fill</span>
            </button>
          </div>

          {/* Smooth Sliding Instant Click-to-Insert Preset Cards */}
          <div className="mm-preset-accordion" data-open={showPresetCards ? 'true' : 'false'}>
            <div className="mm-preset-accordion-inner">
              <div
                key={presetGroupFilter}
                data-testid="mailbridge-preset-cards"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-1"
              >
                {filteredPresetOptions.map((preset, idx) => {
                  const counts = countMergeTagResolution(
                    `${preset.subject}\n${preset.body}`,
                    presetMergeValues,
                  );
                  const isSelected = selectedPresetId === preset.id;
                  const isInserted = insertedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`preset-card-${preset.id}`}
                      onClick={() => handleQuickReplyInsert(preset, true)}
                      style={{ animationDelay: `${Math.min(idx * 40, 200)}ms` }}
                      className={`mm-preset-slide-item text-left rounded-xl border p-3 flex flex-col gap-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer ${
                        isInserted
                          ? 'mm-insert-flash bg-emerald-500/[0.06] border-emerald-500/60'
                          : isSelected
                          ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)]/[0.06]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-interactive)]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <span className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                          {preset.name}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[10px] font-mono font-semibold text-[var(--brand-interactive)] shrink-0 tabular-nums">
                          {isInserted ? (
                            <>
                              <Check className="w-2.5 h-2.5 text-emerald-600" aria-hidden="true" />
                              <span className="text-emerald-700 dark:text-emerald-300">Inserted</span>
                            </>
                          ) : (
                            <span>{counts.total > 0 ? `${counts.resolved}/${counts.total}` : 'Insert'}</span>
                          )}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                        <HighlightedMergePreview
                          text={preset.subject}
                          values={presetMergeValues}
                          accent="indigo"
                        />
                      </div>
                      <div className="mt-auto pt-1 flex items-center justify-between gap-2 text-[10px] font-semibold text-[var(--brand-interactive)]">
                        <span className="text-[var(--text-secondary)] font-normal">
                          {preset.isPresetBuiltIn ? 'Pre-Built' : 'Saved'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CornerUpLeft className="w-3 h-3" aria-hidden="true" />
                          <span>Click to insert</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleQueueComposeDraft} className="space-y-3">
          {/* Quick Click-to-Insert Merge Tag Chips for Subject / Body */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-secondary)] mr-0.5">
              Insert Tag into {activeComposeField === 'subject' ? 'Subject' : 'Body'}:
            </span>
            {composeTagChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                data-testid={`compose-tag-chip-${chip.key}`}
                onClick={() => handleInsertTagIntoCompose(chip.token)}
                className="px-2 py-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-[10px] font-semibold text-[var(--brand-interactive)] hover:border-[var(--brand-interactive)] hover:bg-[var(--brand-interactive)]/10 transition cursor-pointer"
              >
                +{chip.token}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1">
                Recipient Email (Optional Draft)
              </label>
              <input
                type="email"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="client@company.com"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1">
                Subject
              </label>
              <input
                ref={composeSubjectRef}
                type="text"
                value={composeSubject}
                onFocus={() => setActiveComposeField('subject')}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Re: Storage Rack Quotation & Delivery Schedule"
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm text-[var(--text-primary)]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1">
              Message Body
            </label>
            <textarea
              ref={composeBodyRef}
              rows={5}
              value={composeBody}
              onFocus={() => setActiveComposeField('body')}
              onChange={(e) => setComposeBody(e.target.value)}
              placeholder="Select a template using Quick Reply or write your response here…"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-sm text-[var(--text-primary)] font-sans"
              required
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={composeIncludeSig}
                onChange={(e) => setComposeIncludeSig(e.target.checked)}
                className="rounded border-[var(--border-subtle)]"
              />
              Append sanitized email signature when inserting template
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setComposeTo('');
                  setComposeSubject('');
                  setComposeBody('');
                  setComposeSourceName(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={composeSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{composeSubmitting ? 'Queuing…' : 'Save Draft / Queue Reply'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Rich Live Template Preview Modal */}
      {previewTemplate && (() => {
        const previewVarNames = Array.from(
          new Set([
            ...previewTemplate.variables,
            ...extractTemplateVariables(`${previewTemplate.subject}\n${previewTemplate.body}`),
          ]),
        );
        const subjectSegments = renderTemplatePreviewSegments(previewTemplate.subject, previewVars);
        const bodySegments = renderTemplatePreviewSegments(previewTemplate.body, previewVars);
        const unresolvedCount = [...subjectSegments, ...bodySegments].filter(
          (s) => s.kind === 'missing',
        ).length;

        const renderSegmentsSafe = (segments: ReturnType<typeof renderTemplatePreviewSegments>) =>
          segments.map((seg, i) => {
            if (seg.kind === 'text') return <React.Fragment key={i}>{seg.text}</React.Fragment>;
            if (seg.kind === 'missing') {
              return (
                <mark
                  key={i}
                  className="px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 font-mono text-[11px]"
                  title={`Unresolved placeholder: ${seg.variable}`}
                >
                  {seg.text}
                </mark>
              );
            }
            if (!previewHighlightVars) {
              return <React.Fragment key={i}>{seg.text}</React.Fragment>;
            }
            return (
              <mark
                key={i}
                className="px-1.5 py-0.5 mx-0.5 rounded-md bg-sky-500/15 text-sky-900 dark:text-sky-200 border border-sky-500/30 font-semibold"
                title={`Variable: {{${seg.variable}}}`}
              >
                {seg.text}
              </mark>
            );
          });

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Live preview for ${previewTemplate.name}`}
            data-testid="template-preview-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto print:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewTemplate(null);
            }}
          >
            <div className="w-full max-w-4xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[var(--brand-interactive)]">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Live Template &amp; Variable Preview</span>
                    <span className="text-[var(--text-secondary)]">·</span>
                    <span className="text-[var(--text-secondary)]">
                      {CANNED_TEMPLATE_CATEGORY_LABELS[previewTemplate.category]}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)] truncate">
                    {previewTemplate.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  aria-label="Close template preview"
                  className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
                {/* Left Column: Variable Controls */}
                <div className="lg:col-span-5 p-5 space-y-4 bg-[var(--surface-canvas)]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
                        Template Variables ({previewVarNames.length})
                      </h4>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        Edit sample values to inspect formatting live.
                      </p>
                    </div>
                    {previewVarNames.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewVars(buildDefaultTemplatePreviewValues(previewVarNames))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {previewVarNames.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-secondary)]">
                      This template has no dynamic <code className="font-mono">{'{{variable}}'}</code> placeholders.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {previewVarNames.map((varName) => {
                        const isEmpty = !String(previewVars[varName] ?? '').trim();
                        return (
                          <label key={varName} className="block space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                                {`{{${varName}}}`}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  isEmpty
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {isEmpty ? 'Missing value' : 'Formatted'}
                              </span>
                            </div>
                            <input
                              type="text"
                              value={previewVars[varName] ?? ''}
                              onChange={(e) =>
                                setPreviewVars((prev) => ({
                                  ...prev,
                                  [varName]: e.target.value,
                                }))
                              }
                              placeholder={`Enter sample ${varName}…`}
                              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-interactive)]"
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={previewHighlightVars}
                        onChange={(e) => setPreviewHighlightVars(e.target.checked)}
                      />
                      Highlight substituted variables in preview
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={previewIncludeSig}
                        onChange={(e) => setPreviewIncludeSig(e.target.checked)}
                      />
                      Append sanitized email signature
                    </label>
                  </div>
                </div>

                {/* Right Column: Live Rendered Email Preview */}
                <div className="lg:col-span-7 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
                      Rendered Email Envelope
                    </h4>
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        unresolvedCount > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {unresolvedCount > 0
                        ? `${unresolvedCount} unresolved placeholder${unresolvedCount === 1 ? '' : 's'}`
                        : 'All placeholders resolved'}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] space-y-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase text-[var(--text-secondary)] w-14 shrink-0">
                          From
                        </span>
                        <span className="text-[var(--text-primary)] truncate">
                          {officialEmail || payload?.account?.officialEmail || 'staff@minmaxrack.com'}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-[10px] uppercase text-[var(--text-secondary)] w-14 shrink-0 pt-0.5">
                          Subject
                        </span>
                        <span className="font-semibold text-[var(--text-primary)] leading-relaxed">
                          {renderSegmentsSafe(subjectSegments)}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-4">
                      <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-primary)]">
                        {renderSegmentsSafe(bodySegments)}
                      </div>
                      {previewIncludeSig && safeSignaturePreviewLines && (
                        <div className="pt-3 border-t border-dashed border-[var(--border-subtle)] whitespace-pre-wrap font-sans text-xs text-[var(--text-secondary)]">
                          {`--\n${safeSignaturePreviewLines}`}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Close
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyResolvedPreview()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)] cursor-pointer"
                  >
                    {previewCopied ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{previewCopied ? 'Copied Preview' : 'Copy Formatted'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertResolvedPreview}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5" />
                    <span>Insert into Compose View</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* JSON Import Modal for Canned Email Response Suites */}
      {importModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-import-modal-title"
          data-testid="template-import-modal"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-interactive)] flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Portable Response Suite · Zero-Trust Validated</span>
                </div>
                <h3
                  id="template-import-modal-title"
                  className="text-lg font-bold text-[var(--text-primary)]"
                >
                  Import Canned Email Templates (JSON)
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close import modal"
                onClick={() => setImportModalOpen(false)}
                className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <input
                    ref={importFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFileSelected}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => importFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                    <span>Choose .json Backup File</span>
                  </button>
                </div>

                <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      importMode === 'merge'
                        ? 'bg-[var(--brand-interactive)] text-white'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Merge Suite
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      importMode === 'replace'
                        ? 'bg-rose-600 text-white'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Replace Mine
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  Or Paste JSON Bundle / Array
                </label>
                <textarea
                  rows={6}
                  data-testid="template-import-textarea"
                  value={importRawJson}
                  onChange={(e) => setImportRawJson(e.target.value)}
                  placeholder={'{\n  "schema": "minmax.mail-bridge.templates.v1",\n  "templates": [\n    { "name": "RFQ Ack", "category": "sales_rfq", "subject": "Re: {{quote_no}}", "body": "Thank you {{client_name}}..." }\n  ]\n}'}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs font-mono text-[var(--text-primary)]"
                />
              </div>

              {importPreview && !importPreview.ok && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                  {importPreview.error}
                </div>
              )}

              {importPreview && importPreview.ok && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      Ready to import {importPreview.valid.length} valid template
                      {importPreview.valid.length === 1 ? '' : 's'} ({importMode === 'merge' ? 'merge by name' : 'replace your suite'})
                    </span>
                    {importPreview.rejected.length > 0 && (
                      <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        {importPreview.rejected.length} skipped
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {importPreview.valid.slice(0, 8).map((item, idx) => (
                      <span
                        key={`${item.name}-${idx}`}
                        className="px-2 py-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] font-medium text-[var(--text-primary)]"
                      >
                        {item.name} · {CANNED_TEMPLATE_CATEGORY_LABELS[item.category]}
                      </span>
                    ))}
                    {importPreview.valid.length > 8 && (
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        +{importPreview.valid.length - 8} more
                      </span>
                    )}
                  </div>
                  {importPreview.rejected.length > 0 && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 pt-1 border-t border-amber-500/20">
                      {importPreview.rejected.slice(0, 3).map((r) => (
                        <div key={r.index}>
                          Row {r.index}: {r.error}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[var(--text-secondary)]">
                HTML scripts and unsafe markup are stripped automatically. Password-like fields are blocked by Zero-Trust policy. Importing never touches another staff member&apos;s mailbox templates.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              <button
                type="button"
                onClick={() => {
                  setImportModalOpen(false);
                  setImportRawJson('');
                }}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-import-templates-btn"
                disabled={!importPreview?.ok || importing}
                onClick={() => void handleConfirmImportTemplates()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {importing
                    ? 'Importing…'
                    : importPreview?.ok
                    ? `Import ${importPreview.valid.length} Template${importPreview.valid.length === 1 ? '' : 's'}`
                    : 'Import Templates'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
