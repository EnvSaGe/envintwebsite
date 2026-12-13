import type { AuditIssueCode } from '@/lib/audit/types';
import type { TooltipHelpSpec } from './FieldTooltip';

/**
 * Plain-English explanations for every technical field, status icon, and audit issue
 * across `/audit` so any non-technical team member understands what every control does.
 */

export const FIELD_HELP = {
  // ── Tab 1: On-Page SEO & Quick Fix Drawer ───────────────────────────────
  seoTitle: {
    title: 'Google Search Title (SEO Title)',
    whatItIs: 'The clickable blue headline shown on Google search results and browser tabs.',
    whenToUse: 'Keep it between 45–60 characters with your main topic near the start so Google never cuts it off.',
    example: 'Scope 3 Emissions in BRSR: Practical Guide | Envint',
  },
  seoDescription: {
    title: 'Google Summary (Meta Description)',
    whatItIs: 'The 2-line preview text displayed under your blue title on Google search results.',
    whenToUse: 'Aim for 120–160 characters summarizing why a visitor should click this Envint page.',
    example: 'Learn how Indian corporates measure, audit, and disclose Scope 3 value-chain emissions under SEBI BRSR Core.',
  },
  canonicalUrl: {
    title: 'Main / Official Page URL (Canonical URL)',
    whatItIs: 'Tells Google which single URL is the "official original copy" if similar content exists at two web addresses.',
    whenToUse: 'Only fill this if this page is a duplicate copy of another URL. Otherwise leave it blank.',
    example: 'https://envintglobal.com/climate-action/',
    optionalNote: 'Safe to leave blank — Envint automatically sets each page as its own canonical URL.',
  },
  ogImageUrl: {
    title: 'Social Share & Cover Image (OpenGraph)',
    whatItIs: 'The preview picture displayed automatically when anyone shares this page on LinkedIn, WhatsApp, Slack, or X.',
    whenToUse: 'Use a sharp 16:9 landscape image (e.g. 1200×630 px) so shared links look executive-ready.',
    example: 'Select any crisp image from the Media button on the right.',
  },
  noIndex: {
    title: 'Hide Page From Google (noindex)',
    whatItIs: 'Instructs Google, Bing, and AI search engines NOT to list this page in search results or sitemap.xml.',
    whenToUse: 'Turn ON only for private landing pages, internal thank-you pages, or test pages. Keep OFF for all public services & articles!',
    optionalNote: 'Warning: Turning this ON removes the page from Google search.',
  },
  hubCategories: {
    title: 'Content Hub Categories',
    whatItIs: 'Controls which knowledge library section(s) on envintglobal.com display this article (Envision, Enviki, Glossary, How-To).',
    whenToUse: 'Select at least one category for every published Insight so visitors can browse and discover it.',
  },
  imageAltText: {
    title: 'Image Description (Alt Text)',
    whatItIs: 'A short plain-English description of what an image shows — read aloud by screen readers and used by Google Images.',
    whenToUse: 'Describe the picture naturally in under 125 characters (or click AI Generate to draft automatically).',
    example: 'Envint ESG advisors reviewing renewable solar plant telemetry dashboard',
  },

  // ── Tab 2: Links, 404s & Redirects ──────────────────────────────────────
  redirectSource: {
    title: 'Old / Broken URL Path (Source)',
    whatItIs: 'The old website path visitors or Google are trying to open (starting with /).',
    whenToUse: 'Enter only the path after envintglobal.com whenever a page was renamed or removed.',
    example: '/old-esg-article',
  },
  redirectDestination: {
    title: 'New Target Page (Destination)',
    whatItIs: 'The live page visitors and search engines should automatically land on instead.',
    whenToUse: 'Pick the closest matching live Envint page (e.g. the new article URL or /services/).',
    example: '/sustainability-integration/',
  },
  redirectHttpCode: {
    title: 'Redirect Type (301 vs 302 vs 410)',
    whatItIs: '301 Permanent = page moved forever (transfers Google rankings — best for 95% of cases). 302 Temporary = short-term campaign forward. 410 Gone = tells Google this page is permanently deleted with no replacement.',
    whenToUse: 'Choose "301 Perm" almost every time you rename or replace a page.',
    example: 'Use 301 for /old-service → /new-service/',
  },
  redirectBypass301: {
    title: 'Clean Up Redirected (301) Links',
    whatItIs: 'Replaces old links inside your articles that bounce through a redirect so they point directly to the final live page.',
    whenToUse: 'Click whenever detected — makes pages faster and prevents redirect chains.',
  },
  siteWideFindReplace: {
    title: 'Bulk Find & Replace Link Everywhere',
    whatItIs: 'Searches every page, article, and case study for an old URL and updates it to the new URL in one step.',
    whenToUse: 'Use after retiring a URL that was linked across many articles. Always click "Preview Impact" first.',
    optionalNote: 'Safety: Saves automatic page backup snapshots before changing any text.',
  },
  notFoundActions: {
    title: 'How to Resolve a 404 Hit',
    whatItIs: '301 Redirect sends future visitors to a working page. 410 Gone tells Google to drop the URL permanently. Ignore hides harmless noise.',
    whenToUse: 'Use "301 Redirect" for real old Envint URLs or typos; use "Ignore" for random bot probes.',
  },
  orphanPages: {
    title: 'What Is an Orphan Page?',
    whatItIs: 'A live page on envintglobal.com that has ZERO links pointing to it from any other Envint page.',
    whenToUse: 'Add a link to these pages from a related article or hub page so Google and visitors can easily discover them.',
  },

  // ── Tab 3: AEO & Schema Studio ──────────────────────────────────────────
  aeoSummary: {
    title: 'AEO Quick Answer Summary',
    whatItIs: 'A crisp 40–60 word executive answer written specifically so Google AI Overviews, Perplexity, and ChatGPT can quote Envint word-for-word.',
    whenToUse: 'Add this to every important service page, Enviki guide, and case study. Click "AI Generate Quick Answer & FAQs" to draft it in seconds.',
    example: 'Envint helps top 1,000 Indian listed companies achieve SEBI BRSR and BRSR Core compliance through double materiality, Scope 1–3 GHG accounting, and assurance-ready disclosures.',
  },
  aeoFaqs: {
    title: 'Page FAQs (FAQPage Structured Data)',
    whatItIs: 'Real client Questions & Answers injected invisibly as Google-approved FAQPage JSON-LD code on the live page.',
    whenToUse: 'Add 3–5 practical questions clients ask about this topic so AI Answer Engines cite Envint directly.',
    example: 'Q: Does BRSR Core require Scope 3 disclosures? A: Yes, SEBI phases in value-chain ESG disclosures for top listed entities...',
  },
  schemaTypeOverride: {
    title: 'Page Category Label (Schema @type Override)',
    whatItIs: 'Tells Google & AI systems exactly what kind of page this is behind the scenes. Envint already picks the best default automatically (Article for Insights, Service for Practice Areas, AboutPage for About).',
    whenToUse: 'Only change this if a page fits a more specialized type — e.g. "TechArticle" for a deep technical methodology guide, "Report" for a research study, or "Service" for a custom landing page.',
    example: 'TechArticle, Report, Service, HowTo, WebPage',
    optionalNote: 'Optional — 100% safe to leave blank! Automatic defaults work great.',
  },
  schemaAbout: {
    title: 'Core Topics Covered (Schema "about")',
    whatItIs: 'Lists the 2–4 primary topics this page is an authority on, helping Google & AI connect Envint to those exact ESG subjects.',
    whenToUse: 'Enter comma-separated main subject names (the "AI Generate" button can fill these automatically!).',
    example: 'BRSR Core, ESG Due Diligence, Scope 3 Emissions, SBTi',
    optionalNote: 'Optional — leave blank if not needed, or add 2–4 main topics.',
  },
  schemaMentions: {
    title: 'Frameworks, Regulators & Standards Cited (Schema "mentions")',
    whatItIs: 'Lists external organizations, laws, or frameworks referenced inside the page (not the main subject, but key supporting entities).',
    whenToUse: 'Add comma-separated regulators or standards discussed in the article so AI engines recognize technical depth.',
    example: 'SEBI, GHG Protocol, IFC Performance Standards, GRI, TCFD',
    optionalNote: 'Optional — safe to leave blank.',
  },
  schemaSameAs: {
    title: 'Trusted Reference Links (Schema "sameAs")',
    whatItIs: 'Official external URLs (like Wikipedia, Wikidata, or official standard websites) that help Google & AI verify the exact meaning of a topic or entity.',
    whenToUse: 'Only needed on flagship glossary/concept pages or company entity pages when disambiguating a specific official term.',
    example: 'https://en.wikipedia.org/wiki/Greenhouse_Gas_Protocol',
    optionalNote: 'Optional — most articles do not need this; safe to leave blank.',
  },
  orgLegalName: {
    title: 'Official Registered Company Name',
    whatItIs: 'Envint’s formal legal entity name published in Google Knowledge Graph structured data.',
    example: 'Envint Services LLP',
  },
  orgSameAs: {
    title: 'Official Social & Directory Profiles (sameAs)',
    whatItIs: 'Links Envint’s website to your official LinkedIn, X/Twitter, and directory profiles so Google & AI confirm they belong to the same company.',
    example: 'https://www.linkedin.com/company/envintglobal/',
  },
  orgOffices: {
    title: 'Active Office Cities',
    whatItIs: 'Cities where Envint operates — helps AI assistants answer local questions like "ESG consultants in Mumbai or Bangalore".',
    example: 'Mumbai, Bangalore, Pune, Delhi NCR, Kolkata, Hyderabad',
  },
  questionHeadingsMetric: {
    title: 'Question-Format Headings',
    whatItIs: 'Counts how many H2/H3 headings in the article are phrased as questions (e.g. "What is BRSR Core?"). AI engines love quoting paragraphs directly beneath question headings.',
  },
  listsTablesMetric: {
    title: 'Structured Lists & Tables',
    whatItIs: 'Counts bullet lists, numbered steps, and comparison tables inside the page. Structured formats are 2–3× easier for AI assistants to extract accurately.',
  },
  detectedSchemasMetric: {
    title: 'Detected Structured Data (JSON-LD)',
    whatItIs: 'Invisible machine-readable labels automatically added to this page so Google & AI understand its title, author, breadcrumbs, and FAQs.',
  },

  // ── Tab 4: GEO & AI Visibility ──────────────────────────────────────────
  endpointLlmsTxt: {
    title: '/llms.txt (AI Quick Directory)',
    whatItIs: 'A clean Markdown table of contents at envintglobal.com/llms.txt designed specifically for ChatGPT, Claude, and Perplexity to discover Envint’s services and guides quickly.',
    whenToUse: 'Green HTTP 200 means AI assistants can read it cleanly.',
  },
  endpointLlmsFullTxt: {
    title: '/llms-full.txt (Full AI Knowledge Brief)',
    whatItIs: 'A comprehensive single-file knowledge guide containing Envint’s positioning, FAQs, services, case studies, and AEO Quick Answers for AI ingestion.',
    whenToUse: 'Token count shows how lightweight it is for AI context windows.',
  },
  endpointRobotsTxt: {
    title: '/robots.txt (Search & AI Bot Gatekeeper)',
    whatItIs: 'The official rulebook telling Googlebot, Bingbot, GPTBot, ClaudeBot, and PerplexityBot which pages they are allowed to crawl.',
    whenToUse: 'Green HTTP 200 confirms bots can read your rules cleanly.',
  },
  aiBotCrawls: {
    title: 'AI Bot Crawl Activity',
    whatItIs: 'How many times automated AI bots (GPTBot, PerplexityBot, ClaudeBot, Google-Extended) read pages on envintglobal.com to learn about Envint.',
    whenToUse: 'Rising crawl counts mean AI platforms are actively indexing your content.',
  },
  aiSearchReferrals: {
    title: 'AI Search Referral Traffic',
    whatItIs: 'Real human visitors who clicked an Envint citation link inside ChatGPT, Perplexity, Claude, Copilot, or Gemini and landed on envintglobal.com.',
  },
  eeatAuthors: {
    title: 'What Is E-E-A-T & Author Verification?',
    whatItIs: 'E-E-A-T stands for Experience, Expertise, Authoritativeness, and Trustworthiness. Google & AI rank ESG articles significantly higher when written by a named Partner/Advisor linked to a real LinkedIn profile instead of generic "Envint".',
    whenToUse: 'Pick a real team member for every Insight and make sure each team member has their LinkedIn URL saved.',
  },
  citabilityAnalyzer: {
    title: 'AI Citability Score (0–100)',
    whatItIs: 'Simulates an AI assistant reading your page cold to check if it clearly extracts what Envint does, who you serve, and verifiable facts.',
    whenToUse: 'Aim for 75+/100 on core service pages and flagship Enviki guides.',
  },
  llmsTagline: {
    title: 'Short Brand Tagline (/llms.txt)',
    whatItIs: 'The very first 1-sentence description AI models read about Envint in /llms.txt.',
    example: 'Envint is a sustainability & ESG solutions firm helping clients integrate sustainability, responsible investment, and climate action.',
  },
  llmsExecSummary: {
    title: 'Executive Positioning Summary (/llms-full.txt)',
    whatItIs: 'A concise 3–4 sentence company overview that defines Envint’s founding story, clients, and core ESG practices for AI engines.',
  },
  llmsCollections: {
    title: 'Included Dynamic Collections',
    whatItIs: 'Toggle which sections of envintglobal.com are automatically listed inside /llms.txt and /llms-full.txt whenever you publish new content.',
  },
  robotsBotPolicy: {
    title: 'Bot Access Options (Allow vs Allow + llms.txt vs Disallow)',
    whatItIs: '"Allow" lets the bot crawl normally. "Allow + llms.txt" explicitly welcomes AI bots to read both pages AND our curated AI guides (recommended for AI Search visibility!). "Disallow" blocks that bot completely.',
    whenToUse: 'Keep Googlebot, Bingbot, and AI search bots (OAI-SearchBot, PerplexityBot, ClaudeBot) allowed so Envint gets recommended.',
  },
  robotsCustomDisallow: {
    title: 'Private Paths to Block (Custom Disallow)',
    whatItIs: 'Optional URL prefixes you never want search engines or bots to crawl (one per line).',
    example: '/internal-drafts/',
    optionalNote: 'Built-in safety lock prevents accidentally blocking "/" (the entire website).',
  },

  // ── Tab 5: Search Console, Sitemap, IndexNow & Media ───────────────────
  sitemapNoIndexLeaks: {
    title: 'noIndex Leaks in Sitemap',
    whatItIs: 'Pages marked "Hide from Google" that accidentally still appear in sitemap.xml. Should always be 0.',
  },
  sitemapDraftLeaks: {
    title: 'Draft Leaks in Sitemap',
    whatItIs: 'Unpublished draft pages leaking into sitemap.xml. Should always be 0.',
  },
  sitemapDuplicates: {
    title: 'Duplicate Sitemap URLs',
    whatItIs: 'Same webpage listed twice inside sitemap.xml. Should always be 0.',
  },
  sitemapRedirects: {
    title: 'Redirecting URLs in Sitemap',
    whatItIs: 'Old redirected URLs still sitting in sitemap.xml instead of the final live URL. Should be 0.',
  },
  sitemapSlashes: {
    title: 'Trailing Slash Mismatches',
    whatItIs: 'URLs missing Envint’s standard ending slash (e.g. /about instead of /about/). Keeping slashes consistent avoids duplicate indexing.',
  },
  sitemapTotal: {
    title: 'Total Indexable URLs',
    whatItIs: 'Total live public Envint pages currently listed in envintglobal.com/sitemap.xml for Google & Bing to discover.',
  },
  indexNowAutoPing: {
    title: 'Auto-Ping IndexNow on Save',
    whatItIs: 'Automatically notifies Bing, ChatGPT Search, Copilot, and Yandex within seconds every time you save an SEO or AEO fix (no manual pinging needed).',
    optionalNote: 'Note: Google uses sitemap.xml + Google Search Console instead of IndexNow.',
  },
  searchMetricsClicks: {
    title: 'Organic Search Clicks',
    whatItIs: 'Number of real people who saw Envint on Google or Bing search results and clicked through to envintglobal.com over the last 28 days.',
  },
  searchMetricsImpressions: {
    title: 'Search Impressions',
    whatItIs: 'How many times an Envint page appeared on someone’s Google or Bing search results screen over the last 28 days.',
  },
  searchMetricsCtr: {
    title: 'Average Click-Through Rate (CTR)',
    whatItIs: 'Percentage of people who clicked after seeing Envint in search results (Clicks ÷ Impressions). Better SEO Titles & Descriptions raise CTR!',
  },
  searchMetricsPosition: {
    title: 'Average Ranking Position',
    whatItIs: 'Average rank on Google/Bing search results (#1–#10 is Page 1 — lower number is better!).',
  },
} satisfies Record<string, TooltipHelpSpec>;

