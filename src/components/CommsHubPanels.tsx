import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  Clock,
  ExternalLink,
  Inbox,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  SendHorizontal,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { CrmLead, Language } from '../core/types';
import type { SanitizedEmployee } from '../core/rbac';
import {
  buildSafeMailtoUrl,
  buildSafeWaMeUrl,
  canSendComms,
  CommsEmailMessage,
  CommsProviderStatus,
  CommsWhatsappMessage,
  formatWaDigitsDisplay,
  groupEmailThreads,
  groupWhatsappThreads,
  isValidEmailAddress,
  normalizePhoneToWaDigits,
} from '../core/commsHub';
import {
  CannedEmailTemplate,
  PREBUILT_EMAIL_TEMPLATES,
} from '../core/mailBridge';
import { FEATURED_MERGE_TAGS, resolveMergeTags } from '../core/mergeTags';
import { WhatsappTemplatesBar } from './WhatsappTemplatesBar';
import { storageService } from '../services/storageService';

interface EmailInboxComposePanelProps {
  language: Language;
  viewer: SanitizedEmployee | null;
  status: CommsProviderStatus | null;
  templates: CannedEmailTemplate[];
  employees: SanitizedEmployee[];
  leads: CrmLead[];
  onRefreshStatus: () => void;
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusLabel(msg: { status: string; deliveryMode: string }): {
  text: string;
  className: string;
} {
  if (msg.status === 'sent' && msg.deliveryMode === 'live_provider') {
    return {
      text: 'Sent via Provider',
      className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    };
  }
  if (msg.status === 'received') {
    return {
      text: 'Received',
      className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    };
  }
  if (msg.status === 'failed') {
    return {
      text: 'Delivery Failed',
      className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    };
  }
  return {
    text: 'Queued Locally',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  };
}

export const EmailInboxComposePanel: React.FC<EmailInboxComposePanelProps> = ({
  language,
  viewer,
  status,
  templates,
  employees,
  leads,
  onRefreshStatus,
}) => {
  const [messages, setMessages] = useState<CommsEmailMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [mailboxFilter, setMailboxFilter] = useState<string>('all');
  const [folder, setFolder] = useState<'all' | 'inbox' | 'sent'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);

