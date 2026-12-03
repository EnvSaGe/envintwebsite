'use server';

/**
 * ============================================================================
 * INSIGHTS SERVER ACTIONS (`/insights`)
 * ============================================================================
 * 
 * PURPOSE:
 * Server-side functions for managing articles and knowledge hub posts.
 * 
 * DATABASE TABLES:
 * - `insights`: Primary table for article title, slug, content HTML, summary, cover image.
 * - `insight_categories` & `categories`: Many-to-many relationship for category taxonomy.
 * - `insight_tags` & `tags`: Many-to-many relationship for keyword tags.
 * 
 * CACHE REVALIDATION:
 * Calls `dispatchRevalidation()` with tags `insight:<slug>`, `insights:list`, and `global:all`
 * so changes reflect on the public website (`apps/web`) immediately.
 * ============================================================================
 */

import { db, insights, insightCategories, insightTags, categories, tags, pages, eq, and } from '@envint/db';
import { requireRole, getCurrentUserInfo } from '@/lib/clerk-rbac';
import { dispatchRevalidation } from '@/lib/revalidate-dispatcher';

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/^-+|-+$/g, '');
}

async function ensureCategory(name: string): Promise<string> {
  const slug = slugify(name);
  const existing = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  if (existing.length > 0) return existing[0].id;
  const [inserted] = await db.insert(categories).values({ slug, name }).returning({ id: categories.id });
  return inserted.id;
}

async function ensureTag(name: string): Promise<string> {
  const slug = slugify(name);
  const existing = await db.select({ id: tags.id }).from(tags).where(eq(tags.slug, slug)).limit(1);
  if (existing.length > 0) return existing[0].id;
  const [inserted] = await db.insert(tags).values({ slug, name }).returning({ id: tags.id });
  return inserted.id;
}

export async function fetchInsights() {
  await requireRole(['super_admin', 'editor']);

  const records = await db.query.insights.findMany({
    orderBy: (i, { desc }) => [desc(i.publishedAt)],
    with: { author: true, coverImage: true, categories: { with: { category: true } }, tags: { with: { tag: true } } },
  });

  return records.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    contentFormat: r.contentFormat,
    contentHtml: r.contentHtml,
    status: r.status,
    publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString().split('T')[0] : null,
    updatedAt: r.updatedAt ? new Date(r.updatedAt).toLocaleDateString() : 'Never',
    seoTitle: r.seoTitle,
    seoDescription: r.seoDescription,
    coverImageUrl: r.coverImageUrl || r.coverImage?.url || null,
    authorName: r.author?.name || null,
    readingTimeMinutes: r.readingTimeMinutes,
    categories: r.categories.map((c) => c.category.name),
    tags: r.tags.map((t) => t.tag.name),
    scheduledAt: r.scheduledAt ? new Date(r.scheduledAt).toISOString() : null,
  }));
}

export async function fetchInsightBySlug(slug: string) {
  await requireRole(['super_admin', 'editor']);

  const record = await db.query.insights.findFirst({
    where: eq(insights.slug, slug),
    with: { author: true, coverImage: true, categories: { with: { category: true } }, tags: { with: { tag: true } } },
  });

  if (!record) return null;

  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    excerpt: record.excerpt,
    contentFormat: record.contentFormat,
    contentHtml: record.contentHtml,
    status: record.status,
    publishedAt: record.publishedAt?.toISOString() || null,
    seoTitle: record.seoTitle,
    seoDescription: record.seoDescription,
    coverImageUrl: record.coverImageUrl || record.coverImage?.url || null,
    readingTimeMinutes: record.readingTimeMinutes,
    categories: record.categories.map((c) => c.category.name),
    tags: record.tags.map((t) => t.tag.name),
    scheduledAt: record.scheduledAt?.toISOString() || null,
  };
}

const INSIGHT_HUB_PATHS = [
  '/envision/',
  '/enviki/',
  '/behind-the-buzz/',
  '/how-to-articles/',
  '/glossary-zone/',
];

