# Envint Self-Hosted SEO, Links, AEO & GEO Command Center — Master Implementation Plan

**Created:** 11 December 2026  
**Status:** Phases 1–4 Implemented & Verified End-to-End (Phase 5 Optional Future Enhancement)  
**Scope:** Monorepo (`apps/admin`, `apps/web`, `packages/db`, `packages/shared`)  
**Primary Surface:** `apps/admin/src/app/audit` (**SEO & Link Audit** tab)

---

## 1. Vision, Goals & Scope

### Objective
Upgrade the existing read-only **SEO & Link Audit** tab (`apps/admin/src/app/audit`) into a complete, self-hosted **SEO, Broken Links, AEO & GEO Command Center** where editors and admins can **detect, diagnose, fix (inline or in bulk), verify, and publish/revalidate** everything that affects search engine rankings, link integrity, Answer Engine Optimization (AEO), and Generative Engine Optimization (GEO)—without depending on paid third-party tools like Screaming Frog, Semrush Site Audit, Ahrefs Site Audit, Yoast, or RankMath.

### Realistic Ownership Boundary
| Area | Self-Hosted Coverage | How It Is Handled |
| --- | --- | --- |
| On-page SEO, metadata, duplicates, headings, alt text, canonicals, `noindex` | **100%** | Built natively in `/audit` + `apps/web` metadata pipeline |
| Internal & external broken links, 301 chains, broken media, orphan pages, redirects, 404 logs | **100%** | Built natively in `/audit` + Postgres + `apps/web` middleware |
| AEO (direct answers, FAQs, `FAQPage` & full JSON-LD Schema validation/overrides) | **100%** | Built natively in `/audit` + `ResolvedRouteRenderer` + `JsonLd.tsx` |
| GEO (`llms.txt`, `llms-full.txt`, `robots.txt` AI crawler policy, E-E-A-T, AI bot crawl telemetry) | **100%** | Built natively in `/audit` + `siteSettings` + existing `pageviews` bot telemetry |
| Technical SEO (`sitemap.xml`, `robots.txt`, media weight/dimensions, IndexNow, audit history) | **100%** | Built natively in `/audit` + `apps/web` |
| Off-site search engine data (real Google impressions/CTR/rank, external backlinks from other domains) | **Optional Phase 5** | Lives on Google/Bing servers; can be pulled directly into `/audit` later via free official **Google Search Console API** & **Bing Webmaster API** |

---

## 2. Current System Baseline & Verified Codebase Gaps

### What Already Exists (Assets to Reuse)
- **Audit Tab UI & Action:** `apps/admin/src/app/audit/page.tsx`, `apps/admin/src/app/audit/actions.ts`
  - Currently runs 8 read-only checks (`broken_link`, `redirected_link`, `missing_seo_title`, `seo_title_long`, `missing_seo_description`, `seo_description_long`, `missing_cover_image`, `missing_category`) on published pages, insights, and case studies.
  - Only offers a "Fix in Studio" link—no inline fixes, no bulk fixes, and caps HTTP verification at 40 unknown URLs (`slice(0, 40)`).
- **Hybrid AI Client & Validated SEO Generator:** `apps/admin/src/lib/ai-client.ts`, `apps/admin/src/app/api/ai/seo/route.ts`
  - Already generates keyphrase, `seoTitle`, `seoDescription`, and `excerpt` with automated length/exact-match verification and a self-repair pass.
- **Database & Schema:** `packages/db/src/schema/index.ts`
  - Already has `seoTitle`, `seoDescription`, `canonicalUrl`, `ogImageUrl`, `noIndex` on `pages`, `insights`, and `impactCaseStudies`; `seoTitle`/`seoDescription` on `services` and `teamMembers`; `altText`/`fileSizeBytes`/`width`/`height` on `mediaAssets`; key-value/JSONB `siteSettings`; and first-party AI crawler & referral tracking (`pageviews.botAgent`, `pageviews.referrerSource`).
