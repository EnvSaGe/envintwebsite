'use server';

import {
  db,
  pages,
  pageRevisions,
  insights,
  impactCaseStudies,
  navigationItems,
  redirects,
  notFoundLogs,
  eq,
  desc,
  sql,
} from '@envint/db';
import { getCurrentUserInfo, requireRole } from '@/lib/clerk-rbac';
import { dispatchRevalidation } from '@/lib/revalidate-dispatcher';
import { normalizeRoutePath } from '@/lib/audit/html-and-block-parser';
import { replaceUrlInBlocks, replaceUrlInHtml } from '@/lib/audit/link-rewriter';
import { STATIC_LEGACY_REDIRECTS } from '@/lib/audit/link-checker';
import type { AuditContentType } from '@/lib/audit/types';

export interface RedirectRuleRow {
  id: string;
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
  isActive: boolean;
  hitCount: number;
  lastHitAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface NotFoundLogRow {
  id: string;
  path: string;
  sampleReferrer: string | null;
  sampleUserAgent: string | null;
  isBot: boolean;
  hitCount: number;
  status: string;
  resolvedRedirectId: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

const FORBIDDEN_REDIRECT_PREFIXES = ['/api', '/_next', '/admin', '/sign-in', '/sign-up'];

async function snapshotPageBeforeRewrite(pageRecord: typeof pages.$inferSelect, note: string) {
  const userInfo = await getCurrentUserInfo();
  const latest = await db
    .select({ versionNumber: pageRevisions.versionNumber })
    .from(pageRevisions)
    .where(eq(pageRevisions.pageSlug, pageRecord.slug))
    .orderBy(desc(pageRevisions.versionNumber))
    .limit(1);

  const nextVersion = (latest[0]?.versionNumber || 0) + 1;
  await db.insert(pageRevisions).values({
    pageSlug: pageRecord.slug,
    contentBlocks: pageRecord.publishedBlocks ?? pageRecord.draftBlocks ?? pageRecord.contentBlocks ?? [],
    schemaVersion: pageRecord.schemaVersion || 2,
    versionNumber: nextVersion,
    isPublishedSnapshot: pageRecord.status === 'PUBLISHED',
    status: pageRecord.status,
    savedByClerkId: userInfo?.clerkId || null,
    savedByName: userInfo?.name || 'Audit Command Center',
    note: note.slice(0, 500),
  });
}

/**
 * 1-Click "Fix Link Here": Replaces a broken or redirected URL inside a single item.
 */
export async function replaceLinkInItem(input: {
  contentType: AuditContentType;
  rawId: string;
  path: string;
  slug: string;
  oldUrl: string;
  newUrl: string;
}): Promise<{ success: boolean; replacements: number; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!input.oldUrl.trim() || !input.newUrl.trim()) {
      return { success: false, replacements: 0, error: 'Both current URL and replacement URL are required.' };
    }

    let replacements = 0;
    const now = new Date();
    const tags: string[] = [];
    const paths: string[] = [input.path === '/' ? '/' : `${input.path}/`];

    if (input.contentType === 'page') {
      const page = await db.query.pages.findFirst({ where: eq(pages.id, input.rawId) });
      if (!page) return { success: false, replacements: 0, error: 'Page not found.' };

      const pub = replaceUrlInBlocks(page.publishedBlocks, input.oldUrl, input.newUrl);
      const draft = replaceUrlInBlocks(page.draftBlocks, input.oldUrl, input.newUrl);
      const legacy = replaceUrlInBlocks(page.contentBlocks, input.oldUrl, input.newUrl);
      replacements = pub.count + draft.count + legacy.count;

      if (replacements > 0) {
        await snapshotPageBeforeRewrite(page, `Pre-audit link replacement: ${input.oldUrl} → ${input.newUrl}`);
        await db
          .update(pages)
          .set({
            publishedBlocks: pub.blocks,
            draftBlocks: draft.blocks,
            contentBlocks: legacy.blocks,
            updatedAt: now,
          })
          .where(eq(pages.id, page.id));
        tags.push(`page:${input.path}`);
      }
    } else if (input.contentType === 'insight') {
      const ins = await db.query.insights.findFirst({ where: eq(insights.id, input.rawId) });
      if (!ins) return { success: false, replacements: 0, error: 'Insight not found.' };

      const htmlRes = replaceUrlInHtml(ins.contentHtml, input.oldUrl, input.newUrl);
      const blkRes = replaceUrlInBlocks(ins.contentBlocks, input.oldUrl, input.newUrl);
      replacements = htmlRes.count + blkRes.count;

      if (replacements > 0) {
        await db
          .update(insights)
          .set({ contentHtml: htmlRes.html, contentBlocks: blkRes.blocks, updatedAt: now })
          .where(eq(insights.id, ins.id));
      }

      // Also check companion page row if present
      const companion = await db.query.pages.findFirst({ where: eq(pages.slug, input.path) });
      if (companion) {
        const pub = replaceUrlInBlocks(companion.publishedBlocks, input.oldUrl, input.newUrl);
        const draft = replaceUrlInBlocks(companion.draftBlocks, input.oldUrl, input.newUrl);
        if (pub.count + draft.count > 0) {
          replacements += pub.count + draft.count;
          await snapshotPageBeforeRewrite(companion, `Pre-audit link replacement: ${input.oldUrl} → ${input.newUrl}`);
          await db
            .update(pages)
            .set({ publishedBlocks: pub.blocks, draftBlocks: draft.blocks, updatedAt: now })
            .where(eq(pages.id, companion.id));
        }
      }
      tags.push(`insight:${input.slug}`, 'insights:list', `page:${input.path}`);
    } else if (input.contentType === 'case-study') {
      const imp = await db.query.impactCaseStudies.findFirst({
        where: eq(impactCaseStudies.id, input.rawId),
      });
      if (!imp) return { success: false, replacements: 0, error: 'Case study not found.' };

      const htmlRes = replaceUrlInHtml(imp.contentHtml, input.oldUrl, input.newUrl);
      replacements = htmlRes.count;
      if (htmlRes.count > 0) {
        await db
          .update(impactCaseStudies)
          .set({ contentHtml: htmlRes.html, updatedAt: now })
          .where(eq(impactCaseStudies.id, imp.id));
      }

      const companion = await db.query.pages.findFirst({ where: eq(pages.slug, input.path) });
      if (companion) {
        const pub = replaceUrlInBlocks(companion.publishedBlocks, input.oldUrl, input.newUrl);
        const draft = replaceUrlInBlocks(companion.draftBlocks, input.oldUrl, input.newUrl);
        if (pub.count + draft.count > 0) {
          replacements += pub.count + draft.count;
          await snapshotPageBeforeRewrite(companion, `Pre-audit link replacement: ${input.oldUrl} → ${input.newUrl}`);
          await db
            .update(pages)
            .set({ publishedBlocks: pub.blocks, draftBlocks: draft.blocks, updatedAt: now })
            .where(eq(pages.id, companion.id));
        }
      }
      tags.push(`impact:${input.slug}`, 'impacts:list', `page:${input.path}`);
    }

    if (replacements > 0) {
      await dispatchRevalidation({ tags, paths });
    }
    return { success: true, replacements };
  } catch (err: any) {
    return { success: false, replacements: 0, error: err?.message || 'Link replacement failed.' };
  }
}

