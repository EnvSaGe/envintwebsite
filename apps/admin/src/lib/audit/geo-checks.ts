import { db, pageviews, gte, sql } from '@envint/db';
import type { AuditContentType, AuditIssue, AuditedContentItem, GeoTelemetrySummary } from './types';
import { normalizeRoutePath } from './html-and-block-parser';

const AI_BOT_AGENTS = new Set([
  'GPTBot',
  'ChatGPT',
  'OAI-SearchBot',
  'Google-Extended',
  'PerplexityBot',
  'ClaudeBot',
  'Anthropic',
  'YouBot',
  'GrokBot',
  'Applebot',
  'cohere-ai',
]);

const AI_REFERRER_SOURCES = new Set(['chatgpt', 'perplexity', 'claude', 'copilot', 'grok', 'gemini']);

export interface GeoTelemetryLookup {
  summary: GeoTelemetrySummary;
  crawlsByPath: Map<string, number>;
  referralsByPath: Map<string, number>;
}

/**
 * Queries first-party `pageviews` table for AI crawler coverage & AI referral performance
 * over the past `windowDays` days. Never throws — returns clean empty telemetry if table is empty.
 */
export async function loadGeoAiTelemetry(windowDays = 30): Promise<GeoTelemetryLookup> {
  const crawlsByPath = new Map<string, number>();
  const referralsByPath = new Map<string, number>();

  const empty: GeoTelemetryLookup = {
    summary: {
      windowDays,
      totalAiBotCrawls: 0,
      totalAiReferrals: 0,
      botsBreakdown: [],
      referrersBreakdown: [],
      topAiCrawledPages: [],
      topAiReferredPages: [],
      crawledWithIssuesCount: 0,
      uncrawledImportantPagesCount: 0,
    },
    crawlsByPath,
    referralsByPath,
  };

  try {
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    const rows = await db
      .select({
        path: pageviews.path,
        botAgent: pageviews.botAgent,
        referrerSource: pageviews.referrerSource,
        cnt: sql<number>`count(*)::int`,
      })
      .from(pageviews)
      .where(gte(pageviews.createdAt, since))
      .groupBy(pageviews.path, pageviews.botAgent, pageviews.referrerSource);

    const botTotals = new Map<string, { crawls: number; pages: Set<string> }>();
    const refTotals = new Map<string, number>();
    const pageBotDetails = new Map<string, { crawls: number; bots: Set<string> }>();
    const pageRefDetails = new Map<string, { visits: number; sources: Set<string> }>();

    let totalAiBotCrawls = 0;
    let totalAiReferrals = 0;

    for (const r of rows) {
      const normPath = normalizeRoutePath(r.path || '/');
      const count = Number(r.cnt || 0);
      if (count <= 0) continue;

      if (r.botAgent && (AI_BOT_AGENTS.has(r.botAgent) || /gpt|claude|perplexity|anthropic|cohere|grok|google-extended/i.test(r.botAgent))) {
        totalAiBotCrawls += count;
        crawlsByPath.set(normPath, (crawlsByPath.get(normPath) || 0) + count);

        const bt = botTotals.get(r.botAgent) || { crawls: 0, pages: new Set<string>() };
        bt.crawls += count;
        bt.pages.add(normPath);
        botTotals.set(r.botAgent, bt);

        const pb = pageBotDetails.get(normPath) || { crawls: 0, bots: new Set<string>() };
        pb.crawls += count;
        pb.bots.add(r.botAgent);
        pageBotDetails.set(normPath, pb);
      }

      if (r.referrerSource && AI_REFERRER_SOURCES.has(r.referrerSource.toLowerCase())) {
        const src = r.referrerSource.toLowerCase();
        totalAiReferrals += count;
        referralsByPath.set(normPath, (referralsByPath.get(normPath) || 0) + count);
        refTotals.set(src, (refTotals.get(src) || 0) + count);

        const pr = pageRefDetails.get(normPath) || { visits: 0, sources: new Set<string>() };
        pr.visits += count;
        pr.sources.add(src);
        pageRefDetails.set(normPath, pr);
      }
    }

    const botsBreakdown = Array.from(botTotals.entries())
      .map(([botAgent, info]) => ({ botAgent, crawls: info.crawls, uniquePages: info.pages.size }))
      .sort((a, b) => b.crawls - a.crawls);

    const referrersBreakdown = Array.from(refTotals.entries())
      .map(([source, visits]) => ({ source, visits }))
      .sort((a, b) => b.visits - a.visits);

    const topAiCrawledPages = Array.from(pageBotDetails.entries())
      .map(([path, info]) => ({ path, crawls: info.crawls, bots: Array.from(info.bots) }))
      .sort((a, b) => b.crawls - a.crawls)
      .slice(0, 25);

    const topAiReferredPages = Array.from(pageRefDetails.entries())
      .map(([path, info]) => ({ path, visits: info.visits, sources: Array.from(info.sources) }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 25);

    return {
      summary: {
        windowDays,
        totalAiBotCrawls,
        totalAiReferrals,
        botsBreakdown,
        referrersBreakdown,
        topAiCrawledPages,
        topAiReferredPages,
        crawledWithIssuesCount: 0,
        uncrawledImportantPagesCount: 0,
      },
      crawlsByPath,
      referralsByPath,
    };
  } catch (err) {
    console.warn('[audit/geo-checks] pageviews telemetry unavailable:', err);
    return empty;
  }
}

export function runGeoEeatChecks(params: {
  contentType: AuditContentType;
  path: string;
  updatedAt: string | null;
  authorId: string | null;
  authorName: string | null;
  authorHasLinkedin: boolean;
  bioLength?: number;
  roleTitle?: string | null;
  avatarUrl?: string | null;
  numberCount: number;
  frameworksFound: string[];
  wordCount: number;
}): { issues: AuditIssue[]; isStale: boolean } {
  const issues: AuditIssue[] = [];

  // 1. Freshness check (>12 months since updatedAt)
  let isStale = false;
  if (params.updatedAt) {
    const ageDays = (Date.now() - Date.parse(params.updatedAt)) / (1000 * 60 * 60 * 24);
    if (ageDays > 365 && (params.contentType === 'insight' || params.contentType === 'service')) {
      isStale = true;
      issues.push({
        code: 'stale_content',
        severity: 'info',
        category: 'geo',
        message: `Content not updated in ${Math.floor(ageDays / 30)} months (refresh for AI recency)`,
      });
    }
  }

  // 2. Author attribution & E-E-A-T
  if (params.contentType === 'insight') {
    if (!params.authorId) {
      issues.push({
        code: 'missing_author',
        severity: 'warning',
        category: 'geo',
        message: 'Insight missing linked team author (defaults generically to Envint)',
      });
    } else if (!params.authorHasLinkedin) {
      issues.push({
        code: 'author_incomplete_profile',
        severity: 'info',
        category: 'geo',
        message: `Author "${params.authorName || 'Linked'}" missing LinkedIn sameAs URL`,
      });
    }
  }

  if (params.contentType === 'team-member') {
    const missingBits: string[] = [];
    if (!params.roleTitle?.trim()) missingBits.push('roleTitle');
    if (!params.avatarUrl?.trim()) missingBits.push('avatar');
    if (!params.authorHasLinkedin) missingBits.push('LinkedIn URL');
    if ((params.bioLength || 0) < 80) missingBits.push('detailed bio');
    if (missingBits.length > 0) {
      issues.push({
        code: 'author_incomplete_profile',
        severity: 'warning',
        category: 'geo',
        message: `E-E-A-T profile incomplete (missing ${missingBits.join(', ')})`,
      });
    }
  }

  // 3. Citability signals on editorial content
  if ((params.contentType === 'insight' || params.contentType === 'case-study') && params.wordCount >= 200) {
    if (params.numberCount < 2 && params.frameworksFound.length === 0) {
      issues.push({
        code: 'low_citability',
        severity: 'info',
        category: 'geo',
        message: 'Low AI citability: add concrete statistics or named ESG frameworks (BRSR, SBTi, IFC, CSRD)',
      });
    }
  }

  return { issues, isStale };
}

/**
 * Correlates live AI bot crawl telemetry with content health to flag high-priority pages
 * that AI bots actively crawl while they still contain SEO/AEO/broken-link errors.
 */
export function correlateAiTelemetry(items: AuditedContentItem[], telemetry: GeoTelemetrySummary): void {
  let crawledWithIssues = 0;
  let uncrawledImportant = 0;

  for (const item of items) {
    const hasCriticalOrWarn = item.issues.some((i) => i.severity === 'error' || i.severity === 'warning');
    if (item.aiCrawlCount30d > 0 && hasCriticalOrWarn) {
      crawledWithIssues += 1;
      item.issues.push({
        code: 'ai_crawled_with_issues',
        severity: 'warning',
        category: 'geo',
        message: `Actively crawled by AI bots (${item.aiCrawlCount30d} hits/30d) while having open SEO/link issues`,
      });
    } else if (
      telemetry.totalAiBotCrawls > 0 &&
      item.aiCrawlCount30d === 0 &&
      !item.noIndex &&
      (item.contentType === 'service' || item.contentType === 'insight')
    ) {
      uncrawledImportant += 1;
    }
  }

  telemetry.crawledWithIssuesCount = crawledWithIssues;
  telemetry.uncrawledImportantPagesCount = uncrawledImportant;
}
