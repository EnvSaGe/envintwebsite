import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { db, redirects, eq, sql } from '@envint/db';

export const runtime = 'nodejs';

export interface RedirectMapEntry {
  id: string;
  destinationPath: string;
  statusCode: number;
}

const loadActiveRedirectsMap = unstable_cache(
  async (): Promise<Record<string, RedirectMapEntry>> => {
    try {
      const rows = await db
        .select({
          id: redirects.id,
          sourcePath: redirects.sourcePath,
          destinationPath: redirects.destinationPath,
          statusCode: redirects.statusCode,
        })
        .from(redirects)
        .where(eq(redirects.isActive, true));

      const map: Record<string, RedirectMapEntry> = {};
      for (const r of rows) {
        const key = r.sourcePath.replace(/\/+$/, '').toLowerCase() || '/';
        map[key] = {
          id: r.id,
          destinationPath: r.destinationPath,
          statusCode: r.statusCode,
        };
      }
      return map;
    } catch (err) {
      console.error('[api/internal/redirects] DB error:', err);
      return {};
    }
  },
  ['active-redirects-map-v1'],
  { tags: ['global:redirects'], revalidate: 300 },
);

export async function GET() {
  const map = await loadActiveRedirectsMap();
  return NextResponse.json(
    { redirects: map, count: Object.keys(map).length },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    },
  );
}

/** Fire-and-forget hit counter increment called asynchronously by middleware */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { id?: string };
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    await db
      .update(redirects)
      .set({
        hitCount: sql`${redirects.hitCount} + 1`,
        lastHitAt: new Date(),
      })
      .where(eq(redirects.id, id));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