/**
 * Plain-English explanation for every single audit issue code so hovering/clicking
 * any yellow/red badge anywhere on `/audit` tells a non-technical user WHY it's flagged and HOW to fix it.
 */
export const ISSUE_HELP: Record<AuditIssueCode, TooltipHelpSpec> = {
  missing_seo_title: {
    title: 'Missing Google Title',
    whatItIs: 'This page has no custom SEO Title, so Google has to guess a headline.',
    whenToUse: 'Click "Quick Fix" → "AI Fill Meta" → Save (or use Bulk AI Fix).',
  },
  seo_title_short: {
    title: 'Google Title Too Short',
    whatItIs: 'Titles under 30 characters miss valuable search keywords and look sparse on Google.',
    whenToUse: 'Expand to 45–60 characters describing the topic clearly.',
  },
  seo_title_long: {
    title: 'Google Title Too Long',
    whatItIs: 'Titles over 60 characters get cut off with "..." on Google search results.',
    whenToUse: 'Shorten to 45–60 characters using "Quick Fix".',
  },
  duplicate_seo_title: {
    title: 'Duplicate Google Title',
    whatItIs: 'Another Envint page uses this exact same Google title, causing both pages to compete against each other.',
    whenToUse: 'Give this page a unique title in "Quick Fix".',
  },
  missing_seo_description: {
    title: 'Missing Google Summary',
    whatItIs: 'No Meta Description is set, so Google pulls random sentences from the page.',
    whenToUse: 'Click "Quick Fix" → "AI Fill Meta" to draft a crisp 130–160 character summary.',
  },
  seo_description_short: {
    title: 'Google Summary Too Short',
    whatItIs: 'Under 100 characters leaves empty space on Google results and lowers click rates.',
    whenToUse: 'Expand to 120–160 characters in "Quick Fix".',
  },
  seo_description_long: {
    title: 'Google Summary Too Long',
    whatItIs: 'Over 160 characters gets truncated mid-sentence on Google.',
    whenToUse: 'Trim to 120–160 characters in "Quick Fix".',
  },
  duplicate_seo_description: {
    title: 'Duplicate Google Summary',
    whatItIs: 'Another page shares this exact Meta Description.',
    whenToUse: 'Write a unique summary for this page via "Quick Fix".',
  },
  malformed_canonical: {
    title: 'Invalid Canonical URL Format',
    whatItIs: 'The Canonical URL field has a broken format (must start with https:// or /).',
    whenToUse: 'Open "Quick Fix" and either clear the Canonical URL field (recommended) or enter a valid full URL.',
  },
  canonical_mismatch: {
    title: 'Canonical Points to a Different URL',
    whatItIs: 'This page tells Google to credit a different URL instead of itself.',
    whenToUse: 'Only intentional for duplicate content; otherwise open "Quick Fix" and clear Canonical URL.',
  },
  unintended_noindex: {
    title: 'Hidden From Google (noindex)',
    whatItIs: 'This public page currently has "noindex" enabled, so Google will NOT show it in search.',
    whenToUse: 'Open "Quick Fix" and uncheck "Exclude from Search Indexing" unless this page should stay hidden.',
  },
  missing_cover_image: {
    title: 'Missing Cover / Social Share Image',
    whatItIs: 'Without a cover image, cards look empty and LinkedIn/WhatsApp link previews show no thumbnail.',
    whenToUse: 'Open "Quick Fix" → click "Media" to pick a cover image.',
  },
  missing_h1: {
    title: 'Missing Main Headline (H1)',
    whatItIs: 'Google uses the single main H1 heading to understand the page’s primary topic.',
    whenToUse: 'Click "Studio" and ensure the main title block is set to H1.',
  },
  multiple_h1: {
    title: 'More Than One Main Headline (H1)',
    whatItIs: 'Pages should have 1 main H1 headline and use H2/H3 for sub-sections.',
    whenToUse: 'Click "Studio" and change extra H1 headings into H2.',
  },
  skipped_heading_level: {
    title: 'Skipped Heading Level (e.g. H1 → H3)',
    whatItIs: 'Jumping straight from H1 to H3/H4 breaks document outline hierarchy for Google & screen readers.',
    whenToUse: 'Click "Studio" and keep headings nested cleanly (H1 → H2 → H3).',
  },
  thin_content: {
    title: 'Very Short Page Copy (Thin Content)',
    whatItIs: 'Pages with very few words rarely rank well on Google or get cited by AI.',
    whenToUse: 'Add helpful context, client examples, or FAQs in Studio / Tab 3.',
  },
  missing_category: {
    title: 'Missing Content Hub Category',
    whatItIs: 'This article isn’t assigned to Envision, Enviki, Glossary, or How-To, so it won’t show in category feeds.',
    whenToUse: 'Open "Quick Fix" and toggle at least one Hub Category.',
  },
  missing_image_alt: {
    title: 'Image Missing Alt Text Description',
    whatItIs: 'One or more images on this page lack accessible text descriptions for screen readers & Google Images.',
    whenToUse: 'Open "Quick Fix" → click "AI Generate All Alt Text" → Save.',
  },
  broken_link: {
    title: 'Broken Internal Link (404)',
    whatItIs: 'A link inside this page points to an Envint URL that does not exist.',
    whenToUse: 'Go to Tab 2 (Links & 404s) and replace it with a working URL in one click.',
  },
  redirected_link: {
    title: 'Link Points Through a 301 Redirect',
    whatItIs: 'This link still works via redirect, but updating it to the final destination makes clicks faster.',
    whenToUse: 'Click "Clean Up Redirected Links" in Tab 2.',
  },
  broken_external_link: {
    title: 'Broken External Website Link',
    whatItIs: 'An outbound link to a third-party website returned an error (404/500).',
    whenToUse: 'Check Tab 2 → External Links and update or remove the dead URL.',
  },
  external_link_blocked: {
    title: 'External Site Blocked Automated Check',
    whatItIs: 'Some third-party sites (like LinkedIn or Cloudflare-protected portals) block automated checkers even though they open fine in a browser.',
    whenToUse: 'Click the link once to verify manually — usually harmless.',
  },
  broken_media_url: {
    title: 'Broken Image / File URL',
    whatItIs: 'An embedded image or PDF URL failed to load.',
    whenToUse: 'Replace with a live media asset in Studio or Tab 2.',
  },
  orphan_page: {
    title: 'Orphan Page (0 Internal Links)',
    whatItIs: 'No other Envint page links to this URL, making it harder for Google & visitors to find.',
    whenToUse: 'Add an internal link to this page from a relevant hub or article.',
  },
  missing_aeo_summary: {
    title: 'No AI Quick Answer Summary',
    whatItIs: 'This page doesn’t have a dedicated 40–60 word Quick Answer for Google AI Overviews and ChatGPT.',
    whenToUse: 'Go to Tab 3 (AI Answers & FAQs) → select this page → click "AI Generate Quick Answer & FAQs".',
  },
  aeo_summary_length: {
    title: 'Quick Answer Outside 40–60 Word Sweet Spot',
    whatItIs: 'AI answer engines prefer self-contained 40–60 word summaries.',
    whenToUse: 'Tighten or expand slightly in Tab 3.',
  },
  missing_faqs: {
    title: 'No Structured FAQs Configured',
    whatItIs: 'Adding 3–5 client FAQs injects FAQPage JSON-LD so Google & AI assistants cite Envint directly.',
    whenToUse: 'Open Tab 3 → click "AI Generate Quick Answer & FAQs" → Save.',
  },
  missing_question_headings: {
    title: 'No Question Headings (H2/H3)',
    whatItIs: 'Including headings phrased as questions (e.g. "How does BRSR work?") boosts Featured Snippets & AI citations.',
  },
  missing_structured_lists: {
    title: 'No Bullet Lists or Tables',
    whatItIs: 'Long walls of text are harder for both readers and AI engines to scan.',
  },
  schema_missing_field: {
    title: 'Missing Required Schema Field',
    whatItIs: 'Google’s structured data requires this field (such as a cover image on articles or job title on team profiles).',
    whenToUse: 'Fix the missing image or profile field so Google validates the page cleanly.',
  },
  schema_warning: {
    title: 'Recommended Schema Improvement',
    whatItIs: 'Your page works fine, but adding this recommended field (like FAQs on a core service page or a named author) strengthens Google & AI visibility.',
  },
  missing_author: {
    title: 'No Named Team Author Assigned',
    whatItIs: 'This article currently credits generic "Envint" instead of a real Envint partner or advisor.',
    whenToUse: 'Go to Tab 4 → "E-E-A-T & Authors" and assign the author in 1 click.',
  },
  author_incomplete_profile: {
    title: 'Author Missing LinkedIn / Short Bio',
    whatItIs: 'Adding a team member’s LinkedIn URL proves real-world authority to Google & AI.',
    whenToUse: 'Go to Tab 4 → "E-E-A-T & Authors" and paste their LinkedIn profile URL.',
  },
  stale_content: {
    title: 'Older Content (Freshness Check)',
    whatItIs: 'This article hasn’t been updated in over 12 months. Refreshing stats/dates helps maintain ESG thought-leadership rankings.',
  },
  low_citability: {
    title: 'Low AI Citability Signals',
    whatItIs: 'Adding concrete numbers, standards (BRSR, SBTi, GHG Protocol), or case metrics makes AI much more likely to cite Envint.',
  },
  zero_ai_crawls: {
    title: 'Not Recently Crawled by AI Bots',
    whatItIs: 'No AI crawler hits logged for this URL in the past 30 days.',
    whenToUse: 'Ping IndexNow in Tab 5 and ensure the page is linked from /llms.txt.',
  },
  ai_crawled_with_issues: {
    title: 'AI Bots Are Reading This Page — Fix Issues First!',
    whatItIs: 'GPTBot/PerplexityBot/ClaudeBot actively read this page, so fixing its open issues gives the fastest AI visibility lift.',
  },
  oversized_media: {
    title: 'Large Image File (>300 KB)',
    whatItIs: 'Heavy images slow down mobile loading speed and hurt Google Core Web Vitals.',
    whenToUse: 'Compress or upload a WebP version under 200 KB when convenient.',
  },
  missing_media_dimensions: {
    title: 'Missing Image Width/Height Metadata',
    whatItIs: 'Informational flag — image dimensions weren’t recorded at upload time.',
  },
};

