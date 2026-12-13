import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';

// Known AI crawler user-agent patterns
const AI_BOT_PATTERNS: Record<string, string> = {
  GPTBot: 'GPTBot',
  ChatGPT: 'ChatGPT',
  'Google-Extended': 'Google-Extended',
  PerplexityBot: 'PerplexityBot',
  ClaudeBot: 'ClaudeBot',
  Anthropic: 'Anthropic',
  YouBot: 'YouBot',
  GrokBot: 'GrokBot',
  Applebot: 'Applebot',
  'cohere-ai': 'cohere-ai',
};

// Normalize explicit UTM source values into canonical analytics channels
function classifyUtmSource(utmSource: string | null | undefined): string | null {
  if (!utmSource) return null;
  const s = utmSource.toLowerCase().trim();
  if (!s) return null;
  if (s === 'linkedin' || s === 'li' || s === 'lnkd' || s.includes('linkedin')) return 'linkedin';
  if (s.includes('chatgpt') || s.includes('openai')) return 'chatgpt';
  if (s.includes('perplexity')) return 'perplexity';
  if (s.includes('claude') || s.includes('anthropic')) return 'claude';
  if (s.includes('copilot') || s.includes('bing')) return 'copilot';
  if (s.includes('gemini')) return 'gemini';
  if (s.includes('grok')) return 'grok';
  if (s.includes('google')) return 'google';
  if (s === 'twitter' || s === 'x' || s === 't.co') return 'twitter';
  if (s.includes('instagram') || s.includes('facebook') || s.includes('whatsapp') || s === 'social') return 'social';
  if (s.includes('email') || s.includes('newsletter') || s.includes('mail')) return 'newsletter';
  return null;
}

// Map referrer hostnames + UTM source + LinkedIn in-app browser UA to normalized source names
function classifyReferrer(
  referrerUrl: string | null,
  utmSource?: string | null,
  userAgent?: string | null,
): string {
  // 1. Explicit UTM source wins (reliable even when mobile apps strip HTTP referrers)
  const fromUtm = classifyUtmSource(utmSource);
  if (fromUtm) return fromUtm;

  // 2. Check HTTP referrer hostname (including lnkd.in LinkedIn shortener & licdn.com)
  if (referrerUrl) {
    try {
      const host = new URL(referrerUrl).hostname.toLowerCase().replace(/^www\./, '');
      if (host.includes('chatgpt.com') || host.includes('chat.openai.com')) return 'chatgpt';
      if (host.includes('perplexity.ai')) return 'perplexity';
      if (host.includes('claude.ai')) return 'claude';
      if (host.includes('copilot.microsoft.com') || host.includes('bing.com')) return 'copilot';
      if (host.includes('grok')) return 'grok';
      if (host.includes('gemini.google.com')) return 'gemini';
      if (host.includes('google.')) return 'google';
      if (host === 'lnkd.in' || host.endsWith('.lnkd.in') || host.includes('linkedin.com') || host.includes('licdn.com')) {
        return 'linkedin';
      }
      if (host.includes('instagram.com') || host.includes('facebook.com') || host.includes('fb.com')) return 'social';
      if (host.includes('twitter.com') || host === 'x.com' || host.endsWith('.x.com') || host === 't.co') return 'twitter';
      if (host.includes('envintglobal.com') || host === '') return 'direct';
      return 'other';
    } catch {
      // fall through to UA check
    }
  }

  // 3. LinkedIn iOS / Android in-app webview often strips document.referrer
  if (userAgent && /LinkedInApp/i.test(userAgent)) {
    return 'linkedin';
  }

  return 'direct';
}

function buildStoredReferrerUrl(
  referrerUrl: string | null,
  utmSource: string | null,
  utmMedium: string | null,
  utmCampaign: string | null,
): string | null {
  const cleanCamp = utmCampaign?.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 100) || '';
  const cleanSrc = utmSource?.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 48) || '';
  const cleanMed = utmMedium?.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 48) || '';

  if (cleanCamp || cleanSrc) {
    // Preserve campaign metadata inside existing referrer_url column (zero DB migration needed)
    const parts = [
      cleanSrc ? `utm_source=${encodeURIComponent(cleanSrc)}` : '',
      cleanMed ? `utm_medium=${encodeURIComponent(cleanMed)}` : '',
      cleanCamp ? `utm_campaign=${encodeURIComponent(cleanCamp)}` : '',
    ].filter(Boolean);
    const qs = parts.join('&');
    if (referrerUrl && /^https?:\/\//i.test(referrerUrl)) {
      const sep = referrerUrl.includes('?') ? '&' : '?';
      return `${referrerUrl}${sep}${qs}`.slice(0, 1000);
    }
    return `utm://${cleanSrc || 'campaign'}/${cleanCamp || 'direct'}?${qs}`.slice(0, 1000);
  }
  return referrerUrl;
}

function detectDevice(ua: string): 'mobile' | 'tablet' | 'desktop' | 'bot' {
  const u = ua.toLowerCase();
  // Check bots first
  for (const pattern of Object.keys(AI_BOT_PATTERNS)) {
    if (ua.includes(pattern)) return 'bot';
  }
  if (/(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebot|ia_archiver)/i.test(ua)) return 'bot';
  if (/tablet|ipad/i.test(u)) return 'tablet';
  if (/mobile|iphone|android.*mobile|blackberry|windows phone/i.test(u)) return 'mobile';
  return 'desktop';
}

