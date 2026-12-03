'use server';

/**
 * ============================================================================
 * CASE STUDIES SERVER ACTIONS (`/case-studies`)
 * ============================================================================
 * 
 * PURPOSE:
 * Server-side functions for managing impact case studies.
 * 
 * DATABASE TABLE:
 * Modifies the `impact_case_studies` table in PostgreSQL.
 * 
 * CACHE REVALIDATION:
 * Calls `dispatchRevalidation()` with tags `impact:<slug>`, `impacts:list`, and `global:all`
 * to immediately purge cached case studies on the public `/impact` page.
 * ============================================================================
 */

import { db, impactCaseStudies, pages, eq } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import { dispatchRevalidation } from '@/lib/revalidate-dispatcher';
import localImpacts from '@/data/impacts.json';

export async function fetchImpacts() {
  await requireRole(['super_admin', 'editor']);

  const records = await db.query.impactCaseStudies.findMany({
    orderBy: (i, { asc }) => [asc(i.orderIndex)],
    with: { service: true, sector: true, theme: true, coverImage: true },
  });

  return records.map((r) => {
    const local = (localImpacts as any[]).find((l) => l.slug === r.slug);
    const metricsCategories =
      r.keyMetrics && typeof r.keyMetrics === 'object' && !Array.isArray(r.keyMetrics)
        ? (r.keyMetrics as any).categories
        : null;
    const categories =
      Array.isArray(metricsCategories) && metricsCategories.length > 0
        ? metricsCategories
        : (local?.categories || [r.service?.title, r.sector?.name, r.theme?.name].filter(Boolean));

    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      clientType: r.clientType,
      contentHtml: r.contentHtml,
      coverImageUrl: r.coverImageUrl || r.coverImage?.url || null,
      categories: categories || [],
      orderIndex: r.orderIndex,
      status: r.status,
      seoTitle: r.seoTitle,
      seoDescription: r.seoDescription,
      publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString().split('T')[0] : null,
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toLocaleDateString() : 'Never',
      serviceName: r.service?.title || null,
      sectorName: r.sector?.name || null,
      themeName: r.theme?.name || null,
      scheduledAt: r.scheduledAt ? new Date(r.scheduledAt).toISOString() : null,
    };
  });
}

export async function fetchImpactBySlug(slug: string) {
  await requireRole(['super_admin', 'editor']);

  const record = await db.query.impactCaseStudies.findFirst({
    where: eq(impactCaseStudies.slug, slug),
    with: { service: true, sector: true, theme: true, coverImage: true },
  });

  if (!record) return null;

  const local = (localImpacts as any[]).find((l) => l.slug === record.slug);
  const metricsCategories =
    record.keyMetrics && typeof record.keyMetrics === 'object' && !Array.isArray(record.keyMetrics)
      ? (record.keyMetrics as any).categories
      : null;
  const categories =
    Array.isArray(metricsCategories) && metricsCategories.length > 0
      ? metricsCategories
      : (local?.categories || [record.service?.title, record.sector?.name, record.theme?.name].filter(Boolean));

  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    summary: record.summary,
    clientType: record.clientType,
    challenge: record.challenge,
    solution: record.solution,
    outcome: record.outcome,
    contentHtml: record.contentHtml,
    keyMetrics: record.keyMetrics,
    categories: categories || [],
    coverImageUrl: record.coverImageUrl || record.coverImage?.url || null,
    orderIndex: record.orderIndex,
    status: record.status,
    seoTitle: record.seoTitle,
    seoDescription: record.seoDescription,
    publishedAt: record.publishedAt?.toISOString() || null,
    scheduledAt: record.scheduledAt?.toISOString() || null,
  };
}

export async function saveImpactAction(impact: {
  slug: string;
  title: string;
  summary?: string;
  clientType?: string;
  challenge?: string;
  solution?: string;
  outcome?: string;
  contentHtml?: string;
  coverImageUrl?: string;
  categories?: string[];
  status?: 'DRAFT' | 'PUBLISHED';
  orderIndex?: number;
  seoTitle?: string;
  seoDescription?: string;
  scheduledAt?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    const cleanTitle = impact.title?.trim() || '';
    const cleanSlug = impact.slug?.trim().toLowerCase().replace(/[^a-z0-9-/]/g, '-').replace(/^\/+|\/+$/g, '') || '';

    if (!cleanSlug || !cleanTitle) {
      return { success: false, error: 'Impact slug and title are required.' };
    }

    const summary = impact.summary?.trim() || cleanTitle;
    const status = impact.status || 'PUBLISHED';
    const scheduledAt = impact.scheduledAt ? new Date(impact.scheduledAt) : null;

    const keyMetricsPayload = {
      categories: impact.categories || [],
    };

    await db
      .insert(impactCaseStudies)
      .values({
        slug: cleanSlug,
        title: cleanTitle,
        summary,
        clientType: impact.clientType || null,
        challenge: impact.challenge || null,
        solution: impact.solution || null,
        outcome: impact.outcome || null,
        contentHtml: impact.contentHtml || null,
        coverImageUrl: impact.coverImageUrl || null,
        keyMetrics: keyMetricsPayload,
        orderIndex: impact.orderIndex ?? 0,
        status,
        scheduledAt,
        seoTitle: impact.seoTitle || cleanTitle,
        seoDescription: impact.seoDescription || summary || null,
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: impactCaseStudies.slug,
        set: {
          title: cleanTitle,
          summary,
          clientType: impact.clientType || null,
          challenge: impact.challenge || null,
          solution: impact.solution || null,
          outcome: impact.outcome || null,
          contentHtml: impact.contentHtml || null,
          coverImageUrl: impact.coverImageUrl || null,
          keyMetrics: keyMetricsPayload,
          orderIndex: impact.orderIndex ?? 0,
          status,
          scheduledAt,
          seoTitle: impact.seoTitle || cleanTitle,
          seoDescription: impact.seoDescription || null,
          updatedAt: new Date(),
          ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
        },
      });

    await dispatchRevalidation({
      tags: ['impacts:list', `impact:${cleanSlug}`, `record:impact:${cleanSlug}`, 'archive:impact'],
      paths: [`/impact/${cleanSlug}/`, '/impact/'],
    });

    return { success: true };
  } catch (err: any) {
    console.error('saveImpactAction error:', err);
    return { success: false, error: err.message || 'Failed to save case study.' };
  }
}

