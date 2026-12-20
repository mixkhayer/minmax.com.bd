import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Language, ModuleId } from '../core/types';
import { ENABLE_COMMAND_MONITOR } from '../core/commandMonitor';
import { t } from '../core/i18n';
import { ErpBootstrapPayload } from '../services/storageService';
import { canAccessModule } from '../core/rbac';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  data: ErpBootstrapPayload;
  language: Language;
  onNavigate: (mod: ModuleId) => void;
}

const ALL_MODULES: ModuleId[] = [
  'home',
  'org-chart',
  'employees',
  'requests',
  'audit-log',
  'brand-kit',
  'brand-test',
  'notifications',
  'settings',
  'finance',
  'supply-chain',
  'production',
  'quality',
  'sales',
  'hr',
  'admin',
  'documents',
  'website-cms',
  'location-tracker',
  'meetings',
  'chat',
  'reports',
  'integrations',
  ...(ENABLE_COMMAND_MONITOR ? (['command-monitor'] as ModuleId[]) : []),
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  data,
  language,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const copy = t(language);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const mods = ALL_MODULES.filter((m) => canAccessModule(data.viewer as any, m))
      .filter((m) => copy.modules[m].toLowerCase().includes(q) || m.includes(q))
      .slice(0, 6);

    const emps = data.employees
      .filter(
        (e) =>
          e.nameEn.toLowerCase().includes(q) ||
          e.employeeCode.toLowerCase().includes(q) ||
          e.positionTitleEn.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const reqs = data.requests
      .filter(
        (r) =>
          r.requestNumber.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q)
      )
      .slice(0, 5);

    return { mods, emps, reqs };
  }, [query, data, copy]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.common.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {results.mods.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Modules
              </div>
              {results.mods.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onNavigate(m);
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span>{copy.modules[m]}</span>
                  <span className="text-xs font-mono text-zinc-400">/app/{m}</span>
                </button>
              ))}
            </div>
          )}

          {results.emps.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Employees (In Your Scope)
              </div>
              {results.emps.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    onNavigate('employees');
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span>{e.nameEn} · {e.positionTitleEn}</span>
                  <span className="text-xs font-mono text-zinc-400">{e.employeeCode}</span>
                </button>
              ))}
            </div>
          )}

          {results.reqs.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Requests
              </div>
              {results.reqs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onNavigate('requests');
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span className="truncate">{r.title}</span>
                  <span className="text-xs font-mono text-zinc-400 shrink-0 ml-2">{r.requestNumber}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
