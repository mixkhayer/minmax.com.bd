import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search, ShieldCheck, Trash2 } from 'lucide-react';
import {
  CommandFlowEntry,
  CommandMonitorModule,
  CommandMonitorStatus,
  ENABLE_COMMAND_MONITOR,
  MONITOR_TARGET_COMPANY_ID,
  clearCommandMonitorLogs,
  filterCommandFlows,
  getCommandMonitorUpdateEventName,
  loadCombinedCommandFlows,
} from '../core/commandMonitor';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface CommandMonitorViewProps {
  data: ErpBootstrapPayload;
}

const MODULES: Array<'All' | CommandMonitorModule> = [
  'All',
  'Tender Submissions',
  'Special Discounts',
  'Client Credit Terms',
  'Urgent Operational & HR',
  'Finance & Accounts',
  'CMS Actions',
  'Requests & Approvals',
  'Antigravity & Policy Engine',
  'Users & RBAC',
];

const STATUSES: Array<'All' | CommandMonitorStatus> = [
  'All',
  'Pending',
  'Approved',
  'Rejected',
  'Failed',
];

export const CommandMonitorView: React.FC<CommandMonitorViewProps> = ({ data }) => {
  const [refreshTick, setRefreshTick] = useState(0);
  const [userQuery, setUserQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState('All');
  const [moduleFilter, setModuleFilter] = useState<'All' | CommandMonitorModule>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | CommandMonitorStatus>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [serverLogs, setServerLogs] = useState<CommandFlowEntry[]>([]);
  const [visibleCount, setVisibleCount] = useState(20);

  useEffect(() => {
    if (!ENABLE_COMMAND_MONITOR) return;
    const evt = getCommandMonitorUpdateEventName();
    const onUpdated = () => setRefreshTick((n) => n + 1);
    window.addEventListener(evt, onUpdated);
    return () => window.removeEventListener(evt, onUpdated);
  }, []);

  useEffect(() => {
    if (!ENABLE_COMMAND_MONITOR) return;
    let active = true;
    storageService
      .fetchServerCommandMonitorLogs()
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.logs) ? (res.logs as CommandFlowEntry[]) : [];
        setServerLogs(rows);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  const allEntries: CommandFlowEntry[] = useMemo(() => {
    void refreshTick;
    const combined = loadCombinedCommandFlows(
      data.requests,
      data.orgNodes as any,
      data.departments
    );
    const seen = new Set(combined.map((e) => e.id));
    const merged = [...combined];
    for (const sLog of serverLogs) {
      if (sLog && sLog.id && !seen.has(sLog.id)) {
        seen.add(sLog.id);
        merged.push({
          ...sLog,
          history: Array.isArray(sLog.history) ? sLog.history : [],
        });
      }
    }
    return merged.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [data.requests, data.orgNodes, data.departments, refreshTick, serverLogs]);

  const userOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of allEntries) {
      if (item.initiatedBy) names.add(item.initiatedBy);
      if (item.approvedBy && !/awaiting/i.test(item.approvedBy)) names.add(item.approvedBy);
      if (item.nextUser && !/completed|closed/i.test(item.nextUser)) names.add(item.nextUser);
    }
    return ['All', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [allEntries]);

  const filtered = useMemo(
    () =>
      filterCommandFlows(allEntries, {
        userQuery,
        selectedUser,
        module: moduleFilter,
        status: statusFilter,
      }),
    [allEntries, userQuery, selectedUser, moduleFilter, statusFilter]
  );

  if (!ENABLE_COMMAND_MONITOR) {
    return null;
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minmax-command-monitor-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div data-testid="command-monitor-view" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Command &amp; Routing Monitor</span>
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Testing audit trail for <strong>MinMax Rack Industry Ltd.</strong> (
            <span className="font-mono">{MONITOR_TARGET_COMPANY_ID}</span> · mapped{' '}
            <span className="font-mono">comp-rack</span>) verifying{' '}
            <span className="font-mono">From → To → Approved By → Next User</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRefreshTick((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearCommandMonitorLogs();
              setRefreshTick((n) => n + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Live Logs</span>
          </button>
        </div>
      </div>

      {/* Isolation Info Strip */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 text-xs text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2">
        <span>
          Isolated Testing Mode · Flag <span className="font-mono font-semibold text-[var(--text-primary)]">ENABLE_COMMAND_MONITOR = true</span> · Non-blocking execution
        </span>
        <span className="font-mono tabular-nums text-[11px]">
          Showing {filtered.length} of {allEntries.length} routed commands
        </span>
      </div>

      {/* Lightweight Filters: User, Module, Status */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-xs">
        <label className="space-y-1 flex-1 min-w-[200px]">
          <span className="block text-[11px] text-[var(--text-secondary)] font-medium">Search Command / Ref / Reason</span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" aria-hidden="true" />
            <input
              type="text"
              data-testid="command-monitor-search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Filter by command, user, ref #..."
              className="w-full pl-8 pr-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
            />
          </div>
        </label>

        <label className="space-y-1 min-w-[190px]">
          <span className="block text-[11px] text-[var(--text-secondary)] font-medium">User (Initiator / Approver / Next)</span>
          <select
            data-testid="command-monitor-user-filter"
            aria-label="Filter by User"
            value={selectedUser}
            onChange={(e) => setSelectedUser(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
          >
            {userOptions.map((u) => (
              <option key={u} value={u}>
                {u === 'All' ? 'All Users' : u}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 min-w-[180px]">
          <span className="block text-[11px] text-[var(--text-secondary)] font-medium">Module</span>
          <select
            data-testid="command-monitor-module-filter"
            aria-label="Filter by Module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as 'All' | CommandMonitorModule)}
            className="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {m === 'All' ? 'All Modules' : m}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1">
          <span className="block text-[11px] text-[var(--text-secondary)] font-medium">Status</span>
          <div className="flex flex-wrap items-center gap-1">
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                data-testid={`command-monitor-status-${st.toLowerCase()}`}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded border text-xs whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Routing Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table data-testid="command-monitor-table" className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                <th className="py-2.5 px-3 font-semibold">Timestamp &amp; Module</th>
                <th className="py-2.5 px-3 font-semibold">Command / Action</th>
                <th className="py-2.5 px-3 font-semibold">From (Initiated) → To (Routed)</th>
                <th className="py-2.5 px-3 font-semibold">Approved By → Next User</th>
                <th className="py-2.5 px-3 font-semibold">Status &amp; Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 px-4 text-center text-[var(--text-secondary)]">
                    No routing events recorded yet. Actions such as logins, user invites, role updates, and RDR approvals will appear here automatically.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, visibleCount).map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  const statusColor =
                    entry.status === 'Approved'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : entry.status === 'Pending'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400';

                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="hover:bg-[var(--surface-elevated)]/50 align-top">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                            {entry.timestamp.slice(0, 19).replace('T', ' ')}
                          </div>
                          <div className="text-[11px] font-semibold text-[var(--brand-interactive)] mt-0.5">
                            {entry.module}
                          </div>
                          {entry.referenceNo && (
                            <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                              {entry.referenceNo}
                            </div>
                          )}
                          {(entry.correlationId || entry.version || entry.actorRole) && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {entry.version && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                                  {entry.version}
                                </span>
                              )}
                              {entry.actorRole && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--brand-bright)]">
                                  {entry.actorRole}
                                </span>
                              )}
                              {entry.unit && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                                  {entry.unit}
                                </span>
                              )}
                              {entry.targetUserId && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                                  target:{entry.targetUserId}
                                </span>
                              )}
                              {entry.actorId && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                                  actor:{entry.actorId}
                                </span>
                              )}
                              {entry.keyVersion && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                                  key:{entry.keyVersion}
                                </span>
                              )}
                              {entry.oldStatus && entry.newStatus && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                                  {entry.oldStatus}→{entry.newStatus}
                                </span>
                              )}
                              {entry.correlationId && (
                                <span
                                  title={entry.correlationId}
                                  className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] truncate max-w-[140px]"
                                >
                                  {entry.correlationId}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="font-medium text-[var(--text-primary)]">{entry.command}</div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            Action: <span className="font-semibold">{entry.actionTaken}</span>
                          </div>
                          {entry.history.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                              className="mt-1 text-[11px] text-[var(--brand-interactive)] hover:underline"
                            >
                              {isExpanded ? 'Hide Hop History' : `History (${entry.history.length})`}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[var(--text-primary)]">
                            <span className="text-[10px] uppercase text-[var(--text-secondary)] mr-1">From:</span>
                            {entry.initiatedBy}
                          </div>
                          <div className="text-[var(--text-secondary)] mt-1">
                            <span className="text-[10px] uppercase mr-1">To:</span>
                            <span className="text-[var(--text-primary)]">{entry.routedTo}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[var(--text-primary)]">
                            <span className="text-[10px] uppercase text-[var(--text-secondary)] mr-1">By:</span>
                            {entry.approvedBy}
                          </div>
                          <div className="mt-1 font-medium text-[var(--brand-interactive)]">
                            <span className="text-[10px] uppercase text-[var(--text-secondary)] mr-1">Next:</span>
                            {entry.nextUser}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className={`font-mono font-bold tabular-nums ${statusColor}`}>
                            {entry.status} · {entry.statusLabel}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {entry.reason}
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[var(--surface-canvas)]/70">
                          <td colSpan={5} className="px-4 py-2.5 text-[11px] font-mono text-[var(--text-secondary)]">
                            <div className="font-sans font-semibold text-[var(--text-primary)] mb-1">
                              Approval &amp; Routing Handoff History:
                            </div>
                            <ul className="space-y-1 list-disc pl-5">
                              {entry.history.map((h, i) => (
                                <li key={`${entry.id}-h-${i}`}>{h}</li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > visibleCount && (
          <div className="p-4 border-t border-[var(--border-subtle)] text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + 20)}
              className="px-5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
            >
              Show More ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
