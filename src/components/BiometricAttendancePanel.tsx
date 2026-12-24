import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Factory,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FlaskConical,
  HelpCircle,
  MessageSquare,
  Plug,
  PlusCircle,
  Radio,
  ScanFace,
  Send,
  Settings2,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { KpiSalaryBreakdownModal } from './KpiSalaryBreakdownModal';
import { BiometricSyncLogPanel } from './BiometricSyncLogPanel';
import { BiometricConnectModal } from './BiometricConnectModal';
import { BiometricPairingWizardModal } from './BiometricPairingWizardModal';
import { BiometricSimulatorModal } from './BiometricSimulatorModal';
import { TerminalPingBadge } from './TerminalPingBadge';
import {
  exportBiometricAttendanceCsv,
  exportBiometricAttendancePdf,
  resolveTerminalHealth,
} from '../lib/biometricExport';
import {
  DEFAULT_ATTENDANCE_POLICY,
  buildEmployeeAttendanceSummaries,
  computeAttendanceDeductionBdt,
  createDefaultBiometricDevices,
  isAttendanceAuthorizedRole,
  resolveEffectiveDecision,
} from '../core/attendancePolicy';
import {
  AttendanceDecision,
  AttendancePolicyConfig,
  AttendanceRecord,
  BiometricDevice,
  BiometricLocation,
  BiometricMethod,
  Language,
} from '../core/types';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';

interface BiometricAttendancePanelProps {
  data: ErpBootstrapPayload;
  language: Language;
  onUpdated: (payload: ErpBootstrapPayload) => void;
}

type LogFilter =
  | 'all'
  | 'flagged'
  | 'needs_answer'
  | 'awaiting_decision'
  | 'warning'
  | 'declined'
  | 'approved';

