import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Copy,
  CornerUpLeft,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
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

interface WhatsappTemplatesSidebarProps {
  open: boolean;
  onClose: () => void;
  language?: Language;
  canManage: boolean;
  onInsertTemplate: (resolvedText: string, templateName: string) => void;
}

const CATEGORY_OPTIONS: WhatsappTemplateCategory[] = [
  'quote',
  'follow_up',
  'order_update',
  'dispatch',
  'support',
  'general',
];

const EXTRA_MERGE_TAGS = DYNAMIC_MERGE_TAGS.filter((t) =>
  ['quote_no', 'order_no', 'site_location', 'quote_amount', 'dispatch_date'].includes(t.key),
);

const COMPOSER_TAG_CHIPS = DYNAMIC_MERGE_TAGS.filter((t) =>
  ['client_name', 'project_no', 'rack_capacity', 'quote_no', 'order_no', 'site_location', 'dispatch_date'].includes(t.key),
);

export const WhatsappTemplatesSidebar: React.FC<WhatsappTemplatesSidebarProps> = ({
  open,
  onClose,
  language = 'en',
  canManage,
  onInsertTemplate,
}) => {
  const isBn = language === 'bn';
  const [savedTemplates, setSavedTemplates] = useState<WhatsappQuickTemplate[]>([]);
  const [builtInTemplates, setBuiltInTemplates] = useState<WhatsappQuickTemplate[]>(
    PREBUILT_WHATSAPP_TEMPLATES,
  );
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | WhatsappTemplateCategory>('all');
  const [mergeValues, setMergeValues] = useState<Record<string, string>>({});
  const [showMoreTags, setShowMoreTags] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);
  const insertTimerRef = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Smooth mount/slide lifecycle so spring enter and snappy exit transitions finish cleanly
  const [shouldRender, setShouldRender] = useState(open);
  const [isVisible, setIsVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      const raf = requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => cancelAnimationFrame(raf);
    }
    setIsVisible(false);
    const timer = window.setTimeout(() => setShouldRender(false), 300);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    return () => {
      if (insertTimerRef.current) window.clearTimeout(insertTimerRef.current);
    };
  }, []);

  // Create/Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<WhatsappTemplateCategory>('quote');
  const [tplShortcut, setTplShortcut] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [saving, setSaving] = useState(false);
  const tplBodyRef = useRef<HTMLTextAreaElement | null>(null);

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
      // Keep built-in templates usable even if transient error occurs
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadTemplates();
    }
  }, [open, loadTemplates]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filledMergeCount = useMemo(
    () => Object.values(mergeValues).filter((v) => v && v.trim().length > 0).length,
    [mergeValues],
  );

  const filteredTemplates = useMemo(() => {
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

  const resolveBody = (body: string) => resolveMergeTags(body, mergeValues);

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

  const handleInsertChipIntoDraft = (token: string) => {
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

  const handleInstantInsert = (tpl: WhatsappQuickTemplate) => {
    const resolved = resolveBody(tpl.body);
    onInsertTemplate(resolved, tpl.name);
    if (insertTimerRef.current) window.clearTimeout(insertTimerRef.current);
    setInsertedId(null);
    requestAnimationFrame(() => {
      setInsertedId(tpl.id);
    });
    insertTimerRef.current = window.setTimeout(() => {
      setInsertedId((prev) => (prev === tpl.id ? null : prev));
    }, 1250);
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
      setNotice(editingId ? 'Template updated.' : 'Template saved.');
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
      setNotice('Template deleted.');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete template.');
    }
  };

  const handleCopy = async (tpl: WhatsappQuickTemplate) => {
    try {
      await navigator.clipboard.writeText(resolveBody(tpl.body));
      setCopiedId(tpl.id);
      setTimeout(() => setCopiedId((prev) => (prev === tpl.id ? null : prev)), 1600);
    } catch {
      setError('Clipboard unavailable in this browser context.');
    }
  };

  if (!shouldRender) return null;

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className={`mm-wa-backdrop fixed inset-0 bg-black/40 backdrop-blur-[1px] z-30 lg:hidden ${
          isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        data-testid="livechat-wa-templates-sidebar"
        data-open={isVisible ? 'true' : 'false'}
        aria-label={isBn ? 'হোয়াটসঅ্যাপ কুইক টেমপ্লেট সাইডবার' : 'WhatsApp Templates Sidebar Drawer'}
        className={`mm-wa-sidebar-panel fixed lg:static inset-y-0 right-0 z-40 shrink-0 bg-[var(--surface-card)] border border-[var(--border-subtle)] lg:rounded-xl shadow-2xl lg:shadow-sm flex flex-col overflow-hidden ${
          isVisible
            ? 'w-[90vw] max-w-sm lg:w-84 xl:w-[25rem] lg:ml-4 translate-x-0 opacity-100'
            : 'w-[90vw] max-w-sm lg:w-0 lg:ml-0 lg:border-transparent translate-x-full lg:translate-x-4 opacity-0 pointer-events-none'
        }`}
      >
        <div className="mm-wa-drawer-inner w-[90vw] max-w-sm lg:w-84 xl:w-[25rem] h-full flex flex-col overflow-hidden">
          {/* Header */}
          <div className="p-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--surface-elevated)]/70">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {isBn ? 'হোয়াটসঅ্যাপ কুইক টেমপ্লেট' : 'WhatsApp Quick Templates'}
                </h2>
                <p className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                  {savedTemplates.length} saved / {MAX_WHATSAPP_TEMPLATES} · {builtInTemplates.length} built-in
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canManage && (
                <button
                  type="button"
                  data-testid="sidebar-wa-new-template-btn"
                  onClick={() => {
                    if (formOpen) {
                      setFormOpen(false);
                      resetForm();
                    } else {
                      resetForm();
                      setFormOpen(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 transition cursor-pointer"
                >
                  {formOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  <span>{formOpen ? 'Cancel' : 'New'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close templates sidebar"
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-card)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notices */}
          {error && (
            <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-300 shrink-0">
              {error}
            </div>
          )}
          {notice && (
            <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0">
              {notice}
            </div>
          )}

          {/* Smooth Accordion Create / Edit Form */}
          {canManage && (
            <div className="mm-preset-accordion shrink-0" data-open={formOpen ? 'true' : 'false'}>
              <div className="mm-preset-accordion-inner">
                <form
                  onSubmit={handleSave}
                  className="p-3 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] space-y-2"
                >
                  <input
                    type="text"
                    required={formOpen}
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Template name (e.g. Gate Pass Sent)"
                    aria-label="Sidebar template name"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={tplCategory}
                      onChange={(e) => setTplCategory(e.target.value as WhatsappTemplateCategory)}
                      aria-label="Sidebar template category"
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
                      placeholder="/shortcut"
                      aria-label="Sidebar template shortcut"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-semibold text-[var(--text-secondary)] mr-0.5">
                        Insert tag:
                      </span>
                      {COMPOSER_TAG_CHIPS.map((chip) => (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => handleInsertChipIntoDraft(chip.token)}
                          className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
                        >
                          +{chip.token}
                        </button>
                      ))}
                    </div>
                    <textarea
                      ref={tplBodyRef}
                      required={formOpen}
                      rows={3}
                      value={tplBody}
                      onChange={(e) => setTplBody(e.target.value)}
                      placeholder="Message text (click chips above to insert {{client_name}}, {{project_no}}, {{rack_capacity}})..."
                      aria-label="Sidebar template message"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    data-testid="sidebar-wa-save-template-btn"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 transition cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{saving ? 'Saving...' : editingId ? 'Update Template' : 'Save Template'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Dynamic Merge Tags & Filters */}
          <div className="p-3 border-b border-[var(--border-subtle)] space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, text, or /shortcut..."
                aria-label="Search WhatsApp sidebar templates"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            {/* Dynamic Merge Tags Panel */}
            <div
              data-testid="wa-sidebar-merge-tags"
              className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  <Tag className="w-3 h-3" aria-hidden="true" />
                  <span>{isBn ? 'ডায়নামিক মার্জ ট্যাগ' : 'Dynamic Merge Tags'}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {filledMergeCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setMergeValues({})}
                      aria-label="Clear merge tags"
                      className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Clear ({filledMergeCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-expanded={showMoreTags}
                    onClick={() => setShowMoreTags((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    <span>{showMoreTags ? 'Less' : 'More'}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${showMoreTags ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {FEATURED_MERGE_TAGS.map((tag) => (
                  <label
                    key={tag.key}
                    className={`block ${tag.key === 'rack_capacity' ? 'col-span-2' : ''}`}
                  >
                    <span className="block text-[9px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-0.5 truncate">
                      {isBn ? tag.labelBn : tag.label}
                    </span>
                    <input
                      type="text"
                      data-testid={`wa-merge-input-${tag.key}`}
                      value={mergeValues[tag.key] || ''}
                      onChange={(e) =>
                        setMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                      }
                      placeholder={tag.token}
                      aria-label={`Merge tag ${tag.label}`}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:outline-none focus:border-emerald-500 transition"
                    />
                  </label>
                ))}
              </div>

              <div className="mm-preset-accordion" data-open={showMoreTags ? 'true' : 'false'}>
                <div className="mm-preset-accordion-inner">
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {EXTRA_MERGE_TAGS.map((tag) => (
                      <label key={tag.key} className="block">
                        <span className="sr-only">{tag.label}</span>
                        <input
                          type="text"
                          data-testid={`wa-merge-input-${tag.key}`}
                          value={mergeValues[tag.key] || ''}
                          onChange={(e) =>
                            setMergeValues((prev) => ({ ...prev, [tag.key]: e.target.value }))
                          }
                          placeholder={`${isBn ? tag.labelBn : tag.label}`}
                          aria-label={`Merge tag ${tag.label}`}
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:outline-none focus:border-emerald-500 transition"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Category Filter Buttons */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                All
              </button>
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategoryFilter(c)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                    categoryFilter === c
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {WHATSAPP_TEMPLATE_CATEGORY_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Templates List */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {loading && filteredTemplates.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                Loading templates...
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                No templates match your search.
              </div>
            ) : (
              filteredTemplates.map((tpl, idx) => {
                const isSaved = !tpl.isBuiltIn;
                const isInserted = insertedId === tpl.id;
                const tagCounts = countMergeTagResolution(tpl.body, mergeValues);

                return (
                  <div
                    key={tpl.id}
                    style={{ animationDelay: `${Math.min(idx * 35, 210)}ms` }}
                    className="mm-preset-slide-item"
                  >
                    <div
                      data-testid={`wa-sidebar-card-${tpl.id}`}
                      data-inserted={isInserted ? 'true' : 'false'}
                      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 hover:bg-[var(--surface-elevated)] hover:border-emerald-500/40 p-2.5 space-y-2 transition-colors ${
                        isInserted ? 'mm-insert-flash border-emerald-500/70' : ''
                      }`}
                    >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleInstantInsert(tpl)}
                        title={isBn ? 'ক্লিক করে চ্যাটে বসান' : 'Click to insert immediately into chat'}
                        className="flex-1 text-left min-w-0 space-y-1.5 group cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--text-primary)] group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors truncate">
                            {tpl.name}
                          </span>
                          {tpl.shortcut && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {tpl.shortcut}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[var(--text-secondary)]">
                          <span>
                            {isSaved ? 'Saved' : 'Built-In'} · {WHATSAPP_TEMPLATE_CATEGORY_LABELS[tpl.category]}
                          </span>
                          {tagCounts.total > 0 && (
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                tagCounts.unresolved === 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : tagCounts.resolved > 0
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {tagCounts.resolved}/{tagCounts.total} tags
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                          <HighlightedMergePreview text={tpl.body} values={mergeValues} accent="emerald" />
                        </div>
                      </button>

                      {isSaved && canManage && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEdit(tpl)}
                            aria-label={`Edit ${tpl.name}`}
                            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-card)] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(tpl.id)}
                            aria-label={`Delete ${tpl.name}`}
                            className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleInstantInsert(tpl)}
                        className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          isInserted
                            ? 'bg-emerald-700 text-white'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {isInserted ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <CornerUpLeft className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isInserted ? (isBn ? 'বসানো হয়েছে' : 'Inserted!') : isBn ? 'চ্যাটে বসান' : 'Click to Insert'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(tpl)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500/40 transition cursor-pointer"
                      >
                        {copiedId === tpl.id ? (
                          <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedId === tpl.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
