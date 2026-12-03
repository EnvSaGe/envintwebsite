import { NextRequest, NextResponse } from 'next/server';
import { db, siteSettings, eq } from '@envint/db';
import { requireRole, getCurrentUserInfo } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BRIEFING_SETTINGS_KEY = 'analytics_ai_briefing_cache';
const DAILY_BRIEFING_LIMIT = 15;

export interface DailyQuotaInfo {
  date: string;
  used: number;
  limit: number;
  remaining: number;
}

function getTodayIstDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export interface PriorityActionItem {
  owner: string;
  action: string;
  impact: 'High' | 'Medium';
}

export interface BriefingResponse {
  headline: string;
  executiveSummary: string;
  highlights: string[];
  leadAndConversion: string[];
  opportunities: string[];
  watchouts: string[];
  priorityActions: PriorityActionItem[];
}

export interface StoredAiBriefing {
  rangeKey: string;
  rangeLabel: string;
  startDate: string | null;
  endDate: string | null;
  briefing: BriefingResponse;
  meta: {
    provider: 'openrouter' | 'gemini';
    model: string;
    keySlot: number | null;
    fallbackUsed: boolean;
    latencyMs: number;
    generatedAt: string;
    generatedBy?: string;
  };
}

interface BriefingCachePayload {
  latestRangeKey?: string;
  byRange?: Record<string, StoredAiBriefing>;
  usage?: {
    date: string;
    count: number;
  };
}

function computeQuota(cache: BriefingCachePayload): DailyQuotaInfo {
  const today = getTodayIstDate();
  const used = cache.usage?.date === today ? Math.max(0, Number(cache.usage.count || 0)) : 0;
  return {
    date: today,
    used,
    limit: DAILY_BRIEFING_LIMIT,
    remaining: Math.max(0, DAILY_BRIEFING_LIMIT - used),
  };
}

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function resolveCountryName(code: string): string {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean || clean === 'XX' || clean === 'ZZ' || clean === 'UNKNOWN') return 'Unknown';
  try {
    return regionNames?.of(clean) || clean;
  } catch {
    return clean;
  }
}

function normalizeStringArray(val: unknown, maxItems = 5): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

function normalizePriorityActions(val: unknown): PriorityActionItem[] {
  if (!Array.isArray(val)) return [];
  const out: PriorityActionItem[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const action = typeof obj.action === 'string' ? obj.action.replace(/\s+/g, ' ').trim() : '';
    if (!action) continue;
    const owner = typeof obj.owner === 'string' && obj.owner.trim() ? obj.owner.trim().slice(0, 32) : 'Marketing';
    const rawImpact = String(obj.impact || '').toLowerCase();
    const impact: 'High' | 'Medium' = rawImpact === 'medium' ? 'Medium' : 'High';
    out.push({ owner, action: action.slice(0, 220), impact });
    if (out.length >= 4) break;
  }
  return out;
}

async function readBriefingCache(): Promise<BriefingCachePayload> {
  try {
    const rows = await db
      .select({ valueJson: siteSettings.valueJson })
      .from(siteSettings)
      .where(eq(siteSettings.key, BRIEFING_SETTINGS_KEY))
      .limit(1);
    const raw = rows[0]?.valueJson;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as BriefingCachePayload;
    }
  } catch (err) {
    console.warn('[analytics ai-summary] cache read skipped:', err);
  }
  return {};
}

