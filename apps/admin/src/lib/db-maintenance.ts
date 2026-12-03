/**
 * ============================================================================
 * DATABASE STORAGE MAINTENANCE (Neon Free Tier Protection)
 * ============================================================================
 *
 * Keeps PostgreSQL well within Neon's 512 MB free tier with ZERO data loss
 * and ZERO cron wakeups:
 *
 * 1. Analytics 90-Day Auto-Rollup + Prune:
 *    - Raw `pageviews` rows older than 90 complete UTC days are atomically
 *      moved (single PostgreSQL CTE: DELETE ... RETURNING -> INSERT ... ON CONFLICT)
 *      into `analytics_daily_rollups`, preserving all dashboard dimensions
 *      (date, path, referrer, country, device, bot_agent) at ~95% smaller size.
 *
 * 2. Page Revisions Retention Policy:
 *    - Pages untouched for 9+ months: permanently remove older revisions and
 *      keep ONLY the 1 latest revision copy.
 *    - Active pages (touched within 9 months): keep at most the latest 25
 *      revisions per page.
 *
 * 3. Zero Extra Neon Wakeups:
 *    - `maybeRunDailyMaintenance()` runs at most once every 24 hours (tracked
 *      via `site_settings` key `db_maintenance_last_run`) ONLY when an admin
 *      is already actively using the CMS.
 * ============================================================================
 */

import { db, siteSettings, sql, eq } from '@envint/db';

const MAINTENANCE_SETTING_KEY = 'db_maintenance_last_run';
const MAINTENANCE_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

export const DEFAULT_ANALYTICS_RETENTION_DAYS = 90;
export const DEFAULT_ACTIVE_REVISION_CAP = 25;
export const DEFAULT_INACTIVE_REVISION_MONTHS = 9;

let rollupTableReady = false;
let lastCheckedInMemoryAt = 0;

function extractRows<T = any>(res: any): T[] {
  return Array.isArray(res) ? res : (res?.rows ?? []);
}

