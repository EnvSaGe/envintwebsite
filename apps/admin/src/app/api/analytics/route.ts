import { NextRequest, NextResponse } from 'next/server';
import { db, pageviews, sql } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import { ensureRollupsTableExists, maybeRunDailyMaintenance } from '@/lib/db-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let isTableInitialized = false;

async function ensureTableExists() {
  if (isTableInitialized) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "pageviews" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "visitor_hash" varchar(64) NOT NULL,
        "path" varchar(500) NOT NULL,
        "referrer_source" varchar(64) DEFAULT 'direct' NOT NULL,
        "referrer_url" text,
        "country" varchar(2),
        "city" varchar(100),
        "device_type" varchar(20) DEFAULT 'desktop' NOT NULL,
        "bot_agent" varchar(100),
        "page_title" varchar(255),
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_created_at" ON "pageviews" ("created_at")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_visitor_date" ON "pageviews" ("visitor_hash", "created_at")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_referrer_source" ON "pageviews" ("referrer_source")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_path" ON "pageviews" ("path")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_country" ON "pageviews" ("country")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "idx_pageviews_bot_agent" ON "pageviews" ("bot_agent")`);
    isTableInitialized = true;
  } catch (e) {
    console.error('[ensureTableExists]', e);
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;

interface ResolvedDateRange {
  isCustom: boolean;
  days: number;
  startDateStr: string;
  endDateStr: string;
  startIso: string;
  endExclusiveIso: string;
}

function parseIsoDateUtc(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function dateRangeFilter(range: ResolvedDateRange) {
  if (range.isCustom) {
    return sql`"created_at" >= ${range.startIso}::timestamptz AND "created_at" < ${range.endExclusiveIso}::timestamptz`;
  }
  const safeDays = Number.isFinite(range.days) ? Math.max(1, Math.min(Math.floor(range.days), 365)) : 30;
  return sql`"created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays))} days'`;
}

function previousRangeFilter(range: ResolvedDateRange) {
  if (range.isCustom) {
    const startMs = new Date(range.startIso).getTime();
    const spanMs = range.days * 86_400_000;
    const prevStartIso = new Date(startMs - spanMs).toISOString();
    return sql`"created_at" >= ${prevStartIso}::timestamptz AND "created_at" < ${range.startIso}::timestamptz`;
  }
  const safeDays = Number.isFinite(range.days) ? Math.max(1, Math.min(Math.floor(range.days), 365)) : 30;
  return sql`"created_at" >= NOW() - INTERVAL '${sql.raw(String(safeDays * 2))} days' AND "created_at" < NOW() - INTERVAL '${sql.raw(String(safeDays))} days'`;
}

function rollupDateRangeFilter(startDateStr: string, endDateStr: string) {
  return sql`"date" >= ${startDateStr}::date AND "date" <= ${endDateStr}::date`;
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current === 0 ? 0 : null;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export async function GET(req: NextRequest) {
  // Auth guard — any authenticated EDITOR or SUPER_ADMIN can view analytics
  try {
    await requireRole(['super_admin', 'editor']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const startParam = searchParams.get('startDate')?.trim() || '';
  const endParam = searchParams.get('endDate')?.trim() || '';

  let range: ResolvedDateRange;

  if (startParam || endParam) {
    const startDt = parseIsoDateUtc(startParam);
    const endDt = parseIsoDateUtc(endParam);
    if (!startDt || !endDt) {
      return NextResponse.json(
        { error: 'Invalid startDate or endDate. Expected YYYY-MM-DD format.' },
        { status: 400 }
      );
    }
    if (startDt.getTime() > endDt.getTime()) {
      return NextResponse.json(
        { error: 'startDate must be on or before endDate.' },
        { status: 400 }
      );
    }
    const spanDays = Math.floor((endDt.getTime() - startDt.getTime()) / 86_400_000) + 1;
    if (spanDays > MAX_RANGE_DAYS) {
      return NextResponse.json(
        { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days.` },
        { status: 400 }
      );
    }

    const endExclusive = new Date(endDt.getTime() + 86_400_000);
    range = {
      isCustom: true,
      days: spanDays,
      startDateStr: startParam,
      endDateStr: endParam,
      startIso: startDt.toISOString(),
      endExclusiveIso: endExclusive.toISOString(),
    };
  } else {
    const parsedDays = parseInt(searchParams.get('days') || '30', 10);
    const days = Number.isFinite(parsedDays) ? Math.max(1, Math.min(parsedDays, 365)) : 30;
    const now = new Date();
    const endDateStr = now.toISOString().slice(0, 10);
    const startDt = new Date(now);
    startDt.setUTCDate(startDt.getUTCDate() - (days - 1));
    const startDateStr = startDt.toISOString().slice(0, 10);
    range = {
      isCustom: false,
      days,
      startDateStr,
      endDateStr,
      startIso: startDt.toISOString(),
      endExclusiveIso: now.toISOString(),
    };
  }


  try {
    await ensureRollupsTableExists();
    // Opportunistic 24h maintenance (90d analytics rollup/prune + revision retention) — zero cron wakeups
    void maybeRunDailyMaintenance();

    const prevStartDate = (() => {
      const startDt = parseIsoDateUtc(range.startDateStr) || new Date();
      return new Date(startDt.getTime() - range.days * 86_400_000).toISOString().slice(0, 10);
    })();
    const prevEndDate = (() => {
      const startDt = parseIsoDateUtc(range.startDateStr) || new Date();
      return new Date(startDt.getTime() - 86_400_000).toISOString().slice(0, 10);
    })();

    const [
      totalViews,
      uniqueVisitors,
      topPages,
      topCountries,
      referrerSources,
      deviceBreakdown,
      aiReferrals,
      aiBotCrawls,
      dailyTrend,
      previousPeriodStats,
      funnelPageMetrics,
      leadRangeMetrics,
      leadCategoryBreakdown,
      connectJourneyPages,
      connectJourneyChannels,
    ] = await Promise.all([
      // Total page views (raw + rolled-up historical days)
      db.execute(sql`
        SELECT
          (SELECT COUNT(*) FROM pageviews WHERE ${dateRangeFilter(range)} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot')
          AS count
      `),

      // Unique visitors (distinct raw hashes + rolled-up daily uniques)
      db.execute(sql`
        SELECT
          (SELECT COUNT(DISTINCT visitor_hash) FROM pageviews WHERE ${dateRangeFilter(range)} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(unique_visitors), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot')
          AS count
      `),

      // Top 10 pages by views (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT path, page_title, COUNT(*)::bigint AS views, COUNT(DISTINCT visitor_hash)::bigint AS unique_visitors
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type != 'bot'
          GROUP BY path, page_title
          UNION ALL
          SELECT path, NULLIF(page_title, '') AS page_title, SUM(views)::bigint AS views, SUM(unique_visitors)::bigint AS unique_visitors
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot'
          GROUP BY path, NULLIF(page_title, '')
        )
        SELECT
          path,
          MAX(page_title) AS page_title,
          SUM(views) AS views,
          SUM(unique_visitors) AS unique_visitors
        FROM combined
        GROUP BY path
        ORDER BY views DESC
        LIMIT 25
      `),

      // Top 10 countries (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT country, COUNT(DISTINCT visitor_hash)::bigint AS visitors, COUNT(*)::bigint AS views
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type != 'bot' AND country IS NOT NULL AND country != ''
          GROUP BY country
          UNION ALL
          SELECT country, SUM(unique_visitors)::bigint AS visitors, SUM(views)::bigint AS views
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot' AND country != ''
          GROUP BY country
        )
        SELECT country, SUM(visitors) AS visitors, SUM(views) AS views
        FROM combined
        GROUP BY country
        ORDER BY visitors DESC
        LIMIT 10
      `),

      // Referrer sources breakdown (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT referrer_source, COUNT(DISTINCT visitor_hash)::bigint AS visitors, COUNT(*)::bigint AS sessions
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type != 'bot'
          GROUP BY referrer_source
          UNION ALL
          SELECT referrer_source, SUM(unique_visitors)::bigint AS visitors, SUM(views)::bigint AS sessions
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot'
          GROUP BY referrer_source
        )
        SELECT referrer_source, SUM(visitors) AS visitors, SUM(sessions) AS sessions
        FROM combined
        GROUP BY referrer_source
        ORDER BY visitors DESC
      `),

      // Device breakdown (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT device_type, COUNT(DISTINCT visitor_hash)::bigint AS visitors
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type != 'bot'
          GROUP BY device_type
          UNION ALL
          SELECT device_type, SUM(unique_visitors)::bigint AS visitors
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot'
          GROUP BY device_type
        )
        SELECT device_type, SUM(visitors) AS visitors
        FROM combined
        GROUP BY device_type
        ORDER BY visitors DESC
      `),

      // AI search referrals (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT referrer_source, path, COUNT(*)::bigint AS sessions, COUNT(DISTINCT visitor_hash)::bigint AS unique_visitors
          FROM pageviews
          WHERE ${dateRangeFilter(range)}
            AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot')
          GROUP BY referrer_source, path
          UNION ALL
          SELECT referrer_source, path, SUM(views)::bigint AS sessions, SUM(unique_visitors)::bigint AS unique_visitors
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)}
            AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot')
          GROUP BY referrer_source, path
        )
        SELECT
          referrer_source,
          SUM(sessions) AS sessions,
          SUM(unique_visitors) AS unique_visitors,
          array_agg(DISTINCT path ORDER BY path) FILTER (WHERE path IS NOT NULL) AS top_pages
        FROM combined
        GROUP BY referrer_source
        ORDER BY sessions DESC
      `),

      // AI bot crawls (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT bot_agent, path, COUNT(*)::bigint AS crawl_hits, MAX(created_at) AS last_seen
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type = 'bot' AND bot_agent IS NOT NULL AND bot_agent != ''
          GROUP BY bot_agent, path
          UNION ALL
          SELECT bot_agent, path, SUM(views)::bigint AS crawl_hits, MAX(date::timestamptz) AS last_seen
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type = 'bot' AND bot_agent != ''
          GROUP BY bot_agent, path
        )
        SELECT
          bot_agent,
          SUM(crawl_hits) AS crawl_hits,
          COUNT(DISTINCT path) AS pages_crawled,
          MAX(last_seen) AS last_seen
        FROM combined
        GROUP BY bot_agent
        ORDER BY crawl_hits DESC
      `),

      // Daily trend (combined raw + rollups)
      db.execute(sql`
        WITH combined AS (
          SELECT
            DATE_TRUNC('day', created_at)::date AS date,
            COUNT(DISTINCT visitor_hash)::bigint AS unique_visitors,
            COUNT(*)::bigint AS page_views
          FROM pageviews
          WHERE ${dateRangeFilter(range)} AND device_type != 'bot'
          GROUP BY DATE_TRUNC('day', created_at)::date
          UNION ALL
          SELECT
            date,
            SUM(unique_visitors)::bigint AS unique_visitors,
            SUM(views)::bigint AS page_views
          FROM analytics_daily_rollups
          WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot'
          GROUP BY date
        )
        SELECT date, SUM(unique_visitors) AS unique_visitors, SUM(page_views) AS page_views
        FROM combined
        GROUP BY date
        ORDER BY date ASC
      `),

      // Previous equivalent period rollup for period-over-period deltas (combined raw + rollups)
      db.execute(sql`
        SELECT
          (SELECT COUNT(*) FROM pageviews WHERE ${previousRangeFilter(range)} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(prevStartDate, prevEndDate)} AND device_type != 'bot')
            AS prev_views,
          (SELECT COUNT(DISTINCT visitor_hash) FROM pageviews WHERE ${previousRangeFilter(range)} AND device_type != 'bot') +
          (SELECT COALESCE(SUM(unique_visitors), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(prevStartDate, prevEndDate)} AND device_type != 'bot')
            AS prev_visitors,
          (SELECT COUNT(*) FROM pageviews WHERE ${previousRangeFilter(range)} AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot')) +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(prevStartDate, prevEndDate)} AND referrer_source IN ('chatgpt', 'perplexity', 'grok', 'claude', 'gemini', 'copilot'))
            AS prev_ai_sessions,
          (SELECT COUNT(*) FROM pageviews WHERE ${previousRangeFilter(range)} AND device_type = 'bot' AND bot_agent IS NOT NULL) +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(prevStartDate, prevEndDate)} AND device_type = 'bot' AND bot_agent != '')
            AS prev_bot_crawls
      `),

      // Funnel: Engaged content visitors & /connect visitors
      db.execute(sql`
        SELECT
          (SELECT COUNT(DISTINCT visitor_hash) FROM pageviews WHERE ${dateRangeFilter(range)} AND device_type != 'bot' AND path NOT IN ('/', '/connect', '/connect/')) +
          (SELECT COALESCE(SUM(unique_visitors), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot' AND path NOT IN ('/', '/connect', '/connect/'))
            AS content_visitors,
          (SELECT COUNT(DISTINCT visitor_hash) FROM pageviews WHERE ${dateRangeFilter(range)} AND device_type != 'bot' AND (path = '/connect' OR path = '/connect/' OR path LIKE '/connect?%')) +
          (SELECT COALESCE(SUM(unique_visitors), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot' AND (path = '/connect' OR path = '/connect/'))
            AS connect_visitors,
          (SELECT COUNT(*) FROM pageviews WHERE ${dateRangeFilter(range)} AND device_type != 'bot' AND (path = '/connect' OR path = '/connect/' OR path LIKE '/connect?%')) +
          (SELECT COALESCE(SUM(views), 0) FROM analytics_daily_rollups WHERE ${rollupDateRangeFilter(range.startDateStr, range.endDateStr)} AND device_type != 'bot' AND (path = '/connect' OR path = '/connect/'))
            AS connect_views
      `),

      // Lead submissions in current & previous range
      db.execute(sql`
        SELECT
          (SELECT COUNT(*) FROM lead_submissions WHERE ${dateRangeFilter(range)}) AS total_leads,
          (SELECT COUNT(*) FROM lead_submissions WHERE ${dateRangeFilter(range)} AND form_type = 'CONTACT') AS contact_leads,
          (SELECT COUNT(*) FROM lead_submissions WHERE ${dateRangeFilter(range)} AND form_type = 'NEWSLETTER_ESQ') AS newsletter_leads,
          (SELECT COUNT(*) FROM lead_submissions WHERE ${dateRangeFilter(range)} AND form_type = 'EVENT_GBC') AS event_leads,
          (SELECT COUNT(*) FROM lead_submissions WHERE ${previousRangeFilter(range)}) AS prev_total_leads
      `),

      // Lead inquiry categories in selected range
      db.execute(sql`
        SELECT COALESCE(NULLIF(TRIM(category), ''), form_type) AS label, COUNT(*)::bigint AS count
        FROM lead_submissions
        WHERE ${dateRangeFilter(range)}
        GROUP BY 1
        ORDER BY count DESC
        LIMIT 8
      `),

      // Attribution: Top content pages visited by visitors who also visited /connect
      db.execute(sql`
        WITH connect_sessions AS (
          SELECT DISTINCT visitor_hash
          FROM pageviews
          WHERE ${dateRangeFilter(range)}
            AND device_type != 'bot'
            AND (path = '/connect' OR path = '/connect/' OR path LIKE '/connect?%')
        )
        SELECT
          p.path,
          MAX(p.page_title) AS page_title,
          COUNT(DISTINCT p.visitor_hash)::bigint AS visitors,
          COUNT(*)::bigint AS views
        FROM pageviews p
        INNER JOIN connect_sessions c ON c.visitor_hash = p.visitor_hash
        WHERE ${dateRangeFilter(range)}
          AND p.device_type != 'bot'
          AND p.path NOT IN ('/connect', '/connect/')
        GROUP BY p.path
        ORDER BY visitors DESC, views DESC
        LIMIT 8
      `),

      // Attribution: Top referrer channels of visitors who visited /connect
      db.execute(sql`
        WITH connect_sessions AS (
          SELECT DISTINCT visitor_hash
          FROM pageviews
          WHERE ${dateRangeFilter(range)}
            AND device_type != 'bot'
            AND (path = '/connect' OR path = '/connect/' OR path LIKE '/connect?%')
        )
        SELECT
          p.referrer_source,
          COUNT(DISTINCT p.visitor_hash)::bigint AS visitors
        FROM pageviews p
        INNER JOIN connect_sessions c ON c.visitor_hash = p.visitor_hash
        WHERE ${dateRangeFilter(range)}
          AND p.device_type != 'bot'
        GROUP BY p.referrer_source
        ORDER BY visitors DESC
        LIMIT 8
      `),
    ]);

    const getRows = <T = any>(r: any): T[] => (Array.isArray(r) ? r : (r?.rows ?? []));
    const totalViewsRows = getRows<{ count?: string | number }>(totalViews);
    const uniqueVisitorsRows = getRows<{ count?: string | number }>(uniqueVisitors);
    const aiReferralRows = getRows<{ sessions?: string | number }>(aiReferrals);
    const aiBotRows = getRows<{ crawl_hits?: string | number }>(aiBotCrawls);
    const prevRows = getRows<{
      prev_views?: string | number;
      prev_visitors?: string | number;
      prev_ai_sessions?: string | number;
      prev_bot_crawls?: string | number;
    }>(previousPeriodStats);

    const currentViews = Number(totalViewsRows[0]?.count ?? 0);
    const currentVisitors = Number(uniqueVisitorsRows[0]?.count ?? 0);
    const currentAISessions = aiReferralRows.reduce((s, r) => s + Number(r.sessions ?? 0), 0);
    const currentBotCrawls = aiBotRows.reduce((s, r) => s + Number(r.crawl_hits ?? 0), 0);

    const prevViews = Number(prevRows[0]?.prev_views ?? 0);
    const prevVisitors = Number(prevRows[0]?.prev_visitors ?? 0);
    const prevAISessions = Number(prevRows[0]?.prev_ai_sessions ?? 0);
    const prevBotCrawls = Number(prevRows[0]?.prev_bot_crawls ?? 0);

    const funnelPageRow = getRows<{
      content_visitors?: string | number;
      connect_visitors?: string | number;
      connect_views?: string | number;
    }>(funnelPageMetrics)[0];

    const leadMetricRow = getRows<{
      total_leads?: string | number;
      contact_leads?: string | number;
      newsletter_leads?: string | number;
      event_leads?: string | number;
      prev_total_leads?: string | number;
    }>(leadRangeMetrics)[0];

    const contentVisitors = Math.min(currentVisitors, Number(funnelPageRow?.content_visitors ?? 0));
    const connectVisitors = Number(funnelPageRow?.connect_visitors ?? 0);
    const connectViews = Number(funnelPageRow?.connect_views ?? 0);
    const totalLeads = Number(leadMetricRow?.total_leads ?? 0);
    const contactLeads = Number(leadMetricRow?.contact_leads ?? 0);
    const newsletterLeads = Number(leadMetricRow?.newsletter_leads ?? 0);
    const eventLeads = Number(leadMetricRow?.event_leads ?? 0);
    const prevTotalLeads = Number(leadMetricRow?.prev_total_leads ?? 0);

    const visitorToConnectRate =
      currentVisitors > 0 ? Math.round((connectVisitors / currentVisitors) * 10000) / 100 : 0;
    const connectToLeadRate =
      connectVisitors > 0 ? Math.round((totalLeads / connectVisitors) * 10000) / 100 : 0;
    const overallConversionRate =
      currentVisitors > 0 ? Math.round((totalLeads / currentVisitors) * 10000) / 100 : 0;

    const rawDailyTrend = getRows<{ date: string | Date; unique_visitors?: string | number; page_views?: string | number }>(dailyTrend);
    const dateMap = new Map<string, { unique_visitors: string; page_views: string }>();
    for (const row of rawDailyTrend) {
      const dStr = typeof row.date === 'string' ? row.date.slice(0, 10) : new Date(row.date).toISOString().slice(0, 10);
      dateMap.set(dStr, {
        unique_visitors: String(row.unique_visitors || 0),
        page_views: String(row.page_views || 0),
      });
    }

    const filledDailyTrend: Array<{ date: string; unique_visitors: string; page_views: string }> = [];
    if (range.isCustom) {
      const cursor = parseIsoDateUtc(range.startDateStr)!;
      for (let i = 0; i < range.days; i++) {
        const d = new Date(cursor.getTime() + i * 86_400_000);
        const dStr = d.toISOString().slice(0, 10);
        const existing = dateMap.get(dStr);
        filledDailyTrend.push({
          date: dStr,
          unique_visitors: existing?.unique_visitors ?? '0',
          page_views: existing?.page_views ?? '0',
        });
      }
    } else {
      const now = new Date();
      for (let i = range.days - 1; i >= 0; i--) {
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
      summary: {
        totalViews: currentViews,
        uniqueVisitors: currentVisitors,
        days: range.days,
        startDate: range.startDateStr,
        endDate: range.endDateStr,
      },
      comparison: {
        previousViews: prevViews,
        previousVisitors: prevVisitors,
        previousAISessions: prevAISessions,
        previousBotCrawls: prevBotCrawls,
        viewsDeltaPct: calcDeltaPct(currentViews, prevViews),
        visitorsDeltaPct: calcDeltaPct(currentVisitors, prevVisitors),
        aiSessionsDeltaPct: calcDeltaPct(currentAISessions, prevAISessions),
        botCrawlsDeltaPct: calcDeltaPct(currentBotCrawls, prevBotCrawls),
        previousStartDate: prevStartDate,
        previousEndDate: prevEndDate,
      },
      topPages: getRows(topPages),
      topCountries: getRows(topCountries),
      referrerSources: getRows(referrerSources),
      deviceBreakdown: getRows(deviceBreakdown),
      aiReferrals: aiReferralRows,
      aiBotCrawls: aiBotRows,
      dailyTrend: filledDailyTrend,
      funnel: {
        totalVisitors: currentVisitors,
        contentVisitors,
        connectVisitors,
        connectViews,
        totalLeads,
        contactLeads,
        newsletterLeads,
        eventLeads,
        previousLeads: prevTotalLeads,
        leadsDeltaPct: calcDeltaPct(totalLeads, prevTotalLeads),
        visitorToConnectRate,
        connectToLeadRate,
        overallConversionRate,
        leadCategories: getRows<{ label: string; count: string | number }>(leadCategoryBreakdown).map((r) => ({
          label: r.label,
          count: Number(r.count ?? 0),
        })),
        convertingPages: getRows<{ path: string; page_title: string | null; visitors: string | number; views: string | number }>(connectJourneyPages).map((r) => ({
          path: r.path,
          page_title: r.page_title,
          visitors: Number(r.visitors ?? 0),
          views: Number(r.views ?? 0),
        })),
        convertingChannels: getRows<{ referrer_source: string; visitors: string | number }>(connectJourneyChannels).map((r) => ({
          referrer_source: r.referrer_source,
          visitors: Number(r.visitors ?? 0),
        })),
      },
    });
  } catch (err) {
    console.error('[analytics api]', err);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
