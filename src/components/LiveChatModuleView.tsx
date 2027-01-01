import React, { useState, useEffect, useRef } from 'react';
import { ChatMessageRecord, Language } from '../core/types';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { canSendComms } from '../core/commsHub';
import { WhatsappTemplatesSidebar } from './WhatsappTemplatesSidebar';
import {
  MessageSquare,
  Send,
  Shield,
  Sparkles,
  Phone,
  Briefcase,
  Building2,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';

interface LiveChatModuleViewProps {
  data: ErpBootstrapPayload;
  language?: Language;
  onUpdate?: (updated: ErpBootstrapPayload) => void;
}

export const LiveChatModuleView: React.FC<LiveChatModuleViewProps> = ({
  data,
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [inputText, setInputText] = useState('');
  const [channel, setChannel] = useState('general');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [selectedUser, setSelectedUser] = useState<SanitizedEmployee | null>(null);
  const [templatesDrawerOpen, setTemplatesDrawerOpen] = useState(false);
  const [isComposerGlowing, setIsComposerGlowing] = useState(false);
  const [lastInsertedName, setLastInsertedName] = useState<string | null>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const glowTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (glowTimerRef.current) window.clearTimeout(glowTimerRef.current);
    };
  }, []);

  useEffect(() => {
    loadMessages();
    const interval = setInterval(loadMessages, 5000);
    return () => clearInterval(interval);
  }, [channel]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadMessages = async () => {
    try {
      const res = await storageService.fetchChatMessages();
      setMessages(res.messages || []);
    } catch {
      // keep existing messages during transient poll errors
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;

    setErrorMsg(null);
    setInputText('');
    setLoading(true);

    try {
      const res = await storageService.sendChatMessage({ text: trimmed, channel });
      setMessages((prev) => [...prev, res.message]);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `Send Chat Message (${channel})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'MinMax Live ERP Stream',
        approvedBy:
          viewer.role === 'MD'
            ? `${viewer.nameEn} (MD Verified)`
            : `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Broadcast Chat Message',
        nextUser: 'All Connected ERP Users',
        status: 'Approved',
        progressPct: 100,
        reason: 'Internal communication message broadcasted successfully.',
      });
    } catch (err: any) {
      setInputText(trimmed);
      const reason = err?.message || 'Unable to deliver message to live stream';
      setErrorMsg(`Failed + Reason: ${reason}`);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `Send Chat Message (${channel})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'MinMax Live ERP Stream',
        approvedBy: 'Delivery Failed',
        actionTaken: 'Broadcast Chat Message',
        nextUser: `${viewer.nameEn} (${viewer.role})`,
        status: 'Failed',
        progressPct: 25,
        reason,
      });
    } finally {
      setLoading(false);
    }
  };

  const resolveUnitTag = (m: ChatMessageRecord): 'Factory' | 'HQ' => {
    const emp = (data.employees || []).find((e: SanitizedEmployee) => e.id === m.senderId);
    const haystack = `${m.senderDepartment || ''} ${emp?.location || ''}`.toLowerCase();
    if (
      haystack.includes('factory') ||
      haystack.includes('gazipur') ||
      haystack.includes('plant') ||
      haystack.includes('production') ||
      haystack.includes('quality') ||
      haystack.includes('qc') ||
      haystack.includes('store')
    ) {
      return 'Factory';
    }
    return 'HQ';
  };

  const handleOpenProfile = (senderName: string, senderId: string) => {
    const found = (data.employees || []).find(
      (e: SanitizedEmployee) => e.id === senderId || e.nameEn === senderName
    );
    if (found) {
      setSelectedUser(found);
    } else {
      setSelectedUser({
        id: senderId || 'emp-unknown',
        companyId: data.activeCompanyId,
        employeeCode: 'MM-ERP-099',
        nameEn: senderName,
        nameBn: senderName,
        email: 'internal.staff@minmaxbd.net',
        phone: '+880 1700-000000',
        departmentId: 'dept-hq',
        subDepartmentId: null,
        positionTitleEn: 'ERP Staff',
        positionTitleBn: 'স্টাফ',
        role:
          senderName.includes('Managing Director') || senderName.includes('MD')
            ? 'MD'
            : 'STAFF',
        supervisorId: null,
        joinDate: '2024-01-01',
        status: 'active',
        onLeave: false,
        delegateEmployeeId: null,
        leaveBalanceDays: 14,
        salaryBdt: 0,
        bankAccountMasked: '******',
        nidMasked: '**********',
        location: 'HQ Dhaka',
        kpiScore: 92,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        syncStatus: 'synced',
        compensationRedacted: true,
      });
    }
  };

  const visibleMessages = messages.filter((m) => m.channel === channel || !m.channel);

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col gap-4">
      {/* Header */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-4 md:p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--brand-bright)]">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold tracking-tight text-[var(--text-primary)]">
              {isBn ? 'রোল-অ্যাওয়ার লাইভ চ্যাট' : 'Role-Aware Live Chat'}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {isBn
                ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড অভ্যন্তরীণ যোগাযোগ চ্যানেল (HQ / Factory ট্যাগসহ)।'
                : 'MinMax Rack Industry Ltd. internal communication stream with MD Crown badge and HQ / Factory unit tags.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {['general', 'management', 'factory'].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                channel === ch
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              #{ch}
            </button>
          ))}
          <button
            type="button"
            data-testid="toggle-wa-templates-sidebar-btn"
            aria-expanded={templatesDrawerOpen}
            onClick={() => setTemplatesDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              templatesDrawerOpen
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isBn ? 'হোয়াটসঅ্যাপ টেমপ্লেট' : 'WA Templates'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 px-4 py-2.5 rounded-lg flex items-center justify-between gap-3 text-xs font-medium shrink-0">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Layout: Message Stream + Dedicated WhatsApp Templates Sidebar Drawer */}
      <div className="flex-1 flex min-h-0">
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          {/* Message Stream */}
          <div className="flex-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-4 overflow-y-auto space-y-4 shadow-sm">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-[var(--text-secondary)]">
                <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm font-medium">
                  {isBn
                    ? `#${channel} চ্যানেলে এখনো কোনো বার্তা নেই।`
                    : `No messages in #${channel} yet. Start the conversation below.`}
                </p>
              </div>
            ) : (
              visibleMessages.map((m) => {
                const isMe = m.senderId === viewer.id;
                const isMd = m.isMdMessage || m.senderRole === 'MD';
                const unitTag = resolveUnitTag(m);
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenProfile(m.senderName, m.senderId)}
                        className={`text-xs font-semibold flex items-center gap-1.5 hover:underline ${
                          isMd
                            ? 'text-amber-600 dark:text-amber-400 font-bold'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {isMd && (
                          <span className="text-sm" title="MD Crown">
                            👑
                          </span>
                        )}
                        <span>{m.senderName}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-normal">
                          {m.senderRole}
                        </span>
                      </button>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] border border-[var(--border-subtle)] font-medium">
                        {unitTag}
                      </span>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div
                      className={`max-w-xl rounded-xl px-4 py-2.5 text-sm shadow-xs ${
                        isMd
                          ? 'bg-amber-500/10 border border-amber-500/30 text-[var(--text-primary)] font-medium'
                          : isMe
                          ? 'bg-[var(--brand-primary)] text-white rounded-br-xs'
                          : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] rounded-bl-xs border border-[var(--border-subtle)]'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <div className="shrink-0 space-y-1.5">
            {lastInsertedName && (
              <div
                data-testid="livechat-insert-toast"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 w-fit"
              >
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {isBn
                    ? `টেমপ্লেট বসানো হয়েছে: ${lastInsertedName}`
                    : `Inserted: ${lastInsertedName}`}
                </span>
              </div>
            )}
            <form
              onSubmit={handleSend}
              data-testid="livechat-composer-form"
              data-glowing={isComposerGlowing ? 'true' : 'false'}
              className={`bg-[var(--surface-card)] border border-[var(--border-subtle)] p-2.5 rounded-xl shadow-sm flex items-center gap-2.5 transition-colors ${
                isComposerGlowing ? 'mm-composer-glow' : ''
              }`}
            >
              <input
                ref={chatInputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  isBn
                    ? `#${channel} চ্যানেলে বার্তা লিখুন...`
                    : `Message #${channel} as ${viewer.nameEn} (${viewer.role})...`
                }
                className="flex-1 bg-transparent border-none px-3 py-1.5 text-[var(--text-primary)] text-sm focus:outline-none placeholder:text-[var(--text-secondary)]"
              />
              <button
                type="submit"
                disabled={loading || !inputText.trim()}
                aria-label="Send message"
                className="bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 text-white px-3.5 py-2 rounded-lg transition shadow-sm flex items-center gap-1.5 text-xs font-semibold"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{isBn ? 'পাঠান' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>

        <WhatsappTemplatesSidebar
          open={templatesDrawerOpen}
          onClose={() => setTemplatesDrawerOpen(false)}
          language={language}
          canManage={canSendComms(viewer)}
          onInsertTemplate={(text, templateName) => {
            setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
            if (glowTimerRef.current) window.clearTimeout(glowTimerRef.current);
            setIsComposerGlowing(false);
            setLastInsertedName(templateName);
            requestAnimationFrame(() => {
              setIsComposerGlowing(true);
              chatInputRef.current?.focus();
            });
            glowTimerRef.current = window.setTimeout(() => {
              setIsComposerGlowing(false);
              setLastInsertedName(null);
            }, 1600);
          }}
        />
      </div>

      {/* Safe Work Profile Modal */}
      {selectedUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl w-full max-w-md p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              aria-label="Close profile"
              className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-4 mb-4 pb-4 border-b border-[var(--border-subtle)]">
              <div className="w-12 h-12 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--brand-bright)] text-lg font-bold">
                {selectedUser.nameEn.charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {selectedUser.nameEn}
                  </h3>
                  {selectedUser.role === 'MD' && <span title="MD Crown">👑</span>}
                </div>
                <p className="text-xs text-[var(--brand-bright)]">
                  {selectedUser.positionTitleEn || selectedUser.role}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-[var(--text-primary)]">
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[var(--brand-bright)]" />{' '}
                  {isBn ? 'ইউনিট / অবস্থান' : 'Unit / Location'}
                </span>
                <span className="font-medium">
                  {selectedUser.location || 'MinMax HQ & Factory'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)] flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[var(--brand-bright)]" />{' '}
                  {isBn ? 'পদমর্যাদা' : 'Role Level'}
                </span>
                <span className="font-medium text-[var(--brand-bright)]">
                  {selectedUser.role}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)] flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[var(--brand-bright)]" />{' '}
                  {isBn ? 'ফোন / এক্সটেনশন' : 'Phone / Extension'}
                </span>
                <span className="font-medium">
                  {selectedUser.phone || '+880 1700-000000'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[var(--text-secondary)] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />{' '}
                  {isBn ? 'অবস্থা' : 'Active Status'}
                </span>
                <span className="px-2.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  {selectedUser.status}
                </span>
              </div>
            </div>

            <div className="mt-5 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-3 rounded-lg text-xs text-[var(--text-secondary)] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              <span>
                {isBn
                  ? 'ব্যক্তিগত এইচআর তথ্য ও বেতন এন্টারপ্রাইজ প্রাইভেসি দ্বারা সুরক্ষিত।'
                  : 'Private HR records, salaries, and security deposits are strictly guarded by enterprise privacy controls.'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="w-full mt-4 bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] py-2 rounded-lg text-xs font-semibold transition"
            >
              {isBn ? 'বন্ধ করুন' : 'Close Profile'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
