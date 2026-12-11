import { normalizeRoutePath } from './html-and-block-parser';

/**
 * Safely rewrites URLs inside HTML strings (`href="..."`, `href='...'`)
 * and recursively inside normalized JSONB block trees (`publishedBlocks`, `draftBlocks`, `contentBlocks`).
 *
 * Matches both relative paths (`/old`, `/old/`) and absolute `https://envintglobal.com/old` forms
 * when `oldUrl` is an internal path, or exact match when `oldUrl` is an external URL.
 */

function isInternalTarget(url: string): boolean {
  const t = url.trim();
  return t.startsWith('/') || /^https?:\/\/(?:www\.)?envintglobal\.com(\/|$)/i.test(t);
}

function normalizeComparable(raw: string): string {
  const t = raw.trim();
  if (/^https?:\/\/(?:www\.)?envintglobal\.com(\/|$)/i.test(t)) {
    return normalizeRoutePath(t.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, '') || '/');
  }
  if (t.startsWith('/')) {
    return normalizeRoutePath(t);
  }
  return t.replace(/\/+$/, '');
}

function formatReplacement(oldRaw: string, newTarget: string): string {
  const trimmedNew = newTarget.trim();
  // Preserve query/hash on oldRaw if newTarget doesn't already include one
  const hashIdx = oldRaw.indexOf('#');
  const hashPart = hashIdx >= 0 && !trimmedNew.includes('#') ? oldRaw.slice(hashIdx) : '';

  if (/^https?:\/\//i.test(trimmedNew)) {
    return `${trimmedNew}${hashPart}`;
  }
  // Normalize internal replacement with trailing slash (except root `/` and file assets)
  const cleanPath = trimmedNew.startsWith('/') ? trimmedNew : `/${trimmedNew}`;
  if (cleanPath === '/' || /\.[a-z0-9]{2,5}$/i.test(cleanPath)) {
    return `${cleanPath}${hashPart}`;
  }
  const withTrailing = `${cleanPath.replace(/\/+$/, '')}/`;
  return `${withTrailing}${hashPart}`;
}

export function replaceUrlInHtml(
  html: string | null | undefined,
  oldUrl: string,
  newUrl: string,
): { html: string; count: number } {
  if (!html || !oldUrl.trim() || !newUrl.trim()) {
    return { html: html || '', count: 0 };
  }
  const oldInternal = isInternalTarget(oldUrl);
  const targetComparable = normalizeComparable(oldUrl);
  let count = 0;

  const updated = html.replace(/(\bhref\s*=\s*)(["'])([^"']+)\2/gi, (full, prefix, quote, foundUrl) => {
    const foundInternal = isInternalTarget(foundUrl);
    if (oldInternal !== foundInternal) return full;
    if (normalizeComparable(foundUrl) === targetComparable) {
      count += 1;
      return `${prefix}${quote}${formatReplacement(foundUrl, newUrl)}${quote}`;
    }
    return full;
  });

  return { html: updated, count };
}

export function replaceUrlInBlocks(
  blocks: unknown,
  oldUrl: string,
  newUrl: string,
): { blocks: unknown; count: number } {
  if (!blocks || !oldUrl.trim() || !newUrl.trim()) {
    return { blocks, count: 0 };
  }
  const oldInternal = isInternalTarget(oldUrl);
  const targetComparable = normalizeComparable(oldUrl);
  let totalCount = 0;

  const transform = (val: unknown, keyName?: string): unknown => {
    if (val === null || val === undefined) return val;

    if (typeof val === 'string') {
      if (
        keyName &&
        (keyName === 'href' ||
          keyName === 'url' ||
          keyName === 'ctaHref' ||
          keyName === 'buttonHref' ||
          keyName === 'link')
      ) {
        const foundInternal = isInternalTarget(val);
        if (oldInternal === foundInternal && normalizeComparable(val) === targetComparable) {
          totalCount += 1;
          return formatReplacement(val, newUrl);
        }
        return val;
      }
      if (val.includes('href=')) {
        const res = replaceUrlInHtml(val, oldUrl, newUrl);
        totalCount += res.count;
        return res.html;
      }
      return val;
    }

    if (Array.isArray(val)) {
      return val.map((item) => transform(item));
    }

    if (typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = transform(v, k);
      }
      return out;
    }

    return val;
  };

  const next = transform(blocks);
  return { blocks: next, count: totalCount };
}

/**
 * Updates `alt` attribute for a specific image URL inside HTML and JSONB block trees.
 */
export function updateImageAltInHtml(
  html: string | null | undefined,
  imgSrc: string,
  newAlt: string,
): { html: string; count: number } {
  if (!html || !imgSrc.trim()) return { html: html || '', count: 0 };
  const safeAlt = newAlt.replace(/"/g, '&quot;').trim();
  let count = 0;

  const updated = html.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch || srcMatch[1].trim() !== imgSrc.trim()) return full;
    count += 1;
    if (/\balt\s*=\s*["'][^"']*["']/i.test(attrs)) {
      return `<img${attrs.replace(/\balt\s*=\s*["'][^"']*["']/i, `alt="${safeAlt}"`)}>`;
    }
    return `<img alt="${safeAlt}"${attrs}>`;
  });

  return { html: updated, count };
}

export function updateImageAltInBlocks(
  blocks: unknown,
  imgSrc: string,
  newAlt: string,
): { blocks: unknown; count: number } {
  if (!blocks || !imgSrc.trim()) return { blocks, count: 0 };
  let count = 0;

  const walk = (val: unknown): unknown => {
    if (!val) return val;
    if (typeof val === 'string') {
      if (val.includes('<img')) {
        const res = updateImageAltInHtml(val, imgSrc, newAlt);
        count += res.count;
        return res.html;
      }
      return val;
    }
    if (Array.isArray(val)) return val.map(walk);
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        out[k] = walk(v);
      }
      if (
        (typeof out.src === 'string' && out.src.trim() === imgSrc.trim()) ||
        (typeof out.url === 'string' && out.url.trim() === imgSrc.trim() && 'alt' in out)
      ) {
        out.alt = newAlt.trim();
        count += 1;
      }
      return out;
    }
    return val;
  };

  return { blocks: walk(blocks), count };
}
