import crypto from 'crypto';
import { db, siteSettings, eq } from '@envint/db';
import { SEO_SETTINGS_KEYS, type IndexNowConfig } from '@envint/shared';
import { SITE_BASE } from './html-and-block-parser';

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

export function generateIndexNowKey(): string {
  return crypto.randomBytes(16).toString('hex'); // 32 hex chars
}

export async function getStoredIndexNowConfig(): Promise<IndexNowConfig> {
  const row = await db.query.siteSettings.findFirst({
    where: eq(siteSettings.key, SEO_SETTINGS_KEYS.INDEXNOW_KEY),
  });

  if (row?.valueJson && typeof row.valueJson === 'object') {
    const obj = row.valueJson as Partial<IndexNowConfig>;
    if (typeof obj.key === 'string' && /^[a-f0-9]{16,64}$/i.test(obj.key)) {
      return {
        key: obj.key,
        autoPing: Boolean(obj.autoPing),
        lastPingAt: obj.lastPingAt ?? null,
        lastPingCount: typeof obj.lastPingCount === 'number' ? obj.lastPingCount : 0,
      };
    }
  }

  if (row?.value && /^[a-f0-9]{16,64}$/i.test(row.value.trim())) {
    return {
      key: row.value.trim(),
      autoPing: false,
      lastPingAt: null,
      lastPingCount: 0,
    };
  }

  return { key: '', autoPing: false, lastPingAt: null, lastPingCount: 0 };
}

export async function saveIndexNowConfig(config: IndexNowConfig): Promise<IndexNowConfig> {
  const cleanKey = config.key.trim().toLowerCase();
  if (!/^[a-f0-9]{16,64}$/.test(cleanKey)) {
    throw new Error('IndexNow key must be 16–64 hexadecimal characters.');
  }

  const next: IndexNowConfig = {
    key: cleanKey,
    autoPing: Boolean(config.autoPing),
    lastPingAt: config.lastPingAt ?? null,
    lastPingCount: config.lastPingCount ?? 0,
  };

  await db
    .insert(siteSettings)
    .values({
      key: SEO_SETTINGS_KEYS.INDEXNOW_KEY,
      value: cleanKey,
      valueJson: next,
      description: 'IndexNow instant indexing key and auto-ping setting',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: cleanKey,
        valueJson: next,
        updatedAt: new Date(),
      },
    });

  return next;
}

export async function pingIndexNow(urls: string[]): Promise<{
  success: boolean;
  submittedCount: number;
  statusCode?: number;
  message: string;
}> {
  const config = await getStoredIndexNowConfig();
  if (!config.key) {
    return {
      success: false,
      submittedCount: 0,
      message: 'IndexNow API key is not configured yet. Generate a key in Technical & Indexing first.',
    };
  }

  const host = new URL(SITE_BASE).host;
  const normalizedUrls = Array.from(
    new Set(
      urls
        .map((u) => u.trim())
        .filter(Boolean)
        .map((u) => {
          if (/^https?:\/\//i.test(u)) return u;
          const clean = u === '/' ? '/' : `${u.startsWith('/') ? u : `/${u}`}`.replace(/\/+$/, '') + '/';
          return `${SITE_BASE}${clean}`;
        })
        .filter((u) => u.startsWith(SITE_BASE)),
    ),
  ).slice(0, 1000);

  if (normalizedUrls.length === 0) {
    return { success: false, submittedCount: 0, message: 'No valid site URLs provided.' };
  }

  const payload = {
    host,
    key: config.key,
    keyLocation: `${SITE_BASE}/${config.key}.txt`,
    urlList: normalizedUrls,
  };

  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    const ok = res.status === 200 || res.status === 202;
    if (ok) {
      await saveIndexNowConfig({
        ...config,
        lastPingAt: new Date().toISOString(),
        lastPingCount: normalizedUrls.length,
      });
    }

    return {
      success: ok,
      submittedCount: ok ? normalizedUrls.length : 0,
      statusCode: res.status,
      message: ok
        ? `Submitted ${normalizedUrls.length} URL(s) to IndexNow (Bing, ChatGPT Search, Yandex, Seznam, Naver).`
        : `IndexNow returned HTTP ${res.status}. Verify ${SITE_BASE}/${config.key}.txt is live.`,
    };
  } catch (err: any) {
    return {
      success: false,
      submittedCount: 0,
      message: `IndexNow submission failed: ${err?.message || 'network error'}`,
    };
  }
}

export async function maybeAutoPingIndexNow(paths: string[]): Promise<void> {
  try {
    const config = await getStoredIndexNowConfig();
    if (!config.key || !config.autoPing || paths.length === 0) return;
    await pingIndexNow(paths);
  } catch {
    // Auto-ping is best-effort and must never fail a content save
  }
}
