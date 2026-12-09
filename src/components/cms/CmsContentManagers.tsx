import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Factory,
  FolderKanban,
  HelpCircle,
  Layers,
  Newspaper,
  Plus,
} from 'lucide-react';
import {
  BlogArticle,
  CaseStudyItem,
  CertificateItem,
  FaqEntry,
  IndustrySectorItem,
  ManufacturingStageItem,
  NewsUpdateItem,
  StorageSolutionItem,
} from '../../core/types';
import { ErpBootstrapPayload, storageService } from '../../services/storageService';

interface SubManagerProps {
  data: ErpBootstrapPayload;
  canEdit: boolean;
  onSaved: (payload: ErpBootstrapPayload, message: string) => void;
  onError: (msg: string) => void;
}

export const StorageSolutionsManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const solutions = data.storageSolutions ?? [];
  const [draft, setDraft] = useState<StorageSolutionItem>(
    solutions[0] ?? {
      id: '',
      slug: '',
      titleEn: '',
      titleBn: '',
      summaryEn: '',
      summaryBn: '',
      idealForEn: '',
      idealForBn: '',
      loadRangeLabel: '',
      spaceGainLabel: '',
      linkedProductSlug: data.products[0]?.slug ?? '',
      order: solutions.length + 1,
      publishedToWeb: true,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !draft.titleEn.trim()) return;
    setSaving(true);
    try {
      const updated = await storageService.saveStorageSolution({
        ...draft,
        slug:
          draft.slug.trim() ||
          draft.titleEn
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
      });
      onSaved(updated, `Saved Storage Solution "${draft.titleEn}".`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Layers className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Storage Solutions ({solutions.length})</span>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setDraft({
                id: '',
                slug: '',
                titleEn: '',
                titleBn: '',
                summaryEn: '',
                summaryBn: '',
                idealForEn: '',
                idealForBn: '',
                loadRangeLabel: '500–4,000 kg',
                spaceGainLabel: 'Up to 65%',
                linkedProductSlug: data.products[0]?.slug ?? '',
                order: solutions.length + 1,
                publishedToWeb: true,
                createdAt: '',
                updatedAt: '',
                syncStatus: 'synced',
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Solution</span>
          </button>
        )}
      </div>

      <select
        aria-label="Select storage solution"
        value={draft.id}
        onChange={(e) => {
          const found = solutions.find((s) => s.id === e.target.value);
          if (found) setDraft(found);
        }}
        className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
      >
        {!draft.id && <option value="">+ Creating New Storage Solution</option>}
        {solutions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.order}. {s.titleEn} ({s.publishedToWeb ? 'Published' : 'Hidden'})
          </option>
        ))}
      </select>

      <form onSubmit={save} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Title (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={draft.titleEn}
              onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Title (BN)</span>
            <input
              disabled={!canEdit}
              value={draft.titleBn}
              onChange={(e) => setDraft({ ...draft, titleBn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Load Range</span>
            <input
              disabled={!canEdit}
              value={draft.loadRangeLabel}
              onChange={(e) => setDraft({ ...draft, loadRangeLabel: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Space Gain Metric</span>
            <input
              disabled={!canEdit}
              value={draft.spaceGainLabel}
              onChange={(e) => setDraft({ ...draft, spaceGainLabel: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Linked Product</span>
            <select
              disabled={!canEdit}
              value={draft.linkedProductSlug}
              onChange={(e) => setDraft({ ...draft, linkedProductSlug: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            >
              {data.products.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.nameEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-zinc-500">Summary (EN)</span>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.summaryEn}
            onChange={(e) => setDraft({ ...draft, summaryEn: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.publishedToWeb}
              onChange={(e) => setDraft({ ...draft, publishedToWeb: e.target.checked })}
            />
            <span>Published on /solutions</span>
          </label>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
            >
              {saving ? 'Saving...' : 'Save Storage Solution'}
            </button>
          )}
        </div>
      </form>
    </section>
  );
};

export const IndustrySectorsManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const sectors = data.industrySectors ?? [];
  const [draft, setDraft] = useState<IndustrySectorItem>(
    sectors[0] ?? {
      id: '',
      slug: '',
      nameEn: '',
      nameBn: '',
      detailEn: '',
      detailBn: '',
      recommendedSystems: '',
      loadProfile: '',
      order: sectors.length + 1,
      publishedToWeb: true,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !draft.nameEn.trim()) return;
    setSaving(true);
    try {
      const updated = await storageService.saveIndustrySector({
        ...draft,
        slug:
          draft.slug.trim() ||
          draft.nameEn
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
      });
      onSaved(updated, `Saved Industry Sector "${draft.nameEn}".`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Building2 className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Industries We Serve ({sectors.length})</span>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setDraft({
                id: '',
                slug: '',
                nameEn: '',
                nameBn: '',
                detailEn: '',
                detailBn: '',
                recommendedSystems: 'Selective Pallet Rack, Multi-Tier Mezzanine',
                loadProfile: '500–2,000 kg/level',
                order: sectors.length + 1,
                publishedToWeb: true,
                createdAt: '',
                updatedAt: '',
                syncStatus: 'synced',
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Sector</span>
          </button>
        )}
      </div>

      <select
        aria-label="Select industry sector"
        value={draft.id}
        onChange={(e) => {
          const found = sectors.find((s) => s.id === e.target.value);
          if (found) setDraft(found);
        }}
        className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
      >
        {!draft.id && <option value="">+ Creating New Industry Sector</option>}
        {sectors.map((s) => (
          <option key={s.id} value={s.id}>
            {s.order}. {s.nameEn} ({s.publishedToWeb ? 'Published' : 'Hidden'})
          </option>
        ))}
      </select>

      <form onSubmit={save} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Sector Name (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={draft.nameEn}
              onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Sector Name (BN)</span>
            <input
              disabled={!canEdit}
              value={draft.nameBn}
              onChange={(e) => setDraft({ ...draft, nameBn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Recommended Systems</span>
            <input
              disabled={!canEdit}
              value={draft.recommendedSystems}
              onChange={(e) => setDraft({ ...draft, recommendedSystems: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Load Profile</span>
            <input
              disabled={!canEdit}
              value={draft.loadProfile}
              onChange={(e) => setDraft({ ...draft, loadProfile: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-zinc-500">Sector Detail (EN)</span>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.detailEn}
            onChange={(e) => setDraft({ ...draft, detailEn: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.publishedToWeb}
              onChange={(e) => setDraft({ ...draft, publishedToWeb: e.target.checked })}
            />
            <span>Published on /industries</span>
          </label>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
            >
              {saving ? 'Saving...' : 'Save Industry Sector'}
            </button>
          )}
        </div>
      </form>
    </section>
  );
};

export const ManufacturingStagesManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const stages = data.manufacturingStages ?? [];
  const [draft, setDraft] = useState<ManufacturingStageItem>(
    stages[0] ?? {
      id: '',
      step: '01',
      nameEn: '',
      nameBn: '',
      detailEn: '',
      detailBn: '',
      qcCheckpoint: '',
      order: stages.length + 1,
      publishedToWeb: true,
    }
  );
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !draft.nameEn.trim()) return;
    setSaving(true);
    try {
      const updated = await storageService.saveManufacturingStage(draft);
      onSaved(updated, `Saved Manufacturing Stage ${draft.step}: "${draft.nameEn}".`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Factory className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>Manufacturing Process Stages ({stages.length})</span>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setDraft({
                id: '',
                step: String(stages.length + 1).padStart(2, '0'),
                nameEn: '',
                nameBn: '',
                detailEn: '',
                detailBn: '',
                qcCheckpoint: '',
                order: stages.length + 1,
                publishedToWeb: true,
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Stage</span>
          </button>
        )}
      </div>

      <select
        aria-label="Select manufacturing stage"
        value={draft.id}
        onChange={(e) => {
          const found = stages.find((s) => s.id === e.target.value);
          if (found) setDraft(found);
        }}
        className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
      >
        {!draft.id && <option value="">+ Creating New Process Stage</option>}
        {stages.map((s) => (
          <option key={s.id} value={s.id}>
            Step {s.step} — {s.nameEn}
          </option>
        ))}
      </select>

      <form onSubmit={save} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Step #</span>
            <input
              required
              disabled={!canEdit}
              value={draft.step}
              onChange={(e) => setDraft({ ...draft, step: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-zinc-500">Stage Title (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={draft.nameEn}
              onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-zinc-500">QC Inspection Checkpoint</span>
          <input
            disabled={!canEdit}
            value={draft.qcCheckpoint}
            onChange={(e) => setDraft({ ...draft, qcCheckpoint: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-zinc-500">Stage Detail (EN)</span>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.detailEn}
            onChange={(e) => setDraft({ ...draft, detailEn: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.publishedToWeb}
              onChange={(e) => setDraft({ ...draft, publishedToWeb: e.target.checked })}
            />
            <span>Published on /process</span>
          </label>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
            >
              {saving ? 'Saving...' : 'Save Process Stage'}
            </button>
          )}
        </div>
      </form>
    </section>
  );
};

export const NewsUpdatesManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const news = data.newsUpdates ?? [];
  const [draft, setDraft] = useState<NewsUpdateItem>(
    news[0] ?? {
      id: '',
      slug: '',
      titleEn: '',
      titleBn: '',
      category: 'Factory Milestone',
      summaryEn: '',
      summaryBn: '',
      bodyEn: '',
      bodyBn: '',
      publishedAt: new Date().toISOString().slice(0, 10),
      featured: false,
      publishedToWeb: true,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !draft.titleEn.trim()) return;
    setSaving(true);
    try {
      const updated = await storageService.saveNewsUpdate({
        ...draft,
        slug:
          draft.slug.trim() ||
          draft.titleEn
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
      });
      onSaved(updated, `Published News Update "${draft.titleEn}".`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-display font-semibold">
          <Newspaper className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
          <span>News &amp; Updates ({news.length})</span>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setDraft({
                id: '',
                slug: '',
                titleEn: '',
                titleBn: '',
                category: 'Factory Milestone',
                summaryEn: '',
                summaryBn: '',
                bodyEn: '',
                bodyBn: '',
                publishedAt: new Date().toISOString().slice(0, 10),
                featured: false,
                publishedToWeb: true,
                createdAt: '',
                updatedAt: '',
                syncStatus: 'synced',
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New News Post</span>
          </button>
        )}
      </div>

      <select
        aria-label="Select news post"
        value={draft.id}
        onChange={(e) => {
          const found = news.find((n) => n.id === e.target.value);
          if (found) setDraft(found);
        }}
        className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
      >
        {!draft.id && <option value="">+ Creating New News Update</option>}
        {news.map((n) => (
          <option key={n.id} value={n.id}>
            [{n.publishedAt}] {n.titleEn} ({n.category})
          </option>
        ))}
      </select>

      <form onSubmit={save} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Headline (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={draft.titleEn}
              onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Headline (BN)</span>
            <input
              disabled={!canEdit}
              value={draft.titleBn}
              onChange={(e) => setDraft({ ...draft, titleBn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-zinc-500">Category</span>
            <select
              disabled={!canEdit}
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value as NewsUpdateItem['category'] })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            >
              <option value="Factory Milestone">Factory Milestone</option>
              <option value="Project Handover">Project Handover</option>
              <option value="Trade Fair">Trade Fair</option>
              <option value="Corporate Notice">Corporate Notice</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-zinc-500">Publish Date</span>
            <input
              type="date"
              disabled={!canEdit}
              value={draft.publishedAt}
              onChange={(e) => setDraft({ ...draft, publishedAt: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-zinc-500">Summary (EN)</span>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.summaryEn}
            onChange={(e) => setDraft({ ...draft, summaryEn: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-zinc-500">Full Announcement Body (EN)</span>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={draft.bodyEn}
            onChange={(e) => setDraft({ ...draft, bodyEn: e.target.value })}
            className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.publishedToWeb}
                onChange={(e) => setDraft({ ...draft, publishedToWeb: e.target.checked })}
              />
              <span>Published on /news</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.featured}
                onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
              />
              <span>Featured Notice</span>
            </label>
          </div>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white"
            >
              {saving ? 'Publishing...' : 'Save News Update'}
            </button>
          )}
        </div>
      </form>
    </section>
  );
};

export const CaseStudiesAndCertsManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const [csDraft, setCsDraft] = useState<CaseStudyItem>(
    data.caseStudies[0] ?? {
      id: '',
      slug: '',
      titleEn: '',
      titleBn: '',
      industry: '',
      location: '',
      storageGainMetric: '',
      durationDays: '',
      summaryEn: '',
      summaryBn: '',
      publishedToWeb: true,
      isPlaceholder: false,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [certDraft, setCertDraft] = useState<CertificateItem>(
    data.certificates[0] ?? {
      id: '',
      code: '',
      titleEn: '',
      titleBn: '',
      issuer: '',
      validUntil: '',
      status: 'verified',
      publishedToWeb: true,
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );

  async function saveCaseStudy(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !csDraft.titleEn.trim()) return;
    try {
      const updated = await storageService.saveCaseStudy({
        ...csDraft,
        slug:
          csDraft.slug.trim() ||
          csDraft.titleEn
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
      });
      onSaved(updated, `Saved Case Study "${csDraft.titleEn}".`);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function saveCert(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !certDraft.titleEn.trim()) return;
    try {
      const updated = await storageService.saveCertificate(certDraft);
      onSaved(updated, `Saved QC Certificate "${certDraft.code}".`);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <FolderKanban className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Case Studies &amp; Projects ({data.caseStudies.length})</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setCsDraft({
                  id: '',
                  slug: '',
                  titleEn: '',
                  titleBn: '',
                  industry: '',
                  location: '',
                  storageGainMetric: '+120% Capacity',
                  durationDays: '35 Days',
                  summaryEn: '',
                  summaryBn: '',
                  publishedToWeb: true,
                  isPlaceholder: false,
                  createdAt: '',
                  updatedAt: '',
                  syncStatus: 'synced',
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Project</span>
            </button>
          )}
        </div>

        <select
          aria-label="Select case study"
          value={csDraft.id}
          onChange={(e) => {
            const found = data.caseStudies.find((c) => c.id === e.target.value);
            if (found) setCsDraft(found);
          }}
          className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
        >
          {!csDraft.id && <option value="">+ Creating New Case Study</option>}
          {data.caseStudies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.titleEn} ({c.location})
            </option>
          ))}
        </select>

        <form onSubmit={saveCaseStudy} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-zinc-500">Project Title (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={csDraft.titleEn}
              onChange={(e) => setCsDraft({ ...csDraft, titleEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500">Industry</span>
              <input
                disabled={!canEdit}
                value={csDraft.industry}
                onChange={(e) => setCsDraft({ ...csDraft, industry: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Location</span>
              <input
                disabled={!canEdit}
                value={csDraft.location}
                onChange={(e) => setCsDraft({ ...csDraft, location: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Storage Gain</span>
              <input
                disabled={!canEdit}
                value={csDraft.storageGainMetric}
                onChange={(e) => setCsDraft({ ...csDraft, storageGainMetric: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Duration</span>
              <input
                disabled={!canEdit}
                value={csDraft.durationDays}
                onChange={(e) => setCsDraft({ ...csDraft, durationDays: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-zinc-500">Engineering Summary (EN)</span>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={csDraft.summaryEn}
              onChange={(e) => setCsDraft({ ...csDraft, summaryEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={csDraft.publishedToWeb}
                onChange={(e) => setCsDraft({ ...csDraft, publishedToWeb: e.target.checked })}
              />
              <span>Published on /case-studies</span>
            </label>
            {canEdit && (
              <button type="submit" className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save Case Study
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <Award className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <span>Quality Assurance Certificates ({data.certificates.length})</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setCertDraft({
                  id: '',
                  code: '',
                  titleEn: '',
                  titleBn: '',
                  issuer: '',
                  validUntil: '2027-12-31',
                  status: 'verified',
                  publishedToWeb: true,
                  createdAt: '',
                  updatedAt: '',
                  syncStatus: 'synced',
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Certificate</span>
            </button>
          )}
        </div>

        <select
          aria-label="Select certificate"
          value={certDraft.id}
          onChange={(e) => {
            const found = data.certificates.find((c) => c.id === e.target.value);
            if (found) setCertDraft(found);
          }}
          className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
        >
          {!certDraft.id && <option value="">+ Creating New QC Certificate</option>}
          {data.certificates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.titleEn} ({c.status})
            </option>
          ))}
        </select>

        <form onSubmit={saveCert} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500">Certificate Code</span>
              <input
                required
                disabled={!canEdit}
                value={certDraft.code}
                onChange={(e) => setCertDraft({ ...certDraft, code: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Verification Status</span>
              <select
                disabled={!canEdit}
                value={certDraft.status}
                onChange={(e) =>
                  setCertDraft({ ...certDraft, status: e.target.value as CertificateItem['status'] })
                }
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                <option value="verified">verified</option>
                <option value="Placeholder – verify">Placeholder – verify</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-zinc-500">Title (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={certDraft.titleEn}
              onChange={(e) => setCertDraft({ ...certDraft, titleEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-zinc-500">Issuing Body</span>
              <input
                disabled={!canEdit}
                value={certDraft.issuer}
                onChange={(e) => setCertDraft({ ...certDraft, issuer: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500">Valid Until</span>
              <input
                disabled={!canEdit}
                value={certDraft.validUntil}
                onChange={(e) => setCertDraft({ ...certDraft, validUntil: e.target.value })}
                className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono"
              />
            </label>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={certDraft.publishedToWeb}
                onChange={(e) => setCertDraft({ ...certDraft, publishedToWeb: e.target.checked })}
              />
              <span>Published on /quality</span>
            </label>
            {canEdit && (
              <button type="submit" className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save Certificate
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};

export const BlogAndFaqManager: React.FC<SubManagerProps> = ({ data, canEdit, onSaved, onError }) => {
  const [articleDraft, setArticleDraft] = useState<BlogArticle>(
    data.blogArticles[0] ?? {
      id: '',
      slug: '',
      titleEn: '',
      titleBn: '',
      excerptEn: '',
      excerptBn: '',
      bodyEn: '',
      authorName: 'MinMax Engineering Team',
      publishedAt: new Date().toISOString().slice(0, 10),
      publishedToWeb: true,
      seoTitle: '',
      seoDescription: '',
      createdAt: '',
      updatedAt: '',
      syncStatus: 'synced',
    }
  );
  const [faqDraft, setFaqDraft] = useState<FaqEntry>(
    data.faqs[0] ?? {
      id: '',
      questionEn: '',
      questionBn: '',
      answerEn: '',
      answerBn: '',
      order: data.faqs.length + 1,
      published: true,
    }
  );

  async function saveArticle(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !articleDraft.titleEn.trim()) return;
    try {
      const updated = await storageService.saveArticle({
        ...articleDraft,
        slug:
          articleDraft.slug.trim() ||
          articleDraft.titleEn
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
      });
      onSaved(updated, `Saved Blog & Insight "${articleDraft.titleEn}".`);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function saveFaq(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !faqDraft.questionEn.trim()) return;
    try {
      const updated = await storageService.saveFaq(faqDraft);
      onSaved(updated, 'Saved FAQ entry.');
    } catch (err) {
      onError((err as Error).message);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <BookOpen className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Blog &amp; Engineering Insights ({data.blogArticles.length})</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setArticleDraft({
                  id: '',
                  slug: '',
                  titleEn: '',
                  titleBn: '',
                  excerptEn: '',
                  excerptBn: '',
                  bodyEn: '',
                  authorName: 'MinMax Structural Engineering',
                  publishedAt: new Date().toISOString().slice(0, 10),
                  publishedToWeb: true,
                  seoTitle: '',
                  seoDescription: '',
                  createdAt: '',
                  updatedAt: '',
                  syncStatus: 'synced',
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Article</span>
            </button>
          )}
        </div>

        <select
          aria-label="Select blog article"
          value={articleDraft.id}
          onChange={(e) => {
            const found = data.blogArticles.find((a) => a.id === e.target.value);
            if (found) setArticleDraft(found);
          }}
          className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
        >
          {!articleDraft.id && <option value="">+ Creating New Blog Insight</option>}
          {data.blogArticles.map((a) => (
            <option key={a.id} value={a.id}>
              {a.titleEn} ({a.publishedAt})
            </option>
          ))}
        </select>

        <form onSubmit={saveArticle} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-zinc-500">Article Title (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={articleDraft.titleEn}
              onChange={(e) => setArticleDraft({ ...articleDraft, titleEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-zinc-500">Excerpt (EN)</span>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={articleDraft.excerptEn}
              onChange={(e) => setArticleDraft({ ...articleDraft, excerptEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-zinc-500">Technical Body (EN)</span>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={articleDraft.bodyEn}
              onChange={(e) => setArticleDraft({ ...articleDraft, bodyEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={articleDraft.publishedToWeb}
                onChange={(e) => setArticleDraft({ ...articleDraft, publishedToWeb: e.target.checked })}
              />
              <span>Published on /blog</span>
            </label>
            {canEdit && (
              <button type="submit" className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save Article
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <HelpCircle className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>Public Engineering FAQs ({data.faqs.length})</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setFaqDraft({
                  id: '',
                  questionEn: '',
                  questionBn: '',
                  answerEn: '',
                  answerBn: '',
                  order: data.faqs.length + 1,
                  published: true,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New FAQ</span>
            </button>
          )}
        </div>

        <select
          aria-label="Select FAQ item"
          value={faqDraft.id}
          onChange={(e) => {
            const found = data.faqs.find((f) => f.id === e.target.value);
            if (found) setFaqDraft(found);
          }}
          className="w-full px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
        >
          {!faqDraft.id && <option value="">+ Creating New FAQ Entry</option>}
          {data.faqs.map((f) => (
            <option key={f.id} value={f.id}>
              {f.order}. {f.questionEn}
            </option>
          ))}
        </select>

        <form onSubmit={saveFaq} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-zinc-500">Question (EN)</span>
            <input
              required
              disabled={!canEdit}
              value={faqDraft.questionEn}
              onChange={(e) => setFaqDraft({ ...faqDraft, questionEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-zinc-500">Answer (EN)</span>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={faqDraft.answerEn}
              onChange={(e) => setFaqDraft({ ...faqDraft, answerEn: e.target.value })}
              className="w-full px-3 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
          </label>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={faqDraft.published}
                onChange={(e) => setFaqDraft({ ...faqDraft, published: e.target.checked })}
              />
              <span>Published on /about &amp; /service</span>
            </label>
            {canEdit && (
              <button type="submit" className="px-4 py-2 font-semibold rounded bg-[var(--brand-primary)] text-white">
                Save FAQ
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