/**
 * Translates raw schema validation messages into super clear plain-English explanations
 * with an actionable next step so users immediately know WHY a page shows a warning or error.
 */
export function explainSchemaMessage(rawText: string): { plain: string; fix: string } {
  const t = rawText.toLowerCase();
  if (t.includes('no faqpage schema')) {
    return {
      plain: 'Core service / company page has no FAQs yet for Google AI Overviews & ChatGPT.',
      fix: 'Click "AI Generate Quick Answer & FAQs" above and save — turns this warning green immediately!',
    };
  }
  if (t.includes('falls back to organization')) {
    return {
      plain: 'Article author is currently generic "Envint" instead of a named team expert.',
      fix: 'Go to Tab 4 (AI Visibility) → "E-E-A-T & Authors" to assign a named Partner or Advisor.',
    };
  }
  if (t.includes('missing required') && t.includes('image')) {
    return {
      plain: 'Missing required cover image — Google needs an image URL to show rich Article cards.',
      fix: 'Go to Tab 1 (Search Basics) → click "Quick Fix" on this article → pick a Cover Image.',
    };
  }
  if (t.includes('datepublished')) {
    return {
      plain: 'Missing publication date in structured data.',
      fix: 'Set a Published Date in the Insights / Case Studies editor.',
    };
  }
  if (t.includes('missing concise') && t.includes('description')) {
    return {
      plain: 'No Google Meta Description or AEO Quick Answer written yet.',
      fix: 'Click "AI Generate Quick Answer & FAQs" above (or fill Meta Description in Tab 1).',
    };
  }
  if (t.includes('sameas')) {
    return {
      plain: 'Team profile is missing a LinkedIn profile link (sameAs).',
      fix: 'Add the LinkedIn URL in Tab 4 → "E-E-A-T & Authors".',
    };
  }
  return {
    plain: rawText,
    fix: 'Review the highlighted fields above and click Save to resolve.',
  };
}
