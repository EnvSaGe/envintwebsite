'use server';

import {
  db,
  pages,
  insights,
  insightCategories,
  categories as categoriesTable,
  impactCaseStudies,
  teamMembers,
  services,
  sectors,
  themes,
  mediaAssets,
  navigationItems,
  redirects,
  notFoundLogs,
  auditRuns,
  eq,
  desc,
  inArray,
} from '@envint/db';
import type { AeoFaqItem, SchemaOverrides } from '@envint/shared';
import { getCurrentUserInfo, requireRole } from '@/lib/clerk-rbac';
import { dispatchRevalidation } from '@/lib/revalidate-dispatcher';
import localImpacts from '@/data/impacts.json';
import {
  SITE_BASE,
  isAssetPath,
  normalizeRoutePath,
  parseContentSignals,
} from '@/lib/audit/html-and-block-parser';
import {
  STATIC_LEGACY_REDIRECTS,
  verifyExternalUrls,
  verifyInternalPaths,
  verifyMediaUrls,
  type RedirectRuleLite,
} from '@/lib/audit/link-checker';
import { attachDuplicateMetaIssues, runOnPageSeoChecks } from '@/lib/audit/seo-checks';
import { runAeoAndSchemaChecks } from '@/lib/audit/aeo-checks';
import { correlateAiTelemetry, loadGeoAiTelemetry, runGeoEeatChecks } from '@/lib/audit/geo-checks';
import { auditMediaAssets, checkPublicEndpoint, validateLiveSitemap } from '@/lib/audit/technical-checks';
import { computeAuditScores } from '@/lib/audit/scoring';
import { updateImageAltInBlocks, updateImageAltInHtml } from '@/lib/audit/link-rewriter';
import { maybeAutoPingIndexNow } from '@/lib/audit/indexnow';
import type {
  AuditContentType,
  AuditHistoryPoint,
  AuditIssue,
  AuditReport,
  AuditedContentItem,
  ExternalLinkAuditRow,
} from '@/lib/audit/types';

export type { AuditReport, AuditedContentItem, AuditHistoryPoint, AuditIssue } from '@/lib/audit/types';

const STATIC_LIVE_ROUTES = new Set([
  '/',
  '/about',
  '/about-us',
  '/behind-the-buzz',
  '/careers',
  '/careers-at-envint',
  '/case-studies',
  '/climate-action',
  '/connect',
  '/connect-gbc2024',
  '/contact',
  '/contact-us',
  '/cookie-policy',
  '/disclaimer',
  '/enviki',
  '/envision',
  '/esq',
  '/events',
  '/gbc',
  '/glossary-zone',
  '/how-to-articles',
  '/impact',
  '/insights',
  '/leadership',
  '/mapsense',
  '/member',
  '/privacy-policy',
  '/responsible-investment',
  '/search',
  '/services',
  '/sustainability-integration',
  '/team',
  '/terms-and-conditions',
  '/terms-of-use',
]);

const ALLOWED_DYNAMIC_PREFIXES = [
  '/author/',
  '/category/',
  '/member/',
  '/sector/',
  '/service/',
  '/services/',
  '/sub-service/',
  '/tag/',
  '/theme/',
  '/wp-content/',
  '/api/',
];

const ORPHAN_EXEMPT_PATHS = new Set([
  '/',
  '/disclaimer',
  '/privacy-policy',
  '/cookie-policy',
  '/terms-of-use',
  '/terms-and-conditions',
  '/search',
  '/connect-gbc2024',
]);

function normalizeFaqs(raw: unknown): AeoFaqItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f) => f && typeof (f as any).question === 'string' && typeof (f as any).answer === 'string')
    .map((f) => ({ question: String((f as any).question).trim(), answer: String((f as any).answer).trim() }))
    .filter((f) => f.question && f.answer);
}

function tokenizeKeywords(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'into', 'about', 'what', 'how',
    'why', 'are', 'our', 'envint', 'india', 'page', 'case', 'study', 'guide',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w)),
  );
}

export interface AuditReferenceCatalog {
  categories: Array<{ id: string; name: string; slug: string }>;
  sectors: Array<{ id: string; name: string; slug: string }>;
  themes: Array<{ id: string; name: string; slug: string }>;
  services: Array<{ id: string; title: string; slug: string }>;
  teamMembers: Array<{ id: string; name: string; slug: string; roleTitle: string; linkedinUrl: string | null; shortBio: string | null }>;
}

/**
 * Core full-site SEO, Links, AEO, GEO & Technical Audit Engine.
 * Can be called by authenticated admins via `runContentHealthAudit()` or by the opt-in cron route.
 */
