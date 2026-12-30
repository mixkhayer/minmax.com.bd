import React, { useEffect, useMemo, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  FilePlus2,
  Search,
  Sparkles,
  UserCog,
  BarChart3,
  X,
} from 'lucide-react';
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
  onOpenNewRequest?: () => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
}

const ALL_MODULES: ModuleId[] = [
  'home',
  'org-chart',
  'employees',
  'requests',
  'audit-log',
  'users-rbac',
  'brand-kit',
  'brand-test',
  'notifications',
  'settings',
  'finance',
  'supply-chain',
  'production',
  'quality',
  'design-studio',
  'procurement',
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
  onOpenNewRequest,
  focusMode = false,
  onToggleFocusMode,
}) => {
  const [query, setQuery] = useState('');
  const copy = t(language);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const quickActions = useMemo(() => {
    const actions: Array<{
      id: string;
      label: string;
      hint: string;
      icon: React.ComponentType<{ className?: string }>;
      run: () => void;
    }> = [];

    if (!data.roleCapabilities.isReadOnly && onOpenNewRequest) {
      actions.push({
        id: 'new-request',
        label: 'Create New Brief / Approval Request',
        hint: 'Requests',
        icon: FilePlus2,
        run: onOpenNewRequest,
      });
    }
    if (canAccessModule(data.viewer as any, 'integrations')) {
      actions.push({
        id: 'ai-draft',
        label: 'Open Antigravity AI Draft & 3-Revision Board',
        hint: 'AI Draft',
        icon: Sparkles,
        run: () => onNavigate('integrations'),
      });
    }
    if (canAccessModule(data.viewer as any, 'users-rbac')) {
      actions.push({
        id: 'users-rbac',
        label: 'Invite Team Member & Manage RBAC',
        hint: 'Users & RBAC',
        icon: UserCog,
        run: () => onNavigate('users-rbac'),
      });
    }
    actions.push({
      id: 'reports',
      label: 'Open Reports & Exports',
      hint: 'Reports',
      icon: BarChart3,
      run: () => onNavigate('reports'),
    });
    if (onToggleFocusMode) {
      actions.push({
        id: 'focus-mode',
        label: focusMode ? 'Exit Focus Mode (Show Navigation)' : 'Enter Focus Mode (Hide Navigation)',
        hint: 'Workspace',
        icon: focusMode ? Minimize2 : Maximize2,
        run: onToggleFocusMode,
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [data, query, onNavigate, onOpenNewRequest, focusMode, onToggleFocusMode]);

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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden mm-view-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.common.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[68vh] overflow-y-auto no-scrollbar p-3 space-y-4">
          {quickActions.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                Quick Actions
              </div>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      act.run();
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-sm text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 text-[var(--brand-bright)] shrink-0" />
                      <span className="truncate">{act.label}</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">{act.hint}</span>
                  </button>
                );
              })}
            </div>
          )}

          {results.mods.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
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
                  className="w-full text-left px-3 py-2 rounded-xl text-sm text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] flex items-center justify-between transition-colors"
                >
                  <span>{copy.modules[m]}</span>
                  <span className="text-xs font-mono text-[var(--text-secondary)]">/core/{m}</span>
                </button>
              ))}
            </div>
          )}

          {results.emps.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                Team Members
              </div>
              {results.emps.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    onNavigate('employees');
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-sm text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] flex items-center justify-between transition-colors"
                >
                  <span>{e.nameEn} · {e.positionTitleEn}</span>
                  <span className="text-xs font-mono text-[var(--text-secondary)]">{e.employeeCode}</span>
                </button>
              ))}
            </div>
          )}

          {results.reqs.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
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
                  className="w-full text-left px-3 py-2 rounded-xl text-sm text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] flex items-center justify-between transition-colors"
                >
                  <span className="truncate">{r.title}</span>
                  <span className="text-xs font-mono text-[var(--text-secondary)] shrink-0 ml-2">{r.requestNumber}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
