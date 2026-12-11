import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GeneratedAeo {
  aeoSummary: string;
  aeoFaqs: Array<{ question: string; answer: string }>;
  suggestedAbout?: string[];
}

interface GeneratedCitability {
  citabilityScore: number;
  verdict: string;
  whatEnvintDoes: string;
  whoItServes: string;
  keyExtractableFacts: string[];
  gaps: string[];
  copyPasteImprovements: Array<{ section: string; suggestion: string }>;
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

  const mode = body?.mode === 'citability' ? 'citability' : 'generate';
  const title = String(body?.title || '').trim().slice(0, 250);
  const path = String(body?.path || '/').trim().slice(0, 250);
  const contentText = String(body?.contentText || '').replace(/\s+/g, ' ').trim().slice(0, 7000);
  const existingSummary = String(body?.existingSummary || '').trim().slice(0, 600);

  if (!title && !contentText) {
    return NextResponse.json(
      { error: 'Title or page content is required to run AEO/GEO AI analysis.' },
      { status: 400 },
    );
  }

  if (mode === 'citability') {
    const systemPrompt = [
      'You are an Answer Engine Optimization (AEO) and Generative Engine Optimization (GEO) auditor evaluating a page from Envint (envintglobal.com), an ESG, sustainability, decarbonization, and responsible investment consulting firm.',
      'Evaluate how clearly an LLM (ChatGPT, Perplexity, Claude, Gemini) can accurately extract and cite Envint from the provided page text.',
      'Be brutally honest and strictly grounded in the provided text—never invent facts not present in the content.',
      'Return ONLY a valid JSON object matching this exact schema:',
      '{"citabilityScore":0,"verdict":"1-2 sentences","whatEnvintDoes":"string","whoItServes":"string","keyExtractableFacts":["string"],"gaps":["string"],"copyPasteImprovements":[{"section":"string","suggestion":"ready-to-paste copy or bullet"}]}',
    ].join('\n');

    try {
      const result = await generateHybridAi<GeneratedCitability>({
        systemPrompt,
        userPrompt: JSON.stringify({
          title,
          path,
          existingAeoSummary: existingSummary || null,
          pageText: contentText || '(Minimal body text available)',
        }),
        jsonMode: true,
        allowFreeTier: true,
        temperature: 0.25,
        maxTokens: 1400,
      });

      const data = result.json;
      if (!data || typeof data !== 'object') {
        return NextResponse.json({ error: 'AI returned an unexpected format.' }, { status: 502 });
      }

      return NextResponse.json({
        success: true,
        citability: {
          citabilityScore: Math.max(0, Math.min(100, Math.round(Number(data.citabilityScore) || 50))),
          verdict: String(data.verdict || '').trim(),
          whatEnvintDoes: String(data.whatEnvintDoes || '').trim(),
          whoItServes: String(data.whoItServes || '').trim(),
          keyExtractableFacts: Array.isArray(data.keyExtractableFacts)
            ? data.keyExtractableFacts.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
            : [],
          gaps: Array.isArray(data.gaps)
            ? data.gaps.map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
            : [],
          copyPasteImprovements: Array.isArray(data.copyPasteImprovements)
            ? data.copyPasteImprovements
                .filter((x) => x && x.section && x.suggestion)
                .map((x) => ({
                  section: String(x.section).trim(),
                  suggestion: String(x.suggestion).trim(),
                }))
                .slice(0, 5)
            : [],
        },
        provider: result.provider,
        model: result.model,
      });
    } catch (err: any) {
      return NextResponse.json(
        { error: err?.message || 'Failed to run AI citability analysis.' },
        { status: 500 },
      );
    }
  }

  // Mode: 'generate' (AEO Quick Answer + grounded FAQs)
  const systemPrompt = [
    'You are a senior AEO (Answer Engine Optimization) strategist for Envint (envintglobal.com), an ESG, sustainability, responsible investment, and climate advisory firm.',
    'Generate a crisp, authoritative direct-answer summary and 3 to 4 high-value FAQs strictly grounded in the provided page content.',
    'REQUIREMENTS:',
    '1. aeoSummary: ONE self-contained direct-answer paragraph of 42 to 58 words that directly defines or answers the core topic so Google AI Overviews, Perplexity, and ChatGPT can quote it verbatim.',
    '2. aeoFaqs: 3 to 4 realistic questions buyers/executives ask about this exact topic, each with a concise, factual 2–3 sentence answer (35 to 65 words) grounded strictly in the provided text and Envint expertise. Do NOT fabricate statistics.',
    '3. suggestedAbout: 3 to 5 canonical ESG topic tags (e.g. "BRSR Core", "ESG Due Diligence", "Scope 3 Emissions") for Schema.org `about`.',
    '4. Return ONLY a valid JSON object matching this exact schema:',
    '{"aeoSummary":"string","aeoFaqs":[{"question":"string","answer":"string"}],"suggestedAbout":["string"]}',
  ].join('\n');

  try {
    const result = await generateHybridAi<GeneratedAeo>({
      systemPrompt,
      userPrompt: JSON.stringify({
        title,
        path,
        existingSummary: existingSummary || null,
        pageContent: contentText || '(Rely on title and Envint ESG domain context without fabricating claims)',
      }),
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.25,
      maxTokens: 1500,
    });

    const data = result.json;
    const aeoSummary = String(data?.aeoSummary || '').replace(/\s+/g, ' ').trim();
    const aeoFaqs = Array.isArray(data?.aeoFaqs)
      ? data.aeoFaqs
          .filter((f) => f && typeof f.question === 'string' && typeof f.answer === 'string')
          .map((f) => ({
            question: f.question.replace(/\s+/g, ' ').trim(),
            answer: f.answer.replace(/\s+/g, ' ').trim(),
          }))
          .filter((f) => f.question.length > 5 && f.answer.length > 15)
          .slice(0, 6)
      : [];
    const suggestedAbout = Array.isArray(data?.suggestedAbout)
      ? data.suggestedAbout.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
      : [];

    if (!aeoSummary && aeoFaqs.length === 0) {
      return NextResponse.json({ error: 'AI returned empty AEO output.' }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      aeoSummary,
      aeoFaqs,
      suggestedAbout,
      provider: result.provider,
      model: result.model,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to generate AEO summary & FAQs.' },
      { status: 500 },
    );
  }
}
