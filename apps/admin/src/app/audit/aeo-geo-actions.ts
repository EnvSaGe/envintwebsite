'use server';

import {
  db,
  pages,
  insights,
  impactCaseStudies,
  teamMembers,
  siteSettings,
  eq,
  sql,
} from '@envint/db';
import {
  SEO_SETTINGS_KEYS,
  mergeLlmsConfig,
  mergeOrganizationSchemaConfig,
  mergeRobotsConfig,
  type AeoFaqItem,
  type IndexNowConfig,
  type LlmsConfig,
  type OrganizationSchemaConfig,
  type RobotsConfig,
  type SchemaOverrides,
} from '@envint/shared';
import { requireRole } from '@/lib/clerk-rbac';
import { dispatchRevalidation } from '@/lib/revalidate-dispatcher';
import {
  generateIndexNowKey,
  getStoredIndexNowConfig,
  maybeAutoPingIndexNow,
  pingIndexNow,
  saveIndexNowConfig,
} from '@/lib/audit/indexnow';
import {
  fetchLiveSearchPerformanceSnapshot,
  type LiveSearchPerformanceSnapshot,
} from '@/lib/audit/search-console';
import type { AuditContentType } from '@/lib/audit/types';

export interface SeoGlobalSettingsBundle {
  robots: RobotsConfig;
  llms: LlmsConfig;
  organization: OrganizationSchemaConfig;
  indexNow: IndexNowConfig;
}

export async function loadSeoGlobalSettings(): Promise<{
  success: boolean;
  settings?: SeoGlobalSettingsBundle;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const [allSettings, indexNow] = await Promise.all([
      db.select().from(siteSettings),
      getStoredIndexNowConfig(),
    ]);

    const map = new Map<string, unknown>(
      allSettings.map((s) => [s.key, s.valueJson ?? s.value ?? null]),
    );

    return {
      success: true,
      settings: {
        robots: mergeRobotsConfig(map.get(SEO_SETTINGS_KEYS.ROBOTS_CONFIG)),
        llms: mergeLlmsConfig(map.get(SEO_SETTINGS_KEYS.LLMS_CONFIG)),
        organization: mergeOrganizationSchemaConfig(map.get(SEO_SETTINGS_KEYS.ORGANIZATION_SCHEMA)),
        indexNow,
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not load global SEO settings.' };
  }
}

async function upsertSetting(key: string, valueJson: unknown, description: string) {
  await db
    .insert(siteSettings)
    .values({
      key,
      value: JSON.stringify(valueJson),
      valueJson,
      description,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: JSON.stringify(valueJson),
        valueJson,
        updatedAt: new Date(),
      },
    });
}

/**
 * Saves per-item AEO Quick Answer, FAQs (`FAQPage` JSON-LD), and `schemaOverrides`.
 */