/**
 * Dry-run preview of site-wide URL find & replace across Pages, Insights, Case Studies, and Navigation.
 */
export async function previewSiteWideUrlReplace(oldUrl: string): Promise<{
  success: boolean;
  matches: Array<{ contentType: string; title: string; path: string; count: number }>;
  totalOccurrences: number;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const target = oldUrl.trim();
    if (!target) return { success: true, matches: [], totalOccurrences: 0 };

    const [allPages, allInsights, allImpacts, allNav] = await Promise.all([
      db.select().from(pages),
      db.select().from(insights),
      db.select().from(impactCaseStudies),
      db.select().from(navigationItems),
    ]);

    const matches: Array<{ contentType: string; title: string; path: string; count: number }> = [];
    const dummy = '/__preview__';

    for (const p of allPages) {
      const c =
        replaceUrlInBlocks(p.publishedBlocks, target, dummy).count +
        replaceUrlInBlocks(p.draftBlocks, target, dummy).count +
        replaceUrlInBlocks(p.contentBlocks, target, dummy).count;
      if (c > 0) matches.push({ contentType: 'Page', title: p.title, path: p.slug, count: c });
    }
    for (const ins of allInsights) {
      const c =
        replaceUrlInHtml(ins.contentHtml, target, dummy).count +
        replaceUrlInBlocks(ins.contentBlocks, target, dummy).count;
      if (c > 0) matches.push({ contentType: 'Insight', title: ins.title, path: `/${ins.slug}`, count: c });
    }
    for (const imp of allImpacts) {
      const c = replaceUrlInHtml(imp.contentHtml, target, dummy).count;
      if (c > 0) matches.push({ contentType: 'Case Study', title: imp.title, path: `/impact/${imp.slug}`, count: c });
    }
    for (const nav of allNav) {
      if (normalizeRoutePath(nav.href) === normalizeRoutePath(target)) {
        matches.push({ contentType: 'Navigation', title: nav.label, path: nav.href, count: 1 });
      }
    }

    const totalOccurrences = matches.reduce((sum, m) => sum + m.count, 0);
    return { success: true, matches, totalOccurrences };
  } catch (err: any) {
    return { success: false, matches: [], totalOccurrences: 0, error: err?.message || 'Preview failed.' };
  }
}

