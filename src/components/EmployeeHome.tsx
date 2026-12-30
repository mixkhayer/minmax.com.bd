import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  Megaphone,
  Network,
  TrendingUp,
  Building2,
  Factory,
  Wallet,
  Check,
  X,
  AlertTriangle,
  Sparkles,
  UserPlus,
  ArrowUpRight,
  Mail,
  ShieldCheck,
  Target,
  Compass,
  CloudOff,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { CurrencyCode, ErpAccessRole, Language, ModuleId } from '../core/types';
import { t } from '../core/i18n';
import { canAccessModule, canActOnApprovalStep } from '../core/rbac';
import { computeAccountBalances } from '../core/financeLogic';
import { formatMoney } from '../core/currency';
import { isQaOfflineToggleEnabled } from '../core/offlineAuth';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { DailyScheduleCalendarPanel } from './DailyScheduleCalendarPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { logCommandFlow } from '../core/commandMonitor';
import { OfficeDepartmentHub } from './OfficeDepartmentHub';
import {
  clearOfflineVault,
  enqueueMutation,
  getOfflinePinVaultMeta,
  listMutations,
  OfflineMutationItem,
  OfflineVaultMeta,
  saveOfflinePinVault,
  saveOfflineSnapshot,
  updateMutationStatus,
} from '../lib/offlineAuthCache';

interface EmployeeHomeProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  onNavigate: (mod: ModuleId) => void;
  onUpdated?: (updated: ErpBootstrapPayload) => void;
  onOpenNewRequest: () => void;
}

function useCountUp(target: number, durationMs = 760): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState<number>(() => {
    if (typeof window === 'undefined') return safeTarget;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? safeTarget : 0;
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      setDisplay(safeTarget);
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(safeTarget);
      return;
    }
    let rafId = 0;
    const startVal = display === safeTarget ? 0 : display;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (safeTarget - startVal) * eased;
      setDisplay(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplay(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
    // Intentionally depend on safeTarget and durationMs only to animate toward new values smoothly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeTarget, durationMs]);

  return display;
}

const AnimatedMoney: React.FC<{ amountBdt: number; currency: CurrencyCode }> = ({
  amountBdt,
  currency,
}) => {
  const val = useCountUp(amountBdt, 820);
  return <>{formatMoney(val, currency)}</>;
};

const AnimatedInt: React.FC<{ value: number; durationMs?: number }> = ({
  value,
  durationMs = 680,
}) => {
  const val = useCountUp(value, durationMs);
  return <>{Math.round(val)}</>;
};

const ProgressRing: React.FC<{
  percent: number;
  label: string;
  valueText?: string;
  countTarget?: number;
  countSuffix?: string;
  subtitle: string;
  colorVar?: string;
  delayMs?: number;
}> = ({
  percent,
  label,
  valueText,
  countTarget,
  countSuffix = '',
  subtitle,
  colorVar = 'var(--brand-primary)',
  delayMs = 0,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const animatedPct = useCountUp(clamped, 860);
  const animatedCount = useCountUp(countTarget ?? clamped, 860);
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, animatedPct)) / 100) * c;
  const displayedLabel =
    typeof countTarget === 'number'
      ? `${Math.round(animatedCount)}${countSuffix}`
      : valueText ?? `${Math.round(animatedPct)}%`;

  return (
    <div
      className="mm-metric-spring rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex items-center gap-4"
      style={{ '--mm-spring-delay': `${delayMs}ms` } as React.CSSProperties}
    >
      <div className="relative w-16 h-16 shrink-0">
        <svg viewBox="0 0 72 72" className="w-16 h-16 -rotate-90" aria-hidden="true">
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="6"
          />
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke={colorVar}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-xs font-mono font-bold tabular-nums text-[var(--text-primary)]">
          {displayedLabel}
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{label}</div>
        <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">{subtitle}</div>
      </div>
    </div>
  );
};

function getRoleGreeting(role: ErpAccessRole | undefined, isBn: boolean): string {
  if (isBn) {
    switch (role) {
      case 'MD':
        return 'আজকের কৌশলগত সিদ্ধান্ত ও দলের অগ্রগতি এক নজরে';
      case 'DESIGN':
        return 'সৃজনশীল র‍্যাক লেআউট ও নিখুঁত BOM প্রস্তুতিতে মনোযোগ দিন';
      case 'MARKETING':
        return 'নতুন ক্লায়েন্ট ব্রিফ ও RDR প্রপোজাল দিয়ে দিনটি শুরু করুন';
      case 'ACCOUNTS':
        return 'স্বচ্ছ লেজার, বিল ও পেটি ক্যাশ সমন্বয়ের workspace';
      case 'FACTORY':
        return 'গাজীপুর প্ল্যান্টের আজকের জব কার্ড ও উৎপাদন লক্ষ্যমাত্রা';
      case 'QC':
        return 'নিখুঁত গুণগত মান ও সার্টিফিকেশন নিশ্চিতকরণের কেন্দ্র';
      case 'CLIENT':
        return 'আপনার অনুমোদিত র‍্যাক লেআউট ও প্রকল্পের অগ্রগতি দেখুন';
      default:
        return 'মিনম্যাক্স ফ্যামিলি ওয়ার্কস্পেসে আপনার আজকের অগ্রাধিকার';
    }
  }
  switch (role) {
    case 'MD':
      return 'Executive clarity, fast decisions, and team momentum in one calm view.';
    case 'DESIGN':
      return 'Craft precision rack layouts and ready-to-freeze BOM proposals.';
    case 'MARKETING':
      return 'Capture client briefs and launch AI-assisted rack proposals faster.';
    case 'ACCOUNTS':
      return 'Keep HQ wallets, Gazipur factory cash, and ledgers effortlessly balanced.';
    case 'FACTORY':
      return 'Track active fabrication work orders with zero floor bottlenecks.';
    case 'QC':
      return 'Champion safety, load tolerance, and verified quality certificates.';
    case 'CLIENT':
      return 'Review your safe layout previews, dimensions, and approval milestones.';
    default:
      return 'Focus on what matters most today across the MinMax Family.';
  }
}

