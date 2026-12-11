import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface AltTextItemInput {
  id: string;
  filename?: string;
  src?: string;
  pageTitle?: string;
  context?: string;
}

interface AltTextBatchOutput {
  results: Array<{ id: string; altText: string }>;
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
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const rawItems: AltTextItemInput[] = Array.isArray(body?.items)
    ? body.items
    : body?.src || body?.filename
      ? [{ id: body.id || 'single', filename: body.filename, src: body.src, pageTitle: body.pageTitle, context: body.context }]
      : [];

  const items = rawItems
    .filter((i) => i && (i.filename || i.src))
    .slice(0, 25)
    .map((i, idx) => ({
      id: String(i.id || `img-${idx}`),
      filename: String(i.filename || i.src?.split('/').pop() || 'image').slice(0, 180),
      src: String(i.src || '').slice(0, 300),
      pageTitle: String(i.pageTitle || '').slice(0, 160),
      context: String(i.context || '').slice(0, 240),
    }));

  if (items.length === 0) {
    return NextResponse.json({ error: 'Provide at least one image filename or URL.' }, { status: 400 });
  }

  const systemPrompt = [
    'You are an accessibility and SEO specialist for Envint (envintglobal.com), an ESG, sustainability, and climate advisory firm.',
    'Write concise, descriptive, natural HTML alt text for each provided image based on its filename, page title, and surrounding context.',
    'RULES:',
    '1. NEVER start with "Image of", "Photo of", "Picture of", or "Graphic showing".',
    '2. Keep each altText between 35 and 120 characters (strictly <= 125 chars).',
    '3. Preserve exact `id` for every input item.',
    '4. Return ONLY a valid JSON object matching this exact schema:',
    '{"results":[{"id":"string","altText":"string"}]}',
  ].join('\n');

  try {
    const aiRes = await generateHybridAi<AltTextBatchOutput>({
      systemPrompt,
      userPrompt: JSON.stringify({ images: items }),
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.2,
      maxTokens: 1400,
    });

    const map = new Map<string, string>();
    for (const r of aiRes.json?.results || []) {
      if (r && typeof r.id === 'string' && typeof r.altText === 'string') {
        const clean = r.altText
          .replace(/^(image|photo|picture|graphic)\s+of\s+/i, '')
          .replace(/^["']|["']$/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 125);
        if (clean) map.set(r.id, clean);
      }
    }

    const results = items.map((item) => {
      const generated =
        map.get(item.id) ||
        item.filename
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      return { id: item.id, altText: generated.slice(0, 125) };
    });

    return NextResponse.json({
      success: true,
      results,
      provider: aiRes.provider,
      model: aiRes.model,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to generate alt text.' },
      { status: 500 },
    );
  }
}
