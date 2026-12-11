import type { ResolvedPublicRoute } from '@/lib/routes/types';
import { DynamicPageRenderer } from './DynamicPageRenderer';
import { TemplateRenderer } from '../builder/TemplateRenderer';
import {
  JsonLd,
  SITE_URL,
  articleSchema,
  breadcrumbSchema,
  personProfileSchema,
  serviceSchema,
  aboutPageSchema,
  contactPageSchema,
  collectionPageSchema,
  faqSchema,
  howToSchema,
  applySchemaOverridesToEntity,
} from '@/components/seo/JsonLd';
import { resolveCmsImage, type AeoFaqItem, type SchemaOverrides } from '@envint/shared';

function buildBreadcrumbs(pathname: string, currentTitle?: string): { name: string; path: string }[] {
  const cleanPath = pathname.replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return [];

  const parts = cleanPath.split('/');
  const items: { name: string; path: string }[] = [{ name: 'Home', path: '/' }];

  let accumulated = '';
  parts.forEach((part, index) => {
    accumulated += `/${part}`;
    const isLast = index === parts.length - 1;

    let name = part
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());

    if (isLast && currentTitle) {
      name = currentTitle;
    } else if (part === 'member') {
      name = 'Team';
    }

    items.push({
      name,
      path: `${accumulated}/`,
    });
  });

  return items;
}

function normalizeFaqs(raw: unknown): AeoFaqItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is AeoFaqItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as any).question === 'string' &&
        typeof (item as any).answer === 'string' &&
        (item as any).question.trim().length > 0 &&
        (item as any).answer.trim().length > 0,
    )
    .map((item) => ({
      question: item.question.trim(),
      answer: item.answer.trim(),
    }));
}

function normalizeIsoDate(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString();
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw.trim() : parsed.toISOString();
  }
  return undefined;
}

