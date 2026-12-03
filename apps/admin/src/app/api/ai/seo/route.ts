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

interface SeoChecks {
  inTitle: boolean;
  inDescription: boolean;
  inSlug: boolean;
  wordCountOk: boolean;
  titleLenOk: boolean;
  descLenOk: boolean;
  allPassed: boolean;
  issues: string[];
}

const SLUG_STOP_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into',
  'of', 'on', 'or', 'the', 'to', 'via', 'with',
]);

function clampAtWordBoundary(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxLen * 0.65) ? sliced.slice(0, lastSpace) : sliced)
    .replace(/[,;:\-–—|]+$/, '')
    .trim();
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function getSlugTokens(slug: string): string[] {
  return slug
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^(impact|insights|services)\//i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function evaluateSeo(
  slug: string,
  candidate: { focusKeyphrase: string; seoTitle: string; seoDescription: string }
): SeoChecks {
  const cleanKeyphrase = normalizeText(candidate.focusKeyphrase);
  const keyphraseWords = cleanKeyphrase ? cleanKeyphrase.split(/\s+/).filter(Boolean) : [];
  const wordCountOk = keyphraseWords.length >= 2 && keyphraseWords.length <= 4;

  const titleLower = normalizeText(candidate.seoTitle);
  const descLower = normalizeText(candidate.seoDescription);
  const inTitle = Boolean(cleanKeyphrase) && titleLower.includes(cleanKeyphrase);
  const inDescription = Boolean(cleanKeyphrase) && descLower.includes(cleanKeyphrase);

  const slugClean = slug.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const slugTokens = getSlugTokens(slug);
  const meaningfulSlug = slugTokens.length >= 2;
  const contentWords = keyphraseWords.filter((w) => !SLUG_STOP_WORDS.has(w));
  const checkWords = contentWords.length > 0 ? contentWords : keyphraseWords;

  const inSlug =
    !meaningfulSlug ||
    (Boolean(cleanKeyphrase) &&
      (slugClean.includes(cleanKeyphrase.replace(/[^a-z0-9]+/g, ' ').trim()) ||
        (checkWords.length > 0 && checkWords.every((w) => slugClean.includes(w)))));

  const titleLen = candidate.seoTitle.length;
  const descLen = candidate.seoDescription.length;
  const titleLenOk = titleLen >= 45 && titleLen <= 60;
  const descLenOk = descLen >= 130 && descLen <= 160;

  const issues: string[] = [];
  if (!wordCountOk) {
    issues.push(`focusKeyphrase must be 2 to 4 words (got ${keyphraseWords.length}: "${cleanKeyphrase}").`);
  }
  if (!inSlug) {
    issues.push(
      `Every content word in focusKeyphrase ("${cleanKeyphrase}") must appear in the URL slug ("${slugTokens.join(' ')}").`
    );
  }
  if (!inTitle) {
    issues.push(
      `seoTitle ("${candidate.seoTitle}") MUST contain the EXACT contiguous phrase "${cleanKeyphrase}" (same word order, case-insensitive).`
    );
  }
  if (!inDescription) {
    issues.push(
      `seoDescription ("${candidate.seoDescription}") MUST contain the EXACT contiguous phrase "${cleanKeyphrase}" (same word order, case-insensitive).`
    );
  }
  if (!titleLenOk) {
    issues.push(`seoTitle length is ${titleLen} chars; it MUST be between 48 and 58 characters (never > 60).`);
  }
  if (!descLenOk) {
    issues.push(`seoDescription length is ${descLen} chars; it MUST be between 135 and 156 characters (never > 160).`);
  }

  return {
    inTitle,
    inDescription,
    inSlug,
    wordCountOk,
    titleLenOk,
    descLenOk,
    allPassed: inTitle && inDescription && inSlug && wordCountOk && titleLenOk && descLenOk,
    issues,
  };
}