- **AEO/GEO Foundations in `apps/web`:**
  - `apps/web/src/components/seo/JsonLd.tsx` (`organizationSchema`, `webSiteSchema`, `breadcrumbSchema`, `articleSchema`, `personProfileSchema`, `serviceSchema`, `faqSchema`, `aboutPageSchema`, `contactPageSchema`, `collectionPageSchema`)
  - `apps/web/src/components/content/ResolvedRouteRenderer.tsx` (injects route-level JSON-LD)
  - `apps/web/src/app/llms.txt/route.ts` & `apps/web/src/app/llms-full.txt/route.ts`
  - `apps/web/src/app/robots.ts` & `apps/web/src/app/sitemap.ts`
  - `apps/web/src/middleware.ts` (tracks `GPTBot`, `ChatGPT`, `Google-Extended`, `PerplexityBot`, `ClaudeBot`, `Anthropic`, `YouBot`, `GrokBot`, `Applebot`, `cohere-ai`)
- **Signed On-Demand Revalidation:** `apps/admin/src/lib/revalidate-dispatcher.ts` → `apps/web/src/app/api/revalidate/route.ts` + `apps/web/src/lib/revalidation/targets.ts`.

### Verified Gaps to Fix Immediately
1. **`apps/web/src/lib/routes/public-page-adapter.tsx`** currently ignores `entity.noIndex`, `entity.canonicalUrl`, and `entity.ogImageUrl` (only checks `coverImageUrl || heroImage || avatarUrl`).
2. **`apps/web/src/app/sitemap.ts`** does not filter out records with `noIndex: true` (pages, insights, or case studies).
3. **`apps/web/src/lib/revalidation/targets.ts`** rejects dotted well-known paths (`/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`) in `SAFE_PATH_PATTERN`, so global SEO config updates must also support dedicated cache tags (e.g., `global:seo-config`, `global:llms`, `global:robots`, `global:redirects`) and/or allowlisted well-known paths.
4. **`apps/web/src/app/llms-full.txt/route.ts`**, **`apps/web/src/app/llms.txt/route.ts`**, **`apps/web/src/app/robots.ts`**, and **`apps/web/src/components/seo/JsonLd.tsx`** have hardcoded company copy, FAQs, and bot policies instead of reading editable overrides from `siteSettings`.
5. **Redirects** live in static `apps/web/public/_redirects` (13 `301` rules + 2 `410` rules + 3 WordPress `404` rules) and cannot be edited from Admin without a code deploy.
6. **Audit Scope** currently skips `services` and `teamMembers`, skips external links, skips media/PDF link checks, and caps unknown internal link checks at 40 paths.

---

## 3. Target Information Architecture (5 Sub-Tabs Inside `/audit`)

The `/audit` page becomes a unified workspace with a **Top Executive Health Banner** (Overall Score + sub-scores for **SEO**, **Links**, **AEO**, **GEO**, **Technical**, plus **"Run Full Audit"** and **"Last Audited"** timestamp) and **5 sub-tabs**:

### Tab 1: On-Page SEO & Content Health
**What it audits (across Pages, Insights, Case Studies, Services, Team Members):**
- **Title & Meta Description:** Missing, too short (<30 chars title / <70 chars desc), too long (>60 chars title / >160 chars desc), and **cross-site duplicate titles / duplicate meta descriptions**.
- **Indexability & Canonicals:** Missing or malformed `canonicalUrl`, unintended `noIndex: true` on published items, canonical pointing to non-canonical/redirecting URL.
- **Social / OpenGraph:** Missing `ogImageUrl` / cover image, broken OG image URL.
- **Heading & Content Structure:** Missing `H1`, multiple `H1` tags, skipped heading levels (`H1 → H3`), thin content (<300 words on editorial/service pages), missing hub/sector categories.
- **Image Accessibility & SEO:** Missing `alt` attributes on `<img>` tags in `contentHtml`, image nodes in `publishedBlocks`/`draftBlocks`, and `mediaAssets` rows with empty `altText` (when `isDecorative === false`).

**In-Place Fixes (No Need to Leave `/audit`):**
- **Inline Quick-Fix Slide-Over Drawer** on every row:
  - Edit `seoTitle`, `seoDescription`, `canonicalUrl`, `ogImageUrl` (with `MediaPickerModal`), `noIndex` toggle, hub/sector categories, and inline image `alt` texts.
  - Live Google SERP snippet preview (desktop & mobile) + live character gauges.
  - **Save & Revalidate Live** button (updates Postgres + triggers `dispatchRevalidation`).
- **1-Click AI Fix (Per Row):** Calls `/api/ai/seo` (and a new `/api/ai/alt-text` helper) to fill missing/oversized metadata or alt text, shows diff, and saves on confirmation.
- **Bulk AI Fix Mode:** Select multiple rows (or "All Missing SEO Titles/Descriptions") → preview generated fixes in a review table → **Apply Approved Fixes** in batch with progress indicator and single batched revalidation.

