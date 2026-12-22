import React, { useState, useEffect } from 'react';
import { Language, MeetingRecord } from '../core/types';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import {
  Calendar,
  Users,
  PlusCircle,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  X,
  Video,
  Mic,
  PhoneCall,
  Radio,
  Square,
  Headphones,
} from 'lucide-react';
import { MeetingCallRoom } from './MeetingCallRoom';

interface MeetingsModuleViewProps {
  data: ErpBootstrapPayload;
  language?: Language;
  onUpdate: (updated: ErpBootstrapPayload) => void;
}

export const MeetingsModuleView: React.FC<MeetingsModuleViewProps> = ({
  data,
  language = 'en',
  onUpdate,
}) => {
  const isBn = language === 'bn';
  const viewer = data.viewer;
  const isMd = viewer.role === 'MD';
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // New meeting form state (MD only)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [locationOrLink, setLocationOrLink] = useState(
    'MinMax Executive Boardroom / Secure Google Meet Space'
  );
  const [selectedInvitees, setSelectedInvitees] = useState<string[]>([]);
  const [meetingMode, setMeetingMode] = useState<'audio' | 'video'>('video');
  const [activeCallMeeting, setActiveCallMeeting] = useState<MeetingRecord | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    try {
      const res = await storageService.fetchMeetings();
      setMeetings(res.meetings || []);
    } catch {
      setMeetings([]);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isMd) {
      const reason = 'Only MD can initiate meetings';
      setErrorMsg(`Failed + Reason: ${reason}`);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Schedule Meeting: ${title || 'Untitled'}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Managing Director (MD)',
        approvedBy: 'Rejected by System Guard',
        actionTaken: 'Initiate Meeting',
        nextUser: `${viewer.nameEn} (${viewer.role})`,
        status: 'Rejected',
        progressPct: 0,
        reason,
      });
      return;
    }

    if (!title.trim()) {
      setErrorMsg(isBn ? 'মিটিংয়ের শিরোনাম আবশ্যক।' : 'Meeting title is required.');
      return;
    }

    setLoading(true);
    try {
      const res = await storageService.createMeeting({
        title: title.trim(),
        agenda: agenda.trim(),
        durationMinutes,
        locationOrLink: locationOrLink.trim(),
        invitedEmployeeIds: selectedInvitees,
        meetingMode,
        scheduledAt: new Date().toISOString(),
      });

      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Schedule Meeting: ${title.trim()}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Selected Invitees',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: 'Scheduled Invite-Only Meeting',
        nextUser: 'Invited Attendees',
        status: 'Approved',
        progressPct: 100,
        reason: `Successfully scheduled invite-only executive meeting with ${selectedInvitees.length} participants.`,
      });

      onUpdate(res.bootstrap);
      setSuccessMsg(
        isBn
          ? 'আমন্ত্রিত মিটিং সফলভাবে নির্ধারিত হয়েছে এবং অডিট লগ সংরক্ষিত হয়েছে।'
          : 'Invite-only meeting successfully scheduled and audit trail recorded.'
      );
      setShowCreateModal(false);
      setTitle('');
      setAgenda('');
      setSelectedInvitees([]);
      await loadMeetings();
    } catch (err: any) {
      const msg = err?.message || 'Failed to create meeting';
      setErrorMsg(`Failed + Reason: ${msg}`);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Schedule Meeting: ${title.trim()}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Managing Director (MD)',
        approvedBy: 'Failed Execution',
        actionTaken: 'Schedule Meeting',
        nextUser: `${viewer.nameEn} (${viewer.role})`,
        status: 'Failed',
        progressPct: 50,
        reason: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAttend = async (meeting: MeetingRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await storageService.attendMeeting(meeting.id);
      onUpdate(res.bootstrap);
      setSuccessMsg(
        isBn
          ? `"${meeting.title}" মিটিংয়ে উপস্থিতি নিশ্চিত হয়েছে।`
          : `Successfully confirmed attendance for "${meeting.title}".`
      );
      await loadMeetings();
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Attend Meeting: ${meeting.title}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: meeting.createdByName,
        approvedBy: `${viewer.nameEn} (Confirmed Attendee)`,
        actionTaken: 'Confirmed Attendance',
        nextUser: 'Meeting Host',
        status: 'Approved',
        progressPct: 100,
        reason: 'User confirmed meeting attendance.',
      });
    } catch (err: any) {
      const msg = err?.message || 'You are not invited to this meeting';
      setErrorMsg(`Failed + Reason: ${msg}`);
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Attend Meeting: ${meeting.title}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Meeting Control',
        approvedBy: 'Access Denied',
        actionTaken: 'Join Meeting',
        nextUser: `${viewer.nameEn} (${viewer.role})`,
        status: 'Rejected',
        progressPct: 20,
        reason: msg,
      });
    }
  };

  const handleInstantCall = async (mode: 'audio' | 'video') => {
    if (!isMd) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await storageService.createInstantMeeting({
        mode,
        title:
          mode === 'audio'
            ? isBn
              ? 'এমডি জরুরি অডিও কনফারেন্স'
              : 'MD Instant Audio Conference'
            : isBn
            ? 'এমডি লাইভ ভিডিও মিটিং'
            : 'MD Instant Video Meeting',
      });
      onUpdate(res.bootstrap);
      await loadMeetings();
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Start Instant ${mode.toUpperCase()} Meeting`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Active Staff Invitees',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: `Launched Live ${mode.toUpperCase()} Room (${res.meeting.roomCode || res.meeting.id})`,
        nextUser: 'Invited Attendees',
        status: 'Approved',
        progressPct: 100,
        reason: 'MD started instant executive meeting room.',
      });
      setActiveCallMeeting(res.meeting);
    } catch (err: any) {
      setErrorMsg(`Failed + Reason: ${err?.message || 'Unable to launch instant meeting room.'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleStartAndJoin = async (meeting: MeetingRecord, mode?: 'audio' | 'video') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setActionBusyId(meeting.id);
    try {
      const targetMode = mode || meeting.meetingMode || 'video';
      const res = await storageService.startMeeting(meeting.id, targetMode);
      onUpdate(res.bootstrap);
      await loadMeetings();
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Start Live Room: ${meeting.title}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Invited Attendees',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: `Started Live ${targetMode.toUpperCase()} Room`,
        nextUser: 'Invited Attendees',
        status: 'Approved',
        progressPct: 100,
        reason: 'MD activated scheduled meeting room.',
      });
      setActiveCallMeeting(res.meeting);
    } catch (err: any) {
      setErrorMsg(`Failed + Reason: ${err?.message || 'Unable to start live meeting.'}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleEndLiveMeeting = async (meeting: MeetingRecord) => {
    if (!isMd) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setActionBusyId(meeting.id);
    try {
      const res = await storageService.endMeeting(meeting.id);
      onUpdate(res.bootstrap);
      await loadMeetings();
      setSuccessMsg(
        isBn
          ? `"${meeting.title}" মিটিং সমাপ্ত করা হয়েছে।`
          : `"${meeting.title}" has been ended for all participants.`
      );
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `End Live Room: ${meeting.title}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Meeting Control',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: 'Ended Live Meeting Room',
        nextUser: 'Archived',
        status: 'Approved',
        progressPct: 100,
        reason: 'MD closed the live meeting session.',
      });
    } catch (err: any) {
      setErrorMsg(`Failed + Reason: ${err?.message || 'Unable to end meeting.'}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const employees: SanitizedEmployee[] = Array.isArray(data.employees) ? data.employees : [];

  if (activeCallMeeting) {
    return (
      <MeetingCallRoom
        meeting={activeCallMeeting}
        viewer={viewer}
        language={language}
        onLeave={() => {
          setActiveCallMeeting(null);
          void loadMeetings();
        }}
        onMeetingEnded={() => {
          setActiveCallMeeting(null);
          void loadMeetings();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[var(--brand-bright)] text-xs font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4" />
            {isBn ? 'মিনম্যাক্স এক্সিকিউটিভ গভর্ন্যান্স' : 'MinMax Executive Governance'}
          </div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {isBn ? 'আমন্ত্রিত এমডি মিটিং সেকশন' : 'Invite-Only MD Meeting Section'}
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-1 max-w-2xl">
            {isBn
              ? 'শুধুমাত্র ব্যবস্থাপনা পরিচালক (MD) কর্তৃক নির্ধারিত গোপনীয় মিটিং। আমন্ত্রিত সদস্যরাই এখানে যোগ দিতে পারবেন।'
              : 'Confidential executive gatherings initiated exclusively by the Managing Director (MD). Access is restricted to invited personnel with immutable audit logging.'}
          </p>
        </div>
        {isMd ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleInstantCall('audio')}
              className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2.5 rounded-lg shadow-sm transition"
            >
              <Mic className="w-4 h-4" />
              {isBn ? 'তাৎক্ষণিক অডিও কল' : 'Instant Audio Call'}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleInstantCall('video')}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2.5 rounded-lg shadow-sm transition"
            >
              <Video className="w-4 h-4" />
              {isBn ? 'তাৎক্ষণিক ভিডিও মিটিং' : 'Instant Video Meeting'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold px-3.5 py-2.5 rounded-lg shadow-sm transition"
            >
              <PlusCircle className="w-4 h-4" />
              {isBn ? 'মিটিং নির্ধারণ' : 'Schedule Meeting'}
            </button>
          </div>
        ) : (
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] px-4 py-2.5 rounded-lg text-xs text-[var(--text-secondary)] flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isBn
                ? 'মিটিং তৈরি শুধুমাত্র MD-এর জন্য সংরক্ষিত। আমন্ত্রিত হলে এখান থেকে যুক্ত হন।'
                : 'Meeting creation is MD-only. Invited staff can join live Audio/Video rooms here.'}
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg flex items-center gap-3 text-xs font-medium">
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-4 py-3 rounded-lg flex items-center gap-3 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Meetings List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {meetings.length === 0 ? (
          <div className="col-span-full bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-12 text-center text-[var(--text-secondary)]">
            <Calendar className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {isBn ? 'কোনো মিটিং নির্ধারিত নেই' : 'No Meetings Scheduled'}
            </h3>
            <p className="text-xs mt-1">
              {isBn
                ? 'আপনার প্রোফাইলের জন্য কোনো গোপনীয় মিটিং নির্ধারিত নেই।'
                : 'There are no confidential meetings currently active or assigned to your profile.'}
            </p>
          </div>
        ) : (
          meetings.map((m) => {
            const isAttendee =
              m.invitedEmployeeIds?.includes(viewer.id) ||
              m.createdById === viewer.id ||
              isMd;
            const myAttendance = m.attendees?.find((a) => a.employeeId === viewer.id);
            return (
              <div
                key={m.id}
                className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-sm hover:border-[var(--brand-primary)] transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.liveActive ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/40">
                          <Radio className="w-3 h-3 animate-pulse" />
                          {isBn ? 'লাইভ' : 'LIVE'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--brand-bright)] border border-[var(--border-subtle)]">
                          {m.status.toUpperCase()}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                        {m.meetingMode === 'audio' ? (
                          <Headphones className="w-3 h-3" />
                        ) : (
                          <Video className="w-3 h-3" />
                        )}
                        {m.meetingMode === 'audio' ? 'AUDIO' : 'VIDEO'}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {m.durationMinutes} {isBn ? 'মিনিট' : 'mins'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mb-1.5">
                    {m.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-3 mb-4">
                    {m.agenda || (isBn ? 'গোপনীয় নির্বাহী ব্রিফিং।' : 'Confidential executive briefing.')}
                  </p>

                  <div className="space-y-2 text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-3 mb-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[var(--brand-bright)] shrink-0" />
                      <span>{new Date(m.scheduledAt).toLocaleString()}</span>
                    </div>
                    {m.roomCode && (
                      <div className="flex items-center gap-2">
                        <PhoneCall className="w-3.5 h-3.5 text-[var(--brand-bright)] shrink-0" />
                        <span className="font-mono text-[11px]">{m.roomCode}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[var(--brand-bright)] shrink-0" />
                      <span className="truncate">{m.locationOrLink}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-[var(--brand-bright)] shrink-0" />
                      <span>
                        {m.invitedEmployeeIds?.length || 0}{' '}
                        {isBn ? 'জন আমন্ত্রিত সদস্য' : 'Invited Attendees'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {isBn ? 'আয়োজক:' : 'Host:'} {m.createdByName}
                    </span>
                    {isAttendee ? (
                      myAttendance?.confirmed ? (
                        <span className="text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded-md border border-emerald-500/30 flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3 h-3" /> {isBn ? 'নিশ্চিত' : 'Confirmed'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAttend(m)}
                          className="text-[11px] font-semibold text-[var(--brand-bright)] hover:underline shrink-0"
                        >
                          {isBn ? 'উপস্থিতি নিশ্চিত' : 'Confirm RSVP'}
                        </button>
                      )
                    ) : (
                      <span className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 px-2.5 py-1 rounded-md border border-red-500/30 shrink-0">
                        {isBn ? 'আমন্ত্রিত মাত্র' : 'Invite Only'}
                      </span>
                    )}
                  </div>

                  {isAttendee && m.status !== 'completed' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {m.liveActive ? (
                        <button
                          type="button"
                          onClick={() => setActiveCallMeeting(m)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition shadow-sm"
                        >
                          {m.meetingMode === 'audio' ? (
                            <Headphones className="w-3.5 h-3.5" />
                          ) : (
                            <Video className="w-3.5 h-3.5" />
                          )}
                          {isBn ? 'লাইভ রুমে যোগ দিন' : 'Join Live Room'}
                        </button>
                      ) : isMd ? (
                        <button
                          type="button"
                          disabled={actionBusyId === m.id}
                          onClick={() => void handleStartAndJoin(m)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold px-3 py-2 rounded-lg transition shadow-sm"
                        >
                          {m.meetingMode === 'audio' ? (
                            <Mic className="w-3.5 h-3.5" />
                          ) : (
                            <Video className="w-3.5 h-3.5" />
                          )}
                          {isBn ? 'শুরু ও যোগ দিন' : 'Start & Join'}
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-[11px] text-[var(--text-secondary)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-lg">
                          {isBn ? 'MD শুরু করার অপেক্ষায়' : 'Awaiting MD to start'}
                        </span>
                      )}

                      {isMd && m.liveActive && (
                        <button
                          type="button"
                          disabled={actionBusyId === m.id}
                          onClick={() => void handleEndLiveMeeting(m)}
                          className="inline-flex items-center justify-center gap-1 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
                          title={isBn ? 'সবার জন্য মিটিং শেষ' : 'End meeting for everyone'}
                        >
                          <Square className="w-3 h-3 fill-current" />
                          {isBn ? 'শেষ' : 'End'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Meeting Modal (MD Only) */}
      {showCreateModal && isMd && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4">
              {isBn ? 'নতুন আমন্ত্রিত মিটিং নির্ধারণ' : 'Schedule Invite-Only Meeting'}
            </h2>
            <form onSubmit={handleCreateMeeting} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {isBn ? 'মিটিংয়ের শিরোনাম' : 'Meeting Title'}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Q1 Factory Expansion & Budget Review"
                  className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3.5 py-2 text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {isBn ? 'আলোচ্যসূচি ও বিবরণ' : 'Agenda & Description'}
                </label>
                <textarea
                  rows={3}
                  value={agenda}
                  onChange={(e) => setAgenda(e.target.value)}
                  placeholder="Outline key discussion points and expected outcomes..."
                  className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3.5 py-2 text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  {isBn ? 'মিটিংয়ের ধরন (অডিও / ভিডিও)' : 'Meeting Mode (Audio / Video)'}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMeetingMode('video')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition ${
                      meetingMode === 'video'
                        ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    {isBn ? 'ভিডিও মিটিং' : 'Video Meeting'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMeetingMode('audio')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition ${
                      meetingMode === 'audio'
                        ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
                        : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Headphones className="w-4 h-4" />
                    {isBn ? 'অডিও কল' : 'Audio Call'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    {isBn ? 'সময়কাল (মিনিট)' : 'Duration (Minutes)'}
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3.5 py-2 text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    {isBn ? 'স্থান / লিংক' : 'Location / Secure Link'}
                  </label>
                  <input
                    type="text"
                    value={locationOrLink}
                    onChange={(e) => setLocationOrLink(e.target.value)}
                    className="w-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3.5 py-2 text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
                  {isBn
                    ? 'আমন্ত্রিত সদস্য নির্বাচন করুন'
                    : 'Select Invitees (Invite-Only Access)'}
                </label>
                <div className="max-h-48 overflow-y-auto no-scrollbar space-y-1 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-2.5 rounded-lg">
                  {employees.map((emp: SanitizedEmployee) => {
                    const isSelected = selectedInvitees.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-[var(--surface-card)] cursor-pointer text-xs text-[var(--text-primary)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked)
                                setSelectedInvitees([...selectedInvitees, emp.id]);
                              else
                                setSelectedInvitees(
                                  selectedInvitees.filter((id) => id !== emp.id)
                                );
                            }}
                            className="rounded border-[var(--border-subtle)]"
                          />
                          <span className="truncate">{emp.nameEn}</span>
                        </div>
                        <span className="text-[var(--text-secondary)] shrink-0">
                          {emp.positionTitleEn} ({emp.role})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:bg-[var(--surface-card)] transition"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50 transition shadow-sm"
                >
                  {loading
                    ? isBn
                      ? 'নির্ধারণ হচ্ছে...'
                      : 'Scheduling...'
                    : isBn
                    ? 'নিশ্চিত ও নির্ধারণ করুন'
                    : 'Confirm & Schedule Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
