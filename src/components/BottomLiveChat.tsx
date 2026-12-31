import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Send,
  AlertTriangle,
  X,
} from 'lucide-react';
import { ChatMessageRecord, Language } from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { canSendComms } from '../core/commsHub';
import { WhatsappTemplatesBar } from './WhatsappTemplatesBar';

interface BottomLiveChatProps {
  data: ErpBootstrapPayload;
  language: Language;
  sidebarOffsetClass?: string;
}

const CHANNELS = ['general', 'management', 'factory'] as const;

export const BottomLiveChat: React.FC<BottomLiveChatProps> = ({
  data,
  language,
  sidebarOffsetClass = 'lg:left-64',
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;

  const [expanded, setExpanded] = useState(false);
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>('general');
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [inputText, setInputText] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastSeenCount, setLastSeenCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadMessages = async () => {
    try {
      const res = await storageService.fetchChatMessages();
      const list = Array.isArray(res.messages) ? res.messages : [];
      setMessages(list);
      if (expanded) {
        setLastSeenCount(list.length);
        setUnreadCount(0);
      } else if (list.length > lastSeenCount) {
        setUnreadCount(list.length - lastSeenCount);
      }
    } catch {
      // keep existing messages during transient poll errors
    }
  };

  useEffect(() => {
    loadMessages();
    const timer = setInterval(loadMessages, 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  useEffect(() => {
    if (expanded) {
      setLastSeenCount(messages.length);
      setUnreadCount(0);
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [expanded, messages.length]);

  const handleToggle = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        setLastSeenCount(messages.length);
        setUnreadCount(0);
      }
      return next;
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setSending(true);
    setInputText('');

    try {
      const res = await storageService.sendChatMessage({ text: trimmed, channel });
      setMessages((prev) => [...prev, res.message]);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `Bottom Chat (${channel})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        actorId: viewer.id,
        actorRole: viewer.role,
        routedTo: `Live Channel #${channel}`,
        approvedBy: `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Broadcast Message',
        nextUser: 'Connected Team',
        status: 'Approved',
        progressPct: 100,
        reason: 'Message delivered via Bottom Live Chat tray.',
      });
    } catch (err: any) {
      setInputText(trimmed);
      setErrorMsg(`Failed + Reason: ${err?.message || 'Unable to send message'}`);
    } finally {
      setSending(false);
    }
  };

  const latestMessage = messages[messages.length - 1];
  const latestPreview = latestMessage
    ? `${latestMessage.isMdMessage || latestMessage.senderRole === 'MD' ? '👑 ' : ''}${latestMessage.senderName}: ${latestMessage.text}`
    : isBn
    ? 'কোনো নতুন বার্তা নেই · চ্যাট খুলতে ক্লিক করুন'
    : 'No new messages yet · Click to open live channel';

  const visibleMessages = messages.filter((m) => m.channel === channel || !m.channel);

  return (
    <div
      data-testid="bottom-live-chat"
      className={`fixed bottom-0 right-0 left-0 ${sidebarOffsetClass} z-30 print:hidden bg-[var(--surface-card)]/90 backdrop-blur-md border-t border-[var(--border-subtle)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] transition-all duration-200 ease-out flex flex-col ${
        expanded ? 'h-[38vh] min-h-[260px] max-h-[420px]' : 'h-[42px]'
      }`}
    >
      {/* Collapsed / Dock Header Bar (42px) */}
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        className="w-full h-[42px] px-4 flex items-center justify-between gap-3 hover:bg-[var(--surface-elevated)]/60 transition-colors shrink-0 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-[var(--brand-bright)] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
            {isBn ? 'লাইভ চ্যাট' : 'Live Chat'}
          </span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--surface-elevated)] text-[var(--brand-bright)] border border-[var(--border-subtle)] whitespace-nowrap">
            #{channel}
          </span>
          {unreadCount > 0 && (
            <span
              data-testid="bottom-chat-unread-badge"
              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--brand-primary)] text-white leading-none"
            >
              {unreadCount}
            </span>
          )}
          <span className="hidden sm:inline text-xs text-[var(--text-secondary)] truncate border-l border-[var(--border-subtle)] pl-2.5">
            {latestPreview}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[var(--text-secondary)]">
          <span className="hidden md:inline text-[11px]">
            {expanded ? (isBn ? 'লুকান' : 'Collapse') : isBn ? 'খুলুন' : 'Expand'}
          </span>
          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </div>
      </button>

      {/* Expanded Bottom Tray */}
      {expanded && (
        <div className="flex-1 flex flex-col min-h-0 border-t border-[var(--border-subtle)]">
          {/* Channel Tabs */}
          <div className="px-4 py-2 bg-[var(--surface-elevated)]/60 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              {CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold capitalize transition ${
                    channel === ch
                      ? 'bg-[var(--brand-primary)] text-white'
                      : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  #{ch}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[var(--text-secondary)] hidden sm:inline">
              {viewer.nameEn} ({viewer.role})
            </span>
          </div>

          {errorMsg && (
            <div className="mx-4 mt-2 px-3 py-1.5 rounded bg-red-500/10 border border-red-500/30 text-[11px] text-red-700 dark:text-red-300 flex items-center justify-between gap-2 shrink-0">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {errorMsg}
              </span>
              <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Message List */}
          <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-2.5">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                {isBn
                  ? `#${channel} চ্যানেলে কোনো বার্তা নেই। নিচে লিখুন।`
                  : `No messages in #${channel} yet. Start the conversation below.`}
              </div>
            ) : (
              visibleMessages.map((m) => {
                const isMe = m.senderId === viewer.id;
                const isMd = m.isMdMessage || m.senderRole === 'MD';
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] mb-0.5">
                      <span className={isMd ? 'font-bold text-amber-600 dark:text-amber-400' : 'font-semibold text-[var(--text-primary)]'}>
                        {isMd ? '👑 ' : ''}
                        {m.senderName}
                      </span>
                      <span className="font-mono">({m.senderRole})</span>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div
                      className={`max-w-lg px-3 py-1.5 rounded-lg text-xs ${
                        isMd
                          ? 'bg-amber-500/10 border border-amber-500/30 text-[var(--text-primary)] font-medium'
                          : isMe
                          ? 'bg-[var(--brand-primary)] text-white'
                          : 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSend}
            className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center gap-2 shrink-0"
          >
            <WhatsappTemplatesBar
              language={language}
              canManage={canSendComms(viewer)}
              compact
              onInsertText={(text) =>
                setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
              }
            />
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isBn
                  ? `#${channel} চ্যানেলে লিখুন...`
                  : `Message #${channel} as ${viewer.nameEn}...`
              }
              className="flex-1 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold disabled:opacity-50 transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isBn ? 'পাঠান' : 'Send'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