---

### Tab 2: Links, Broken Media & Redirects
**What it audits:**
- **Internal 404 Links:** Unlimited scan of all internal links in `contentHtml`, `publishedBlocks`/`draftBlocks`/`contentBlocks`, and `navigationItems` (removing the 40-link cap by scanning in controlled concurrent batches and persisting results).
- **Internal 301 Redirect Chains:** Detects internal links pointing to redirecting URLs (both static `_redirects` and DB redirects) and resolves the final `200 OK` destination.
- **External Broken Links:** Probes outbound `https://` links (with SSRF protection, polite per-domain concurrency, `HEAD` with `GET` fallback, proper `User-Agent`, and distinction between definitive `404`/`410` vs. bot-blocked `403`/`429` warnings).
- **Broken Media & Assets:** Checks image URLs (`src`, `coverImageUrl`, `ogImageUrl`, `avatarUrl`) and linked PDFs/documents instead of ignoring asset extensions.
- **Orphan Pages & Internal Link Graph:** Builds a full site link graph to identify published pages/insights/case studies with **0 incoming internal links** (excluding `/` and utility pages) and suggests relevant high-authority source pages that mention matching topics/keywords.

**In-Place Fixes:**
- **1-Click "Fix Link Here":** Replace a broken URL inside a specific item's `contentHtml` and/or JSONB block tree (`publishedBlocks` + `draftBlocks` + `contentBlocks`) and save a safety revision snapshot before updating.
- **Site-Wide "Find & Replace URL":** Replace one broken or moved URL everywhere across the entire CMS in one operation (shows exact count of affected items before applying).
- **1-Click "Bypass All 301 Redirects":** Automatically rewrites internal links pointing to `301` routes directly to their final canonical `200 OK` URLs.
- **DB-Backed Redirect Manager:**
  - Full CRUD table for `301` (Permanent), `302` (Temporary), and `410` (Gone) rules.
  - Automatic loop detection (blocks `A → B → A` or `A → A`) and chain flattening warnings (`A → B → C`).
  - One-click **"Import Existing `_redirects`"** seed action to migrate the 15 existing rules from `apps/web/public/_redirects` cleanly.
  - Live hit counters per rule.
- **Live 404 Hit Log:**
  - Displays real 404 URLs hit by visitors/crawlers on `envintglobal.com` sorted by hit count and recency.
  - **1-Click "Create 301 Redirect"** or **"Mark 410 Gone"** or **"Ignore/Dismiss"** right from each 404 row.

---

### Tab 3: AEO (Answer Engine Optimization) & Schema Studio
**What it audits:**
- **Direct-Answer / Snippet Readiness:** Checks whether each page/insight/case study has a crisp, quotable `aeoSummary` (40–60 words) or strong opening answer paragraph.
- **Answer-Friendly Formatting:** Checks for question-based H2/H3 headings (`What`, `How`, `Why`, `When`, `Does`, `?`), structured lists (`<ul>`/`<ol>`), and comparison tables.
- **Structured Data (JSON-LD) Audit & Validator:**
  - Evaluates the actual JSON-LD blocks generated for every route (`Organization`, `WebSite`, `BreadcrumbList`, `Article`, `Service`, `FAQPage`, `ProfilePage`/`Person`, `AboutPage`, `ContactPage`, `CollectionPage`, `HowTo`).
  - Flags missing required/recommended properties (e.g., `Article` missing `image`, `author`, `datePublished`, or `dateModified`; `Person` missing `jobTitle` or `sameAs`; service/pillar pages missing `FAQPage`).

**In-Place Fixes:**
- **Per-Page AEO Quick-Answer & FAQ Builder:**
  - Inline editor for `aeoSummary` (concise executive answer) and `aeoFaqs` (`[{ question, answer }]`).
  - **1-Click "AI Generate FAQs & Quick Answer"** grounded strictly in the page's real content (using `generateHybridAi`).
  - Saving automatically injects valid `FAQPage` JSON-LD on the live page via `ResolvedRouteRenderer.tsx` + `JsonLd.tsx` (and optionally exposes the FAQs for on-page rendering / `llms-full.txt`).
