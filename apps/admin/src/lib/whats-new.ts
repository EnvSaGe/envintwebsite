/**
 * Single source of truth for Envint CMS "What's New" feature highlights.
 *
 * To announce future updates:
 *   1. Bump `WHATS_NEW_RELEASE.id` (e.g. '2027-01-update') and `expiresAt`.
 *   2. Update `WHATS_NEW_ITEMS` with plain-English highlights and target routes.
 *
 * State is persisted per-browser in localStorage so badges automatically clear
 * when a team member visits a feature or clicks "Mark all as seen" — zero DB bloat.
 */

export type WhatsNewIconKey = 'sparkles' | 'bar-chart' | 'shield' | 'inbox' | 'wand' | 'copy';

export interface WhatsNewItem {
  id: string;
  title: string;
  category: string;
  badge: 'NEW' | 'AI' | 'IMPROVED';
  summary: string;
  href: string;
  /** Sidebar nav hrefs that should display an auto-clearing NEW badge until visited. */
  navHrefs: string[];
  ctaLabel: string;
  icon: WhatsNewIconKey;
}

export const WHATS_NEW_RELEASE = {
  id: '2026-12-11-command-center',
  label: 'December 11, 2026 Update',
  headline: 'New Upgrades in Envint CMS',
  subtitle: 'Full SEO/AEO/GEO Command Center, Google & Bing Search Console integration, and cleaner collapsible briefings.',
  /** Sidebar badges and Dashboard banner retire automatically after this date. */
  expiresAt: '2027-01-31T23:59:59Z',
} as const;

export const WHATS_NEW_ITEMS: WhatsNewItem[] = [
  {
    id: 'ai-executive-briefing',
    title: 'AI Executive Briefing & PDF Reports',
    category: 'Analytics',
    badge: 'AI',
    summary:
      'Generate a leadership-ready performance briefing saved for your whole team, export a branded PDF report, and enjoy compact auto-collapse summaries when revisiting.',
    href: '/analytics',
    navHrefs: ['/analytics'],
    ctaLabel: 'Open Analytics & AI',
    icon: 'sparkles',
  },
  {
    id: 'analytics-funnel-live',
    title: 'Lead Conversion Funnel, Live Feed & Page Drill-Down',
    category: 'Analytics',
    badge: 'NEW',
    summary:
      'See the 4-stage visitor-to-lead journey, watch live 30-minute traffic activity, and click any page for a full drill-down.',
    href: '/analytics',
    navHrefs: ['/analytics'],
    ctaLabel: 'Explore Analytics',
    icon: 'bar-chart',
  },
  {
    id: 'seo-link-audit',
    title: 'Self-Hosted SEO, Links, AEO & GEO Command Center',
    category: 'Site Health & AI Visibility',
    badge: 'NEW',
    summary:
      'Fix SEO metadata, alt text, broken links, 301 redirects, 404 logs, AEO FAQs/JSON-LD, llms.txt, robots.txt, IndexNow, plus live Google Search Console & Bing Webmaster metrics inside /audit.',
    href: '/audit',
    navHrefs: ['/audit'],
    ctaLabel: 'Open SEO, AEO & GEO Command Center',
    icon: 'shield',
  },
  {
    id: 'search-console-bing-keys',
    title: 'Google Search Console & Bing Webmaster API Keys',
    category: 'Settings & Integrations',
    badge: 'NEW',
    summary:
      'Super Admins can securely add, test, or remove encrypted Google Search Console & Bing Webmaster API credentials in Settings to stream live clicks & rankings into /audit with zero DB bloat.',
    href: '/settings',
    navHrefs: ['/settings'],
    ctaLabel: 'Manage API Keys',
    icon: 'shield',
  },
  {
    id: 'leads-pipeline-ai',
    title: 'Leads Pipeline, Team Notes & AI Draft Replies',
    category: 'Leads CRM',
    badge: 'AI',
    summary:
      'Track inquiries across pipeline stages, assign owners, record internal notes, and draft instant AI triage summaries & email replies.',
    href: '/leads',
    navHrefs: ['/leads'],
    ctaLabel: 'Open Leads Inbox',
    icon: 'inbox',
  },
  {
    id: 'visual-studio-ai-upgrades',
    title: 'Visual Studio AI Writing, Verified SEO & Editor Fixes',
    category: 'Visual Studio',
    badge: 'AI',
    summary:
      'Generate 6-point verified SEO metadata, rewrite paragraphs into executive copy or bullets, and enjoy instant selection & rock-solid formatting.',
    href: '/pages',
    navHrefs: ['/pages'],
    ctaLabel: 'Open Pages & Layouts',
    icon: 'wand',
  },
  {
    id: 'content-duplicate-tagging',
    title: 'Quick Duplicate, Auto-Tagging & Internal Links',
    category: 'Content Workflow',
    badge: 'NEW',
    summary:
      'Clone existing Insights or Case Studies in one click and get AI-suggested SEO tags and internal links while editing.',
    href: '/insights',
    navHrefs: ['/insights', '/case-studies'],
    ctaLabel: 'Open Insights',
    icon: 'copy',
  },
];

const SEEN_STORAGE_KEY = `envint_whats_new_seen_${WHATS_NEW_RELEASE.id}`;
const BANNER_DISMISSED_KEY = `envint_whats_new_banner_dismissed_${WHATS_NEW_RELEASE.id}`;

export const WHATS_NEW_CHANGE_EVENT = 'envint:whats-new-change';
export const WHATS_NEW_OPEN_EVENT = 'envint:open-whats-new';

export function isReleaseBadgeActive(): boolean {
  const expiry = Date.parse(WHATS_NEW_RELEASE.expiresAt);
  if (Number.isNaN(expiry)) return true;
  return Date.now() <= expiry;
}

function notifyWhatsNewChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WHATS_NEW_CHANGE_EVENT));
  }
}

export function triggerOpenWhatsNewModal() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WHATS_NEW_OPEN_EVENT));
  }
}

export function getSeenWhatsNewIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenIds(ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* ignore quota/private-mode storage errors */
  }
  notifyWhatsNewChange();
}

export function markWhatsNewSeen(itemId: string) {
  const seen = getSeenWhatsNewIds();
  if (seen.has(itemId)) return;
  seen.add(itemId);
  saveSeenIds(seen);
}

export function markWhatsNewRouteSeen(pathname?: string) {
  if (!pathname || pathname === '/') return;
  const matching = WHATS_NEW_ITEMS.filter((item) => item.navHrefs.includes(pathname));
  if (matching.length === 0) return;
  const seen = getSeenWhatsNewIds();
  let changed = false;
  for (const item of matching) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      changed = true;
    }
  }
  if (changed) saveSeenIds(seen);
}

export function markAllWhatsNewSeen() {
  const all = new Set(WHATS_NEW_ITEMS.map((i) => i.id));
  saveSeenIds(all);
}

export function isWhatsNewBannerDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissWhatsNewBanner() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BANNER_DISMISSED_KEY, '1');
  } catch {
    /* ignore */
  }
  notifyWhatsNewChange();
}

export function hasUnseenForNav(navHref: string, seenIds: Set<string>): boolean {
  if (!isReleaseBadgeActive()) return false;
  return WHATS_NEW_ITEMS.some((item) => item.navHrefs.includes(navHref) && !seenIds.has(item.id));
}

export function getUnseenCount(seenIds: Set<string>): number {
  if (!isReleaseBadgeActive()) return 0;
  return WHATS_NEW_ITEMS.filter((item) => !seenIds.has(item.id)).length;
}
