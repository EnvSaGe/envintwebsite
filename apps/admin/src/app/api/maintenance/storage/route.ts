import { NextResponse } from 'next/server';
import { db, siteSettings, eq, sql } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import {
  runAnalyticsRollupAndPrune,
  runRevisionRetentionCleanup,
  ensureRollupsTableExists,
} from '@/lib/db-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractRows<T = any>(res: any): T[] {
  return Array.isArray(res) ? res : (res?.rows ?? []);
}

/**
 * GET /api/maintenance/storage
 * Returns current Neon database storage usage and top table sizes (super_admin only).
 */
export async function GET() {
  try {
    await requireRole(['super_admin']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureRollupsTableExists();
    const [dbSizeRes, tablesRes, lastRunRows] = await Promise.all([
      db.execute(sql`
        SELECT
          pg_size_pretty(pg_database_size(current_database())) AS db_size,
          pg_database_size(current_database()) AS db_bytes
      `),
      db.execute(sql`
        SELECT
          relname AS table_name,
          n_live_tup AS est_rows,
          pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
          pg_total_relation_size(relid) AS total_bytes
        FROM pg_stat_user_tables
        ORDER BY pg_total_relation_size(relid) DESC
        LIMIT 12
      `),
      db
        .select({ value: siteSettings.value, valueJson: siteSettings.valueJson })
        .from(siteSettings)
        .where(eq(siteSettings.key, 'db_maintenance_last_run'))
        .limit(1),
    ]);

    const dbRow = extractRows<{ db_size?: string; db_bytes?: string | number }>(dbSizeRes)[0];
    const dbBytes = Number(dbRow?.db_bytes ?? 0);
    const freeTierLimitBytes = 512 * 1024 * 1024;
    const lastRunRow = lastRunRows[0];
    const lastRunJson = (lastRunRow?.valueJson as Record<string, any> | null) || null;
    const lastMaintenanceAt =
      (typeof lastRunJson?.lastRunAt === 'string' && lastRunJson.lastRunAt) ||
      lastRunRow?.value ||
      null;

    return NextResponse.json({
      databaseSize: dbRow?.db_size ?? 'Unknown',
      databaseBytes: dbBytes,
      freeTierLimitBytes,
      freeTierUsedPct: Math.round((dbBytes / freeTierLimitBytes) * 1000) / 10,
      lastMaintenanceAt,
      tables: extractRows(tablesRes),
    });
  } catch (err: any) {
    console.error('[maintenance/storage GET]', err);
    return NextResponse.json({ error: err?.message || 'Failed to inspect storage' }, { status: 500 });
  }
}

/**
 * POST /api/maintenance/storage
 * Manually triggers 90-day analytics rollup + prune and page_revisions retention cleanup (super_admin only).
 */
export async function POST() {
  try {
    await requireRole(['super_admin']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [analytics, revisions] = await Promise.all([
      runAnalyticsRollupAndPrune(),
      runRevisionRetentionCleanup(),
    ]);

    return NextResponse.json({
      ok: true,
      analytics,
      revisions,
      executedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[maintenance/storage POST]', err);
    return NextResponse.json({ error: err?.message || 'Maintenance failed' }, { status: 500 });
  }
}