- **Live JSON-LD Inspector & Schema Override Editor:**
  - View formatted JSON-LD output for any route with pass/warn/error schema validation badges.
  - Edit `schemaOverrides` per page (e.g., specify `schemaType`, `about` topics, `mentions`, `sameAs`, `howToSteps`) and edit global `Organization` JSON-LD fields (`legalName`, `description`, `email`, `sameAs`, `contactPoint`, office locations) from `/audit`.

---

### Tab 4: GEO (Generative Engine Optimization) & AI Visibility
**What it audits:**
- **Entity & E-E-A-T Completeness:**
  - Insights missing a linked `authorId` (defaulting generically to "Envint").
  - Team/Author profiles missing `bio`, `roleTitle`, `avatarUrl`, or `linkedinUrl` (`sameAs` entity verification).
  - Content freshness: flags high-value insights/service pages with `updatedAt` older than 12 months.
  - Citability signals: checks presence of concrete numbers/stats, defined frameworks (BRSR, CBAM, SBTi, GHG Protocol, IFC, CSRD), and clear attribution.
- **`llms.txt` & `llms-full.txt` Health:** Verifies both endpoints return `200 OK`, stay within recommended token/character budgets, and include all newly published content.
- **AI Crawler & Referral Diagnostics (Live First-Party Data):**
  - Queries existing `pageviews` & `analytics_daily_rollups` tables (`botAgent` & `referrerSource`).
  - Shows:
    1. **AI Bot Crawl Coverage:** Which pages `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`, etc. crawled in the last 30/90 days vs. **important published pages with 0 AI bot crawls**.
    2. **AI Referral Performance:** Top pages driving human visits from `chatgpt`, `perplexity`, `grok`, `claude`, etc.
    3. **Crawl vs. Health Correlation:** Highlights pages that AI bots actively crawl *that still have SEO/AEO/broken-link issues* (highest-priority fixes).

**In-Place Fixes:**
- **`llms.txt` & `llms-full.txt` Studio:**
  - Edit company positioning summary, "Who Envint Serves", service descriptions, proprietary tools (MapSense, ESQ), and global AI FAQs stored in `siteSettings` (`seo.llms_config`).
  - Toggle inclusion of collections (Core Pages, Services, Knowledge Hubs, Insights, Case Studies, Team, Taxonomies) and include per-page `aeoSummary` / `aeoFaqs` automatically.
  - Live raw-text preview + **Save & Revalidate `/llms.txt` & `/llms-full.txt`**.
- **`robots.txt` & AI Crawler Policy Manager:**
  - Visual per-bot policy toggles (`Allow All`, `Allow + llms.txt`, `Disallow`) for `Googlebot`, `Bingbot`, `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-Web`, `anthropic-ai`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `cohere-ai`, plus custom `Disallow` paths.
  - Live `robots.txt` preview + safeguard preventing accidental `Disallow: /` in production.
- **Quick E-E-A-T Fixer:** Assign authors to unattributed insights and edit missing author `linkedinUrl` / `shortBio` directly from the GEO tab.
- **On-Demand AI Citability / Brand Readiness Analyzer:** Select any page and run an AI evaluation checking how clearly an LLM can extract: *What Envint does, who it's for, key facts, and why Envint is authoritative*—returning concrete, copy-pasteable improvements.

---

### Tab 5: Technical SEO, Indexing & Audit History
**What it audits & controls:**
- **Live `sitemap.xml` Validator:**
  - Fetches/builds the current sitemap and checks: zero `noIndex` URLs included, zero `DRAFT`/`ARCHIVED` URLs included, zero redirecting/404 URLs, zero duplicates, accurate `lastmod` timestamps, and trailing-slash consistency.
- **Media & Performance Hygiene:**
  - Scans `mediaAssets` for oversized files (>300 KB images, non-WebP/AVIF hero images), missing `width`/`height` (CLS risk), and missing `altText`.
  - Bulk AI Alt-Text Generator for `mediaAssets` directly from this tab.
- **IndexNow Instant Indexing:**
  - Configure/store IndexNow API key in `siteSettings` (`seo.indexnow_key`) and serve `/<key>.txt` dynamically from `apps/web`.
  - **1-Click "Ping Search Engines (IndexNow)"** for individual fixed URLs or all recently updated URLs (notifies Bing, ChatGPT Search, Yandex, Seznam, Naver instantly for free).
  - Optional toggle: **"Auto-ping IndexNow when fixes are saved."**
