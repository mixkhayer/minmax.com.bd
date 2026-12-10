import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { ActionStatusState } from '../lib/actionStatus';

interface ActionStatusNoticeProps {
  status: ActionStatusState<unknown>;
  onCancel?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const ActionStatusNotice: React.FC<ActionStatusNoticeProps> = ({
  status,
  onCancel,
  onRetry,
  onDismiss,
  className = '',
}) => {
  if (status.status === 'idle') return null;

  if (status.status === 'in_progress') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="action-status-progress"
        className={`rounded-md border border-[var(--brand-primary)]/40 bg-[#375F9C]/10 p-3 text-xs space-y-2 no-print ${className}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 font-medium text-[var(--text-primary)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
            <span className="truncate">{status.step || 'Processing...'}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono font-semibold tabular-nums text-[var(--brand-interactive)]">
              {status.progress}%
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[11px] font-medium"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
        <div
          role="progressbar"
          aria-valuenow={status.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
        >
          <div
            className="h-full transition-all duration-150 rounded-full"
            style={{
              width: `${Math.max(4, status.progress)}%`,
              backgroundColor: 'var(--brand-primary)',
            }}
          />
        </div>
      </div>
    );
  }

  if (status.status === 'done') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="action-status-done"
        className={`rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3 no-print ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="font-semibold shrink-0">Done</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{status.step}</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss status message"
            className="p-0.5 rounded hover:bg-emerald-500/20 shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid="action-status-failed"
      className={`rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2 no-print ${className}`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <span className="font-semibold">Failed</span>
          <span aria-hidden="true"> · </span>
          <span>{status.reason || 'Action could not be completed.'}</span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && status.retryable !== false && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-500/40 bg-white dark:bg-zinc-900 text-red-700 dark:text-red-300 font-semibold hover:bg-red-500/10"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="p-0.5 rounded hover:bg-red-500/20"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
