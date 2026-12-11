import crypto from 'node:crypto';
import { db, siteSettings, eq } from '@envint/db';
import { SEO_SETTINGS_KEYS } from '@envint/shared';
import { decryptSecret, encryptSecret, maskSecret } from './secret-crypto';

export interface StoredGscConfig {
  propertyUrl: string;
  clientEmail: string;
  encryptedServiceAccountJson: string;
  updatedAt: string;
  updatedBy?: string;
  lastTestedAt?: string | null;
  lastTestOk?: boolean | null;
  lastTestMessage?: string | null;
}

export interface StoredBingConfig {
  siteUrl: string;
  apiKeyMasked: string;
  encryptedApiKey: string;
  updatedAt: string;
  updatedBy?: string;
  lastTestedAt?: string | null;
  lastTestOk?: boolean | null;
  lastTestMessage?: string | null;
}

export interface StoredSearchIntegrations {
  gsc: StoredGscConfig | null;
  bing: StoredBingConfig | null;
}

export interface SearchIntegrationsPublicStatus {
  gsc: {
    configured: boolean;
    propertyUrl: string;
    clientEmail: string;
    updatedAt: string | null;
    updatedBy: string | null;
    lastTestedAt: string | null;
    lastTestOk: boolean | null;
    lastTestMessage: string | null;
  };
  bing: {
    configured: boolean;
    siteUrl: string;
    apiKeyMasked: string;
    updatedAt: string | null;
    updatedBy: string | null;
    lastTestedAt: string | null;
    lastTestOk: boolean | null;
    lastTestMessage: string | null;
  };
}

export interface SearchPerformanceRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface ProviderPerformanceResult {
  connected: boolean;
  ok: boolean;
  siteLabel: string;
  windowLabel: string;
  totalClicks: number;
  totalImpressions: number;
  avgCtr: number;
  avgPosition: number;
  topQueries: SearchPerformanceRow[];
  topPages: SearchPerformanceRow[];
  error?: string;
}

export interface LiveSearchPerformanceSnapshot {
  fetchedAt: string;
  fromCache: boolean;
  google: ProviderPerformanceResult;
  bing: ProviderPerformanceResult;
}

interface ParsedServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

// Short in-memory cache (10 minutes) so live Search Console / Bing metrics take ZERO extra DB rows
let cachedSnapshot: { expiresAt: number; data: LiveSearchPerformanceSnapshot } | null = null;

export function clearSearchPerformanceCache() {
  cachedSnapshot = null;
}

export async function readStoredSearchIntegrations(): Promise<StoredSearchIntegrations> {
  const rows = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, SEO_SETTINGS_KEYS.SEARCH_INTEGRATIONS))
    .limit(1);

  const raw = rows[0]?.valueJson as Partial<StoredSearchIntegrations> | null | undefined;
  return {
    gsc: raw?.gsc ?? null,
    bing: raw?.bing ?? null,
  };
}

async function writeStoredSearchIntegrations(next: StoredSearchIntegrations) {
  await db
    .insert(siteSettings)
    .values({
      key: SEO_SETTINGS_KEYS.SEARCH_INTEGRATIONS,
      value: JSON.stringify(next),
      valueJson: next,
      description: 'Encrypted Google Search Console & Bing Webmaster API credentials (Super Admin only)',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: JSON.stringify(next),
        valueJson: next,
        updatedAt: new Date(),
      },
    });
  clearSearchPerformanceCache();
}

