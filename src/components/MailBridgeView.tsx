import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileText,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Language } from '../core/types';
import {
  CANNED_TEMPLATE_CATEGORY_LABELS,
  CannedEmailTemplate,
  CannedTemplateCategory,
  extractTemplateVariables,
  MailBridgeProvider,
  MAX_CANNED_TEMPLATES,
  sanitizePlainSignatureText,
  sanitizeSignatureHtml,
} from '../core/mailBridge';
import {
  ErpBootstrapPayload,
  MailBridgeMePayload,
  storageService,
} from '../services/storageService';

interface MailBridgeViewProps {
  language: Language;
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

export const MailBridgeView: React.FC<MailBridgeViewProps> = ({
  language,
  onBootstrapUpdated,
}) => {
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
  const [templateSearch, setTemplateSearch] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<CannedTemplateCategory>('sales_rfq');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplSaving, setTplSaving] = useState(false);
  const [copiedTplId, setCopiedTplId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, tplRes] = await Promise.all([
        storageService.fetchMailBridgeMe(),
        storageService.fetchMailBridgeTemplates().catch(() => ({ templates: [] as CannedEmailTemplate[] })),
      ]);
      setPayload(res);
      setTemplates(tplRes.templates || []);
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

  const resetTemplateForm = () => {
    setEditingTemplateId(null);
    setTplName('');
    setTplCategory('sales_rfq');
    setTplSubject('');
    setTplBody('');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await storageService.saveMailBridgeTemplate({
        id: editingTemplateId || undefined,
        name: tplName.trim(),
        category: tplCategory,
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

  const handleCopyTemplate = (tpl: CannedEmailTemplate) => {
    const content = `Subject: ${tpl.subject}\n\n${tpl.body}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(content).then(() => {
        setCopiedTplId(tpl.id);
        setTimeout(() => setCopiedTplId(null), 1800);
      }).catch(() => {});
    }
  };

  const filteredTemplates = templates.filter((tpl) => {
    const matchesCat = templateFilter === 'all' || tpl.category === templateFilter;
    const q = templateSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tpl.name.toLowerCase().includes(q) ||
      tpl.subject.toLowerCase().includes(q) ||
      tpl.body.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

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
              ? 'জিরো-ট্রাস্ট স্টাফ মেইল সেটআপ ও এআই টাস্ক ট্রায়াজ'
              : 'Zero-Trust Mail Setup & AI Task Triage'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Connect your official mailbox using OAuth 2.0 or a server-side relay bridge with revocable tokens. Raw email passwords are never requested, transmitted, or stored.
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
            aria-label="Refresh Mail Bridge"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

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
          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            {templates.length} / {MAX_CANNED_TEMPLATES} Saved
          </span>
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
              onChange={(e) => setTplCategory(e.target.value as CannedTemplateCategory)}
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

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTemplateFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                templateFilter === 'all'
                  ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)] text-white'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              All ({templates.length})
            </button>
            {(Object.keys(CANNED_TEMPLATE_CATEGORY_LABELS) as CannedTemplateCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTemplateFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  templateFilter === cat
                    ? 'border-[var(--brand-interactive)] bg-[var(--brand-interactive)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {CANNED_TEMPLATE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="relative md:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              value={templateSearch}
              onChange={(e) => setTemplateSearch(e.target.value)}
              placeholder="Search templates…"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs text-[var(--text-primary)]"
            />
          </div>
        </div>

        {filteredTemplates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-secondary)]">
            {templates.length === 0
              ? 'No canned email templates saved yet. Create your first reusable response above.'
              : 'No templates match your current filter or search.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {tpl.name}
                      </div>
                      <div className="text-[11px] font-medium text-[var(--brand-interactive)]">
                        {CANNED_TEMPLATE_CATEGORY_LABELS[tpl.category]}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--text-secondary)] tabular-nums shrink-0">
                      {new Date(tpl.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Subject: {tpl.subject}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--text-secondary)] bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-3 line-clamp-4">
                    {tpl.body}
                  </pre>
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
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
