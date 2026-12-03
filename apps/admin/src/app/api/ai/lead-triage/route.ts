import { NextRequest, NextResponse } from 'next/server';
import { db, leadSubmissions, impactCaseStudies, eq } from '@envint/db';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';
import type { LeadAiTriage, LeadRecommendedCaseStudy } from '@/app/leads/actions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE_BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://envintglobal.com').replace(/\/+$/, '');

const VALID_SERVICE_AREAS = [
  'BRSR & ESG Reporting',
  'Decarbonization & Net Zero',
  'ESG Due Diligence & Responsible Investment',
  'Sustainability Strategy & Integration',
  'Supply Chain & Human Rights (BHR/DEI)',
  'Training / Advisory / General',
  'Newsletter / Event / Partnership',
  'Spam / Low-Intent',
] as const;

interface RawLeadTriage {
  serviceArea?: string;
  urgency?: string;
  fitScore?: number;
  fitLabel?: string;
  summary?: string;
  suggestedNextSteps?: string[];
  recommendedCaseStudies?: Array<{
    slug?: string;
    relevance?: string;
  }>;
  draftReplySubject?: string;
  draftReplyBody?: string;
}

function redactDirectPii(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
    .replace(/(?:\+?\d[\d\s\-()]{8,}\d)/g, '[redacted-phone]')
    .trim();
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/^impact\//i, '');
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/[\s-]+/)
      .filter((w) => w.length >= 3)
  );
}

