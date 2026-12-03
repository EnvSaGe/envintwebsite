import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GeneratedSeo {
  focusKeyphrase: string;
  seoTitle: string;
  seoDescription: string;
  excerpt?: string;
  reasoning?: string;
}

function clampAtWordBoundary(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLen * 0.65) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—|]+$/, '')
    .trim();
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

  const slug = String(body?.slug || '/').trim().slice(0, 200);
  const pageTitle = String(body?.pageTitle || '').trim().slice(0, 250);
  const currentSeoTitle = String(body?.currentSeoTitle || '').trim().slice(0, 120);
  const currentSeoDescription = String(body?.currentSeoDescription || '').trim().slice(0, 260);
  const currentFocusKeyphrase = String(body?.currentFocusKeyphrase || '').trim().slice(0, 100);
  const contentText = String(body?.contentText || '').replace(/\s+/g, ' ').trim().slice(0, 6000);

  if (!pageTitle && !contentText) {
    return NextResponse.json(
      { error: 'Add a page title or some body content before generating SEO metadata.' },
      { status: 400 }
    );
  }

  const slugWords = slug
    .replace(/^\/+|\/+$/g, '')
    .replace(/^impact\//i, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim();

  const systemPrompt = [
    'You are a senior B2B SEO strategist for Envint (envintglobal.com), an ESG, sustainability, decarbonization, and responsible investment consulting firm in India.',
    'Generate search-optimized SEO metadata strictly grounded in the provided page content.',
    'STRICT REQUIREMENTS:',
    '1. focusKeyphrase: 2 to 4 lowercase words that accurately describe the page AND match words from the URL slug whenever possible.',
    '2. seoTitle: 45 to 58 characters MAX (never exceed 60 chars). Must naturally include the exact focusKeyphrase. Avoid clickbait or unverified claims. Do not wrap in quotes.',
    '3. seoDescription: 135 to 156 characters MAX (never exceed 160 chars). Must naturally include the exact focusKeyphrase and summarize real value from the page.',
    '4. excerpt: 1 to 2 crisp executive sentences (140 to 230 characters MAX) suitable as a card summary or article teaser on envintglobal.com.',
    '5. reasoning: 1 concise sentence explaining why this keyphrase and snippet will rank well.',
    '6. Return ONLY a valid JSON object matching this exact schema:',
    '{"focusKeyphrase":"string","seoTitle":"string","seoDescription":"string","excerpt":"string","reasoning":"string"}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    slug,
    slugWords,
    pageTitle,
    existingMetadata: {
      focusKeyphrase: currentFocusKeyphrase || null,
      seoTitle: currentSeoTitle || null,
      seoDescription: currentSeoDescription || null,
    },
    pageContentExcerpt: contentText || '(No body content yet — rely on page title and slug)',
  });

  try {
    const result = await generateHybridAi<GeneratedSeo>({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.25,
      maxTokens: 1200,
    });

    const raw = result.json;
    const focusKeyphrase = String(raw?.focusKeyphrase || currentFocusKeyphrase || '')
      .replace(/["'`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .slice(0, 80);

    const seoTitle = clampAtWordBoundary(
      String(raw?.seoTitle || pageTitle || '').replace(/^["']|["']$/g, ''),
      60
    );

    const seoDescription = clampAtWordBoundary(
      String(raw?.seoDescription || '').replace(/^["']|["']$/g, ''),
      160
    );

    const excerpt = clampAtWordBoundary(
      String(raw?.excerpt || seoDescription || '').replace(/^["']|["']$/g, ''),
      240
    );

    if (!seoTitle || !seoDescription) {
      return NextResponse.json(
        { error: 'AI returned incomplete SEO fields. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      seo: {
        focusKeyphrase,
        seoTitle,
        seoDescription,
        excerpt,
        reasoning: typeof raw?.reasoning === 'string' ? raw.reasoning.trim().slice(0, 240) : '',
      },
      meta: {
        provider: result.provider,
        model: result.model,
        keySlot: result.keySlot ?? null,
        fallbackUsed: result.fallbackUsed,
        latencyMs: result.latencyMs,
      },
    });
  } catch (err: any) {
    console.error('[api/ai/seo]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to generate SEO metadata.' },
      { status: 502 }
    );
  }
}
