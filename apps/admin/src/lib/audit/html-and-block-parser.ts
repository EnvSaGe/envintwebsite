import type { MissingAltImage } from './types';

export const SITE_BASE = 'https://envintglobal.com';

const ESG_FRAMEWORKS_REGEX =
  /\b(BRSR(?:\s+Core)?|CBAM|CSRD|SFDR|SBTi|GHG\s+Protocol|ISO\s*14064|ISO\s*14040|IFC(?:\s+Performance\s+Standards)?|TCFD|TNFD|GRI|ISSB|IFRS\s*S[12]|CDP|GRESB|UN\s*PRI|UNGP|LkSG|CSDDD|ESIA|ESAP|ESMS|EPR|PCAF|RE100|LCA|Scope\s*[1234])\b/gi;

const QUESTION_START_REGEX = /^(what|how|why|when|where|who|which|does|do|is|are|can|should|will)\b/i;

export function normalizeRoutePath(raw: string): string {
  const withoutHash = String(raw || '').split('#')[0].split('?')[0].trim();
  if (!withoutHash || withoutHash === '/') return '/';
  const withLead = withoutHash.startsWith('/') ? withoutHash : `/${withoutHash}`;
  return withLead.replace(/\/+$/, '').toLowerCase() || '/';
}

export function isAssetPath(p: string): boolean {
  return /\.(pdf|png|jpe?g|webp|avif|svg|gif|ico|xml|txt|zip|docx?|xlsx?|pptx?|mp4|webm)$/i.test(p);
}

export function isMediaOrDocumentUrl(raw: string): boolean {
  const clean = raw.split('?')[0].split('#')[0].trim();
  return /\.(pdf|png|jpe?g|webp|avif|svg|gif|docx?|xlsx?|pptx?)$/i.test(clean);
}

export interface ParsedContentSignals {
  plainText: string;
  wordCount: number;
  headings: Array<{ level: number; text: string }>;
  h1Count: number;
  hasSkippedHeadingLevel: boolean;
  skippedHeadingDetail?: string;
  questionHeadingCount: number;
  listOrTableCount: number;
  internalLinks: string[];
  externalLinks: string[];
  mediaUrls: string[];
  missingAltImages: MissingAltImage[];
  openingParagraph: string;
  numberCount: number;
  frameworksFound: string[];
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyHref(
  raw: string,
  internalLinks: Set<string>,
  externalLinks: Set<string>,
  mediaUrls: Set<string>,
) {
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:')
  ) {
    return;
  }

  if (trimmed.startsWith('/')) {
    if (isMediaOrDocumentUrl(trimmed)) {
      mediaUrls.add(trimmed);
    } else {
      internalLinks.add(trimmed);
    }
    return;
  }

  if (/^https?:\/\/(?:www\.)?envintglobal\.com(\/|$)/i.test(trimmed)) {
    const stripped = trimmed.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, '') || '/';
    if (isMediaOrDocumentUrl(stripped)) {
      mediaUrls.add(trimmed);
    } else {
      internalLinks.add(stripped);
    }
    return;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    if (isMediaOrDocumentUrl(trimmed)) {
      mediaUrls.add(trimmed);
    } else {
      externalLinks.add(trimmed);
    }
  }
}