/**
 * Site-Wide Find & Replace URL across the entire CMS (writes page revision snapshots before editing).
 */
export async function applySiteWideUrlReplace(input: {
  oldUrl: string;
  newUrl: string;
  confirmed: boolean;
}): Promise<{ success: boolean; affectedItems: number; totalReplacements: number; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!input.confirmed) {
      return { success: false, affectedItems: 0, totalReplacements: 0, error: 'Explicit confirmation is required.' };
    }
    const oldUrl = input.oldUrl.trim();
    const newUrl = input.newUrl.trim();
    if (!oldUrl || !newUrl) {
      return { success: false, affectedItems: 0, totalReplacements: 0, error: 'Provide both source and replacement URLs.' };
    }

    const [allPages, allInsights, allImpacts, allNav] = await Promise.all([
      db.select().from(pages),
      db.select().from(insights),
      db.select().from(impactCaseStudies),
      db.select().from(navigationItems),
    ]);

    const now = new Date();
    let affectedItems = 0;
    let totalReplacements = 0;
    const tags = new Set<string>();
    const paths = new Set<string>();

    for (const p of allPages) {
      const pub = replaceUrlInBlocks(p.publishedBlocks, oldUrl, newUrl);
      const draft = replaceUrlInBlocks(p.draftBlocks, oldUrl, newUrl);
      const legacy = replaceUrlInBlocks(p.contentBlocks, oldUrl, newUrl);
      const c = pub.count + draft.count + legacy.count;
      if (c > 0) {
        await snapshotPageBeforeRewrite(p, `Pre-audit link replacement: ${oldUrl} → ${newUrl}`);
        await db
          .update(pages)
          .set({
            publishedBlocks: pub.blocks,
            draftBlocks: draft.blocks,
            contentBlocks: legacy.blocks,
            updatedAt: now,
          })
          .where(eq(pages.id, p.id));
        affectedItems += 1;
        totalReplacements += c;
        const norm = normalizeRoutePath(p.slug);
        tags.add(`page:${norm}`);
        paths.add(norm === '/' ? '/' : `${norm}/`);
      }
    }

    for (const ins of allInsights) {
      const h = replaceUrlInHtml(ins.contentHtml, oldUrl, newUrl);
      const b = replaceUrlInBlocks(ins.contentBlocks, oldUrl, newUrl);
      const c = h.count + b.count;
      if (c > 0) {
        await db
          .update(insights)
          .set({ contentHtml: h.html, contentBlocks: b.blocks, updatedAt: now })
          .where(eq(insights.id, ins.id));
        affectedItems += 1;
        totalReplacements += c;
        tags.add(`insight:${ins.slug}`);
        tags.add('insights:list');
        paths.add(`/${ins.slug}/`);
      }
    }

    for (const imp of allImpacts) {
      const h = replaceUrlInHtml(imp.contentHtml, oldUrl, newUrl);
      if (h.count > 0) {
        await db
          .update(impactCaseStudies)
          .set({ contentHtml: h.html, updatedAt: now })
          .where(eq(impactCaseStudies.id, imp.id));
        affectedItems += 1;
        totalReplacements += h.count;
        tags.add(`impact:${imp.slug}`);
        tags.add('impacts:list');
        paths.add(`/impact/${imp.slug}/`);
      }
    }

    const oldNorm = normalizeRoutePath(oldUrl);
    for (const nav of allNav) {
      if (nav.href.startsWith('/') && normalizeRoutePath(nav.href) === oldNorm) {
        const formatted = newUrl.startsWith('http')
          ? newUrl
          : newUrl === '/'
            ? '/'
            : `${newUrl.replace(/\/+$/, '')}/`;
        await db
          .update(navigationItems)
          .set({ href: formatted, updatedAt: now })
          .where(eq(navigationItems.id, nav.id));
        affectedItems += 1;
        totalReplacements += 1;
        tags.add('global:header');
        tags.add('global:footer');
      }
    }

    if (affectedItems > 0) {
      await dispatchRevalidation({ tags: Array.from(tags), paths: Array.from(paths).slice(0, 150) });
    }

    return { success: true, affectedItems, totalReplacements };
  } catch (err: any) {
    return {
      success: false,
      affectedItems: 0,
      totalReplacements: 0,
      error: err?.message || 'Site-wide replacement failed.',
    };
  }
}