export async function saveItemAeoAndSchema(input: {
  contentType: AuditContentType;
  rawId: string;
  path: string;
  slug: string;
  aeoSummary: string;
  aeoFaqs: AeoFaqItem[];
  schemaOverrides: SchemaOverrides | null;
}): Promise<{ success: boolean; revalidated: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    const cleanSummary = input.aeoSummary.trim() || null;
    const cleanFaqs: AeoFaqItem[] = (input.aeoFaqs || [])
      .filter((f) => f && f.question?.trim() && f.answer?.trim())
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));

    const cleanOverrides: SchemaOverrides | null =
      input.schemaOverrides && typeof input.schemaOverrides === 'object'
        ? {
            ...(input.schemaOverrides.schemaType?.trim()
              ? { schemaType: input.schemaOverrides.schemaType.trim() }
              : {}),
            ...(Array.isArray(input.schemaOverrides.about) && input.schemaOverrides.about.filter(Boolean).length > 0
              ? { about: input.schemaOverrides.about.map((s) => s.trim()).filter(Boolean) }
              : {}),
            ...(Array.isArray(input.schemaOverrides.mentions) && input.schemaOverrides.mentions.filter(Boolean).length > 0
              ? { mentions: input.schemaOverrides.mentions.map((s) => s.trim()).filter(Boolean) }
              : {}),
            ...(Array.isArray(input.schemaOverrides.sameAs) && input.schemaOverrides.sameAs.filter(Boolean).length > 0
              ? { sameAs: input.schemaOverrides.sameAs.map((s) => s.trim()).filter(Boolean) }
              : {}),
            ...(Array.isArray(input.schemaOverrides.howToSteps) && input.schemaOverrides.howToSteps.length > 0
              ? {
                  howToSteps: input.schemaOverrides.howToSteps
                    .filter((s) => s.name?.trim() && s.text?.trim())
                    .map((s) => ({ name: s.name.trim(), text: s.text.trim() })),
                }
              : {}),
          }
        : null;

    const finalOverrides = cleanOverrides && Object.keys(cleanOverrides).length > 0 ? cleanOverrides : null;
    const now = new Date();
    const tags: string[] = ['global:llms', 'global:seo-config'];
    const paths: string[] = [
      input.path === '/' ? '/' : `${input.path}/`,
      '/llms.txt',
      '/llms-full.txt',
    ];

    if (input.contentType === 'page') {
      await db
        .update(pages)
        .set({
          aeoSummary: cleanSummary,
          aeoFaqs: cleanFaqs,
          schemaOverrides: finalOverrides,
          updatedAt: now,
        })
        .where(eq(pages.id, input.rawId));
      tags.push(`page:${input.path}`);
    } else if (input.contentType === 'insight') {
      await db
        .update(insights)
        .set({
          aeoSummary: cleanSummary,
          aeoFaqs: cleanFaqs,
          schemaOverrides: finalOverrides,
          updatedAt: now,
        })
        .where(eq(insights.id, input.rawId));
      await db
        .update(pages)
        .set({ aeoSummary: cleanSummary, aeoFaqs: cleanFaqs, schemaOverrides: finalOverrides, updatedAt: now })
        .where(eq(pages.slug, input.path))
        .catch(() => {});
      tags.push(`insight:${input.slug}`, 'insights:list', `page:${input.path}`);
    } else if (input.contentType === 'case-study') {
      await db
        .update(impactCaseStudies)
        .set({
          aeoSummary: cleanSummary,
          aeoFaqs: cleanFaqs,
          schemaOverrides: finalOverrides,
          updatedAt: now,
        })
        .where(eq(impactCaseStudies.id, input.rawId));
      await db
        .update(pages)
        .set({ aeoSummary: cleanSummary, aeoFaqs: cleanFaqs, schemaOverrides: finalOverrides, updatedAt: now })
        .where(eq(pages.slug, input.path))
        .catch(() => {});
      tags.push(`impact:${input.slug}`, 'impacts:list', `page:${input.path}`);
    } else {
      return { success: false, revalidated: false, error: 'AEO FAQ & schema overrides apply to pages, insights, and case studies.' };
    }

    const rev = await dispatchRevalidation({ tags, paths });
    await maybeAutoPingIndexNow([input.path]);
    return { success: true, revalidated: rev.success };
  } catch (err: any) {
    return { success: false, revalidated: false, error: err?.message || 'Failed to save AEO & schema settings.' };
  }
}