export async function ensureRollupsTableExists(): Promise<void> {
  if (rollupTableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "analytics_daily_rollups" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "date" date NOT NULL,
      "path" varchar(500) NOT NULL DEFAULT '/',
      "page_title" varchar(255) NOT NULL DEFAULT '',
      "referrer_source" varchar(64) NOT NULL DEFAULT 'direct',
      "country" varchar(8) NOT NULL DEFAULT '',
      "device_type" varchar(20) NOT NULL DEFAULT 'desktop',
      "bot_agent" varchar(100) NOT NULL DEFAULT '',
      "views" integer NOT NULL DEFAULT 0,
      "unique_visitors" integer NOT NULL DEFAULT 0,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_analytics_daily_rollups_dims"
    ON "analytics_daily_rollups" ("date", "path", "referrer_source", "country", "device_type", "bot_agent")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "idx_analytics_daily_rollups_date"
    ON "analytics_daily_rollups" ("date")
  `);
  rollupTableReady = true;
}

export interface RollupResult {
  retentionDays: number;
  cutoffDate: string;
  prunedRawRows: number;
  upsertedRollupRows: number;
}

/**
 * Atomically rolls up raw `pageviews` older than `retentionDays` complete UTC
 * days into `analytics_daily_rollups` and prunes the moved raw rows.
 *
 * Uses a single PostgreSQL data-modifying CTE so DELETE + INSERT happen in one
 * atomic statement — impossible to lose or double-count rows.
 */
export async function runAnalyticsRollupAndPrune(
  retentionDays = DEFAULT_ANALYTICS_RETENTION_DAYS
): Promise<RollupResult> {
  await ensureRollupsTableExists();

  const safeDays = Math.max(30, Math.min(Math.floor(retentionDays), 365));
  const now = new Date();
  const cutoffUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - safeDays));
  const cutoffIso = cutoffUtc.toISOString();
  const cutoffDate = cutoffIso.slice(0, 10);

  // Fast check: skip if nothing is older than cutoff
  const countRes = await db.execute(sql`
    SELECT COUNT(*) AS cnt
    FROM pageviews
    WHERE created_at < ${cutoffIso}::timestamptz
  `);
  const oldRowCount = Number(extractRows<{ cnt?: string | number }>(countRes)[0]?.cnt ?? 0);

  if (oldRowCount === 0) {
    return {
      retentionDays: safeDays,
      cutoffDate,
      prunedRawRows: 0,
      upsertedRollupRows: 0,
    };
  }

  // Atomic CTE: delete old raw rows and upsert their aggregated summaries in one statement
  const moveRes = await db.execute(sql`
    WITH moved AS (
      DELETE FROM pageviews
      WHERE created_at < ${cutoffIso}::timestamptz
      RETURNING
        (created_at AT TIME ZONE 'UTC')::date AS day_date,
        COALESCE(NULLIF(path, ''), '/') AS path,
        COALESCE(page_title, '') AS page_title,
        COALESCE(NULLIF(referrer_source, ''), 'direct') AS referrer_source,
        COALESCE(country, '') AS country,
        COALESCE(NULLIF(device_type, ''), 'desktop') AS device_type,
        COALESCE(bot_agent, '') AS bot_agent,
        visitor_hash
    ),
    aggregated AS (
      SELECT
        day_date,
        path,
        MAX(page_title) AS page_title,
        referrer_source,
        country,
        device_type,
        bot_agent,
        COUNT(*)::int AS views,
        COUNT(DISTINCT visitor_hash)::int AS unique_visitors
      FROM moved
      GROUP BY day_date, path, referrer_source, country, device_type, bot_agent
    ),
    upserted AS (
      INSERT INTO analytics_daily_rollups (
        date, path, page_title, referrer_source, country, device_type, bot_agent, views, unique_visitors
      )
      SELECT
        day_date, path, page_title, referrer_source, country, device_type, bot_agent, views, unique_visitors
      FROM aggregated
      ON CONFLICT (date, path, referrer_source, country, device_type, bot_agent)
      DO UPDATE SET
        views = analytics_daily_rollups.views + EXCLUDED.views,
        unique_visitors = analytics_daily_rollups.unique_visitors + EXCLUDED.unique_visitors,
        page_title = COALESCE(NULLIF(EXCLUDED.page_title, ''), analytics_daily_rollups.page_title)
      RETURNING id
    )
    SELECT
      (SELECT COUNT(*) FROM moved) AS pruned_rows,
      (SELECT COUNT(*) FROM upserted) AS rollup_rows
  `);

  const stats = extractRows<{ pruned_rows?: string | number; rollup_rows?: string | number }>(moveRes)[0];
  return {
    retentionDays: safeDays,
    cutoffDate,
    prunedRawRows: Number(stats?.pruned_rows ?? 0),
    upsertedRollupRows: Number(stats?.rollup_rows ?? 0),
  };
}

export interface RevisionCleanupResult {
  maxPerPage: number;
  inactiveMonths: number;
  deletedRevisions: number;
}

/**
 * Enforces the page_revisions retention policy atomically across all pages:
 *  - If a page has NOT been touched in `inactiveMonths` (default 9 months):
 *    permanently deletes all older revisions and keeps ONLY the 1 latest copy.
 *  - For active pages (touched within `inactiveMonths`):
 *    keeps at most the latest `maxPerPage` (default 25) revisions.
 */
export async function runRevisionRetentionCleanup(options?: {
  maxPerPage?: number;
  inactiveMonths?: number;
}): Promise<RevisionCleanupResult> {
  const maxPerPage = Math.max(1, Math.min(Math.floor(options?.maxPerPage ?? DEFAULT_ACTIVE_REVISION_CAP), 200));
  const inactiveMonths = Math.max(1, Math.min(Math.floor(options?.inactiveMonths ?? DEFAULT_INACTIVE_REVISION_MONTHS), 60));

  const res = await db.execute(sql`
    WITH ranked AS (
      SELECT
        id,
        ROW_NUMBER() OVER (PARTITION BY page_slug ORDER BY saved_at DESC, id DESC) AS rn,
        MAX(saved_at) OVER (PARTITION BY page_slug) AS latest_saved_at
      FROM page_revisions
    ),
    deleted AS (
      DELETE FROM page_revisions
      WHERE id IN (
        SELECT id FROM ranked
        WHERE (latest_saved_at < NOW() - INTERVAL '${sql.raw(String(inactiveMonths))} months' AND rn > 1)
           OR rn > ${maxPerPage}
      )
      RETURNING id
    )
    SELECT COUNT(*) AS deleted_count FROM deleted
  `);

  const deletedCount = Number(extractRows<{ deleted_count?: string | number }>(res)[0]?.deleted_count ?? 0);
  return {
    maxPerPage,
    inactiveMonths,
    deletedRevisions: deletedCount,
  };
}

/**
 * Fast per-page revision cap called right after inserting a new revision
 * in Visual Studio / CMS so active pages never exceed `maxPerPage` rows.
 */
export async function pruneSinglePageRevisions(
  pageSlug: string,
  maxPerPage = DEFAULT_ACTIVE_REVISION_CAP
): Promise<number> {
  const safeCap = Math.max(1, Math.min(Math.floor(maxPerPage), 200));
  try {
    const res = await db.execute(sql`
      WITH ranked AS (
        SELECT
          id,
          ROW_NUMBER() OVER (ORDER BY saved_at DESC, id DESC) AS rn
        FROM page_revisions
        WHERE page_slug = ${pageSlug}
      ),
      deleted AS (
        DELETE FROM page_revisions
        WHERE id IN (SELECT id FROM ranked WHERE rn > ${safeCap})
        RETURNING id
      )
      SELECT COUNT(*) AS deleted_count FROM deleted
    `);
    return Number(extractRows<{ deleted_count?: string | number }>(res)[0]?.deleted_count ?? 0);
  } catch (err) {
    console.warn('[db-maintenance] pruneSinglePageRevisions skipped:', err);
    return 0;
  }
}

/**
 * Runs both analytics rollup/prune and global revision retention at most once
 * every 24 hours. Safe to call opportunistically from admin API routes without
 * adding any cron job or extra Neon DB wakeups.
 */
export async function maybeRunDailyMaintenance(): Promise<{
  ran: boolean;
  analytics?: RollupResult;
  revisions?: RevisionCleanupResult;
}> {
  const now = Date.now();
  if (now - lastCheckedInMemoryAt < 10 * 60 * 1000) {
    return { ran: false };
  }
  lastCheckedInMemoryAt = now;

  try {
    const setting = await db.query.siteSettings.findFirst({
      where: eq(siteSettings.key, MAINTENANCE_SETTING_KEY),
    });

    const lastRunIso = (setting?.valueJson as { lastRunAt?: string } | null)?.lastRunAt || setting?.value || null;
    if (lastRunIso) {
      const elapsed = now - new Date(lastRunIso).getTime();
      if (Number.isFinite(elapsed) && elapsed < MAINTENANCE_INTERVAL_MS) {
        return { ran: false };
      }
    }

    const [analytics, revisions] = await Promise.all([
      runAnalyticsRollupAndPrune(),
      runRevisionRetentionCleanup(),
    ]);

    const nowIso = new Date(now).toISOString();
    const payload = {
      lastRunAt: nowIso,
      analytics,
      revisions,
    };

    await db
      .insert(siteSettings)
      .values({
        key: MAINTENANCE_SETTING_KEY,
        value: nowIso,
        valueJson: payload,
        updatedAt: new Date(now),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          value: nowIso,
          valueJson: payload,
          updatedAt: new Date(now),
        },
      });

    console.log('[db-maintenance] Daily maintenance complete:', payload);
    return { ran: true, analytics, revisions };
  } catch (err) {
    console.warn('[db-maintenance] Daily maintenance skipped due to error:', err);
    return { ran: false };
  }
}