/**
 * 1-Click "Bypass All 301 Redirects": rewrites internal 301 links directly to their canonical 200 OK targets.
 */
export async function bypassAll301Redirects(
  pairs: Array<{ oldUrl: string; newUrl: string }>,
): Promise<{ success: boolean; affectedItems: number; totalReplacements: number; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const dedup = new Map<string, string>();
    for (const p of pairs) {
      const k = normalizeRoutePath(p.oldUrl);
      const dest = p.newUrl.trim();
      if (k && dest && normalizeRoutePath(dest) !== k) {
        dedup.set(k, dest);
      }
    }
    let affectedItems = 0;
    let totalReplacements = 0;
    for (const [oldUrl, newUrl] of dedup.entries()) {
      const res = await applySiteWideUrlReplace({ oldUrl, newUrl, confirmed: true });
      if (res.success) {
        affectedItems += res.affectedItems;
        totalReplacements += res.totalReplacements;
      }
    }
    return { success: true, affectedItems, totalReplacements };
  } catch (err: any) {
    return { success: false, affectedItems: 0, totalReplacements: 0, error: err?.message || '301 bypass failed.' };
  }
}

// ── DB-Backed Redirect Manager CRUD ─────────────────────────────────────────

export async function listRedirects(): Promise<{ success: boolean; rules: RedirectRuleRow[]; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const rows = await db.select().from(redirects).orderBy(desc(redirects.hitCount), desc(redirects.createdAt));
    return {
      success: true,
      rules: rows.map((r) => ({
        id: r.id,
        sourcePath: r.sourcePath,
        destinationPath: r.destinationPath,
        statusCode: r.statusCode,
        isActive: r.isActive,
        hitCount: r.hitCount,
        lastHitAt: r.lastHitAt ? new Date(r.lastHitAt).toISOString() : null,
        note: r.note || null,
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    };
  } catch (err: any) {
    return { success: false, rules: [], error: err?.message || 'Could not load redirects.' };
  }
}

function validateRedirectInput(
  sourceRaw: string,
  destRaw: string,
  statusCode: number,
  existingRules: Array<{ id: string; sourcePath: string; destinationPath: string; isActive: boolean }>,
  editingId?: string,
): { sourcePath: string; destinationPath: string; warning?: string; error?: string } {
  const sourcePath = normalizeRoutePath(sourceRaw);
  if (!sourcePath || sourcePath === '/') {
    return { sourcePath, destinationPath: '', error: 'Source path cannot be empty or the root homepage `/`' };
  }
  if (FORBIDDEN_REDIRECT_PREFIXES.some((p) => sourcePath === p || sourcePath.startsWith(`${p}/`))) {
    return { sourcePath, destinationPath: '', error: `Cannot create redirect on reserved path "${sourcePath}"` };
  }
  if (![301, 302, 410].includes(statusCode)) {
    return { sourcePath, destinationPath: '', error: 'Status code must be 301, 302, or 410.' };
  }

  let destinationPath = destRaw.trim();
  if (statusCode === 410) {
    destinationPath = '';
    return { sourcePath, destinationPath };
  }

  if (!destinationPath) {
    return { sourcePath, destinationPath: '', error: 'Destination URL or path is required for 301/302 redirects.' };
  }

  const isExternal = /^https?:\/\//i.test(destinationPath);
  if (!isExternal) {
    const normDest = normalizeRoutePath(destinationPath);
    if (normDest === sourcePath) {
      return { sourcePath, destinationPath: '', error: 'Self-redirect detected (source and destination are identical).' };
    }
    destinationPath = normDest === '/' ? '/' : `${normDest}/`;

    // Loop & chain detection across existing active rules
    const map = new Map<string, string>();
    for (const r of existingRules) {
      if (!r.isActive || r.id === editingId || !r.destinationPath || /^https?:\/\//i.test(r.destinationPath)) continue;
      map.set(normalizeRoutePath(r.sourcePath), normalizeRoutePath(r.destinationPath));
    }
    map.set(sourcePath, normDest);

    let cursor = normDest;
    let hops = 0;
    const visited = new Set<string>([sourcePath]);
    while (map.has(cursor) && hops < 10) {
      hops += 1;
      const next = map.get(cursor)!;
      if (visited.has(next)) {
        return { sourcePath, destinationPath, error: `Redirect loop detected: ${sourcePath} → … → ${next}` };
      }
      visited.add(next);
      cursor = next;
    }

    if (hops > 0) {
      return {
        sourcePath,
        destinationPath,
        warning: `Redirect chain warning: ${sourcePath} → ${destinationPath} → ${cursor === '/' ? '/' : `${cursor}/`}. Consider pointing directly to the final destination.`,
      };
    }
  }

  return { sourcePath, destinationPath };
}

export async function upsertRedirectRule(input: {
  id?: string;
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
  note?: string;
  isActive?: boolean;
}): Promise<{ success: boolean; rule?: RedirectRuleRow; warning?: string; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const userInfo = await getCurrentUserInfo();
    const existing = await db.select().from(redirects);

    const validation = validateRedirectInput(
      input.sourcePath,
      input.destinationPath,
      Number(input.statusCode),
      existing,
      input.id,
    );
    if (validation.error) {
      return { success: false, error: validation.error };
    }

    const now = new Date();
    let saved: typeof redirects.$inferSelect;

    if (input.id) {
      const [row] = await db
        .update(redirects)
        .set({
          sourcePath: validation.sourcePath,
          destinationPath: validation.destinationPath,
          statusCode: Number(input.statusCode),
          note: (input.note || '').trim().slice(0, 500) || null,
          ...(typeof input.isActive === 'boolean' ? { isActive: input.isActive } : {}),
          updatedAt: now,
        })
        .where(eq(redirects.id, input.id))
        .returning();
      saved = row;
    } else {
      const [row] = await db
        .insert(redirects)
        .values({
          sourcePath: validation.sourcePath,
          destinationPath: validation.destinationPath,
          statusCode: Number(input.statusCode),
          isActive: input.isActive !== false,
          note: (input.note || '').trim().slice(0, 500) || null,
          createdByClerkId: userInfo?.clerkId || null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: redirects.sourcePath,
          set: {
            destinationPath: validation.destinationPath,
            statusCode: Number(input.statusCode),
            isActive: input.isActive !== false,
            note: (input.note || '').trim().slice(0, 500) || null,
            updatedAt: now,
          },
        })
        .returning();
      saved = row;
    }

    await dispatchRevalidation({ tags: ['global:redirects', 'global:sitemap'], paths: ['/sitemap.xml'] });

    return {
      success: true,
      warning: validation.warning,
      rule: {
        id: saved.id,
        sourcePath: saved.sourcePath,
        destinationPath: saved.destinationPath,
        statusCode: saved.statusCode,
        isActive: saved.isActive,
        hitCount: saved.hitCount,
        lastHitAt: saved.lastHitAt ? new Date(saved.lastHitAt).toISOString() : null,
        note: saved.note || null,
        createdAt: new Date(saved.createdAt).toISOString(),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save redirect rule.' };
  }
}

export async function toggleRedirectRule(id: string, isActive: boolean): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    await db.update(redirects).set({ isActive, updatedAt: new Date() }).where(eq(redirects.id, id));
    await dispatchRevalidation({ tags: ['global:redirects'] });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update redirect status.' };
  }
}

export async function deleteRedirectRule(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    await db.delete(redirects).where(eq(redirects.id, id));
    await dispatchRevalidation({ tags: ['global:redirects'] });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete redirect rule.' };
  }
}

/**
 * 1-click import of the 15 legacy rules from `apps/web/public/_redirects` into Postgres.
 */
export async function importLegacyRedirectsToDb(): Promise<{
  success: boolean;
  importedCount: number;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    const userInfo = await getCurrentUserInfo();
    let importedCount = 0;

    for (const r of STATIC_LEGACY_REDIRECTS) {
      const res = await db
        .insert(redirects)
        .values({
          sourcePath: normalizeRoutePath(r.sourcePath),
          destinationPath: r.destinationPath,
          statusCode: r.statusCode,
          isActive: true,
          note: r.note,
          createdByClerkId: userInfo?.clerkId || null,
        })
        .onConflictDoNothing()
        .returning({ id: redirects.id });
      if (res.length > 0) importedCount += 1;
    }

    await dispatchRevalidation({ tags: ['global:redirects'] });
    return { success: true, importedCount };
  } catch (err: any) {
    return { success: false, importedCount: 0, error: err?.message || 'Legacy import failed.' };
  }
}