- **Audit History & Score Trends:**
  - Displays historical `auditRuns` snapshots (Overall, SEO, Links, AEO, GEO, Technical scores + issue counts over time) so the team can prove progress and spot regressions.
  - Export full audit report as CSV or JSON.
  - Optional scheduled weekly audit trigger (disabled by default to respect Neon free-tier compute limits, configurable via env/Netlify schedule).

---

## 4. Database Schema Plan (`packages/db/src/schema/index.ts`)

### A. New Tables

1. **`redirects`**
   - `id`: `uuid` PK
   - `sourcePath`: `varchar(500)` unique, not null (normalized lowercase, leading slash, no trailing slash for matching)
   - `destinationPath`: `varchar(1000)` not null (relative path or absolute `https://` URL; empty allowed only for `410`)
   - `statusCode`: `integer` not null default `301` (`301` | `302` | `410`)
   - `isActive`: `boolean` not null default `true`
   - `hitCount`: `integer` not null default `0`
   - `lastHitAt`: `timestamp` with timezone
   - `note`: `varchar(500)`
   - `createdByClerkId`: `varchar(255)`
   - `createdAt`, `updatedAt`: `timestamp` with timezone

2. **`not_found_logs`**
   - `id`: `uuid` PK
   - `path`: `varchar(500)` unique, not null (normalized path, query stripped)
   - `sampleReferrer`: `text`
   - `sampleUserAgent`: `varchar(300)`
   - `isBot`: `boolean` not null default `false`
   - `hitCount`: `integer` not null default `1`
   - `status`: `varchar(20)` not null default `'OPEN'` (`OPEN` | `RESOLVED` | `IGNORED`)
   - `resolvedRedirectId`: `uuid` FK → `redirects.id` (`onDelete: 'set null'`)
   - `firstSeenAt`, `lastSeenAt`: `timestamp` with timezone

3. **`audit_runs`**
   - `id`: `uuid` PK
   - `triggerType`: `varchar(30)` not null default `'manual'` (`manual` | `scheduled`)
   - `triggeredByClerkId`: `varchar(255)`
   - `status`: `varchar(20)` not null default `'COMPLETED'` (`RUNNING` | `COMPLETED` | `FAILED`)
   - `overallScore`: `integer` not null
   - `seoScore`: `integer` not null
   - `linksScore`: `integer` not null
   - `aeoScore`: `integer` not null
   - `geoScore`: `integer` not null
   - `technicalScore`: `integer` not null
   - `summaryJson`: `jsonb` not null (KPI counts across all categories)
   - `reportJson`: `jsonb` not null (full items + issues + link graph + media audit snapshot)
   - `durationMs`: `integer`
   - `createdAt`: `timestamp` with timezone

### B. New Columns on Existing Content Tables
Add to `pages`, `insights`, and `impactCaseStudies`:
- `aeoSummary`: `text` (nullable — 40–60 word direct-answer summary for AEO & `llms-full.txt`)
- `aeoFaqs`: `jsonb` default `[]` (typed as `Array<{ question: string; answer: string }>`)
- `schemaOverrides`: `jsonb` (nullable — optional per-page JSON-LD overrides/extensions)

*(Note: `seoTitle`, `seoDescription`, `canonicalUrl`, `ogImageUrl`, and `noIndex` already exist on `pages`, `insights`, and `impactCaseStudies`. Also add `noIndex` / `ogImageUrl` / `canonicalUrl` checks for `services` and `teamMembers` where columns already exist, and optionally add `noIndex` to `services` if needed.)*

### C. `site_settings` Keys (No New Table Needed)
- `seo.robots_config` (`valueJson`): per-bot allow/disallow rules + custom disallow paths
- `seo.llms_config` (`valueJson`): editable company overview, who Envint serves, service summaries, tools, global FAQs, and collection toggles
- `seo.organization_schema` (`valueJson`): editable `Organization` JSON-LD properties (`legalName`, `description`, `email`, `sameAs`, `logoUrl`, `contactPoint`)
- `seo.indexnow_key` (`value`): generated 32-char hex key + `autoPing` boolean in `valueJson`

### D. Migration Strategy
- Create additive SQL migration in `packages/db/drizzle/` and update `packages/db/src/schema/index.ts`.
- All new columns are nullable or have safe defaults so zero existing data or live routes break during rollout.