function formatBdt(amount: number | null): string {
  if (amount === null) return 'Restricted';
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export const BiometricAttendancePanel: React.FC<BiometricAttendancePanelProps> = ({
  data,
  language,
  onUpdated,
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;
  const isAuthorized = isAttendanceAuthorizedRole(viewer.role, viewer.departmentId);

  const policy: AttendancePolicyConfig = useMemo(
    () => ({ ...DEFAULT_ATTENDANCE_POLICY, ...(data.attendancePolicy || {}) }),
    [data.attendancePolicy]
  );

  const devices: BiometricDevice[] = useMemo(() => {
    if (Array.isArray(data.biometricDevices) && data.biometricDevices.length > 0) {
      return data.biometricDevices;
    }
    return createDefaultBiometricDevices(data.activeCompanyId || 'minmax-rack-industry');
  }, [data.biometricDevices, data.activeCompanyId]);

  const records: AttendanceRecord[] = Array.isArray(data.attendanceRecords)
    ? data.attendanceRecords
    : [];

  const employeeMap = useMemo(() => {
    return new Map(data.employees.map((e) => [e.id, e]));
  }, [data.employees]);

  const attendanceSummaries = useMemo(
    () => buildEmployeeAttendanceSummaries(data.employees, data.departments, records, policy),
    [data.employees, data.departments, records, policy]
  );

  // Sub-view switcher (Overview & Queries vs Real-Time Sync Log)
  const [subView, setSubView] = useState<'overview' | 'sync-log'>('overview');
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);
  const [breakdownEmpId, setBreakdownEmpId] = useState<string | null>(null);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [connectTargetDevice, setConnectTargetDevice] = useState<BiometricDevice | null>(null);
  const [connectInitialTab, setConnectInitialTab] = useState<'device' | 'webhook' | 'test'>('device');
  const [showPairingWizard, setShowPairingWizard] = useState(false);
  const [showSimulatorModal, setShowSimulatorModal] = useState(false);
  const [simulatorTargetDevice, setSimulatorTargetDevice] = useState<BiometricDevice | null>(null);

  // Filters & progressive disclosure (zero nested scrollbars)
  const [filter, setFilter] = useState<LogFilter>('all');
  const [locationFilter, setLocationFilter] = useState<'ALL' | BiometricLocation>('ALL');
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [showAllStaff, setShowAllStaff] = useState(false);

  // Inline states for Ask / Answer / Decide
  const [askTargetId, setAskTargetId] = useState<string | null>(null);
  const [askText, setAskText] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [decisionTarget, setDecisionTarget] = useState<AttendanceRecord | null>(null);
  const [decisionType, setDecisionType] = useState<Exclude<AttendanceDecision, 'none'>>('approved');
  const [decisionNote, setDecisionNote] = useState('');
  const [customDeduction, setCustomDeduction] = useState<string>('');

  // Punch modal state
  const [showPunchModal, setShowPunchModal] = useState(false);
  const [punchEmpId, setPunchEmpId] = useState(viewer.id);
  const [punchLocation, setPunchLocation] = useState<BiometricLocation>(
    viewer.unit === 'FACTORY' ? 'FACTORY' : 'HQ'
  );
  const [punchMethod, setPunchMethod] = useState<BiometricMethod>('fingerprint');
  const [punchDate, setPunchDate] = useState(new Date().toISOString().slice(0, 10));
  const [punchIn, setPunchIn] = useState('09:35 AM');
  const [punchOut, setPunchOut] = useState('05:30 PM');

  // Policy modal state
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<AttendancePolicyConfig>(policy);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filtered records (scoped: non-authorized staff see their own + public summary counts safely)
  const visibleRecords = useMemo(() => {
    const base = isAuthorized
      ? records
      : records.filter((r) => r.employeeId === viewer.id || r.supervisorId === viewer.id);

    return base.filter((rec) => {
      if (locationFilter !== 'ALL' && (rec.location || 'HQ') !== locationFilter) return false;
      const decision = resolveEffectiveDecision(rec);
      if (filter === 'flagged') return rec.status === 'Late' || rec.status === 'Absent' || rec.status === 'Early Out';
      if (filter === 'needs_answer') return rec.explanationStatus === 'question_asked';
      if (filter === 'awaiting_decision') return rec.explanationStatus === 'pending' && decision === 'none';
      if (filter === 'warning') return decision === 'warning';
      if (filter === 'declined') return decision === 'declined';
      if (filter === 'approved') return decision === 'approved';
      return true;
    });
  }, [records, isAuthorized, viewer.id, locationFilter, filter]);

  // Aggregate KPI strip counts
  const metrics = useMemo(() => {
    const scoped = isAuthorized
      ? records
      : records.filter((r) => r.employeeId === viewer.id || r.supervisorId === viewer.id);
    const present = scoped.filter((r) => r.status === 'Present').length;
    const late = scoped.filter((r) => r.status === 'Late' || r.status === 'Early Out').length;
    const awaiting = scoped.filter(
      (r) =>
        r.explanationStatus === 'question_asked' ||
        (r.explanationStatus === 'pending' && resolveEffectiveDecision(r) === 'none')
    ).length;
    const warnings = scoped.filter((r) => resolveEffectiveDecision(r) === 'warning').length;
    const totalDeduction = scoped.reduce((sum, r) => {
      const dec = resolveEffectiveDecision(r);
      if (dec === 'warning' || dec === 'approved') return sum;
      return sum + (Number(r.salaryDeductionBdt) || 0);
    }, 0);
    return { present, late, awaiting, warnings, totalDeduction };
  }, [records, isAuthorized, viewer.id]);

  const handleRecordPunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const matchedDevice = devices.find((d) => d.location === punchLocation) || devices[0];
      const res = await storageService.recordAttendancePunch({
        employeeId: punchEmpId,
        date: punchDate,
        punchIn,
        punchOut,
        location: punchLocation,
        deviceId: matchedDevice?.id,
        verificationMethod: punchMethod,
      });
      onUpdated(res.bootstrap);
      setShowPunchModal(false);
      setNotice(
        isBn
          ? `${punchLocation === 'FACTORY' ? 'ফ্যাক্টরি' : 'HQ'} (${punchMethod === 'face' ? 'Face Scan' : 'Fingerprint'}) পাঞ্চ সংরক্ষিত হয়েছে — স্ট্যাটাস: ${res.attendanceRecord.status}।`
          : `Biometric punch recorded (${punchLocation} · ${punchMethod === 'face' ? 'Face Scan' : 'Fingerprint'}) — Status: ${res.attendanceRecord.status}.`
      );
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Biometric Punch (${punchLocation} / ${punchMethod})`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'HR & Payroll',
        approvedBy: 'Biometric Verified',
        actionTaken: `Recorded ${res.attendanceRecord.status}`,
        nextUser: res.attendanceRecord.status === 'Late' ? 'Authorized Reviewer' : 'Completed',
        status: 'Approved',
        progressPct: 100,
        reason: `Punch recorded via ${matchedDevice?.name || punchLocation}.`,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to record biometric attendance punch.');
    } finally {
      setBusy(false);
    }
  };

  const handleAskQuestion = async (record: AttendanceRecord) => {
    const q = askText.trim();
    if (!q) {
      setErrorMsg(isBn ? 'অনুগ্রহ করে প্রশ্নটি লিখুন।' : 'Please enter a question for the employee.');
      return;
    }
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await storageService.askAttendanceQuestion({ id: record.id, questionText: q });
      onUpdated(res.bootstrap);
      setAskTargetId(null);
      setAskText('');
      setNotice(
        isBn
          ? 'দেরিতে আসার কারণ জানতে চেয়ে কর্মীর কাছে প্রশ্ন পাঠানো হয়েছে।'
          : 'Explanation request sent to the employee with in-app notification.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send explanation query.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (record: AttendanceRecord) => {
    const ans = (answerDrafts[record.id] || '').trim();
    if (!ans) {
      setErrorMsg(isBn ? 'অনুগ্রহ করে আপনার কারণ লিখুন।' : 'Please enter your explanation answer.');
      return;
    }
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await storageService.updateAttendanceExplanation({
        id: record.id,
        explanationText: ans,
        explanationStatus: 'pending',
      });
      onUpdated(res.bootstrap);
      setAnswerDrafts((prev) => ({ ...prev, [record.id]: '' }));
      setNotice(
        isBn
          ? 'আপনার উত্তর জমা হয়েছে। অনুমোদিত কর্মকর্তা পর্যালোচনা করে Approve, Warning (৳০) অথবা Decline করবেন।'
          : 'Your explanation has been submitted for review (Approve, Warning with ৳0 cut, or Decline).'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit explanation.');
    } finally {
      setBusy(false);
    }
  };

  const openDecisionModal = (record: AttendanceRecord, initialDecision: Exclude<AttendanceDecision, 'none'>) => {
    const emp = employeeMap.get(record.employeeId);
    const defaultDeduct =
      initialDecision === 'declined' && emp?.salaryBdt
        ? computeAttendanceDeductionBdt({
            monthlySalaryBdt: emp.salaryBdt,
            status: record.status,
            decision: 'declined',
            policy,
          })
        : 0;
    setDecisionTarget(record);
    setDecisionType(initialDecision);
    setDecisionNote('');
    setCustomDeduction(initialDecision === 'declined' ? String(defaultDeduct) : '0');
  };

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const parsedDeduction =
        decisionType === 'declined' && customDeduction.trim() !== ''
          ? Math.max(0, Number(customDeduction) || 0)
          : 0;
      const res = await storageService.decideAttendanceRecord({
        id: decisionTarget.id,
        decision: decisionType,
        decisionNote: decisionNote.trim(),
        customDeductionBdt: decisionType === 'declined' ? parsedDeduction : 0,
      });
      onUpdated(res.bootstrap);
      const saved = res.attendanceRecord;
      setDecisionTarget(null);
      setDecisionNote('');
      setNotice(
        decisionType === 'approved'
          ? isBn
            ? `অনুমোদিত (Approved) — বেতন থেকে ৳০ কর্তন।`
            : `Approved — ৳0 salary deduction.`
          : decisionType === 'warning'
          ? isBn
            ? `সতর্কবার্তা (Warning) জারি করা হয়েছে — বেতন থেকে কোনো টাকা কাটা হয়নি (৳০ কর্তন)।`
            : `Formal Warning issued — strictly NO salary deduction (৳0 deducted).`
          : isBn
          ? `প্রত্যাখ্যাত (Declined) — বেতন থেকে ৳${saved.salaryDeductionBdt || 0} কর্তন করা হয়েছে।`
          : `Declined — ৳${saved.salaryDeductionBdt || 0} deducted from payroll.`
      );
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Attendance Decision: ${decisionType.toUpperCase()}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: employeeMap.get(decisionTarget.employeeId)?.nameEn || decisionTarget.employeeId,
        approvedBy: `${viewer.nameEn} (${viewer.role})`,
        actionTaken:
          decisionType === 'warning'
            ? 'Warning Issued (৳0 Deduction)'
            : decisionType === 'approved'
            ? 'Approved (৳0 Deduction)'
            : `Declined (৳${saved.salaryDeductionBdt || 0} Deducted)`,
        nextUser: 'Payroll & KPI Ledger',
        status: 'Approved',
        progressPct: 100,
        reason: decisionNote.trim() || `Decision: ${decisionType}`,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save attendance decision.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await storageService.saveAttendancePolicy(policyDraft);
      onUpdated(res.bootstrap);
      setShowPolicyModal(false);
      setNotice(
        isBn
          ? 'HQ ও ফ্যাক্টরি শিফট এবং কর্তন নীতি সফলভাবে সংরক্ষিত হয়েছে।'
          : 'HQ & Factory shift timings and deduction policy updated.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update attendance policy.');
    } finally {
      setBusy(false);
    }
  };

  const displayedRecords = showAllLogs ? visibleRecords : visibleRecords.slice(0, 10);
  const displayedStaff = showAllStaff ? attendanceSummaries : attendanceSummaries.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Feedback Banners */}
      {notice && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HQ & Factory Biometric Machine Network Header */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-5">
        <div className="flex flex-col gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-interactive)] mb-1">
              <Fingerprint className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'বায়োমেট্রিক হাজিরা ও বেতন নীতি' : 'Biometric Attendance & Payroll Governance'}</span>
            </div>
            <h2 className="text-lg font-display font-bold text-[var(--text-primary)] leading-snug">
              {isBn
                ? 'HQ ও Factory — ফিঙ্গারপ্রিন্ট ও ফেস স্ক্যান সিস্টেম'
                : 'HQ & Factory Fingerprint + Face Scan Machines'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-3xl leading-relaxed">
              {isBn
                ? 'দেরিতে আসার জন্য কর্তৃপক্ষ কারণ জানতে চাইলে কর্মী উত্তর দেবেন। উত্তর সন্তোষজনক হলে Approve (৳০), Warning দিলে বেতন থেকে কোনো টাকা কাটা যাবে না (৳০), আর Decline হলে বেতন থেকে কর্তন হবে।'
                : 'Authorized reviewers query late entries, staff submit reasons, then choose Approve (৳0 cut), Warning (STRICTLY ৳0 salary deduction), or Decline (auto salary deduction + KPI impact).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAuthorized && (
              <button
                type="button"
                onClick={() => setShowPairingWizard(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition shadow-sm whitespace-nowrap shrink-0"
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                {isBn ? 'পেয়ারিং উইজার্ড' : 'Pairing Wizard'}
              </button>
            )}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => {
                  setSimulatorTargetDevice(devices[0] || null);
                  setShowSimulatorModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 transition shadow-sm whitespace-nowrap shrink-0"
              >
                <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                {isBn ? 'স্ক্যান সিমুলেটর' : 'Scan Simulator'}
              </button>
            )}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => {
                  setConnectTargetDevice(null);
                  setConnectInitialTab('device');
                  setShowConnectModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 transition shadow-sm whitespace-nowrap shrink-0"
              >
                <Plug className="w-3.5 h-3.5 shrink-0" />
                {isBn ? 'মেশিন কানেক্ট করুন' : 'Connect Machine'}
              </button>
            )}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => {
                  setBreakdownEmpId(null);
                  setShowBreakdownModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition shadow-sm whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                {isBn ? 'KPI ও বেতন কর্তন বিশ্লেষণ' : 'KPI & Salary Breakdown'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPunchEmpId(viewer.id);
                setShowPunchModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] transition shadow-sm whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              {isBn ? 'ফিঙ্গার / ফেস পাঞ্চ এন্ট্রি' : 'Log Finger / Face Punch'}
            </button>
            {isAuthorized && (
              <button
                type="button"
                onClick={() => {
                  setPolicyDraft(policy);
                  setShowPolicyModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-card)] text-[var(--text-primary)] transition whitespace-nowrap shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5 shrink-0" />
                {isBn ? 'শিফট ও কর্তন নীতি' : 'Shift & Deduction Rules'}
              </button>
            )}
          </div>
        </div>

        {/* Sub-view Switcher: Attendance Overview vs Real-Time Sync Log */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubView('overview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold whitespace-nowrap shrink-0 transition ${
              subView === 'overview'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5 shrink-0" />
            {isBn ? 'হাজিরা, কারণ ও সিদ্ধান্ত' : 'Attendance & Decisions'}
          </button>
          <button
            type="button"
            onClick={() => setSubView('sync-log')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold whitespace-nowrap shrink-0 transition ${
              subView === 'sync-log'
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            {isBn ? 'রিয়েল-টাইম সিঙ্ক লগ (Live)' : 'Real-Time Sync Log'}
          </button>
        </div>

        {/* Biometric Device Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {devices.map((dev) => {
            const devPunchCount = records.filter(
              (r) => r.deviceId === dev.id || (r.location === dev.location && !r.deviceId)
            ).length;
            const isFactory = dev.location === 'FACTORY';
            return (
              <div
                key={dev.id}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isFactory
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {isFactory ? <Factory className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">{dev.name}</p>
                      <p className="text-[11px] font-mono text-[var(--text-secondary)] truncate">
                        {dev.code} · {dev.location}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <TerminalPingBadge
                      state={resolveTerminalHealth(dev).state}
                      lastHeartbeatAt={dev.lastSyncAt || null}
                      isBn={isBn}
                      compact
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    <Fingerprint className="w-3 h-3 text-[var(--brand-interactive)]" />
                    Fingerprint
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    <ScanFace className="w-3 h-3 text-emerald-500" />
                    Face Scan
                  </span>
                </div>

                <div className="flex flex-col gap-1 text-[11px] text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="tabular-nums">
                      Shift: <strong className="text-[var(--text-primary)]">{dev.shiftStart}</strong> (+{dev.graceMinutes}m)
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--brand-interactive)]">
                      {devPunchCount} {isBn ? 'টি পাঞ্চ' : 'logs'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono tabular-nums opacity-85">
                    {isBn ? 'লাস্ট হার্টবিট:' : 'Last heartbeat:'}{' '}
                    {dev.lastSyncAt
                      ? new Date(dev.lastSyncAt).toLocaleString('en-GB', {
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </div>
                </div>

                {isAuthorized && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setConnectTargetDevice(dev);
                        setConnectInitialTab('device');
                        setShowConnectModal(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] transition whitespace-nowrap"
                    >
                      <Settings2 className="w-3 h-3 shrink-0" />
                      {isBn ? 'সেটআপ' : 'Configure'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConnectTargetDevice(dev);
                        setConnectInitialTab('test');
                        setShowConnectModal(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition whitespace-nowrap"
                    >
                      <Activity className="w-3 h-3 shrink-0" />
                      {isBn ? 'টেস্ট পিং' : 'Test Ping'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {subView === 'sync-log' ? (
        <BiometricSyncLogPanel
          language={language}
          isAuthorized={isAuthorized}
          onOpenPairingWizard={isAuthorized ? () => setShowPairingWizard(true) : undefined}
          onOpenSimulator={
            isAuthorized
              ? () => {
                  setSimulatorTargetDevice(devices[0] || null);
                  setShowSimulatorModal(true);
                }
              : undefined
          }
        />
      ) : (
      <>
      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>{isBn ? 'সময়মতো উপস্থিত' : 'On-Time Present'}</span>
            <UserCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {metrics.present}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>{isBn ? 'দেরি / ফ্ল্যাগড' : 'Late Entries'}</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {metrics.late}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>{isBn ? 'উত্তর/সিদ্ধান্ত বাকি' : 'Pending Query/Review'}</span>
            <HelpCircle className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400 mt-1">
            {metrics.awaiting}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>{isBn ? 'সতর্কবার্তা (৳০ কর্তন)' : 'Warnings (৳0 Cut)'}</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums mt-1">{metrics.warnings}</div>
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
            {isBn ? 'বেতন থেকে টাকা কাটা হয় না' : 'Zero salary deduction'}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[var(--text-secondary)]">
            <span>{isBn ? 'মোট কর্তন (Declined)' : 'Declined Deduction'}</span>
            <Wallet className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {formatBdt(metrics.totalDeduction)}
          </div>
        </div>
      </div>

      {/* Section: Late Entry Query -> Answer -> Approve / Warning (৳0) / Decline Queue */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'দেরি প্রবেশের কারণ, উত্তর ও সিদ্ধান্ত (Approve / Warning / Decline)'
                : 'Attendance Logs, Late Entry Queries & 3-Way Decisions'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isBn
                ? 'Rule: Approve = ৳০ কর্তন · Warning = ৳০ কর্তন (কোনো টাকা কাটা যাবে না) · Decline = বেতন থেকে কর্তন।'
                : 'Policy Rule: Approve = ৳0 · Warning = STRICTLY ৳0 (no money deducted) · Decline = Salary deducted.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <select
              aria-label="Filter by HQ or Factory"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as 'ALL' | BiometricLocation)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] whitespace-nowrap"
            >
              <option value="ALL">{isBn ? 'সকল লোকেশন (HQ + Factory)' : 'All Locations (HQ + Factory)'}</option>
              <option value="HQ">Uttara HQ</option>
              <option value="FACTORY">Gazipur Factory</option>
            </select>
            {isAuthorized && (
              <>
                <button
                  type="button"
                  disabled={visibleRecords.length === 0}
                  onClick={() => {
                    const { fileName, rowCount } = exportBiometricAttendanceCsv(
                      visibleRecords,
                      data.employees
                    );
                    setNotice(
                      isBn
                        ? `হাজিরা CSV ডাউনলোড হয়েছে: ${fileName} (${rowCount}টি রেকর্ড)`
                        : `Exported ${fileName} (${rowCount} attendance records).`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={visibleRecords.length === 0}
                  onClick={() => {
                    const { fileName, rowCount, pageCount } = exportBiometricAttendancePdf(
                      visibleRecords,
                      data.employees
                    );
                    setNotice(
                      isBn
                        ? `হাজিরা PDF ডাউনলোড হয়েছে: ${fileName} (${rowCount}টি রেকর্ড, ${pageCount} পৃষ্ঠা)`
                        : `Exported ${fileName} (${rowCount} records, ${pageCount} page(s)).`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  PDF
                </button>
              </>
            )}
          </div>
        </div>

        {/* Clean Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              ['all', isBn ? 'সব' : 'All'],
              ['flagged', isBn ? 'দেরি / অনুপস্থিত' : 'Late / Flagged'],
              ['needs_answer', isBn ? 'উত্তর প্রয়োজন' : 'Needs Answer'],
              ['awaiting_decision', isBn ? 'সিদ্ধান্তের অপেক্ষায়' : 'Ready for Review'],
              ['warning', isBn ? 'Warning (৳০)' : 'Warnings (৳0)'],
              ['declined', isBn ? 'Declined (কর্তন)' : 'Declined (Deducted)'],
              ['approved', isBn ? 'Approved' : 'Approved'],
            ] as Array<[LogFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Log Cards (Zero Nested Scrollbars) */}
        <div className="space-y-3">
          {displayedRecords.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)]">
              {isBn
                ? 'এই ফিল্টারে কোনো হাজিরা রেকর্ড পাওয়া যায়নি।'
                : 'No attendance records match the current filter.'}
            </div>
          ) : (
            displayedRecords.map((rec) => {
              const emp = employeeMap.get(rec.employeeId);
              const decision = resolveEffectiveDecision(rec);
              const isOwner = rec.employeeId === viewer.id;
              const isLateOrAbsent = rec.status === 'Late' || rec.status === 'Absent' || rec.status === 'Early Out';

              return (
                <div
                  key={rec.id}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)]">
                          {emp?.nameEn || rec.employeeId}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                          {emp?.employeeCode || ''}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            rec.status === 'Present'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : rec.status === 'Absent'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {rec.status}
                          {rec.lateMinutes ? ` · ${rec.lateMinutes}m` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {rec.location === 'FACTORY' ? (
                            <Factory className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Building2 className="w-3 h-3 text-sky-500" />
                          )}
                          {rec.location || 'HQ'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {rec.verificationMethod === 'face' ? (
                            <ScanFace className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Fingerprint className="w-3 h-3 text-[var(--brand-interactive)]" />
                          )}
                          {rec.verificationMethod === 'face'
                            ? 'Face Scan'
                            : rec.verificationMethod === 'manual_override'
                            ? 'Manual'
                            : 'Fingerprint'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {rec.date} · In: <strong className="text-[var(--text-primary)]">{rec.punchIn || '—'}</strong> · Out:{' '}
                        <strong className="text-[var(--text-primary)]">{rec.punchOut || '—'}</strong>
                        {rec.deviceName ? ` · ${rec.deviceName}` : ''}
                      </p>
                    </div>

                    {/* Decision Outcome Pill */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {decision === 'approved' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isBn ? 'অনুমোদিত · ৳০ কর্তন' : 'Approved · ৳0 Cut'}
                        </span>
                      )}
                      {decision === 'warning' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {isBn ? 'সতর্কবার্তা · ৳০ কর্তন' : 'Warning · ৳0 Deducted'}
                        </span>
                      )}
                      {decision === 'declined' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40 tabular-nums">
                          <XCircle className="w-3.5 h-3.5" />
                          {isBn
                            ? `প্রত্যাখ্যাত · ৳${rec.salaryDeductionBdt || 0} কর্তন`
                            : `Declined · -৳${rec.salaryDeductionBdt || 0}`}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Question asked by Authorized Person */}
                  {rec.questionText && (
                    <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/25 text-xs space-y-1">
                      <div className="font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5" />
                        {isBn ? 'কর্তৃপক্ষের প্রশ্ন' : 'Query from'}{' '}
                        {rec.questionByName || 'Authorized Reviewer'}:
                      </div>
                      <p className="text-[var(--text-primary)]">{rec.questionText}</p>
                    </div>
                  )}

                  {/* Staff Answer */}
                  {rec.explanationText && (
                    <div className="p-3 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs space-y-1">
                      <div className="font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isBn ? 'কর্মীর উত্তর' : 'Employee Answer'}:
                      </div>
                      <p className="text-[var(--text-primary)]">{rec.explanationText}</p>
                    </div>
                  )}

                  {/* Decision Note */}
                  {rec.decisionNote && decision !== 'none' && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      <strong>{rec.decisionByName || 'Reviewer'}:</strong> {rec.decisionNote}
                    </p>
                  )}

                  {/* Inline Ask Box for Authorized Person */}
                  {isAuthorized && askTargetId === rec.id && (
                    <div className="p-3 rounded-lg bg-[var(--surface-card)] border border-sky-500/40 space-y-2">
                      <textarea
                        rows={2}
                        value={askText}
                        onChange={(e) => setAskText(e.target.value)}
                        placeholder={
                          isBn
                            ? 'দেরিতে আসার কারণ জানতে চেয়ে প্রশ্ন লিখুন...'
                            : 'Ask the employee to explain their late arrival...'
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAskTargetId(null);
                            setAskText('');
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAskQuestion(rec)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {isBn ? 'প্রশ্ন পাঠান' : 'Send Query'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Answer Input for Employee (when asked or self-explaining a late entry) */}
                  {isOwner && isLateOrAbsent && decision === 'none' && (
                    <div className="p-3 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] space-y-2">
                      <textarea
                        rows={2}
                        value={answerDrafts[rec.id] || ''}
                        onChange={(e) =>
                          setAnswerDrafts((prev) => ({ ...prev, [rec.id]: e.target.value }))
                        }
                        placeholder={
                          isBn
                            ? 'আপনার দেরি বা অনুপস্থিতির সঠিক কারণ লিখুন...'
                            : 'Write your explanation / reason for this late entry...'
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSubmitAnswer(rec)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {isBn ? 'কারণ / উত্তর জমা দিন' : 'Submit Answer'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Authorized Action Buttons */}
                  {isAuthorized && isLateOrAbsent && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      {!rec.questionText && decision === 'none' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAskTargetId(rec.id);
                            setAskText(
                              `Please explain the ${rec.status.toLowerCase()} entry (${rec.punchIn || rec.date}) recorded at ${rec.location || 'HQ'}.`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          {isBn ? 'কারণ জানতে চান' : 'Ask Reason'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openDecisionModal(rec, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBn ? 'Approve (৳০)' : 'Approve (৳0)'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openDecisionModal(rec, 'warning')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition"
                        title={
                          isBn
                            ? 'সতর্কবার্তা দিলে বেতন থেকে কোনো টাকা কাটা যাবে না'
                            : 'Warning records caution with strictly ZERO salary deduction'
                        }
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {isBn ? 'Warning (৳০ কর্তন)' : 'Warning (৳0 Cut)'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openDecisionModal(rec, 'declined')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {isBn ? 'Decline (Salary Deduct)' : 'Decline (Deduct Salary)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {visibleRecords.length > 10 && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setShowAllLogs((p) => !p)}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] transition"
            >
              {showAllLogs
                ? isBn
                  ? 'কম দেখান'
                  : 'Show Less'
                : isBn
                ? `আরও দেখান (${visibleRecords.length - 10})`
                : `Show All (${visibleRecords.length})`}
            </button>
          </div>
        )}
      </section>

      {/* Section: Attendance -> KPI & Salary Deduction Impact Table */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="p-5 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
              {isBn
                ? 'উপস্থিতির ভিত্তিতে KPI ও বেতন (Salary) হিসাব'
                : 'Attendance-Based KPI & Salary Impact Summary'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {isBn
                ? 'Warning ও Approved ক্ষেত্রে কোনো টাকা কাটা হয় না; শুধু Declined ও অননুমোদিত অনুপস্থিতিতে বেতন কর্তন হয়।'
                : 'Approved & Warning entries incur ৳0 deduction; only Declined late entries and unexcused absences deduct salary.'}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
            HQ {policy.hqShiftStart} · Factory {policy.factoryShiftStart} · Grace {policy.graceMinutes}m
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[var(--surface-elevated)] text-[11px] text-[var(--text-secondary)]">
              <tr>
                <th className="py-3 px-4">{isBn ? 'কর্মী' : 'Employee'}</th>
                <th className="py-3 px-3">{isBn ? 'ইউনিট' : 'Unit'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'উপস্থিত' : 'On-Time'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'দেরি' : 'Late'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'Warning (৳০)' : 'Warnings (৳0)'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'Declined' : 'Declined'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'KPI প্রভাব' : 'KPI Score'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'মূল বেতন' : 'Base Salary'}</th>
                <th className="py-3 px-3 text-right">{isBn ? 'কর্তন' : 'Deduction'}</th>
                <th className="py-3 px-4 text-right">{isBn ? 'প্রদেয় বেতন' : 'Net Payable'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {displayedStaff.map((row) => (
                <tr
                  key={row.employeeId}
                  onClick={() => {
                    if (isAuthorized) {
                      setBreakdownEmpId(row.employeeId);
                      setShowBreakdownModal(true);
                    }
                  }}
                  className={`hover:bg-[var(--surface-elevated)]/40 ${isAuthorized ? 'cursor-pointer' : ''}`}
                >
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--text-primary)]">{row.nameEn}</div>
                    <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                      {row.employeeCode} · {row.departmentName}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[var(--text-secondary)]">{row.location}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {row.onTimeDays}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {row.lateDays}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {row.warningsCount > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                        {row.warningsCount} (৳0)
                      </span>
                    ) : (
                      '0'
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                    {row.declinedCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    <span className="font-bold text-[var(--text-primary)]">{row.effectiveKpiScore}%</span>
                    {row.kpiDelta < 0 ? (
                      <span className="ml-1 inline-flex items-center text-[10px] text-rose-500">
                        <TrendingDown className="w-3 h-3 mr-0.5" />
                        {row.kpiDelta}
                      </span>
                    ) : (
                      <span className="ml-1 inline-flex items-center text-[10px] text-emerald-500">
                        <TrendingUp className="w-3 h-3" />
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatBdt(row.baseSalaryBdt)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
                    {row.salaryDeductionBdt > 0 ? `-${formatBdt(row.salaryDeductionBdt)}` : '৳0'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                    {formatBdt(row.netPayableSalaryBdt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {attendanceSummaries.length > 10 && (
          <div className="p-3 border-t border-[var(--border-subtle)] flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllStaff((p) => !p)}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--brand-primary)] transition"
            >
              {showAllStaff
                ? isBn
                  ? 'কম দেখান'
                  : 'Show Less'
                : isBn
                ? `সকল কর্মী দেখান (${attendanceSummaries.length})`
                : `Show All Staff (${attendanceSummaries.length})`}
            </button>
          </div>
        )}
      </section>
      </>
      )}

      {/* Connect / Configure Biometric Machines Modal */}
      {showConnectModal && (
        <BiometricConnectModal
          open={showConnectModal}
          onClose={() => setShowConnectModal(false)}
          language={language}
          devices={devices}
          initialDevice={connectTargetDevice}
          initialTab={connectInitialTab}
          onUpdated={(updated, message) => {
            onUpdated(updated);
            setNotice(message);
          }}
        />
      )}

      {/* Guided Hardware Pairing Wizard Modal */}
      {showPairingWizard && (
        <BiometricPairingWizardModal
          open={showPairingWizard}
          onClose={() => setShowPairingWizard(false)}
          language={language}
          devices={devices}
          defaultLocation={locationFilter === 'FACTORY' ? 'FACTORY' : 'HQ'}
          onUpdated={(updated, message) => {
            onUpdated(updated);
            setNotice(message);
          }}
          onOpenSyncLog={() => setSubView('sync-log')}
          onOpenSimulator={(dev) => {
            setSimulatorTargetDevice(dev);
            setShowSimulatorModal(true);
          }}
        />
      )}

      {/* Biometric Scan Payload Simulator Modal */}
      {showSimulatorModal && (
        <BiometricSimulatorModal
          open={showSimulatorModal}
          onClose={() => setShowSimulatorModal(false)}
          language={language}
          devices={devices}
          employees={data.employees}
          initialDevice={simulatorTargetDevice}
          onUpdated={(updated, message) => {
            onUpdated(updated);
            setNotice(message);
          }}
          onOpenSyncLog={() => setSubView('sync-log')}
        />
      )}

      {/* Visual KPI & Salary Deduction Breakdown Modal (Pre-Payroll Approval) */}
      {showBreakdownModal && (
        <KpiSalaryBreakdownModal
          open={showBreakdownModal}
          onClose={() => setShowBreakdownModal(false)}
          language={language}
          data={data}
          policy={policy}
          summaries={attendanceSummaries}
          records={records}
          initialEmployeeId={breakdownEmpId}
          isAuthorized={isAuthorized}
          onQuickDecide={(record, decision) => {
            setShowBreakdownModal(false);
            openDecisionModal(record, decision);
          }}
          onApproved={(updated, message) => {
            onUpdated(updated);
            setNotice(message);
          }}
        />
      )}

      {/* MODAL 1: 3-Way Authorized Decision Modal (Approve / Warning / Decline) */}
      {decisionTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmDecision(e)}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
                  {isBn ? 'সিদ্ধান্ত নিশ্চিত করুন' : 'Confirm Attendance Decision'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {employeeMap.get(decisionTarget.employeeId)?.nameEn || decisionTarget.employeeId} ·{' '}
                  {decisionTarget.date} ({decisionTarget.status})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                aria-label="Close decision modal"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3 Outcome Switcher */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setDecisionType('approved');
                  setCustomDeduction('0');
                }}
                className={`p-2.5 rounded-xl border font-semibold text-center transition ${
                  decisionType === 'approved'
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                Approve
                <span className="block text-[10px] opacity-90 font-normal">৳0 Cut</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDecisionType('warning');
                  setCustomDeduction('0');
                }}
                className={`p-2.5 rounded-xl border font-semibold text-center transition ${
                  decisionType === 'warning'
                    ? 'bg-amber-500 border-amber-400 text-slate-950'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                Warning
                <span className="block text-[10px] opacity-90 font-normal">৳0 Cut</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDecisionType('declined');
                  const emp = employeeMap.get(decisionTarget.employeeId);
                  const d = emp?.salaryBdt
                    ? computeAttendanceDeductionBdt({
                        monthlySalaryBdt: emp.salaryBdt,
                        status: decisionTarget.status,
                        decision: 'declined',
                        policy,
                      })
                    : policy.fixedLateDeductionBdt;
                  setCustomDeduction(String(d));
                }}
                className={`p-2.5 rounded-xl border font-semibold text-center transition ${
                  decisionType === 'declined'
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                Decline
                <span className="block text-[10px] opacity-90 font-normal">Deduct ৳</span>
              </button>
            </div>

            {decisionType === 'warning' && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  {isBn
                    ? 'সতর্কবার্তা (Warning) নীতি: কর্মীর রেকর্ডে সতর্কবার্তা যোগ হবে, কিন্তু বেতন থেকে কোনো টাকা কাটা যাবে না (৳০ কর্তন)।'
                    : 'Warning Policy: An official warning will be logged, and strictly NO money (৳0) will be deducted from salary.'}
                </span>
              </div>
            )}

            {decisionType === 'approved' && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-200">
                {isBn
                  ? 'উত্তর সন্তোষজনক — কোনো বেতন কর্তন বা KPI পেনাল্টি হবে না (৳০)।'
                  : 'Explanation accepted — zero salary deduction (৳0) and zero KPI penalty.'}
              </div>
            )}

            {decisionType === 'declined' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  {isBn ? 'বেতন কর্তনের পরিমাণ (BDT ৳)' : 'Salary Deduction Amount (BDT ৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={customDeduction}
                  onChange={(e) => setCustomDeduction(e.target.value)}
                  className="w-full rounded-lg border border-rose-500/40 bg-[var(--surface-elevated)] px-3.5 py-2 text-sm font-mono tabular-nums text-[var(--text-primary)]"
                />
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  {isBn
                    ? `Declined হলে বেতন থেকে এই টাকা কর্তন হবে এবং KPI থেকে -${policy.kpiPenaltyPerDeclinedLate} পয়েন্ট প্রভাব পড়বে।`
                    : `Declining deducts this amount from payroll and applies -${policy.kpiPenaltyPerDeclinedLate} KPI impact.`}
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                {isBn ? 'মন্তব্য / নোট' : 'Decision Note / Remark'}
              </label>
              <textarea
                rows={2}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={
                  isBn ? 'সিদ্ধান্তের সংক্ষিপ্ত কারণ লিখুন...' : 'Optional note for employee & audit log...'
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-5 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 ${
                  decisionType === 'approved'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : decisionType === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {busy
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : decisionType === 'warning'
                  ? isBn
                    ? 'Warning জারি করুন (৳০)'
                    : 'Issue Warning (৳0 Cut)'
                  : decisionType === 'approved'
                  ? isBn
                    ? 'Approve করুন (৳০)'
                    : 'Confirm Approve (৳0)'
                  : isBn
                  ? 'Decline ও কর্তন করুন'
                  : 'Confirm Decline & Deduct'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Record Biometric Punch (HQ / Factory Fingerprint or Face Scan) */}
      {showPunchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleRecordPunch(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
                {isBn ? 'বায়োমেট্রিক পাঞ্চ (Fingerprint / Face)' : 'Log Biometric Attendance Punch'}
              </h3>
              <button type="button" onClick={() => setShowPunchModal(false)}>
                <X className="w-5 h-5 text-[var(--text-secondary)]" />
              </button>
            </div>

            {isAuthorized && (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {isBn ? 'কর্মী নির্বাচন' : 'Employee'}
                </label>
                <select
                  value={punchEmpId}
                  onChange={(e) => setPunchEmpId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  {data.employees
                    .filter((e) => !e.isVacant && e.status !== 'exited')
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nameEn} ({emp.employeeCode})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  {isBn ? 'মেশিন লোকেশন' : 'Location'}
                </label>
                <select
                  value={punchLocation}
                  onChange={(e) => setPunchLocation(e.target.value as BiometricLocation)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-[var(--text-primary)]"
                >
                  <option value="HQ">Uttara HQ</option>
                  <option value="FACTORY">Gazipur Factory</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  {isBn ? 'ভেরিফিকেশন মাধ্যম' : 'Method'}
                </label>
                <select
                  value={punchMethod}
                  onChange={(e) => setPunchMethod(e.target.value as BiometricMethod)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-[var(--text-primary)]"
                >
                  <option value="fingerprint">Fingerprint</option>
                  <option value="face">Face Scan</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Date</label>
                <input
                  type="date"
                  value={punchDate}
                  onChange={(e) => setPunchDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Punch In</label>
                <input
                  type="text"
                  value={punchIn}
                  onChange={(e) => setPunchIn(e.target.value)}
                  placeholder="09:05 AM"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2 text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Punch Out</label>
                <input
                  type="text"
                  value={punchOut}
                  onChange={(e) => setPunchOut(e.target.value)}
                  placeholder="05:30 PM"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2 text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowPunchModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[var(--brand-primary)] disabled:opacity-50"
              >
                {busy ? 'Saving...' : isBn ? 'পাঞ্চ সংরক্ষণ করুন' : 'Save Punch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: Shift Timing & Deduction Rules */}
      {showPolicyModal && isAuthorized && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSavePolicy(e)}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-display font-bold text-[var(--text-primary)]">
                {isBn ? 'HQ ও ফ্যাক্টরি শিফট ও বেতন কর্তন নীতি' : 'Shift Timing & Deduction Policy'}
              </h3>
              <button type="button" onClick={() => setShowPolicyModal(false)}>
                <X className="w-5 h-5 text-[var(--text-secondary)]" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">HQ Shift Start</label>
                <input
                  type="time"
                  value={policyDraft.hqShiftStart}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, hqShiftStart: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Factory Shift Start</label>
                <input
                  type="time"
                  value={policyDraft.factoryShiftStart}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, factoryShiftStart: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Grace Period (mins)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={policyDraft.graceMinutes}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, graceMinutes: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">Working Days / Month</label>
                <input
                  type="number"
                  min={15}
                  max={31}
                  value={policyDraft.workingDaysPerMonth}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, workingDaysPerMonth: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Declined Late Deduction Mode
                </label>
                <select
                  value={policyDraft.lateDeductionMode}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      lateDeductionMode: e.target.value as 'per_day_fraction' | 'fixed_bdt',
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                >
                  <option value="per_day_fraction">Day Rate Fraction</option>
                  <option value="fixed_bdt">Fixed BDT Amount</option>
                </select>
              </div>
              {policyDraft.lateDeductionMode === 'per_day_fraction' ? (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Fraction of Day (e.g. 0.5)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={policyDraft.lateDeductionDayFraction}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        lateDeductionDayFraction: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Fixed Late Deduction (BDT ৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={policyDraft.fixedLateDeductionBdt}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        fixedLateDeductionBdt: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  KPI Penalty (Declined Late)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={policyDraft.kpiPenaltyPerDeclinedLate}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      kpiPenaltyPerDeclinedLate: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  KPI Penalty (Warning — ৳0 cut)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={policyDraft.kpiPenaltyPerWarning}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      kpiPenaltyPerWarning: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[var(--brand-primary)] disabled:opacity-50"
              >
                {busy ? 'Saving...' : isBn ? 'নীতি সংরক্ষণ করুন' : 'Save Policy'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
