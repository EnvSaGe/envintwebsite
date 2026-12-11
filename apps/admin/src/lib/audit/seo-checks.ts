import type { AuditContentType, AuditIssue, AuditedContentItem } from './types';
import { SITE_BASE, normalizeRoutePath } from './html-and-block-parser';

export interface SeoCheckInput {
  contentType: AuditContentType;
  path: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogImageUrl: string;
  coverImageUrl: string;
  noIndex: boolean;
  categories: string[];
  wordCount: number;
  h1Count: number;
  hasSkippedHeadingLevel: boolean;
  skippedHeadingDetail?: string;
  missingAltCount: number;
}

const UTILITY_THIN_OK_PATHS = new Set([
  '/disclaimer',
  '/privacy-policy',
  '/cookie-policy',
  '/terms-of-use',
  '/terms-and-conditions',
  '/search',
  '/connect',
  '/connect-gbc2024',
]);

export function runOnPageSeoChecks(input: SeoCheckInput): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const title = input.seoTitle.trim();
  const desc = input.seoDescription.trim();
  const canonical = input.canonicalUrl.trim();
  const image = (input.ogImageUrl || input.coverImageUrl).trim();

  // 1. SEO Title checks
  if (!title) {
    issues.push({
      code: 'missing_seo_title',
      severity: 'warning',
      category: 'seo',
      message: 'Missing SEO title',
    });
  } else if (title.length < 30) {
    issues.push({
      code: 'seo_title_short',
      severity: 'info',
      category: 'seo',
      message: `SEO title is short (${title.length} chars — aim for 45–60)`,
    });
  } else if (title.length > 60) {
    issues.push({
      code: 'seo_title_long',
      severity: 'info',
      category: 'seo',
      message: `SEO title too long (${title.length}/60 chars)`,
    });
  }

  // 2. Meta Description checks
  if (!desc) {
    issues.push({
      code: 'missing_seo_description',
      severity: 'warning',
      category: 'seo',
      message: 'Missing meta description',
    });
  } else if (desc.length < 70) {
    issues.push({
      code: 'seo_description_short',
      severity: 'info',
      category: 'seo',
      message: `Meta description is short (${desc.length} chars — aim for 120–158)`,
    });
  } else if (desc.length > 160) {
    issues.push({
      code: 'seo_description_long',
      severity: 'info',
      category: 'seo',
      message: `Meta description exceeds 160 chars (${desc.length})`,
    });
  }

  // 3. Canonical URL validation
  if (canonical) {
    const validAbs = /^https?:\/\/[^\s]+$/i.test(canonical);
    const validRel = canonical.startsWith('/') && !canonical.includes(' ');
    if (!validAbs && !validRel) {
      issues.push({
        code: 'malformed_canonical',
        severity: 'error',
        category: 'seo',
        message: `Malformed canonical URL: "${canonical}"`,
        detail: canonical,
      });
    } else if (validAbs && canonical.toLowerCase().startsWith(SITE_BASE)) {
      const cNorm = normalizeRoutePath(canonical.slice(SITE_BASE.length));
      if (cNorm !== input.path) {
        issues.push({
          code: 'canonical_mismatch',
          severity: 'warning',
          category: 'seo',
          message: `Canonical points to different path (${cNorm})`,
          detail: canonical,
        });
      }
    }
  }

  // 4. Unintended noIndex on published item
  if (input.noIndex) {
    issues.push({
      code: 'unintended_noindex',
      severity: 'warning',
      category: 'seo',
      message: 'Published item has noIndex enabled (hidden from Google & sitemap)',
    });
  }

  // 5. Cover / OpenGraph image
  if (!image) {
    issues.push({
      code: 'missing_cover_image',
      severity: 'warning',
      category: 'media',
      message: 'Missing cover / OpenGraph social image',
    });
  }

  // 6. Heading structure
  if (input.h1Count === 0) {
    issues.push({
      code: 'missing_h1',
      severity: 'warning',
      category: 'seo',
      message: 'Missing primary H1 heading',
    });
  } else if (input.h1Count > 1) {
    issues.push({
      code: 'multiple_h1',
      severity: 'info',
      category: 'seo',
      message: `Multiple H1 headings detected (${input.h1Count})`,
    });
  }

  if (input.hasSkippedHeadingLevel) {
    issues.push({
      code: 'skipped_heading_level',
      severity: 'info',
      category: 'seo',
      message: `Skipped heading level: ${input.skippedHeadingDetail || 'H1 → H3'}`,
    });
  }

  // 7. Thin content (<300 words on editorial/service pages)
  const requiresDepth =
    (input.contentType === 'insight' || input.contentType === 'case-study' || input.contentType === 'service') &&
    !UTILITY_THIN_OK_PATHS.has(input.path);
  if (requiresDepth && input.wordCount < 250) {
    issues.push({
      code: 'thin_content',
      severity: 'warning',
      category: 'seo',
      message: `Thin content (${input.wordCount} words — aim for 300+)`,
    });
  }

  // 8. Missing hub / sector categories
  if ((input.contentType === 'insight' || input.contentType === 'case-study') && input.categories.length === 0) {
    issues.push({
      code: 'missing_category',
      severity: 'warning',
      category: 'media',
      message:
        input.contentType === 'insight'
          ? 'No hub category assigned (Enviki / Envision)'
          : 'No sector / service category assigned',
    });
  }

  // 9. Image alt attributes
  if (input.missingAltCount > 0) {
    issues.push({
      code: 'missing_image_alt',
      severity: 'warning',
      category: 'media',
      message: `${input.missingAltCount} image(s) missing alt text`,
    });
  }

  return issues;
}

/**
 * Cross-site duplicate SEO title & duplicate meta description detector.
 */
export function attachDuplicateMetaIssues(items: AuditedContentItem[]): void {
  const titleMap = new Map<string, AuditedContentItem[]>();
  const descMap = new Map<string, AuditedContentItem[]>();

  for (const item of items) {
    const t = item.seoTitle.trim().toLowerCase();
    const d = item.seoDescription.trim().toLowerCase();
    if (t) {
      const list = titleMap.get(t) || [];
      list.push(item);
      titleMap.set(t, list);
    }
    if (d && d.length >= 25) {
      const list = descMap.get(d) || [];
      list.push(item);
      descMap.set(d, list);
    }
  }

  for (const [, dupes] of titleMap.entries()) {
    if (dupes.length <= 1) continue;
    for (const item of dupes) {
      const others = dupes
        .filter((d) => d.id !== item.id)
        .map((d) => d.path)
        .slice(0, 3)
        .join(', ');
      item.issues.push({
        code: 'duplicate_seo_title',
        severity: 'warning',
        category: 'seo',
        message: `Duplicate SEO title shared with ${others}`,
        detail: others,
      });
    }
  }

  for (const [, dupes] of descMap.entries()) {
    if (dupes.length <= 1) continue;
    for (const item of dupes) {
      const others = dupes
        .filter((d) => d.id !== item.id)
        .map((d) => d.path)
        .slice(0, 3)
        .join(', ');
      item.issues.push({
        code: 'duplicate_seo_description',
        severity: 'warning',
        category: 'seo',
        message: `Duplicate meta description shared with ${others}`,
        detail: others,
      });
    }
  }
}
