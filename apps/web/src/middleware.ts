import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Known AI crawler user-agent patterns
const AI_BOT_REGEX =
  /GPTBot|ChatGPT|Google-Extended|PerplexityBot|ClaudeBot|Anthropic|YouBot|GrokBot|Applebot|cohere-ai/i;

const INDEXNOW_TXT_REGEX = /^\/([a-f0-9]{16,64})\.txt$/i;

interface CachedRedirect {
  id: string;
  destinationPath: string;
  statusCode: number;
}

// Lightweight in-memory redirect map cache (5-min TTL) so middleware never queries Postgres per request
const REDIRECT_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedRedirectMap: Record<string, CachedRedirect> | null = null;
let cachedRedirectAt = 0;

async function getRedirectsMap(requestUrl: string): Promise<Record<string, CachedRedirect>> {
  const now = Date.now();
  if (cachedRedirectMap && now - cachedRedirectAt < REDIRECT_CACHE_TTL_MS) {
    return cachedRedirectMap;
  }

  try {
    const endpoint = new URL('/api/internal/redirects', requestUrl);
    const res = await fetch(endpoint.toString(), {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const data = (await res.json()) as { redirects?: Record<string, CachedRedirect> };
      cachedRedirectMap = data.redirects || {};
      cachedRedirectAt = now;
      return cachedRedirectMap;
    }
  } catch {
    // Graceful fallback: never fail a page request if redirect lookup times out
  }

  return cachedRedirectMap || {};
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // 1. Dynamic IndexNow key verification rewrite: `/<hex-key>.txt` → `/api/indexnow-key?key=<hex-key>`
  const indexNowMatch = pathname.match(INDEXNOW_TXT_REGEX);
  if (indexNowMatch) {
    const rewriteUrl = new URL(`/api/indexnow-key?key=${encodeURIComponent(indexNowMatch[1])}`, request.url);
    return NextResponse.rewrite(rewriteUrl);
  }

  // 2. DB-backed dynamic redirect resolution (O(1) lookup from 5-min cached map)
  const normPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (
    normPath !== '/' &&
    normPath !== '/robots.txt' &&
    normPath !== '/sitemap.xml' &&
    normPath !== '/llms.txt' &&
    normPath !== '/llms-full.txt'
  ) {
    const redirectsMap = await getRedirectsMap(request.url);
    const hit = redirectsMap[normPath];
    if (hit) {
      // Fire-and-forget hit counter increment
      try {
        const hitUrl = new URL('/api/internal/redirects', request.url);
        fetch(hitUrl.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: hit.id }),
        }).catch(() => {});
      } catch {
        // ignore
      }

      if (hit.statusCode === 410) {
        return new NextResponse('Gone', {
          status: 410,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }

      if (hit.destinationPath) {
        const dest = /^https?:\/\//i.test(hit.destinationPath)
          ? hit.destinationPath
          : new URL(hit.destinationPath, request.url).toString();
        const code = hit.statusCode === 302 ? 302 : 301;
        return NextResponse.redirect(dest, code);
      }
    }
  }

  // 3. Intercept AI bot crawlers in the background without affecting crawl speed
  const ua = request.headers.get('user-agent') || '';
  if (AI_BOT_REGEX.test(ua)) {
    const telemetryUrl = new URL('/api/telemetry/', request.url);
    telemetryUrl.searchParams.set('path', pathname);
    const country =
      request.headers.get('x-country') ||
      request.headers.get('x-nf-country') ||
      '';
    const city =
      request.headers.get('x-city') ||
      request.headers.get('x-nf-city') ||
      '';
    fetch(telemetryUrl.toString(), {
      headers: {
        'user-agent': ua,
        'x-forwarded-for': request.headers.get('x-forwarded-for') || '',
        'x-country': country,
        'x-city': city,
      },
    }).catch(() => {});
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Intercept all document requests, llms.txt, robots.txt, and IndexNow key files, excluding internal assets and API routes
    '/((?!api/|_next/static|_next/image|favicon.ico|images/|brand/|fonts/).*)',
  ],
};