function inspectHtmlSnippet(
  html: string,
  headings: Array<{ level: number; text: string }>,
  internalLinks: Set<string>,
  externalLinks: Set<string>,
  mediaUrls: Set<string>,
  missingAltImages: MissingAltImage[],
  seenMissingAltSrc: Set<string>,
  counters: { listsAndTables: number },
  paragraphs: string[],
) {
  if (!html) return;

  // Headings
  const headingRegex = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = headingRegex.exec(html)) !== null) {
    const level = Number(m[1]);
    const text = stripTags(m[2]);
    if (text) headings.push({ level, text });
  }

  // Lists & tables
  const listTableMatches = html.match(/<(ul|ol|table)\b/gi);
  if (listTableMatches) counters.listsAndTables += listTableMatches.length;

  // First paragraph candidates
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = pRegex.exec(html)) !== null) {
    const text = stripTags(m[1]);
    if (text.length >= 40) {
      paragraphs.push(text);
      if (paragraphs.length >= 3) break;
    }
  }

  // Links
  const hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
  while ((m = hrefRegex.exec(html)) !== null) {
    classifyHref(m[1] || '', internalLinks, externalLinks, mediaUrls);
  }

  // Images & alt attributes
  const imgRegex = /<img\b([^>]*)>/gi;
  while ((m = imgRegex.exec(html)) !== null) {
    const attrs = m[1] || '';
    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    const src = (srcMatch?.[1] || '').trim();
    if (!src || src.startsWith('data:')) continue;
    mediaUrls.add(src);

    const altMatch = attrs.match(/\balt\s*=\s*["']([^"']*)["']/i);
    const roleMatch = attrs.match(/\brole\s*=\s*["'](presentation|none)["']/i);
    const altVal = altMatch ? altMatch[1].trim() : null;
    if (!roleMatch && (altVal === null || altVal === '')) {
      if (!seenMissingAltSrc.has(src)) {
        seenMissingAltSrc.add(src);
        missingAltImages.push({ src, source: 'html', currentAlt: altVal ?? '' });
      }
    }
  }
}

function inspectBlocksTree(
  blocks: unknown,
  headings: Array<{ level: number; text: string }>,
  internalLinks: Set<string>,
  externalLinks: Set<string>,
  mediaUrls: Set<string>,
  missingAltImages: MissingAltImage[],
  seenMissingAltSrc: Set<string>,
  counters: { listsAndTables: number },
  textChunks: string[],
  paragraphs: string[],
) {
  if (!blocks) return;

  const walk = (val: unknown, depth = 0, parentNodeId?: string) => {
    if (!val || depth > 14) return;
    if (typeof val === 'string') {
      if (/<[a-z][\s\S]*>/i.test(val)) {
        inspectHtmlSnippet(
          val,
          headings,
          internalLinks,
          externalLinks,
          mediaUrls,
          missingAltImages,
          seenMissingAltSrc,
          counters,
          paragraphs,
        );
        const stripped = stripTags(val);
        if (stripped) textChunks.push(stripped);
      } else {
        const t = val.trim();
        if (t && !t.startsWith('/') && !t.startsWith('http') && !t.startsWith('#') && t.length > 2) {
          textChunks.push(t);
        }
      }
      return;
    }

    if (Array.isArray(val)) {
      for (const item of val) walk(item, depth + 1, parentNodeId);
      return;
    }

    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const nodeId = typeof obj.id === 'string' ? obj.id : parentNodeId;
      const nodeType = typeof obj.type === 'string' ? obj.type.toLowerCase() : '';

      // Detect normalized page-tree heading nodes
      if (nodeType === 'heading' && obj.content && typeof obj.content === 'object') {
        const c = obj.content as Record<string, unknown>;
        const tag = String(c.tag || c.level || 'h2').toLowerCase();
        const levelMatch = tag.match(/([1-6])/);
        const level = levelMatch ? Number(levelMatch[1]) : 2;
        const text = stripTags(String(c.text || c.html || ''));
        if (text) headings.push({ level, text });
      }

      // Detect normalized image nodes
      if ((nodeType === 'image' || nodeType === 'media') && obj.content && typeof obj.content === 'object') {
        const c = obj.content as Record<string, unknown>;
        const src = typeof c.src === 'string' ? c.src.trim() : typeof c.url === 'string' ? c.url.trim() : '';
        if (src && !src.startsWith('data:')) {
          mediaUrls.add(src);
          const alt = typeof c.alt === 'string' ? c.alt.trim() : '';
          if (!alt && !seenMissingAltSrc.has(src)) {
            seenMissingAltSrc.add(src);
            missingAltImages.push({ src, source: 'block', nodeId, currentAlt: '' });
          }
        }
      }

      // Detect list / accordion / FAQ / table blocks
      if (
        nodeType.includes('list') ||
        nodeType.includes('table') ||
        nodeType.includes('accordion') ||
        nodeType.includes('faq')
      ) {
        counters.listsAndTables += 1;
      }

      for (const [k, v] of Object.entries(obj)) {
        if (k === 'styles' || k === 'responsiveStyles' || k === 'id' || k === 'type' || k === 'parentId' || k === 'children') {
          continue;
        }
        if (
          (k === 'href' || k === 'url' || k === 'ctaHref' || k === 'buttonHref' || k === 'link') &&
          typeof v === 'string'
        ) {
          classifyHref(v, internalLinks, externalLinks, mediaUrls);
        } else if ((k === 'src' || k === 'image' || k === 'heroImage' || k === 'coverImageUrl' || k === 'avatarUrl') && typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed && !trimmed.startsWith('data:')) mediaUrls.add(trimmed);
        } else {
          walk(v, depth + 1, nodeId);
        }
      }
    }
  };

  // If it's a normalized PageBlockTree `{ rootIds, nodes }`, walk `nodes` directly
  if (
    typeof blocks === 'object' &&
    blocks !== null &&
    'nodes' in (blocks as Record<string, unknown>) &&
    typeof (blocks as Record<string, unknown>).nodes === 'object'
  ) {
    const nodes = (blocks as { nodes: Record<string, unknown> }).nodes;
    for (const [id, node] of Object.entries(nodes || {})) {
      walk(node, 0, id);
    }
    return;
  }

  walk(blocks, 0);
}

