import React from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  X,
} from 'lucide-react';
import { ActionStatusState, formatBytesCompact } from '../lib/actionStatus';

export interface UploadProgressModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  filename?: string | null;
  fileSizeBytes?: number | null;
  companyId?: string | null;
  targetRecordLabel?: string | null;
  auditVerified?: boolean;
  status: ActionStatusState<unknown>;
  onAbort?: () => void;
  onRetry?: () => void;
  onClose: () => void;
}

export const UploadProgressModal: React.FC<UploadProgressModalProps> = ({
  isOpen,
  title,
  subtitle,
  filename,
  fileSizeBytes,
  companyId,
  targetRecordLabel,
  auditVerified = true,
  status,
  onAbort,
  onRetry,
  onClose,
}) => {
  if (!isOpen || status.status === 'idle') return null;

  const isInProgress = status.status === 'in_progress';
  const isDone = status.status === 'done';
  const isFailed = status.status === 'failed';
  const progressValue = isDone ? 100 : isFailed ? 0 : Math.max(0, Math.min(100, status.progress));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-progress-modal-title"
      data-testid="upload-progress-modal"
      className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4 no-print"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2 id="upload-progress-modal-title" className="text-sm font-display font-bold truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (isInProgress && onAbort) {
                onAbort();
              } else {
                onClose();
              }
            }}
            aria-label={isInProgress ? 'Abort and close upload modal' : 'Close upload modal'}
            data-testid="upload-modal-close-btn"
            className="p-1 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {/* Bound File & Company Context Strip */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 space-y-2">
            {filename && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 font-medium">
                  <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{filename}</span>
                </div>
                {typeof fileSizeBytes === 'number' && fileSizeBytes > 0 && (
                  <span className="font-mono text-[11px] text-[var(--text-secondary)] shrink-0 tabular-nums">
                    {formatBytesCompact(fileSizeBytes)}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
              {companyId && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Building2 className="w-3 h-3 text-[var(--brand-interactive)]" aria-hidden="true" />
                  <span>companyId: {companyId}</span>
                </span>
              )}
              {targetRecordLabel && (
                <span className="font-mono truncate">Record: {targetRecordLabel}</span>
              )}
            </div>
          </div>

          {/* Protocol State 1: Progress % */}
          {isInProgress && (
            <div data-testid="upload-modal-progress" className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 font-medium">
                  <Loader2
                    className="w-4 h-4 animate-spin text-[var(--brand-interactive)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{status.step || 'Uploading file...'}</span>
                </div>
                <span
                  data-testid="upload-modal-pct"
                  className="font-mono font-bold tabular-nums text-[var(--brand-interactive)] shrink-0"
                >
                  {progressValue}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuenow={progressValue}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
              >
                <div
                  className="h-full transition-all duration-150 rounded-full"
                  style={{
                    width: `${Math.max(4, progressValue)}%`,
                    backgroundColor: 'var(--brand-primary)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Protocol State 2: Done */}
          {isDone && (
            <div
              role="status"
              aria-live="polite"
              data-testid="upload-modal-done"
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2 text-emerald-700 dark:text-emerald-300"
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Done</span>
                </div>
                <span className="font-mono tabular-nums">100%</span>
              </div>
              <p className="text-[var(--text-primary)]">{status.step}</p>
              {auditVerified && companyId && (
                <div className="flex items-center gap-1.5 text-[11px] font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Bound to {companyId} · Logged in immutable audit trail</span>
                </div>
              )}
            </div>
          )}

          {/* Protocol State 3: Failed + Reason */}
          {isFailed && (
            <div
              role="alert"
              data-testid="upload-modal-failed"
              className="rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 space-y-1.5 text-red-700 dark:text-red-300"
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Failed</span>
                </div>
                {status.code && <span className="font-mono text-[10px]">{status.code}</span>}
              </div>
              <p data-testid="upload-modal-reason" className="leading-relaxed">
                Reason: {status.reason || 'Upload could not be completed.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions: Abort while running, Retry when failed & retryable, Close otherwise */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs">
          {isInProgress && onAbort && (
            <button
              type="button"
              onClick={onAbort}
              data-testid="upload-modal-abort-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 font-semibold hover:bg-red-500/20 transition-colors"
            >
              <StopCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abort Upload</span>
            </button>
          )}

          {isFailed && onRetry && status.retryable !== false && (
            <button
              type="button"
              onClick={onRetry}
              data-testid="upload-modal-retry-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Upload</span>
            </button>
          )}

          <button
            type="button"
            onClick={isInProgress && onAbort ? onAbort : onClose}
            className="px-3.5 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] font-medium"
          >
            {isDone ? 'Done' : isInProgress ? 'Cancel' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