export function toPublicStatus(stored: StoredSearchIntegrations): SearchIntegrationsPublicStatus {
  return {
    gsc: {
      configured: Boolean(stored.gsc?.encryptedServiceAccountJson && stored.gsc?.propertyUrl),
      propertyUrl: stored.gsc?.propertyUrl || '',
      clientEmail: stored.gsc?.clientEmail || '',
      updatedAt: stored.gsc?.updatedAt || null,
      updatedBy: stored.gsc?.updatedBy || null,
      lastTestedAt: stored.gsc?.lastTestedAt ?? null,
      lastTestOk: stored.gsc?.lastTestOk ?? null,
      lastTestMessage: stored.gsc?.lastTestMessage ?? null,
    },
    bing: {
      configured: Boolean(stored.bing?.encryptedApiKey && stored.bing?.siteUrl),
      siteUrl: stored.bing?.siteUrl || '',
      apiKeyMasked: stored.bing?.apiKeyMasked || '',
      updatedAt: stored.bing?.updatedAt || null,
      updatedBy: stored.bing?.updatedBy || null,
      lastTestedAt: stored.bing?.lastTestedAt ?? null,
      lastTestOk: stored.bing?.lastTestOk ?? null,
      lastTestMessage: stored.bing?.lastTestMessage ?? null,
    },
  };
}

export function parseAndValidateServiceAccountJson(rawJson: string): ParsedServiceAccount {
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson.trim());
  } catch {
    throw new Error('Invalid JSON. Please paste the full Google Cloud Service Account JSON file.');
  }
  const email = typeof parsed?.client_email === 'string' ? parsed.client_email.trim() : '';
  const privateKey = typeof parsed?.private_key === 'string' ? parsed.private_key.replace(/\\n/g, '\n').trim() : '';
  if (!email || !email.includes('@')) {
    throw new Error('Service Account JSON is missing a valid "client_email" field.');
  }
  if (!privateKey.includes('BEGIN PRIVATE KEY') && !privateKey.includes('BEGIN RSA PRIVATE KEY')) {
    throw new Error('Service Account JSON is missing a valid PEM "private_key".');
  }
  return {
    client_email: email,
    private_key: privateKey,
    token_uri: typeof parsed?.token_uri === 'string' && parsed.token_uri.startsWith('https://')
      ? parsed.token_uri
      : 'https://oauth2.googleapis.com/token',
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(sa: ParsedServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/webmasters.readonly',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }),
  );
  const unsigned = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    throw new Error(
      tokenJson?.error_description || tokenJson?.error || `Google OAuth token exchange failed (HTTP ${tokenRes.status})`,
    );
  }
  return tokenJson.access_token as string;
}

function isoDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function queryGscApi(
  accessToken: string,
  propertyUrl: string,
  body: Record<string, unknown>,
): Promise<any> {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || `Google Search Console API returned HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

export async function testGoogleSearchConsoleConnection(
  propertyUrl: string,
  serviceAccountJson: string,
): Promise<{ ok: boolean; message: string; clientEmail?: string }> {
  try {
    const cleanProp = propertyUrl.trim();
    if (!cleanProp) {
      return { ok: false, message: 'Property URL is required (e.g. sc-domain:envintglobal.com or https://envintglobal.com/).' };
    }
    const sa = parseAndValidateServiceAccountJson(serviceAccountJson);
    const token = await getGoogleAccessToken(sa);
    const startDate = isoDaysAgo(28);
    const endDate = isoDaysAgo(2);
    await queryGscApi(token, cleanProp, { startDate, endDate, rowLimit: 1 });
    return {
      ok: true,
      clientEmail: sa.client_email,
      message: `Connected to Google Search Console (${cleanProp}) as ${sa.client_email}.`,
    };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Google Search Console connection failed.' };
  }
}

export async function saveGoogleSearchConsoleCredentials(input: {
  propertyUrl: string;
  serviceAccountJson: string;
  updatedBy?: string;
}): Promise<{ ok: boolean; message: string; status: SearchIntegrationsPublicStatus }> {
  const cleanProp = input.propertyUrl.trim();
  const sa = parseAndValidateServiceAccountJson(input.serviceAccountJson);
  const test = await testGoogleSearchConsoleConnection(cleanProp, input.serviceAccountJson);

  const current = await readStoredSearchIntegrations();
  const next: StoredSearchIntegrations = {
    ...current,
    gsc: {
      propertyUrl: cleanProp,
      clientEmail: sa.client_email,
      encryptedServiceAccountJson: encryptSecret(JSON.stringify(sa)),
      updatedAt: new Date().toISOString(),
      updatedBy: input.updatedBy,
      lastTestedAt: new Date().toISOString(),
      lastTestOk: test.ok,
      lastTestMessage: test.message,
    },
  };
  await writeStoredSearchIntegrations(next);
  return {
    ok: test.ok,
    message: test.ok
      ? `Saved encrypted Google Search Console credentials. ${test.message}`
      : `Credentials encrypted & saved, but connection check reported: ${test.message}`,
    status: toPublicStatus(next),
  };
}

export async function removeGoogleSearchConsoleCredentials(): Promise<SearchIntegrationsPublicStatus> {
  const current = await readStoredSearchIntegrations();
  const next: StoredSearchIntegrations = { ...current, gsc: null };
  await writeStoredSearchIntegrations(next);
  return toPublicStatus(next);
}

async function queryBingEndpoint(endpointName: string, apiKey: string, siteUrl: string): Promise<any[]> {
  const url = `https://ssl.bing.com/webmaster/api.svc/json/${endpointName}?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    const errMsg = json?.Message || json?.ErrorCode || `Bing Webmaster API returned HTTP ${res.status}`;
    throw new Error(String(errMsg));
  }
  if (json?.ErrorCode && json.ErrorCode !== 0) {
    throw new Error(json?.Message || `Bing Webmaster error ${json.ErrorCode}`);
  }
  return Array.isArray(json?.d) ? json.d : [];
}

