'use server';

import {
  db,
  pages,
  insights,
  impactCaseStudies,
  teamMembers,
  services,
} from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import localImpacts from '@/data/impacts.json';

export type AuditIssueCode =
  | 'broken_link'
  | 'missing_seo_title'
  | 'seo_title_long'
  | 'missing_seo_description'
  | 'seo_description_long'
  | 'missing_cover_image'
  | 'missing_category';

export interface AuditIssue {
  code: AuditIssueCode;
  severity: 'error' | 'warning' | 'info';
  category: 'links' | 'seo' | 'media';
  message: string;
  detail?: string;
}

export interface AuditedContentItem {
  id: string;
  contentType: 'insight' | 'case-study' | 'page';
  title: string;
  path: string;
  studioHref: string;
  liveUrl: string;
  updatedAt: string | null;
  issues: AuditIssue[];
}

export interface AuditReport {
  summary: {
    totalChecked: number;
    healthyCount: number;
    itemsWithIssues: number;
    healthScorePct: number;
    brokenLinksCount: number;
    missingSeoCount: number;
    missingMediaOrCategoryCount: number;
    auditedAt: string;
  };
  items: AuditedContentItem[];
}

const SITE_BASE = 'https://envintglobal.com';

const STATIC_LIVE_ROUTES = new Set([
  '/',
  '/about',
  '/about-us',
  '/connect',
  '/contact',
  '/contact-us',
  '/impact',
  '/case-studies',
  '/enviki',
  '/envision',
  '/behind-the-buzz',
  '/how-to-articles',
  '/glossary-zone',
  '/insights',
  '/team',
  '/leadership',
  '/services',
  '/careers',
  '/privacy-policy',
  '/terms-of-use',
  '/terms-and-conditions',
  '/cookie-policy',
  '/events',
  '/gbc',
  '/search',
]);

const ALLOWED_DYNAMIC_PREFIXES = [
  '/category/',
  '/tag/',
  '/sector/',
  '/theme/',
  '/author/',
  '/wp-content/',
  '/api/',
  '/services/',
];

function normalizeRoutePath(raw: string): string {
  const withoutHash = raw.split('#')[0].split('?')[0].trim();
  if (!withoutHash || withoutHash === '/') return '/';
  const withLead = withoutHash.startsWith('/') ? withoutHash : `/${withoutHash}`;
  return withLead.replace(/\/+$/, '').toLowerCase() || '/';
}

function extractInternalLinksFromHtml(html: string): string[] {
  if (!html) return [];
  const found: string[] = [];
  const hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const raw = (match[1] || '').trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) {
      continue;
    }
    if (raw.startsWith('/')) {
      found.push(raw);
    } else if (/^https?:\/\/(?:www\.)?envintglobal\.com(\/|$)/i.test(raw)) {
      const stripped = raw.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, '') || '/';
      found.push(stripped);
    }
  }
  return found;
}

function extractInternalLinksFromBlocks(blocks: unknown): string[] {
  if (!blocks) return [];
  const found: string[] = [];
  const walk = (val: unknown, depth = 0) => {
    if (!val || depth > 12) return;
    if (typeof val === 'string') {
      if (val.includes('href=')) {
        found.push(...extractInternalLinksFromHtml(val));
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) walk(item, depth + 1);
      return;
    }
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      for (const [k, v] of Object.entries(obj)) {
        if ((k === 'href' || k === 'url' || k === 'ctaHref' || k === 'buttonHref') && typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed.startsWith('/')) {
            found.push(trimmed);
          } else if (/^https?:\/\/(?:www\.)?envintglobal\.com(\/|$)/i.test(trimmed)) {
            found.push(trimmed.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, '') || '/');
          }
        } else {
          walk(v, depth + 1);
        }
      }
    }
  };
  walk(blocks);
  return found;
}

function isAssetPath(p: string): boolean {
  return /\.(pdf|png|jpe?g|webp|svg|gif|ico|xml|txt|zip|docx?|xlsx?|pptx?)$/i.test(p);
}

