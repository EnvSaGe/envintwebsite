import React from 'react';
import {
  DEFAULT_ORGANIZATION_SCHEMA_CONFIG,
  type OrganizationSchemaConfig,
  type SchemaOverrides,
} from '@envint/shared';

interface JsonLdProps {
  data: Record<string, unknown> | Record<string, unknown>[];
}

/**
 * Server-side Schema.org JSON-LD injector. Renders one or more
 * <script type="application/ld+json"> blocks for crawlers and AI engines.
 */
export function JsonLd({ data }: JsonLdProps) {
  const blocks = Array.isArray(data) ? data : [data];
  return (
    <>
      {blocks.map((block, index) => (
        <script
          key={`${block['@type'] as string}-${index}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
    </>
  );
}

export const SITE_URL = 'https://envintglobal.com';

export function organizationSchema(overrides?: Partial<OrganizationSchemaConfig>) {
  const cfg: OrganizationSchemaConfig = {
    ...DEFAULT_ORGANIZATION_SCHEMA_CONFIG,
    ...(overrides || {}),
  };

  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: cfg.name,
    legalName: cfg.legalName,
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: cfg.logoUrl,
      width: 1200,
      height: 800,
    },
    description: cfg.description,
    email: cfg.email,
    sameAs: cfg.sameAs,
    ...(cfg.officeLocations && cfg.officeLocations.length > 0
      ? { areaServed: cfg.officeLocations }
      : {}),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: cfg.contactType || 'sales',
      email: cfg.email,
      url: cfg.contactUrl || `${SITE_URL}/connect/`,
      availableLanguage: cfg.availableLanguages?.length ? cfg.availableLanguages : ['English'],
    },
  };
}

export function webSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: 'Envint | Sustainability & ESG Services Firm',
    description:
      'Envint is a sustainability and ESG solutions firm helping organizations integrate sustainability, channelize responsible investment and enable climate action.',
    publisher: { '@id': `${SITE_URL}/#organization` },
    inLanguage: 'en',
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function articleSchema(data: {
  headline: string;
  description: string;
  url: string;
  image?: string;
  datePublished?: string;
  dateModified?: string;
  authorName?: string;
  authorUrl?: string;
  authorSameAs?: string;
  authorJobTitle?: string;
  about?: string[];
  mentions?: string[];
}) {
  const authorObj =
    data.authorName && data.authorName.trim().toLowerCase() !== 'envint'
      ? {
          '@type': 'Person',
          name: data.authorName.trim(),
          ...(data.authorJobTitle ? { jobTitle: data.authorJobTitle } : {}),
          ...(data.authorUrl ? { url: data.authorUrl } : {}),
          ...(data.authorSameAs ? { sameAs: data.authorSameAs } : {}),
          worksFor: { '@id': `${SITE_URL}/#organization` },
        }
      : { '@id': `${SITE_URL}/#organization` };

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: data.headline,
    description: data.description,
    ...(data.image ? { image: data.image } : {}),
    url: `${SITE_URL}${data.url}`,
    ...(data.datePublished ? { datePublished: data.datePublished } : {}),
    ...(data.dateModified || data.datePublished
      ? { dateModified: data.dateModified || data.datePublished }
      : {}),
    inLanguage: 'en',
    author: authorObj,
    publisher: { '@id': `${SITE_URL}/#organization` },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}${data.url}`,
    },
    ...(data.about && data.about.length > 0
      ? { about: data.about.map((topic) => ({ '@type': 'Thing', name: topic })) }
      : {}),
    ...(data.mentions && data.mentions.length > 0
      ? { mentions: data.mentions.map((topic) => ({ '@type': 'Thing', name: topic })) }
      : {}),
  };
}

export function personProfileSchema(data: {
  name: string;
  url: string;
  jobTitle: string;
  description: string;
  image?: string;
  sameAs?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: data.name,
      jobTitle: data.jobTitle,
      description: data.description,
      ...(data.image ? { image: data.image } : {}),
      url: `${SITE_URL}${data.url}`,
      ...(data.sameAs ? { sameAs: data.sameAs } : {}),
      worksFor: { '@id': `${SITE_URL}/#organization` },
    },
  };
}

export function serviceSchema(data: {
  name: string;
  description: string;
  url: string;
  providerName?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: data.name,
    description: data.description,
    url: `${SITE_URL}${data.url}`,
    serviceType: data.name,
    provider: data.providerName
      ? { '@type': 'Organization', name: data.providerName, url: SITE_URL }
      : { '@id': `${SITE_URL}/#organization` },
    areaServed: 'Worldwide',
    availableLanguage: 'en',
  };
}

export function faqSchema(items: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export function howToSchema(data: {
  name: string;
  description?: string;
  steps: Array<{ name: string; text: string }>;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: data.name,
    ...(data.description ? { description: data.description } : {}),
    step: data.steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
}

export function applySchemaOverridesToEntity(
  baseBlock: Record<string, unknown>,
  overrides?: SchemaOverrides | null,
): Record<string, unknown> {
  if (!overrides || typeof overrides !== 'object') return baseBlock;
  const next: Record<string, unknown> = { ...baseBlock };
  if (typeof overrides.schemaType === 'string' && overrides.schemaType.trim()) {
    next['@type'] = overrides.schemaType.trim();
  }
  if (Array.isArray(overrides.about) && overrides.about.length > 0) {
    next.about = overrides.about
      .filter((x) => typeof x === 'string' && x.trim())
      .map((name) => ({ '@type': 'Thing', name: name.trim() }));
  }
  if (Array.isArray(overrides.mentions) && overrides.mentions.length > 0) {
    next.mentions = overrides.mentions
      .filter((x) => typeof x === 'string' && x.trim())
      .map((name) => ({ '@type': 'Thing', name: name.trim() }));
  }
  if (Array.isArray(overrides.sameAs) && overrides.sameAs.length > 0) {
    next.sameAs = overrides.sameAs.filter((x) => typeof x === 'string' && /^https?:\/\//i.test(x.trim()));
  }
  return next;
}

export function aboutPageSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${SITE_URL}/about/#webpage`,
    url: `${SITE_URL}/about/`,
    name: 'About Envint — Sustainability & ESG Advisory Firm',
    description:
      'Envint is a sustainability and ESG solutions firm founded in Mumbai in 2018. We help clients integrate sustainability, channelize responsible investment and enable climate action.',
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#organization` },
    inLanguage: 'en',
  };
}

export function contactPageSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    '@id': `${SITE_URL}/connect/#webpage`,
    url: `${SITE_URL}/connect/`,
    name: 'Connect with Envint — Office Locations & Contact',
    description:
      'Reach out to Envint’s sustainability advisory team. Connect with our offices across Mumbai, Bangalore, Pune, Delhi NCR, Kolkata, and Hyderabad.',
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#organization` },
    inLanguage: 'en',
    mainEntity: {
      '@type': 'Organization',
      name: 'Envint',
      email: 'connect@envintglobal.com',
      url: SITE_URL,
    },
  };
}

export function collectionPageSchema(data: {
  name: string;
  description: string;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE_URL}${data.url}#webpage`,
    url: `${SITE_URL}${data.url}`,
    name: data.name,
    description: data.description,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    publisher: { '@id': `${SITE_URL}/#organization` },
    inLanguage: 'en',
  };
}