export async function executeFullSiteAudit(options?: {
  triggerType?: 'manual' | 'scheduled';
  triggeredByClerkId?: string | null;
}): Promise<AuditReport> {
  const startedAt = Date.now();

  const [
    allPages,
    allInsights,
    allImpacts,
    allTeam,
    allServices,
    allNav,
    allMedia,
    allRedirects,
    open404Rows,
    geoTelemetryLookup,
  ] = await Promise.all([
    db.select().from(pages),
    db.query.insights.findMany({
      with: { categories: { with: { category: true } }, coverImage: true, author: true },
    }),
    db.query.impactCaseStudies.findMany({
      with: { coverImage: true, service: true, sector: true, theme: true },
    }),
    db.query.teamMembers.findMany({ with: { avatar: true } }),
    db.query.services.findMany({ with: { heroImage: true } }),
    db.select().from(navigationItems).catch(() => []),
    db.select().from(mediaAssets).catch(() => []),
    db.select().from(redirects).catch(() => []),
    db.select({ id: notFoundLogs.id }).from(notFoundLogs).where(eq(notFoundLogs.status, 'OPEN')).catch(() => []),
    loadGeoAiTelemetry(30),
  ]);

  // Build combined redirect lookup (DB active rules take precedence over static legacy defaults)
  const redirectLookup = new Map<string, RedirectRuleLite>();
  for (const r of STATIC_LEGACY_REDIRECTS) {
    redirectLookup.set(normalizeRoutePath(r.sourcePath), r);
  }
  const activeDbRedirects = allRedirects.filter((r) => r.isActive);
  for (const r of activeDbRedirects) {
    redirectLookup.set(normalizeRoutePath(r.sourcePath), {
      sourcePath: r.sourcePath,
      destinationPath: r.destinationPath,
      statusCode: r.statusCode,
    });
  }

  // Build authoritative live routes, noIndex sets, and draft sets
  const validRoutes = new Set<string>(STATIC_LIVE_ROUTES);
  const noIndexPaths = new Set<string>();
  const draftOrArchivedPaths = new Set<string>();
  const pageByNormalizedSlug = new Map<string, (typeof allPages)[number]>();

  for (const p of allPages) {
    const norm = normalizeRoutePath(p.slug);
    pageByNormalizedSlug.set(norm, p);
    if (p.status === 'PUBLISHED') {
      validRoutes.add(norm);
      if (p.noIndex) noIndexPaths.add(norm);
    } else {
      draftOrArchivedPaths.add(norm);
    }
  }
  for (const ins of allInsights) {
    const norm = normalizeRoutePath(`/${ins.slug}`);
    if (ins.status === 'PUBLISHED') {
      validRoutes.add(norm);
      if (ins.noIndex) noIndexPaths.add(norm);
    } else {
      draftOrArchivedPaths.add(norm);
    }
  }
  for (const imp of allImpacts) {
    const norm = normalizeRoutePath(`/impact/${imp.slug}`);
    if (imp.status === 'PUBLISHED') {
      validRoutes.add(norm);
      if (imp.noIndex) noIndexPaths.add(norm);
    } else {
      draftOrArchivedPaths.add(norm);
    }
  }
  for (const tm of allTeam) {
    if (tm.status === 'PUBLISHED') {
      validRoutes.add(normalizeRoutePath(`/member/${tm.slug}`));
      validRoutes.add(normalizeRoutePath(`/team/${tm.slug}`));
      validRoutes.add(normalizeRoutePath(`/${tm.slug}`));
    }
  }
  for (const svc of allServices) {
    validRoutes.add(normalizeRoutePath(`/service/${svc.slug}`));
    validRoutes.add(normalizeRoutePath(`/services/${svc.slug}`));
    validRoutes.add(normalizeRoutePath(`/${svc.slug}`));
  }

  // Track links for live verification & site link graph
  const incomingLinksMap = new Map<string, Set<string>>();
  const recordIncoming = (targetNorm: string, sourcePath: string) => {
    if (!targetNorm || targetNorm === sourcePath) return;
    const set = incomingLinksMap.get(targetNorm) || new Set<string>();
    set.add(sourcePath);
    incomingLinksMap.set(targetNorm, set);
  };

  // Seed incoming links from active navigation items
  const navUnknownPaths = new Set<string>();
  for (const nav of allNav) {
    if (!nav.isActive || !nav.href) continue;
    const href = nav.href.trim();
    if (href.startsWith('/')) {
      const norm = normalizeRoutePath(href);
      recordIncoming(norm, '__nav__');
      if (!isAssetPath(norm) && !validRoutes.has(norm) && !ALLOWED_DYNAMIC_PREFIXES.some((p) => norm.startsWith(p))) {
        navUnknownPaths.add(norm);
      }
    }
  }

  const allUnknownInternalPaths = new Set<string>(navUnknownPaths);
  const allExternalUrls = new Set<string>();
  const allMediaUrls = new Set<string>();
  const externalUsageMap = new Map<string, Array<{ itemId: string; title: string; path: string }>>();

  type PendingItem = AuditedContentItem & {
    _unknownInternalLinks: string[];
    _mediaUrls: string[];
    _keywords: Set<string>;
  };

  const pendingItems: PendingItem[] = [];
  const coveredPagePaths = new Set<string>();

  const registerLinks = (
    itemId: string,
    title: string,
    itemPath: string,
    internalLinks: string[],
    externalLinks: string[],
    mediaUrls: string[],
  ) => {
    const unknownInternal = new Set<string>();
    for (const raw of internalLinks) {
      const norm = normalizeRoutePath(raw);
      if (norm === itemPath) continue;
      recordIncoming(norm, itemPath);
      if (isAssetPath(norm)) continue;
      if (redirectLookup.has(norm)) {
        unknownInternal.add(norm);
        allUnknownInternalPaths.add(norm);
        continue;
      }
      if (validRoutes.has(norm)) continue;
      if (ALLOWED_DYNAMIC_PREFIXES.some((prefix) => norm.startsWith(prefix))) continue;
      unknownInternal.add(norm);
      allUnknownInternalPaths.add(norm);
    }

    for (const ext of externalLinks) {
      allExternalUrls.add(ext);
      const list = externalUsageMap.get(ext) || [];
      if (!list.some((x) => x.itemId === itemId)) {
        list.push({ itemId, title, path: itemPath });
      }
      externalUsageMap.set(ext, list);
    }

    for (const med of mediaUrls) {
      allMediaUrls.add(med);
    }

    return Array.from(unknownInternal);
  };

  // ── 1. Published Insights ────────────────────────────────────────────────
  for (const ins of allInsights) {
    if (ins.status !== 'PUBLISHED') continue;
    const itemPath = normalizeRoutePath(`/${ins.slug}`);
    coveredPagePaths.add(itemPath);
    const linkedPage = pageByNormalizedSlug.get(itemPath);

    const seoTitle = (linkedPage?.seoTitle || ins.seoTitle || '').trim();
    const seoDescription = (linkedPage?.seoDescription || ins.seoDescription || '').trim();
    const canonicalUrl = (linkedPage?.canonicalUrl || ins.canonicalUrl || '').trim();
    const ogImageUrl = (linkedPage?.ogImageUrl || ins.ogImageUrl || '').trim();
    const coverImageUrl = (ins.coverImageUrl || ins.coverImage?.url || '').trim();
    const noIndex = Boolean(linkedPage?.noIndex || ins.noIndex);
    const aeoSummary = (ins.aeoSummary || linkedPage?.aeoSummary || '').trim();
    const aeoFaqs = normalizeFaqs(ins.aeoFaqs?.length ? ins.aeoFaqs : linkedPage?.aeoFaqs);
    const schemaOverrides = ((ins.schemaOverrides || linkedPage?.schemaOverrides) as SchemaOverrides | null) ?? null;
    const catNames = (ins.categories || []).map((c) => c.category?.name).filter(Boolean) as string[];

    const signals = parseContentSignals({
      title: ins.title,
      htmlSources: [ins.contentHtml],
      blockSources: [ins.contentBlocks, linkedPage?.publishedBlocks || linkedPage?.draftBlocks],
      extraPlainText: [ins.excerpt, aeoSummary],
      extraMediaUrls: [ogImageUrl, coverImageUrl],
      implicitH1: true,
    });

    const seoIssues = runOnPageSeoChecks({
      contentType: 'insight',
      path: itemPath,
      title: ins.title,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex,
      categories: catNames,
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      hasSkippedHeadingLevel: signals.hasSkippedHeadingLevel,
      skippedHeadingDetail: signals.skippedHeadingDetail,
      missingAltCount: signals.missingAltImages.length,
    });

    const updatedIso = ins.updatedAt ? new Date(ins.updatedAt).toISOString() : null;
    const publishedIso = ins.publishedAt ? new Date(ins.publishedAt).toISOString() : null;
    const authorHasLinkedin = Boolean(ins.author?.linkedinUrl?.trim());

    const { issues: aeoIssues, schemaValidation } = runAeoAndSchemaChecks({
      contentType: 'insight',
      path: itemPath,
      title: ins.title,
      seoDescription,
      imageUrl: ogImageUrl || coverImageUrl,
      publishedAt: publishedIso,
      updatedAt: updatedIso,
      authorName: ins.author?.name || null,
      authorSlug: ins.author?.slug || null,
      authorHasLinkedin,
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      openingParagraph: signals.openingParagraph,
      wordCount: signals.wordCount,
    });

    const { issues: geoIssues, isStale } = runGeoEeatChecks({
      contentType: 'insight',
      path: itemPath,
      updatedAt: updatedIso,
      authorId: ins.authorId || null,
      authorName: ins.author?.name || null,
      authorHasLinkedin,
      numberCount: signals.numberCount,
      frameworksFound: signals.frameworksFound,
      wordCount: signals.wordCount,
    });

    const itemId = `insight:${ins.id}`;
    const unknownInternal = registerLinks(
      itemId,
      ins.title,
      itemPath,
      signals.internalLinks,
      signals.externalLinks,
      signals.mediaUrls,
    );

    pendingItems.push({
      id: itemId,
      rawId: ins.id,
      contentType: 'insight',
      slug: ins.slug,
      title: ins.title,
      path: itemPath,
      studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
      liveUrl: `${SITE_BASE}${itemPath}/`,
      updatedAt: updatedIso ? updatedIso.slice(0, 10) : null,
      publishedAt: publishedIso ? publishedIso.slice(0, 10) : null,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex,
      categories: catNames,
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      missingAltImages: signals.missingAltImages,
      contentExcerpt: signals.plainText.slice(0, 1200),
      incomingLinksCount: 0,
      outgoingInternalLinks: signals.internalLinks.map(normalizeRoutePath),
      outgoingExternalLinks: signals.externalLinks,
      suggestedLinkSources: [],
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      schemaValidation,
      authorId: ins.authorId || null,
      authorName: ins.author?.name || null,
      authorSlug: ins.author?.slug || null,
      authorHasLinkedin,
      citabilitySignals: {
        numberCount: signals.numberCount,
        frameworksFound: signals.frameworksFound,
        isStale,
      },
      aiCrawlCount30d: geoTelemetryLookup.crawlsByPath.get(itemPath) || 0,
      aiReferralCount30d: geoTelemetryLookup.referralsByPath.get(itemPath) || 0,
      issues: [...seoIssues, ...aeoIssues, ...geoIssues],
      _unknownInternalLinks: unknownInternal,
      _mediaUrls: signals.mediaUrls,
      _keywords: tokenizeKeywords(`${ins.title} ${catNames.join(' ')} ${signals.frameworksFound.join(' ')}`),
    });
  }

  // ── 2. Published Case Studies ────────────────────────────────────────────
  for (const imp of allImpacts) {
    if (imp.status !== 'PUBLISHED') continue;
    const itemPath = normalizeRoutePath(`/impact/${imp.slug}`);
    coveredPagePaths.add(itemPath);
    const linkedPage = pageByNormalizedSlug.get(itemPath);

    const seoTitle = (linkedPage?.seoTitle || imp.seoTitle || '').trim();
    const seoDescription = (linkedPage?.seoDescription || imp.seoDescription || '').trim();
    const canonicalUrl = (linkedPage?.canonicalUrl || imp.canonicalUrl || '').trim();
    const ogImageUrl = (linkedPage?.ogImageUrl || imp.ogImageUrl || '').trim();
    const coverImageUrl = (imp.coverImageUrl || imp.coverImage?.url || '').trim();
    const noIndex = Boolean(linkedPage?.noIndex || imp.noIndex);
    const aeoSummary = (imp.aeoSummary || linkedPage?.aeoSummary || '').trim();
    const aeoFaqs = normalizeFaqs(imp.aeoFaqs?.length ? imp.aeoFaqs : linkedPage?.aeoFaqs);
    const schemaOverrides = ((imp.schemaOverrides || linkedPage?.schemaOverrides) as SchemaOverrides | null) ?? null;

    const local = (localImpacts as any[]).find((l) => l.slug === imp.slug);
    const metricsCategories =
      imp.keyMetrics && typeof imp.keyMetrics === 'object' && !Array.isArray(imp.keyMetrics)
        ? (imp.keyMetrics as any).categories
        : null;
    const catNames: string[] =
      Array.isArray(metricsCategories) && metricsCategories.length > 0
        ? metricsCategories
        : (local?.categories || [imp.service?.title, imp.sector?.name, imp.theme?.name].filter(Boolean));

    const signals = parseContentSignals({
      title: imp.title,
      htmlSources: [imp.contentHtml],
      blockSources: [linkedPage?.publishedBlocks || linkedPage?.draftBlocks],
      extraPlainText: [imp.summary, imp.challenge, imp.solution, imp.outcome, aeoSummary],
      extraMediaUrls: [ogImageUrl, coverImageUrl],
      implicitH1: true,
    });

    const seoIssues = runOnPageSeoChecks({
      contentType: 'case-study',
      path: itemPath,
      title: imp.title,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex,
      categories: catNames,
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      hasSkippedHeadingLevel: signals.hasSkippedHeadingLevel,
      skippedHeadingDetail: signals.skippedHeadingDetail,
      missingAltCount: signals.missingAltImages.length,
    });

    const updatedIso = imp.updatedAt ? new Date(imp.updatedAt).toISOString() : null;
    const publishedIso = imp.publishedAt ? new Date(imp.publishedAt).toISOString() : null;

    const { issues: aeoIssues, schemaValidation } = runAeoAndSchemaChecks({
      contentType: 'case-study',
      path: itemPath,
      title: imp.title,
      seoDescription,
      imageUrl: ogImageUrl || coverImageUrl,
      publishedAt: publishedIso,
      updatedAt: updatedIso,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      openingParagraph: signals.openingParagraph,
      wordCount: signals.wordCount,
    });

    const { issues: geoIssues, isStale } = runGeoEeatChecks({
      contentType: 'case-study',
      path: itemPath,
      updatedAt: updatedIso,
      authorId: null,
      authorName: 'Envint',
      authorHasLinkedin: true,
      numberCount: signals.numberCount,
      frameworksFound: signals.frameworksFound,
      wordCount: signals.wordCount,
    });

    const itemId = `impact:${imp.id}`;
    const unknownInternal = registerLinks(
      itemId,
      imp.title,
      itemPath,
      signals.internalLinks,
      signals.externalLinks,
      signals.mediaUrls,
    );

    pendingItems.push({
      id: itemId,
      rawId: imp.id,
      contentType: 'case-study',
      slug: imp.slug,
      title: imp.title,
      path: itemPath,
      studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
      liveUrl: `${SITE_BASE}${itemPath}/`,
      updatedAt: updatedIso ? updatedIso.slice(0, 10) : null,
      publishedAt: publishedIso ? publishedIso.slice(0, 10) : null,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex,
      categories: catNames,
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      missingAltImages: signals.missingAltImages,
      contentExcerpt: signals.plainText.slice(0, 1200),
      incomingLinksCount: 0,
      outgoingInternalLinks: signals.internalLinks.map(normalizeRoutePath),
      outgoingExternalLinks: signals.externalLinks,
      suggestedLinkSources: [],
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      schemaValidation,
      authorId: null,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      citabilitySignals: {
        numberCount: signals.numberCount,
        frameworksFound: signals.frameworksFound,
        isStale,
      },
      aiCrawlCount30d: geoTelemetryLookup.crawlsByPath.get(itemPath) || 0,
      aiReferralCount30d: geoTelemetryLookup.referralsByPath.get(itemPath) || 0,
      issues: [...seoIssues, ...aeoIssues, ...geoIssues],
      _unknownInternalLinks: unknownInternal,
      _mediaUrls: signals.mediaUrls,
      _keywords: tokenizeKeywords(`${imp.title} ${catNames.join(' ')} ${signals.frameworksFound.join(' ')}`),
    });
  }

  // ── 3. Standalone Published Pages ────────────────────────────────────────
  for (const p of allPages) {
    if (p.status !== 'PUBLISHED') continue;
    const itemPath = normalizeRoutePath(p.slug);
    if (coveredPagePaths.has(itemPath)) continue;

    const seoTitle = (p.seoTitle || '').trim();
    const seoDescription = (p.seoDescription || '').trim();
    const canonicalUrl = (p.canonicalUrl || '').trim();
    const ogImageUrl = (p.ogImageUrl || '').trim();
    const noIndex = Boolean(p.noIndex);
    const aeoSummary = (p.aeoSummary || '').trim();
    const aeoFaqs = normalizeFaqs(p.aeoFaqs);
    const schemaOverrides = (p.schemaOverrides as SchemaOverrides | null) ?? null;

    const signals = parseContentSignals({
      title: p.title,
      h1Heading: p.h1Heading,
      blockSources: [p.publishedBlocks || p.draftBlocks || p.contentBlocks],
      extraPlainText: [aeoSummary],
      extraMediaUrls: [ogImageUrl],
      implicitH1: false,
    });

    const seoIssues = runOnPageSeoChecks({
      contentType: 'page',
      path: itemPath,
      title: p.title,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl: ogImageUrl,
      noIndex,
      categories: [],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      hasSkippedHeadingLevel: signals.hasSkippedHeadingLevel,
      skippedHeadingDetail: signals.skippedHeadingDetail,
      missingAltCount: signals.missingAltImages.length,
    });

    const updatedIso = p.updatedAt ? new Date(p.updatedAt).toISOString() : null;
    const publishedIso = p.publishedAt ? new Date(p.publishedAt).toISOString() : null;

    const { issues: aeoIssues, schemaValidation } = runAeoAndSchemaChecks({
      contentType: 'page',
      path: itemPath,
      title: p.title,
      seoDescription,
      imageUrl: ogImageUrl,
      publishedAt: publishedIso,
      updatedAt: updatedIso,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      openingParagraph: signals.openingParagraph,
      wordCount: signals.wordCount,
    });

    const { issues: geoIssues, isStale } = runGeoEeatChecks({
      contentType: 'page',
      path: itemPath,
      updatedAt: updatedIso,
      authorId: null,
      authorName: 'Envint',
      authorHasLinkedin: true,
      numberCount: signals.numberCount,
      frameworksFound: signals.frameworksFound,
      wordCount: signals.wordCount,
    });

    const itemId = `page:${p.id}`;
    const unknownInternal = registerLinks(
      itemId,
      p.title,
      itemPath,
      signals.internalLinks,
      signals.externalLinks,
      signals.mediaUrls,
    );

    pendingItems.push({
      id: itemId,
      rawId: p.id,
      contentType: 'page',
      slug: p.slug,
      title: p.title,
      path: itemPath,
      studioHref: `/pages/editor?slug=${encodeURIComponent(itemPath)}`,
      liveUrl: `${SITE_BASE}${itemPath === '/' ? '/' : `${itemPath}/`}`,
      updatedAt: updatedIso ? updatedIso.slice(0, 10) : null,
      publishedAt: publishedIso ? publishedIso.slice(0, 10) : null,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl: ogImageUrl,
      noIndex,
      categories: [],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      missingAltImages: signals.missingAltImages,
      contentExcerpt: signals.plainText.slice(0, 1200),
      incomingLinksCount: 0,
      outgoingInternalLinks: signals.internalLinks.map(normalizeRoutePath),
      outgoingExternalLinks: signals.externalLinks,
      suggestedLinkSources: [],
      aeoSummary,
      aeoFaqs,
      schemaOverrides,
      schemaValidation,
      authorId: null,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      citabilitySignals: {
        numberCount: signals.numberCount,
        frameworksFound: signals.frameworksFound,
        isStale,
      },
      aiCrawlCount30d: geoTelemetryLookup.crawlsByPath.get(itemPath) || 0,
      aiReferralCount30d: geoTelemetryLookup.referralsByPath.get(itemPath) || 0,
      issues: [...seoIssues, ...aeoIssues, ...geoIssues],
      _unknownInternalLinks: unknownInternal,
      _mediaUrls: signals.mediaUrls,
      _keywords: tokenizeKeywords(`${p.title} ${signals.frameworksFound.join(' ')}`),
    });
  }

  // ── 4. Services (Previously skipped!) ────────────────────────────────────
  for (const svc of allServices) {
    const itemPath = normalizeRoutePath(`/service/${svc.slug}`);
    const seoTitle = (svc.seoTitle || '').trim();
    const seoDescription = (svc.seoDescription || '').trim();
    const canonicalUrl = (svc.canonicalUrl || '').trim();
    const ogImageUrl = (svc.ogImageUrl || '').trim();
    const coverImageUrl = (svc.heroImage?.url || '').trim();

    const signals = parseContentSignals({
      title: svc.title,
      htmlSources: [svc.fullDescription],
      extraPlainText: [svc.tagline, svc.summary],
      extraMediaUrls: [ogImageUrl, coverImageUrl],
      implicitH1: true,
    });

    const seoIssues = runOnPageSeoChecks({
      contentType: 'service',
      path: itemPath,
      title: svc.title,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex: false,
      categories: ['Service'],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      hasSkippedHeadingLevel: signals.hasSkippedHeadingLevel,
      skippedHeadingDetail: signals.skippedHeadingDetail,
      missingAltCount: signals.missingAltImages.length,
    });

    const updatedIso = svc.updatedAt ? new Date(svc.updatedAt).toISOString() : null;
    const { issues: aeoIssues, schemaValidation } = runAeoAndSchemaChecks({
      contentType: 'service',
      path: itemPath,
      title: svc.title,
      seoDescription,
      imageUrl: ogImageUrl || coverImageUrl,
      publishedAt: updatedIso,
      updatedAt: updatedIso,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      aeoSummary: svc.summary || '',
      aeoFaqs: [],
      schemaOverrides: null,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      openingParagraph: signals.openingParagraph,
      wordCount: signals.wordCount,
    });

    const { issues: geoIssues, isStale } = runGeoEeatChecks({
      contentType: 'service',
      path: itemPath,
      updatedAt: updatedIso,
      authorId: null,
      authorName: 'Envint',
      authorHasLinkedin: true,
      numberCount: signals.numberCount,
      frameworksFound: signals.frameworksFound,
      wordCount: signals.wordCount,
    });

    const itemId = `service:${svc.id}`;
    const unknownInternal = registerLinks(
      itemId,
      svc.title,
      itemPath,
      signals.internalLinks,
      signals.externalLinks,
      signals.mediaUrls,
    );

    pendingItems.push({
      id: itemId,
      rawId: svc.id,
      contentType: 'service',
      slug: svc.slug,
      title: svc.title,
      path: itemPath,
      studioHref: '/services',
      liveUrl: `${SITE_BASE}${itemPath}/`,
      updatedAt: updatedIso ? updatedIso.slice(0, 10) : null,
      publishedAt: null,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      coverImageUrl,
      noIndex: false,
      categories: ['Service'],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      questionHeadingCount: signals.questionHeadingCount,
      listOrTableCount: signals.listOrTableCount,
      missingAltImages: signals.missingAltImages,
      contentExcerpt: signals.plainText.slice(0, 1200),
      incomingLinksCount: 0,
      outgoingInternalLinks: signals.internalLinks.map(normalizeRoutePath),
      outgoingExternalLinks: signals.externalLinks,
      suggestedLinkSources: [],
      aeoSummary: svc.summary || '',
      aeoFaqs: [],
      schemaOverrides: null,
      schemaValidation,
      authorId: null,
      authorName: 'Envint',
      authorSlug: null,
      authorHasLinkedin: true,
      citabilitySignals: {
        numberCount: signals.numberCount,
        frameworksFound: signals.frameworksFound,
        isStale,
      },
      aiCrawlCount30d: geoTelemetryLookup.crawlsByPath.get(itemPath) || 0,
      aiReferralCount30d: geoTelemetryLookup.referralsByPath.get(itemPath) || 0,
      issues: [...seoIssues, ...aeoIssues, ...geoIssues],
      _unknownInternalLinks: unknownInternal,
      _mediaUrls: signals.mediaUrls,
      _keywords: tokenizeKeywords(`${svc.title} ${svc.summary || ''}`),
    });
  }

  // ── 5. Published Team Members (Previously skipped!) ──────────────────────
  for (const tm of allTeam) {
    if (tm.status !== 'PUBLISHED') continue;
    const itemPath = normalizeRoutePath(`/member/${tm.slug}`);
    const seoTitle = (tm.seoTitle || '').trim();
    const seoDescription = (tm.seoDescription || '').trim();
    const avatarUrl = (tm.avatarUrl || tm.avatar?.url || '').trim();
    const hasLinkedin = Boolean(tm.linkedinUrl?.trim());

    const signals = parseContentSignals({
      title: tm.name,
      htmlSources: [tm.bio],
      extraPlainText: [tm.shortBio, tm.roleTitle],
      extraMediaUrls: [avatarUrl],
      implicitH1: true,
    });

    const seoIssues = runOnPageSeoChecks({
      contentType: 'team-member',
      path: itemPath,
      title: tm.name,
      seoTitle,
      seoDescription,
      canonicalUrl: '',
      ogImageUrl: avatarUrl,
      coverImageUrl: avatarUrl,
      noIndex: false,
      categories: [tm.roleTitle || 'Team'],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      hasSkippedHeadingLevel: false,
      missingAltCount: signals.missingAltImages.length,
    });

    const updatedIso = tm.updatedAt ? new Date(tm.updatedAt).toISOString() : null;
    const { issues: aeoIssues, schemaValidation } = runAeoAndSchemaChecks({
      contentType: 'team-member',
      path: itemPath,
      title: tm.name,
      seoDescription: seoDescription || tm.shortBio || '',
      imageUrl: avatarUrl,
      publishedAt: updatedIso,
      updatedAt: updatedIso,
      authorName: tm.name,
      authorSlug: tm.slug,
      authorHasLinkedin: hasLinkedin,
      roleTitle: tm.roleTitle,
      aeoSummary: tm.shortBio || '',
      aeoFaqs: [],
      schemaOverrides: null,
      questionHeadingCount: 0,
      listOrTableCount: 0,
      openingParagraph: signals.openingParagraph,
      wordCount: signals.wordCount,
    });

    const { issues: geoIssues, isStale } = runGeoEeatChecks({
      contentType: 'team-member',
      path: itemPath,
      updatedAt: updatedIso,
      authorId: tm.id,
      authorName: tm.name,
      authorHasLinkedin: hasLinkedin,
      bioLength: signals.plainText.length,
      roleTitle: tm.roleTitle,
      avatarUrl,
      numberCount: signals.numberCount,
      frameworksFound: signals.frameworksFound,
      wordCount: signals.wordCount,
    });

    const itemId = `team:${tm.id}`;
    const unknownInternal = registerLinks(
      itemId,
      tm.name,
      itemPath,
      signals.internalLinks,
      signals.externalLinks,
      signals.mediaUrls,
    );

    pendingItems.push({
      id: itemId,
      rawId: tm.id,
      contentType: 'team-member',
      slug: tm.slug,
      title: tm.name,
      path: itemPath,
      studioHref: '/team',
      liveUrl: `${SITE_BASE}${itemPath}/`,
      updatedAt: updatedIso ? updatedIso.slice(0, 10) : null,
      publishedAt: null,
      seoTitle,
      seoDescription,
      canonicalUrl: '',
      ogImageUrl: avatarUrl,
      coverImageUrl: avatarUrl,
      noIndex: false,
      categories: [tm.roleTitle || 'Team'],
      wordCount: signals.wordCount,
      h1Count: signals.h1Count,
      questionHeadingCount: 0,
      listOrTableCount: 0,
      missingAltImages: signals.missingAltImages,
      contentExcerpt: signals.plainText.slice(0, 1000),
      incomingLinksCount: 0,
      outgoingInternalLinks: signals.internalLinks.map(normalizeRoutePath),
      outgoingExternalLinks: signals.externalLinks,
      suggestedLinkSources: [],
      aeoSummary: tm.shortBio || '',
      aeoFaqs: [],
      schemaOverrides: null,
      schemaValidation,
      authorId: tm.id,
      authorName: tm.name,
      authorSlug: tm.slug,
      authorHasLinkedin: hasLinkedin,
      citabilitySignals: {
        numberCount: signals.numberCount,
        frameworksFound: signals.frameworksFound,
        isStale,
      },
      aiCrawlCount30d: geoTelemetryLookup.crawlsByPath.get(itemPath) || 0,
      aiReferralCount30d: geoTelemetryLookup.referralsByPath.get(itemPath) || 0,
      issues: [...seoIssues, ...aeoIssues, ...geoIssues],
      _unknownInternalLinks: unknownInternal,
      _mediaUrls: signals.mediaUrls,
      _keywords: tokenizeKeywords(`${tm.name} ${tm.roleTitle || ''}`),
    });
  }

  // ── 6. Live Probing (Unlimited Internal + SSRF-safe External + Media + Technical Endpoints) ──
  const [probedInternal, probedExternal, probedMedia, sitemapValidation, llmsTxt, llmsFullTxt, robotsTxt] =
    await Promise.all([
      allUnknownInternalPaths.size > 0
        ? verifyInternalPaths(allUnknownInternalPaths, redirectLookup)
        : Promise.resolve(new Map()),
      allExternalUrls.size > 0 ? verifyExternalUrls(allExternalUrls) : Promise.resolve(new Map()),
      allMediaUrls.size > 0 ? verifyMediaUrls(allMediaUrls) : Promise.resolve(new Map()),
      validateLiveSitemap({ noIndexPaths, draftOrArchivedPaths, redirectLookup }),
      checkPublicEndpoint('/llms.txt', true),
      checkPublicEndpoint('/llms-full.txt', true),
      checkPublicEndpoint('/robots.txt', false),
    ]);

  // ── 7. Attach Probed Link/Media Issues + Link Graph / Orphan Detection ──
  const finalItems: AuditedContentItem[] = pendingItems.map(
    ({ _unknownInternalLinks, _mediaUrls, _keywords, ...item }) => {
      const linkIssues: AuditIssue[] = [];

      for (const uPath of _unknownInternalLinks) {
        const probe = probedInternal.get(uPath);
        if (probe?.kind === 'ok') continue;
        if (probe?.kind === 'redirect') {
          linkIssues.push({
            code: 'redirected_link',
            severity: 'warning',
            category: 'links',
            message: probe.redirectTo
              ? `${probe.status || 301} Redirect: ${uPath} → ${probe.redirectTo}`
              : `${probe.status || 301} Redirected link: ${uPath}`,
            detail: probe.redirectTo || uPath,
            targetUrl: uPath,
            suggestedUrl: probe.redirectTo || undefined,
          });
        } else {
          linkIssues.push({
            code: 'broken_link',
            severity: 'error',
            category: 'links',
            message: `Broken internal link (${probe?.status || '404'}): ${uPath}`,
            detail: uPath,
            targetUrl: uPath,
          });
        }
      }

      for (const extUrl of item.outgoingExternalLinks) {
        const probe = probedExternal.get(extUrl);
        if (!probe || probe.kind === 'ok') continue;
        if (probe.kind === 'broken') {
          linkIssues.push({
            code: 'broken_external_link',
            severity: 'error',
            category: 'links',
            message: `Broken external link (${probe.status || 'ERR'}): ${extUrl}`,
            detail: extUrl,
            targetUrl: extUrl,
          });
        } else if (probe.kind === 'blocked' || probe.kind === 'timeout') {
          linkIssues.push({
            code: 'external_link_blocked',
            severity: 'info',
            category: 'links',
            message: `External link ${probe.kind === 'timeout' ? 'timed out' : `returned ${probe.status || 403} (bot check)`}: ${extUrl}`,
            detail: extUrl,
            targetUrl: extUrl,
          });
        }
      }

      for (const mUrl of _mediaUrls) {
        const probe = probedMedia.get(mUrl);
        if (probe?.kind === 'broken') {
          linkIssues.push({
            code: 'broken_media_url',
            severity: 'error',
            category: 'links',
            message: `Broken media/asset URL (${probe.status || '404'}): ${mUrl}`,
            detail: mUrl,
            targetUrl: mUrl,
          });
        }
      }

      const incomingSet = incomingLinksMap.get(item.path);
      const incomingCount = incomingSet ? incomingSet.size : 0;

      // Orphan page detection (for pages, insights, case studies not exempt)
      let suggestedLinkSources: Array<{ path: string; title: string }> = [];
      if (
        incomingCount === 0 &&
        !ORPHAN_EXEMPT_PATHS.has(item.path) &&
        item.contentType !== 'team-member' &&
        !item.noIndex
      ) {
        linkIssues.push({
          code: 'orphan_page',
          severity: 'warning',
          category: 'links',
          message: 'Orphan page: 0 incoming internal links from published pages or nav',
        });

        // Suggest top 3 related high-overlap source pages
        const scored: Array<{ path: string; title: string; overlap: number }> = [];
        for (const candidate of pendingItems) {
          if (candidate.path === item.path || candidate.contentType === 'team-member') continue;
          let overlap = 0;
          for (const kw of _keywords) {
            if (candidate._keywords.has(kw)) overlap += 1;
          }
          if (overlap > 0) {
            scored.push({ path: candidate.path, title: candidate.title, overlap });
          }
        }
        scored.sort((a, b) => b.overlap - a.overlap);
        suggestedLinkSources = scored.slice(0, 3).map((s) => ({ path: s.path, title: s.title }));
      }

      return {
        ...item,
        incomingLinksCount: incomingCount,
        suggestedLinkSources,
        issues: [...linkIssues, ...item.issues],
      };
    },
  );

  // ── 8. Cross-Site Duplicate Metadata & AI Telemetry Correlation ──────────
  attachDuplicateMetaIssues(finalItems);
  correlateAiTelemetry(finalItems, geoTelemetryLookup.summary);

  // Build external link summary table
  const externalLinks: ExternalLinkAuditRow[] = Array.from(externalUsageMap.entries())
    .map(([url, usedOn]) => {
      const probe = probedExternal.get(url);
      let domain = url;
      try {
        domain = new URL(url).hostname;
      } catch {
        // ignore
      }
      const status: ExternalLinkAuditRow['status'] =
        probe?.kind === 'broken'
          ? 'broken'
          : probe?.kind === 'blocked'
            ? 'blocked'
            : probe?.kind === 'timeout'
              ? 'timeout'
              : 'ok';
      return { url, domain, status, httpStatus: probe?.status, usedOn };
    })
    .sort((a, b) => {
      const rank = (s: ExternalLinkAuditRow['status']) =>
        s === 'broken' ? 0 : s === 'timeout' ? 1 : s === 'blocked' ? 2 : 3;
      return rank(a.status) - rank(b.status) || b.usedOn.length - a.usedOn.length;
    });

  // Media assets hygiene audit
  const mediaAudit = auditMediaAssets(allMedia);

  // Sort items: most severe & AI-crawled-with-issues first
  const severityRank = (item: AuditedContentItem) => {
    if (item.issues.some((i) => i.severity === 'error')) return 0;
    if (item.issues.some((i) => i.severity === 'warning')) return 1;
    if (item.issues.length > 0) return 2;
    return 3;
  };
  finalItems.sort(
    (a, b) =>
      severityRank(a) - severityRank(b) ||
      b.aiCrawlCount30d - a.aiCrawlCount30d ||
      b.issues.length - a.issues.length,
  );

  // Compute pillar scores
  const open404Count = open404Rows.length;
  const scores = computeAuditScores({
    items: finalItems,
    mediaAudit,
    sitemapValidation,
    endpoints: { llmsTxt, llmsFullTxt, robotsTxt },
    open404Count,
  });

  // Aggregate summary counts
  const totalChecked = finalItems.length;
  const healthyCount = finalItems.filter((i) => i.issues.length === 0).length;
  const itemsWithIssues = totalChecked - healthyCount;

  let brokenLinksCount = 0;
  let redirectedLinksCount = 0;
  let externalBrokenCount = 0;
  let brokenMediaCount = 0;
  let orphanPagesCount = 0;
  let missingSeoCount = 0;
  let duplicateMetaCount = 0;
  let missingAltCount = 0;
  let missingAeoCount = 0;
  let schemaErrorCount = 0;
  let missingAuthorCount = 0;
  let staleContentCount = 0;

  for (const item of finalItems) {
    for (const iss of item.issues) {
      if (iss.code === 'broken_link') brokenLinksCount += 1;
      else if (iss.code === 'redirected_link') redirectedLinksCount += 1;
      else if (iss.code === 'broken_external_link') externalBrokenCount += 1;
      else if (iss.code === 'broken_media_url') brokenMediaCount += 1;
      else if (iss.code === 'orphan_page') orphanPagesCount += 1;
      else if (iss.code === 'duplicate_seo_title' || iss.code === 'duplicate_seo_description') duplicateMetaCount += 1;
      else if (iss.code === 'missing_image_alt') missingAltCount += 1;
      else if (iss.code === 'missing_aeo_summary' || iss.code === 'missing_faqs') missingAeoCount += 1;
      else if (iss.code === 'schema_missing_field') schemaErrorCount += 1;
      else if (iss.code === 'missing_author') missingAuthorCount += 1;
      else if (iss.code === 'stale_content') staleContentCount += 1;
      if (iss.category === 'seo') missingSeoCount += 1;
    }
  }

  const oversizedMediaCount = mediaAudit.filter((m) => m.fileSizeBytes > 300 * 1024).length;
  const durationMs = Date.now() - startedAt;

  const report: AuditReport = {
    summary: {
      totalChecked,
      healthyCount,
      itemsWithIssues,
      healthScorePct: scores.overall,
      scores,
      brokenLinksCount,
      redirectedLinksCount,
      externalBrokenCount,
      brokenMediaCount,
      orphanPagesCount,
      missingSeoCount,
      duplicateMetaCount,
      missingAltCount,
      missingAeoCount,
      schemaErrorCount,
      missingAuthorCount,
      staleContentCount,
      oversizedMediaCount,
      open404Count,
      activeRedirectsCount: activeDbRedirects.length,
      durationMs,
      auditedAt: new Date().toISOString(),
    },
    items: finalItems,
    externalLinks,
    mediaAudit,
    geoTelemetry: geoTelemetryLookup.summary,
    sitemapValidation,
    endpoints: { llmsTxt, llmsFullTxt, robotsTxt },
  };

  // Persist snapshot to `audit_runs` + prune full reportJson on older runs (>30)
  try {
    const [inserted] = await db
      .insert(auditRuns)
      .values({
        triggerType: options?.triggerType || 'manual',
        triggeredByClerkId: options?.triggeredByClerkId || null,
        status: 'COMPLETED',
        overallScore: scores.overall,
        seoScore: scores.seo,
        linksScore: scores.links,
        aeoScore: scores.aeo,
        geoScore: scores.geo,
        technicalScore: scores.technical,
        summaryJson: report.summary,
        reportJson: report,
        durationMs,
      })
      .returning({ id: auditRuns.id });

    if (inserted?.id) {
      report.runId = inserted.id;
    }

    // Prune heavy reportJson from runs older than the latest 30 while keeping trend scores intact
    const allRuns = await db
      .select({ id: auditRuns.id })
      .from(auditRuns)
      .orderBy(desc(auditRuns.createdAt))
      .offset(30);

    if (allRuns.length > 0) {
      await db
        .update(auditRuns)
        .set({ reportJson: { pruned: true } })
        .where(inArray(auditRuns.id, allRuns.map((r) => r.id)));
    }
  } catch (persistErr) {
    console.warn('[audit] failed to persist audit_runs snapshot:', persistErr);
  }

  return report;
}