function extractCachedTriage(metadata: unknown): LeadAiTriage | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const candidate = (metadata as Record<string, unknown>).aiTriage;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.serviceArea !== 'string' || typeof obj.draftReplyBody !== 'string') return null;
  return candidate as LeadAiTriage;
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

  const leadId = String(body?.leadId || '').trim();
  const forceRefresh = Boolean(body?.forceRefresh);

  if (!UUID_REGEX.test(leadId)) {
    return NextResponse.json({ error: 'Valid leadId UUID is required.' }, { status: 400 });
  }

  const [lead] = await db
    .select()
    .from(leadSubmissions)
    .where(eq(leadSubmissions.id, leadId))
    .limit(1);

  if (!lead) {
    return NextResponse.json({ error: 'Lead submission not found.' }, { status: 404 });
  }

  // Return cached triage immediately unless forceRefresh is requested
  if (!forceRefresh) {
    const cached = extractCachedTriage(lead.metadata);
    if (cached) {
      return NextResponse.json({ triage: cached, cached: true });
    }
  }

  // Privacy guard: Client inquiries are routed exclusively to Prepaid Gemini (never free third-party tiers)
  if (!(process.env.GEMINI_API_KEY || '').trim()) {
    return NextResponse.json(
      {
        code: 'GEMINI_KEY_REQUIRED',
        error:
          'Lead Triage uses your private Prepaid Gemini API exclusively to protect client inquiries. Add GEMINI_API_KEY to apps/admin/.env.local (and Netlify env vars) to enable it.',
      },
      { status: 503 }
    );
  }

  try {
    const caseStudyRows = await db
      .select({
        slug: impactCaseStudies.slug,
        title: impactCaseStudies.title,
        summary: impactCaseStudies.summary,
      })
      .from(impactCaseStudies)
      .where(eq(impactCaseStudies.status, 'PUBLISHED'));

    const caseStudyMap = new Map<string, { slug: string; title: string; summary: string; url: string }>();
    for (const row of caseStudyRows) {
      caseStudyMap.set(normalizeSlug(row.slug), {
        slug: row.slug,
        title: row.title,
        summary: (row.summary || '').slice(0, 200),
        url: `${SITE_BASE_URL}/impact/${row.slug}`,
      });
    }

    const firstName = (lead.fullName || '').trim().split(/\s+/)[0] || null;
    const sanitizedMessage = redactDirectPii((lead.message || '').slice(0, 3500));
    const inquiryTokens = tokenize(
      `${lead.company || ''} ${lead.category || ''} ${lead.location || ''} ${sanitizedMessage}`
    );

    const rankedCaseStudies = Array.from(caseStudyMap.values())
      .map((cs) => {
        const csTokens = tokenize(`${cs.title} ${cs.summary} ${cs.slug.replace(/-/g, ' ')}`);
        let score = 0;
        for (const t of csTokens) {
          if (inquiryTokens.has(t)) score += 1;
        }
        return { cs, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 25)
      .map((entry) => ({
        slug: entry.cs.slug,
        title: entry.cs.title,
        url: entry.cs.url,
        summary: entry.cs.summary,
      }));

    const systemPrompt = [
      'You are the Head of Client Advisory & Business Development at Envint (envintglobal.com), a leading ESG, sustainability, decarbonization, BRSR, and responsible investment consulting firm in India.',
      'Analyze the incoming website lead inquiry and produce a crisp internal triage assessment plus a polished, ready-to-send first-response email draft.',
      'STRICT RULES:',
      `1. serviceArea: pick EXACTLY ONE from: ${JSON.stringify(VALID_SERVICE_AREAS)}.`,
      '2. urgency: "High" (clear commercial need, compliance deadline, RFP, investor/board ask, or enterprise buyer), "Medium" (legitimate exploratory inquiry or partnership), or "Low" (newsletter signup, student/generic query, or spam).',
      '3. fitScore: integer from 1 to 10 measuring commercial fit for Envint ESG consulting.',
      '4. fitLabel: "Strong Fit" (8-10), "Moderate Fit" (5-7), "Low Fit" (2-4), or "Non-Commercial" (1 / newsletter / spam).',
      '5. summary: 1 to 2 concise executive sentences summarizing who reached out and what they need.',
      '6. suggestedNextSteps: 2 to 3 short, concrete action items for the Envint BD team.',
      '7. recommendedCaseStudies: select 0 to 3 MOST relevant Envint case studies ONLY from the provided candidateCaseStudies list using their exact slug. Never invent a case study or URL. For spam/newsletter, return [].',
      '8. draftReplySubject: concise, professional email subject line (no brackets or placeholders).',
      '9. draftReplyBody: warm, executive, consultative first-response email (120-210 words) from the Envint Advisory Team.',
      '   - Address the sender by firstName if provided (otherwise "Hello").',
      '   - Reference their specific topic/need and company (if provided).',
      '   - Naturally cite 1 to 2 of the selected recommendedCaseStudies with their exact live URL from candidateCaseStudies (only if relevant!).',
      '   - Propose a brief 20-minute discovery call and sign off as "Warm regards,\\nEnvint Advisory Team\\nhttps://envintglobal.com".',
      '   - Never fabricate pricing, timelines, or unverified client names.',
      '10. Return ONLY a valid JSON object matching this exact schema:',
      '{"serviceArea":"string","urgency":"High"|"Medium"|"Low","fitScore":8,"fitLabel":"Strong Fit"|"Moderate Fit"|"Low Fit"|"Non-Commercial","summary":"string","suggestedNextSteps":["string"],"recommendedCaseStudies":[{"slug":"string","relevance":"string"}],"draftReplySubject":"string","draftReplyBody":"string"}',
    ].join('\n');

    // Note: Email address, phone number, and IP address are NEVER sent to the LLM.
    const userPrompt = JSON.stringify({
      lead: {
        formType: lead.formType,
        firstName,
        company: lead.company || null,
        location: lead.location || null,
        selectedCategory: lead.category || null,
        message: sanitizedMessage || '(No message provided — form submission only)',
        receivedAt: lead.createdAt instanceof Date ? lead.createdAt.toISOString() : String(lead.createdAt),
      },
      candidateCaseStudies: rankedCaseStudies,
    });

    const result = await generateHybridAi<RawLeadTriage>({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      allowFreeTier: false, // STRICT: Private Prepaid Gemini only for client leads
      temperature: 0.25,
      maxTokens: 1600,
    });

    const raw = result.json || {};

    const serviceAreaMatch = VALID_SERVICE_AREAS.find(
      (a) => a.toLowerCase() === String(raw.serviceArea || '').trim().toLowerCase()
    );
    const serviceArea = serviceAreaMatch || 'Training / Advisory / General';

    const rawUrgency = String(raw.urgency || '').trim().toLowerCase();
    const urgency: 'High' | 'Medium' | 'Low' =
      rawUrgency === 'high' ? 'High' : rawUrgency === 'low' ? 'Low' : 'Medium';

    const parsedScore = Number(raw.fitScore);
    const fitScore = Number.isFinite(parsedScore)
      ? Math.max(1, Math.min(10, Math.round(parsedScore)))
      : 5;

    const fitLabel: LeadAiTriage['fitLabel'] =
      fitScore >= 8
        ? 'Strong Fit'
        : fitScore >= 5
          ? 'Moderate Fit'
          : raw.fitLabel === 'Non-Commercial' || lead.formType === 'NEWSLETTER_ESQ'
            ? 'Non-Commercial'
            : 'Low Fit';

    // Strictly validate every cited case study against the live Postgres map
    const seenSlugs = new Set<string>();
    const recommendedCaseStudies: LeadRecommendedCaseStudy[] = [];
    for (const item of Array.isArray(raw.recommendedCaseStudies) ? raw.recommendedCaseStudies : []) {
      const norm = normalizeSlug(String(item?.slug || ''));
      const matched = caseStudyMap.get(norm);
      if (!matched || seenSlugs.has(matched.slug)) continue;
      seenSlugs.add(matched.slug);
      recommendedCaseStudies.push({
        slug: matched.slug,
        title: matched.title,
        url: matched.url,
        relevance: String(item?.relevance || 'Relevant client engagement by Envint.')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 200),
      });
      if (recommendedCaseStudies.length >= 3) break;
    }

    const suggestedNextSteps = (Array.isArray(raw.suggestedNextSteps) ? raw.suggestedNextSteps : [])
      .map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 220))
      .filter(Boolean)
      .slice(0, 4);

    const draftReplySubject =
      String(raw.draftReplySubject || '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 160) || `Re: ${lead.category ? `${lead.category} — ` : ''}Your Inquiry with Envint`;

    const draftReplyBody =
      String(raw.draftReplyBody || '').trim().slice(0, 3000) ||
      `${firstName ? `Dear ${firstName},` : 'Hello,'}\n\nThank you for reaching out to Envint. We would be pleased to discuss your sustainability and ESG priorities.\n\nWarm regards,\nEnvint Advisory Team\nhttps://envintglobal.com`;

    const triage: LeadAiTriage = {
      serviceArea,
      urgency,
      fitScore,
      fitLabel,
      summary:
        String(raw.summary || '').replace(/\s+/g, ' ').trim().slice(0, 320) ||
        'Incoming inquiry reviewed for ESG advisory alignment.',
      suggestedNextSteps:
        suggestedNextSteps.length > 0
          ? suggestedNextSteps
          : ['Review inquiry details and schedule an initial discovery call.'],
      recommendedCaseStudies,
      draftReplySubject,
      draftReplyBody,
      analyzedAt: new Date().toISOString(),
      provider: result.provider,
      model: result.model,
    };

    // Persist in lead_submissions.metadata.aiTriage so the table & modal cache it cleanly
    const existingMeta =
      lead.metadata && typeof lead.metadata === 'object' && !Array.isArray(lead.metadata)
        ? (lead.metadata as Record<string, unknown>)
        : {};

    await db
      .update(leadSubmissions)
      .set({
        metadata: {
          ...existingMeta,
          aiTriage: triage,
        },
      })
      .where(eq(leadSubmissions.id, lead.id));

    return NextResponse.json({
      triage,
      cached: false,
      meta: {
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
      },
    });
  } catch (err: any) {
    console.error('[api/ai/lead-triage]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to triage lead with AI.' },
      { status: 502 }
    );
  }
}
