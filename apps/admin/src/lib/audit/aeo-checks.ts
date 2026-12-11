import type { AeoFaqItem, SchemaOverrides } from '@envint/shared';
import type { AuditContentType, AuditIssue, SchemaValidationResult } from './types';
import { SITE_BASE } from './html-and-block-parser';

export interface AeoCheckInput {
  contentType: AuditContentType;
  path: string;
  title: string;
  seoDescription: string;
  imageUrl: string;
  publishedAt: string | null;
  updatedAt: string | null;
  authorName: string | null;
  authorSlug: string | null;
  authorHasLinkedin: boolean;
  roleTitle?: string | null;
  aeoSummary: string;
  aeoFaqs: AeoFaqItem[];
  schemaOverrides: SchemaOverrides | null;
  questionHeadingCount: number;
  listOrTableCount: number;
  openingParagraph: string;
  wordCount: number;
}

const SERVICE_PILLAR_PATHS = new Set([
  '/services',
  '/sustainability-integration',
  '/climate-action',
  '/responsible-investment',
  '/about',
  '/mapsense',
  '/esq',
]);

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
}

export function buildAndValidateSchema(input: AeoCheckInput): SchemaValidationResult {
  const canonicalUrl = `${SITE_BASE}${input.path === '/' ? '/' : `${input.path}/`}`;
  const blocks: Record<string, unknown>[] = [];
  const messages: Array<{ severity: 'error' | 'warning'; text: string }> = [];

  if (input.path !== '/') {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_BASE}/` },
        { '@type': 'ListItem', position: 2, name: input.title, item: canonicalUrl },
      ],
    });
  }

  if (input.contentType === 'insight' || input.contentType === 'case-study') {
    const article: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': input.schemaOverrides?.schemaType || 'Article',
      headline: input.title,
      description: input.aeoSummary || input.seoDescription || '',
      url: canonicalUrl,
      ...(input.imageUrl ? { image: input.imageUrl } : {}),
      ...(input.publishedAt ? { datePublished: input.publishedAt } : {}),
      ...(input.updatedAt || input.publishedAt ? { dateModified: input.updatedAt || input.publishedAt } : {}),
      author:
        input.authorName && input.authorName.toLowerCase() !== 'envint'
          ? {
              '@type': 'Person',
              name: input.authorName,
              ...(input.authorSlug ? { url: `${SITE_BASE}/member/${input.authorSlug}/` } : {}),
            }
          : { '@id': `${SITE_BASE}/#organization` },
      publisher: { '@id': `${SITE_BASE}/#organization` },
    };

    if (input.schemaOverrides?.about?.length) {
      article.about = input.schemaOverrides.about.map((name) => ({ '@type': 'Thing', name }));
    }
    if (input.schemaOverrides?.mentions?.length) {
      article.mentions = input.schemaOverrides.mentions.map((name) => ({ '@type': 'Thing', name }));
    }
    blocks.push(article);

    if (!input.imageUrl) {
      messages.push({ severity: 'error', text: 'Article schema missing required `image` URL' });
    }
    if (!input.publishedAt) {
      messages.push({ severity: 'warning', text: 'Article schema missing `datePublished`' });
    }
    if (input.contentType === 'insight' && (!input.authorName || input.authorName.toLowerCase() === 'envint')) {
      messages.push({ severity: 'warning', text: 'Article `author` falls back to Organization instead of a named Person' });
    }
  } else if (input.contentType === 'team-member') {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person',
        name: input.title,
        jobTitle: input.roleTitle || '',
        url: canonicalUrl,
        ...(input.imageUrl ? { image: input.imageUrl } : {}),
        worksFor: { '@id': `${SITE_BASE}/#organization` },
      },
    });
    if (!input.roleTitle) {
      messages.push({ severity: 'error', text: 'Person schema missing `jobTitle`' });
    }
    if (!input.authorHasLinkedin) {
      messages.push({ severity: 'warning', text: 'Person schema missing `sameAs` (LinkedIn URL)' });
    }
    if (!input.imageUrl) {
      messages.push({ severity: 'warning', text: 'Person schema missing `image` avatar URL' });
    }
  } else if (input.contentType === 'service' || SERVICE_PILLAR_PATHS.has(input.path)) {
    const type =
      input.schemaOverrides?.schemaType ||
      (input.path === '/about' ? 'AboutPage' : input.path === '/connect' ? 'ContactPage' : 'Service');
    blocks.push({
      '@context': 'https://schema.org',
      '@type': type,
      name: input.title,
      description: input.aeoSummary || input.seoDescription || '',
      url: canonicalUrl,
      provider: { '@id': `${SITE_BASE}/#organization` },
    });
    if (!input.seoDescription && !input.aeoSummary) {
      messages.push({ severity: 'warning', text: `${type} schema missing concise \`description\`` });
    }
  } else {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': input.schemaOverrides?.schemaType || 'WebPage',
      name: input.title,
      description: input.aeoSummary || input.seoDescription || '',
      url: canonicalUrl,
      isPartOf: { '@id': `${SITE_BASE}/#website` },
    });
  }

  // FAQPage block
  const validFaqs = (input.aeoFaqs || []).filter(
    (f) => f && f.question?.trim() && f.answer?.trim(),
  );
  if (validFaqs.length > 0) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: validFaqs.map((f) => ({
        '@type': 'Question',
        name: f.question.trim(),
        acceptedAnswer: { '@type': 'Answer', text: f.answer.trim() },
      })),
    });
  } else if (SERVICE_PILLAR_PATHS.has(input.path) || input.contentType === 'service') {
    messages.push({
      severity: 'warning',
      text: 'Service / pillar page has no FAQPage schema for AI Answer Engines',
    });
  }

  // Optional HowTo block
  if (input.schemaOverrides?.howToSteps && input.schemaOverrides.howToSteps.length > 0) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: input.title,
      step: input.schemaOverrides.howToSteps.map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    });
  }

  const types = blocks.map((b) => String(b['@type'] || 'Thing'));
  const status: SchemaValidationResult['status'] = messages.some((m) => m.severity === 'error')
    ? 'error'
    : messages.some((m) => m.severity === 'warning')
      ? 'warning'
      : 'pass';

  return { types, status, messages, previewBlocks: blocks };
}