export async function runContentHealthAudit(): Promise<{
  success: boolean;
  report?: AuditReport;
  history?: AuditHistoryPoint[];
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const userInfo = await getCurrentUserInfo();
    const report = await executeFullSiteAudit({
      triggerType: 'manual',
      triggeredByClerkId: userInfo?.clerkId || null,
    });
    const history = await fetchAuditHistoryPoints();
    return { success: true, report, history };
  } catch (err: any) {
    console.error('[audit] runContentHealthAudit failed:', err);
    return { success: false, error: err?.message || 'Failed to run content health audit.' };
  }
}

async function fetchAuditHistoryPoints(): Promise<AuditHistoryPoint[]> {
  try {
    const rows = await db
      .select({
        id: auditRuns.id,
        triggerType: auditRuns.triggerType,
        overallScore: auditRuns.overallScore,
        seoScore: auditRuns.seoScore,
        linksScore: auditRuns.linksScore,
        aeoScore: auditRuns.aeoScore,
        geoScore: auditRuns.geoScore,
        technicalScore: auditRuns.technicalScore,
        summaryJson: auditRuns.summaryJson,
        durationMs: auditRuns.durationMs,
        createdAt: auditRuns.createdAt,
      })
      .from(auditRuns)
      .orderBy(desc(auditRuns.createdAt))
      .limit(30);

    return rows.map((r) => {
      const s = (r.summaryJson || {}) as any;
      return {
        id: r.id,
        triggerType: r.triggerType,
        overallScore: r.overallScore,
        seoScore: r.seoScore,
        linksScore: r.linksScore,
        aeoScore: r.aeoScore,
        geoScore: r.geoScore,
        technicalScore: r.technicalScore,
        totalChecked: Number(s.totalChecked || 0),
        itemsWithIssues: Number(s.itemsWithIssues || 0),
        brokenLinksCount: Number(s.brokenLinksCount || 0),
        durationMs: r.durationMs ?? null,
        createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Loads the latest persisted `audit_runs` snapshot + trend history + reference catalogs
 * so `/audit` opens instantly without consuming Neon compute or running HTTP probes on page load.
 */
export async function loadInitialAuditWorkspace(): Promise<{
  success: boolean;
  report: AuditReport | null;
  history: AuditHistoryPoint[];
  catalog: AuditReferenceCatalog;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);

    const [latestRows, history, cats, secs, thms, svcs, members] = await Promise.all([
      db
        .select({ id: auditRuns.id, reportJson: auditRuns.reportJson })
        .from(auditRuns)
        .orderBy(desc(auditRuns.createdAt))
        .limit(1)
        .catch(() => []),
      fetchAuditHistoryPoints(),
      db.select({ id: categoriesTable.id, name: categoriesTable.name, slug: categoriesTable.slug }).from(categoriesTable).catch(() => []),
      db.select({ id: sectors.id, name: sectors.name, slug: sectors.slug }).from(sectors).catch(() => []),
      db.select({ id: themes.id, name: themes.name, slug: themes.slug }).from(themes).catch(() => []),
      db.select({ id: services.id, title: services.title, slug: services.slug }).from(services).catch(() => []),
      db
        .select({
          id: teamMembers.id,
          name: teamMembers.name,
          slug: teamMembers.slug,
          roleTitle: teamMembers.roleTitle,
          linkedinUrl: teamMembers.linkedinUrl,
          shortBio: teamMembers.shortBio,
        })
        .from(teamMembers)
        .catch(() => []),
    ]);

    let report: AuditReport | null = null;
    const latest = latestRows[0];
    if (latest?.reportJson && typeof latest.reportJson === 'object' && !(latest.reportJson as any).pruned) {
      report = { ...(latest.reportJson as AuditReport), runId: latest.id };
    }

    return {
      success: true,
      report,
      history,
      catalog: {
        categories: cats,
        sectors: secs,
        themes: thms,
        services: svcs,
        teamMembers: members,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      report: null,
      history: [],
      catalog: { categories: [], sectors: [], themes: [], services: [], teamMembers: [] },
      error: err?.message || 'Failed to load audit workspace.',
    };
  }
}

/**
 * Inline Quick-Fix Save & Revalidate Live from Tab 1 Drawer.
 */
export async function saveInlineSeoFix(input: {
  contentType: AuditContentType;
  rawId: string;
  path: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  noIndex?: boolean;
  categoryIds?: string[];
  altUpdates?: Array<{ src: string; alt: string }>;
}): Promise<{ success: boolean; revalidated: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    const seoTitle = input.seoTitle.trim().slice(0, 255) || null;
    const seoDescription = input.seoDescription.trim() || null;
    const canonicalUrl = (input.canonicalUrl || '').trim().slice(0, 500) || null;
    const ogImageUrl = (input.ogImageUrl || '').trim().slice(0, 500) || null;
    const noIndex = Boolean(input.noIndex);
    const now = new Date();
    const tagsToRevalidate: string[] = ['global:sitemap'];
    const pathsToRevalidate: string[] = [input.path === '/' ? '/' : `${input.path}/`, '/sitemap.xml'];

    if (input.contentType === 'page') {
      const existing = await db.query.pages.findFirst({ where: eq(pages.id, input.rawId) });
      let publishedBlocks = existing?.publishedBlocks;
      let draftBlocks = existing?.draftBlocks;
      let contentBlocks = existing?.contentBlocks;

      if (input.altUpdates?.length) {
        for (const u of input.altUpdates) {
          if (!u.alt.trim()) continue;
          if (publishedBlocks) publishedBlocks = updateImageAltInBlocks(publishedBlocks, u.src, u.alt).blocks;
          if (draftBlocks) draftBlocks = updateImageAltInBlocks(draftBlocks, u.src, u.alt).blocks;
          if (contentBlocks) contentBlocks = updateImageAltInBlocks(contentBlocks, u.src, u.alt).blocks;
        }
      }

      await db
        .update(pages)
        .set({
          seoTitle,
          seoDescription,
          canonicalUrl,
          ogImageUrl,
          noIndex,
          ...(input.altUpdates?.length ? { publishedBlocks, draftBlocks, contentBlocks } : {}),
          updatedAt: now,
        })
        .where(eq(pages.id, input.rawId));
      tagsToRevalidate.push(`page:${input.path}`);
    } else if (input.contentType === 'insight') {
      const existing = await db.query.insights.findFirst({ where: eq(insights.id, input.rawId) });
      let contentHtml = existing?.contentHtml || '';
      if (input.altUpdates?.length && contentHtml) {
        for (const u of input.altUpdates) {
          if (!u.alt.trim()) continue;
          contentHtml = updateImageAltInHtml(contentHtml, u.src, u.alt).html;
        }
      }

      await db
        .update(insights)
        .set({
          seoTitle,
          seoDescription,
          canonicalUrl,
          ogImageUrl,
          ...(ogImageUrl && !existing?.coverImageUrl ? { coverImageUrl: ogImageUrl } : {}),
          noIndex,
          ...(input.altUpdates?.length ? { contentHtml } : {}),
          updatedAt: now,
        })
        .where(eq(insights.id, input.rawId));

      // Keep companion page row synced if one exists
      await db
        .update(pages)
        .set({ seoTitle, seoDescription, canonicalUrl, ogImageUrl, noIndex, updatedAt: now })
        .where(eq(pages.slug, input.path))
        .catch(() => {});

      if (Array.isArray(input.categoryIds)) {
        await db.delete(insightCategories).where(eq(insightCategories.insightId, input.rawId));
        if (input.categoryIds.length > 0) {
          await db
            .insert(insightCategories)
            .values(input.categoryIds.map((categoryId) => ({ insightId: input.rawId, categoryId })))
            .onConflictDoNothing();
        }
      }

      tagsToRevalidate.push(`insight:${input.slug}`, 'insights:list', `page:${input.path}`);
    } else if (input.contentType === 'case-study') {
      const existing = await db.query.impactCaseStudies.findFirst({
        where: eq(impactCaseStudies.id, input.rawId),
      });
      let contentHtml = existing?.contentHtml || '';
      if (input.altUpdates?.length && contentHtml) {
        for (const u of input.altUpdates) {
          if (!u.alt.trim()) continue;
          contentHtml = updateImageAltInHtml(contentHtml, u.src, u.alt).html;
        }
      }

      await db
        .update(impactCaseStudies)
        .set({
          seoTitle,
          seoDescription,
          canonicalUrl,
          ogImageUrl,
          ...(ogImageUrl && !existing?.coverImageUrl ? { coverImageUrl: ogImageUrl } : {}),
          noIndex,
          ...(input.altUpdates?.length ? { contentHtml } : {}),
          updatedAt: now,
        })
        .where(eq(impactCaseStudies.id, input.rawId));

      await db
        .update(pages)
        .set({ seoTitle, seoDescription, canonicalUrl, ogImageUrl, noIndex, updatedAt: now })
        .where(eq(pages.slug, input.path))
        .catch(() => {});

      tagsToRevalidate.push(`impact:${input.slug}`, 'impacts:list', `page:${input.path}`);
    } else if (input.contentType === 'service') {
      await db
        .update(services)
        .set({ seoTitle, seoDescription, canonicalUrl, ogImageUrl, updatedAt: now })
        .where(eq(services.id, input.rawId));
      tagsToRevalidate.push(`service:${input.slug}`, 'services:list');
    } else if (input.contentType === 'team-member') {
      await db
        .update(teamMembers)
        .set({
          seoTitle,
          seoDescription,
          ...(ogImageUrl ? { avatarUrl: ogImageUrl } : {}),
          updatedAt: now,
        })
        .where(eq(teamMembers.id, input.rawId));
      tagsToRevalidate.push(`team:${input.slug}`, 'team:list');
    }

    const rev = await dispatchRevalidation({ tags: tagsToRevalidate, paths: pathsToRevalidate });
    await maybeAutoPingIndexNow([input.path]);

    return { success: true, revalidated: rev.success };
  } catch (err: any) {
    return { success: false, revalidated: false, error: err?.message || 'Failed to save SEO update.' };
  }
}

/**
 * Bulk-applies approved AI SEO metadata fixes in a single batched revalidation.
 */
export async function applyBulkSeoFixes(
  fixes: Array<{
    contentType: AuditContentType;
    rawId: string;
    path: string;
    slug: string;
    seoTitle: string;
    seoDescription: string;
  }>,
): Promise<{ success: boolean; appliedCount: number; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!fixes.length) return { success: true, appliedCount: 0 };

    const now = new Date();
    const tags = new Set<string>(['global:sitemap']);
    const paths = new Set<string>(['/sitemap.xml']);
    let appliedCount = 0;

    for (const fix of fixes) {
      const seoTitle = fix.seoTitle.trim().slice(0, 255);
      const seoDescription = fix.seoDescription.trim();
      if (!seoTitle && !seoDescription) continue;

      if (fix.contentType === 'page') {
        await db.update(pages).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(pages.id, fix.rawId));
        tags.add(`page:${fix.path}`);
      } else if (fix.contentType === 'insight') {
        await db.update(insights).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(insights.id, fix.rawId));
        await db.update(pages).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(pages.slug, fix.path)).catch(() => {});
        tags.add(`insight:${fix.slug}`);
        tags.add('insights:list');
      } else if (fix.contentType === 'case-study') {
        await db
          .update(impactCaseStudies)
          .set({ seoTitle, seoDescription, updatedAt: now })
          .where(eq(impactCaseStudies.id, fix.rawId));
        await db.update(pages).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(pages.slug, fix.path)).catch(() => {});
        tags.add(`impact:${fix.slug}`);
        tags.add('impacts:list');
      } else if (fix.contentType === 'service') {
        await db.update(services).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(services.id, fix.rawId));
        tags.add('services:list');
      } else if (fix.contentType === 'team-member') {
        await db.update(teamMembers).set({ seoTitle, seoDescription, updatedAt: now }).where(eq(teamMembers.id, fix.rawId));
        tags.add('team:list');
      }

      paths.add(fix.path === '/' ? '/' : `${fix.path}/`);
      appliedCount += 1;
    }

    await dispatchRevalidation({ tags: Array.from(tags), paths: Array.from(paths).slice(0, 150) });
    await maybeAutoPingIndexNow(fixes.map((f) => f.path));

    return { success: true, appliedCount };
  } catch (err: any) {
    return { success: false, appliedCount: 0, error: err?.message || 'Bulk SEO update failed.' };
  }
}

/**
 * Bulk-updates alt texts on `media_assets` from Tab 5 (Technical & Media Hygiene).
 */
export async function saveMediaAssetAltTexts(
  updates: Array<{ id: string; altText: string; isDecorative?: boolean }>,
): Promise<{ success: boolean; updatedCount: number; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    let updatedCount = 0;
    const now = new Date();
    for (const u of updates) {
      if (!u.id) continue;
      await db
        .update(mediaAssets)
        .set({
          altText: u.altText.trim().slice(0, 300),
          ...(typeof u.isDecorative === 'boolean' ? { isDecorative: u.isDecorative } : {}),
          updatedAt: now,
        })
        .where(eq(mediaAssets.id, u.id));
      updatedCount += 1;
    }
    return { success: true, updatedCount };
  } catch (err: any) {
    return { success: false, updatedCount: 0, error: err?.message || 'Failed to update media alt texts.' };
  }
}
