import type { AeoFaqItem, SchemaOverrides } from '@envint/shared';

export type AuditContentType = 'page' | 'insight' | 'case-study' | 'service' | 'team-member';
export type AuditCategory = 'seo' | 'links' | 'aeo' | 'geo' | 'technical' | 'media';
export type AuditSeverity = 'error' | 'warning' | 'info';

export type AuditIssueCode =
  // On-Page SEO
  | 'missing_seo_title'
  | 'seo_title_short'
  | 'seo_title_long'
  | 'duplicate_seo_title'
  | 'missing_seo_description'
  | 'seo_description_short'
  | 'seo_description_long'
  | 'duplicate_seo_description'
  | 'malformed_canonical'
  | 'canonical_mismatch'
  | 'unintended_noindex'
  | 'missing_cover_image'
  | 'missing_h1'
  | 'multiple_h1'
  | 'skipped_heading_level'
  | 'thin_content'
  | 'missing_category'
  | 'missing_image_alt'
  // Links & Media
  | 'broken_link'
  | 'redirected_link'
  | 'broken_external_link'
  | 'external_link_blocked'
  | 'broken_media_url'
  | 'orphan_page'
  // AEO & Schema
  | 'missing_aeo_summary'
  | 'aeo_summary_length'
  | 'missing_faqs'
  | 'missing_question_headings'
  | 'missing_structured_lists'
  | 'schema_missing_field'
  | 'schema_warning'
  // GEO & E-E-A-T
  | 'missing_author'
  | 'author_incomplete_profile'
  | 'stale_content'
  | 'low_citability'
  | 'zero_ai_crawls'
  | 'ai_crawled_with_issues'
  // Technical
  | 'oversized_media'
  | 'missing_media_dimensions';

export interface AuditIssue {
  code: AuditIssueCode;
  severity: AuditSeverity;
  category: AuditCategory;
  message: string;
  detail?: string;
  /** Optional target URL (e.g. broken URL or redirect target) for 1-click fixes */
  targetUrl?: string;
  /** Suggested replacement URL (e.g. final 200 OK destination for 301 links) */
  suggestedUrl?: string;
}

export interface MissingAltImage {
  src: string;
  source: 'html' | 'block' | 'media';
  nodeId?: string;
  mediaAssetId?: string;
  currentAlt?: string;
}

export interface SchemaValidationResult {
  types: string[];
  status: 'pass' | 'warning' | 'error';
  messages: Array<{ severity: 'error' | 'warning'; text: string }>;
  previewBlocks: Record<string, unknown>[];
}

export interface AuditedContentItem {
  id: string;
  rawId: string;
  contentType: AuditContentType;
  slug: string;
  title: string;
  path: string;
  studioHref: string;
  liveUrl: string;
  updatedAt: string | null;
  publishedAt: string | null;
  // Current metadata values (for inline editing without re-fetching)
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogImageUrl: string;
  coverImageUrl: string;
  noIndex: boolean;
  categories: string[];
  // Content & structure metrics
  wordCount: number;
  h1Count: number;
  questionHeadingCount: number;
  listOrTableCount: number;
  missingAltImages: MissingAltImage[];
  contentExcerpt: string;
  // Link graph metrics
  incomingLinksCount: number;
  outgoingInternalLinks: string[];
  outgoingExternalLinks: string[];
  suggestedLinkSources: Array<{ path: string; title: string }>;
  // AEO & Schema fields
  aeoSummary: string;
  aeoFaqs: AeoFaqItem[];
  schemaOverrides: SchemaOverrides | null;
  schemaValidation: SchemaValidationResult;
  // GEO & E-E-A-T fields
  authorId: string | null;
  authorName: string | null;
  authorSlug: string | null;
  authorHasLinkedin: boolean;
  citabilitySignals: {
    numberCount: number;
    frameworksFound: string[];
    isStale: boolean;
  };
  aiCrawlCount30d: number;
  aiReferralCount30d: number;
  // All issues discovered for this item
  issues: AuditIssue[];
}

export interface ExternalLinkAuditRow {
  url: string;
  domain: string;
  status: 'ok' | 'broken' | 'blocked' | 'timeout';
  httpStatus?: number;
  usedOn: Array<{ itemId: string; title: string; path: string }>;
}

export interface MediaAssetAuditRow {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string;
  isDecorative: boolean;
  issues: string[];
}

export interface GeoTelemetrySummary {
  windowDays: number;
  totalAiBotCrawls: number;
  totalAiReferrals: number;
  botsBreakdown: Array<{ botAgent: string; crawls: number; uniquePages: number }>;
  referrersBreakdown: Array<{ source: string; visits: number }>;
  topAiCrawledPages: Array<{ path: string; crawls: number; bots: string[] }>;
  topAiReferredPages: Array<{ path: string; visits: number; sources: string[] }>;
  crawledWithIssuesCount: number;
  uncrawledImportantPagesCount: number;
}

export interface SitemapValidationSummary {
  totalUrls: number;
  duplicateCount: number;
  noIndexLeakCount: number;
  draftLeakCount: number;
  redirectingUrlCount: number;
  trailingSlashIssuesCount: number;
  status: 'pass' | 'warning' | 'error';
  findings: Array<{ severity: AuditSeverity; message: string; sampleUrls?: string[] }>;
}

export interface EndpointHealthSummary {
  url: string;
  ok: boolean;
  status?: number;
  byteLength?: number;
  estimatedTokens?: number;
  note?: string;
}

export interface AuditScores {
  overall: number;
  seo: number;
  links: number;
  aeo: number;
  geo: number;
  technical: number;
}

export interface AuditSummary {
  totalChecked: number;
  healthyCount: number;
  itemsWithIssues: number;
  healthScorePct: number;
  scores: AuditScores;
  brokenLinksCount: number;
  redirectedLinksCount: number;
  externalBrokenCount: number;
  brokenMediaCount: number;
  orphanPagesCount: number;
  missingSeoCount: number;
  duplicateMetaCount: number;
  missingAltCount: number;
  missingAeoCount: number;
  schemaErrorCount: number;
  missingAuthorCount: number;
  staleContentCount: number;
  oversizedMediaCount: number;
  open404Count: number;
  activeRedirectsCount: number;
  durationMs: number;
  auditedAt: string;
}

export interface AuditReport {
  runId?: string;
  summary: AuditSummary;
  items: AuditedContentItem[];
  externalLinks: ExternalLinkAuditRow[];
  mediaAudit: MediaAssetAuditRow[];
  geoTelemetry: GeoTelemetrySummary;
  sitemapValidation: SitemapValidationSummary;
  endpoints: {
    llmsTxt: EndpointHealthSummary;
    llmsFullTxt: EndpointHealthSummary;
    robotsTxt: EndpointHealthSummary;
  };
}

export interface AuditHistoryPoint {
  id: string;
  triggerType: string;
  overallScore: number;
  seoScore: number;
  linksScore: number;
  aeoScore: number;
  geoScore: number;
  technicalScore: number;
  totalChecked: number;
  itemsWithIssues: number;
  brokenLinksCount: number;
  durationMs: number | null;
  createdAt: string;
}
