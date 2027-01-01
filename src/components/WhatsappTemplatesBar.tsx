import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../core/types';
import {
  MAX_WHATSAPP_TEMPLATES,
  PREBUILT_WHATSAPP_TEMPLATES,
  WHATSAPP_TEMPLATE_CATEGORY_LABELS,
  WhatsappQuickTemplate,
  WhatsappTemplateCategory,
} from '../core/commsHub';
import {
  countMergeTagResolution,
  DYNAMIC_MERGE_TAGS,
  FEATURED_MERGE_TAGS,
  insertMergeTagAtCursor,
  resolveMergeTags,
} from '../core/mergeTags';
import { storageService } from '../services/storageService';
import { HighlightedMergePreview } from './HighlightedMergePreview';

interface WhatsappTemplatesBarProps {
  language?: Language;
  canManage: boolean;
  defaultClientName?: string;
  onInsertText: (text: string) => void;
  compact?: boolean;
}

const CATEGORY_OPTIONS: WhatsappTemplateCategory[] = [
  'quote',
  'follow_up',
  'order_update',
  'dispatch',
  'support',
  'general',
];

const DRAFT_TAG_CHIPS = DYNAMIC_MERGE_TAGS.filter((t) =>
  ['client_name', 'project_no', 'rack_capacity', 'quote_no', 'order_no'].includes(t.key),
);

