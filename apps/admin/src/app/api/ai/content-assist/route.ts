import { NextRequest, NextResponse } from 'next/server';
import { db, impactCaseStudies, insights, tags as tagsTable, eq } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE_BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://envintglobal.com').replace(/\/+$/, '');

const INSIGHT_HUB_CATEGORIES = [
  'Enviki',
  'Envision',
  'Behind the Buzz',
  'How to Articles',
  'Glossary Zone',
  'Featured',
];

const CASE_STUDY_CATEGORIES = [
  'Sustainability Integration',
  'Responsible Investment',
  'Climate Action',
  'Infrastructure & Real Estate',
  'Manufacturing',
  'Energy',
  'Agriculture',
  'BFSI',
  'Mining',
  'Healthcare',
  'Technology',
  'Supply Chain',
  'DEI',
  'BHR',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'our', 'how',
  'what', 'why', 'are', 'was', 'were', 'has', 'have', 'had', 'will', 'can', 'about',
  'more', 'than', 'their', 'they', 'them', 'been', 'being', 'also', 'over', 'such',
  'india', 'indian', 'envint', 'global', 'company', 'companies', 'business', 'article',
]);

interface CandidateItem {
  type: 'case-study' | 'insight';
  slug: string;
  path: string;
  url: string;
  title: string;
  summary: string;
}

