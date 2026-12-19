import React, { useState, useEffect, useRef } from 'react';
import { ChatMessageRecord } from '../core/types';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { MessageSquare, Send, Crown, Shield, User, Phone, Briefcase, Building2, CheckCircle2, AlertCircle, X } from 'lucide-react';

interface LiveChatModuleViewProps {
  data: ErpBootstrapPayload;
  onUpdate?: (updated: ErpBootstrapPayload) => void;
}

export const LiveChatModuleView: React.FC<LiveChatModuleViewProps> = ({ data }) => {
  const viewer = data.viewer;
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [inputText, setInputText] = useState('');
  const [channel, setChannel] = useState('general');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Selected profile for Safe Work Profile popover
  const [selectedUser, setSelectedUser] = useState<SanitizedEmployee | null>(null);

  useEffect(() => {
    loadMessages();
    const interval = setInterval(loadMessages, 5000); // poll live chat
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
      // ignore
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const text = inputText;
    setInputText('');
    setLoading(true);

    try {
      const res = await storageService.sendChatMessage({ text, channel });
      setMessages((prev) => [...prev, res.message]);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `Send Chat Message (${channel})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'MinMax Live ERP Stream',
        approvedBy: viewer.role === 'MD' ? `${viewer.nameEn} (👑 MD Crown Verified)` : `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Broadcast Chat Message',
        nextUser: 'All Connected ERP Users',
        status: 'Approved',
        progressPct: 100,
        reason: 'Internal communication message broadcasted successfully.',
      });
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const handleOpenProfile = (senderName: string, senderId: string) => {
    const found = (data.employees || []).find((e: SanitizedEmployee) => e.id === senderId || e.nameEn === senderName);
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
        role: senderName.includes('Managing Director') || senderName.includes('MD') ? 'MD' : 'STAFF',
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

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 h-[calc(100vh-7rem)] flex flex-col">
      {/* Header */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-800 to-indigo-950 border border-zinc-800 rounded-2xl p-4 md:p-6 mb-4 text-white shadow-xl flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Role-Aware Live Chat (Step 5)</h1>
            <p className="text-xs text-zinc-400">
              MinMax Rack Industry Ltd. secure internal communication stream with 👑 MD Crown badge & unit tags (HQ / Factory).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {['general', 'management', 'factory'].map((ch) => (
            <button
              key={ch}
              onClick={() => setChannel(ch)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition ${
                channel === ch
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              #{ch}
            </button>
          ))}
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 overflow-y-auto space-y-4 shadow-inner mb-4">
        {messages.filter((m) => m.channel === channel || !m.channel).length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-500">
            <MessageSquare className="w-12 h-12 mb-2 text-zinc-700" />
            <p className="text-sm font-medium">No messages in #{channel} yet. Start the conversation below!</p>
          </div>
        ) : (
          messages
            .filter((m) => m.channel === channel || !m.channel)
            .map((m) => {
              const isMe = m.senderId === viewer.id;
              const isMd = m.isMdMessage || m.senderRole === 'MD';
              const unitTag = m.senderDepartment?.toLowerCase().includes('factory') || m.senderDepartment?.toLowerCase().includes('production') || m.senderDepartment?.toLowerCase().includes('qc') ? 'Factory' : 'HQ';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <button
                      onClick={() => handleOpenProfile(m.senderName, m.senderId)}
                      className={`text-xs font-semibold flex items-center gap-1.5 hover:underline ${
                        isMd ? 'text-amber-400 font-bold' : 'text-zinc-300'
                      }`}
                    >
                      {isMd && <span className="text-sm" title="MD Crown">👑</span>}
                      <span>{m.senderName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 font-normal">
                        {m.senderRole}
                      </span>
                    </button>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/60 font-medium">
                      {unitTag}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div
                    className={`max-w-xl rounded-2xl px-4 py-3 text-sm shadow ${
                      isMd
                        ? 'bg-gradient-to-r from-amber-950/40 via-zinc-900 to-indigo-950/50 border border-amber-500/40 text-amber-100 font-medium'
                        : isMe
                        ? 'bg-indigo-600 text-white rounded-br-none'
                        : 'bg-zinc-800 text-zinc-200 rounded-bl-none border border-zinc-700/60'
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
      <form onSubmit={handleSend} className="flex items-center gap-3 bg-zinc-900 border border-zinc-800 p-2.5 rounded-2xl shadow-lg shrink-0">
        <input
          type="text"
          value={inputText}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInputText(e.target.value)}
          placeholder={`Message #${channel} as ${viewer.nameEn} (${viewer.role})...`}
          className="flex-1 bg-transparent border-none px-3 py-2 text-white text-sm focus:outline-none placeholder-zinc-500"
        />
        <button
          type="submit"
          disabled={loading || !inputText.trim()}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white p-2.5 rounded-xl transition shadow flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Safe Work Profile Modal / Popover */}
      {selectedUser && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <button
              onClick={() => setSelectedUser(null)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-4 mb-4 pb-4 border-b border-zinc-800">
              <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 text-xl font-bold">
                {selectedUser.nameEn.charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-white">{selectedUser.nameEn}</h3>
                  {selectedUser.role === 'MD' && <span title="MD Crown">👑</span>}
                </div>
                <p className="text-xs text-indigo-400">{selectedUser.positionTitleEn || selectedUser.role}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm text-zinc-300">
              <div className="flex items-center justify-between py-2 border-b border-zinc-800/60">
                <span className="text-zinc-500 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-400" /> Unit / Location
                </span>
                <span className="font-medium text-white">{selectedUser.location || 'MinMax HQ & Factory'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-zinc-800/60">
                <span className="text-zinc-500 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-indigo-400" /> Role Level
                </span>
                <span className="font-medium text-indigo-300">{selectedUser.role}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-zinc-800/60">
                <span className="text-zinc-500 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-indigo-400" /> Phone / Extension
                </span>
                <span className="font-medium text-white">{selectedUser.phone || '+880 1700-000000'}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-zinc-500 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Active Status
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-xs border border-emerald-800/60">
                  {selectedUser.status}
                </span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-zinc-800 bg-zinc-800/40 p-3 rounded-xl text-xs text-zinc-400 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Private HR records, salaries, and security deposits are strictly guarded by enterprise privacy controls.</span>
            </div>

            <button
              onClick={() => setSelectedUser(null)}
              className="w-full mt-4 bg-zinc-800 hover:bg-zinc-700 text-white py-2.5 rounded-xl text-xs font-semibold transition"
            >
              Close Profile
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