function getRouteJsonLd(route: ResolvedPublicRoute): Record<string, unknown>[] {
  const schemas: Record<string, unknown>[] = [];
  const pathname = route.pathname.replace(/\/+$/g, '') || '/';

  // 1. Breadcrumbs for any page below root
  if (pathname !== '/') {
    const title =
      route.kind === 'record'
        ? (route.record as any).title || (route.record as any).name
        : route.kind === 'page'
          ? route.page.seoTitle || route.page.title
          : route.archive.title;
    const breadcrumbs = buildBreadcrumbs(pathname, title);
    if (breadcrumbs.length > 1) {
      schemas.push(breadcrumbSchema(breadcrumbs));
    }
  }

  let entityFaqs: AeoFaqItem[] = [];
  let entityOverrides: SchemaOverrides | null = null;
  let entityTitle = '';
  let entityDescription = '';

  // 2. Specific Entity Schemas
  if (route.kind === 'record') {
    const record = route.record as Record<string, any>;
    const rawImage =
      record.ogImageUrl ||
      record.coverImageUrl ||
      record.heroImage ||
      record.avatarUrl ||
      record.coverImage?.url;
    const image = rawImage ? resolveCmsImage(rawImage) : undefined;
    entityFaqs = normalizeFaqs(record.aeoFaqs);
    entityOverrides = (record.schemaOverrides as SchemaOverrides | null) ?? null;
    entityTitle = record.title || record.name || 'Envint';
    entityDescription = record.aeoSummary || record.seoDescription || record.excerpt || record.summary || '';

    if (route.recordType === 'insight') {
      const authorObj = record.author && typeof record.author === 'object' ? record.author : null;
      const authorName =
        authorObj?.name ||
        (typeof record.author === 'string' ? record.author : undefined) ||
        record.authorName ||
        'Envint';
      const authorUrl = authorObj?.slug ? `${SITE_URL}/member/${authorObj.slug}/` : undefined;
      const authorSameAs = authorObj?.linkedinUrl || undefined;
      const authorJobTitle = authorObj?.roleTitle || undefined;

      const baseArticle = articleSchema({
        headline: record.title || 'Envint Insight',
        description: entityDescription,
        url: `${pathname}/`,
        image,
        datePublished: normalizeIsoDate(record.publishedAt || record.datePublished || record.date),
        dateModified: normalizeIsoDate(record.updatedAt || record.dateModified || record.publishedAt),
        authorName,
        authorUrl,
        authorSameAs,
        authorJobTitle,
      });
      schemas.push(applySchemaOverridesToEntity(baseArticle, entityOverrides));
    } else if (route.recordType === 'impact') {
      const baseImpact = articleSchema({
        headline: record.title || 'Envint Case Study',
        description: entityDescription,
        url: `${pathname}/`,
        image,
        datePublished: normalizeIsoDate(record.publishedAt || record.datePublished),
        dateModified: normalizeIsoDate(record.updatedAt || record.publishedAt),
        authorName: 'Envint',
      });
      schemas.push(applySchemaOverridesToEntity(baseImpact, entityOverrides));
    } else if (route.recordType === 'team-member') {
      schemas.push(
        personProfileSchema({
          name: record.name,
          url: `${pathname}/`,
          jobTitle: record.roleTitle || record.role || 'Team Member',
          description: record.bioText || record.bio || '',
          image,
          sameAs: record.linkedinUrl,
        })
      );
    }
  } else if (route.kind === 'page') {
    entityFaqs = normalizeFaqs(route.page.aeoFaqs);
    entityOverrides = (route.page.schemaOverrides as SchemaOverrides | null) ?? null;
    entityTitle = route.page.seoTitle || route.page.title;
    entityDescription = route.page.aeoSummary || route.page.seoDescription || '';

    if (pathname === '/about') {
      schemas.push(applySchemaOverridesToEntity(aboutPageSchema(), entityOverrides));
    } else if (pathname === '/connect') {
      schemas.push(applySchemaOverridesToEntity(contactPageSchema(), entityOverrides));
    } else if (pathname === '/sustainability-integration') {
      schemas.push(
        applySchemaOverridesToEntity(
          serviceSchema({
            name: 'Sustainability Integration',
            description:
              route.page.aeoSummary ||
              'Envint helps organizations integrate sustainability into core strategy and operations — strategy and roadmaps, baselining and assessments, rollout and implementation, disclosure and communication, and supply chain integration.',
            url: '/sustainability-integration/',
          }),
          entityOverrides,
        )
      );
    } else if (pathname === '/climate-action') {
      schemas.push(
        applySchemaOverridesToEntity(
          serviceSchema({
            name: 'Climate Action',
            description:
              route.page.aeoSummary ||
              'We work with corporates, investors and governments on assessments, scenario development, decarbonization and carbon markets.',
            url: '/climate-action/',
          }),
          entityOverrides,
        )
      );
    } else if (pathname === '/responsible-investment') {
      schemas.push(
        applySchemaOverridesToEntity(
          serviceSchema({
            name: 'Responsible Investment',
            description:
              route.page.aeoSummary ||
              'Envint integrates ESG principles across the investment lifecycle for DFIs, private equity, venture capital, and angel investors.',
            url: '/responsible-investment/',
          }),
          entityOverrides,
        )
      );
    } else if (entityOverrides && (entityOverrides.schemaType || entityOverrides.about?.length || entityOverrides.mentions?.length)) {
      schemas.push(
        applySchemaOverridesToEntity(
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            '@id': `${SITE_URL}${pathname === '/' ? '/' : `${pathname}/`}#webpage`,
            url: `${SITE_URL}${pathname === '/' ? '/' : `${pathname}/`}`,
            name: entityTitle,
            description: entityDescription,
            isPartOf: { '@id': `${SITE_URL}/#website` },
            publisher: { '@id': `${SITE_URL}/#organization` },
            inLanguage: 'en',
          },
          entityOverrides,
        )
      );
    }
  } else if (route.kind === 'archive') {
    schemas.push(
      collectionPageSchema({
        name: route.archive.title || 'Archive',
        description: route.archive.description || '',
        url: `${pathname}/`,
      })
    );
  }

  // 3. Automatic AEO FAQPage JSON-LD injection
  if (entityFaqs.length > 0) {
    schemas.push(faqSchema(entityFaqs));
  }

  // 4. Optional HowTo JSON-LD from schemaOverrides
  if (
    entityOverrides?.howToSteps &&
    Array.isArray(entityOverrides.howToSteps) &&
    entityOverrides.howToSteps.length > 0
  ) {
    const validSteps = entityOverrides.howToSteps.filter(
      (s) => s && typeof s.name === 'string' && typeof s.text === 'string' && s.name.trim() && s.text.trim(),
    );
    if (validSteps.length > 0) {
      schemas.push(
        howToSchema({
          name: entityTitle || 'How-To Guide',
          description: entityDescription || undefined,
          steps: validSteps,
        })
      );
    }
  }

  return schemas;
}

export function ResolvedRouteRenderer({ route }: { route: ResolvedPublicRoute }) {
  const schemas = getRouteJsonLd(route);

  let content: React.ReactNode;
  if (route.kind === 'page') {
    content = <DynamicPageRenderer page={route.page} />;
  } else if (route.kind === 'record') {
    content = (
      <TemplateRenderer
        tree={route.template.publishedBlocks}
        context={{
          record: route.record as Record<string, unknown>,
          route: { pathname: route.pathname, absoluteUrl: `https://envintglobal.com${route.pathname}/` },
        }}
      />
    );
  } else {
    content = (
      <TemplateRenderer
        tree={route.template.publishedBlocks}
        context={{
          route: { ...route.archive, pathname: route.pathname },
        }}
      />
    );
  }

  return (
    <>
      {schemas.length > 0 && <JsonLd data={schemas} />}
      {content}
    </>
  );
}
