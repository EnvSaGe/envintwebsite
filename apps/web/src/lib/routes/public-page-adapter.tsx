import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResolvedRouteRenderer } from '@/components/content/ResolvedRouteRenderer';
import { resolvePublicRoute } from './resolve-public-route';
import { resolveCmsImage } from '@envint/shared';

const SITE_BASE = 'https://envintglobal.com';

function canonicalPath(pathname: string): string {
  return pathname === '/' ? '/' : `${pathname.replace(/\/+$/g, '')}/`;
}

function resolveCanonicalUrl(rawCanonical: unknown, fallbackPathname: string): string {
  if (typeof rawCanonical === 'string' && rawCanonical.trim()) {
    const trimmed = rawCanonical.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return `${SITE_BASE}${canonicalPath(trimmed)}`;
  }
  return `${SITE_BASE}${canonicalPath(fallbackPathname)}`;
}

export async function metadataForPublicPath(pathname: string): Promise<Metadata> {
  const route = await resolvePublicRoute(pathname);
  if (!route) return { title: 'Page Not Found | Envint' };
  const entity = (
    route.kind === 'page'
      ? route.page
      : route.kind === 'record'
        ? route.record
        : route.archive
  ) as Record<string, any>;

  const title = entity.seoTitle || entity.title || entity.name || 'Envint';
  const description =
    entity.seoDescription ||
    entity.aeoSummary ||
    entity.description ||
    entity.excerpt ||
    entity.summary ||
    '';
  const canonical = resolveCanonicalUrl(entity.canonicalUrl, route.pathname);
  const rawImage =
    entity.ogImageUrl ||
    entity.coverImageUrl ||
    entity.heroImage ||
    entity.avatarUrl ||
    entity.coverImage?.url;
  const image = rawImage ? resolveCmsImage(rawImage) : undefined;
  const keywords = entity.seoKeywords || entity.keywords || [
    'Envint',
    'Sustainability',
    'ESG Consulting',
    'Climate Action',
    'Responsible Investment',
    title,
  ];
  const isNoIndex = entity.noIndex === true;

  return {
    title,
    description,
    keywords,
    alternates: { canonical },
    ...(isNoIndex
      ? {
          robots: {
            index: false,
            follow: true,
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'Envint',
      locale: 'en_US',
      type: route.kind === 'record' && route.recordType === 'insight' ? 'article' : 'website',
      images: image ? [{ url: image, alt: title }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export async function renderPublicPath(pathname: string) {
  const route = await resolvePublicRoute(pathname);
  if (!route) notFound();
  return <ResolvedRouteRenderer route={route} />;
}
