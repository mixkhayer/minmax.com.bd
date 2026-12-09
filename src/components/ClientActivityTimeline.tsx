import React, { useMemo, useState } from 'react';
import { Clock, FileEdit, Image as ImageIcon, Layers, Search, ShieldAlert } from 'lucide-react';
import { AuditLogEntry } from '../core/types';
import { filterClientActivityLogs } from '../core/clientShowcase';
import { formatDateDDMMYYYY } from '../core/locale';

interface ClientActivityTimelineProps {
  auditLogs: AuditLogEntry[];
  selectedClientId: string | null;
  selectedClientName: string | null;
}

function formatDhakaTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function getEventIcon(summary: string) {
  const lower = summary.toLowerCase();
  if (lower.includes('batch')) return Layers;
  if (lower.includes('takedown')) return ShieldAlert;
  if (lower.includes('logo')) return ImageIcon;
  return FileEdit;
}

export const ClientActivityTimeline: React.FC<ClientActivityTimelineProps> = ({
  auditLogs,
  selectedClientId,
  selectedClientName,
}) => {
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [query, setQuery] = useState('');

  const filteredEntries = useMemo(() => {
    return filterClientActivityLogs(auditLogs, {
      clientId: scope === 'selected' && selectedClientId ? selectedClientId : null,
      search: query,
    });
  }, [auditLogs, scope, selectedClientId, query]);

  return (
    <section
      aria-label="Client Showcase Activity Timeline"
      data-testid="client-activity-timeline"
      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div>
          <h2 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Client Showcase Activity Timeline ({filteredEntries.length})</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Immutable audit trail of client logo uploads, batch WebP/AVIF optimizations, metadata edits, and takedowns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter client activity timeline"
              placeholder="Search actor or change..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8 pr-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs w-48"
            />
          </div>

          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-2.5 py-1.5 rounded border text-xs font-medium whitespace-nowrap ${
              scope === 'all'
                ? 'bg-[var(--brand-primary)] text-white border-transparent'
                : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            All Client Events
          </button>

          <button
            type="button"
            disabled={!selectedClientId}
            onClick={() => setScope('selected')}
            className={`px-2.5 py-1.5 rounded border text-xs font-medium whitespace-nowrap disabled:opacity-40 ${
              scope === 'selected'
                ? 'bg-[var(--brand-primary)] text-white border-transparent'
                : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {selectedClientName ? `Selected: ${selectedClientName}` : 'Selected Client'}
          </button>
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="py-6 text-center text-xs text-zinc-500">
          No client showcase audit entries match this filter yet.
        </div>
      ) : (
        <ol className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-80 overflow-y-auto">
          {filteredEntries.slice(0, 40).map((entry) => {
            const Icon = getEventIcon(entry.summary);
            const metaVal =
              entry.newValue && typeof entry.newValue === 'object'
                ? (entry.newValue as Record<string, unknown>)
                : null;
            return (
              <li key={entry.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 p-1.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 shrink-0">
                    <Icon className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                      {entry.summary}
                    </div>
                    <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {entry.actorName}
                      </span>
                      <span className="font-mono uppercase text-[10px] text-[var(--brand-interactive)]">
                        {entry.actorRole}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        #{entry.sequence}
                      </span>
                      {metaVal && (
                        <span className="font-mono text-[10px] text-zinc-500">
                          {Object.entries(metaVal)
                            .filter(([, v]) => v !== undefined && v !== null)
                            .slice(0, 4)
                            .map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : String(v)}`)
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-zinc-500 shrink-0 tabular-nums whitespace-nowrap">
                  <div>{formatDateDDMMYYYY(entry.timestamp)}</div>
                  <div className="text-[10px] text-zinc-400">{formatDhakaTime(entry.timestamp)} BST</div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