export async function saveInsightAction(article: {
  slug: string;
  title: string;
  excerpt?: string;
  contentHtml?: string;
  status?: 'DRAFT' | 'PUBLISHED';
  seoTitle?: string;
  seoDescription?: string;
  coverImageUrl?: string;
  categories?: string[];
  tags?: string[];
  scheduledAt?: string | null;
}) {
  await requireRole(['super_admin', 'editor']);

  const cleanSlug = article.slug?.trim().toLowerCase().replace(/[^a-z0-9-/]/g, '-').replace(/^\/+|\/+$/g, '') || '';
  if (!cleanSlug || !article.title?.trim()) {
    throw new Error('Insight slug and title are required.');
  }

  const status = article.status || 'PUBLISHED';
  const scheduledAt = article.scheduledAt ? new Date(article.scheduledAt) : null;

  const [upserted] = await db
    .insert(insights)
    .values({
      slug: cleanSlug,
      title: article.title.trim(),
      excerpt: article.excerpt || null,
      contentFormat: 'HTML',
      contentHtml: article.contentHtml || null,
      coverImageUrl: article.coverImageUrl || null,
      status,
      scheduledAt,
      seoTitle: article.seoTitle || article.title.trim(),
      seoDescription: article.seoDescription || article.excerpt || null,
      publishedAt: status === 'PUBLISHED' ? new Date() : null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: insights.slug,
      set: {
        title: article.title.trim(),
        excerpt: article.excerpt || null,
        contentHtml: article.contentHtml || null,
        coverImageUrl: article.coverImageUrl || null,
        status,
        scheduledAt,
        seoTitle: article.seoTitle || article.title.trim(),
        seoDescription: article.seoDescription || null,
        updatedAt: new Date(),
        ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
      },
    })
    .returning({ id: insights.id });

  const insightId = upserted.id;

  // Sync categories
  if (article.categories !== undefined) {
    await db.delete(insightCategories).where(eq(insightCategories.insightId, insightId));
    for (const catName of article.categories) {
      if (!catName.trim()) continue;
      const catId = await ensureCategory(catName.trim());
      await db.insert(insightCategories).values({ insightId, categoryId: catId }).onConflictDoNothing();
    }
  }

  // Sync tags
  if (article.tags !== undefined) {
    await db.delete(insightTags).where(eq(insightTags.insightId, insightId));
    for (const tagName of article.tags) {
      if (!tagName.trim()) continue;
      const tagId = await ensureTag(tagName.trim());
      await db.insert(insightTags).values({ insightId, tagId }).onConflictDoNothing();
    }
  }

  await dispatchRevalidation({
    tags: ['insights:list', `insight:${cleanSlug}`, `record:insight:${cleanSlug}`, 'archive:insight'],
    paths: [`/${cleanSlug}/`, ...INSIGHT_HUB_PATHS],
  });

  return { success: true, id: insightId };
}

export async function publishInsightAction(slug: string) {
  await requireRole(['super_admin', 'editor']);

  await db
    .update(insights)
    .set({ status: 'PUBLISHED', publishedAt: new Date(), updatedAt: new Date(), scheduledAt: null })
    .where(eq(insights.slug, slug));

  await dispatchRevalidation({
    tags: ['insights:list', `insight:${slug}`, `record:insight:${slug}`, 'archive:insight'],
    paths: [`/${slug}/`, ...INSIGHT_HUB_PATHS],
  });

  return { success: true };
}

export async function unpublishInsightAction(slug: string) {
  await requireRole(['super_admin', 'editor']);

  await db
    .update(insights)
    .set({ status: 'DRAFT', updatedAt: new Date(), scheduledAt: null })
    .where(eq(insights.slug, slug));

  await dispatchRevalidation({
    tags: ['insights:list', `insight:${slug}`, `record:insight:${slug}`, 'archive:insight'],
    paths: [`/${slug}/`, ...INSIGHT_HUB_PATHS],
  });

  return { success: true };
}

export async function deleteInsightAction(slug: string) {
  await requireRole(['super_admin', 'editor']);

  const record = await db.query.insights.findFirst({
    where: eq(insights.slug, slug),
    columns: { id: true },
  });

  if (!record) throw new Error(`Insight not found: ${slug}`);

  await db.delete(insights).where(eq(insights.id, record.id));

  await dispatchRevalidation({
    tags: ['insights:list', `insight:${slug}`, `record:insight:${slug}`, 'archive:insight'],
    paths: [`/${slug}/`, ...INSIGHT_HUB_PATHS],
  });

  return { success: true };
}