---

## 5. Public Website (`apps/web`) & Cache Wiring Plan

1. **Metadata Fidelity (`apps/web/src/lib/routes/public-page-adapter.tsx`)**
   - Respect `entity.ogImageUrl` first, falling back to `coverImageUrl || heroImage || avatarUrl || coverImage?.url`.
   - Respect `entity.canonicalUrl` if set (otherwise default to normalized `https://envintglobal.com/.../`).
   - Output `robots: { index: false, follow: true }` when `entity.noIndex === true`.
2. **Sitemap Filtering (`apps/web/src/app/sitemap.ts`)**
   - Exclude all `pages`, `insights`, and `impactCaseStudies` where `noIndex === true`.
   - Deduplicate URLs across `pages` and collection routes (`insights`, `impacts`, `members`, `archives`) so no URL ever appears twice in `sitemap.xml`.
   - Add cache tag `global:sitemap` so admin updates can revalidate it immediately.
3. **AEO & Schema Injection (`apps/web/src/components/content/ResolvedRouteRenderer.tsx` & `apps/web/src/components/seo/JsonLd.tsx`)**
   - Automatically append `faqSchema(entity.aeoFaqs)` whenever `aeoFaqs` has 1+ valid Q&A pairs.
   - Support merging safe `schemaOverrides` (e.g., `about`, `mentions`, `sameAs`, `howToSteps`).
   - Make `organizationSchema()` read optional overrides from `siteSettings` (`seo.organization_schema`), safely falling back to existing defaults.
   - Ensure `articleSchema()` includes `dateModified` and rich `author` (`Person` with `url` and `sameAs` when linked to a `teamMember`).
4. **Dynamic GEO & Crawler Endpoints**
   - `apps/web/src/app/llms.txt/route.ts` & `apps/web/src/app/llms-full.txt/route.ts`: Read `seo.llms_config` from `siteSettings` (cached with tag `global:llms`, falling back to existing static defaults if unset) and enrich each insight/case study line with `aeoSummary` when present.
   - `apps/web/src/app/robots.ts`: Read `seo.robots_config` from `siteSettings` (cached with tag `global:robots`, falling back to existing rules) while keeping the non-production `disallow: '/'` safety lock intact.
   - Add IndexNow verification endpoint `apps/web/src/app/[indexnowKey]/route.ts` (or middleware rewrite for `/<32-hex>.txt`) matching `seo.indexnow_key`.
5. **DB-Backed Redirects & 404 Logging (`apps/web/src/middleware.ts` & `apps/web/src/app/not-found.tsx`)**
   - **Neon-Safe Redirect Resolution:** Avoid querying Postgres on every page request. Serve an internal cached JSON map at `/api/internal/redirects` (cached via Next.js `unstable_cache` with tag `global:redirects` + 5-minute TTL + in-memory middleware cache) and look up normalized `pathname` in O(1) inside `middleware.ts`.
   - When a redirect matches: return `NextResponse.redirect(..., statusCode)` for `301`/`302` or a `410 Gone` response for `410`, and fire-and-forget increment `hitCount` (throttled/async so redirect latency stays near-zero).
   - **404 Logging:** On `apps/web/src/app/not-found.tsx` (or catch-all miss), fire-and-forget POST to `/api/telemetry/404` (ignoring obvious vulnerability scanner noise like `.php`, `.env`, `wp-admin`, `xmlrpc.php`) to upsert into `not_found_logs`.
6. **Revalidation Target Support (`apps/web/src/lib/revalidation/targets.ts`)**
   - Allow well-known SEO paths (`/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`) in `normalizeRevalidationRequest`, alongside `global:seo-config`, `global:llms`, `global:robots`, `global:redirects`, and `global:sitemap` tags.

---

## 6. Admin Backend (`apps/admin`) Modular Architecture

To keep the code maintainable instead of putting 3,000 lines in one file, structure the audit feature cleanly:

```text
apps/admin/src/
├── lib/audit/
│   ├── types.ts                  # Shared AuditReport, Issue, Score, LinkGraph, AEO/GEO types
│   ├── html-and-block-parser.ts  # Extract text, headings, word count, links, images/alt from HTML & JSONB trees
│   ├── link-checker.ts           # Unlimited batched internal + SSRF-safe external + media HTTP prober
│   ├── link-rewriter.ts          # Safe find-and-replace in contentHtml & normalized JSONB block trees
│   ├── seo-checks.ts             # Titles, descriptions, duplicates, canonicals, noIndex, headings, alt text
│   ├── aeo-checks.ts             # Direct answer, FAQ presence, question headings, JSON-LD validation
│   ├── geo-checks.ts             # E-E-A-T, freshness, citability, llms.txt health, AI bot telemetry queries
│   ├── technical-checks.ts       # Sitemap validation, media weight/dimensions, robots.txt verification
│   ├── scoring.ts                # Weighted Overall + 5 category scores
│   └── indexnow.ts               # IndexNow API submission helper
├── app/audit/
│   ├── page.tsx                  # Main tabbed shell + top KPI scorecards
│   ├── actions.ts                # Core audit runner, history loader, inline/bulk SEO fix actions
│   ├── link-actions.ts           # Link replace, 301 bypass, redirects CRUD, 404 log actions
│   ├── aeo-geo-actions.ts        # AEO FAQ/summary save, schema override, llms.txt & robots.txt save, IndexNow ping
│   └── components/
│       ├── AuditHeaderScores.tsx
│       ├── OnPageSeoTab.tsx
│       ├── QuickFixDrawer.tsx
│       ├── BulkAiFixModal.tsx
│       ├── LinksAndRedirectsTab.tsx
│       ├── RedirectManagerPanel.tsx
│       ├── NotFoundLogPanel.tsx
│       ├── AeoSchemaTab.tsx
│       ├── GeoAiVisibilityTab.tsx
│       ├── LlmsTxtEditor.tsx
│       ├── RobotsTxtEditor.tsx
│       └── TechnicalHistoryTab.tsx
└── app/api/ai/
    ├── seo/route.ts              # Existing validated SEO generator (reused for single & bulk fixes)
    ├── aeo/route.ts              # New: Generate grounded aeoSummary + aeoFaqs + citability critique
    └── alt-text/route.ts         # New: Generate accessible, SEO-friendly alt text from filename/context
```

---

## 7. Security, Data-Safety & Performance Safeguards

1. **RBAC Everywhere:** Every server action and API route calls `await requireRole(['super_admin', 'editor'])`; destructive/global settings (`robots.txt` rules, bulk URL find-and-replace, deleting redirects) require `super_admin` or explicit confirmation modal.
2. **SSRF Protection on External Link Prober:** Block private/loopback/link-local IP ranges (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `localhost`) and non-`http(s)` protocols before fetching any external URL.
3. **Safe Content Rewriting:** Before applying any single or bulk URL replacement in `pages`, write a `pageRevisions` snapshot with note `"Pre-audit link replacement"` so every automated edit is 100% reversible.
4. **Redirect Safety:** Enforce normalized paths, prevent self-redirects, detect redirect loops (`A → B → A`), warn on redirect chains, and forbid redirecting `/api/*`, `/_next/*`, or `/admin/*`.
5. **Neon Free-Tier Compute Efficiency:**
   - Load `/audit` instantly from the latest saved `audit_runs` row instead of running a full crawl on every page open (user clicks **"Re-run Audit"** to refresh).
   - Keep scheduled weekly audits opt-in (`AUDIT_CRON_ENABLED=true`) so Neon is never woken unnecessarily.
   - Cache DB redirects and `siteSettings` in `apps/web` with tag-based revalidation.
6. **Prune Old Audit Snapshots:** Retain the latest 30 `audit_runs` rows (pruning older full `reportJson` payloads while keeping summary trend scores) to keep Postgres storage well within limits.

---

## 8. Phased Execution Roadmap & Acceptance Criteria

