import { NextRequest, NextResponse } from 'next/server';
import { getSeoIndexNowConfig } from '@/lib/data/site-settings';

export const runtime = 'nodejs';

/**
 * Serves dynamic IndexNow key verification (`/<key>.txt` rewritten here by middleware).
 */
export async function GET(req: NextRequest) {
  const requestedKey = (req.nextUrl.searchParams.get('key') || '').trim();
  if (!/^[a-f0-9]{16,64}$/i.test(requestedKey)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  const config = await getSeoIndexNowConfig();
  if (!config || config.key.toLowerCase() !== requestedKey.toLowerCase()) {
    return new NextResponse('Not Found', { status: 404 });
  }

  return new NextResponse(config.key, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
