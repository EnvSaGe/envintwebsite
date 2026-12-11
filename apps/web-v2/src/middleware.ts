import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Known AI crawler user-agent patterns
const AI_BOT_REGEX = /GPTBot|ChatGPT|Google-Extended|PerplexityBot|ClaudeBot|Anthropic|YouBot|GrokBot|Applebot|cohere-ai/i;

export function middleware(request: NextRequest) {
  const isProductionSite =
    process.env.NEXT_PUBLIC_SITE_URL === 'https://envintglobal.com' ||
    process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true';
  const ua = request.headers.get('user-agent') || '';

  // Intercept AI bot crawlers only on production domain so staging/preview never writes rows to Neon DB
  if (isProductionSite && AI_BOT_REGEX.test(ua)) {
    const telemetryUrl = new URL('/api/telemetry/', request.url);
    telemetryUrl.searchParams.set('path', request.nextUrl.pathname);
    const country =
      request.headers.get('x-vercel-ip-country') ||
      request.headers.get('x-country') ||
      request.headers.get('x-nf-country') ||
      '';
    const city =
      request.headers.get('x-vercel-ip-city') ||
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
    // Intercept all document requests, llms.txt, robots.txt, excluding internal assets and API routes
    '/((?!api/|_next/static|_next/image|favicon.ico|images/|brand/).*)',
  ],
};