export const EmployeeHome: React.FC<EmployeeHomeProps> = ({
  data,
  language,
  currency,
  onNavigate,
  onUpdated,
  onOpenNewRequest,
}) => {
  const isBn = language === 'bn';
  const copy = t(language);
  const {
    viewer,
    requests,
    employees,
    notifications,
    announcements,
    departments,
    financeAccounts,
    financeEntries,
    productionOrders,
    qualityInspections,
    leads,
  } = data;

  const isMd = viewer.role === 'MD';
  const accessRole = (viewer as any).accessRole as ErpAccessRole | undefined;
  const viewerUnit = (viewer as any).unit as string | undefined;

  const [actionNotice, setActionNotice] = useState<{
    progress: number;
    state: 'idle' | 'done' | 'failed';
    message: string;
  }>({ progress: 0, state: 'idle', message: '' });

  const [rejectModalRequestId, setRejectModalRequestId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [visiblePendingCount, setVisiblePendingCount] = useState(5);

  // Guided Tour state
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  // Offline Sync Queue & PBKDF2 PIN Vault (IndexedDB — zero raw passwords)
  const [offlineQueue, setOfflineQueue] = useState<OfflineMutationItem[]>([]);
  const [offlinePinMeta, setOfflinePinMeta] = useState<OfflineVaultMeta | null>(null);
  const [newPin, setNewPin] = useState('');
  const [pinStatusMsg, setPinStatusMsg] = useState<string | null>(null);
  const [syncingQueue, setSyncingQueue] = useState(false);

  useEffect(() => {
    void listMutations().then(setOfflineQueue);
    void getOfflinePinVaultMeta().then(setOfflinePinMeta);
  }, []);

  const handleSavePinCache = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinStatusMsg(null);
    try {
      const meta = await saveOfflinePinVault({
        profile: {
          userId: viewer.id,
          name: viewer.nameEn,
          email: viewer.email,
          role: viewer.role,
          department: viewer.departmentId || viewer.unit || 'HQ',
          permissions: [],
        },
        pin: newPin,
      });
      await saveOfflineSnapshot(viewer.id, data);
      setOfflinePinMeta(meta);
      setNewPin('');
      setPinStatusMsg('PBKDF2 offline PIN vault & workspace snapshot saved (valid 7 days).');
    } catch (err: any) {
      setPinStatusMsg(err?.message || 'Unable to save Offline PIN.');
    }
  };

  const handleClearPinCache = async () => {
    await clearOfflineVault();
    setOfflinePinMeta(null);
    setOfflineQueue([]);
    setPinStatusMsg('Offline vault & PIN cleared from this device.');
  };

  const qaOfflineToggleEnabled = isQaOfflineToggleEnabled();

  const handleQueueSyncNote = async () => {
    if (!qaOfflineToggleEnabled) return;
    const label = `Snapshot note by ${viewer.nameEn} (${new Date().toLocaleTimeString()})`;
    const item = await enqueueMutation({
      kind: 'note',
      label,
      payload: { note: label },
    });
    setOfflineQueue((prev) => [item, ...prev]);
  };

  const handleMarkSynced = async () => {
    setSyncingQueue(true);
    try {
      await storageService.runWithOfflineReplayMutex(async () => {
        const pending = (await listMutations()).filter((q) => q.status === 'PENDING_SYNC');
        for (const item of pending) {
          const res = await storageService.replayOfflineMutation(item);
          if (res.status === 'REVOKED') {
            await clearOfflineVault();
            setOfflinePinMeta(null);
            setOfflineQueue([]);
            setPinStatusMsg('Session revoked by server. Offline cache cleared.');
            return;
          }
          await updateMutationStatus(item.client_event_id, res.status, res.error);
        }
        const refreshed = await listMutations();
        setOfflineQueue(refreshed);
      });
    } finally {
      setSyncingQueue(false);
    }
  };

  const tourSteps = [
    {
      title: '1. Role-Based Command & Priority Filters',
      body: 'Review pending approvals filtered by High, Medium, or Low priority inside Requests Workflow. Every action respects Zero-Trust RBAC gates.',
    },
    {
      title: '2. Ethical AI Coaching & Growth Queue',
      body: 'Opt-in micro-trainings and draft-only content coaching during Dhaka office hours (09:00–17:00), with HMAC-signed monthly PDF & CSV milestone exports.',
    },
    {
      title: '3. Zero-Trust Mail Bridge & Canned Templates',
      body: 'Bind mailboxes passwordlessly using Microsoft Graph, Apple Sign-In, or Server Relay, triage draft tasks, and manage reusable canned response templates.',
    },
    {
      title: '4. Offline PIN Vault & Sync Queue',
      body: 'Protect offline access with a 4–6 digit PBKDF2 PIN (7-day expiry, 5-attempt lockout) and auto-sync queued mutations on reconnect.',
    },
  ];

  const deptNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments || []) {
      map.set(d.id, isBn ? d.nameBn || d.nameEn : d.nameEn);
    }
    return map;
  }, [departments, isBn]);

  const {
    pendingMyApproval,
    mySubmitted,
    myPendingSubmitted,
    pendingMdApprovals,
    resolvedRequests,
  } = useMemo(() => {
    const myAppr: typeof requests = [];
    const mine: typeof requests = [];
    const myPend: typeof requests = [];
    const mdPend: typeof requests = [];
    let resolved = 0;

    for (const req of requests || []) {
      if (req.status === 'pending') {
        mdPend.push(req);
        if (
          req.steps.some(
            (step) => canActOnApprovalStep(viewer as any, req, step, employees as any).allowed
          )
        ) {
          myAppr.push(req);
        }
      } else {
        resolved += 1;
      }
      if (req.requesterId === viewer.id) {
        mine.push(req);
        if (req.status === 'pending') myPend.push(req);
      }
    }

    return {
      pendingMyApproval: myAppr,
      mySubmitted: mine,
      myPendingSubmitted: myPend,
      pendingMdApprovals: mdPend,
      resolvedRequests: resolved,
    };
  }, [requests, viewer, employees]);

  const unreadNotifs = useMemo(
    () => (notifications || []).filter((n) => !n.read),
    [notifications]
  );
  const viewerDept = useMemo(
    () => (departments || []).find((d) => d.id === viewer.departmentId),
    [departments, viewer.departmentId]
  );

  const { totalHqBalance, totalFactoryBalance, consolidatedNet } = useMemo(() => {
    const summary = computeAccountBalances(financeAccounts || [], financeEntries || []);
    let hq = 0;
    let factory = 0;
    for (const accSummary of summary.accounts) {
      if (accSummary.account.type === 'petty_cash') {
        factory += accSummary.currentBalanceBdt;
      } else {
        hq += accSummary.currentBalanceBdt;
      }
    }
    return {
      totalHqBalance: hq,
      totalFactoryBalance: factory,
      consolidatedNet: hq + factory,
    };
  }, [financeAccounts, financeEntries]);

  const { activeProductionCount, completedProductionCount } = useMemo(() => {
    let active = 0;
    let completed = 0;
    for (const p of productionOrders || []) {
      if (p.stage === 'Completed') completed += 1;
      else active += 1;
    }
    return { activeProductionCount: active, completedProductionCount: completed };
  }, [productionOrders]);

  const { openQcCount, totalQcCount, qcPassPct } = useMemo(() => {
    const list = qualityInspections || [];
    let open = 0;
    for (const q of list) {
      if (q.result === 'fail' || q.result === 'ncr_open') open += 1;
    }
    const total = list.length;
    return {
      openQcCount: open,
      totalQcCount: total,
      qcPassPct: total === 0 ? 100 : Math.round(((total - open) / total) * 100),
    };
  }, [qualityInspections]);

  const activeLeadsCount = useMemo(() => {
    let count = 0;
    for (const l of leads || []) {
      if (l.status === 'new' || l.status === 'qualified') count += 1;
    }
    return count;
  }, [leads]);

  const pendingProcurementMdCount = useMemo(() => {
    let count = 0;
    for (const p of data.purchaseRequisitions || []) {
      if (p.status === 'pending_md_approval') count += 1;
    }
    for (const p of data.purchaseOrders || []) {
      if (p.status === 'pending_md_approval') count += 1;
    }
    return count;
  }, [data.purchaseRequisitions, data.purchaseOrders]);

  const displayedPendingMd = useMemo(
    () => pendingMdApprovals.slice(0, visiblePendingCount),
    [pendingMdApprovals, visiblePendingCount]
  );

  const totalTeamMembers = useMemo(() => {
    let count = 0;
    for (const e of employees || []) {
      if (e.status === 'active') count += 1;
    }
    return count;
  }, [employees]);

  const monthlyProgressPct = useMemo(() => {
    const total = (requests || []).length + (productionOrders || []).length;
    if (total === 0) return 0;
    return Math.min(
      100,
      Math.round(((resolvedRequests + completedProductionCount) / Math.max(1, total)) * 100)
    );
  }, [requests, productionOrders, resolvedRequests, completedProductionCount]);

  const todayFocusCards = useMemo(() => {
    const cards: Array<{
      id: string;
      title: string;
      desc: string;
      cta: string;
      onClick: () => void;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];

    if (pendingMyApproval.length > 0 || pendingMdApprovals.length > 0) {
      const count = isMd ? pendingMdApprovals.length : pendingMyApproval.length;
      cards.push({
        id: 'approvals',
        title: isBn ? `${count}টি অনুমোদন অপেক্ষমাণ` : `Review ${count} Pending Approval${count === 1 ? '' : 's'}`,
        desc: isBn
          ? 'কাজের গতি বজায় রাখতে অপেক্ষমাণ আবেদনগুলো পর্যালোচনা করুন।'
          : 'Keep departments moving with clear, audited approval decisions.',
        cta: isBn ? 'ইনবক্স খুলুন' : 'Open Approvals',
        onClick: () => onNavigate('requests'),
        icon: Clock,
      });
    }

    if (isMd && pendingProcurementMdCount > 0) {
      cards.push({
        id: 'proc-md',
        title: isBn
          ? `${pendingProcurementMdCount}টি প্রকিউরমেন্ট অনুমোদন বাকি`
          : `Approve ${pendingProcurementMdCount} Procurement PR/PO${pendingProcurementMdCount === 1 ? '' : 's'}`,
        desc: isBn
          ? 'বড় বাজেটের কাঁচামাল ক্রয় ও ভেন্ডর ওভাররাইডে MD স্বাক্ষর প্রয়োজন।'
          : 'High-value raw material purchases or vendor overrides await MD sign-off.',
        cta: isBn ? 'প্রকিউরমেন্ট খুলুন' : 'Open Procurement',
        onClick: () => onNavigate('procurement'),
        icon: ShieldCheck,
      });
    }

    if (canAccessModule(viewer as any, 'integrations')) {
      cards.push({
        id: 'ai-draft',
        title: isBn ? 'নতুন RDR ব্রিফ ও AI ড্রাফট' : 'Launch AI-Assisted RDR Brief',
        desc: isBn
          ? 'মাত্রা ও লোড ক্যাপাসিটি দিয়ে ড্রাফট প্রস্তাবনা ও BOM শুরু করুন।'
          : 'Submit rack dimensions and generate a gated AI draft under the 3-revision rule.',
        cta: isBn ? 'বোর্ড খুলুন' : 'Open Policy Board',
        onClick: () => onNavigate('integrations'),
        icon: Sparkles,
      });
    }

    if (canAccessModule(viewer as any, 'users-rbac') && totalTeamMembers <= 1) {
      cards.push({
        id: 'invite-team',
        title: isBn ? 'মিনম্যাক্স ফ্যামিলি টিম যুক্ত করুন' : 'Invite Your Core Team',
        desc: isBn
          ? 'Accounts, Marketing, Design, Factory ও QC সদস্যদের আমন্ত্রণ জানান।'
          : 'Provision real Accounts, Marketing, Design, Factory, and QC users securely.',
        cta: isBn ? 'সদস্য আমন্ত্রণ' : 'Open Users & RBAC',
        onClick: () => onNavigate('users-rbac'),
        icon: UserPlus,
      });
    } else if (!data.roleCapabilities.isReadOnly) {
      cards.push({
        id: 'new-request',
        title: isBn ? 'নতুন আবেদন বা ব্রিফ জমা দিন' : 'Submit a Fresh Request',
        desc: isBn
          ? 'খরচ, ক্রয় বা অপারেশনাল অনুমোদন এক ক্লিকে শুরু করুন।'
          : 'Start a tracked requisition, expense, or operational request.',
        cta: isBn ? 'নতুন আবেদন' : 'New Request',
        onClick: onOpenNewRequest,
        icon: FilePlus2,
      });
    }

    if (cards.length < 3) {
      cards.push({
        id: 'reports',
        title: isBn ? 'দলের অগ্রগতি ও রিপোর্ট দেখুন' : 'Explore Team Reports',
        desc: isBn
          ? 'মাল্টি-ফিল্টার বিশ্লেষণ ও প্রিন্ট-রেডি সারসংক্ষেপ দেখুন।'
          : 'Review clean summaries across finance, production, and quality.',
        cta: isBn ? 'রিপোর্ট খুলুন' : 'Open Reports',
        onClick: () => onNavigate('reports'),
        icon: Target,
      });
    }

    return cards.slice(0, 3);
  }, [
    pendingMyApproval.length,
    pendingMdApprovals.length,
    pendingProcurementMdCount,
    isMd,
    isBn,
    viewer,
    totalTeamMembers,
    data.roleCapabilities.isReadOnly,
    onNavigate,
    onOpenNewRequest,
  ]);

  const handleQuickActionApprove = async (requestId: string) => {
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Approval Gate...' });
    try {
      const updated = await storageService.actOnRequest(
        requestId,
        'approve',
        'MD Executive Command Fast-Track Approval'
      );
      onUpdated?.(updated);
      setActionNotice({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: আবেদনটি এমডি গেটে অনুমোদিত হয়েছে।'
          : 'Done: Request approved successfully at MD Gate.',
      });
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `MD Executive Approve Request (${requestId})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Workflow Engine',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: 'Fast-Track Approved',
        nextUser: 'Department Execution',
        status: 'Approved',
        progressPct: 100,
        reason: 'MD executive command fast-track approval.',
      });
    } catch (err: any) {
      setActionNotice({
        progress: 100,
        state: 'failed',
        message: `Failed + Reason: ${err?.message || 'Approval failed'}`,
      });
    }
  };

  const handleQuickActionReject = async (requestId: string) => {
    if (!overrideReason.trim()) {
      setRejectError(
        isBn
          ? 'প্রত্যাখ্যান বা ওভাররাইডের জন্য কারণ উল্লেখ করা বাধ্যতামূলক।'
          : 'Mandatory reason required for MD rejection/override.'
      );
      return;
    }
    setRejectError(null);
    setActionNotice({ progress: 30, state: 'idle', message: 'Processing MD Rejection...' });
    try {
      const updated = await storageService.actOnRequest(requestId, 'reject', overrideReason.trim());
      onUpdated?.(updated);
      setActionNotice({
        progress: 100,
        state: 'done',
        message: isBn
          ? 'সম্পন্ন: অডিট কারণসহ আবেদনটি প্রত্যাখ্যান করা হয়েছে।'
          : 'Done: Request rejected with audit reason.',
      });
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Requests & Approvals',
        command: `MD Executive Reject Request (${requestId})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Requester',
        approvedBy: `${viewer.nameEn} (MD Override)`,
        actionTaken: 'Rejected with Reason',
        nextUser: 'Requester',
        status: 'Rejected',
        progressPct: 100,
        reason: overrideReason.trim(),
      });
      setRejectModalRequestId(null);
      setOverrideReason('');
    } catch (err: any) {
      setActionNotice({
        progress: 100,
        state: 'failed',
        message: `Failed + Reason: ${err?.message || 'Rejection failed'}`,
      });
    }
  };

  return (
    <div className="space-y-8 mm-view-enter">
      {/* Personalized Welcome Header */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {(() => {
            const heroAvatarUrl =
              viewer.photoDataUrl ||
              (isMd ? data.siteSettings?.commanderProfile?.photoDataUrl : null);
            return heroAvatarUrl ? (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-gradient-to-br from-[#282A75] to-[#375F9C] shadow-sm shrink-0">
                <img
                  src={heroAvatarUrl}
                  alt={isBn ? viewer.nameBn : viewer.nameEn}
                  className="w-full h-full object-cover object-[center_14%]"
                />
              </div>
            ) : null;
          })()}
          <div className="space-y-2 min-w-0">
          <p className="text-xs font-medium text-[var(--brand-bright)]">
            {viewer.employeeCode}
            {' · '}
            {isBn ? viewerDept?.nameBn || 'মিনম্যাক্স ফ্যামিলি' : viewerDept?.nameEn || 'MinMax Family'}
            {' · '}
            {accessRole || copy.roles[viewer.role]}
            {viewerUnit ? ` · ${viewerUnit}` : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {isMd
              ? isBn
                ? 'আসসালামু আলাইকুম, MD'
                : 'Assalamu Alaikum, MD'
              : isBn
              ? `আসসালামু আলাইকুম, ${viewer.nameBn}`
              : `Assalamu Alaikum, ${viewer.nameEn}`}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            {getRoleGreeting(accessRole || (isMd ? 'MD' : undefined), isBn)}
          </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!data.roleCapabilities.isReadOnly && (
            <button
              type="button"
              onClick={onOpenNewRequest}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl text-white transition hover:opacity-95 whitespace-nowrap"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>{isBn ? 'নতুন আবেদন' : 'New Request'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTourStep(0);
              setTourOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-canvas)] transition whitespace-nowrap"
          >
            <Compass className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>{isBn ? 'গাইডেড ট্যুর' : 'Guided Tour'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('org-chart')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-canvas)] transition whitespace-nowrap"
          >
            <Network className="w-4 h-4" aria-hidden="true" />
            <span>{copy.modules['org-chart']}</span>
          </button>
        </div>
      </section>

      {actionNotice.state !== 'idle' && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
            actionNotice.state === 'done'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {actionNotice.state === 'done' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
          )}
          <span>
            {actionNotice.progress}% {'->'} {actionNotice.message}
          </span>
        </div>
      )}

      {/* Today's Focus (max 3 priority action cards) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-display font-semibold text-[var(--text-primary)]">
            {isBn ? 'আজকের অগ্রাধিকার' : "Today's Focus"}
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">
            {isBn ? 'সর্বোচ্চ ৩টি প্রধান কাজ' : 'Top 3 priorities for calm execution'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {todayFocusCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className="group text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-primary)]"
              >
                <div className="space-y-3">
                  <div className="w-9 h-9 rounded-xl bg-[var(--surface-elevated)] flex items-center justify-center text-[var(--brand-bright)]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-display font-semibold text-[var(--text-primary)]">
                      {card.title}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-bright)] group-hover:gap-1.5 transition-all">
                  <span>{card.cta}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Zero-Trust Mail Bridge & Ethical AI Growth Queue Launch Strip */}
      <section
        data-testid="featured-zero-trust-modules"
        className="grid grid-cols-1 md:grid-cols-2 gap-5"
      >
        <button
          type="button"
          onClick={() => onNavigate('growth-queue')}
          className="group text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex items-start justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/60"
        >
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'নজরদারি-মুক্ত ও অপ্ট-ইন' : 'Anti-Surveillance · Opt-In Only'}</span>
            </div>
            <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'নৈতিক এআই কোচিং ও গ্রোথ কিউ'
                : 'Ethical AI Coaching & Growth Queue'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'অফিস সময়ে (০৯:০০–১৭:০০, ঢাকা) কাজ ফাঁকা থাকলে SOP মাইক্রো-ট্রেনিং, ড্রাফট ও স্বাক্ষরিত মাসিক রিপোর্ট এক্সপোর্ট করুন।'
                : 'Optional SOP micro-trainings, gated content drafts, and HMAC-signed monthly PDF/CSV milestone reports during Dhaka office hours.'}
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 pt-1 group-hover:gap-1.5 transition-all">
              <span>{isBn ? 'গ্রোথ কিউ খুলুন' : 'Open Growth Queue'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('mail-bridge')}
          className="group text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 flex items-start justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-500/60"
        >
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'পাসওয়ার্ডবিহীন জিরো-ট্রাস্ট ব্রিজ' : 'Passwordless · Microsoft Graph · Apple · Relay'}</span>
            </div>
            <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'জিরো-ট্রাস্ট মেইল ব্রিজ ও এআই ট্রায়াজ'
                : 'Zero-Trust Mail Bridge & AI Task Triage'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isBn
                ? 'কোনো ইমেইল পাসওয়ার্ড ছাড়াই Microsoft Graph, Apple Sign-In বা রিলে ব্রিজ যুক্ত করুন, টেমপ্লেট পরিচালনা করুন এবং ড্রাফট টাস্ক অনুমোদন করুন।'
                : 'Bind your mailbox with Microsoft Graph OAuth, Apple Sign-In, or Server Relay—zero passwords stored, reusable canned templates, draft-only task extraction.'}
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300 pt-1 group-hover:gap-1.5 transition-all">
              <span>{isBn ? 'মেইল ব্রিজ খুলুন' : 'Open Mail Bridge'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
        </button>
      </section>

      {/* Visual Progress Rings + Team Milestone */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <ProgressRing
            percent={0}
            valueText="0/3"
            label={isBn ? 'রিভিশন নীতি সুরক্ষা' : 'Free Revision Policy'}
            subtitle={isBn ? 'প্রতি RDR এ সর্বোচ্চ ৩টি ফ্রি রিভিশন' : 'MAX_FREE_REVISIONS = 3 enforced'}
            delayMs={0}
          />
          <ProgressRing
            percent={qcPassPct}
            countTarget={qcPassPct}
            countSuffix="%"
            label={isBn ? 'QC প্রস্তুতি' : 'QC Readiness'}
            subtitle={
              totalQcCount === 0
                ? isBn
                  ? 'নতুন পরিদর্শনের জন্য প্রস্তুত'
                  : 'Ready for first plant inspection'
                : `${totalQcCount - openQcCount} of ${totalQcCount} passed`
            }
            colorVar="#10b981"
            delayMs={70}
          />
          <ProgressRing
            percent={monthlyProgressPct}
            countTarget={monthlyProgressPct}
            countSuffix="%"
            label={isBn ? 'মাসিক অগ্রগতি' : 'Monthly Progress'}
            subtitle={
              requests.length === 0 && (productionOrders || []).length === 0
                ? isBn
                  ? 'ক্লিন প্রোডাকশন স্টার্ট'
                  : 'Clean workspace ready to build'
                : `${resolvedRequests + completedProductionCount} completed items`
            }
            colorVar="#f59e0b"
            delayMs={140}
          />
        </div>

        {/* MinMax Family Team Milestone Bar */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              {isBn ? 'মিনম্যাক্স ফ্যামিলি টিম মাইলস্টোন' : 'MinMax Family Team Milestone'}
            </span>
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
              {totalTeamMembers} active member{totalTeamMembers === 1 ? '' : 's'} · {monthlyProgressPct}% cycle momentum
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(4, monthlyProgressPct)}%`,
                backgroundColor: 'var(--brand-primary)',
              }}
            />
          </div>
        </div>
      </section>

      {/* MD EXECUTIVE COMMAND VIEW (MD Role Only) */}
      {isMd && (
        <section className="space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-5">
            <div>
              <h2 className="text-lg font-display font-bold text-[var(--text-primary)]">
                {isBn ? 'এমডি এক্সিকিউটিভ কমান্ড সেন্টার' : 'MD Executive Command Center'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {isBn
                  ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি লিমিটেড সমন্বিত আর্থিক ও অপারেশনাল অবস্থান।'
                  : 'Consolidated financial liquidity, plant throughput, and executive approval gates.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-4 py-2 text-white text-xs font-semibold rounded-xl transition shrink-0 hover:opacity-95"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {isBn ? 'মাল্টি-ফিল্টার রিপোর্ট' : 'Open Multi-Filter Reports'}
            </button>
          </div>

          {/* Responsive Bento KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
            <div
              className="mm-metric-spring bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-6 rounded-2xl flex flex-col justify-between gap-2"
              style={{ '--mm-spring-delay': '40ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'মোট HQ ব্যালেন্স' : 'Total HQ Balance'}</span>
                <Building2 className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] truncate">
                <AnimatedMoney amountBdt={totalHqBalance} currency={currency} />
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {financeAccounts.length === 0
                  ? 'Add HQ bank account in Finance'
                  : isBn
                  ? 'সক্রিয় HQ ওয়ালেট'
                  : 'Active HQ Wallet'}
              </span>
            </div>

            <div
              className="mm-metric-spring bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-6 rounded-2xl flex flex-col justify-between gap-2"
              style={{ '--mm-spring-delay': '100ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'মোট কারখানা ব্যালেন্স' : 'Total Factory Balance'}</span>
                <Factory className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)] truncate">
                <AnimatedMoney amountBdt={totalFactoryBalance} currency={currency} />
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {isBn ? 'গাজীপুর প্ল্যান্ট পেটি ক্যাশ' : 'Gazipur Plant Petty Cash'}
              </span>
            </div>

            <div
              className="mm-metric-spring bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-6 rounded-2xl flex flex-col justify-between gap-2"
              style={{ '--mm-spring-delay': '160ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'সমন্বিত নিট অবস্থান' : 'Consolidated Net Position'}</span>
                <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                <AnimatedMoney amountBdt={consolidatedNet} currency={currency} />
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {isBn ? 'HQ ও কারখানা সম্মিলিত' : 'HQ + Factory Combined'}
              </span>
            </div>

            <div
              className="mm-metric-spring bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-6 rounded-2xl flex flex-col justify-between gap-2"
              style={{ '--mm-spring-delay': '220ms' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{isBn ? 'সক্রিয় RDR ও জবস' : 'Active RDR & Jobs'}</span>
                <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[var(--text-primary)]">
                <AnimatedInt value={activeProductionCount} /> {isBn ? 'জব' : 'Jobs'}
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                <AnimatedInt value={openQcCount} /> QC alerts · <AnimatedInt value={activeLeadsCount} /> leads
              </span>
            </div>
          </div>

          {/* Pending MD Approvals — ZERO Nested Scrollbars (uses Show More pagination) */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-display font-semibold text-[var(--text-primary)]">
                {isBn
                  ? `অপেক্ষমাণ এমডি অনুমোদন গেট (${pendingMdApprovals.length})`
                  : `Pending MD Approval Gates (${pendingMdApprovals.length})`}
              </h3>
              <span className="text-xs text-[var(--text-secondary)]">
                {isBn ? 'এক-ক্লিক নির্বাহী পর্যালোচনা' : 'One-Click Executive Review'}
              </span>
            </div>

            {pendingMdApprovals.length === 0 ? (
              <div className="py-10 text-center space-y-2.5">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500 opacity-80" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {isBn ? 'সব অনুমোদন পরিষ্কার আছে!' : 'All clear — zero pending approvals'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  {isBn
                    ? 'আপনার টিম কোনো আবেদন বা RDR ওভাররাইড পাঠালে তা এখানে দেখাবে।'
                    : 'New requisitions, expense claims, and policy overrides submitted by your team will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedPendingMd.map((req) => {
                  const deptLabel = deptNameMap.get(req.departmentId) || req.departmentId;
                  const canAct = req.steps.some(
                    (s) => canActOnApprovalStep(viewer as any, req, s, employees as any).allowed
                  );
                  return (
                    <div
                      key={req.id}
                      className="bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[var(--text-primary)]">
                            {req.requestNumber}
                          </span>
                          <span className="gap-1.5 px-2 py-0.5 rounded-md border border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-semibold mm-pending-badge-pulse mm-approval-badge-hover mm-approval-badge-amber">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mm-pending-dot-pulse shrink-0" aria-hidden="true" />
                            <span>{isBn ? 'অনুমোদন বাকি' : 'Pending MD'}</span>
                          </span>
                          <span className="text-[var(--text-secondary)]">· {req.type}</span>
                          <span className="text-[var(--text-secondary)] font-mono tabular-nums">
                            · {formatMoney(req.amountBdt, currency)}
                          </span>
                        </div>
                        <p className="text-[var(--text-primary)] truncate">
                          {req.title} — {deptLabel}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canAct ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleQuickActionApprove(req.id)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg transition"
                            >
                              <Check className="w-3.5 h-3.5" /> {isBn ? 'অনুমোদন' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectError(null);
                                setOverrideReason('');
                                setRejectModalRequestId(req.id);
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-lg transition"
                            >
                              <X className="w-3.5 h-3.5" /> {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('requests')}
                            className="px-3 py-1.5 bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium rounded-lg transition"
                          >
                            {isBn ? 'পর্যালোচনা' : 'Review Stage'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {pendingMdApprovals.length > visiblePendingCount && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setVisiblePendingCount((n) => n + 5)}
                      className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Show More ({pendingMdApprovals.length - visiblePendingCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Reject Modal with Mandatory Reason */}
      {rejectModalRequestId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <h3 className="text-lg font-display font-bold text-[var(--text-primary)] mb-2">
              {isBn
                ? 'বাধ্যতামূলক প্রত্যাখ্যানের কারণ'
                : 'Mandatory Rejection / Override Reason'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              {isBn
                ? 'এই আবেদনটি প্রত্যাখ্যান করার স্পষ্ট কারণ লিখুন। এটি অডিট লগে স্থায়ীভাবে সংরক্ষিত থাকবে।'
                : 'Provide a detailed justification for rejecting or overriding this request. This will be recorded permanently in the Command & Routing Monitor.'}
            </p>
            {rejectError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {rejectError}
              </div>
            )}
            <textarea
              rows={3}
              value={overrideReason}
              onChange={(e) => {
                setOverrideReason(e.target.value);
                if (rejectError) setRejectError(null);
              }}
              placeholder="e.g., Exceeds department budget allocation for Q1..."
              className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--brand-primary)] mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalRequestId(null);
                  setRejectError(null);
                }}
                className="px-4 py-2 bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold rounded-xl"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleQuickActionReject(rejectModalRequestId)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-xl"
              >
                {isBn ? 'প্রত্যাখ্যান নিশ্চিত করুন' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Staff / Department Bento KPIs */}
      {!isMd && (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="mm-metric-spring text-left p-6 rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]"
            style={{ '--mm-spring-delay': '40ms' } as React.CSSProperties}
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'আমার অনুমোদন অপেক্ষমাণ' : 'Pending My Approval'}</span>
              <Clock className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              <AnimatedInt value={pendingMyApproval.length} />
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {isBn ? 'ইনবক্স খুলুন' : 'Open approval inbox'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="mm-metric-spring text-left p-6 rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]"
            style={{ '--mm-spring-delay': '100ms' } as React.CSSProperties}
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'আমার সক্রিয় আবেদন' : 'My Active Requests'}</span>
              <CheckCircle2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-3xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              <AnimatedInt value={myPendingSubmitted.length} /> / <AnimatedInt value={mySubmitted.length} />
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              <AnimatedInt value={unreadNotifs.length} /> {isBn ? 'টি অপঠিত বিজ্ঞপ্তি' : 'unread notifications'}
            </div>
          </button>

          <div
            className="mm-metric-spring p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            style={{ '--mm-spring-delay': '160ms' } as React.CSSProperties}
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'ছুটির ব্যালেন্স ও KPI' : 'Leave Balance & KPI'}</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                KPI <AnimatedInt value={viewer.kpiScore} />%
              </span>
            </div>
            <div className="mt-2 text-3xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              <AnimatedInt value={viewer.leaveBalanceDays} /> {isBn ? 'দিন' : 'Days'}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {viewer.onLeave
                ? isBn
                  ? 'ডেলিগেশন সক্রিয়'
                  : 'Delegation Active'
                : isBn
                ? 'সক্রিয় দায়িত্বে'
                : 'Active Duty Status'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="mm-metric-spring text-left p-6 rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]"
            style={{ '--mm-spring-delay': '220ms' } as React.CSSProperties}
          >
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{isBn ? 'রিপোর্ট ও বিশ্লেষণ' : 'Reports & Analytics'}</span>
              <TrendingUp className="w-4 h-4 text-[var(--brand-bright)]" />
            </div>
            <div className="mt-2 text-xl font-display font-bold text-[var(--text-primary)]">
              {isBn ? 'মাল্টি-ফিল্টার ভিউ' : 'Multi-Filter View'}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">
              {isBn ? 'CSV / PDF এক্সপোর্ট' : 'Export CSV / Print PDF'}
            </div>
          </button>
        </section>
      )}

      {/* MinMax Corporate Office & Plant Department Directory */}
      <OfficeDepartmentHub
        data={data}
        language={language}
        onNavigate={onNavigate}
        onOpenNewRequest={onOpenNewRequest}
      />

      {/* Executive Announcements */}
      <section className="p-6 sm:p-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <h2 className="text-sm font-display font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[var(--brand-bright)]" aria-hidden="true" />
          <span>{isBn ? 'ব্যবস্থাপনা পরিচালকের ঘোষণা' : 'Executive Announcements'}</span>
        </h2>
        {announcements.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            {isBn
              ? 'এখনো কোনো ঘোষণা প্রকাশিত হয়নি।'
              : 'No announcements published yet. Share inspiring milestones with the MinMax Family from Settings.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {isBn ? ann.titleBn : ann.titleEn}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isBn ? ann.bodyBn : ann.bodyEn}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Offline Sync Queue & Local PIN Cache (IndexedDB) */}
      <section
        data-testid="offline-sync-queue-panel"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[var(--text-primary)] flex items-center gap-2">
              <CloudOff className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>{isBn ? 'অফলাইন সিঙ্ক কিউ (IndexedDB)' : 'Offline Sync Queue (IndexedDB)'}</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              {offlineQueue.filter((q) => q.status === 'PENDING_SYNC').length} Pending · {offlineQueue.length} Total
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Idempotent offline mutation queue stored in IndexedDB with unique event IDs. Raw passwords are never cached.
          </p>
          <div className="flex flex-wrap gap-2">
            {qaOfflineToggleEnabled && (
              <button
                type="button"
                onClick={() => void handleQueueSyncNote()}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
              >
                Queue Offline Note
              </button>
            )}
            {offlineQueue.some((q) => q.status === 'PENDING_SYNC') && (
              <button
                type="button"
                disabled={syncingQueue}
                onClick={() => void handleMarkSynced()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{syncingQueue ? 'Syncing…' : 'Sync Pending Now'}</span>
              </button>
            )}
          </div>
          {offlineQueue.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
              {offlineQueue.slice(0, 5).map((item) => (
                <div key={item.client_event_id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-[var(--text-primary)]">{item.label}</span>
                  <span
                    className={`font-mono text-[10px] uppercase font-bold shrink-0 ${
                      item.status === 'SYNCED'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.status === 'CONFLICT' || item.status === 'REVOKED'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{isBn ? 'অফলাইন PIN ভল্ট (PBKDF2)' : 'Offline PIN Vault (PBKDF2)'}</span>
            </h2>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {offlinePinMeta
                ? `Active · Expires ${new Date(offlinePinMeta.expiresAtIso).toLocaleDateString()}`
                : 'Not Set'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Derives a salted PBKDF2 SHA-256 verifier for a 4–6 digit Offline PIN. Automatically wipes after 5 failed attempts or 7 days.
          </p>
          <form onSubmit={handleSavePinCache} className="flex flex-wrap gap-2">
            <input
              type="password"
              inputMode="numeric"
              minLength={4}
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={offlinePinMeta ? 'Update 4–6 digit PIN' : 'Set 4–6 digit PIN'}
              className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-mono text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={newPin.length < 4}
              className="px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {offlinePinMeta ? 'Update PIN' : 'Enable PIN'}
            </button>
            {offlinePinMeta && (
              <button
                type="button"
                onClick={() => void handleClearPinCache()}
                className="px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold"
              >
                Clear
              </button>
            )}
          </form>
          {pinStatusMsg && (
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
              {pinStatusMsg}
            </div>
          )}
        </div>
      </section>

      {/* Daily Task Schedules */}
      <ErrorBoundary fallbackTitle="Schedule Calendar Error">
        <DailyScheduleCalendarPanel data={data} />
      </ErrorBoundary>

      {/* Guided Tour Modal */}
      {tourOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace Guided Tour"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-semibold text-[var(--brand-interactive)] uppercase">
                  Guided Tour · Step {tourStep + 1} of {tourSteps.length}
                </div>
                <h3 className="text-lg font-display font-bold text-[var(--text-primary)]">
                  {tourSteps[tourStep].title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTourOpen(false)}
                aria-label="Close Guided Tour"
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {tourSteps[tourStep].body}
            </p>
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => setTourStep((s) => Math.max(0, s - 1))}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              >
                Back
              </button>
              <div className="flex items-center gap-1.5">
                {tourSteps.map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full ${
                      idx === tourStep ? 'bg-[var(--brand-interactive)]' : 'bg-[var(--border-subtle)]'
                    }`}
                  />
                ))}
              </div>
              {tourStep < tourSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setTourStep((s) => Math.min(tourSteps.length - 1, s + 1))}
                  className="px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTourOpen(false)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  Finish Tour
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
