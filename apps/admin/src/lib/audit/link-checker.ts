import dns from 'dns/promises';
import net from 'net';
import { SITE_BASE, normalizeRoutePath } from './html-and-block-parser';

export interface HttpProbeResult {
  kind: 'ok' | 'redirect' | 'broken' | 'blocked' | 'timeout';
  status?: number;
  redirectTo?: string;
}

export interface RedirectRuleLite {
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
}

/**
 * Legacy static redirects from `apps/web/public/_redirects` (also used for 1-click DB seed).
 */
export const STATIC_LEGACY_REDIRECTS: Array<{
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
  note: string;
}> = [
  { sourcePath: '/member', destinationPath: '/about/', statusCode: 301, note: 'Legacy WP member index' },
  { sourcePath: '/careers', destinationPath: '/careers-at-envint/', statusCode: 301, note: 'Legacy careers shortcut' },
  { sourcePath: '/understanding-emissions', destinationPath: '/ghg-emissions-explained-a-clear-guide/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/a-practical-guide-to-carbon-accounting', destinationPath: '/carbon-accounting-a-practical-guide/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/eu-taxonomy-framework-a-clear-guide', destinationPath: '/the-eu-taxonomy-demystified/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/brsr-compliance-for-the-top-1000-listed-entities-and-their-value-chain-partners', destinationPath: '/brsr-compliance-for-the-top-1000-listed-entities/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/esg-compliance-in-india', destinationPath: '/esg-compliance-in-india-key-guidelines/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/esg-reporting-in-india', destinationPath: '/esg-reporting-in-india-past-and-present/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/choosing-the-right-esg-consulting-firm-in-india-a-strategic-guide', destinationPath: '/choosing-the-right-esg-consulting-firm/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/minimizing-impact-utilizing-lca-pcf-and-epd-for-product-sustainability', destinationPath: '/lca-pcf-and-epd-for-product-sustainability/', statusCode: 301, note: 'WP migration slug update' },
  { sourcePath: '/v3/corporate-sustainability', destinationPath: '/sustainability-integration/', statusCode: 301, note: 'Legacy v3 service route' },
  { sourcePath: '/v3/responsible-investment', destinationPath: '/responsible-investment/', statusCode: 301, note: 'Legacy v3 service route' },
  { sourcePath: '/v3/climate-action', destinationPath: '/climate-action/', statusCode: 301, note: 'Legacy v3 service route' },
  { sourcePath: '/elementor-hf/header', destinationPath: '', statusCode: 410, note: 'Obsolete Elementor header' },
  { sourcePath: '/elementor-hf/footer', destinationPath: '', statusCode: 410, note: 'Obsolete Elementor footer' },
];

const USER_AGENT =
  'Mozilla/5.0 (compatible; EnvintAuditBot/2.0; +https://envintglobal.com/about/)';

function isPrivateIpAddress(ip: string): boolean {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateIpAddress(lower.slice(7));
    }
    return false;
  }

  return true;
}

/**
 * Strict SSRF guard: only permits public `http:` / `https:` hosts resolving to public IPs.
 */
export async function isSafeExternalUrl(rawUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }

    if (net.isIP(host)) {
      return !isPrivateIpAddress(host);
    }

    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (records.length === 0) return false;
    return records.every((rec) => !isPrivateIpAddress(rec.address));
  } catch {
    return false;
  }
}

export async function probeLiveInternalPath(
  normPath: string,
  redirectLookup: Map<string, RedirectRuleLite>,
): Promise<HttpProbeResult> {
  // 1. Check known DB + legacy redirects first (instant O(1), resolves chain to final target)
  const directRule = redirectLookup.get(normPath);
  if (directRule) {
    if (directRule.statusCode === 410) {
      return { kind: 'broken', status: 410 };
    }
    let finalDest = directRule.destinationPath;
    const visited = new Set([normPath]);
    for (let hops = 0; hops < 5; hops++) {
      const nextNorm = normalizeRoutePath(finalDest);
      if (visited.has(nextNorm)) break;
      visited.add(nextNorm);
      const chained = redirectLookup.get(nextNorm);
      if (chained && chained.destinationPath) {
        finalDest = chained.destinationPath;
      } else {
        break;
      }
    }
    return {
      kind: 'redirect',
      status: directRule.statusCode,
      redirectTo: finalDest,
    };
  }

  // 2. Probe live site with trailing slash
  const probeUrl = `${SITE_BASE}${normPath === '/' ? '/' : `${normPath}/`}`;
  try {
    let res = await fetch(probeUrl, {
      method: 'HEAD',
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (res.status === 405) {
      res = await fetch(probeUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(4500),
      });
    }

    if (res.status >= 200 && res.status < 300) {
      return { kind: 'ok', status: res.status };
    }

    if (res.status >= 300 && res.status < 400) {
      const location = (res.headers.get('location') || '').trim();
      const targetNorm = location
        ? normalizeRoutePath(location.replace(/^https?:\/\/(?:www\.)?envintglobal\.com/i, ''))
        : '';
      if (targetNorm && targetNorm === normPath) {
        return { kind: 'ok', status: 200 };
      }
      return {
        kind: 'redirect',
        status: res.status,
        redirectTo: location || undefined,
      };
    }

    return { kind: 'broken', status: res.status };
  } catch {
    return { kind: 'broken' };
  }
}

/**
 * Unlimited batched internal link verification (replaces the legacy 40-link slice cap).
 */
export async function verifyInternalPaths(
  paths: Set<string>,
  redirectLookup: Map<string, RedirectRuleLite>,
): Promise<Map<string, HttpProbeResult>> {
  const results = new Map<string, HttpProbeResult>();
  const list = Array.from(paths);
  const CONCURRENCY = 10;

  for (let i = 0; i < list.length; i += CONCURRENCY) {
    const batch = list.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      batch.map(async (p) => [p, await probeLiveInternalPath(p, redirectLookup)] as const),
    );
    for (const [p, result] of settled) {
      results.set(p, result);
    }
  }

  return results;
}