### Phase 1: In-Place On-Page SEO & Link Fixer *(Highest Immediate Impact)*
- [x] Fix `apps/web/src/lib/routes/public-page-adapter.tsx` (`noIndex`, `canonicalUrl`, `ogImageUrl`) and `apps/web/src/app/sitemap.ts` (exclude `noIndex`, deduplicate routes).
- [x] Update `apps/web/src/lib/revalidation/targets.ts` to support well-known SEO paths and `global:seo-*` tags.
- [x] Modularize audit engine under `apps/admin/src/lib/audit/` and expand checks to cover: duplicates, H1/heading hierarchy, thin content, missing alt text, services & team members, unlimited internal link verification, external link probing (SSRF-safe), broken media/PDF checks, and orphan page detection.
- [x] Build **Inline Quick-Fix Drawer** (SEO title, description, canonical, OG image, `noIndex`, categories, alt text + live SERP preview + instant Save & Revalidate).
- [x] Add **1-Click AI Fix** & **Bulk AI Fix** modal powered by `/api/ai/seo`.
- [x] Build **Link Rewriter** (`contentHtml` + JSONB block trees with revision snapshots): **1-Click Update Broken Link**, **Site-Wide Find & Replace URL**, and **1-Click Bypass 301 Redirects**.
- **Done when:** Every on-page SEO issue and broken/redirected link on the site can be fixed and revalidated directly from `/audit` without opening Visual Studio.

### Phase 2: DB-Backed Redirect Manager & Live 404 Catcher
- [x] Add `redirects` and `not_found_logs` tables to `packages/db/src/schema/index.ts` and run Drizzle migration.
- [x] Add cached `/api/internal/redirects` + middleware lookup in `apps/web/src/middleware.ts` + 404 telemetry endpoint and `not-found.tsx` logger.
- [x] Build **Redirect Manager** panel inside `/audit` (CRUD, loop/chain validator, hit counter, 1-click import from `apps/web/public/_redirects`).
- [x] Build **404 Hit Log** panel with 1-click **"Create 301 Redirect"**, **"Mark 410 Gone"**, and **"Ignore"** actions.
- **Done when:** Adding a redirect in `/audit` immediately redirects live traffic on `envintglobal.com` without a code deploy, and live 404s appear in `/audit` ready for 1-click resolution.

### Phase 3: AEO & GEO Studio
- [x] Add `aeoSummary`, `aeoFaqs`, and `schemaOverrides` columns to `pages`, `insights`, and `impactCaseStudies` and run migration.
- [x] Wire `ResolvedRouteRenderer.tsx` & `JsonLd.tsx` to automatically render `FAQPage` JSON-LD, rich `Person` author schema, `schemaOverrides`, and `siteSettings`-driven `Organization` schema.
- [x] Wire `llms.txt/route.ts`, `llms-full.txt/route.ts`, and `robots.ts` to read editable `siteSettings` (`seo.llms_config`, `seo.robots_config`) with safe fallbacks and tag-based revalidation.
- [x] Add `/api/ai/aeo/route.ts` for grounded `aeoSummary`, `aeoFaqs`, and GEO citability analysis.
- [x] Build **AEO & Schema Studio** tab (direct-answer & structure checks, inline FAQ/Summary editor + AI generator, live JSON-LD viewer & validator).
- [x] Build **GEO & AI Visibility** tab (`llms.txt` / `llms-full.txt` editor, `robots.txt` AI crawler manager, E-E-A-T fixer, live AI bot crawl & AI referral diagnostics from `pageviews`, AI citability tester).
- **Done when:** Editors can manage FAQs, JSON-LD, `llms.txt`, `llms-full.txt`, `robots.txt`, and author E-E-A-T directly from `/audit` and see live AI bot crawl coverage side-by-side.

### Phase 4: Technical SEO, IndexNow & Audit History
- [x] Add `audit_runs` table and persist full audit snapshots (load latest run instantly on `/audit` open + retain trend history).
- [x] Build **Technical & History** tab: live `sitemap.xml` validator, media weight/dimension/alt-text hygiene + bulk AI alt-text generator (`/api/ai/alt-text`), score trend chart, and CSV/JSON report export.
- [x] Implement **IndexNow** (`seo.indexnow_key`, verification endpoint in `apps/web`, 1-click ping button, optional auto-ping on save).
- [x] Add optional scheduled weekly audit route (gated by `AUDIT_CRON_ENABLED`) and update `apps/admin/src/lib/whats-new.ts` to announce the upgraded Command Center.
- **Done when:** `/audit` opens instantly from persisted history, tracks score trends over time, validates sitemap/media hygiene, and notifies search engines immediately via IndexNow.

### Phase 5 (Optional Future Enhancement): Free First-Party Search Console Integration
- [ ] Connect **Google Search Console API** & **Bing Webmaster API** (free official APIs) via OAuth/Service Account to display real search impressions, clicks, CTR, average position, and indexing status right next to each URL in `/audit`—completing the remaining off-site visibility without any paid third-party SEO subscriptions.