export async function testBingWebmasterConnection(
  siteUrl: string,
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const cleanUrl = siteUrl.trim();
    const cleanKey = apiKey.trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
      return { ok: false, message: 'Site URL must start with https:// (e.g. https://envintglobal.com/).' };
    }
    if (cleanKey.length < 12) {
      return { ok: false, message: 'Bing Webmaster API key looks too short.' };
    }
    const rows = await queryBingEndpoint('GetRankAndTrafficStats', cleanKey, cleanUrl);
    return {
      ok: true,
      message: `Connected to Bing Webmaster Tools (${cleanUrl}) — ${rows.length} daily stat point(s) available.`,
    };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Bing Webmaster connection failed.' };
  }
}

export async function saveBingWebmasterCredentials(input: {
  siteUrl: string;
  apiKey: string;
  updatedBy?: string;
}): Promise<{ ok: boolean; message: string; status: SearchIntegrationsPublicStatus }> {
  const cleanUrl = input.siteUrl.trim();
  const cleanKey = input.apiKey.trim();
  const test = await testBingWebmasterConnection(cleanUrl, cleanKey);

  const current = await readStoredSearchIntegrations();
  const next: StoredSearchIntegrations = {
    ...current,
    bing: {
      siteUrl: cleanUrl,
      apiKeyMasked: maskSecret(cleanKey),
      encryptedApiKey: encryptSecret(cleanKey),
      updatedAt: new Date().toISOString(),
      updatedBy: input.updatedBy,
      lastTestedAt: new Date().toISOString(),
      lastTestOk: test.ok,
      lastTestMessage: test.message,
    },
  };
  await writeStoredSearchIntegrations(next);
  return {
    ok: test.ok,
    message: test.ok
      ? `Saved encrypted Bing Webmaster API key. ${test.message}`
      : `API key encrypted & saved, but connection check reported: ${test.message}`,
    status: toPublicStatus(next),
  };
}

export async function removeBingWebmasterCredentials(): Promise<SearchIntegrationsPublicStatus> {
  const current = await readStoredSearchIntegrations();
  const next: StoredSearchIntegrations = { ...current, bing: null };
  await writeStoredSearchIntegrations(next);
  return toPublicStatus(next);
}

