import React from 'react';
import {
  TerminalPingState,
  formatHeartbeatTimestamp,
  formatRelativeHeartbeat,
} from '../lib/biometricExport';

interface TerminalPingBadgeProps {
  state: TerminalPingState;
  lastHeartbeatAt?: string | null;
  latencyMs?: number | null;
  isBn?: boolean;
  showHeartbeat?: boolean;
  compact?: boolean;
}

export const TerminalPingBadge: React.FC<TerminalPingBadgeProps> = ({
  state,
  lastHeartbeatAt = null,
  latencyMs = null,
  isBn = false,
  showHeartbeat = false,
  compact = false,
}) => {
  const styles =
    state === 'online'
      ? {
          wrap: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
          dot: 'bg-emerald-500 animate-pulse',
          label: isBn ? 'অনলাইন' : 'Online',
        }
      : state === 'intermittent'
      ? {
          wrap: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
          dot: 'bg-amber-500',
          label: isBn ? 'অস্থির সংযোগ' : 'Intermittent',
        }
      : {
          wrap: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/35',
          dot: 'bg-rose-500',
          label: isBn ? 'অফলাইন' : 'Offline',
        };

  return (
    <span className={`inline-flex flex-col ${compact ? 'items-end' : 'items-start'} gap-0.5`}>
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${styles.wrap}`}
        title={
          lastHeartbeatAt
            ? `Last heartbeat: ${formatHeartbeatTimestamp(lastHeartbeatAt)}`
            : 'No heartbeat recorded yet'
        }
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${styles.dot}`} aria-hidden="true" />
        <span>{styles.label}</span>
        {latencyMs !== null && Number.isFinite(latencyMs) && (
          <span className="font-mono font-semibold opacity-80 normal-case">· {latencyMs}ms</span>
        )}
      </span>
      {showHeartbeat && (
        <span className="text-[10px] font-mono text-[var(--text-secondary)] tabular-nums">
          {isBn ? 'লাস্ট হার্টবিট:' : 'Heartbeat:'}{' '}
          <strong className="text-[var(--text-primary)]">
            {formatRelativeHeartbeat(lastHeartbeatAt, isBn)}
          </strong>
          {lastHeartbeatAt && !compact && (
            <span className="opacity-75"> · {formatHeartbeatTimestamp(lastHeartbeatAt)}</span>
          )}
        </span>
      )}
    </span>
  );
};