export async function runContentHealthAudit(): Promise<{
  success: boolean;
  report?: AuditReport;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);

    const [allPages, allInsights, allImpacts, allTeam, allServices] = await Promise.all([
      db.select().from(pages),
      db.query.insights.findMany({
        with: { categories: { with: { category: true } }, coverImage: true },
      }),
      db.query.impactCaseStudies.findMany({
        with: { coverImage: true, service: true, sector: true, theme: true },
      }),
      db.select({ slug: teamMembers.slug, status: teamMembers.status }).from(teamMembers),
      db.select({ slug: services.slug }).from(services),
    ]);

    // Build authoritative live route set
    const validRoutes = new Set<string>(STATIC_LIVE_ROUTES);
    const pageByNormalizedSlug = new Map<string, typeof allPages[number]>();

    for (const p of allPages) {
      const norm = normalizeRoutePath(p.slug);
      pageByNormalizedSlug.set(norm, p);
      if (p.status === 'PUBLISHED') validRoutes.add(norm);
    }
    for (const ins of allInsights) {
      if (ins.status === 'PUBLISHED') validRoutes.add(normalizeRoutePath(`/${ins.slug}`));
    }
    for (const imp of allImpacts) {
      if (imp.status === 'PUBLISHED') validRoutes.add(normalizeRoutePath(`/impact/${imp.slug}`));
    }
    for (const tm of allTeam) {
      if (tm.status === 'PUBLISHED') {
        validRoutes.add(normalizeRoutePath(`/team/${tm.slug}`));
        validRoutes.add(normalizeRoutePath(`/${tm.slug}`));
      }
    }
    for (const svc of allServices) {
      validRoutes.add(normalizeRoutePath(`/services/${svc.slug}`));
      validRoutes.add(normalizeRoutePath(`/${svc.slug}`));
    }

    const checkBrokenLinks = (rawLinks: string[], selfPath: string): AuditIssue[] => {
      const brokenSet = new Set<string>();
      for (const raw of rawLinks) {
        const norm = normalizeRoutePath(raw);
        if (norm === selfPath) continue;
        if (isAssetPath(norm)) continue;
        if (validRoutes.has(norm)) continue;
        if (ALLOWED_DYNAMIC_PREFIXES.some((prefix) => norm.startsWith(prefix))) continue;
        brokenSet.add(norm);
      }
      return Array.from(brokenSet).map((brokenPath) => ({
        code: 'broken_link' as const,
        severity: 'error' as const,
        category: 'links' as const,
        message: `Broken internal link: ${brokenPath}`,
        detail: brokenPath,
      }));
    };

    const auditedItems: AuditedContentItem[] = [];
    const coveredPagePaths = new Set<string>();

    // 1. Audit Published Insights
    for (const ins of allInsights) {
      if (ins.status !== 'PUBLISHED') continue;
      const itemPath = normalizeRoutePath(`/${ins.slug}`);
      coveredPagePaths.add(itemPath);
      const linkedPage = pageByNormalizedSlug.get(itemPath);

      const issues: AuditIssue[] = [];
      const seoTitle = (linkedPage?.seoTitle || ins.seoTitle || '').trim();
      const seoDesc = (linkedPage?.seoDescription || ins.seoDescription || '').trim();
      const cover = (ins.coverImageUrl || ins.coverImage?.url || linkedPage?.ogImageUrl || '').trim();
      const catCount = (ins.categories || []).length;

      if (!seoTitle) {
        issues.push({ code: 'missing_seo_title', severity: 'warning', category: 'seo', message: 'Missing SEO title' });
      } else if (seoTitle.length > 60) {
        issues.push({ code: 'seo_title_long', severity: 'info', category: 'seo', message: `SEO title too long (${seoTitle.length}/60 chars)` });
      }

      if (!seoDesc || seoDesc.length < 30) {
        issues.push({ code: 'missing_seo_description', severity: 'warning', category: 'seo', message: 'Missing or very short meta description' });
      } else if (seoDesc.length > 160) {
        issues.push({ code: 'seo_description_long', severity: 'info', category: 'seo', message: `Meta description exceeds 160 chars (${seoDesc.length})` });
      }

      if (!cover) {
        issues.push({ code: 'missing_cover_image', severity: 'warning', category: 'media', message: 'Missing cover / social preview image' });
      }
      if (catCount === 0) {
        issues.push({ code: 'missing_category', severity: 'warning', category: 'media', message: 'No hub category assigned (Enviki / Envision)' });
      }

      const links = [
        ...extractInternalLinksFromHtml(ins.contentHtml || ''),
        ...extractInternalLinksFromBlocks(linkedPage?.publishedBlocks || linkedPage?.draftBlocks),
      ];
      issues.push(...checkBrokenLinks(links, itemPath));

      auditedItems.push({
        id: `insight:${ins.id}`,
        contentType: 'insight',
        title: ins.title,
        path: itemPath,
        studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
        liveUrl: `${SITE_BASE}${itemPath}`,
        updatedAt: ins.updatedAt ? new Date(ins.updatedAt).toISOString().slice(0, 10) : null,
        issues,
      });
    }

    // 2. Audit Published Case Studies
    for (const imp of allImpacts) {
      if (imp.status !== 'PUBLISHED') continue;
      const itemPath = normalizeRoutePath(`/impact/${imp.slug}`);
      coveredPagePaths.add(itemPath);
      const linkedPage = pageByNormalizedSlug.get(itemPath);

      const issues: AuditIssue[] = [];
      const seoTitle = (linkedPage?.seoTitle || imp.seoTitle || '').trim();
      const seoDesc = (linkedPage?.seoDescription || imp.seoDescription || '').trim();
      const cover = (imp.coverImageUrl || imp.coverImage?.url || linkedPage?.ogImageUrl || '').trim();

      const local = (localImpacts as any[]).find((l) => l.slug === imp.slug);
      const metricsCategories =
        imp.keyMetrics && typeof imp.keyMetrics === 'object' && !Array.isArray(imp.keyMetrics)
          ? (imp.keyMetrics as any).categories
          : null;
      const categories =
        Array.isArray(metricsCategories) && metricsCategories.length > 0
          ? metricsCategories
          : local?.categories || [imp.service?.title, imp.sector?.name, imp.theme?.name].filter(Boolean);

      if (!seoTitle) {
        issues.push({ code: 'missing_seo_title', severity: 'warning', category: 'seo', message: 'Missing SEO title' });
      } else if (seoTitle.length > 60) {
        issues.push({ code: 'seo_title_long', severity: 'info', category: 'seo', message: `SEO title too long (${seoTitle.length}/60 chars)` });
      }

      if (!seoDesc || seoDesc.length < 30) {
        issues.push({ code: 'missing_seo_description', severity: 'warning', category: 'seo', message: 'Missing or very short meta description' });
      } else if (seoDesc.length > 160) {
        issues.push({ code: 'seo_description_long', severity: 'info', category: 'seo', message: `Meta description exceeds 160 chars (${seoDesc.length})` });
      }

      if (!cover) {
        issues.push({ code: 'missing_cover_image', severity: 'warning', category: 'media', message: 'Missing cover / OG image' });
      }
      if (!categories || categories.length === 0) {
        issues.push({ code: 'missing_category', severity: 'warning', category: 'media', message: 'No sector/service category assigned' });
      }

      const links = [
        ...extractInternalLinksFromHtml(imp.contentHtml || ''),
        ...extractInternalLinksFromBlocks(linkedPage?.publishedBlocks || linkedPage?.draftBlocks),
      ];
      issues.push(...checkBrokenLinks(links, itemPath));

      auditedItems.push({
        id: `impact:${imp.id}`,
        contentType: 'case-study',
        title: imp.title,
        path: itemPath,
        studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
        liveUrl: `${SITE_BASE}${itemPath}`,
        updatedAt: imp.updatedAt ? new Date(imp.updatedAt).toISOString().slice(0, 10) : null,
        issues,
      });
    }

    // 3. Audit Standalone Published Pages (not already covered as Insight or Case Study)
    for (const p of allPages) {
      if (p.status !== 'PUBLISHED') continue;
      const itemPath = normalizeRoutePath(p.slug);
      if (coveredPagePaths.has(itemPath)) continue;

      const issues: AuditIssue[] = [];
      const seoTitle = (p.seoTitle || '').trim();
      const seoDesc = (p.seoDescription || '').trim();

      if (!seoTitle) {
        issues.push({ code: 'missing_seo_title', severity: 'warning', category: 'seo', message: 'Missing SEO title' });
      } else if (seoTitle.length > 60) {
        issues.push({ code: 'seo_title_long', severity: 'info', category: 'seo', message: `SEO title too long (${seoTitle.length}/60 chars)` });
      }

      if (!seoDesc || seoDesc.length < 30) {
        issues.push({ code: 'missing_seo_description', severity: 'warning', category: 'seo', message: 'Missing or very short meta description' });
      } else if (seoDesc.length > 160) {
        issues.push({ code: 'seo_description_long', severity: 'info', category: 'seo', message: `Meta description exceeds 160 chars (${seoDesc.length})` });
      }

      const links = extractInternalLinksFromBlocks(p.publishedBlocks || p.draftBlocks || p.contentBlocks);
      issues.push(...checkBrokenLinks(links, itemPath));

      auditedItems.push({
        id: `page:${p.id}`,
        contentType: 'page',
        title: p.title,
        path: itemPath,
        studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
        liveUrl: `${SITE_BASE}${itemPath === '/' ? '' : itemPath}`,
        updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString().slice(0, 10) : null,
        issues,
      });
    }

    // Sort: most severe items first
    const severityRank = (item: AuditedContentItem) => {
      if (item.issues.some((i) => i.severity === 'error')) return 0;
      if (item.issues.some((i) => i.severity === 'warning')) return 1;
      if (item.issues.length > 0) return 2;
      return 3;
    };
    auditedItems.sort((a, b) => severityRank(a) - severityRank(b) || b.issues.length - a.issues.length);

    const totalChecked = auditedItems.length;
    const healthyCount = auditedItems.filter((i) => i.issues.length === 0).length;
    const itemsWithIssues = totalChecked - healthyCount;
    const healthScorePct = totalChecked > 0 ? Math.round((healthyCount / totalChecked) * 100) : 100;

    let brokenLinksCount = 0;
    let missingSeoCount = 0;
    let missingMediaOrCategoryCount = 0;
    for (const item of auditedItems) {
      for (const issue of item.issues) {
        if (issue.category === 'links') brokenLinksCount += 1;
        else if (issue.category === 'seo') missingSeoCount += 1;
        else if (issue.category === 'media') missingMediaOrCategoryCount += 1;
      }
    }

    return {
      success: true,
      report: {
        summary: {
          totalChecked,
          healthyCount,
          itemsWithIssues,
          healthScorePct,
          brokenLinksCount,
          missingSeoCount,
          missingMediaOrCategoryCount,
          auditedAt: new Date().toISOString(),
        },
        items: auditedItems,
      },
    };
  } catch (err: any) {
    console.error('[audit] runContentHealthAudit failed:', err);
    return { success: false, error: err?.message || 'Failed to run content health audit.' };
  }
}