function detectBotAgent(ua: string): string | null {
  for (const [pattern, name] of Object.entries(AI_BOT_PATTERNS)) {
    if (ua.includes(pattern)) return name;
  }
  if (/googlebot/i.test(ua)) return 'Googlebot';
  if (/bingbot/i.test(ua)) return 'Bingbot';
  if (/slurp/i.test(ua)) return 'YahooBot';
  if (/duckduckbot/i.test(ua)) return 'DuckDuckBot';
  return null;
}

function extractGeo(req: NextRequest): { country: string | null; city: string | null } {
  let country = req.headers.get('x-country') || req.headers.get('x-nf-country') || null;
  let city = req.headers.get('x-city') || req.headers.get('x-nf-city') || null;

  if (!country || !city) {
    const nfGeo = req.headers.get('x-nf-geo');
    if (nfGeo) {
      try {
        const parsed = JSON.parse(Buffer.from(nfGeo, 'base64').toString('utf-8'));
        if (!country && parsed.country?.code) country = parsed.country.code;
        if (!city && parsed.city) city = parsed.city;
      } catch {
        // ignore
      }
    }
  }

  return {
    country: country || null,
    city: city ? decodeURIComponent(city) : null,
  };
}

// Anonymized daily hash — rotates at midnight UTC, no PII ever stored
function buildVisitorHash(ip: string, ua: string): string {
  const today = new Date().toISOString().slice(0, 10); // "2026-09-19"
  const salt =
    process.env.ANALYTICS_SALT ||
    process.env.REVALIDATION_SECRET_TOKEN ||
    process.env.DRAFT_PREVIEW_SECRET ||
    'envint-analytics-salt-2026';
  return createHash('sha256').update(`${ip}|${ua}|${today}|${salt}`).digest('hex').slice(0, 64);
}

import { db, pageviews, sql } from '@envint/db';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/security/rate-limit';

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

function sanitizeTelemetryPath(rawPath: unknown): string {
  if (typeof rawPath !== 'string') return '/';
  const cleaned = rawPath.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned.startsWith('/')) return '/';
  return cleaned.slice(0, 500);
}

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit('telemetry:post', ip, 60, 60 * 1000);
    if (rate.limited) {
      return rateLimitExceededResponse(rate.resetSeconds);
    }

    const body = (await req.json()) as {
      path?: string;
      title?: string;
      referrer?: string | null;
      utmSource?: string | null;
      utmMedium?: string | null;
      utmCampaign?: string | null;
    };
    const path = sanitizeTelemetryPath(body?.path);
    const pageTitle = typeof body?.title === 'string' ? body.title.slice(0, 255) : null;
    const rawReferrerUrl = typeof body?.referrer === 'string' ? body.referrer.slice(0, 1000) : null;
    const utmSource = typeof body?.utmSource === 'string' ? body.utmSource.trim().slice(0, 64) : null;
    const utmMedium = typeof body?.utmMedium === 'string' ? body.utmMedium.trim().slice(0, 64) : null;
    const utmCampaign = typeof body?.utmCampaign === 'string' ? body.utmCampaign.trim().slice(0, 120) : null;

    const ua = (req.headers.get('user-agent') || '').slice(0, 500);
    const { country, city } = extractGeo(req);

    const visitorHash = buildVisitorHash(ip, ua);
    const referrerSource = classifyReferrer(rawReferrerUrl, utmSource, ua);
    const referrerUrl = buildStoredReferrerUrl(rawReferrerUrl, utmSource, utmMedium, utmCampaign);
    const deviceType = detectDevice(ua);
    const botAgent = detectBotAgent(ua);

    const row = {
      visitorHash,
      path,
      referrerSource,
      referrerUrl,
      country,
      city,
      deviceType,
      botAgent,
      pageTitle,
    };

    try {
      await db.insert(pageviews).values(row);
    } catch (insertErr: any) {
      if (insertErr?.code === '42P01') {
        await ensureTableExists();
        await db.insert(pageviews).values(row);
      } else {
        throw insertErr;
      }
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    // Fail silently — never break the public site for analytics
    console.error('[telemetry]', err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

// Handle AI bot crawls via GET (when bots fetch the page, not POST)
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit('telemetry:get', ip, 30, 60 * 1000);
  if (rate.limited) {
    return rateLimitExceededResponse(rate.resetSeconds);
  }

  const path = sanitizeTelemetryPath(new URL(req.url).searchParams.get('path') || '/');
  const ua = (req.headers.get('user-agent') || '').slice(0, 500);
  const { country, city } = extractGeo(req);

  const botAgent = detectBotAgent(ua);
  if (!botAgent) return NextResponse.json({ ok: false }, { status: 204 });

  try {
    await db.insert(pageviews).values({
      visitorHash: buildVisitorHash(ip, ua),
      path,
      referrerSource: 'bot',
      referrerUrl: null,
      country,
      city,
      deviceType: 'bot',
      botAgent,
      pageTitle: null,
    });
  } catch {
    // silent
  }

  return NextResponse.json({ ok: true });
}
