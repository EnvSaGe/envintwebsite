import { db, siteSettings } from '@envint/db';
import { unstable_cache } from 'next/cache';
import {
  SEO_SETTINGS_KEYS,
  mergeLlmsConfig,
  mergeOrganizationSchemaConfig,
  mergeRobotsConfig,
  type IndexNowConfig,
  type LlmsConfig,
  type OrganizationSchemaConfig,
  type RobotsConfig,
} from '@envint/shared';
import { globalTag } from '../routes/cache-tags';

export type PublicSiteSettings = Record<string, unknown>;

const loadPublicSiteSettings = unstable_cache(
  async (): Promise<PublicSiteSettings> => {
    try {
      const records = await db.select().from(siteSettings);
      return Object.fromEntries(
        records.map((record) => [record.key, record.valueJson ?? record.value ?? '']),
      );
    } catch (error) {
      console.error('[site-settings] DB error, returning defaults:', error);
      return {};
    }
  },
  ['public-site-settings-v2'],
  {
    tags: [
      globalTag('settings'),
      globalTag('header'),
      globalTag('footer'),
      globalTag('seo-config'),
      globalTag('llms'),
      globalTag('robots'),
    ],
    revalidate: 3600,
  },
);

export function getPublicSiteSettings(): Promise<PublicSiteSettings> {
  return loadPublicSiteSettings();
}

export function textSetting(
  settings: PublicSiteSettings,
  key: string,
  fallback: string,
): string {
  const value = settings[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export async function getSeoRobotsConfig(): Promise<RobotsConfig> {
  const settings = await getPublicSiteSettings();
  return mergeRobotsConfig(settings[SEO_SETTINGS_KEYS.ROBOTS_CONFIG]);
}

export async function getSeoLlmsConfig(): Promise<LlmsConfig> {
  const settings = await getPublicSiteSettings();
  return mergeLlmsConfig(settings[SEO_SETTINGS_KEYS.LLMS_CONFIG]);
}

export async function getSeoOrganizationConfig(): Promise<OrganizationSchemaConfig> {
  const settings = await getPublicSiteSettings();
  return mergeOrganizationSchemaConfig(settings[SEO_SETTINGS_KEYS.ORGANIZATION_SCHEMA]);
}

export async function getSeoIndexNowConfig(): Promise<IndexNowConfig | null> {
  const settings = await getPublicSiteSettings();
  const raw = settings[SEO_SETTINGS_KEYS.INDEXNOW_KEY];
  if (typeof raw === 'string' && /^[a-f0-9]{16,64}$/i.test(raw.trim())) {
    return { key: raw.trim(), autoPing: false };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Partial<IndexNowConfig>;
    if (typeof obj.key === 'string' && /^[a-f0-9]{16,64}$/i.test(obj.key.trim())) {
      return {
        key: obj.key.trim(),
        autoPing: Boolean(obj.autoPing),
        lastPingAt: obj.lastPingAt ?? null,
        lastPingCount: typeof obj.lastPingCount === 'number' ? obj.lastPingCount : 0,
      };
    }
  }
  return null;
}
