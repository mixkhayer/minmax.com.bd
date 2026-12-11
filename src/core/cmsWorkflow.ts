import { getRoleCapabilitiesForEmployee, SanitizedEmployee } from './rbac';
import {
  BlogArticle,
  BlogWorkflowStatus,
  CompanyProfileConfig,
  Employee,
  FooterControlConfig,
  HeaderControlConfig,
  HomeHeroSectionConfig,
  SiteSettings,
} from './types';
import {
  DEFAULT_FOOTER_CONTROL,
  DEFAULT_HEADER_CONTROL,
  DEFAULT_HERO_SECTION,
} from './publicPortalSeeds';

export type BlogWorkflowAction = 'save_draft' | 'submit_for_approval' | 'approve_publish' | 'reject';

export function canAuthorBlogDraft(
  viewer: Employee | SanitizedEmployee,
  article?: Pick<BlogArticle, 'designatedAuthorId'> | null
): boolean {
  const caps = getRoleCapabilitiesForEmployee(viewer);
  if (caps.isReadOnly) return false;
  if (caps.canManageWebsiteCms) return true;
  if (article?.designatedAuthorId && article.designatedAuthorId === viewer.id) {
    return true;
  }
  return false;
}

export function canApproveAndPublishBlog(viewer: Pick<Employee, 'role' | 'status'>): boolean {
  return viewer.role === 'MD' && viewer.status !== 'exited' && viewer.status !== 'suspended';
}

export function getEffectiveBlogWorkflowStatus(article: Pick<BlogArticle, 'workflowStatus' | 'publishedToWeb'>): BlogWorkflowStatus {
  if (article.workflowStatus) return article.workflowStatus;
  return article.publishedToWeb ? 'published' : 'draft';
}

export function isPubliclyVisibleBlog(article: Pick<BlogArticle, 'workflowStatus' | 'publishedToWeb'>): boolean {
  const status = getEffectiveBlogWorkflowStatus(article);
  return Boolean(article.publishedToWeb) && status === 'published';
}

export interface BlogTransitionResult {
  ok: boolean;
  code?: string;
  reason?: string;
  article?: BlogArticle;
}

