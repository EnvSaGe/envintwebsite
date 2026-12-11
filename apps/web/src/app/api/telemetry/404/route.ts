import { NextRequest, NextResponse } from 'next/server';
import { db, notFoundLogs, sql } from '@envint/db';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

// Ignore common automated vulnerability scanner paths so the 404 log stays clean & actionable
const SCANNER_NOISE_REGEX =
  /(\.php|\.env|\.git|\.asp|\.aspx|\.jsp|\.cgi|\.bak|\.sql|\.tar|\.gz|wp-admin|wp-login|wp-includes|xmlrpc|phpmyadmin|wlwmanifest|\.well-known\/acme|cgi-bin|etc\/passwd)/i;

const BOT_UA_REGEX =
  /(bot|crawler|spider|slurp|gptbot|chatgpt|claudebot|anthropic|perplexitybot|google-extended|applebot|cohere-ai|bingbot|googlebot|yandex|ahrefs|semrush)/i;

function normalize404Path(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .split('#')[0]
    .split('?')[0]
    .trim();
  if (!cleaned.startsWith('/')) return null;
  if (cleaned === '/' || cleaned.startsWith('/api/') || cleaned.startsWith('/_next/')) return null;
  if (SCANNER_NOISE_REGEX.test(cleaned)) return null;
  return (cleaned.replace(/\/+$/, '').toLowerCase() || '/').slice(0, 500);
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit('telemetry:404', ip, 30, 60 * 1000);
    if (rate.limited) {
      return rateLimitExceededResponse(rate.resetSeconds);
    }

    const body = (await req.json()) as { path?: string; referrer?: string };
    const normalizedPath = normalize404Path(body?.path);
    if (!normalizedPath) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const referrer = typeof body?.referrer === 'string' && body.referrer.trim()
      ? body.referrer.trim().slice(0, 1000)
      : null;
    const ua = (req.headers.get('user-agent') || '').slice(0, 300);
    const isBot = BOT_UA_REGEX.test(ua);

    await db
      .insert(notFoundLogs)
      .values({
        path: normalizedPath,
        sampleReferrer: referrer,
        sampleUserAgent: ua || null,
        isBot,
        hitCount: 1,
        status: 'OPEN',
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: notFoundLogs.path,
        set: {
          hitCount: sql`${notFoundLogs.hitCount} + 1`,
          lastSeenAt: new Date(),
          sampleReferrer: referrer
            ? sql`COALESCE(${notFoundLogs.sampleReferrer}, ${referrer})`
            : notFoundLogs.sampleReferrer,
          sampleUserAgent: ua || notFoundLogs.sampleUserAgent,
          isBot: isBot ? true : notFoundLogs.isBot,
        },
      });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[telemetry/404] failed:', err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
