import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Plus,
  RefreshCw,
  Video,
} from 'lucide-react';
import { ErpBootstrapPayload } from '../services/storageService';
import {
  getWorkspaceAccessToken,
  googleSignIn,
  initWorkspaceAuth,
} from '../lib/firebase';
import {
  CalendarEventItem,
  createCalendarEvent,
  createGoogleMeetSpace,
  createGoogleTask,
  GoogleMeetSpaceItem,
  GoogleTaskItem,
  listCalendarEvents,
  listCalendarEventsForDay,
  listGoogleTasks,
  listTaskLists,
  TaskListItem,
  toggleGoogleTaskStatus,
  WorkspaceApiError,
} from '../lib/workspaceApi';
import {
  buildErpDailyTaskItems,
  computeUtcDayBoundsForLocalDate,
  formatCalendarEventDateAndRange,
  sanitizeExternalWorkspaceUrl,
} from '../lib/workspaceValidation';

interface DailyScheduleCalendarPanelProps {
  data: ErpBootstrapPayload;
  accessToken?: string | null;
  googleUser?: User | null;
  onAuthChanged?: (user: User | null, token: string | null) => void;
  compact?: boolean;
  onOpenWorkspaces?: () => void;
  onOpenTaskModule?: (source: 'erp_approval' | 'erp_dispatch') => void;
}

