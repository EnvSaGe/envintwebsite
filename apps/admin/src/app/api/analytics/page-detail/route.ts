import { NextRequest, NextResponse } from 'next/server';
import { db, sql } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import { ensureRollupsTableExists } from '@/lib/db-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;

function parseIsoDateUtc(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

export async function GET(req: NextRequest) {
  try {
    await requireRole(['super_admin', 'editor']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawPath = (searchParams.get('path') || '').trim();
  if (!rawPath || !rawPath.startsWith('/') || rawPath.length > 500) {
    return NextResponse.json({ error: 'A valid page path starting with "/" is required.' }, { status: 400 });
  }

  // Match both "/slug" and "/slug/" cleanly
  const cleanNoTrail = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');
  const withTrail = cleanNoTrail === '/' ? '/' : `${cleanNoTrail}/`;

  const startParam = searchParams.get('startDate')?.trim() || '';
  const endParam = searchParams.get('endDate')?.trim() || '';

  let isCustom = false;
  let days = 30;
  let startDateStr = '';
  let endDateStr = '';
  let startIso = '';
  let endExclusiveIso = '';

  if (startParam || endParam) {
    const startDt = parseIsoDateUtc(startParam);
    const endDt = parseIsoDateUtc(endParam);
    if (!startDt || !endDt || startDt.getTime() > endDt.getTime()) {
      return NextResponse.json({ error: 'Invalid startDate or endDate.' }, { status: 400 });
    }
    const spanDays = Math.floor((endDt.getTime() - startDt.getTime()) / 86_400_000) + 1;
    if (spanDays > MAX_RANGE_DAYS) {
      return NextResponse.json({ error: `Range cannot exceed ${MAX_RANGE_DAYS} days.` }, { status: 400 });
    }
    isCustom = true;
    days = spanDays;
    startDateStr = startParam;
    endDateStr = endParam;
    startIso = startDt.toISOString();
    endExclusiveIso = new Date(endDt.getTime() + 86_400_000).toISOString();
  } else {
    const parsedDays = parseInt(searchParams.get('days') || '30', 10);
    days = Number.isFinite(parsedDays) ? Math.max(1, Math.min(parsedDays, 365)) : 30;
    const now = new Date();
    endDateStr = now.toISOString().slice(0, 10);
    const startDt = new Date(now);
    startDt.setUTCDate(startDt.getUTCDate() - (days - 1));
    startDateStr = startDt.toISOString().slice(0, 10);
  }

  const rawDateFilter = isCustom
    ? sql`"created_at" >= ${startIso}::timestamptz AND "created_at" < ${endExclusiveIso}::timestamptz`
    : sql`"created_at" >= NOW() - INTERVAL '${sql.raw(String(days))} days'`;

  const rollupDateFilter = sql`"date" >= ${startDateStr}::date AND "date" <= ${endDateStr}::date`;
  const pathFilter = sql`("path" = ${cleanNoTrail} OR "path" = ${withTrail})`;

  try {
    await ensureRollupsTableExists();

    const [summaryRes, dailyRes, referrersRes, countriesRes, devicesRes] = await Promise.all([
      db.execute(sql`
        SELECT
          (SELECT COUNT(*) FROM pageviews WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot')
            AS views,
          (SELECT COUNT(DISTINCT visitor_hash) FROM pageviews WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(unique_visitors), 0) FROM analytics_daily_rollups WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot')
            AS unique_visitors,
          (SELECT COUNT(*) FROM pageviews WHERE ${rawDateFilter} AND ${pathFilter} AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot')) +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateFilter} AND ${pathFilter} AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot'))
            AS ai_sessions,
          (SELECT COUNT(*) FROM pageviews WHERE ${rawDateFilter} AND ${pathFilter} AND device_type = 'bot' AND bot_agent IS NOT NULL) +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type = 'bot' AND bot_agent != '')
            AS bot_crawls,
          (SELECT MAX(page_title) FROM pageviews WHERE ${rawDateFilter} AND ${pathFilter} AND page_title IS NOT NULL)
            AS page_title
      `),
      db.execute(sql`
        WITH combined AS (
          SELECT DATE_TRUNC('day', created_at)::date AS date, COUNT(DISTINCT visitor_hash)::bigint AS unique_visitors, COUNT(*)::bigint AS page_views
          FROM pageviews
          WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY DATE_TRUNC('day', created_at)::date
          UNION ALL
          SELECT date, SUM(unique_visitors)::bigint AS unique_visitors, SUM(views)::bigint AS page_views
          FROM analytics_daily_rollups
          WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY date
        )
        SELECT date, SUM(unique_visitors) AS unique_visitors, SUM(page_views) AS page_views
        FROM combined
        GROUP BY date
        ORDER BY date ASC
      `),
      db.execute(sql`
        WITH combined AS (
          SELECT referrer_source, COUNT(DISTINCT visitor_hash)::bigint AS visitors, COUNT(*)::bigint AS views
          FROM pageviews
          WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY referrer_source
          UNION ALL
          SELECT referrer_source, SUM(unique_visitors)::bigint AS visitors, SUM(views)::bigint AS views
          FROM analytics_daily_rollups
          WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY referrer_source
        )
        SELECT referrer_source, SUM(visitors) AS visitors, SUM(views) AS views
        FROM combined
        GROUP BY referrer_source
        ORDER BY visitors DESC
        LIMIT 10
      `),
      db.execute(sql`
        WITH combined AS (
          SELECT country, COUNT(DISTINCT visitor_hash)::bigint AS visitors, COUNT(*)::bigint AS views
          FROM pageviews
          WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot' AND country IS NOT NULL AND country != ''
          GROUP BY country
          UNION ALL
          SELECT country, SUM(unique_visitors)::bigint AS visitors, SUM(views)::bigint AS views
          FROM analytics_daily_rollups
          WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot' AND country != ''
          GROUP BY country
        )
        SELECT country, SUM(visitors) AS visitors, SUM(views) AS views
        FROM combined
        GROUP BY country
        ORDER BY visitors DESC
        LIMIT 10
      `),
      db.execute(sql`
        WITH combined AS (
          SELECT device_type, COUNT(DISTINCT visitor_hash)::bigint AS visitors
          FROM pageviews
          WHERE ${rawDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY device_type
          UNION ALL
          SELECT device_type, SUM(unique_visitors)::bigint AS visitors
          FROM analytics_daily_rollups
          WHERE ${rollupDateFilter} AND ${pathFilter} AND device_type != 'bot'
          GROUP BY device_type
        )
        SELECT device_type, SUM(visitors) AS visitors
        FROM combined
        GROUP BY device_type
        ORDER BY visitors DESC
      `),
    ]);

    const getRows = <T = any>(r: any): T[] => (Array.isArray(r) ? r : (r?.rows ?? []));
    const s = getRows<any>(summaryRes)[0] || {};

    const dateMap = new Map<string, { unique_visitors: string; page_views: string }>();
    for (const row of getRows<any>(dailyRes)) {
      const dStr = typeof row.date === 'string' ? row.date.slice(0, 10) : new Date(row.date).toISOString().slice(0, 10);
      dateMap.set(dStr, {
        unique_visitors: String(row.unique_visitors || 0),
        page_views: String(row.page_views || 0),
      });
    }

    const filledDailyTrend: Array<{ date: string; unique_visitors: string; page_views: string }> = [];
    if (isCustom) {
      const cursor = parseIsoDateUtc(startDateStr)!;
      for (let i = 0; i < days; i++) {
        const dStr = new Date(cursor.getTime() + i * 86_400_000).toISOString().slice(0, 10);
        const existing = dateMap.get(dStr);
        filledDailyTrend.push({
          date: dStr,
          unique_visitors: existing?.unique_visitors ?? '0',
          page_views: existing?.page_views ?? '0',
        });
      }
    } else {
      const now = new Date();
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dStr = d.toISOString().slice(0, 10);
        const existing = dateMap.get(dStr);
        filledDailyTrend.push({
          date: dStr,
          unique_visitors: existing?.unique_visitors ?? '0',
          page_views: existing?.page_views ?? '0',
        });
      }
    }

    return NextResponse.json({
      path: cleanNoTrail,
      pageTitle: s.page_title || null,
      days,
      startDate: startDateStr,
      endDate: endDateStr,
      summary: {
        views: Number(s.views ?? 0),
        uniqueVisitors: Number(s.unique_visitors ?? 0),
        aiSessions: Number(s.ai_sessions ?? 0),
        botCrawls: Number(s.bot_crawls ?? 0),
      },
      dailyTrend: filledDailyTrend,
      topReferrers: getRows(referrersRes).map((r: any) => ({
        referrerSource: r.referrer_source,
        visitors: Number(r.visitors ?? 0),
        views: Number(r.views ?? 0),
      })),
      topCountries: getRows(countriesRes).map((r: any) => ({
        country: r.country,
        visitors: Number(r.visitors ?? 0),
        views: Number(r.views ?? 0),
      })),
      deviceBreakdown: getRows(devicesRes).map((r: any) => ({
        deviceType: r.device_type,
        visitors: Number(r.visitors ?? 0),
      })),
    });
  } catch (err) {
    console.error('[api/analytics/page-detail]', err);
    return NextResponse.json({ error: 'Failed to load page analytics.' }, { status: 500 });
  }
}