export function parseContentSignals(params: {
  title?: string | null;
  h1Heading?: string | null;
  htmlSources?: Array<string | null | undefined>;
  blockSources?: Array<unknown>;
  extraPlainText?: Array<string | null | undefined>;
  extraMediaUrls?: Array<string | null | undefined>;
  implicitH1?: boolean;
}): ParsedContentSignals {
  const headings: Array<{ level: number; text: string }> = [];
  const internalLinks = new Set<string>();
  const externalLinks = new Set<string>();
  const mediaUrls = new Set<string>();
  const missingAltImages: MissingAltImage[] = [];
  const seenMissingAltSrc = new Set<string>();
  const counters = { listsAndTables: 0 };
  const textChunks: string[] = [];
  const paragraphs: string[] = [];

  if (params.h1Heading && params.h1Heading.trim()) {
    headings.push({ level: 1, text: params.h1Heading.trim() });
  } else if (params.implicitH1 && params.title && params.title.trim()) {
    headings.push({ level: 1, text: params.title.trim() });
  }

  for (const html of params.htmlSources || []) {
    if (!html) continue;
    inspectHtmlSnippet(
      html,
      headings,
      internalLinks,
      externalLinks,
      mediaUrls,
      missingAltImages,
      seenMissingAltSrc,
      counters,
      paragraphs,
    );
    const text = stripTags(html);
    if (text) textChunks.push(text);
  }

  for (const blk of params.blockSources || []) {
    if (!blk) continue;
    inspectBlocksTree(
      blk,
      headings,
      internalLinks,
      externalLinks,
      mediaUrls,
      missingAltImages,
      seenMissingAltSrc,
      counters,
      textChunks,
      paragraphs,
    );
  }

  for (const extra of params.extraPlainText || []) {
    if (extra && extra.trim()) {
      const clean = stripTags(extra);
      if (clean) {
        textChunks.push(clean);
        if (paragraphs.length === 0 && clean.length >= 40) {
          paragraphs.push(clean);
        }
      }
    }
  }

  for (const media of params.extraMediaUrls || []) {
    if (media && media.trim() && !media.startsWith('data:')) {
      mediaUrls.add(media.trim());
    }
  }

  const plainText = textChunks.join(' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;

  // Deduplicate H1 count if both h1Heading and block h1 match identically
  const h1List = headings.filter((h) => h.level === 1);
  const uniqueH1Texts = new Set(h1List.map((h) => h.text.toLowerCase()));
  const h1Count = uniqueH1Texts.size;

  // Check skipped heading levels (e.g. H1 -> H3 or H2 -> H4)
  let hasSkippedHeadingLevel = false;
  let skippedHeadingDetail: string | undefined;
  let prevLevel = 0;
  for (const h of headings) {
    if (prevLevel > 0 && h.level > prevLevel + 1) {
      hasSkippedHeadingLevel = true;
      skippedHeadingDetail = `H${prevLevel} → H${h.level} ("${h.text.slice(0, 40)}")`;
      break;
    }
    prevLevel = h.level;
  }

  const questionHeadingCount = headings.filter(
    (h) => h.level >= 2 && (h.text.includes('?') || QUESTION_START_REGEX.test(h.text)),
  ).length;

  // Concrete numbers/stats (percentages, years, currency, quantities)
  const numberMatches = plainText.match(/\b\d+(?:[.,]\d+)?(?:\s*%|\+|x|\s*(?:bn|mn|million|billion|GW|MW|tCO2e?|kg|tons?|tonnes?|crore|lakh|companies|clients|countries|years?))?\b/gi) || [];
  const numberCount = numberMatches.length;

  const frameworkSet = new Set<string>();
  let fm: RegExpExecArray | null;
  ESG_FRAMEWORKS_REGEX.lastIndex = 0;
  while ((fm = ESG_FRAMEWORKS_REGEX.exec(plainText)) !== null) {
    frameworkSet.add(fm[0].toUpperCase().replace(/\s+/g, ' '));
  }

  return {
    plainText,
    wordCount,
    headings,
    h1Count,
    hasSkippedHeadingLevel,
    skippedHeadingDetail,
    questionHeadingCount,
    listOrTableCount: counters.listsAndTables,
    internalLinks: Array.from(internalLinks),
    externalLinks: Array.from(externalLinks),
    mediaUrls: Array.from(mediaUrls),
    missingAltImages,
    openingParagraph: paragraphs[0] || plainText.slice(0, 320),
    numberCount,
    frameworksFound: Array.from(frameworkSet),
  };
}