function sanitizeCandidate(
  raw: GeneratedSeo | undefined,
  fallbackKeyphrase: string,
  fallbackTitle: string,
  clamp = false
) {
  const focusKeyphrase = String(raw?.focusKeyphrase || fallbackKeyphrase || '')
    .replace(/["'`.,;:!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 80);

  const rawTitle = String(raw?.seoTitle || fallbackTitle || '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawDesc = String(raw?.seoDescription || '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawExcerpt = String(raw?.excerpt || rawDesc || '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const seoTitle = clamp ? clampAtWordBoundary(rawTitle, 60) : rawTitle;
  const seoDescription = clamp ? clampAtWordBoundary(rawDesc, 160) : rawDesc;
  const excerpt = clamp ? clampAtWordBoundary(rawExcerpt, 240) : rawExcerpt;
  const reasoning = typeof raw?.reasoning === 'string' ? raw.reasoning.trim().slice(0, 240) : '';

  return { focusKeyphrase, seoTitle, seoDescription, excerpt, reasoning };
}

function detectSpellingPreference(slug: string, pageTitle: string, contentText: string): 'british' | 'american' | 'neutral' {
  const sample = `${slug} ${pageTitle} ${contentText.slice(0, 1000)}`.toLowerCase();
  const britishHits = (sample.match(/\b[a-z]+(isation|ising|ised|programme|behaviour)\b/g) || []).length;
  const americanHits = (sample.match(/\b[a-z]+(ization|izing|ized|behavior)\b/g) || []).length;
  if (britishHits > americanHits) return 'british';
  if (americanHits > britishHits) return 'american';
  return 'neutral';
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

  const slugTokens = getSlugTokens(slug);
  const slugWords = slugTokens.join(' ');
  const spelling = detectSpellingPreference(slug, pageTitle, contentText);
  const spellingRule =
    spelling === 'british'
      ? 'Use British/Indian English spelling consistently across ALL fields (e.g., "decarbonisation", "organisation", "optimisation") to match the page slug and copy.'
      : spelling === 'american'
        ? 'Use American English spelling consistently across ALL fields (e.g., "decarbonization", "organization", "optimization") to match the page slug and copy.'
        : 'Keep English spelling consistent across focusKeyphrase, seoTitle, seoDescription, and excerpt.';

  const systemPrompt = [
    'You are a senior B2B SEO strategist for Envint (envintglobal.com), an ESG, sustainability, decarbonization, and responsible investment consulting firm in India.',
    'Generate search-optimized SEO metadata strictly grounded in the provided page content.',
    'NON-NEGOTIABLE EXACT-MATCH REQUIREMENTS (EVERY ONE IS AUTOMATICALLY VERIFIED):',
    '1. focusKeyphrase: 2 to 4 lowercase words in NATURAL English reading order (e.g., "decarbonisation for indian corporates" or "carbon footprinting indian corporates", NEVER awkward reversed phrases like "indian corporates decarbonisation"). Every content word (ignoring small stop words like "for", "of", "in", "and") MUST appear in slugWords whenever slugWords has 2+ words.',
    '2. EXACT VERBATIM CONTAINMENT IN seoTitle: seoTitle MUST contain the EXACT contiguous substring focusKeyphrase (same words in the EXACT same order, case-insensitive). Keep it 46 to 58 characters TOTAL (STRICTLY <= 60 chars — omit "| Envint" if it would exceed 58 chars). No quotes.',
    '3. EXACT VERBATIM CONTAINMENT IN seoDescription: Write ONE crisp, natural, complete sentence (18 to 23 words, 132 to 155 characters TOTAL, STRICTLY <= 160 chars) that naturally includes the EXACT contiguous substring focusKeyphrase once without repeating words awkwardly. Use proper capitalization for proper nouns (e.g., "Indian", "ESG", "BRSR", "Envint") — keyphrase matching is case-insensitive.',,
    '4. excerpt: 1 to 2 crisp executive sentences (140 to 230 chars MAX) for card teasers.',
    `5. ${spellingRule}`,
    '6. reasoning: 1 honest, concise sentence summarizing the SEO strategy.',
    '7. Return ONLY a valid JSON object matching this exact schema:',
    '{"focusKeyphrase":"string","seoTitle":"string","seoDescription":"string","excerpt":"string","reasoning":"string"}',
  ].join('\n');

  const basePayload = {
    slug,
    slugWords,
    pageTitle,
    existingMetadata: {
      focusKeyphrase: currentFocusKeyphrase || null,
      seoTitle: currentSeoTitle || null,
      seoDescription: currentSeoDescription || null,
    },
    pageContentExcerpt: contentText || '(No body content yet — rely on page title and slug)',
  };

  try {
    const startedAt = Date.now();
    const firstResult = await generateHybridAi<GeneratedSeo>({
      systemPrompt,
      userPrompt: JSON.stringify(basePayload),
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.2,
      maxTokens: 1200,
    });

    let bestCandidate = sanitizeCandidate(firstResult.json, currentFocusKeyphrase, pageTitle);
    let bestChecks = evaluateSeo(slug, bestCandidate);
    let finalMeta = {
      provider: firstResult.provider,
      model: firstResult.model,
      keySlot: firstResult.keySlot ?? null,
      fallbackUsed: firstResult.fallbackUsed,
      repaired: false,
    };

    // Deterministic self-correction pass if any exact-match or length check failed
    if (!bestChecks.allPassed) {
      try {
        const repairPrompt = JSON.stringify({
          task: 'Fix the failing SEO verification checks below while keeping every claim grounded in the page.',
          slug,
          slugWords,
          pageTitle,
          previousAttempt: bestCandidate,
          failingChecks: bestChecks.issues,
          instructions: [
            'Ensure focusKeyphrase is 2 to 4 natural lowercase words whose content words all appear in slugWords.',
            'Include the EXACT contiguous focusKeyphrase verbatim inside BOTH seoTitle and seoDescription.',
            'Keep seoTitle between 48 and 58 characters and seoDescription between 138 and 156 characters.',
            spellingRule,
          ],
        });

        const repairResult = await generateHybridAi<GeneratedSeo>({
          systemPrompt,
          userPrompt: repairPrompt,
          jsonMode: true,
          allowFreeTier: true,
          temperature: 0.15,
          maxTokens: 1200,
        });

        const repairedCandidate = sanitizeCandidate(
          repairResult.json,
          bestCandidate.focusKeyphrase,
          pageTitle
        );
        const repairedChecks = evaluateSeo(slug, repairedCandidate);

        const prevPassCount = [
          bestChecks.inTitle,
          bestChecks.inDescription,
          bestChecks.inSlug,
          bestChecks.wordCountOk,
          bestChecks.titleLenOk,
          bestChecks.descLenOk,
        ].filter(Boolean).length;

        const nextPassCount = [
          repairedChecks.inTitle,
          repairedChecks.inDescription,
          repairedChecks.inSlug,
          repairedChecks.wordCountOk,
          repairedChecks.titleLenOk,
          repairedChecks.descLenOk,
        ].filter(Boolean).length;

        if (nextPassCount >= prevPassCount && repairedCandidate.seoTitle && repairedCandidate.seoDescription) {
          bestCandidate = repairedCandidate;
          bestChecks = repairedChecks;
          finalMeta = {
            provider: repairResult.provider,
            model: repairResult.model,
            keySlot: repairResult.keySlot ?? null,
            fallbackUsed: finalMeta.fallbackUsed || repairResult.fallbackUsed,
            repaired: true,
          };
        }
      } catch (repairErr) {
        console.warn('[api/ai/seo] repair pass skipped:', repairErr);
      }
    }

    if (!bestCandidate.seoTitle || !bestCandidate.seoDescription) {
      return NextResponse.json(
        { error: 'AI returned incomplete SEO fields. Please try again.' },
        { status: 502 }
      );
    }

    // Final safety clamp only after validation/repair so outputs never exceed hard SEO limits
    const finalSeo = sanitizeCandidate(bestCandidate, bestCandidate.focusKeyphrase, pageTitle, true);
    const finalChecks = evaluateSeo(slug, finalSeo);

    return NextResponse.json({
      seo: {
        focusKeyphrase: finalSeo.focusKeyphrase,
        seoTitle: finalSeo.seoTitle,
        seoDescription: finalSeo.seoDescription,
        excerpt: finalSeo.excerpt,
        reasoning: finalSeo.reasoning,
      },
      checks: finalChecks,
      meta: {
        ...finalMeta,
        latencyMs: Date.now() - startedAt,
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