export async function publishImpactAction(slug: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    await db
      .update(impactCaseStudies)
      .set({ status: 'PUBLISHED', publishedAt: new Date(), updatedAt: new Date(), scheduledAt: null })
      .where(eq(impactCaseStudies.slug, slug));

    await dispatchRevalidation({
      tags: ['impacts:list', `impact:${slug}`, `record:impact:${slug}`, 'archive:impact'],
      paths: [`/impact/${slug}/`, '/impact/'],
    });

    return { success: true };
  } catch (err: any) {
    console.error('publishImpactAction error:', err);
    return { success: false, error: err.message || 'Failed to publish case study.' };
  }
}

export async function unpublishImpactAction(slug: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    await db
      .update(impactCaseStudies)
      .set({ status: 'DRAFT', updatedAt: new Date(), scheduledAt: null })
      .where(eq(impactCaseStudies.slug, slug));

    await dispatchRevalidation({
      tags: ['impacts:list', `impact:${slug}`, `record:impact:${slug}`, 'archive:impact'],
      paths: [`/impact/${slug}/`, '/impact/'],
    });

    return { success: true };
  } catch (err: any) {
    console.error('unpublishImpactAction error:', err);
    return { success: false, error: err.message || 'Failed to unpublish case study.' };
  }
}

export async function deleteImpactAction(slug: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    const record = await db.query.impactCaseStudies.findFirst({
      where: eq(impactCaseStudies.slug, slug),
      columns: { id: true },
    });

    if (!record) {
      return { success: false, error: `Impact case study not found: ${slug}` };
    }

    await db.delete(impactCaseStudies).where(eq(impactCaseStudies.id, record.id));

    await dispatchRevalidation({
      tags: ['impacts:list', `impact:${slug}`, `record:impact:${slug}`, 'archive:impact'],
      paths: [`/impact/${slug}/`, '/impact/'],
    });

    return { success: true };
  } catch (err: any) {
    console.error('deleteImpactAction error:', err);
    return { success: false, error: err.message || 'Failed to delete case study.' };
  }
}

export async function duplicateImpactAction(slug: string): Promise<{
  success: boolean;
  newSlug?: string;
  title?: string;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);

    const source = await db.query.impactCaseStudies.findFirst({
      where: eq(impactCaseStudies.slug, slug),
    });

    if (!source) {
      return { success: false, error: `Case study not found: ${slug}` };
    }

    const baseSlug = slug.replace(/-copy(?:-\d+)?$/, '').slice(0, 170);
    let candidateSlug = `${baseSlug}-copy`;
    let suffix = 2;
    while (true) {
      const [existingImpact, existingPage] = await Promise.all([
        db.select({ id: impactCaseStudies.id }).from(impactCaseStudies).where(eq(impactCaseStudies.slug, candidateSlug)).limit(1),
        db.select({ id: pages.id }).from(pages).where(eq(pages.slug, `/impact/${candidateSlug}`)).limit(1),
      ]);
      if (existingImpact.length === 0 && existingPage.length === 0) break;
      candidateSlug = `${baseSlug}-copy-${suffix}`;
      suffix += 1;
      if (suffix > 99) {
        candidateSlug = `${baseSlug}-copy-${Date.now()}`;
        break;
      }
    }

    const newTitle = `${source.title} (Copy)`.slice(0, 300);

    await db.insert(impactCaseStudies).values({
      slug: candidateSlug,
      title: newTitle,
      clientType: source.clientType,
      summary: source.summary,
      challenge: source.challenge,
      solution: source.solution,
      outcome: source.outcome,
      contentHtml: source.contentHtml,
      keyMetrics: source.keyMetrics,
      serviceId: source.serviceId,
      sectorId: source.sectorId,
      themeId: source.themeId,
      coverImageId: source.coverImageId,
      coverImageUrl: source.coverImageUrl,
      status: 'DRAFT',
      orderIndex: source.orderIndex,
      scheduledAt: null,
      seoTitle: source.seoTitle ? `${source.seoTitle} (Copy)`.slice(0, 255) : newTitle.slice(0, 255),
      seoDescription: source.seoDescription,
      canonicalUrl: null,
      ogImageUrl: source.ogImageUrl,
      noIndex: false,
      publishedAt: null,
      updatedAt: new Date(),
    });

    // Also clone linked Visual Studio page tree as DRAFT if it exists
    const sourcePage = await db.query.pages.findFirst({
      where: eq(pages.slug, `/impact/${slug}`),
    });
    if (sourcePage) {
      const blocksToClone = sourcePage.draftBlocks || sourcePage.publishedBlocks || sourcePage.contentBlocks || [];
      await db
        .insert(pages)
        .values({
          slug: `/impact/${candidateSlug}`,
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
    console.error('[case-studies] duplicateImpactAction error:', err);
    return { success: false, error: err?.message || 'Failed to duplicate case study.' };
  }
}