/**
 * SSRF-safe external link prober with polite per-domain pacing and bot-block distinction.
 */
export async function verifyExternalUrls(urls: Set<string>): Promise<Map<string, HttpProbeResult>> {
  const results = new Map<string, HttpProbeResult>();
  const list = Array.from(urls).slice(0, 150); // guard against extreme runtimes while covering real site outbound links
  const CONCURRENCY = 8;

  const probeOne = async (rawUrl: string): Promise<HttpProbeResult> => {
    const safe = await isSafeExternalUrl(rawUrl);
    if (!safe) {
      return { kind: 'blocked', status: 403 };
    }
    try {
      let res = await fetch(rawUrl, {
        method: 'HEAD',
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
        signal: AbortSignal.timeout(5000),
      });
      if (res.status === 405 || res.status === 403 || res.status === 400) {
        res = await fetch(rawUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
          signal: AbortSignal.timeout(5000),
        });
      }

      if (res.status >= 200 && res.status < 400) {
        return { kind: 'ok', status: res.status };
      }
      if (res.status === 403 || res.status === 429 || res.status === 999) {
        // Many platforms (LinkedIn, Cloudflare-protected sites) block headless checks even though live
        return { kind: 'blocked', status: res.status };
      }
      if (res.status === 404 || res.status === 410 || res.status >= 500) {
        return { kind: 'broken', status: res.status };
      }
      return { kind: 'blocked', status: res.status };
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        return { kind: 'timeout' };
      }
      return { kind: 'broken' };
    }
  };

  for (let i = 0; i < list.length; i += CONCURRENCY) {
    const batch = list.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map(async (u) => [u, await probeOne(u)] as const));
    for (const [u, result] of settled) {
      results.set(u, result);
    }
  }

  return results;
}

/**
 * Checks image / PDF / media URLs referenced by content records (resolving relative `/images/...` against SITE_BASE).
 */
export async function verifyMediaUrls(mediaUrls: Set<string>): Promise<Map<string, HttpProbeResult>> {
  const results = new Map<string, HttpProbeResult>();
  const list = Array.from(mediaUrls).slice(0, 120);
  const CONCURRENCY = 10;

  const probeAsset = async (raw: string): Promise<HttpProbeResult> => {
    const fullUrl = raw.startsWith('/') ? `${SITE_BASE}${raw}` : raw;
    if (!/^https?:\/\//i.test(fullUrl)) return { kind: 'broken' };
    const safe = await isSafeExternalUrl(fullUrl);
    if (!safe) return { kind: 'blocked', status: 403 };

    try {
      let res = await fetch(fullUrl, {
        method: 'HEAD',
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(4500),
      });
      if (res.status === 405) {
        res = await fetch(fullUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: { 'User-Agent': USER_AGENT, Range: 'bytes=0-64' },
          signal: AbortSignal.timeout(4500),
        });
      }
      if (res.status >= 200 && res.status < 400) return { kind: 'ok', status: res.status };
      if (res.status === 403) return { kind: 'blocked', status: 403 };
      return { kind: 'broken', status: res.status };
    } catch {
      return { kind: 'broken' };
    }
  };

  for (let i = 0; i < list.length; i += CONCURRENCY) {
    const batch = list.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map(async (u) => [u, await probeAsset(u)] as const));
    for (const [u, result] of settled) {
      results.set(u, result);
    }
  }

  return results;
}
