import React, { useState } from 'react';
import { MeetingRecord } from '../core/types';
import { SanitizedEmployee } from '../core/rbac';
import { ErpBootstrapPayload, storageService } from '../services/storageService';
import { logCommandFlow } from '../core/commandMonitor';
import { Calendar, Users, PlusCircle, ShieldCheck, CheckCircle2, AlertTriangle, Clock, MapPin, X } from 'lucide-react';

interface MeetingsModuleViewProps {
  data: ErpBootstrapPayload;
  onUpdate: (updated: ErpBootstrapPayload) => void;
}

export const MeetingsModuleView: React.FC<MeetingsModuleViewProps> = ({ data, onUpdate }) => {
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
  const [locationOrLink, setLocationOrLink] = useState('MinMax Executive Boardroom / Secure Google Meet Space');
  const [selectedInvitees, setSelectedInvitees] = useState<string[]>([]);

  // Load meetings on mount
  React.useEffect(() => {
    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    try {
      const res = await storageService.fetchMeetings();
      setMeetings(res.meetings || []);
    } catch {
      // fallback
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
      setErrorMsg('Meeting title is required.');
      return;
    }

    setLoading(true);
    try {
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Urgent Operational & HR',
        command: `Schedule Meeting: ${title}`,
        initiatedBy: `${viewer.nameEn} (${viewer.role})`,
        routedTo: 'Selected Invitees',
        approvedBy: `${viewer.nameEn} (MD)`,
        actionTaken: 'Scheduled Invite-Only Meeting',
        nextUser: 'Invited Attendees',
        status: 'Approved',
        progressPct: 100,
        reason: `Successfully scheduled invite-only executive meeting with ${selectedInvitees.length} participants.`,
      });

      const res = await storageService.createMeeting({
        title,
        agenda,
        durationMinutes,
        locationOrLink,
        invitedEmployeeIds: selectedInvitees,
        scheduledAt: new Date().toISOString(),
      });

      onUpdate(res.bootstrap);
      setSuccessMsg('Invite-only meeting successfully scheduled and audit trail recorded.');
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
        command: `Schedule Meeting: ${title}`,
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
      setSuccessMsg(`Successfully confirmed attendance for "${meeting.title}".`);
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

  const employees: SanitizedEmployee[] = Array.isArray(data.employees) ? data.employees : [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 py-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-800 to-indigo-950 border border-zinc-800 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4" />
            MinMax Executive Governance
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Invite-Only MD Meeting Section</h1>
          <p className="text-zinc-400 text-sm mt-1 max-w-2xl">
            Strictly confidential executive gatherings initiated exclusively by the Managing Director (MD). Access is restricted to invited personnel only with cryptographic audit logging.
          </p>
        </div>
        {isMd ? (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-4 py-2.5 rounded-xl shadow-lg transition"
          >
            <PlusCircle className="w-5 h-5" />
            Schedule Meeting
          </button>
        ) : (
          <div className="bg-zinc-800/80 border border-zinc-700/60 px-4 py-2.5 rounded-xl text-xs text-zinc-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Meeting creation restricted to Managing Director (MD) role.</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-950/40 border border-red-800/60 text-red-300 px-4 py-3 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 px-4 py-3 rounded-xl flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-medium">{successMsg}</span>
        </div>
      )}

      {/* Meetings List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {meetings.length === 0 ? (
          <div className="col-span-full bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-12 text-center text-zinc-400">
            <Calendar className="w-12 h-12 mx-auto mb-3 text-zinc-600" />
            <h3 className="text-lg font-semibold text-white">No Meetings Scheduled</h3>
            <p className="text-sm mt-1">There are no confidential meetings currently active or assigned to your profile.</p>
          </div>
        ) : (
          meetings.map((m) => {
            const isAttendee = m.invitedEmployeeIds?.includes(viewer.id) || m.createdById === viewer.id || isMd;
            const myAttendance = m.attendees?.find((a) => a.employeeId === viewer.id);
            return (
              <div
                key={m.id}
                className="bg-zinc-900 border border-zinc-800/80 rounded-2xl p-6 shadow-md hover:border-zinc-700 transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-950 text-indigo-300 border border-indigo-800/60">
                      {m.status.toUpperCase()}
                    </span>
                    <span className="text-xs text-zinc-400 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {m.durationMinutes} mins
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">{m.title}</h3>
                  <p className="text-sm text-zinc-400 line-clamp-3 mb-4">{m.agenda || 'Confidential executive briefing.'}</p>

                  <div className="space-y-2 text-xs text-zinc-400 border-t border-zinc-800/80 pt-4 mb-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>{new Date(m.scheduledAt).toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="truncate">{m.locationOrLink}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>{m.invitedEmployeeIds?.length || 0} Invited Attendees</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between">
                  <span className="text-xs text-zinc-500">Host: {m.createdByName}</span>
                  {isAttendee ? (
                    myAttendance?.confirmed ? (
                      <span className="text-xs font-medium bg-emerald-950 text-emerald-300 px-3 py-1.5 rounded-lg border border-emerald-800/60 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                      </span>
                    ) : (
                      <button
                        onClick={() => handleAttend(m)}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg transition shadow"
                      >
                        Confirm & Join
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-red-400 bg-red-950/50 px-2.5 py-1 rounded-lg border border-red-900/60">
                      Invite Only
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Meeting Modal (MD Only) */}
      {showCreateModal && isMd && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative">
            <button
              onClick={() => setShowCreateModal(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-bold text-white mb-4">Schedule Invite-Only Meeting</h2>
            <form onSubmit={handleCreateMeeting} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Meeting Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                  placeholder="e.g., Q1 Factory Expansion & Budget Review"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Agenda & Description</label>
                <textarea
                  rows={3}
                  value={agenda}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setAgenda(e.target.value)}
                  placeholder="Outline key discussion points and expected outcomes..."
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    value={durationMinutes}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDurationMinutes(Number(e.target.value))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">Location / Secure Link</label>
                  <input
                    type="text"
                    value={locationOrLink}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLocationOrLink(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">Select Invitees (Invite-Only Access)</label>
                <div className="max-h-48 overflow-y-auto space-y-1.5 bg-zinc-800/60 border border-zinc-700 p-3 rounded-xl">
                  {employees.map((emp: SanitizedEmployee) => {
                    const isSelected = selectedInvitees.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-zinc-700/50 cursor-pointer text-xs text-white"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                              if (e.target.checked) setSelectedInvitees([...selectedInvitees, emp.id]);
                              else setSelectedInvitees(selectedInvitees.filter((id) => id !== emp.id));
                            }}
                            className="rounded bg-zinc-900 border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>{emp.nameEn}</span>
                        </div>
                        <span className="text-zinc-400">
                          {emp.positionTitleEn} ({emp.role})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 bg-zinc-800 hover:bg-zinc-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition shadow"
                >
                  {loading ? 'Scheduling...' : 'Confirm & Schedule Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