export async function retestStoredIntegration(
  provider: 'gsc' | 'bing',
): Promise<{ ok: boolean; message: string; status: SearchIntegrationsPublicStatus }> {
  const current = await readStoredSearchIntegrations();
  if (provider === 'gsc') {
    if (!current.gsc) {
      return { ok: false, message: 'Google Search Console is not configured yet.', status: toPublicStatus(current) };
    }
    const rawJson = decryptSecret(current.gsc.encryptedServiceAccountJson);
    const test = await testGoogleSearchConsoleConnection(current.gsc.propertyUrl, rawJson);
    current.gsc = {
      ...current.gsc,
      lastTestedAt: new Date().toISOString(),
      lastTestOk: test.ok,
      lastTestMessage: test.message,
    };
    await writeStoredSearchIntegrations(current);
    return { ok: test.ok, message: test.message, status: toPublicStatus(current) };
  }

  if (!current.bing) {
    return { ok: false, message: 'Bing Webmaster Tools is not configured yet.', status: toPublicStatus(current) };
  }
  const rawKey = decryptSecret(current.bing.encryptedApiKey);
  const test = await testBingWebmasterConnection(current.bing.siteUrl, rawKey);
  current.bing = {
    ...current.bing,
    lastTestedAt: new Date().toISOString(),
    lastTestOk: test.ok,
    lastTestMessage: test.message,
  };
  await writeStoredSearchIntegrations(current);
  return { ok: test.ok, message: test.message, status: toPublicStatus(current) };
}

async function fetchGooglePerformance(cfg: StoredGscConfig): Promise<ProviderPerformanceResult> {
  const startDate = isoDaysAgo(30);
  const endDate = isoDaysAgo(2);
  const windowLabel = `${startDate} → ${endDate} (28d)`;
  try {
    const sa = parseAndValidateServiceAccountJson(decryptSecret(cfg.encryptedServiceAccountJson));
    const token = await getGoogleAccessToken(sa);

    const [totalsRes, queriesRes, pagesRes] = await Promise.all([
      queryGscApi(token, cfg.propertyUrl, { startDate, endDate }),
      queryGscApi(token, cfg.propertyUrl, { startDate, endDate, dimensions: ['query'], rowLimit: 12 }),
      queryGscApi(token, cfg.propertyUrl, { startDate, endDate, dimensions: ['page'], rowLimit: 12 }),
    ]);

    const tRow = totalsRes?.rows?.[0] || {};
    const mapRows = (rows: any[]): SearchPerformanceRow[] =>
      (rows || []).map((r: any) => ({
        key: String(r?.keys?.[0] || ''),
        clicks: Number(r?.clicks || 0),
        impressions: Number(r?.impressions || 0),
        ctr: Number(((r?.ctr || 0) * 100).toFixed(2)),
        position: Number((r?.position || 0).toFixed(1)),
      }));

    return {
      connected: true,
      ok: true,
      siteLabel: cfg.propertyUrl,
      windowLabel,
      totalClicks: Math.round(Number(tRow.clicks || 0)),
      totalImpressions: Math.round(Number(tRow.impressions || 0)),
      avgCtr: Number(((tRow.ctr || 0) * 100).toFixed(2)),
      avgPosition: Number((tRow.position || 0).toFixed(1)),
      topQueries: mapRows(queriesRes?.rows),
      topPages: mapRows(pagesRes?.rows),
    };
  } catch (err: any) {
    return {
      connected: true,
      ok: false,
      siteLabel: cfg.propertyUrl,
      windowLabel,
      totalClicks: 0,
      totalImpressions: 0,
      avgCtr: 0,
      avgPosition: 0,
      topQueries: [],
      topPages: [],
      error: err?.message || 'Could not fetch Google Search Console data.',
    };
  }
}

