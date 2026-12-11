import { MetadataRoute } from 'next';
import { getSeoRobotsConfig } from '@/lib/data/site-settings';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const isProduction =
    process.env.CONTEXT === 'production' ||
    process.env.NEXT_PUBLIC_SITE_URL === 'https://envintglobal.com';

  if (!isProduction) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
    };
  }

  const config = await getSeoRobotsConfig();

  // Safeguard: never allow "/" inside customDisallow for wildcard "*" in production
  const safeCustomDisallow = (config.customDisallow || []).filter(
    (p) => typeof p === 'string' && p.trim() !== '/' && p.trim().startsWith('/'),
  );
  const baseDisallow = Array.from(new Set([...config.defaultDisallow, ...safeCustomDisallow]));

  const rules: Array<{
    userAgent: string | string[];
    allow?: string | string[];
    disallow?: string | string[];
  }> = [
    {
      userAgent: '*',
      allow: '/',
      disallow: baseDisallow,
    },
  ];

  // Group bots by policy to keep robots.txt clean and readable
  const allowLlmsAgents = config.bots.filter((b) => b.policy === 'allow_llms').map((b) => b.agent);
  const allowAgents = config.bots.filter((b) => b.policy === 'allow').map((b) => b.agent);
  const disallowAgents = config.bots.filter((b) => b.policy === 'disallow').map((b) => b.agent);

  if (allowLlmsAgents.length > 0) {
    rules.push({
      userAgent: allowLlmsAgents,
      allow: ['/', '/llms.txt', '/llms-full.txt'],
      disallow: ['/api/', ...safeCustomDisallow],
    });
  }

  if (allowAgents.length > 0) {
    rules.push({
      userAgent: allowAgents,
      allow: '/',
      disallow: baseDisallow,
    });
  }

  if (disallowAgents.length > 0) {
    rules.push({
      userAgent: disallowAgents,
      disallow: '/',
    });
  }

  return {
    rules,
    sitemap: config.sitemapUrl || 'https://envintglobal.com/sitemap.xml',
  };
}