interface RawAiSuggestion {
  categories?: string[];
  tags?: string[];
  internalLinks?: Array<{
    type?: string;
    slug?: string;
    anchorText?: string;
    reason?: string;
  }>;
  reasoning?: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function scoreOverlap(draftTokens: Set<string>, item: CandidateItem): number {
  if (draftTokens.size === 0) return 0;
  const targetTokens = tokenize(`${item.title} ${item.summary} ${item.slug.replace(/-/g, ' ')}`);
  let hits = 0;
  for (const t of targetTokens) {
    if (draftTokens.has(t)) hits += 1;
  }
  // Slightly boost case studies when tying so thought-leadership articles surface relevant client proof
  return hits + (item.type === 'case-study' && hits > 0 ? 0.5 : 0);
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/^impact\//i, '');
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

  const contentType: 'insight' | 'case-study' =
    body?.contentType === 'case-study' ? 'case-study' : 'insight';
  const currentSlug = normalizeSlug(String(body?.slug || ''));
  const title = String(body?.title || '').trim().slice(0, 300);
  const summary = String(body?.summary || '').trim().slice(0, 600);
  const contentPlain = stripHtml(String(body?.contentHtml || '')).slice(0, 5000);
  const currentCategories: string[] = Array.isArray(body?.currentCategories)
    ? body.currentCategories.map((c: unknown) => String(c || '').trim()).filter(Boolean).slice(0, 20)
    : [];
  const currentTags: string[] = Array.isArray(body?.currentTags)
    ? body.currentTags.map((t: unknown) => String(t || '').trim()).filter(Boolean).slice(0, 20)
    : [];

  if (!title && !summary && !contentPlain) {
    return NextResponse.json(
      { error: 'Add a title, summary, or body text first so AI can analyze the content.' },
      { status: 400 }
    );
  }

  try {
    const [caseStudyRows, insightRows, existingTagRows] = await Promise.all([
      db
        .select({
          slug: impactCaseStudies.slug,
          title: impactCaseStudies.title,
          summary: impactCaseStudies.summary,
        })
        .from(impactCaseStudies)
        .where(eq(impactCaseStudies.status, 'PUBLISHED')),
      db
        .select({
          slug: insights.slug,
          title: insights.title,
          excerpt: insights.excerpt,
        })
        .from(insights)
        .where(eq(insights.status, 'PUBLISHED')),
      db
        .select({ name: tagsTable.name })
        .from(tagsTable)
        .limit(80),
    ]);

    const caseStudyCandidates: CandidateItem[] = caseStudyRows
      .filter((r) => !(contentType === 'case-study' && normalizeSlug(r.slug) === currentSlug))
      .map((r) => ({
        type: 'case-study' as const,
        slug: r.slug,
        path: `/impact/${r.slug}`,
        url: `${SITE_BASE_URL}/impact/${r.slug}`,
        title: r.title,
        summary: (r.summary || '').slice(0, 180),
      }));

    const insightCandidates: CandidateItem[] = insightRows
      .filter((r) => !(contentType === 'insight' && normalizeSlug(r.slug) === currentSlug))
      .map((r) => ({
        type: 'insight' as const,
        slug: r.slug,
        path: `/${r.slug}`,
        url: `${SITE_BASE_URL}/${r.slug}`,
        title: r.title,
        summary: (r.excerpt || '').slice(0, 180),
      }));

    // Build authoritative lookup maps so zero hallucinated slugs can slip through
    const caseStudyMap = new Map<string, CandidateItem>();
    for (const c of caseStudyCandidates) caseStudyMap.set(normalizeSlug(c.slug), c);

    const insightMap = new Map<string, CandidateItem>();
    for (const i of insightCandidates) insightMap.set(normalizeSlug(i.slug), i);

    const draftTokens = tokenize(`${title} ${summary} ${contentPlain.slice(0, 2500)}`);

    const rankedCaseStudies = [...caseStudyCandidates]
      .sort((a, b) => scoreOverlap(draftTokens, b) - scoreOverlap(draftTokens, a))
      .slice(0, 28);

    const rankedInsights = [...insightCandidates]
      .sort((a, b) => scoreOverlap(draftTokens, b) - scoreOverlap(draftTokens, a))
      .slice(0, 28);

    const allowedCategories =
      contentType === 'insight' ? INSIGHT_HUB_CATEGORIES : CASE_STUDY_CATEGORIES;

    const existingTagNames = existingTagRows.map((t) => t.name).filter(Boolean).slice(0, 50);

    const systemPrompt = [
      'You are a senior ESG editorial strategist & technical SEO specialist for Envint (envintglobal.com), an ESG, sustainability, decarbonization, BRSR, and responsible investment consulting firm.',
      `You are analyzing a ${contentType === 'case-study' ? 'Client Impact Case Study' : 'Thought Leadership Insight Article'}.`,
      'Your task is to recommend accurate taxonomy categories, concise sector/topic tags, and high-value internal links ONLY from the provided live Envint catalog.',
      'STRICT RULES:',
      contentType === 'insight'
        ? `1. categories: pick 1 to 3 categories ONLY from this exact list: ${JSON.stringify(allowedCategories)}. Guide: "Enviki" = knowledge/explainers/guides/regulations, "Envision" = strategic thought leadership/trends, "Behind the Buzz" = unpacking trending ESG topics, "How to Articles" = step-by-step implementation guides, "Glossary Zone" = definitions/terms.`
        : `1. categories: pick 2 to 4 relevant service & sector categories ONLY from this exact list: ${JSON.stringify(allowedCategories)}.`,
      '2. tags: suggest 3 to 6 concise, title-cased ESG/sector/regulatory tags (e.g. "BRSR Core", "Scope 3", "Decarbonization", "Manufacturing", "ESG Due Diligence", "Net Zero"). Reuse matching tags from existingTags when appropriate.',
      '3. internalLinks: select 3 to 5 of the MOST relevant existing Envint pages from candidateCaseStudies and candidateInsights to link inside this content. Prioritize at least 2 relevant Case Studies whenever available so readers see client proof!',
      '4. CRITICAL: For internalLinks, you MUST ONLY use exact slugs present in candidateCaseStudies or candidateInsights. NEVER invent a slug or URL.',
      '5. anchorText: short, natural 3 to 8 word phrase an editor can link inside a sentence.',
      '6. reason: 1 crisp sentence explaining why linking this page helps readers and SEO.',
      '7. Return ONLY a valid JSON object matching this exact schema:',
      '{"categories":["string"],"tags":["string"],"internalLinks":[{"type":"case-study"|"insight","slug":"string","anchorText":"string","reason":"string"}],"reasoning":"string"}',
    ].join('\n');

    const userPrompt = JSON.stringify({
      contentType,
      draft: {
        slug: currentSlug || null,
        title,
        summary: summary || null,
        currentCategories,
        currentTags,
        bodyExcerpt: contentPlain.slice(0, 3800) || '(No body text yet)',
      },
      allowedCategories,
      existingTags: existingTagNames,
      candidateCaseStudies: rankedCaseStudies.map((c) => ({
        slug: c.slug,
        title: c.title,
        summary: c.summary,
      })),
      candidateInsights: rankedInsights.map((i) => ({
        slug: i.slug,
        title: i.title,
        summary: i.summary,
      })),
    });

    const result = await generateHybridAi<RawAiSuggestion>({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.2,
      maxTokens: 1500,
    });

    const raw = result.json || {};

    // Filter categories strictly against canonical allowed list (case-insensitive match)
    const allowedLookup = new Map(allowedCategories.map((c) => [c.toLowerCase(), c]));
    const cleanCategories: string[] = [];
    for (const c of Array.isArray(raw.categories) ? raw.categories : []) {
      const canonical = allowedLookup.get(String(c || '').trim().toLowerCase());
      if (canonical && !cleanCategories.includes(canonical)) {
        cleanCategories.push(canonical);
      }
    }

    // Clean and dedupe tags
    const seenTags = new Set<string>();
    const cleanTags: string[] = [];
    for (const t of Array.isArray(raw.tags) ? raw.tags : []) {
      const clean = String(t || '').replace(/["'`#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seenTags.has(key)) {
        seenTags.add(key);
        cleanTags.push(clean);
      }
      if (cleanTags.length >= 6) break;
    }

    // Strictly validate internal links against real DB catalog (zero hallucinated links!)
    const seenLinkKeys = new Set<string>();
    const verifiedLinks: Array<{
      type: 'case-study' | 'insight';
      slug: string;
      path: string;
      url: string;
      title: string;
      anchorText: string;
      reason: string;
    }> = [];

    for (const item of Array.isArray(raw.internalLinks) ? raw.internalLinks : []) {
      const slugNorm = normalizeSlug(String(item?.slug || ''));
      if (!slugNorm) continue;

      const preferredType = item?.type === 'case-study' ? 'case-study' : item?.type === 'insight' ? 'insight' : null;
      const matched =
        preferredType === 'case-study'
          ? caseStudyMap.get(slugNorm) || insightMap.get(slugNorm)
          : preferredType === 'insight'
            ? insightMap.get(slugNorm) || caseStudyMap.get(slugNorm)
            : caseStudyMap.get(slugNorm) || insightMap.get(slugNorm);

      if (!matched) continue;

      const dedupeKey = `${matched.type}:${matched.slug}`;
      if (seenLinkKeys.has(dedupeKey)) continue;
      seenLinkKeys.add(dedupeKey);

      const anchorText =
        String(item?.anchorText || matched.title)
          .replace(/["'`<>]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 110) || matched.title;

      const reason = String(item?.reason || 'Relevant Envint resource for readers exploring this topic.')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);

      verifiedLinks.push({
        type: matched.type,
        slug: matched.slug,
        path: matched.path,
        url: matched.url,
        title: matched.title,
        anchorText,
        reason,
      });

      if (verifiedLinks.length >= 5) break;
    }

    return NextResponse.json({
      suggestions: {
        categories: cleanCategories,
        tags: cleanTags,
        internalLinks: verifiedLinks,
        reasoning: typeof raw.reasoning === 'string' ? raw.reasoning.trim().slice(0, 280) : '',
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
    console.error('[api/ai/content-assist]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to generate tag and internal link suggestions.' },
      { status: 502 }
    );
  }
}
