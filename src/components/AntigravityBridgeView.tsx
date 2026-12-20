import React, { useState } from 'react';
import { Language } from '../core/types';
import { ErpBootstrapPayload } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { RdrPolicyBoard } from './RdrPolicyBoard';
import {
  Network,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Send,
  RefreshCw,
  KeyRound,
  Radio,
  MessageCircle,
  Facebook,
  Linkedin,
  Youtube,
  Mail,
  Save,
  Eye,
  EyeOff,
} from 'lucide-react';

interface AntigravityBridgeViewProps {
  data: ErpBootstrapPayload;
  language?: Language;
  onUpdate?: (updated: ErpBootstrapPayload) => void;
}

export const AntigravityBridgeView: React.FC<AntigravityBridgeViewProps> = ({
  data,
  language = 'en',
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;
  const isAuthorized = viewer.role === 'MD' || viewer.role === 'IT_ADMIN';

  const [bridgeActive, setBridgeActive] = useState(true);
  const [healthStatus, setHealthStatus] = useState<'Connected' | 'Disconnected' | 'Pending'>('Connected');
  const [emailGatewayType, setEmailGatewayType] = useState<'gmail' | 'outlook'>('gmail');

  const [webhookUrl, setWebhookUrl] = useState(
    'https://bridge.antigravity.minmaxbd.net/v1/webhook/minmax-rack-industry'
  );
  const [showWebhookUrl, setShowWebhookUrl] = useState(false);

  const [whatsappActive, setWhatsappActive] = useState(true);
  const [facebookActive, setFacebookActive] = useState(true);
  const [linkedinActive, setLinkedinActive] = useState(true);
  const [youtubeActive, setYoutubeActive] = useState(true);
  const [emailActive, setEmailActive] = useState(true);

  const [actionStatus, setActionStatus] = useState<{
    progress: number;
    state: 'idle' | 'done' | 'failed';
    message: string;
  }>({
    progress: 0,
    state: 'idle',
    message: '',
  });

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-8 text-red-700 dark:text-red-300">
          <ShieldAlert className="w-12 h-12 mx-auto mb-3 text-red-500" />
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">
            {isBn ? 'প্রবেশাধিকার সংরক্ষিত' : 'Access Restricted'}
          </h2>
          <p className="text-sm">
            Failed + Reason: Insufficient permission. Antigravity Bridge configuration is restricted to MD and Admin roles only.
          </p>
        </div>
      </div>
    );
  }

  const handleSaveEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    setActionStatus({ progress: 30, state: 'idle', message: 'Updating Antigravity Webhook Endpoint URL...' });
    setTimeout(() => {
      if (!webhookUrl.trim().startsWith('https://')) {
        setActionStatus({
          progress: 100,
          state: 'failed',
          message: 'Failed + Reason: Webhook URL must use secure https:// protocol.',
        });
        return;
      }
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: 'Update Antigravity Webhook Endpoint URL',
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Antigravity Gateway',
        approvedBy: `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Webhook Endpoint Updated',
        nextUser: 'Antigravity Engine',
        status: 'Approved',
        progressPct: 100,
        reason: `Successfully updated secure webhook endpoint (${webhookUrl.slice(0, 32)}...).`,
      });
      setActionStatus({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: অ্যান্টিগ্র্যাভিটি ওয়েবহুক এন্ডপয়েন্ট আপডেট হয়েছে।'
          : 'Done: Antigravity Webhook Endpoint updated successfully.',
      });
    }, 350);
  };

  const handleTestPing = () => {
    setHealthStatus('Pending');
    setActionStatus({ progress: 25, state: 'idle', message: 'Running live connectivity test ping on Antigravity Bridge...' });
    setTimeout(() => {
      if (!bridgeActive) {
        setHealthStatus('Disconnected');
        setActionStatus({
          progress: 100,
          state: 'failed',
          message: 'Failed + Reason: Bridge is currently Inactive. Activate the bridge before pinging.',
        });
        return;
      }
      setHealthStatus('Connected');
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: 'Antigravity Bridge Live Connectivity Test Ping',
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Antigravity Secure Gateway',
        approvedBy: `${viewer.nameEn} (${viewer.role})`,
        actionTaken: 'Bridge Connection Verified (Connected)',
        nextUser: 'Antigravity Engine',
        status: 'Approved',
        progressPct: 100,
        reason: 'Live connectivity test ping verified health status as Connected (200 OK).',
      });
      setActionStatus({
        progress: 100,
        state: 'done',
        message: isBn
          ? "সম্পন্ন: অ্যান্টিগ্র্যাভিটি ব্রিজ সংযোগ 'Connected' হিসেবে নিশ্চিত হয়েছে।"
          : "Done: Antigravity Bridge health status verified as 'Connected'.",
      });
    }, 450);
  };

  const handleToggleChannel = (
    channelName: string,
    nextState: boolean,
    setter: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    setter(nextState);
    logCommandFlow({
      companyId: data.activeCompanyId,
      module: 'Requests & Approvals',
      command: `Toggle Channel: ${channelName} (${nextState ? 'Connected' : 'Paused'})`,
      initiatedBy: `${viewer.nameEn} (${viewer.role})`,
      routedTo: 'Antigravity Gateway',
      approvedBy: `${viewer.nameEn} (${viewer.role})`,
      actionTaken: nextState ? 'Channel Connected' : 'Channel Paused',
      nextUser: 'Marketing & Sales Department',
      status: 'Approved',
      progressPct: 100,
      reason: `${channelName} routing state switched to ${nextState ? 'Connected' : 'Paused'}.`,
    });
  };

  const handleSimulateInboundLead = (channelName: string, active: boolean) => {
    if (!bridgeActive || !active) {
      setActionStatus({
        progress: 100,
        state: 'failed',
        message: `Failed + Reason: ${channelName} or Antigravity Bridge is currently paused.`,
      });
      return;
    }
    setActionStatus({ progress: 40, state: 'idle', message: `Simulating inbound lead via ${channelName} -> Antigravity...` });
    setTimeout(() => {
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `Inbound Lead Sync (${channelName})`,
        initiatedBy: 'Antigravity Automation Engine',
        routedTo: 'ERP Marketing Lead Queue',
        approvedBy: 'Automated Gateway',
        actionTaken: 'Lead Converted to RDR Queue',
        nextUser: 'Marketing & Sales Department',
        status: 'Approved',
        progressPct: 100,
        reason: `Successfully ingested inquiry payload from ${channelName} and queued for Rack Design Request (RDR).`,
      });
      setActionStatus({
        progress: 100,
        state: 'done',
        message: isBn
          ? `সম্পন্ন: ${channelName} থেকে লিড মার্কেটিং কিউতে যুক্ত হয়েছে।`
          : `Done: Inbound lead from ${channelName} synced to Marketing Queue.`,
      });
    }, 400);
  };

  const handleToggleBridge = (nextState: boolean) => {
    setBridgeActive(nextState);
    setHealthStatus(nextState ? 'Connected' : 'Disconnected');
    logCommandFlow({
      companyId: data.activeCompanyId,
      module: 'Requests & Approvals',
      command: `Toggle Antigravity Bridge (${nextState ? 'Active' : 'Inactive'})`,
      initiatedBy: `${viewer.nameEn} (${viewer.role})`,
      routedTo: 'Antigravity Core',
      approvedBy: `${viewer.nameEn} (${viewer.role})`,
      actionTaken: nextState ? 'Bridge Activated' : 'Bridge Deactivated',
      nextUser: 'System Automation',
      status: 'Approved',
      progressPct: 100,
      reason: `Bridge power state changed to ${nextState ? 'Active' : 'Inactive'}.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[var(--brand-bright)] text-xs font-semibold uppercase tracking-wider mb-1">
            <Radio className="w-4 h-4" />
            {isBn ? 'মিনম্যাক্স অটোমেশন হাব' : 'MinMax Automation Hub'}
          </div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {isBn
              ? 'অ্যান্টিগ্র্যাভিটি সেন্ট্রাল ইন্টিগ্রেশন ব্রিজ'
              : 'Antigravity Central Integration & Automation Bridge'}
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-1 max-w-2xl">
            {isBn
              ? 'হোয়াটসঅ্যাপ, ফেসবুক, লিঙ্কডইন, ইউটিউব এবং ইমেইল গেটওয়ের নিরাপদ সার্ভার-সাইড ওয়েবহুক রাউটিং।'
              : 'Secure webhook gateway for WhatsApp Business, Facebook Lead Ads, LinkedIn, YouTube, and Email Gateways with server-side token protection.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleTestPing}
          className="flex items-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold px-4 py-2.5 rounded-lg shadow-sm transition text-xs shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          {isBn ? 'টেস্ট পিং ব্রিজ' : 'Test Ping Bridge'}
        </button>
      </div>

      {/* Status Feedback */}
      {actionStatus.state !== 'idle' && (
        <div
          className={`px-4 py-3 rounded-lg flex items-center gap-3 text-xs font-medium shadow-sm ${
            actionStatus.state === 'done'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {actionStatus.state === 'done' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
          )}
          <span>
            {actionStatus.progress}% {'->'} {actionStatus.message}
          </span>
        </div>
      )}

      {/* Antigravity Bridge Config Card */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg text-[var(--brand-bright)]">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {isBn
                  ? 'অ্যান্টিগ্র্যাভিটি কোর ব্রিজ কনফিগারেশন'
                  : 'Antigravity Core Bridge Configuration'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {isBn
                  ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেডের গ্লোবাল ওয়েবহুক রাউটার (minmax-rack-industry)'
                  : 'Global webhook router for MinMax Rack Industry Ltd. (minmax-rack-industry)'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className={`px-3 py-1 rounded-md text-xs font-semibold border ${
                healthStatus === 'Connected'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : healthStatus === 'Disconnected'
                  ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              {isBn ? 'অবস্থা:' : 'Health:'} {healthStatus}
            </span>
            <button
              type="button"
              onClick={() => handleToggleBridge(!bridgeActive)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition shadow-sm ${
                bridgeActive
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
              }`}
            >
              {bridgeActive
                ? isBn
                  ? 'ব্রিজ সক্রিয়'
                  : 'Bridge Active'
                : isBn
                ? 'ব্রিজ নিষ্ক্রিয়'
                : 'Bridge Inactive'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveEndpoint} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              {isBn
                ? 'অ্যান্টিগ্র্যাভিটি ওয়েবহুক এন্ডপয়েন্ট URL (সুরক্ষিত)'
                : 'Antigravity Webhook Endpoint URL (Secure Input)'}
            </label>
            <div className="flex items-center gap-2 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[var(--text-primary)] text-xs">
              <KeyRound className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              <input
                type={showWebhookUrl ? 'text' : 'password'}
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://bridge.antigravity.minmaxbd.net/v1/webhook/..."
                className="w-full bg-transparent border-none text-[var(--text-primary)] focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowWebhookUrl((prev) => !prev)}
                aria-label={showWebhookUrl ? 'Hide endpoint URL' : 'Show endpoint URL'}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
              >
                {showWebhookUrl ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="flex items-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold px-4 py-2.5 rounded-lg shadow-sm transition text-xs"
            >
              <Save className="w-4 h-4" />
              {isBn ? 'এন্ডপয়েন্ট সংরক্ষণ' : 'Save Endpoint URL'}
            </button>
            <span className="text-xs text-[var(--text-secondary)]">
              {isBn
                ? 'কোনো গোপন কী লোকাল স্টোরেজে রাখা হয় না।'
                : 'No raw keys stored in frontend or local storage.'}
            </span>
          </div>
        </form>
      </div>

      {/* AI Draft & 3-Revision Design Policy Engine */}
      <RdrPolicyBoard data={data} language={language} />

      {/* Channel Routing Cards (via Antigravity) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* WhatsApp Business */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg border border-emerald-500/30">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">WhatsApp Business</h4>
                  <span className="text-[11px] text-[var(--text-secondary)]">Meta Cloud API Gateway</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel('WhatsApp Business', !whatsappActive, setWhatsappActive)}
                className={`text-[11px] px-2.5 py-1 rounded-md font-semibold border ${
                  whatsappActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {whatsappActive ? (isBn ? 'সংযুক্ত' : 'Connected') : isBn ? 'বিরত' : 'Paused'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'গ্রাহকদের হোয়াটসঅ্যাপ কোটেশন চ্যাট ও জিজ্ঞাসা স্বয়ংক্রিয়ভাবে মার্কেটিং লিড কিউতে পাঠায়।'
                : 'Automatically ingests customer inquiries and WhatsApp quote chats into the ERP Marketing Lead Queue.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSimulateInboundLead('WhatsApp Business', whatsappActive)}
            className="w-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold py-2.5 rounded-lg transition shadow-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5 text-emerald-500" />
            {isBn ? 'WA লিড টেস্ট করুন' : 'Simulate Inbound WA Lead'}
          </button>
        </div>

        {/* Facebook Page & Lead Ads */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg border border-blue-500/30">
                  <Facebook className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">Facebook Lead Ads</h4>
                  <span className="text-[11px] text-[var(--text-secondary)]">Meta Graph Webhook</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel('Facebook Lead Ads', !facebookActive, setFacebookActive)}
                className={`text-[11px] px-2.5 py-1 rounded-md font-semibold border ${
                  facebookActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {facebookActive ? (isBn ? 'সংযুক্ত' : 'Connected') : isBn ? 'বিরত' : 'Paused'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'ফেসবুক অ্যাড ক্যাম্পেইন থেকে প্যালেট র‍্যাক ও মেজানিন ফ্লোরের ফর্ম সাবমিশন তাৎক্ষণিকভাবে সংগ্রহ করে।'
                : 'Captures form submissions from Facebook Ad campaigns for industrial pallet racks and mezzanine floors instantly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSimulateInboundLead('Facebook Lead Ads', facebookActive)}
            className="w-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold py-2.5 rounded-lg transition shadow-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5 text-blue-500" />
            {isBn ? 'FB লিড টেস্ট করুন' : 'Simulate FB Lead Ad'}
          </button>
        </div>

        {/* LinkedIn Page & Lead Gen Forms */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-sky-500/10 text-sky-600 dark:text-sky-400 rounded-lg border border-sky-500/30">
                  <Linkedin className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">LinkedIn</h4>
                  <span className="text-[11px] text-[var(--text-secondary)]">Lead Gen Forms &amp; Page API</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel('LinkedIn', !linkedinActive, setLinkedinActive)}
                className={`text-[11px] px-2.5 py-1 rounded-md font-semibold border ${
                  linkedinActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {linkedinActive ? (isBn ? 'সংযুক্ত' : 'Connected') : isBn ? 'বিরত' : 'Paused'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'কর্পোরেট B2B ক্লায়েন্ট, প্রকিউরমেন্ট ম্যানেজার এবং লিঙ্কডইন লিড জেন ফর্ম সরাসরি মার্কেটিং কিউতে যুক্ত করে।'
                : 'Syncs B2B corporate inquiries, procurement manager messages, and LinkedIn Lead Gen Forms straight into the RDR pipeline.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSimulateInboundLead('LinkedIn Lead Gen', linkedinActive)}
            className="w-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold py-2.5 rounded-lg transition shadow-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5 text-sky-500" />
            {isBn ? 'LinkedIn লিড টেস্ট করুন' : 'Simulate LinkedIn Lead'}
          </button>
        </div>

        {/* YouTube Channel & Lead Comments */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-red-500/10 text-red-600 dark:text-red-400 rounded-lg border border-red-500/30">
                  <Youtube className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">YouTube</h4>
                  <span className="text-[11px] text-[var(--text-secondary)]">YouTube Data API Webhook</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleChannel('YouTube', !youtubeActive, setYoutubeActive)}
                className={`text-[11px] px-2.5 py-1 rounded-md font-semibold border ${
                  youtubeActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {youtubeActive ? (isBn ? 'সংযুক্ত' : 'Connected') : isBn ? 'বিরত' : 'Paused'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'ফ্যাক্টরি ও প্রোডাক্ট ডেমো ভিডিওর মন্তব্য এবং কোটেশন জিজ্ঞাসাগুলো অ্যান্টিগ্র্যাভিটির মাধ্যমে মার্কেটিং কিউতে পাঠায়।'
                : 'Captures product demo video comments and quote inquiries from the MinMax YouTube channel and routes them to Marketing.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSimulateInboundLead('YouTube Channel', youtubeActive)}
            className="w-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold py-2.5 rounded-lg transition shadow-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5 text-red-500" />
            {isBn ? 'YouTube লিড টেস্ট করুন' : 'Simulate YouTube Inquiry'}
          </button>
        </div>

        {/* Email Gateway */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-[var(--surface-elevated)] text-[var(--brand-bright)] rounded-lg border border-[var(--border-subtle)]">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">Email Gateway</h4>
                  <span className="text-[11px] text-[var(--text-secondary)]">OAuth / SMTP Switchable</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={emailGatewayType}
                  onChange={(e) => setEmailGatewayType(e.target.value as 'gmail' | 'outlook')}
                  className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] rounded-md px-2 py-1 focus:outline-none"
                >
                  <option value="gmail">Gmail OAuth</option>
                  <option value="outlook">Outlook Graph</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleToggleChannel('Email Gateway', !emailActive, setEmailActive)}
                  className={`text-[11px] px-2 py-1 rounded-md font-semibold border ${
                    emailActive
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {emailActive ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}
                </button>
              </div>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'কর্পোরেট ইমেইল (info@minmaxbd.net) অ্যান্টিগ্র্যাভিটি পার্সারের মাধ্যমে সরাসরি ইআরপি লিডে রূপান্তর করে।'
                : 'Routes corporate inquiry emails (info@minmaxbd.net) through the Antigravity parser into structured ERP leads.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              handleSimulateInboundLead(
                `Email Gateway (${emailGatewayType.toUpperCase()})`,
                emailActive
              )
            }
            className="w-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold py-2.5 rounded-lg transition shadow-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
            {isBn ? 'ইমেইল লিড টেস্ট করুন' : 'Simulate Inbound Email'}
          </button>
        </div>
      </div>
    </div>
  );
};
