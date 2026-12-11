import type {
  EndpointHealthSummary,
  MediaAssetAuditRow,
  SitemapValidationSummary,
} from './types';
import { SITE_BASE, normalizeRoutePath } from './html-and-block-parser';
import type { RedirectRuleLite } from './link-checker';

const USER_AGENT = 'Mozilla/5.0 (compatible; EnvintAuditBot/2.0; +https://envintglobal.com/about/)';

export async function checkPublicEndpoint(path: string, estimateTokens = false): Promise<EndpointHealthSummary> {
  const url = `${SITE_BASE}${path}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    const text = res.ok ? await res.text() : '';
    const byteLength = Buffer.byteLength(text, 'utf8');
    const estimatedTokens = estimateTokens ? Math.ceil(text.length / 4) : undefined;
    let note: string | undefined;
    if (!res.ok) {
      note = `Returned HTTP ${res.status}`;
    } else if (estimateTokens && estimatedTokens && estimatedTokens > 45000) {
      note = 'Large token footprint — consider trimming verbose descriptions';
    } else if (path === '/robots.txt' && /Disallow:\s*\/\s*$/m.test(text)) {
      note = 'Warning: robots.txt contains Disallow: /';
    }
    return { url, ok: res.ok, status: res.status, byteLength, estimatedTokens, note };
  } catch (err: any) {
    return {
      url,
      ok: false,
      note: err?.message ? `Fetch failed: ${err.message}` : 'Unreachable from audit worker',
    };
  }
}

export async function validateLiveSitemap(params: {
  noIndexPaths: Set<string>;
  draftOrArchivedPaths: Set<string>;
  redirectLookup: Map<string, RedirectRuleLite>;
}): Promise<SitemapValidationSummary> {
  const findings: SitemapValidationSummary['findings'] = [];
  const sitemapUrl = `${SITE_BASE}/sitemap.xml`;

  try {
    const res = await fetch(sitemapUrl, {
      method: 'GET',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return {
        totalUrls: 0,
        duplicateCount: 0,
        noIndexLeakCount: 0,
        draftLeakCount: 0,
        redirectingUrlCount: 0,
        trailingSlashIssuesCount: 0,
        status: 'error',
        findings: [{ severity: 'error', message: `Live sitemap.xml returned HTTP ${res.status}` }],
      };
    }

    const xml = await res.text();
    const locRegex = /<loc>([^<]+)<\/loc>/gi;
    const urls: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = locRegex.exec(xml)) !== null) {
      if (m[1]) urls.push(m[1].trim());
    }

    const seen = new Set<string>();
    const duplicates: string[] = [];
    const noIndexLeaks: string[] = [];
    const draftLeaks: string[] = [];
    const redirecting: string[] = [];
    const trailingSlashBad: string[] = [];

    for (const rawUrl of urls) {
      const lower = rawUrl.toLowerCase();
      if (seen.has(lower)) duplicates.push(rawUrl);
      else seen.add(lower);

      const stripped = rawUrl.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, '') || '/';
      const norm = normalizeRoutePath(stripped);

      if (stripped !== '/' && !stripped.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(stripped)) {
        trailingSlashBad.push(rawUrl);
      }
      if (params.noIndexPaths.has(norm)) {
        noIndexLeaks.push(rawUrl);
      }
      if (params.draftOrArchivedPaths.has(norm)) {
        draftLeaks.push(rawUrl);
      }
      if (params.redirectLookup.has(norm)) {
        redirecting.push(rawUrl);
      }
    }

    if (duplicates.length > 0) {
      findings.push({
        severity: 'warning',
        message: `${duplicates.length} duplicate URL(s) in sitemap.xml`,
        sampleUrls: duplicates.slice(0, 5),
      });
    }
    if (noIndexLeaks.length > 0) {
      findings.push({
        severity: 'error',
        message: `${noIndexLeaks.length} noIndex URL(s) leaked into sitemap.xml`,
        sampleUrls: noIndexLeaks.slice(0, 5),
      });
    }
    if (draftLeaks.length > 0) {
      findings.push({
        severity: 'error',
        message: `${draftLeaks.length} DRAFT/ARCHIVED URL(s) present in sitemap.xml`,
        sampleUrls: draftLeaks.slice(0, 5),
      });
    }
    if (redirecting.length > 0) {
      findings.push({
        severity: 'warning',
        message: `${redirecting.length} redirecting/410 URL(s) listed in sitemap.xml`,
        sampleUrls: redirecting.slice(0, 5),
      });
    }
    if (trailingSlashBad.length > 0) {
      findings.push({
        severity: 'info',
        message: `${trailingSlashBad.length} URL(s) missing trailing slash`,
        sampleUrls: trailingSlashBad.slice(0, 5),
      });
    }

    const status: SitemapValidationSummary['status'] = findings.some((f) => f.severity === 'error')
      ? 'error'
      : findings.some((f) => f.severity === 'warning')
        ? 'warning'
        : 'pass';

    return {
      totalUrls: urls.length,
      duplicateCount: duplicates.length,
      noIndexLeakCount: noIndexLeaks.length,
      draftLeakCount: draftLeaks.length,
      redirectingUrlCount: redirecting.length,
      trailingSlashIssuesCount: trailingSlashBad.length,
      status,
      findings,
    };
  } catch (err: any) {
    return {
      totalUrls: 0,
      duplicateCount: 0,
      noIndexLeakCount: 0,
      draftLeakCount: 0,
      redirectingUrlCount: 0,
      trailingSlashIssuesCount: 0,
      status: 'warning',
      findings: [
        {
          severity: 'warning',
          message: `Could not fetch live sitemap.xml (${err?.message || 'network unavailable'})`,
        },
      ],
    };
  }
}

export function auditMediaAssets(
  assets: Array<{
    id: string;
    filename: string;
    url: string;
    mimeType: string;
    fileSizeBytes: number;
    width: number | null;
    height: number | null;
    altText: string | null;
    isDecorative: boolean;
  }>,
): MediaAssetAuditRow[] {
  const results: MediaAssetAuditRow[] = [];

  for (const a of assets) {
    const isImage = a.mimeType.toLowerCase().startsWith('image/');
    const issues: string[] = [];

    if (isImage && !a.isDecorative && !(a.altText || '').trim()) {
      issues.push('Missing alt text');
    }
    if (isImage && a.fileSizeBytes > 300 * 1024) {
      issues.push(`Oversized (${Math.round(a.fileSizeBytes / 1024)} KB > 300 KB)`);
    }
    if (isImage && /image\/(png|jpeg|jpg|bmp)/i.test(a.mimeType) && a.fileSizeBytes > 120 * 1024) {
      issues.push('Non-WebP/AVIF heavy image');
    }
    if (isImage && !a.mimeType.includes('svg') && (!a.width || !a.height)) {
      issues.push('Missing width/height dimensions (CLS risk)');
    }

    results.push({
      id: a.id,
      filename: a.filename,
      url: a.url,
      mimeType: a.mimeType,
      fileSizeBytes: a.fileSizeBytes,
      width: a.width,
      height: a.height,
      altText: a.altText || '',
      isDecorative: a.isDecorative,
      issues,
    });
  }

  // Sort assets with most issues & largest size first
  results.sort((a, b) => b.issues.length - a.issues.length || b.fileSizeBytes - a.fileSizeBytes);
  return results;
}
