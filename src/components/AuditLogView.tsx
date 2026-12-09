import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, ShieldCheck, X, XCircle } from 'lucide-react';
import { AuditLogEntry, Language } from '../core/types';
import { t } from '../core/i18n';
import { AuditChainVerification } from '../core/auditTrail';
import { ErpBootstrapPayload } from '../services/storageService';

interface AuditLogViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  onVerifyChain: () => Promise<AuditChainVerification>;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({
  data,
  language,
  onVerifyChain,
}) => {
  const copy = t(language);
  const [search, setSearch] = useState('');
  const [verification, setVerification] = useState<AuditChainVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const logsDesc = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.auditLogs]
      .reverse()
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.actorName.toLowerCase().includes(q) ||
          entry.action.toLowerCase().includes(q) ||
          entry.entityType.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q) ||
          entry.hash.toLowerCase().includes(q)
        );
      });
  }, [data.auditLogs, search]);

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await onVerifyChain();
      setVerification(res);
    } finally {
      setVerifying(false);
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(data.auditLogs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apexrack-immutable-audit-trail.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules['audit-log']}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Append-only SHA-256 hash-chained log. Every record stores the previous entry hash to make tampering mathematically detectable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={verifying}
            onClick={handleVerify}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{verifying ? 'Verifying SHA-256...' : 'Verify Chain Integrity'}</span>
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{copy.common.exportJson}</span>
          </button>
        </div>
      </div>

      {verification && (
        <div
          role="status"
          className={`p-3.5 rounded-md border text-xs flex items-center gap-2.5 ${
            verification.valid
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
          }`}
        >
          {verification.valid ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Cryptographic Integrity Verified: All {verification.totalEntries} audit entries form an unbroken SHA-256 hash chain from Genesis.
              </span>
            </>
          ) : (
            <>
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Integrity Failure: {verification.reason}</span>
            </>
          )}
        </div>
      )}

      <input
        type="text"
        aria-label="Filter audit logs"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filter by actor, action, entity, summary, or SHA-256 hash..."
        className="w-full max-w-md px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
      />

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-500 dark:text-zinc-400">
                <th className="py-2.5 px-4 font-semibold">#</th>
                <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                <th className="py-2.5 px-4 font-semibold">Actor</th>
                <th className="py-2.5 px-4 font-semibold">Action / Entity</th>
                <th className="py-2.5 px-4 font-semibold">Summary</th>
                <th className="py-2.5 px-4 font-semibold">SHA-256 Hash</th>
                <th className="py-2.5 px-4 font-semibold text-right">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {logsDesc.map((entry) => (
                <tr key={entry.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-500">{entry.sequence}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{entry.actorName}</div>
                    <div className="font-mono text-zinc-500">{entry.actorRole} · {entry.ipAddress}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                    <span className="text-[var(--brand-interactive)]">{entry.action}</span>
                    <span className="text-zinc-400"> · {entry.entityType}</span>
                  </td>
                  <td className="py-2.5 px-4 text-zinc-700 dark:text-zinc-300 max-w-xs truncate">
                    {entry.summary}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-zinc-500 whitespace-nowrap">
                    {entry.hash.slice(0, 14)}…
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="text-[var(--brand-interactive)] hover:underline font-medium"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedEntry && (
        <div role="dialog" aria-modal="true" aria-label="Audit Entry Inspector" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-mono text-[var(--brand-interactive)]">Sequence #{selectedEntry.sequence}</div>
                <h2 className="text-base font-display font-bold mt-0.5">{selectedEntry.summary}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Close audit detail"
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1.5 font-mono bg-zinc-50 dark:bg-zinc-900 p-3 rounded border border-zinc-200 dark:border-zinc-800 break-all">
              <div>prevHash: {selectedEntry.previousHash}</div>
              <div>currHash: {selectedEntry.hash}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="font-semibold mb-1 text-zinc-500">Old Value</div>
                <pre className="p-3 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-x-auto font-mono">
                  {JSON.stringify(selectedEntry.oldValue, null, 2)}
                </pre>
              </div>
              <div>
                <div className="font-semibold mb-1 text-zinc-500">New Value</div>
                <pre className="p-3 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-x-auto font-mono">
                  {JSON.stringify(selectedEntry.newValue, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
