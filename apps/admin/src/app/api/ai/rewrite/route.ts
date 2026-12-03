import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/clerk-rbac';
import { generateHybridAi } from '@/lib/ai-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RewriteAction =
  | 'polish'
  | 'executive'
  | 'bullets'
  | 'numbered'
  | 'shorten'
  | 'takeaways'
  | 'headline'
  | 'custom';

const ALLOWED_ACTIONS = new Set<RewriteAction>([
  'polish',
  'executive',
  'bullets',
  'numbered',
  'shorten',
  'takeaways',
  'headline',
  'custom',
]);

const ACTION_INSTRUCTIONS: Record<Exclude<RewriteAction, 'custom'>, string> = {
  polish:
    'Fix grammar, spelling, punctuation, and sentence flow while keeping the exact meaning, facts, and structure. Bold important lead-in terms only if already appropriate.',
  executive:
    'Rewrite in sharp, authoritative B2B ESG & sustainability advisory prose suitable for CXOs, board members, and institutional investors. Keep all facts and numbers strictly accurate.',
  bullets:
    'Convert this text into a clean unordered bullet list (<ul><li>...</li></ul>). Put a bold lead-in phrase (<strong>...</strong>) at the start of each bullet where natural. Keep all original facts.',
  numbered:
    'Convert this text into a clear numbered list (<ol><li>...</li></ol>) with concise, logical points. Use <strong> for short lead-in labels where helpful. Keep all original facts.',
  shorten:
    'Make this text 35-45% shorter and punchier without dropping any key facts, regulations, or numbers.',
  takeaways:
    'Create a concise "Key Takeaways" summary block from this text using <p><strong>Key Takeaways</strong></p> followed by a 3 to 4 item <ul><li>...</li></ul> list.',
  headline:
    'Improve this heading so it is clearer, sharper, and scannable for a senior B2B ESG audience. Return plain text only (no HTML tags, no surrounding quotes, under 12 words).',
};

/**
 * Strict server-side HTML allowlist scrub for AI-generated editorial blocks.
 * Keeps only safe prose/list formatting tags and strips scripts, inline styles,
 * event handlers, and dangerous URLs.
 */
function sanitizeAiHtml(raw: string): string {
  let html = raw.trim();

  // Strip optional markdown code fences
  const fence = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fence) html = fence[1].trim();

  // Drop dangerous container blocks completely
  html = html.replace(/<(script|style|iframe|object|embed|form|svg)[^>]*>[\s\S]*?<\/\1>/gi, '');
  html = html.replace(/<(script|style|iframe|object|embed|input|meta|link)[^>]*\/?>/gi, '');

  // Strip all event handlers and style/class/id attributes
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  html = html.replace(/\s+(?:style|class|id|data-[a-z0-9-]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize javascript:/data: links
  html = html.replace(/href\s*=\s*["']\s*(?:javascript|data):[^"']*["']/gi, 'href="#"');

  // Allow only safe editorial tags; unwrap any unknown tag
  const allowedTagRe = /^\/?(?:p|strong|b|em|i|u|ul|ol|li|br|a|blockquote|h2|h3|h4)$/i;
  html = html.replace(/<(\/?[a-z0-9]+)(\s[^>]*)?\/?>/gi, (full, tagName: string, attrs: string = '') => {
    if (!allowedTagRe.test(tagName)) return '';
    if (tagName.toLowerCase() === 'a') {
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const href = (hrefMatch?.[1] || hrefMatch?.[2] || '#').trim();
      const safeHref = /^(https?:|mailto:|\/|#)/i.test(href) ? href : '#';
      const isExternal = /^https?:/i.test(safeHref);
      return isExternal
        ? `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${safeHref}">`;
    }
    if (tagName.toLowerCase() === 'br') return '<br>';
    return `<${tagName.toLowerCase()}>`;
  });

  // If the model returned plain text without block tags, wrap paragraphs cleanly
  if (html && !/<(?:p|ul|ol|blockquote|h[2-4])\b/i.test(html)) {
    html = html
      .split(/\n{2,}/)
      .map((para) => `<p>${para.replace(/\n/g, '<br>').trim()}</p>`)
      .join('');
  }

  return html.trim();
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

  const action = String(body?.action || 'polish') as RewriteAction;
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json({ error: `Unsupported rewrite action: ${action}` }, { status: 400 });
  }

  const isHeading = body?.mode === 'heading' || action === 'headline';
  const inputText = String(body?.content || '').trim();
  const customInstruction = String(body?.customInstruction || '').trim().slice(0, 300);

  if (!inputText) {
    return NextResponse.json({ error: 'Add some text in this block before using AI.' }, { status: 400 });
  }
  if (inputText.length > 8000) {
    return NextResponse.json({ error: 'Block text is too long (max 8,000 characters).' }, { status: 400 });
  }
  if (action === 'custom' && !customInstruction) {
    return NextResponse.json({ error: 'Please enter a custom instruction.' }, { status: 400 });
  }

  const instruction =
    action === 'custom'
      ? `Follow this editor instruction faithfully while preserving all factual accuracy: "${customInstruction}"`
      : ACTION_INSTRUCTIONS[action];

  const systemPrompt = isHeading
    ? [
        'You are a senior B2B editorial copywriter for Envint (an ESG, sustainability, and climate advisory firm).',
        instruction,
        'Return ONLY a JSON object: {"text":"improved heading plain text"}',
      ].join('\n')
    : [
        'You are a senior B2B editorial copywriter for Envint (an ESG, sustainability, decarbonization, and responsible investment consulting firm).',
        instruction,
        'STRICT OUTPUT RULES:',
        '- Preserve all factual claims, numbers, dates, regulatory names, and acronyms. Never invent data.',
        '- Output clean semantic HTML using ONLY these tags: <p>, <strong>, <em>, <u>, <ul>, <ol>, <li>, <br>, <a>, <blockquote>.',
        '- Do NOT include inline style attributes, class attributes, markdown syntax (** or -), or <div> wrappers.',
        '- Return ONLY a valid JSON object: {"html":"<p>...</p>"}',
      ].join('\n');

  const userPrompt = isHeading
    ? `Original heading:\n${inputText}`
    : `Original block content:\n${inputText}`;

  try {
    const result = await generateHybridAi<{ html?: string; text?: string }>({
      systemPrompt,
      userPrompt,
      jsonMode: true,
      allowFreeTier: true,
      temperature: 0.3,
      maxTokens: 1600,
    });

    if (isHeading) {
      const text = String(result.json?.text || result.json?.html || '')
        .replace(/<[^>]+>/g, '')
        .replace(/^["']|["']$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) {
        return NextResponse.json({ error: 'AI returned an empty heading. Please try again.' }, { status: 502 });
      }
      return NextResponse.json({
        text,
        meta: {
          provider: result.provider,
          model: result.model,
          keySlot: result.keySlot ?? null,
          fallbackUsed: result.fallbackUsed,
          latencyMs: result.latencyMs,
        },
      });
    }

    const rawHtml = String(result.json?.html || result.json?.text || '');
    const html = sanitizeAiHtml(rawHtml);
    if (!html) {
      return NextResponse.json({ error: 'AI returned empty content. Please try again.' }, { status: 502 });
    }

    return NextResponse.json({
      html,
      meta: {
        provider: result.provider,
        model: result.model,
        keySlot: result.keySlot ?? null,
        fallbackUsed: result.fallbackUsed,
        latencyMs: result.latencyMs,
      },
    });
  } catch (err: any) {
    console.error('[api/ai/rewrite]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to rewrite text with AI.' },
      { status: 502 }
    );
  }
}