export async function saveOrganizationSchemaConfig(
  config: OrganizationSchemaConfig,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const merged = mergeOrganizationSchemaConfig(config);
    await upsertSetting(
      SEO_SETTINGS_KEYS.ORGANIZATION_SCHEMA,
      merged,
      'Global Schema.org Organization JSON-LD overrides',
    );
    await dispatchRevalidation({
      tags: ['global:seo-config', 'global:settings'],
      paths: ['/'],
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save Organization schema.' };
  }
}

export async function saveLlmsConfig(config: LlmsConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const merged = mergeLlmsConfig(config);
    await upsertSetting(
      SEO_SETTINGS_KEYS.LLMS_CONFIG,
      merged,
      'Editable llms.txt & llms-full.txt positioning, FAQs, and collection toggles',
    );
    await dispatchRevalidation({
      tags: ['global:llms', 'global:seo-config'],
      paths: ['/llms.txt', '/llms-full.txt'],
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save llms.txt configuration.' };
  }
}

export async function saveRobotsConfig(config: RobotsConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const merged = mergeRobotsConfig(config);

    // Production safety lock: block accidental wildcard `Disallow: /`
    const hasRootBlock = [...merged.defaultDisallow, ...merged.customDisallow].some(
      (p) => p.trim() === '/',
    );
    if (hasRootBlock) {
      return {
        success: false,
        error: 'Safety guard: Disallowing "/" globally in production would de-index the entire site.',
      };
    }

    await upsertSetting(
      SEO_SETTINGS_KEYS.ROBOTS_CONFIG,
      merged,
      'Editable robots.txt AI crawler policies and disallow paths',
    );
    await dispatchRevalidation({
      tags: ['global:robots', 'global:seo-config'],
      paths: ['/robots.txt'],
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save robots.txt configuration.' };
  }
}

/**
 * Quick E-E-A-T Fixer: Assign a named team member author to an unattributed insight.
 */
export async function assignInsightAuthor(input: {
  insightId: string;
  slug: string;
  authorId: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    await db
      .update(insights)
      .set({ authorId: input.authorId || null, updatedAt: new Date() })
      .where(eq(insights.id, input.insightId));
    await dispatchRevalidation({
      tags: [`insight:${input.slug}`, 'insights:list'],
      paths: [`/${input.slug}/`],
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to assign author.' };
  }
}

/**
 * Quick E-E-A-T Fixer: Update author LinkedIn sameAs URL, roleTitle, or shortBio directly from GEO tab.
 */
export async function quickUpdateAuthorProfile(input: {
  memberId: string;
  slug: string;
  roleTitle?: string;
  linkedinUrl?: string;
  shortBio?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const linkedin = (input.linkedinUrl || '').trim();
    if (linkedin && !/^https?:\/\//i.test(linkedin)) {
      return { success: false, error: 'LinkedIn URL must start with https://' };
    }

    await db
      .update(teamMembers)
      .set({
        ...(input.roleTitle !== undefined ? { roleTitle: input.roleTitle.trim().slice(0, 200) } : {}),
        ...(input.linkedinUrl !== undefined ? { linkedinUrl: linkedin || null } : {}),
        ...(input.shortBio !== undefined ? { shortBio: input.shortBio.trim().slice(0, 300) || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(teamMembers.id, input.memberId));

    await dispatchRevalidation({
      tags: [`team:${input.slug}`, 'team:list'],
      paths: [`/member/${input.slug}/`, '/about/'],
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update author profile.' };
  }
}

// ── IndexNow Instant Indexing Actions ────────────────────────────────────────

export async function generateAndSaveIndexNowKey(): Promise<{
  success: boolean;
  config?: IndexNowConfig;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const existing = await getStoredIndexNowConfig();
    const key = generateIndexNowKey();
    const saved = await saveIndexNowConfig({ ...existing, key });
    await dispatchRevalidation({ tags: ['global:seo-config', 'global:settings'] });
    return { success: true, config: saved };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to generate IndexNow key.' };
  }
}

export async function updateIndexNowSettings(input: {
  key: string;
  autoPing: boolean;
}): Promise<{ success: boolean; config?: IndexNowConfig; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const existing = await getStoredIndexNowConfig();
    const saved = await saveIndexNowConfig({
      ...existing,
      key: input.key,
      autoPing: input.autoPing,
    });
    await dispatchRevalidation({ tags: ['global:seo-config', 'global:settings'] });
    return { success: true, config: saved };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save IndexNow settings.' };
  }
}

export async function submitIndexNowUrls(urls: string[]): Promise<{
  success: boolean;
  submittedCount: number;
  statusCode?: number;
  message: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    return await pingIndexNow(urls);
  } catch (err: any) {
    return {
      success: false,
      submittedCount: 0,
      message: err?.message || 'IndexNow submission failed.',
    };
  }
}

// ── Live Google Search Console & Bing Webmaster On-Demand Fetch ─────────────

export async function fetchLiveSearchConsoleMetrics(forceRefresh = false): Promise<{
  success: boolean;
  snapshot?: LiveSearchPerformanceSnapshot;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const snapshot = await fetchLiveSearchPerformanceSnapshot(forceRefresh);
    return { success: true, snapshot };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not fetch live Search Console & Bing metrics.',
    };
  }
}

// ── Live LinkedIn Traffic & UTM Campaign Metrics (Last 30 Days) ──────────────

export interface LinkedInAuditMetrics {
  windowDays: number;
  fetchedAt: string;
  uniqueVisitors: number;
  totalViews: number;
  connectVisitors: number;
  topPages: Array<{ path: string; views: number; visitors: number }>;
  topCampaigns: Array<{ campaign: string; views: number; visitors: number }>;
}

export async function fetchLinkedInAuditMetrics(windowDays = 30): Promise<{
  success: boolean;
  metrics?: LinkedInAuditMetrics;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const safeDays = Math.max(1, Math.min(Math.floor(windowDays), 365));

    const [totalsRes, pagesRes, campaignsRes, connectRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(*)::int AS total_views,
          COUNT(DISTINCT "visitor_hash")::int AS unique_visitors
        FROM "pageviews"
        WHERE "referrer_source" = 'linkedin'
          AND "device_type" != 'bot'
          AND "created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'
      `),
      db.execute(sql`
        SELECT
          "path",
          COUNT(*)::int AS views,
          COUNT(DISTINCT "visitor_hash")::int AS visitors
        FROM "pageviews"
        WHERE "referrer_source" = 'linkedin'
          AND "device_type" != 'bot'
          AND "created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'
        GROUP BY "path"
        ORDER BY views DESC
        LIMIT 8
      `),
      db.execute(sql`
        SELECT
          "referrer_url",
          COUNT(*)::int AS views,
          COUNT(DISTINCT "visitor_hash")::int AS visitors
        FROM "pageviews"
        WHERE "referrer_source" = 'linkedin'
          AND "device_type" != 'bot'
          AND "referrer_url" ILIKE '%utm_campaign=%'
          AND "created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'
        GROUP BY "referrer_url"
        ORDER BY views DESC
        LIMIT 30
      `),
      db.execute(sql`
        SELECT COUNT(DISTINCT p2."visitor_hash")::int AS connect_visitors
        FROM "pageviews" p1
        INNER JOIN "pageviews" p2
          ON p1."visitor_hash" = p2."visitor_hash"
        WHERE p1."referrer_source" = 'linkedin'
          AND p1."device_type" != 'bot'
          AND p1."created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'
          AND p2."path" ILIKE '/connect%'
          AND p2."created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'
      `),
    ]);

    const tRow = (totalsRes.rows?.[0] as any) || {};
    const cRow = (connectRes.rows?.[0] as any) || {};

    // Aggregate campaigns cleanly by extracted utm_campaign value
    const campMap = new Map<string, { views: number; visitors: number }>();
    for (const r of (campaignsRes.rows || []) as any[]) {
      const urlStr = String(r.referrer_url || '');
      const m = urlStr.match(/[?&]utm_campaign=([^&#]+)/i);
      const camp = m ? decodeURIComponent(m[1]).trim() : '';
      if (!camp) continue;
      const cur = campMap.get(camp) || { views: 0, visitors: 0 };
      cur.views += Number(r.views || 0);
      cur.visitors += Number(r.visitors || 0);
      campMap.set(camp, cur);
    }

    const topCampaigns = Array.from(campMap.entries())
      .map(([campaign, v]) => ({ campaign, views: v.views, visitors: v.visitors }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 8);

    const topPages = ((pagesRes.rows || []) as any[]).map((r) => ({
      path: String(r.path || '/'),
      views: Number(r.views || 0),
      visitors: Number(r.visitors || 0),
    }));

    return {
      success: true,
      metrics: {
        windowDays: safeDays,
        fetchedAt: new Date().toISOString(),
        uniqueVisitors: Number(tRow.unique_visitors || 0),
        totalViews: Number(tRow.total_views || 0),
        connectVisitors: Number(cRow.connect_visitors || 0),
        topPages,
        topCampaigns,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not load LinkedIn attribution metrics.',
    };
  }
}