  // Compose state
  const [fromMailbox, setFromMailbox] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [replyThreadId, setReplyThreadId] = useState<string | undefined>(undefined);
  const [composeMergeValues, setComposeMergeValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const accessibleMailboxes = status?.accessibleMailboxes || [];
  const allowSend = viewer ? canSendComms(viewer) : false;

  useEffect(() => {
    if (!fromMailbox && accessibleMailboxes.length > 0) {
      setFromMailbox(accessibleMailboxes[0].email);
    }
  }, [accessibleMailboxes, fromMailbox]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.fetchCommsEmailMessages({
        mailbox: mailboxFilter === 'all' ? undefined : mailboxFilter,
        folder,
      });
      setMessages(res.messages || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load email messages.');
    } finally {
      setLoading(false);
    }
  }, [mailboxFilter, folder]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const threads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? messages.filter(
          (m) =>
            m.subject.toLowerCase().includes(q) ||
            m.fromEmail.toLowerCase().includes(q) ||
            m.toEmail.toLowerCase().includes(q) ||
            m.bodyText.toLowerCase().includes(q),
        )
      : messages;
    return groupEmailThreads(filtered, viewer?.id || '');
  }, [messages, searchQuery, viewer?.id]);

  const selectedThread = useMemo(() => {
    if (!selectedThreadId) return threads[0] || null;
    return threads.find((t) => t.threadId === selectedThreadId) || threads[0] || null;
  }, [threads, selectedThreadId]);

  const suggestedRecipients = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ label: string; email: string }> = [];
    for (const lead of leads) {
      const email = String(lead.email || '').trim().toLowerCase();
      if (email && isValidEmailAddress(email) && !seen.has(email)) {
        seen.add(email);
        list.push({ label: `${lead.companyName} (${lead.name})`, email });
      }
    }
    for (const emp of employees) {
      const email = String(emp.email || '').trim().toLowerCase();
      if (email && isValidEmailAddress(email) && !seen.has(email)) {
        seen.add(email);
        list.push({ label: emp.nameEn, email });
      }
    }
    return list.slice(0, 40);
  }, [employees, leads]);

  const handleSelectThread = async (threadId: string) => {
    setSelectedThreadId(threadId);
    setComposeOpen(false);
    const thread = threads.find((t) => t.threadId === threadId);
    if (!thread || !viewer) return;
    const unread = thread.messages.filter(
      (m) => m.direction === 'inbound' && !m.readByUserIds.includes(viewer.id),
    );
    if (unread.length > 0) {
      await Promise.all(unread.map((m) => storageService.markCommsEmailRead(m.id).catch(() => {})));
      setMessages((prev) =>
        prev.map((m) =>
          unread.some((u) => u.id === m.id) && !m.readByUserIds.includes(viewer.id)
            ? { ...m, readByUserIds: [...m.readByUserIds, viewer.id] }
            : m,
        ),
      );
    }
  };

  const handleOpenNewCompose = () => {
    setComposeOpen(true);
    setReplyThreadId(undefined);
    setToEmail('');
    setSubject('');
    setBodyText('');
    setError(null);
    setNotice(null);
    if (!fromMailbox && accessibleMailboxes.length > 0) {
      setFromMailbox(accessibleMailboxes[0].email);
    }
  };

  const handleReplyToLatest = () => {
    if (!selectedThread) return;
    const latest = selectedThread.latestMessage;
    const recipient = latest.direction === 'inbound' ? latest.fromEmail : latest.toEmail;
    const canSendFrom = accessibleMailboxes.some((m) => m.email === selectedThread.mailboxEmail);
    setFromMailbox(canSendFrom ? selectedThread.mailboxEmail : accessibleMailboxes[0]?.email || '');
    setToEmail(recipient);
    setSubject(selectedThread.subject.startsWith('Re:') ? selectedThread.subject : `Re: ${selectedThread.subject}`);
    setBodyText('');
    setReplyThreadId(selectedThread.threadId);
    setComposeOpen(true);
    setError(null);
    setNotice(null);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowSend) return;
    setError(null);
    setNotice(null);
    if (!isValidEmailAddress(toEmail)) {
      setError('Enter a valid recipient email address.');
      return;
    }
    if (!subject.trim() || !bodyText.trim()) {
      setError('Subject and message body are required.');
      return;
    }
    setSending(true);
    try {
      const res = await storageService.sendCommsEmail({
        fromMailbox,
        toEmail: toEmail.trim(),
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        threadId: replyThreadId,
      });
      setMessages((prev) => [res.message, ...prev]);
      setSelectedThreadId(res.message.threadId);
      setComposeOpen(false);
      setBodyText('');
      setNotice(
        res.message.status === 'sent'
          ? 'Email delivered successfully via configured provider.'
          : 'Email saved in local queue. No live email provider key is configured yet — use "Open in Mail App" to send externally right away.',
      );
      onRefreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Failed to send email.');
    } finally {
      setSending(false);
    }
  };

  const composeMailtoUrl = buildSafeMailtoUrl(toEmail, subject, bodyText);

  return (
    <div className="space-y-4">
      {/* Honest provider banner + mailbox toolbar */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold ${
              status?.emailConfigured
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            {status?.emailConfigured ? (
              <>
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Live Email Relay ({status.emailProvider === 'resend' ? 'Resend API' : 'HTTPS Relay'})
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Local Queue + mailto Mode (Set RESEND_API_KEY for live send)
              </>
            )}
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            {accessibleMailboxes.length} accessible mailbox{accessibleMailboxes.length === 1 ? '' : 'es'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="comms-mailbox-filter" className="sr-only">
            Filter Mailbox
          </label>
          <select
            id="comms-mailbox-filter"
            value={mailboxFilter}
            onChange={(e) => setMailboxFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            <option value="all">All Accessible Mailboxes</option>
            {accessibleMailboxes.map((mb) => (
              <option key={mb.email} value={mb.email}>
                {mb.kind === 'personal' ? `Personal: ${mb.email}` : `${mb.label} (${mb.email})`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadMessages()}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Refresh email inbox"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {allowSend && (
            <button
              type="button"
              onClick={handleOpenNewCompose}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-95"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {language === 'bn' ? 'নতুন ইমেইল লিখুন' : 'Compose Email'}
            </button>
          )}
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

      {/* Main Split View: Threads List + Reader / Composer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col min-h-[420px]">
          <div className="p-3 border-b border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center gap-1.5">
              {(['all', 'inbox', 'sent'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFolder(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                    folder === f
                      ? 'bg-[var(--brand-interactive)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subject, sender, or text..."
                aria-label="Search emails"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[520px] flex-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-[var(--text-secondary)]">Loading mailbox threads...</div>
            ) : threads.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Inbox className="w-7 h-7 mx-auto text-[var(--text-secondary)] opacity-60" aria-hidden="true" />
                <div className="text-sm font-semibold text-[var(--text-primary)]">No email threads yet</div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Compose a new email or connect your inbound webhook to receive mail here.
                </p>
              </div>
            ) : (
              threads.map((thread) => {
                const isSelected = !composeOpen && selectedThread?.threadId === thread.threadId;
                const badge = statusLabel(thread.latestMessage);
                return (
                  <button
                    key={thread.threadId}
                    type="button"
                    onClick={() => void handleSelectThread(thread.threadId)}
                    className={`w-full text-left p-4 transition space-y-1.5 ${
                      isSelected
                        ? 'bg-[var(--brand-interactive)]/10 border-l-4 border-l-[var(--brand-interactive)]'
                        : 'hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {thread.latestMessage.direction === 'inbound'
                          ? thread.latestMessage.fromName || thread.latestMessage.fromEmail
                          : `To: ${thread.latestMessage.toEmail}`}
                      </span>
                      <span className="text-[10px] text-[var(--text-secondary)] shrink-0 tabular-nums">
                        {formatShortTime(thread.latestMessage.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate flex-1">
                        {thread.subject}
                      </span>
                      {thread.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--brand-interactive)] text-white text-[10px] font-bold tabular-nums">
                          {thread.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                      {thread.latestMessage.bodyText}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                        {thread.mailboxEmail}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badge.className}`}>
                        {badge.text}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 min-h-[420px] flex flex-col">
          {composeOpen ? (
            <form onSubmit={handleSendEmail} className="space-y-4 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
                  {replyThreadId ? 'Reply to Thread' : 'Compose New Email'}
                </h2>
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
                  aria-label="Close email composer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="comms-from-mailbox" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    From Mailbox (Personal / Dept)
                  </label>
                  <select
                    id="comms-from-mailbox"
                    value={fromMailbox}
                    onChange={(e) => setFromMailbox(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {accessibleMailboxes.map((mb) => (
                      <option key={mb.email} value={mb.email}>
                        {mb.label} · {mb.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="comms-to-email" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    To Recipient Email
                  </label>
                  <input
                    id="comms-to-email"
                    type="email"
                    required
                    list="comms-email-suggestions"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                  <datalist id="comms-email-suggestions">
                    {suggestedRecipients.map((r) => (
                      <option key={r.email} value={r.email}>
                        {r.label}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label htmlFor="comms-email-subject" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Subject
                </label>
                <input
                  id="comms-email-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Quotation / Follow-up subject"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-2.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {FEATURED_MERGE_TAGS.map((tag) => (
                    <input
                      key={tag.key}
                      type="text"
                      value={composeMergeValues[tag.key] || ''}
                      onChange={(e) =>
                        setComposeMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                      }
                      placeholder={`${tag.label} (${tag.token})`}
                      aria-label={`Inbox compose merge ${tag.label}`}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
                    />
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label htmlFor="comms-tpl-insert" className="sr-only">
                    Insert Professional Quote / Follow-Up or Saved Template (Optional)
                  </label>
                  <select
                    id="comms-tpl-insert"
                    defaultValue=""
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      const tpl =
                        templates.find((t) => t.id === selectedId) ||
                        PREBUILT_EMAIL_TEMPLATES.find((t) => t.id === selectedId);
                      if (tpl) {
                        setSubject(resolveMergeTags(tpl.subject, composeMergeValues));
                        setBodyText(resolveMergeTags(tpl.body, composeMergeValues));
                      }
                      e.target.value = '';
                    }}
                    className="w-full sm:w-auto flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="">Select a quote, follow-up, or saved template...</option>
                    <optgroup label="Pre-Built Quote &amp; Follow-Up">
                      {PREBUILT_EMAIL_TEMPLATES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                    {templates.length > 0 && (
                      <optgroup label="My Saved Templates">
                        {templates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              <div className="flex-1 flex flex-col">
                <label htmlFor="comms-email-body" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Message
                </label>
                <textarea
                  id="comms-email-body"
                  required
                  rows={8}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                {composeMailtoUrl ? (
                  <a
                    href={composeMailtoUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-interactive)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Open in Mail App
                  </a>
                ) : (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Enter recipient to enable Mail App launch
                  </span>
                )}
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {sending ? 'Sending...' : status?.emailConfigured ? 'Send Email' : 'Queue & Save Email'}
                </button>
              </div>
            </form>
          ) : selectedThread ? (
            <div className="flex flex-col h-full gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">{selectedThread.subject}</h2>
                  <div className="text-xs text-[var(--text-secondary)] font-mono">
                    Mailbox: {selectedThread.mailboxEmail} · {selectedThread.messageCount} message{selectedThread.messageCount === 1 ? '' : 's'}
                  </div>
                </div>
                {allowSend && (
                  <button
                    type="button"
                    onClick={handleReplyToLatest}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand-interactive)] text-white text-xs font-semibold hover:opacity-95"
                  >
                    <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                    Reply
                  </button>
                )}
              </div>

              <div className="space-y-3 overflow-y-auto max-h-[460px] pr-1">
                {selectedThread.messages.map((msg) => {
                  const badge = statusLabel(msg);
                  const mailto = buildSafeMailtoUrl(
                    msg.direction === 'inbound' ? msg.fromEmail : msg.toEmail,
                    msg.subject,
                    msg.bodyText,
                  );
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-4 space-y-2 ${
                        msg.direction === 'outbound'
                          ? 'border-[var(--brand-interactive)]/30 bg-[var(--brand-interactive)]/5'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {msg.fromName} <span className="font-mono font-normal text-[var(--text-secondary)]">&lt;{msg.fromEmail}&gt;</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.className}`}>
                            {badge.text}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {formatShortTime(msg.createdAt)}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        To: <span className="font-mono">{msg.toEmail}</span>
                      </div>
                      <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed pt-1">
                        {msg.bodyText}
                      </p>
                      {msg.providerNote && (
                        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span>{msg.providerNote}</span>
                          {mailto && msg.status === 'queued_local' && (
                            <a
                              href={mailto}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--brand-interactive)] hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              Open in Mail App
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 p-8">
              <Mail className="w-8 h-8 text-[var(--text-secondary)] opacity-50" aria-hidden="true" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">Select a thread or compose an email</div>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm">
                Send and track mail from your personal mailbox or authorized department shared mailboxes.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface WhatsappHubPanelProps {
  language: Language;
  viewer: SanitizedEmployee | null;
  status: CommsProviderStatus | null;
  employees: SanitizedEmployee[];
  leads: CrmLead[];
  onRefreshStatus: () => void;
}

export const WhatsappHubPanel: React.FC<WhatsappHubPanelProps> = ({
  language,
  viewer,
  status,
  employees,
  leads,
  onRefreshStatus,
}) => {
  const [messages, setMessages] = useState<CommsWhatsappMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [lastWaMeUrl, setLastWaMeUrl] = useState<string | null>(null);

  const allowSend = viewer ? canSendComms(viewer) : false;

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.fetchCommsWhatsappMessages();
      setMessages(res.messages || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load WhatsApp conversations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const threads = useMemo(() => {
    const all = groupWhatsappThreads(messages);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (t) =>
        t.contactName.toLowerCase().includes(q) ||
        t.contactPhone.includes(q) ||
        t.latestMessage.bodyText.toLowerCase().includes(q),
    );
  }, [messages, searchQuery]);

  const activeThread = useMemo(() => {
    if (!selectedPhone) return threads[0] || null;
    return threads.find((t) => t.contactPhone === selectedPhone) || null;
  }, [threads, selectedPhone]);

  const contactDirectory = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ label: string; phone: string; type: 'Lead' | 'Staff' }> = [];
    for (const lead of leads) {
      const digits = normalizePhoneToWaDigits(lead.phone || '');
      if (digits && !seen.has(digits)) {
        seen.add(digits);
        list.push({ label: `${lead.name} (${lead.companyName})`, phone: digits, type: 'Lead' });
      }
    }
    for (const emp of employees) {
      const digits = normalizePhoneToWaDigits(emp.phone || '');
      if (digits && !seen.has(digits)) {
        seen.add(digits);
        list.push({ label: `${emp.nameEn}`, phone: digits, type: 'Staff' });
      }
    }
    return list;
  }, [employees, leads]);

  const effectivePhone = activeThread?.contactPhone || normalizePhoneToWaDigits(draftPhone) || '';
  const effectiveName = activeThread?.contactName || draftName.trim() || formatWaDigitsDisplay(effectivePhone);
  const quickWaUrl = buildSafeWaMeUrl(effectivePhone, chatText || activeThread?.latestMessage.bodyText || '');

  const handleStartNewChat = (phoneRaw: string, nameRaw: string) => {
    const digits = normalizePhoneToWaDigits(phoneRaw);
    if (!digits) {
      setError('Enter a valid phone number (e.g. 01711-000000 or +8801711000000).');
      return;
    }
    setError(null);
    setSelectedPhone(digits);
    setDraftPhone(digits);
    setDraftName(nameRaw.trim() || formatWaDigitsDisplay(digits));
    setNewChatOpen(false);
    setLastWaMeUrl(buildSafeWaMeUrl(digits));
  };

  const handleSendWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowSend) return;
    setError(null);
    setNotice(null);
    const digits = normalizePhoneToWaDigits(effectivePhone);
    if (!digits) {
      setError('Select a contact or enter a valid phone number first.');
      return;
    }
    if (!chatText.trim()) {
      setError('Write a message before sending.');
      return;
    }
    setSending(true);
    try {
      const res = await storageService.sendCommsWhatsapp({
        contactPhone: digits,
        contactName: effectiveName,
        bodyText: chatText.trim(),
      });
      setMessages((prev) => [...prev, res.message]);
      setSelectedPhone(res.message.contactPhone);
      setChatText('');
      setLastWaMeUrl(res.waMeUrl || buildSafeWaMeUrl(digits, res.message.bodyText));
      setNotice(
        res.message.status === 'sent'
          ? 'Message sent via Meta WhatsApp Cloud API.'
          : 'Saved locally — Meta Cloud API is not configured yet. Click "Open in WhatsApp" to send immediately from WhatsApp.',
      );
      onRefreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Unable to send WhatsApp message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Honest WhatsApp Connection Strip */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold ${
              status?.whatsappConfigured
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {status?.whatsappConfigured
              ? `Meta Cloud API Connected (${status.whatsappPhoneLabel || 'Active'})`
              : 'wa.me Instant Mode (Set WHATSAPP_ACCESS_TOKEN for Cloud API)'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMessages()}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Refresh WhatsApp chats"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {allowSend && (
            <button
              type="button"
              onClick={() => setNewChatOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {language === 'bn' ? 'নতুন হোয়াটসঅ্যাপ চ্যাট' : 'New WhatsApp Chat'}
            </button>
          )}
        </div>
      </div>

      {newChatOpen && (
        <div className="rounded-2xl border border-emerald-500/30 bg-[var(--surface-card)] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              Start WhatsApp Conversation
            </h3>
            <button
              type="button"
              onClick={() => setNewChatOpen(false)}
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]"
              aria-label="Close new chat panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label htmlFor="wa-new-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Contact Name
              </label>
              <input
                id="wa-new-name"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Client or Staff Name"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label htmlFor="wa-new-phone" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Mobile Number (BD / Intl)
              </label>
              <input
                id="wa-new-phone"
                type="tel"
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                placeholder="01711-000000"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleStartNewChat(draftPhone, draftName)}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              Open Chat
            </button>
          </div>
          {contactDirectory.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Quick Pick from CRM Leads &amp; Staff Directory
              </div>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {contactDirectory.slice(0, 18).map((c) => (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => handleStartNewChat(c.phone, c.label)}
                    className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[11px] font-medium text-[var(--text-primary)] hover:border-emerald-500/50"
                  >
                    {c.type}: {c.label} · {formatWaDigitsDisplay(c.phone)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <span>{notice}</span>
          {lastWaMeUrl && (
            <a
              href={lastWaMeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Open in WhatsApp
            </a>
          )}
        </div>
      )}

      {/* Split View: Chats + Transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden flex flex-col min-h-[420px]">
          <div className="p-3 border-b border-[var(--border-subtle)]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search WhatsApp contacts..."
                aria-label="Search WhatsApp contacts"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[500px] flex-1">
            {loading ? (
              <div className="p-8 text-center text-xs text-[var(--text-secondary)]">Loading conversations...</div>
            ) : threads.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageCircle className="w-7 h-7 mx-auto text-emerald-500 opacity-60" aria-hidden="true" />
                <div className="text-sm font-semibold text-[var(--text-primary)]">No WhatsApp chats yet</div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Click "New WhatsApp Chat" to message a client or staff member.
                </p>
              </div>
            ) : (
              threads.map((thread) => {
                const isActive = activeThread?.contactPhone === thread.contactPhone;
                return (
                  <button
                    key={thread.contactPhone}
                    type="button"
                    onClick={() => {
                      setSelectedPhone(thread.contactPhone);
                      setDraftPhone(thread.contactPhone);
                      setDraftName(thread.contactName);
                    }}
                    className={`w-full text-left p-3.5 transition space-y-1 ${
                      isActive
                        ? 'bg-emerald-500/10 border-l-4 border-l-emerald-500'
                        : 'hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">{thread.contactName}</span>
                      <span className="text-[10px] text-[var(--text-secondary)] shrink-0 whitespace-nowrap tabular-nums">
                        {formatShortTime(thread.latestMessage.createdAt)}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                      {formatWaDigitsDisplay(thread.contactPhone)}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {thread.latestMessage.bodyText}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-col min-h-[420px]">
          {effectivePhone ? (
            <>
              <div className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">{effectiveName}</div>
                  <div className="text-xs font-mono text-[var(--text-secondary)]">
                    {formatWaDigitsDisplay(effectivePhone)}
                  </div>
                </div>
                {quickWaUrl && (
                  <a
                    href={quickWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Open in WhatsApp
                  </a>
                )}
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px] bg-[var(--surface-canvas)]/40">
                {activeThread && activeThread.messages.length > 0 ? (
                  activeThread.messages.map((msg) => {
                    const isOutbound = msg.direction === 'outbound';
                    const badge = statusLabel(msg);
                    const msgWaUrl = buildSafeWaMeUrl(msg.contactPhone, msg.bodyText);
                    return (
                      <div key={msg.id} className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 space-y-1.5 border ${
                            isOutbound
                              ? 'bg-emerald-600/10 border-emerald-500/30 text-[var(--text-primary)]'
                              : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                          }`}
                        >
                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.bodyText}</p>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                            <span className="tabular-nums">{formatShortTime(msg.createdAt)}</span>
                            <span className={`px-1.5 py-0.5 rounded border font-semibold ${badge.className}`}>
                              {badge.text}
                            </span>
                            {isOutbound && msg.status === 'queued_local' && msgWaUrl && (
                              <a
                                href={msgWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                              >
                                Send via wa.me
                                <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-10 text-xs text-[var(--text-secondary)]">
                    No messages yet with {effectiveName}. Write below to send or launch WhatsApp.
                  </div>
                )}
              </div>

              {allowSend && (
                <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]">
                  <div className="px-3 pt-2.5">
                    <WhatsappTemplatesBar
                      language={language}
                      canManage={allowSend}
                      defaultClientName={effectiveName}
                      onInsertText={(text) =>
                        setChatText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                      }
                    />
                  </div>
                  <form onSubmit={handleSendWhatsapp} className="p-3 flex items-end gap-2">
                    <label htmlFor="wa-message-input" className="sr-only">
                      WhatsApp Message
                    </label>
                    <textarea
                      id="wa-message-input"
                      rows={2}
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (chatText.trim()) void handleSendWhatsapp(e);
                        }
                      }}
                      placeholder="Type WhatsApp message (Enter to send)..."
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] resize-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || !chatText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <SendHorizontal className="w-4 h-4" aria-hidden="true" />
                      {sending ? 'Sending' : 'Send'}
                    </button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 p-8">
              <MessageCircle className="w-8 h-8 text-emerald-500 opacity-50" aria-hidden="true" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">WhatsApp Business Hub</div>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm">
                Pick a conversation or click "New WhatsApp Chat" to message clients, suppliers, or staff directly from ERP.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