async function saveBriefingToCache(
  entry: StoredAiBriefing,
  nextUsage: { date: string; count: number }
): Promise<void> {
  try {
    // Store ONLY the single latest briefing (~1.5 KB) + daily usage counter — always replaces previous summary
    const payload: BriefingCachePayload = {
      latestRangeKey: entry.rangeKey,
      byRange: {
        [entry.rangeKey]: entry,
      },
      usage: nextUsage,
    };

    await db
      .insert(siteSettings)
      .values({
        key: BRIEFING_SETTINGS_KEY,
        value: entry.meta.generatedAt,
        valueJson: payload,
        description: 'Latest cached AI Executive Briefing (single-slot overwrite + daily rate limit)',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          value: entry.meta.generatedAt,
          valueJson: payload,
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    console.warn('[analytics ai-summary] cache write failed:', err);
  }
}

/**
 * GET /api/analytics/ai-summary?rangeKey=...
 * Restores the saved AI Executive Briefing for the active range (or falls back to the latest saved briefing)
 * along with the remaining daily quota.
 */
export async function GET(req: NextRequest) {
  try {
    await requireRole(['super_admin', 'editor']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rangeKey = (searchParams.get('rangeKey') || '').trim();
  const cache = await readBriefingCache();
  const quota = computeQuota(cache);
  const byRange = cache.byRange || {};

  if (rangeKey && byRange[rangeKey]) {
    return NextResponse.json({
      saved: byRange[rangeKey],
      isExactRangeMatch: true,
      quota,
    });
  }

  const latest = cache.latestRangeKey ? byRange[cache.latestRangeKey] : null;
  if (latest) {
    return NextResponse.json({
      saved: latest,
      isExactRangeMatch: Boolean(rangeKey && latest.rangeKey === rangeKey),
      quota,
    });
  }

  return NextResponse.json({ saved: null, isExactRangeMatch: false, quota });
}

export async function POST(req: NextRequest) {
  try {
    await requireRole(['super_admin', 'editor']);
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || !body.summary || typeof body.summary !== 'object') {
    return NextResponse.json({ error: 'Analytics summary payload is required.' }, { status: 400 });
  }

  // Enforce daily rate limit (15 triggers/day IST) to protect AI token quota
  const currentCache = await readBriefingCache();
  const currentQuota = computeQuota(currentCache);
  if (currentQuota.remaining <= 0) {
    return NextResponse.json(
      {
        error: `Daily limit reached (${currentQuota.limit}/${currentQuota.limit} AI Executive Briefings used today). Resets at midnight IST.`,
        quota: currentQuota,
      },
      { status: 429 }
    );
  }

  const rangeLabel = String(body.rangeLabel || `Last ${body.summary.days || 30} Days`).slice(0, 80);
  const rangeKey = String(body.rangeKey || `preset:${body.summary.days || 30}`).slice(0, 80);
  const startDate = typeof body.summary.startDate === 'string' ? body.summary.startDate : null;
  const endDate = typeof body.summary.endDate === 'string' ? body.summary.endDate : null;

  // Build a comprehensive, strictly anonymized analytics snapshot (zero PII)
  const dailyTrend: Array<{ date: string; unique_visitors: string; page_views: string }> = Array.isArray(body.dailyTrend)
    ? body.dailyTrend
    : [];
  const peakDay = dailyTrend.reduce(
    (best, d) => {
      const v = Number(d.unique_visitors || 0);
      return v > best.visitors ? { date: d.date, visitors: v, views: Number(d.page_views || 0) } : best;
    },
    { date: 'N/A', visitors: 0, views: 0 }
  );

  const avgDailyVisitors =
    dailyTrend.length > 0
      ? Math.round((dailyTrend.reduce((s, d) => s + Number(d.unique_visitors || 0), 0) / dailyTrend.length) * 10) / 10
      : 0;
  const avgDailyViews =
    dailyTrend.length > 0
      ? Math.round((dailyTrend.reduce((s, d) => s + Number(d.page_views || 0), 0) / dailyTrend.length) * 10) / 10
      : 0;

  // Compare last 7 days vs previous 7 days inside the window when >=14 days are selected
  let recentMomentum: { last7dViews: number; prior7dViews: number; deltaPct: number | null } | null = null;
  if (dailyTrend.length >= 14) {
    const last7 = dailyTrend.slice(-7).reduce((s, d) => s + Number(d.page_views || 0), 0);
    const prior7 = dailyTrend.slice(-14, -7).reduce((s, d) => s + Number(d.page_views || 0), 0);
    recentMomentum = {
      last7dViews: last7,
      prior7dViews: prior7,
      deltaPct: prior7 > 0 ? Math.round(((last7 - prior7) / prior7) * 1000) / 10 : null,
    };
  }

  const totalViewsNum = Number(body.summary.totalViews || 0);
  const uniqueVisitorsNum = Number(body.summary.uniqueVisitors || 0);
  const viewsPerVisitor =
    uniqueVisitorsNum > 0 ? Math.round((totalViewsNum / uniqueVisitorsNum) * 100) / 100 : 0;

  const snapshot = {
    rangeLabel,
    timeframe: { startDate, endDate, days: Number(body.summary.days || 30) },
    summary: {
      totalViews: totalViewsNum,
      uniqueVisitors: uniqueVisitorsNum,
      viewsPerVisitor,
      avgDailyVisitors,
      avgDailyViews,
    },
    comparison: body.comparison || null,
    peakDay,
    recentMomentum,
    funnelAndLeads: body.funnel
      ? {
          totalVisitors: Number(body.funnel.totalVisitors || 0),
          contentVisitors: Number(body.funnel.contentVisitors || 0),
          connectVisitors: Number(body.funnel.connectVisitors || 0),
          connectViews: Number(body.funnel.connectViews || 0),
          totalLeads: Number(body.funnel.totalLeads || 0),
          contactLeads: Number(body.funnel.contactLeads || 0),
          newsletterLeads: Number(body.funnel.newsletterLeads || 0),
          eventLeads: Number(body.funnel.eventLeads || 0),
          previousLeads: Number(body.funnel.previousLeads || 0),
          leadsDeltaPct: body.funnel.leadsDeltaPct ?? null,
          visitorToConnectRatePct: Number(body.funnel.visitorToConnectRate || 0),
          connectToLeadRatePct: Number(body.funnel.connectToLeadRate || 0),
          overallConversionRatePct: Number(body.funnel.overallConversionRate || 0),
          topInquiryTopics: (Array.isArray(body.funnel.leadCategories) ? body.funnel.leadCategories : []).slice(0, 6),
          topPagesInfluencingConnect: (Array.isArray(body.funnel.convertingPages) ? body.funnel.convertingPages : []).slice(0, 6),
          highIntentChannels: (Array.isArray(body.funnel.convertingChannels) ? body.funnel.convertingChannels : []).slice(0, 6),
        }
      : null,
    topPages: (Array.isArray(body.topPages) ? body.topPages : []).slice(0, 12).map((p: any) => ({
      path: p.path,
      title: p.page_title,
      views: Number(p.views || 0),
      uniqueVisitors: Number(p.unique_visitors || 0),
    })),
    topCountries: (Array.isArray(body.topCountries) ? body.topCountries : []).slice(0, 10).map((c: any) => ({
      country: resolveCountryName(c.country),
      code: c.country,
      visitors: Number(c.visitors || 0),
      views: Number(c.views || 0),
    })),
    referrerSources: (Array.isArray(body.referrerSources) ? body.referrerSources : []).slice(0, 10).map((r: any) => ({
      source: r.referrer_source,
      visitors: Number(r.visitors || 0),
      sessions: Number(r.sessions || 0),
    })),
    deviceBreakdown: (Array.isArray(body.deviceBreakdown) ? body.deviceBreakdown : []).map((d: any) => ({
      device: d.device_type,
      visitors: Number(d.visitors || 0),
    })),
    aiReferrals: (Array.isArray(body.aiReferrals) ? body.aiReferrals : []).map((a: any) => ({
      source: a.referrer_source,
      sessions: Number(a.sessions || 0),
      uniqueVisitors: Number(a.unique_visitors || 0),
      topPages: Array.isArray(a.top_pages) ? a.top_pages.slice(0, 5) : [],
    })),
    aiBotCrawls: (Array.isArray(body.aiBotCrawls) ? body.aiBotCrawls : []).map((b: any) => ({
      bot: b.bot_agent,
      hits: Number(b.crawl_hits || 0),
      pagesCrawled: Number(b.pages_crawled || 0),
    })),
  };

  const systemPrompt = [
    'You are a Principal Growth, SEO & Digital Strategy Advisor for Envint (envintglobal.com), a B2B ESG, sustainability, decarbonization, BRSR, and responsible investment consulting firm based in India.',
    'Produce a rich, board-ready Executive Analytics Briefing strictly grounded in the provided JSON data.',
    'STRICT RULES:',
    '1. NEVER invent metrics, URLs, or trends. Every number, percentage, path, country, AI platform, and lead count must come strictly from the JSON.',
    '2. Always write full country names (e.g., "India", "United States", "United Kingdom") instead of 2-letter ISO codes.',
    '3. Make insights genuinely strategic for B2B ESG consulting leadership — connect traffic -> engagement depth (views/visitor) -> /connect intent -> actual lead conversions -> AI search visibility.',
    '4. Cite exact URL paths (e.g., /envision/, /impact/..., /connect) and exact numbers in bullets.',
    '5. Return ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "headline": "One sharp executive headline capturing the single biggest story (max 24 words).",',
    '  "executiveSummary": "2 to 3 crisp sentences synthesizing overall traffic momentum, lead conversion performance, geographic mix, and AI search visibility.",',
    '  "highlights": ["4 to 5 concrete, data-backed traffic, geography, top-page, and engagement depth highlights"],',
    '  "leadAndConversion": ["3 to 4 concrete insights on lead volume, /connect funnel rates, high-intent channels, pages influencing /connect visits, and top inquiry topics"],',
    '  "opportunities": ["4 specific, high-ROI recommendations for Envint ESG content, SEO, conversion optimization, and AI search citations"],',
    '  "watchouts": ["2 to 3 concrete risks, dips, traffic imbalances, or AI crawler gaps to monitor"],',
    '  "priorityActions": [',
    '    {"owner": "Editorial" | "Marketing" | "BD / Sales" | "SEO / Tech", "action": "One concrete action to execute this week citing exact pages/channels", "impact": "High" | "Medium"}',
    '  ]',
    '}',
  ].join('\n');

  const userPrompt = `Generate a comprehensive executive analytics briefing for period "${rangeLabel}" (${startDate || ''} to ${endDate || ''}) from this JSON data:\n${JSON.stringify(snapshot)}`;

  try {
    const [result, currentUser] = await Promise.all([
      generateHybridAi<BriefingResponse>({
        systemPrompt,
        userPrompt,
        jsonMode: true,
        allowFreeTier: true, // Strictly anonymous aggregate analytics — zero PII
        temperature: 0.25,
        maxTokens: 2200,
        openRouterTimeoutMs: 18_000,
      }),
      getCurrentUserInfo().catch(() => null),
    ]);

    const parsed = result.json;
    const headline =
      typeof parsed?.headline === 'string' && parsed.headline.trim()
        ? parsed.headline.trim()
        : 'Analytics briefing generated for the selected date range.';

    const executiveSummary =
      typeof parsed?.executiveSummary === 'string' && parsed.executiveSummary.trim()
        ? parsed.executiveSummary.trim().slice(0, 600)
        : '';

    const briefing: BriefingResponse = {
      headline,
      executiveSummary,
      highlights: normalizeStringArray(parsed?.highlights, 5),
      leadAndConversion: normalizeStringArray(parsed?.leadAndConversion, 4),
      opportunities: normalizeStringArray(parsed?.opportunities, 4),
      watchouts: normalizeStringArray(parsed?.watchouts, 3),
      priorityActions: normalizePriorityActions(parsed?.priorityActions),
    };

    if (briefing.highlights.length === 0 && briefing.opportunities.length === 0) {
      return NextResponse.json(
        { error: 'AI returned an incomplete briefing. Please try again.' },
        { status: 502 }
      );
    }

    const stored: StoredAiBriefing = {
      rangeKey,
      rangeLabel,
      startDate,
      endDate,
      briefing,
      meta: {
        provider: result.provider,
        model: result.model,
        keySlot: result.keySlot ?? null,
        fallbackUsed: result.fallbackUsed,
        latencyMs: result.latencyMs,
        generatedAt: new Date().toISOString(),
        generatedBy: currentUser?.name || undefined,
      },
    };

    const nextUsage = {
      date: currentQuota.date,
      count: currentQuota.used + 1,
    };
    const nextQuota: DailyQuotaInfo = {
      date: nextUsage.date,
      used: nextUsage.count,
      limit: DAILY_BRIEFING_LIMIT,
      remaining: Math.max(0, DAILY_BRIEFING_LIMIT - nextUsage.count),
    };

    await saveBriefingToCache(stored, nextUsage);

    return NextResponse.json({
      ...stored,
      isExactRangeMatch: true,
      quota: nextQuota,
    });
  } catch (err: any) {
    console.error('[analytics ai-summary]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to generate AI briefing' },
      { status: 502 }
    );
  }
}