export function resolveBlogSaveTransition(input: {
  viewer: Employee | SanitizedEmployee;
  incoming: BlogArticle;
  existing?: BlogArticle | null;
  action?: BlogWorkflowAction;
  nowIso?: string;
}): BlogTransitionResult {
  const { viewer, incoming, existing } = input;
  const nowIso = input.nowIso || new Date().toISOString();
  const isMd = canApproveAndPublishBlog(viewer);
  const canAuthor = canAuthorBlogDraft(viewer, existing ?? incoming);

  if (!canAuthor && !isMd) {
    return {
      ok: false,
      code: 'FORBIDDEN',
      reason: 'Only the designated author or Website CMS editor can create or edit blog articles.',
    };
  }

  let requestedAction: BlogWorkflowAction | undefined = input.action;
  if (!requestedAction) {
    if (incoming.workflowStatus === 'published' || incoming.publishedToWeb) {
      requestedAction = 'approve_publish';
    } else if (incoming.workflowStatus === 'pending_md_approval') {
      requestedAction = 'submit_for_approval';
    } else if (incoming.workflowStatus === 'rejected') {
      requestedAction = 'reject';
    } else {
      requestedAction = 'save_draft';
    }
  }

  if ((requestedAction === 'approve_publish' || requestedAction === 'reject') && !isMd) {
    return {
      ok: false,
      code: 'MD_APPROVAL_REQUIRED',
      reason:
        'Only the Managing Director (MD) has authority to approve, publish, or reject blog articles. Submit the article for MD approval instead.',
    };
  }

  const baseArticle: BlogArticle = {
    ...incoming,
    id: incoming.id || existing?.id || `blog-${Date.now()}`,
    slug:
      (incoming.slug || '').trim() ||
      (incoming.titleEn || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      `article-${Date.now()}`,
    designatedAuthorId: incoming.designatedAuthorId ?? existing?.designatedAuthorId ?? viewer.id,
    createdAt: existing?.createdAt || incoming.createdAt || nowIso,
    updatedAt: nowIso,
    syncStatus: 'synced',
  };

  if (requestedAction === 'approve_publish') {
    return {
      ok: true,
      article: {
        ...baseArticle,
        workflowStatus: 'published',
        publishedToWeb: true,
        approvedByMdId: viewer.id,
        approvedByMdName: viewer.nameEn,
        approvedAt: nowIso,
        rejectionNote: null,
      },
    };
  }

  if (requestedAction === 'reject') {
    return {
      ok: true,
      article: {
        ...baseArticle,
        workflowStatus: 'rejected',
        publishedToWeb: false,
        approvedByMdId: viewer.id,
        approvedByMdName: viewer.nameEn,
        approvedAt: null,
        rejectionNote: (incoming.rejectionNote || 'Returned by Managing Director for revision.').trim(),
      },
    };
  }

  if (requestedAction === 'submit_for_approval') {
    return {
      ok: true,
      article: {
        ...baseArticle,
        workflowStatus: 'pending_md_approval',
        publishedToWeb: false,
        submittedById: viewer.id,
        submittedByName: viewer.nameEn,
        rejectionNote: null,
      },
    };
  }

  return {
    ok: true,
    article: {
      ...baseArticle,
      workflowStatus: 'draft',
      publishedToWeb: false,
    },
  };
}

export function resolveHeaderControl(settings?: SiteSettings): HeaderControlConfig {
  return {
    ...DEFAULT_HEADER_CONTROL,
    ...(settings?.headerControl || {}),
  };
}

export function resolveHomeHeroSection(
  settings: SiteSettings | undefined,
  companyProfile: CompanyProfileConfig
): HomeHeroSectionConfig {
  const custom = settings?.heroSection;
  return {
    eyebrowEn: custom?.eyebrowEn || companyProfile.taglineEn || DEFAULT_HERO_SECTION.eyebrowEn,
    eyebrowBn: custom?.eyebrowBn || companyProfile.taglineBn || DEFAULT_HERO_SECTION.eyebrowBn,
    headlineEn: custom?.headlineEn || companyProfile.positioningEn || DEFAULT_HERO_SECTION.headlineEn,
    headlineBn: custom?.headlineBn || companyProfile.positioningBn || DEFAULT_HERO_SECTION.headlineBn,
    subheadlineEn: custom?.subheadlineEn || companyProfile.summaryEn || DEFAULT_HERO_SECTION.subheadlineEn,
    subheadlineBn: custom?.subheadlineBn || companyProfile.summaryBn || DEFAULT_HERO_SECTION.subheadlineBn,
    primaryCtaLabelEn: custom?.primaryCtaLabelEn || DEFAULT_HERO_SECTION.primaryCtaLabelEn,
    primaryCtaLabelBn: custom?.primaryCtaLabelBn || DEFAULT_HERO_SECTION.primaryCtaLabelBn,
    primaryCtaPath: custom?.primaryCtaPath || DEFAULT_HERO_SECTION.primaryCtaPath,
    secondaryCtaLabelEn: custom?.secondaryCtaLabelEn || DEFAULT_HERO_SECTION.secondaryCtaLabelEn,
    secondaryCtaLabelBn: custom?.secondaryCtaLabelBn || DEFAULT_HERO_SECTION.secondaryCtaLabelBn,
    secondaryCtaPath: custom?.secondaryCtaPath || DEFAULT_HERO_SECTION.secondaryCtaPath,
    heroImageUrl: custom?.heroImageUrl || DEFAULT_HERO_SECTION.heroImageUrl,
    heroBadgeLocation: custom?.heroBadgeLocation || companyProfile.factoryAddress || DEFAULT_HERO_SECTION.heroBadgeLocation,
    heroBadgeIso: custom?.heroBadgeIso || companyProfile.isoCertification || DEFAULT_HERO_SECTION.heroBadgeIso,
  };
}

export function resolveFooterControl(
  settings: SiteSettings | undefined,
  companyProfile: CompanyProfileConfig
): FooterControlConfig {
  const custom = settings?.footerControl;
  return {
    brandSummaryEn: custom?.brandSummaryEn || companyProfile.summaryEn || DEFAULT_FOOTER_CONTROL.brandSummaryEn,
    brandSummaryBn: custom?.brandSummaryBn || companyProfile.summaryBn || DEFAULT_FOOTER_CONTROL.brandSummaryBn,
    showPlantAddress: custom?.showPlantAddress ?? DEFAULT_FOOTER_CONTROL.showPlantAddress,
    showConcernsColumn: custom?.showConcernsColumn ?? DEFAULT_FOOTER_CONTROL.showConcernsColumn,
    copyrightText: custom?.copyrightText || DEFAULT_FOOTER_CONTROL.copyrightText,
    legalNoteEn: custom?.legalNoteEn || DEFAULT_FOOTER_CONTROL.legalNoteEn,
    legalNoteBn: custom?.legalNoteBn || DEFAULT_FOOTER_CONTROL.legalNoteBn,
  };
}
