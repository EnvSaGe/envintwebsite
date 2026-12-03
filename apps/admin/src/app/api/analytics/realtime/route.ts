import { NextRequest, NextResponse } from 'next/server';
import { db, sql } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireRole(['super_admin', 'editor']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawMinutes = parseInt(searchParams.get('minutes') || '30', 10);
  const minutes = Number.isFinite(rawMinutes) ? Math.max(5, Math.min(rawMinutes, 60)) : 30;
  const intervalSql = sql.raw(`${minutes} minutes`);

  try {
    const [summaryRes, activePagesRes, recentEventsRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(DISTINCT visitor_hash)::bigint AS active_visitors,
          COUNT(*)::bigint AS views,
          COUNT(DISTINCT path)::bigint AS active_pages
        FROM pageviews
        WHERE created_at >= NOW() - INTERVAL '${intervalSql}'
          AND device_type != 'bot'
      `),
      db.execute(sql`
        SELECT
          path,
          MAX(page_title) AS page_title,
          COUNT(DISTINCT visitor_hash)::bigint AS active_visitors,
          COUNT(*)::bigint AS views,
          MAX(created_at) AS last_seen
        FROM pageviews
        WHERE created_at >= NOW() - INTERVAL '${intervalSql}'
          AND device_type != 'bot'
        GROUP BY path
        ORDER BY active_visitors DESC, views DESC
        LIMIT 10
      `),
      db.execute(sql`
        SELECT
          id,
          path,
          page_title,
          referrer_source,
          country,
          city,
          device_type,
          created_at
        FROM pageviews
        WHERE created_at >= NOW() - INTERVAL '${intervalSql}'
          AND device_type != 'bot'
        ORDER BY created_at DESC
        LIMIT 30
      `),
    ]);

    const getRows = <T = any>(r: any): T[] => (Array.isArray(r) ? r : (r?.rows ?? []));
    const s = getRows<{ active_visitors?: string | number; views?: string | number; active_pages?: string | number }>(summaryRes)[0];

    return NextResponse.json({
      minutes,
      asOf: new Date().toISOString(),
      summary: {
        activeVisitors: Number(s?.active_visitors ?? 0),
        views: Number(s?.views ?? 0),
        activePages: Number(s?.active_pages ?? 0),
      },
      activePages: getRows(activePagesRes).map((r: any) => ({
        path: r.path,
        pageTitle: r.page_title || null,
        activeVisitors: Number(r.active_visitors ?? 0),
        views: Number(r.views ?? 0),
        lastSeen: r.last_seen instanceof Date ? r.last_seen.toISOString() : String(r.last_seen),
      })),
      recentEvents: getRows(recentEventsRes).map((r: any) => ({
        id: r.id,
        path: r.path,
        pageTitle: r.page_title || null,
        referrerSource: r.referrer_source || 'direct',
        country: r.country || null,
        city: r.city || null,
        deviceType: r.device_type || 'desktop',
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      })),
    });
  } catch (err) {
    console.error('[api/analytics/realtime]', err);
    return NextResponse.json({ error: 'Failed to fetch live activity.' }, { status: 500 });
  }
}