export const WhatsappTemplatesBar: React.FC<WhatsappTemplatesBarProps> = ({
  language = 'en',
  canManage,
  defaultClientName = '',
  onInsertText,
  compact = false,
}) => {
  const isBn = language === 'bn';
  const [open, setOpen] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState<WhatsappQuickTemplate[]>([]);
  const [builtInTemplates, setBuiltInTemplates] = useState<WhatsappQuickTemplate[]>(
    PREBUILT_WHATSAPP_TEMPLATES,
  );
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | WhatsappTemplateCategory>('all');
  const [mergeValues, setMergeValues] = useState<Record<string, string>>((): Record<string, string> => {
    const trimmed = defaultClientName.trim();
    return trimmed ? { client_name: trimmed } : {};
  });
  const [insertedId, setInsertedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Save/Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<WhatsappTemplateCategory>('quote');
  const [tplShortcut, setTplShortcut] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [saving, setSaving] = useState(false);
  const tplBodyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (defaultClientName.trim() && !mergeValues.client_name) {
      setMergeValues((prev) => ({ ...prev, client_name: defaultClientName.trim() }));
    }
  }, [defaultClientName, mergeValues.client_name]);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.fetchWhatsappQuickTemplates();
      setSavedTemplates(res.templates || []);
      if (Array.isArray(res.builtInTemplates) && res.builtInTemplates.length > 0) {
        setBuiltInTemplates(res.builtInTemplates);
      }
    } catch {
      // Keep built-in templates usable even if offline/transient error occurs
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadTemplates();
    }
  }, [open, loadTemplates]);

  const allTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...savedTemplates, ...builtInTemplates].filter((tpl) => {
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.shortcut.toLowerCase().includes(q) ||
        tpl.body.toLowerCase().includes(q)
      );
    });
  }, [builtInTemplates, categoryFilter, savedTemplates, searchQuery]);

  const effectiveMergeValues = useMemo(
    () => ({
      ...(defaultClientName.trim() ? { client_name: defaultClientName.trim() } : {}),
      ...mergeValues,
    }),
    [defaultClientName, mergeValues],
  );

  const resetForm = () => {
    setEditingId(null);
    setTplName('');
    setTplCategory('quote');
    setTplShortcut('');
    setTplBody('');
  };

  const handleEdit = (tpl: WhatsappQuickTemplate) => {
    setEditingId(tpl.id);
    setTplName(tpl.name);
    setTplCategory(tpl.category);
    setTplShortcut(tpl.shortcut);
    setTplBody(tpl.body);
    setFormOpen(true);
    setError(null);
    setNotice(null);
  };

  const handleInsertDraftChip = (token: string) => {
    const el = tplBodyRef.current;
    const { nextText, nextCursor } = insertMergeTagAtCursor(
      tplBody,
      token,
      el?.selectionStart,
      el?.selectionEnd,
    );
    setTplBody(nextText);
    requestAnimationFrame(() => {
      if (tplBodyRef.current) {
        tplBodyRef.current.focus();
        tplBodyRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await storageService.saveWhatsappQuickTemplate({
        id: editingId || undefined,
        name: tplName.trim(),
        category: tplCategory,
        shortcut: tplShortcut.trim(),
        body: tplBody.trim(),
      });
      setSavedTemplates((prev) =>
        editingId
          ? prev.map((t) => (t.id === res.template.id ? res.template : t))
          : [res.template, ...prev],
      );
      setNotice(editingId ? 'Template updated.' : 'Quick-response template saved.');
      resetForm();
      setFormOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canManage) return;
    setError(null);
    setNotice(null);
    try {
      await storageService.deleteWhatsappQuickTemplate(id);
      setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
      setNotice('Template removed.');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete template.');
    }
  };

  const handleInsert = (tpl: WhatsappQuickTemplate) => {
    const resolved = resolveMergeTags(tpl.body, effectiveMergeValues);
    onInsertText(resolved);
    setInsertedId(tpl.id);
    window.setTimeout(() => setInsertedId((prev) => (prev === tpl.id ? null : prev)), 900);
    setOpen(false);
  };

  const topShortcuts = useMemo(
    () => [...savedTemplates, ...builtInTemplates].slice(0, compact ? 2 : 4),
    [builtInTemplates, compact, savedTemplates],
  );

  return (
    <div className="relative flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        data-testid="whatsapp-quick-replies-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition cursor-pointer ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
        } ${
          open
            ? 'border-emerald-500 bg-emerald-600 text-white'
            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
        }`}
      >
        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{isBn ? 'কুইক রিপ্লাই' : 'Quick Replies'}</span>
      </button>

      {!compact &&
        topShortcuts.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => handleInsert(tpl)}
            title={tpl.body}
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-emerald-500/40 transition cursor-pointer ${
              insertedId === tpl.id ? 'mm-insert-flash' : ''
            }`}
          >
            {insertedId === tpl.id ? (
              <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
            ) : (
              tpl.shortcut && <span className="font-mono text-emerald-700 dark:text-emerald-300">{tpl.shortcut}</span>
            )}
            <span className="truncate max-w-[120px]">{tpl.name}</span>
          </button>
        ))}

      {open && (
        <div
          data-testid="whatsapp-templates-drawer"
          role="dialog"
          aria-label="WhatsApp Quick-Response Templates"
          className="mm-wa-popover-in fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto bottom-14 sm:bottom-full sm:mb-2 z-50 sm:w-[440px] max-h-[72vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden"
        >
          <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--surface-elevated)]/60">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {isBn ? 'হোয়াটসঅ্যাপ কুইক রেসপন্স টেমপ্লেট' : 'WhatsApp Quick-Response Templates'}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                  {savedTemplates.length} saved / {MAX_WHATSAPP_TEMPLATES} · {builtInTemplates.length} built-in
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canManage && (
                <button
                  type="button"
                  data-testid="wa-new-template-btn"
                  onClick={() => {
                    if (formOpen) {
                      setFormOpen(false);
                      resetForm();
                    } else {
                      resetForm();
                      setFormOpen(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  {formOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  <span>{formOpen ? 'Cancel' : 'New'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close quick replies"
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {error && (
            <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          {formOpen && canManage && (
            <form onSubmit={handleSave} className="p-3 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Template name (e.g. Dispatch Confirm)"
                  aria-label="Template name"
                  className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value as WhatsappTemplateCategory)}
                  aria-label="Template category"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {WHATSAPP_TEMPLATE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={tplShortcut}
                  onChange={(e) => setTplShortcut(e.target.value)}
                  placeholder="Shortcut (e.g. /dc)"
                  aria-label="Template shortcut"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {DRAFT_TAG_CHIPS.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => handleInsertDraftChip(chip.token)}
                    className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    +{chip.token}
                  </button>
                ))}
              </div>
              <textarea
                ref={tplBodyRef}
                required
                rows={3}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                placeholder="Write reusable reply... Use {{client_name}}, {{project_no}}, {{rack_capacity}}"
                aria-label="Template message body"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] resize-none"
              />
              <button
                type="submit"
                disabled={saving}
                data-testid="wa-save-template-submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : editingId ? 'Update Template' : 'Save WhatsApp Template'}</span>
              </button>
            </form>
          )}

          {/* Compact Dynamic Merge Tag Inputs */}
          <div className="p-2.5 border-b border-[var(--border-subtle)] bg-emerald-500/[0.04] space-y-1.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              <Tag className="w-3 h-3" aria-hidden="true" />
              <span>{isBn ? 'মার্জ ট্যাগ ফিল করুন' : 'Fill Merge Tags'}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {FEATURED_MERGE_TAGS.map((tag) => (
                <input
                  key={tag.key}
                  type="text"
                  value={mergeValues[tag.key] || ''}
                  onChange={(e) =>
                    setMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                  }
                  placeholder={tag.label}
                  aria-label={`Quick merge ${tag.label}`}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:outline-none focus:border-emerald-500"
                />
              ))}
            </div>
          </div>

          <div className="p-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3 h-3 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or /shortcut..."
                aria-label="Search WhatsApp templates"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pl-7 pr-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | WhatsappTemplateCategory)}
              aria-label="Filter WhatsApp template category"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-1.5 text-[11px] text-[var(--text-primary)]"
            >
              <option value="all">All</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {WHATSAPP_TEMPLATE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {loading && allTemplates.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">Loading templates...</div>
            ) : allTemplates.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                No matching templates.
              </div>
            ) : (
              allTemplates.map((tpl) => {
                const isSaved = !tpl.isBuiltIn;
                const tagCounts = countMergeTagResolution(tpl.body, effectiveMergeValues);
                return (
                  <div
                    key={tpl.id}
                    className="p-3 hover:bg-[var(--surface-elevated)]/70 transition space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleInsert(tpl)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {tpl.name}
                          </span>
                          {tpl.shortcut && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {tpl.shortcut}
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                            {isSaved ? 'Saved' : 'Built-In'}
                          </span>
                          {tagCounts.total > 0 && (
                            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {tagCounts.resolved}/{tagCounts.total}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 mt-1">
                          <HighlightedMergePreview text={tpl.body} values={effectiveMergeValues} accent="emerald" />
                        </p>
                      </button>
                      {isSaved && canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEdit(tpl)}
                            aria-label={`Edit ${tpl.name}`}
                            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-card)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(tpl.id)}
                            aria-label={`Delete ${tpl.name}`}
                            className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