async function fetchBingPerformance(cfg: StoredBingConfig): Promise<ProviderPerformanceResult> {
  const windowLabel = 'Recent 28–30 days (Bing API)';
  try {
    const apiKey = decryptSecret(cfg.encryptedApiKey);
    const [trafficRows, queryRows, pageRows] = await Promise.all([
      queryBingEndpoint('GetRankAndTrafficStats', apiKey, cfg.siteUrl),
      queryBingEndpoint('GetQueryStats', apiKey, cfg.siteUrl).catch(() => []),
      queryBingEndpoint('GetPageStats', apiKey, cfg.siteUrl).catch(() => []),
    ]);

    const recentTraffic = trafficRows.slice(-28);
    const totalClicks = recentTraffic.reduce((sum, r) => sum + Number(r?.Clicks || 0), 0);
    const totalImpressions = recentTraffic.reduce((sum, r) => sum + Number(r?.Impressions || 0), 0);
    const avgCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

    // Aggregate Bing query rows by Query string
    const qMap = new Map<string, { clicks: number; impressions: number; posSum: number; count: number }>();
    for (const r of queryRows) {
      const key = String(r?.Query || '').trim();
      if (!key) continue;
      const cur = qMap.get(key) || { clicks: 0, impressions: 0, posSum: 0, count: 0 };
      cur.clicks += Number(r?.Clicks || 0);
      cur.impressions += Number(r?.Impressions || 0);
      cur.posSum += Number(r?.AvgImpressionPosition || 0);
      cur.count += 1;
      qMap.set(key, cur);
    }

    const pMap = new Map<string, { clicks: number; impressions: number; posSum: number; count: number }>();
    for (const r of pageRows) {
      const key = String(r?.Query || r?.Url || '').trim();
      if (!key) continue;
      const cur = pMap.get(key) || { clicks: 0, impressions: 0, posSum: 0, count: 0 };
      cur.clicks += Number(r?.Clicks || 0);
      cur.impressions += Number(r?.Impressions || 0);
      cur.posSum += Number(r?.AvgImpressionPosition || 0);
      cur.count += 1;
      pMap.set(key, cur);
    }

    const toSortedRows = (m: Map<string, { clicks: number; impressions: number; posSum: number; count: number }>) =>
      Array.from(m.entries())
        .map(([key, v]) => ({
          key,
          clicks: v.clicks,
          impressions: v.impressions,
          ctr: v.impressions > 0 ? Number(((v.clicks / v.impressions) * 100).toFixed(2)) : 0,
          position: v.count > 0 ? Number((v.posSum / v.count).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)
        .slice(0, 12);

    const topQueries = toSortedRows(qMap);
    const topPages = toSortedRows(pMap);
    const avgPosition =
      topQueries.length > 0
        ? Number((topQueries.reduce((s, r) => s + r.position, 0) / topQueries.length).toFixed(1))
        : 0;

    return {
      connected: true,
      ok: true,
      siteLabel: cfg.siteUrl,
      windowLabel,
      totalClicks,
      totalImpressions,
      avgCtr,
      avgPosition,
      topQueries,
      topPages,
    };
  } catch (err: any) {
    return {
      connected: true,
      ok: false,
      siteLabel: cfg.siteUrl,
      windowLabel,
      totalClicks: 0,
      totalImpressions: 0,
      avgCtr: 0,
      avgPosition: 0,
      topQueries: [],
      topPages: [],
      error: err?.message || 'Could not fetch Bing Webmaster data.',
    };
  }
}

export async function fetchLiveSearchPerformanceSnapshot(
  forceRefresh = false,
): Promise<LiveSearchPerformanceSnapshot> {
  if (!forceRefresh && cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return { ...cachedSnapshot.data, fromCache: true };
  }

  const stored = await readStoredSearchIntegrations();

  const emptyProvider = (label: string): ProviderPerformanceResult => ({
    connected: false,
    ok: false,
    siteLabel: label,
    windowLabel: 'Last 28 days',
    totalClicks: 0,
    totalImpressions: 0,
    avgCtr: 0,
    avgPosition: 0,
    topQueries: [],
    topPages: [],
  });

  const [google, bing] = await Promise.all([
    stored.gsc ? fetchGooglePerformance(stored.gsc) : Promise.resolve(emptyProvider('Not connected')),
    stored.bing ? fetchBingPerformance(stored.bing) : Promise.resolve(emptyProvider('Not connected')),
  ]);

  const snapshot: LiveSearchPerformanceSnapshot = {
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    google,
    bing,
  };

  cachedSnapshot = {
    expiresAt: Date.now() + 10 * 60 * 1000,
    data: snapshot,
  };

  return snapshot;
}