// ── Live 404 Hit Log Management ─────────────────────────────────────────────

export async function listNotFoundLogs(): Promise<{ success: boolean; logs: NotFoundLogRow[]; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    const rows = await db
      .select()
      .from(notFoundLogs)
      .orderBy(
        sql`CASE WHEN ${notFoundLogs.status} = 'OPEN' THEN 0 WHEN ${notFoundLogs.status} = 'RESOLVED' THEN 1 ELSE 2 END`,
        desc(notFoundLogs.hitCount),
        desc(notFoundLogs.lastSeenAt),
      )
      .limit(200);

    return {
      success: true,
      logs: rows.map((r) => ({
        id: r.id,
        path: r.path,
        sampleReferrer: r.sampleReferrer || null,
        sampleUserAgent: r.sampleUserAgent || null,
        isBot: r.isBot,
        hitCount: r.hitCount,
        status: r.status,
        resolvedRedirectId: r.resolvedRedirectId || null,
        firstSeenAt: new Date(r.firstSeenAt).toISOString(),
        lastSeenAt: new Date(r.lastSeenAt).toISOString(),
      })),
    };
  } catch (err: any) {
    return { success: false, logs: [], error: err?.message || 'Failed to load 404 logs.' };
  }
}

export async function resolveNotFoundLog(input: {
  logId: string;
  path: string;
  action: 'redirect_301' | 'gone_410' | 'ignore' | 'reopen';
  destinationPath?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);

    if (input.action === 'ignore' || input.action === 'reopen') {
      await db
        .update(notFoundLogs)
        .set({ status: input.action === 'ignore' ? 'IGNORED' : 'OPEN' })
        .where(eq(notFoundLogs.id, input.logId));
      return { success: true };
    }

    const redirectRes = await upsertRedirectRule({
      sourcePath: input.path,
      destinationPath: input.action === 'gone_410' ? '' : input.destinationPath || '/',
      statusCode: input.action === 'gone_410' ? 410 : 301,
      note: `Created from 404 Hit Log`,
      isActive: true,
    });

    if (!redirectRes.success || !redirectRes.rule) {
      return { success: false, error: redirectRes.error || 'Could not create redirect rule.' };
    }

    await db
      .update(notFoundLogs)
      .set({ status: 'RESOLVED', resolvedRedirectId: redirectRes.rule.id })
      .where(eq(notFoundLogs.id, input.logId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to resolve 404 log.' };
  }
}