export function runAeoAndSchemaChecks(input: AeoCheckInput): {
  issues: AuditIssue[];
  schemaValidation: SchemaValidationResult;
} {
  const issues: AuditIssue[] = [];
  const schemaValidation = buildAndValidateSchema(input);

  // Skip AEO editorial checks on team profiles & pure legal pages
  const isEditorialOrPillar =
    input.contentType === 'insight' ||
    input.contentType === 'case-study' ||
    input.contentType === 'service' ||
    SERVICE_PILLAR_PATHS.has(input.path);

  if (isEditorialOrPillar) {
    const summaryWords = countWords(input.aeoSummary);
    const openingWords = countWords(input.openingParagraph);

    if (!input.aeoSummary.trim()) {
      issues.push({
        code: 'missing_aeo_summary',
        severity: 'warning',
        category: 'aeo',
        message:
          openingWords >= 35 && openingWords <= 75
            ? 'No dedicated AEO Quick Answer (uses opening paragraph fallback)'
            : 'Missing 40–60 word AEO Quick Answer summary',
      });
    } else if (summaryWords < 25 || summaryWords > 85) {
      issues.push({
        code: 'aeo_summary_length',
        severity: 'info',
        category: 'aeo',
        message: `AEO Quick Answer is ${summaryWords} words (sweet spot: 40–60 words)`,
      });
    }

    const validFaqs = (input.aeoFaqs || []).filter((f) => f?.question?.trim() && f?.answer?.trim());
    if (validFaqs.length === 0 && (SERVICE_PILLAR_PATHS.has(input.path) || input.contentType === 'insight' || input.contentType === 'service')) {
      issues.push({
        code: 'missing_faqs',
        severity: SERVICE_PILLAR_PATHS.has(input.path) ? 'warning' : 'info',
        category: 'aeo',
        message: 'No AEO FAQs configured (missing FAQPage schema)',
      });
    }

    if (input.contentType === 'insight' && input.questionHeadingCount === 0) {
      issues.push({
        code: 'missing_question_headings',
        severity: 'info',
        category: 'aeo',
        message: 'No question-format H2/H3 headings for snippet extraction',
      });
    }

    if ((input.contentType === 'insight' || input.contentType === 'case-study') && input.listOrTableCount === 0 && input.wordCount >= 250) {
      issues.push({
        code: 'missing_structured_lists',
        severity: 'info',
        category: 'aeo',
        message: 'No structured lists or comparison tables detected',
      });
    }
  }

  for (const m of schemaValidation.messages) {
    issues.push({
      code: m.severity === 'error' ? 'schema_missing_field' : 'schema_warning',
      severity: m.severity,
      category: 'aeo',
      message: m.text,
    });
  }

  return { issues, schemaValidation };
}
