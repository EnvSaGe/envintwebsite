import { MetadataRoute } from 'next';
import { unstable_cache } from 'next/cache';
import { getInsights } from '@/lib/data/insights';
import { getImpacts } from '@/lib/data/impacts';
import { getTeamMembers } from '@/lib/data/team';
import { db, pages, eq, and } from '@envint/db';
import archiveRoutes from '@/data/archive-routes.json';

/** Priority mapping based on slug patterns */
function slugPriority(slug: string): number {
  if (slug === '/') return 1.0;
  if (['/services', '/impact', '/connect', '/about'].includes(slug)) return 0.9;
  if (['/sustainability-integration', '/climate-action', '/responsible-investment'].some((s) => slug.startsWith(s))) return 0.8;
  if (['/envision', '/enviki'].some((s) => slug.startsWith(s))) return 0.8;
  return 0.7;
}

const getPublishedIndexablePages = unstable_cache(
  async () => {
    return db.query.pages.findMany({
      where: and(eq(pages.status, 'PUBLISHED'), eq(pages.noIndex, false)),
      columns: { slug: true, updatedAt: true, noIndex: true },
    });
  },
  ['sitemap-published-pages-v2'],
  { tags: ['global:sitemap', 'global:seo-config'], revalidate: 3600 },
);

const getNoIndexPageSlugs = unstable_cache(
  async () => {
    const rows = await db.query.pages.findMany({
      where: eq(pages.noIndex, true),
      columns: { slug: true },
    });
    return rows.map((r) => r.slug.replace(/\/+$/, '').toLowerCase() || '/');
  },
  ['sitemap-noindex-pages-v1'],
  { tags: ['global:sitemap', 'global:seo-config'], revalidate: 3600 },
);

function normalizeFullUrl(baseUrl: string, rawPath: string): string {
  const cleaned = rawPath.replace(/^\/+|\/+$/g, '');
  return cleaned ? `${baseUrl}/${cleaned}/` : `${baseUrl}/`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://envintglobal.com';
  const now = new Date();

  let noIndexSlugs = new Set<string>();
  try {
    noIndexSlugs = new Set(await getNoIndexPageSlugs());
  } catch {
    noIndexSlugs = new Set();
  }

  // ── 1. DB-driven CMS pages (excluding noIndex) ────────────────────────────
  let cmsPageEntries: MetadataRoute.Sitemap = [];
  try {
    const publishedPages = await getPublishedIndexablePages();
    cmsPageEntries = publishedPages
      .filter((p) => !p.noIndex)
      .map((p) => ({
        url: normalizeFullUrl(baseUrl, p.slug),
        lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
        changeFrequency: 'weekly' as const,
        priority: slugPriority(p.slug),
      }));
  } catch (err) {
    console.warn('[sitemap] DB page query failed, using fallback list:', err);
    cmsPageEntries = [
      { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
      { url: `${baseUrl}/about/`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
      { url: `${baseUrl}/services/`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
      { url: `${baseUrl}/impact/`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
      { url: `${baseUrl}/careers-at-envint/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/connect/`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
      { url: `${baseUrl}/sustainability-integration/`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
      { url: `${baseUrl}/climate-action/`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
      { url: `${baseUrl}/responsible-investment/`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
      { url: `${baseUrl}/envision/`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
      { url: `${baseUrl}/enviki/`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
      { url: `${baseUrl}/behind-the-buzz/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/glossary-zone/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/how-to-articles/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/esq/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/mapsense/`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
      { url: `${baseUrl}/connect-gbc2024/`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
      { url: `${baseUrl}/disclaimer/`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    ];
  }

  // Author pages
  const authorReviewPages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/author/fiona/`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/author/anand/`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];

  // ── 2. Content collections (filtering out noIndex records) ────────────────
  const [insights, impacts, members] = await Promise.all([
    getInsights(),
    getImpacts(),
    getTeamMembers(),
  ]);

  const insightEntries: MetadataRoute.Sitemap = insights
    .filter((i: any) => i && i.noIndex !== true && !noIndexSlugs.has(`/${String(i.slug).toLowerCase()}`))
    .map((i: any) => ({
      url: normalizeFullUrl(baseUrl, `/${i.slug}`),
      lastModified: i.updatedAt ? new Date(i.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.7,
    }));

  const impactEntries: MetadataRoute.Sitemap = impacts
    .filter((imp: any) => imp && imp.noIndex !== true && !noIndexSlugs.has(`/impact/${String(imp.slug).toLowerCase()}`))
    .map((imp: any) => ({
      url: normalizeFullUrl(baseUrl, `/impact/${imp.slug}`),
      lastModified: imp.updatedAt ? new Date(imp.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.7,
    }));

  const memberEntries: MetadataRoute.Sitemap = members
    .filter((m: any) => m && (m.hasStandaloneRoute === true || (m as any).slug !== 'anand-krishnamurthy'))
    .map((m: any) => ({
      url: normalizeFullUrl(baseUrl, `/member/${m.slug}`),
      lastModified: m.updatedAt ? new Date(m.updatedAt) : now,
      changeFrequency: 'yearly',
      priority: 0.5,
    }));

  // Taxonomy archives
  const taxonomyEntries: MetadataRoute.Sitemap = (archiveRoutes as { type: string; slug: string }[]).map((r) => ({
    url: normalizeFullUrl(baseUrl, `/${r.type}/${r.slug}`),
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  // ── 3. Deduplicate URLs across all sources (keeping highest priority / latest lastModified) ──
  const deduped = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const entry of [
    ...cmsPageEntries,
    ...authorReviewPages,
    ...insightEntries,
    ...impactEntries,
    ...memberEntries,
    ...taxonomyEntries,
  ]) {
    const key = entry.url.toLowerCase();
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, entry);
    } else {
      const existingTime = existing.lastModified ? new Date(existing.lastModified).getTime() : 0;
      const candidateTime = entry.lastModified ? new Date(entry.lastModified).getTime() : 0;
      deduped.set(key, {
        ...existing,
        lastModified: candidateTime > existingTime ? entry.lastModified : existing.lastModified,
        priority: Math.max(existing.priority ?? 0.5, entry.priority ?? 0.5),
      });
    }
  }

  return Array.from(deduped.values());
}