export async function duplicateInsightAction(slug: string): Promise<{
  success: boolean;
  newSlug?: string;
  title?: string;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);

    const source = await db.query.insights.findFirst({
      where: eq(insights.slug, slug),
      with: { categories: true, tags: true },
    });

    if (!source) {
      return { success: false, error: `Article not found: ${slug}` };
    }

    // Find a unique -copy slug across both insights and pages tables
    const baseSlug = slug.replace(/-copy(?:-\d+)?$/, '').slice(0, 175);
    let candidateSlug = `${baseSlug}-copy`;
    let suffix = 2;
    while (true) {
      const [existingInsight, existingPage] = await Promise.all([
        db.select({ id: insights.id }).from(insights).where(eq(insights.slug, candidateSlug)).limit(1),
        db.select({ id: pages.id }).from(pages).where(eq(pages.slug, `/${candidateSlug}`)).limit(1),
      ]);
      if (existingInsight.length === 0 && existingPage.length === 0) break;
      candidateSlug = `${baseSlug}-copy-${suffix}`;
      suffix += 1;
      if (suffix > 99) {
        candidateSlug = `${baseSlug}-copy-${Date.now()}`;
        break;
      }
    }

    const newTitle = `${source.title} (Copy)`.slice(0, 300);

    const [inserted] = await db
      .insert(insights)
      .values({
        slug: candidateSlug,
        title: newTitle,
        excerpt: source.excerpt,
        contentFormat: source.contentFormat,
        contentHtml: source.contentHtml,
        contentBlocks: source.contentBlocks,
        schemaVersion: source.schemaVersion,
        readingTimeMinutes: source.readingTimeMinutes,
        authorId: source.authorId,
        coverImageId: source.coverImageId,
        coverImageUrl: source.coverImageUrl,
        status: 'DRAFT',
        scheduledAt: null,
        seoTitle: source.seoTitle ? `${source.seoTitle} (Copy)`.slice(0, 255) : newTitle.slice(0, 255),
        seoDescription: source.seoDescription,
        canonicalUrl: null,
        ogImageUrl: source.ogImageUrl,
        noIndex: false,
        publishedAt: null,
        updatedAt: new Date(),
      })
      .returning({ id: insights.id });

    // Clone category & tag links
    for (const c of source.categories || []) {
      await db
        .insert(insightCategories)
        .values({ insightId: inserted.id, categoryId: c.categoryId })
        .onConflictDoNothing();
    }
    for (const t of source.tags || []) {
      await db
        .insert(insightTags)
        .values({ insightId: inserted.id, tagId: t.tagId })
        .onConflictDoNothing();
    }

    // Also clone linked Visual Studio page tree as DRAFT if it exists
    const sourcePage = await db.query.pages.findFirst({
      where: eq(pages.slug, `/${slug}`),
    });
    if (sourcePage) {
      const blocksToClone = sourcePage.draftBlocks || sourcePage.publishedBlocks || sourcePage.contentBlocks || [];
      await db
        .insert(pages)
        .values({
          slug: `/${candidateSlug}`,
          title: newTitle.slice(0, 255),
          h1Heading: sourcePage.h1Heading ? `${sourcePage.h1Heading} (Copy)`.slice(0, 255) : null,
          layoutTemplate: sourcePage.layoutTemplate,
          contentBlocks: blocksToClone,
          draftBlocks: sourcePage.draftBlocks || sourcePage.publishedBlocks || null,
          publishedBlocks: null,
          schemaVersion: sourcePage.schemaVersion,
          status: 'DRAFT',
          seoTitle: sourcePage.seoTitle ? `${sourcePage.seoTitle} (Copy)`.slice(0, 255) : newTitle.slice(0, 255),
          seoDescription: sourcePage.seoDescription,
          canonicalUrl: null,
          ogImageUrl: sourcePage.ogImageUrl,
          noIndex: false,
          publishedAt: null,
          updatedAt: new Date(),
        })
        .onConflictDoNothing();
    }

    return { success: true, newSlug: candidateSlug, title: newTitle };
  } catch (err: any) {
    console.error('[insights] duplicateInsightAction error:', err);
    return { success: false, error: err?.message || 'Failed to duplicate article.' };
  }
}
