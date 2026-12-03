import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface BriefingResponse {
  headline: string;
  highlights: string[];
  opportunities: string[];
  watchouts: string[];
}

function normalizeStringArray(val: unknown, maxItems = 5): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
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

  const rangeLabel = String(body.rangeLabel || `Last ${body.summary.days || 30} Days`).slice(0, 80);

  // Build a compact, strictly anonymized analytics snapshot (zero PII)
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

  const snapshot = {
    rangeLabel,
    summary: body.summary,
    comparison: body.comparison || null,
    peakDay,
    topPages: (Array.isArray(body.topPages) ? body.topPages : []).slice(0, 8).map((p: any) => ({
      path: p.path,
      title: p.page_title,
      views: Number(p.views || 0),
      uniqueVisitors: Number(p.unique_visitors || 0),
    })),
    topCountries: (Array.isArray(body.topCountries) ? body.topCountries : []).slice(0, 8).map((c: any) => ({
      country: c.country,
      visitors: Number(c.visitors || 0),
      views: Number(c.views || 0),
    })),
    referrerSources: (Array.isArray(body.referrerSources) ? body.referrerSources : []).slice(0, 8).map((r: any) => ({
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
      topPages: Array.isArray(a.top_pages) ? a.top_pages.slice(0, 4) : [],
    })),
    aiBotCrawls: (Array.isArray(body.aiBotCrawls) ? body.aiBotCrawls : []).map((b: any) => ({
      bot: b.bot_agent,
      hits: Number(b.crawl_hits || 0),
      pagesCrawled: Number(b.pages_crawled || 0),
    })),
  };

  const systemPrompt = [
    'You are a senior growth and digital analytics advisor for Envint (envintglobal.com), an ESG, sustainability, decarbonization, and responsible investment consulting firm based in India.',
    'Analyze the provided first-party website analytics snapshot and return a crisp, grounded executive briefing.',
    'STRICT RULES:',
    '- Only cite numbers, paths, countries, and AI sources present in the provided JSON. Never invent metrics.',
    '- Keep every bullet concrete, scannable, and under 28 words.',
    '- Return ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "headline": "One crisp executive summary sentence (max 24 words).",',
    '  "highlights": ["3 to 4 data-backed observations citing real numbers/deltas/pages"],',
    '  "opportunities": ["3 actionable recommendations for Envint ESG content, SEO, or AI visibility"],',
    '  "watchouts": ["1 to 2 anomalies, dips, or gaps to monitor"]',
    '}',
  ].join('\n');

  const userPrompt = `Generate an executive analytics briefing for period "${rangeLabel}" from this JSON data:\n${JSON.stringify(snapshot)}`;

  try {
    const result = await generateHybridAi<BriefingResponse>({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      allowFreeTier: true, // Strictly anonymous aggregate analytics — zero PII
      temperature: 0.25,
      maxTokens: 1400,
    });

    const parsed = result.json;
    const headline = typeof parsed?.headline === 'string' && parsed.headline.trim()
      ? parsed.headline.trim()
      : 'Analytics briefing generated for the selected date range.';

    const briefing: BriefingResponse = {
      headline,
      highlights: normalizeStringArray(parsed?.highlights, 4),
      opportunities: normalizeStringArray(parsed?.opportunities, 4),
      watchouts: normalizeStringArray(parsed?.watchouts, 3),
    };

    if (briefing.highlights.length === 0 && briefing.opportunities.length === 0) {
      return NextResponse.json(
        { error: 'AI returned an incomplete briefing. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      briefing,
      meta: {
        provider: result.provider,
        model: result.model,
        keySlot: result.keySlot ?? null,
        fallbackUsed: result.fallbackUsed,
        latencyMs: result.latencyMs,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    console.error('[analytics ai-summary]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to generate AI briefing' },
      { status: 502 }
    );
  }
}