interface PendingScheduleMutation {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftYmd(ymd: string, deltaDays: number): string {
  const base = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(base.getTime())) return getLocalTodayYmd();
  base.setDate(base.getDate() + deltaDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DailyScheduleCalendarPanel: React.FC<DailyScheduleCalendarPanelProps> = ({
  data,
  accessToken: controlledToken,
  googleUser: controlledUser,
  onAuthChanged,
  compact = false,
  onOpenWorkspaces,
  onOpenTaskModule,
}) => {
  const isControlled = controlledToken !== undefined;
  const [internalUser, setInternalUser] = useState<User | null>(null);
  const [internalToken, setInternalToken] = useState<string | null>(() => getWorkspaceAccessToken());

  const activeToken = isControlled ? controlledToken : internalToken;
  const activeUser = isControlled ? controlledUser ?? null : internalUser;

  const [selectedDateYmd, setSelectedDateYmd] = useState<string>(() => getLocalTodayYmd());
  const [rangeMode, setRangeMode] = useState<'upcoming' | 'day'>(compact ? 'upcoming' : 'day');
  const [signingIn, setSigningIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingScheduleMutation | null>(null);
  const lastAutoSyncKeyRef = useRef<string | null>(null);

  // Google Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [eventsLoadedLabel, setEventsLoadedLabel] = useState<string | null>(null);
  const [eventSummary, setEventSummary] = useState('Gazipur Site Survey & Rack Load Review');
  const [eventLocation, setEventLocation] = useState('Gazipur Manufacturing Plant');
  const [eventStartLocal, setEventStartLocal] = useState(() => `${getLocalTodayYmd()}T10:30`);
  const [eventDurationMins, setEventDurationMins] = useState(60);
  const [eventIncludeMeet, setEventIncludeMeet] = useState(true);
  const [createdMeetSpace, setCreatedMeetSpace] = useState<GoogleMeetSpaceItem | null>(null);

  // Google Tasks state
  const [taskLists, setTaskLists] = useState<TaskListItem[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState('');
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');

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

  const dailyTasks = useMemo(
    () =>
      buildErpDailyTaskItems({
        selectedDateYmd,
        requests: data.requests,
        quoteTrackers: data.quoteTrackers,
        googleTasks,
      }),
    [data.quoteTrackers, data.requests, googleTasks, selectedDateYmd]
  );

  async function syncScheduleWithToken(
    token: string,
    targetYmd = selectedDateYmd,
    mode: 'upcoming' | 'day' = rangeMode,
    silentStatus = false
  ) {
    setBusy(true);
    setErrorMsg(null);
    if (!silentStatus) setStatusMsg(null);
    try {
      const startBounds = computeUtcDayBoundsForLocalDate(targetYmd);
      const [fetchedEvents, lists] = await Promise.all([
        mode === 'upcoming'
          ? listCalendarEvents(token, 12, startBounds.timeMin)
          : listCalendarEventsForDay(token, targetYmd),
        listTaskLists(token).catch(() => [] as TaskListItem[]),
      ]);
      setEvents(fetchedEvents);
      setEventsLoadedLabel(mode === 'upcoming' ? `Upcoming from ${targetYmd}` : targetYmd);
      if (lists.length > 0) {
        setTaskLists(lists);
        const listId = selectedTaskListId || lists[0].id;
        setSelectedTaskListId(listId);
        const items = await listGoogleTasks(token, listId).catch(() => [] as GoogleTaskItem[]);
        setGoogleTasks(items);
      }
      if (!silentStatus) {
        setStatusMsg(
          mode === 'upcoming'
            ? `Loaded ${fetchedEvents.length} upcoming Google Calendar event(s).`
            : `Loaded ${fetchedEvents.length} Calendar event(s) for ${targetYmd}.`
        );
      }
    } catch (err) {
      const typed = err as WorkspaceApiError;
      if (typed.isInsufficientScope) setNeedsReauth(true);
      setErrorMsg(typed.message || 'Calendar/Tasks request failed.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!activeToken) {
      lastAutoSyncKeyRef.current = null;
      return;
    }
    const syncKey = `${activeToken.slice(0, 12)}:${selectedDateYmd}:${rangeMode}`;
    if (lastAutoSyncKeyRef.current === syncKey) return;
    lastAutoSyncKeyRef.current = syncKey;
    void syncScheduleWithToken(activeToken, selectedDateYmd, rangeMode, true);
  }, [activeToken, selectedDateYmd, rangeMode]);

  async function connectOrReauthorizeCalendar(incremental = false) {
    setSigningIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await googleSignIn(
        incremental
          ? {
              incrementalScopes: [
                'https://www.googleapis.com/auth/calendar.readonly',
                'https://www.googleapis.com/auth/calendar.events',
                'https://www.googleapis.com/auth/tasks',
              ],
              includeGrantedScopes: true,
              reauthorizeServiceKey: 'calendar',
            }
          : undefined
      );
      if (!isControlled) {
        setInternalUser(res.user);
        setInternalToken(res.accessToken);
      }
      onAuthChanged?.(res.user, res.accessToken);
      setNeedsReauth(false);
      await syncScheduleWithToken(res.accessToken, selectedDateYmd, rangeMode, false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSigningIn(false);
    }
  }

  function requireToken(): string {
    if (!activeToken) {
      setNeedsReauth(true);
      throw new Error('Sign in with Google to sync Calendar events and Google Tasks.');
    }
    return activeToken;
  }

  const runBusy = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await task();
    } catch (err) {
      const typed = err as WorkspaceApiError;
      if (typed.isInsufficientScope) setNeedsReauth(true);
      setErrorMsg(typed.message || 'Calendar/Tasks request failed.');
    } finally {
      setBusy(false);
    }
  }, []);

  async function syncDaySchedule(targetYmd = selectedDateYmd, mode: 'upcoming' | 'day' = rangeMode) {
    const token = requireToken();
    await syncScheduleWithToken(token, targetYmd, mode, false);
  }

  function handleDateSwitch(nextYmd: string) {
    setSelectedDateYmd(nextYmd);
    const currentTimePart = eventStartLocal.includes('T') ? eventStartLocal.split('T')[1] : '10:30';
    setEventStartLocal(`${nextYmd}T${currentTimePart}`);
  }

  function prefillEventFromTask(taskTitle: string) {
    setEventSummary(taskTitle);
    setEventStartLocal(`${selectedDateYmd}T11:00`);
  }

  async function executePending() {
    if (!pendingConfirm) return;
    const action = pendingConfirm.onConfirm;
    setPendingConfirm(null);
    await runBusy(action);
  }

  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 text-xs">
      {/* Header + Date Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
              {compact
                ? "Today's Schedule"
                : 'Daily Task Schedules & Google Calendar Agenda'}
            </h2>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {activeUser
              ? `Synced as ${activeUser.email} — upcoming Google Calendar events alongside your internal ERP task list.`
              : 'View upcoming Google Calendar events alongside your internal ERP task list and create events directly.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded border border-zinc-300 dark:border-zinc-700 overflow-hidden" role="group" aria-label="Event horizon toggle">
            <button
              type="button"
              onClick={() => setRangeMode('upcoming')}
              className={`px-2.5 py-1.5 text-xs font-medium ${
                rangeMode === 'upcoming'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              Upcoming
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('day')}
              className={`px-2.5 py-1.5 text-xs font-medium border-l border-zinc-300 dark:border-zinc-700 ${
                rangeMode === 'day'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              Selected Day
            </button>
          </div>

          <div className="inline-flex items-center rounded border border-zinc-300 dark:border-zinc-700 overflow-hidden">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => handleDateSwitch(shiftYmd(selectedDateYmd, -1))}
              className="px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <input
              type="date"
              aria-label="Schedule date"
              value={selectedDateYmd}
              onChange={(e) => e.target.value && handleDateSwitch(e.target.value)}
              className="px-2 py-1 bg-transparent font-mono text-xs border-x border-zinc-300 dark:border-zinc-700"
            />
            <button
              type="button"
              aria-label="Next day"
              onClick={() => handleDateSwitch(shiftYmd(selectedDateYmd, 1))}
              className="px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleDateSwitch(getLocalTodayYmd())}
            className="px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Today
          </button>

          {activeToken ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => syncDaySchedule(selectedDateYmd, rangeMode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Sync Calendar &amp; Tasks</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => connectOrReauthorizeCalendar(false)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}

          {compact && onOpenWorkspaces && (
            <button
              type="button"
              onClick={onOpenWorkspaces}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 text-[var(--brand-interactive)] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <span>Workspaces Schedule</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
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
              onClick={() => connectOrReauthorizeCalendar(true)}
              className="px-2.5 py-1 rounded bg-[var(--brand-primary)] text-white font-semibold"
            >
              Re-authorize Calendar &amp; Tasks
            </button>
          )}
        </div>
      )}

      {/* Side-by-Side Split: Daily Task Schedule (Left) vs Google Calendar Events + Quick Creator (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Unified Daily Task Schedule (ERP Tasks + Google Tasks) */}
        <div className="lg:col-span-6 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
              <CheckSquare className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>
                {compact ? 'Internal ERP Task List' : 'Daily Task Schedule'} ({dailyTasks.length})
              </span>
            </div>
            {taskLists.length > 0 && (
              <select
                aria-label="Select Google Task list"
                value={selectedTaskListId}
                onChange={async (e) => {
                  const nextId = e.target.value;
                  setSelectedTaskListId(nextId);
                  if (nextId && activeToken) {
                    await runBusy(async () => {
                      setGoogleTasks(await listGoogleTasks(requireToken(), nextId));
                    });
                  }
                }}
                className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-[11px]"
              >
                {taskLists.map((tl) => (
                  <option key={tl.id} value={tl.id}>
                    {tl.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!compact && (
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add Google Task (e.g. Verify Gazipur beam weld QA)..."
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              />
              <button
                type="button"
                disabled={busy || !activeToken || !selectedTaskListId || !newTaskTitle.trim()}
                onClick={() =>
                  setPendingConfirm({
                    title: `Add Google Task "${newTaskTitle.trim()}"?`,
                    description: 'Creates a task in your selected Google Tasks list.',
                    confirmLabel: 'Create Task',
                    onConfirm: async () => {
                      const created = await createGoogleTask(requireToken(), selectedTaskListId, {
                        title: newTaskTitle,
                      });
                      setGoogleTasks((prev) => [created, ...prev]);
                      setNewTaskTitle('');
                      setStatusMsg(`Added Google Task "${created.title}".`);
                    },
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Task</span>
              </button>
            </div>
          )}

          <div className={`divide-y divide-zinc-200 dark:divide-zinc-800 ${compact ? 'max-h-64' : 'max-h-80'} overflow-y-auto`}>
            {dailyTasks.slice(0, compact ? 6 : 14).map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded uppercase ${
                        item.source === 'google_task'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : item.source === 'erp_approval'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-[var(--brand-primary)]/10 text-[var(--brand-interactive)]'
                      }`}
                    >
                      {item.source === 'google_task'
                        ? 'Google Task'
                        : item.source === 'erp_approval'
                        ? 'ERP Approval'
                        : 'ERP Dispatch'}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500">{item.timeOrDeadline}</span>
                  </div>
                  <div
                    className={`font-semibold mt-1 truncate ${
                      item.completed ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{item.subtitle}</div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.googleTaskId && selectedTaskListId && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingConfirm({
                          title: `${item.completed ? 'Reopen' : 'Complete'} Task "${item.title}"?`,
                          description: 'Updates status in Google Tasks.',
                          confirmLabel: item.completed ? 'Reopen' : 'Mark Done',
                          onConfirm: async () => {
                            const updated = await toggleGoogleTaskStatus(
                              requireToken(),
                              selectedTaskListId,
                              item.googleTaskId!,
                              !item.completed
                            );
                            setGoogleTasks((prev) =>
                              prev.map((t) => (t.id === updated.id ? updated : t))
                            );
                          },
                        })
                      }
                      className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px]"
                    >
                      {item.completed ? 'Done' : 'Complete'}
                    </button>
                  )}
                  {(item.source === 'erp_approval' || item.source === 'erp_dispatch') && onOpenTaskModule && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTaskModule(
                          item.source === 'erp_dispatch' ? 'erp_dispatch' : 'erp_approval'
                        )
                      }
                      className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] text-[var(--brand-interactive)] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => prefillEventFromTask(item.title)}
                    title="Prefill Calendar event form from this task"
                    className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Schedule
                  </button>
                </div>
              </div>
            ))}
            {dailyTasks.length === 0 && (
              <div className="py-6 text-center text-zinc-500">
                No scheduled ERP tasks or Google Tasks for {selectedDateYmd}.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Google Calendar Events + Event Creator */}
        <div className="lg:col-span-6 rounded-md border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
              <Clock className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>
                {rangeMode === 'upcoming'
                  ? `Upcoming Google Calendar Events (${events.length})`
                  : `Google Calendar Events (${selectedDateYmd}) · ${events.length}`}
              </span>
            </div>
            {eventsLoadedLabel && (
              <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                Synced ({eventsLoadedLabel})
              </span>
            )}
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-48 overflow-y-auto">
            {events.length > 0 ? (
              events.map((ev) => {
                const formatted = formatCalendarEventDateAndRange(ev.start, ev.end);
                return (
                  <div key={ev.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--brand-primary)]/10 text-[var(--brand-interactive)] shrink-0">
                          {formatted.dateBadge}
                        </span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {ev.summary}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 mt-0.5 truncate">
                        {formatted.timeRange}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ev.hangoutLink && sanitizeExternalWorkspaceUrl(ev.hangoutLink) && (
                        <a
                          href={ev.hangoutLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold"
                        >
                          Meet
                        </a>
                      )}
                      {ev.htmlLink && sanitizeExternalWorkspaceUrl(ev.htmlLink) && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${ev.summary} in Google Calendar`}
                          className="p-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-4 text-center text-zinc-500">
                {activeToken
                  ? rangeMode === 'upcoming'
                    ? 'No upcoming Google Calendar events found from this date. Create an event below.'
                    : `No Google Calendar events found for ${selectedDateYmd}. Create an event below.`
                  : 'Sign in with Google above to fetch and display your upcoming Google Calendar events alongside your internal ERP tasks.'}
              </div>
            )}
          </div>

          {/* Create Calendar Event Form (available both on Dashboard & Workspaces) */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="font-semibold text-zinc-800 dark:text-zinc-200">
              Create Google Calendar Event
            </div>
            <input
              type="text"
              aria-label="Calendar event title"
              placeholder="Event title (e.g. Site Survey at Gazipur Warehouse)"
              value={eventSummary}
              onChange={(e) => setEventSummary(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
            />
            <input
              type="text"
              aria-label="Calendar event location"
              placeholder="Location (e.g. Gazipur Manufacturing Plant)"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
            />
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2">
              <input
                type="datetime-local"
                aria-label="Calendar event start time"
                value={eventStartLocal}
                onChange={(e) => setEventStartLocal(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono"
              />
              <select
                aria-label="Calendar event duration"
                value={eventDurationMins}
                onChange={(e) => setEventDurationMins(Number(e.target.value) || 60)}
                className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
              >
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>90 minutes</option>
                <option value={120}>2 hours</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventIncludeMeet}
                  onChange={(e) => setEventIncludeMeet(e.target.checked)}
                />
                <span>Attach Google Meet link</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {!compact && (
                  <button
                    type="button"
                    disabled={busy || !activeToken}
                    onClick={() =>
                      setPendingConfirm({
                        title: 'Create Standalone Google Meet Room?',
                        description: 'Generates an instant Google Meet space URL via Meet REST API v2.',
                        confirmLabel: 'Create Meet Space',
                        onConfirm: async () => {
                          const space = await createGoogleMeetSpace(requireToken());
                          setCreatedMeetSpace(space);
                          setStatusMsg(`Meet room ready: ${space.meetingCode || space.meetingUri}`);
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-40"
                  >
                    <Video className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Instant Meet</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || !activeToken || !eventSummary.trim()}
                  onClick={() => {
                    const startMs = new Date(eventStartLocal).getTime();
                    if (Number.isNaN(startMs)) {
                      setErrorMsg('Please select a valid event start date and time.');
                      return;
                    }
                    setPendingConfirm({
                      title: `Create Calendar Event "${eventSummary.trim()}"?`,
                      description: `Schedules a ${eventDurationMins}-minute event starting ${new Date(startMs).toLocaleString()}.`,
                      confirmLabel: 'Create Event',
                      onConfirm: async () => {
                        const created = await createCalendarEvent(requireToken(), {
                          summary: eventSummary,
                          location: eventLocation,
                          startIso: new Date(startMs).toISOString(),
                          endIso: new Date(startMs + eventDurationMins * 60 * 1000).toISOString(),
                          includeMeetLink: eventIncludeMeet,
                        });
                        setEvents((prev) => [created, ...prev]);
                        setStatusMsg(`Scheduled "${created.summary}" on Google Calendar.`);
                      },
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold disabled:opacity-40"
                >
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create Event</span>
                </button>
              </div>
            </div>

            {createdMeetSpace && (
              <div className="p-2.5 rounded border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">Instant Meet Room Ready</div>
                  <div className="font-mono text-[11px] truncate">{createdMeetSpace.meetingUri}</div>
                </div>
                {sanitizeExternalWorkspaceUrl(createdMeetSpace.meetingUri) && (
                  <a
                    href={createdMeetSpace.meetingUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold shrink-0"
                  >
                    Join Room
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Explicit Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
        >
          <div className="w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  {pendingConfirm.description}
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
                onClick={executePending}
                className="px-3 py-1.5 rounded bg-[var(--brand-primary)] text-white font-semibold"
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
