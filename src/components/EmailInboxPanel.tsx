import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Inbox,
  Mail,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { ErpBootstrapPayload } from '../services/storageService';
import {
  getWorkspaceAccessToken,
  googleSignIn,
  initWorkspaceAuth,
} from '../lib/firebase';
import {
  getGmailThreadMessages,
  listGmailMessages,
  sendGmailMessage,
  WorkspaceApiError,
} from '../lib/workspaceApi';
import {
  buildProjectEmailQuery,
  buildReplySubject,
  ParsedGmailMessageDetail,
  ParsedGmailMessageSummary,
  validateGmailSendInput,
} from '../lib/workspaceValidation';

interface EmailInboxPanelProps {
  data: ErpBootstrapPayload;
  accessToken?: string | null;
  googleUser?: User | null;
  onAuthChanged?: (user: User | null, token: string | null) => void;
  title?: string;
}

interface PendingEmailSend {
  mode: 'send' | 'reply';
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

export const EmailInboxPanel: React.FC<EmailInboxPanelProps> = ({
  data,
  accessToken: controlledToken,
  googleUser: controlledUser,
  onAuthChanged,
  title = 'Project Email Inbox (Gmail API)',
}) => {
  const isControlled = controlledToken !== undefined;
  const [internalUser, setInternalUser] = useState<User | null>(null);
  const [internalToken, setInternalToken] = useState<string | null>(() => getWorkspaceAccessToken());

  const activeToken = isControlled ? controlledToken : internalToken;
  const activeUser = isControlled ? controlledUser ?? null : internalUser;

  const [signingIn, setSigningIn] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [projectFilterKeyword, setProjectFilterKeyword] = useState('');
  const [searchText, setSearchText] = useState('');
  const [messages, setMessages] = useState<ParsedGmailMessageSummary[]>([]);
  const [selectedMsg, setSelectedMsg] = useState<ParsedGmailMessageSummary | null>(null);
  const [threadMessages, setThreadMessages] = useState<ParsedGmailMessageDetail[]>([]);
  const [panelMode, setPanelMode] = useState<'reader' | 'compose'>('compose');

  // Compose state
  const [composeProjectRef, setComposeProjectRef] = useState('');
  const [emailTo, setEmailTo] = useState(() => data.quoteTrackers[0]?.customerEmail || data.leads[0]?.email || '');
  const [emailSubject, setEmailSubject] = useState(() => {
    const q = data.quoteTrackers[0];
    return q ? `${q.quoteNumber}: ${q.projectTitle}` : 'MinMax Rack Project Update & Quotation';
  });
  const [emailBody, setEmailBody] = useState(
    'Dear Partner,\n\nSharing an update on your industrial storage & racking project schedule with MinMax Family. Please reply directly to this thread with your confirmation or site inspection timing.\n\nBest regards,\nMinMax Family Engineering'
  );

  // Reply state
  const [replyBody, setReplyBody] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingEmailSend | null>(null);

  useEffect(() => {
    if (isControlled) return;
    const unsub = initWorkspaceAuth(
      (u, tok) => {
        setInternalUser(u);
        setInternalToken(tok);
      },
      () => {
        setInternalUser(null);
        setInternalToken(null);
      }
    );
    return unsub;
  }, [isControlled]);

  const projectFilters = useMemo(() => {
    const quoteOptions = data.quoteTrackers.slice(0, 6).map((q) => ({
      id: `q-${q.id}`,
      keyword: q.quoteNumber,
      label: `${q.quoteNumber} · ${q.customerName}`,
      email: q.customerEmail,
      subject: `${q.quoteNumber}: ${q.projectTitle}`,
    }));
    const leadOptions = data.leads.slice(0, 6).map((l) => ({
      id: `l-${l.id}`,
      keyword: l.leadNumber,
      label: `${l.leadNumber} · ${l.companyName || l.name}`,
      email: l.email,
      subject: `${l.leadNumber}: ${l.productInterest || 'Racking Inquiry'}`,
    }));
    return [...quoteOptions, ...leadOptions];
  }, [data.leads, data.quoteTrackers]);

  async function connectOrReauthorizeGmail(incremental = false) {
    setSigningIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await googleSignIn(
        incremental
          ? {
              incrementalScopes: [
                'https://www.googleapis.com/auth/gmail.readonly',
                'https://www.googleapis.com/auth/gmail.send',
              ],
              includeGrantedScopes: true,
              reauthorizeServiceKey: 'gmail',
            }
          : undefined
      );
      if (!isControlled) {
        setInternalUser(res.user);
        setInternalToken(res.accessToken);
      }
      onAuthChanged?.(res.user, res.accessToken);
      setNeedsReauth(false);
      setStatusMsg(`Connected Gmail for ${res.user.email}.`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSigningIn(false);
    }
  }

  function handleApiErr(err: unknown) {
    const typed = err as WorkspaceApiError;
    if (typed.isInsufficientScope) setNeedsReauth(true);
    setErrorMsg(typed.message || 'Gmail API request failed.');
  }

  async function loadInbox(overrideProjectKeyword?: string) {
    if (!activeToken) {
      setNeedsReauth(true);
      setErrorMsg('Sign in with Google to load your Gmail inbox.');
      return;
    }
    setLoadingList(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const kw = overrideProjectKeyword !== undefined ? overrideProjectKeyword : projectFilterKeyword;
      const q = buildProjectEmailQuery(kw, searchText);
      const list = await listGmailMessages(activeToken, q);
      setMessages(list);
      setStatusMessageSafe(
        list.length > 0
          ? `Loaded ${list.length} email(s)${kw ? ` matching "${kw}"` : ''}.`
          : 'No matching emails found in Gmail.'
      );
    } catch (err) {
      handleApiErr(err);
    } finally {
      setLoadingList(false);
    }
  }

  function setStatusMessageSafe(msg: string) {
    setStatusMsg(msg);
  }

  async function openMessageThread(msg: ParsedGmailMessageSummary) {
    if (!activeToken) {
      setNeedsReauth(true);
      return;
    }
    setSelectedMsg(msg);
    setPanelMode('reader');
    setReplyBody('');
    setLoadingThread(true);
    setErrorMsg(null);
    try {
      const threadMsgs = await getGmailThreadMessages(activeToken, msg.threadId || msg.id);
      setThreadMessages(threadMsgs);
    } catch (err) {
      handleApiErr(err);
    } finally {
      setLoadingThread(false);
    }
  }

  function handleSelectComposeProject(filterId: string) {
    setComposeProjectRef(filterId);
    const match = projectFilters.find((f) => f.id === filterId);
    if (match) {
      if (match.email) setEmailTo(match.email);
      setEmailSubject(match.subject);
    }
  }

  function queueSendEmail() {
    const check = validateGmailSendInput({
      to: emailTo,
      subject: emailSubject,
      body: emailBody,
    });
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setErrorMsg(null);
    setPendingConfirm({
      mode: 'send',
      to: check.data.to,
      subject: check.data.subject,
      body: check.data.body,
    });
  }

  function queueReplyEmail() {
    const lastInThread = threadMessages[threadMessages.length - 1] ?? selectedMsg;
    if (!lastInThread) return;
    const toAddr = lastInThread.replyToAddress || selectedMsg?.replyToAddress || '';
    const replySubj = buildReplySubject(lastInThread.subject || selectedMsg?.subject || '');
    const check = validateGmailSendInput({
      to: toAddr,
      subject: replySubj,
      body: replyBody,
    });
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    const referencesChain = [lastInThread.referencesHeader, lastInThread.messageIdHeader]
      .filter(Boolean)
      .join(' ')
      .trim();
    setErrorMsg(null);
    setPendingConfirm({
      mode: 'reply',
      to: check.data.to,
      subject: check.data.subject,
      body: check.data.body,
      threadId: selectedMsg?.threadId || lastInThread.threadId,
      inReplyTo: lastInThread.messageIdHeader || undefined,
      references: referencesChain || undefined,
    });
  }

  async function confirmAndSend() {
    if (!pendingConfirm || !activeToken) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setSending(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await sendGmailMessage(activeToken, {
        to: action.to,
        subject: action.subject,
        body: action.body,
        threadId: action.threadId,
        inReplyTo: action.inReplyTo,
        references: action.references,
      });
      if (action.mode === 'reply' && selectedMsg) {
        setReplyBody('');
        const refreshed = await getGmailThreadMessages(activeToken, selectedMsg.threadId || selectedMsg.id);
        setThreadMessages(refreshed);
        setStatusMsg(`Reply sent to ${action.to}.`);
      } else {
        setStatusMsg(`Email sent to ${action.to}.`);
      }
    } catch (err) {
      handleApiErr(err);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
              {title}
            </h2>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {activeUser
              ? `Connected Gmail: ${activeUser.email} — read, search, compose, and reply to project threads inside MinMax ERP.`
              : 'Connect your Google account to read, send, and reply to project-related emails directly inside MinMax ERP.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPanelMode('compose');
              setSelectedMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold border transition-colors ${
              panelMode === 'compose'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <PenSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Compose Email</span>
          </button>

          {activeToken ? (
            <button
              type="button"
              disabled={loadingList}
              onClick={() => loadInbox()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{loadingList ? 'Loading...' : 'Load Inbox'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => connectOrReauthorizeGmail(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-accent)] text-white font-semibold disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{signingIn ? 'Connecting...' : 'Sign in to Gmail'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Project Filter + Search Bar */}
      <div className="flex flex-col md:flex-row gap-2">
        <select
          aria-label="Filter inbox by ERP project"
          value={projectFilterKeyword}
          onChange={(e) => {
            const val = e.target.value;
            setProjectFilterKeyword(val);
            if (activeToken) {
              void loadInbox(val);
            }
          }}
          className="md:w-64 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
        >
          <option value="">All Inbox Messages</option>
          {projectFilters.map((f) => (
            <option key={f.id} value={f.keyword}>
              Project: {f.label}
            </option>
          ))}
        </select>
        <div className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search Gmail messages"
              placeholder="Search Gmail subject, sender, or project code (e.g. QT-2026)..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && activeToken) {
                  void loadInbox();
                }
              }}
              className="w-full pl-8 pr-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
            />
          </div>
          <button
            type="button"
            disabled={!activeToken || loadingList}
            onClick={() => loadInbox()}
            className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
          >
            Search
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="p-2.5 rounded border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {needsReauth && (
            <button
              type="button"
              onClick={() => connectOrReauthorizeGmail(true)}
              className="px-2.5 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold"
            >
              Re-authorize Gmail
            </button>
          )}
        </div>
      )}

      {/* Split Pane: Inbox List (left) + Thread Reader / Compose (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
        {/* Left: Message List */}
        <div className="lg:col-span-5 rounded-md border border-zinc-200 dark:border-zinc-800 flex flex-col max-h-[460px] overflow-hidden">
          <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between font-semibold text-zinc-700 dark:text-zinc-300">
            <span>Inbox Threads ({messages.length})</span>
            {projectFilterKeyword && (
              <button
                type="button"
                onClick={() => {
                  setProjectFilterKeyword('');
                  if (activeToken) void loadInbox('');
                }}
                className="text-[11px] text-[var(--brand-interactive)] hover:underline"
              >
                Clear Filter
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 overflow-y-auto flex-1">
            {messages.length === 0 ? (
              <div className="p-6 text-center text-zinc-500 space-y-2">
                <Mail className="w-6 h-6 mx-auto opacity-50" aria-hidden="true" />
                <div>
                  {activeToken
                    ? 'Click "Load Inbox" or search by project code to fetch emails.'
                    : 'Sign in with Google above to view your inbox threads.'}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isSelected = selectedMsg?.id === m.id && panelMode === 'reader';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openMessageThread(m)}
                    className={`w-full text-left p-3 space-y-1 transition-colors ${
                      isSelected
                        ? 'bg-[var(--brand-primary)]/10 border-l-2 border-[var(--brand-primary)]'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {m.subject}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{m.from}</div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                      {m.snippet}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Thread Reader + Reply OR Compose */}
        <div className="lg:col-span-7 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col space-y-3">
          {panelMode === 'reader' && selectedMsg ? (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-50">
                    {selectedMsg.subject}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500 truncate mt-0.5">
                    Thread ID: {selectedMsg.threadId} · From: {selectedMsg.from}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPanelMode('compose')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                  <span>New Email</span>
                </button>
              </div>

              {loadingThread ? (
                <div className="py-8 text-center text-zinc-500">Loading thread messages...</div>
              ) : (
                <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                  {(threadMessages.length > 0 ? threadMessages : [selectedMsg as ParsedGmailMessageDetail]).map(
                    (tm) => (
                      <div
                        key={tm.id}
                        className="p-3 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-zinc-200 dark:border-zinc-800 pb-1">
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                            {tm.from}
                          </span>
                          <span className="font-mono text-zinc-500">{tm.date}</span>
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                          {tm.bodyText || tm.snippet || '(No plain text content)'}
                        </pre>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Inline Reply Box */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-zinc-200">
                  <Reply className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>
                    Reply to {threadMessages[threadMessages.length - 1]?.replyToAddress || selectedMsg.replyToAddress || selectedMsg.from}
                  </span>
                </div>
                <textarea
                  rows={3}
                  aria-label="Reply email message"
                  placeholder="Write your reply to this project thread..."
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={sending || !activeToken || !replyBody.trim()}
                    onClick={queueReplyEmail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                  >
                    <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{sending ? 'Sending...' : 'Send Reply'}</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                <div className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-50">
                  Compose Project Email
                </div>
                <select
                  aria-label="Prefill from ERP project record"
                  value={composeProjectRef}
                  onChange={(e) => handleSelectComposeProject(e.target.value)}
                  className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-[11px]"
                >
                  <option value="">Prefill from ERP Quote / Lead...</option>
                  {projectFilters.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block">
                <span className="text-zinc-500">To</span>
                <input
                  type="email"
                  placeholder="client@company.com"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
              </label>

              <label className="block">
                <span className="text-zinc-500">Subject</span>
                <input
                  type="text"
                  placeholder="Project reference & subject"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
              </label>

              <label className="block">
                <span className="text-zinc-500">Message Body</span>
                <textarea
                  rows={5}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-zinc-500">
                  Requires confirmation before sending from your connected Gmail account.
                </span>
                <button
                  type="button"
                  disabled={sending || !activeToken || !emailTo.trim()}
                  onClick={queueSendEmail}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{sending ? 'Sending...' : 'Send via Gmail'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Send / Reply Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm ${pendingConfirm.mode === 'reply' ? 'Reply' : 'Email Send'}`}
        >
          <div className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
                  {pendingConfirm.mode === 'reply'
                    ? `Send Reply to ${pendingConfirm.to}?`
                    : `Send Email to ${pendingConfirm.to}?`}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  Subject: &ldquo;{pendingConfirm.subject}&rdquo;. Sends immediately via Gmail API on your behalf.
                </p>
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
                onClick={confirmAndSend}
                className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold"
              >
                {pendingConfirm.mode === 'reply' ? 'Confirm Reply' : 'Confirm Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
