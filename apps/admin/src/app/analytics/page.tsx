'use client';

/**
 * ============================================================================
 * PRIVACY-FIRST ANALYTICS DASHBOARD (`/analytics`)
 * ============================================================================
 * 
 * PURPOSE:
 * Displays site-wide visitor traffic, page views, referrers, device breakdowns,
 * and geographical visitor analytics.
 * 
 * PRIVACY & COMPLIANCE:
 * Compliant with GDPR and India's DPDP Act. Unique visitors are counted via
 * a daily-rotating SHA-256 hash of (IP + User-Agent). Zero tracking cookies
 * and zero invasive fingerprinting.
 * 
 * KEY METRICS & SECTIONS:
 * 1. Summary Cards: Total page views, unique visitors, active time window (7d, 30d, 90d).
 * 2. Daily Trend Chart: Interactive SVG area chart of page views and visitors over time.
 * 3. Top Pages: Most visited URLs with real-time views and unique visitor ratios.
 * 4. Visitor Countries: Full country name resolution via native `Intl.DisplayNames`,
 *    ISO country code badges, traffic percentage share, and hover tooltips.
 * 5. Traffic Sources & AI Bot Crawls: Referrers (Google, LinkedIn, Perplexity, ChatGPT).
 * 6. Device Breakdown: Desktop vs Mobile vs Tablet percentages.
 * ============================================================================
 */

import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from '@/components/Sidebar';
import {
  BarChart2, Globe, Users, Eye, TrendingUp, TrendingDown, Bot, Zap, ArrowUpRight,
  Monitor, Smartphone, Tablet, RefreshCw, Activity, MessageSquare,
  Search, ExternalLink, ChevronDown, ChevronUp, AlertCircle, Sparkles, Calendar,
  Download, Copy, Check, Lightbulb, ShieldAlert, Printer, Target, Inbox, ChevronRight, Clock, CheckCircle2
} from 'lucide-react';
import Link from 'next/link';
import { DailyTrendChart } from './DailyTrendChart';
import { PageDrilldownModal } from './PageDrilldownModal';
import { LiveActivityPanel } from './LiveActivityPanel';
import { openExecutivePdfReport } from './pdf-export';

// ── Types ──────────────────────────────────────────────────────────────────────

interface AnalyticsSummary {
  totalViews: number;
  uniqueVisitors: number;
  days: number;
  startDate?: string;
  endDate?: string;
}

interface TopPage {
  path: string;
  page_title: string | null;
  views: string;
  unique_visitors: string;
}

interface TopCountry {
  country: string;
  visitors: string;
  views: string;
}

interface ReferrerSource {
  referrer_source: string;
  visitors: string;
  sessions: string;
}

interface DeviceBreakdown {
  device_type: string;
  visitors: string;
}

interface AIReferral {
  referrer_source: string;
  sessions: string;
  unique_visitors: string;
  top_pages: string[];
}

interface AIBotCrawl {
  bot_agent: string;
  crawl_hits: string;
  pages_crawled: string;
  last_seen: string;
}

interface DailyTrend {
  date: string;
  unique_visitors: string;
  page_views: string;
}

interface AnalyticsComparison {
  previousViews: number;
  previousVisitors: number;
  previousAISessions: number;
  previousBotCrawls: number;
  viewsDeltaPct: number | null;
  visitorsDeltaPct: number | null;
  aiSessionsDeltaPct: number | null;
  botCrawlsDeltaPct: number | null;
  previousStartDate: string;
  previousEndDate: string;
}

interface AnalyticsFunnel {
  totalVisitors: number;
  contentVisitors: number;
  connectVisitors: number;
  connectViews: number;
  totalLeads: number;
  contactLeads: number;
  newsletterLeads: number;
  eventLeads: number;
  previousLeads: number;
  leadsDeltaPct: number | null;
  visitorToConnectRate: number;
  connectToLeadRate: number;
  overallConversionRate: number;
  leadCategories: Array<{ label: string; count: number }>;
  convertingPages: Array<{ path: string; page_title: string | null; visitors: number; views: number }>;
  convertingChannels: Array<{ referrer_source: string; visitors: number }>;
}

interface AnalyticsData {
  summary: AnalyticsSummary;
  comparison?: AnalyticsComparison;
  topPages: TopPage[];
  topCountries: TopCountry[];
  referrerSources: ReferrerSource[];
  deviceBreakdown: DeviceBreakdown[];
  aiReferrals: AIReferral[];
  aiBotCrawls: AIBotCrawl[];
  dailyTrend: DailyTrend[];
  funnel?: AnalyticsFunnel;
}

interface AiBriefingPayload {
  rangeKey?: string;
  rangeLabel?: string;
  startDate?: string | null;
  endDate?: string | null;
  isExactRangeMatch?: boolean;
  briefing: {
    headline: string;
    executiveSummary?: string;
    highlights: string[];
    leadAndConversion?: string[];
    opportunities: string[];
    watchouts: string[];
    priorityActions?: Array<{
      owner: string;
      action: string;
      impact: 'High' | 'Medium';
    }>;
  };
  meta: {
    provider: 'openrouter' | 'gemini';
    model: string;
    keySlot: number | null;
    fallbackUsed: boolean;
    latencyMs: number;
    generatedAt: string;
    generatedBy?: string;
  };
}

// ── Constants ──────────────────────────────────────────────────────────────────

const AI_SOURCE_META: Record<string, { label: string; color: string; emoji: string }> = {
  chatgpt: { label: 'ChatGPT', color: '#10a37f', emoji: '🤖' },
  perplexity: { label: 'Perplexity', color: '#7c3aed', emoji: '🔍' },
  grok: { label: 'Grok (xAI)', color: '#1d9bf0', emoji: '⚡' },
  claude: { label: 'Claude (Anthropic)', color: '#cf6a37', emoji: '🧠' },
  gemini: { label: 'Gemini', color: '#4285f4', emoji: '✨' },
  copilot: { label: 'Microsoft Copilot', color: '#0078d4', emoji: '🧩' },
};

const REFERRER_META: Record<string, { label: string; color: string }> = {
  direct: { label: 'Direct / None', color: '#0f172a' },
  google: { label: 'Google Search', color: '#4285f4' },
  linkedin: { label: 'LinkedIn', color: '#0a66c2' },
  chatgpt: { label: 'ChatGPT', color: '#10a37f' },
  perplexity: { label: 'Perplexity AI', color: '#7c3aed' },
  grok: { label: 'Grok / xAI', color: '#1d9bf0' },
  claude: { label: 'Claude', color: '#cf6a37' },
  gemini: { label: 'Google Gemini', color: '#4285f4' },
  copilot: { label: 'Copilot', color: '#0078d4' },
  social: { label: 'Social Media', color: '#e1306c' },
  twitter: { label: 'Twitter / X', color: '#000000' },
  newsletter: { label: 'Email / Newsletter', color: '#059669' },
  other: { label: 'Other / Unknown', color: '#94a3b8' },
};

const regionNames = typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
  ? new Intl.DisplayNames(['en'], { type: 'region' })
  : null;

function getCountryName(code: string): string {
  if (!code || typeof code !== 'string') return 'Unknown';
  const clean = code.trim().toUpperCase();
  if (clean === 'UNKNOWN' || clean === 'XX' || clean === 'ZZ') return 'Unknown Location';
  try {
    return regionNames?.of(clean) || clean;
  } catch {
    return clean;
  }
}

// ── Utility ────────────────────────────────────────────────────────────────────

function fmtNumber(n: number | string): string {
  const num = typeof n === 'string' ? parseInt(n, 10) : n;
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(1) + 'K';
  return String(num || 0);
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ── Sparkline SVG (tiny inline chart) ─────────────────────────────────────────

function Sparkline({ data, color = '#3079bd' }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const W = 120; const H = 36;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * W;
    const y = H - (v / max) * H;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none">
      <polyline
        points={pts}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <polyline
        points={`0,${H} ${pts} ${W},${H}`}
        stroke="none"
        fill={color}
        fillOpacity={0.12}
      />
    </svg>
  );
}

// ── Mini bar inside table rows ─────────────────────────────────────────────────

function MiniBar({ value, max, color = '#3079bd' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div style={{ width: '100%', height: '6px', borderRadius: '3px', backgroundColor: '#f1f5f9' }}>
      <div style={{ width: `${pct}%`, height: '100%', borderRadius: '3px', backgroundColor: color, transition: 'width 0.6s ease' }} />
    </div>
  );
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function DeltaBadge({
  deltaPct,
  current,
  previous,
  prevRangeLabel,
}: {
  deltaPct: number | null | undefined;
  current: number;
  previous: number | undefined;
  prevRangeLabel?: string;
}) {
  if (previous === undefined) return null;

  let text = '0%';
  let bg = '#f1f5f9';
  let fg = '#64748b';
  let trend: 'up' | 'down' | 'flat' = 'flat';

  if (deltaPct == null) {
    if (current > 0) {
      text = 'New';
      bg = '#ecfdf5';
      fg = '#059669';
      trend = 'up';
    }
  } else if (deltaPct > 0) {
    text = `+${deltaPct}%`;
    bg = '#ecfdf5';
    fg = '#059669';
    trend = 'up';
  } else if (deltaPct < 0) {
    text = `${deltaPct}%`;
    bg = '#fef2f2';
    fg = '#dc2626';
    trend = 'down';
  }

  return (
    <span
      title={`Previous period${prevRangeLabel ? ` (${prevRangeLabel})` : ''}: ${previous.toLocaleString()}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        padding: '2px 7px',
        borderRadius: '9999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        backgroundColor: bg,
        color: fg,
        whiteSpace: 'nowrap',
      }}
    >
      {trend === 'up' && <TrendingUp size={11} />}
      {trend === 'down' && <TrendingDown size={11} />}
      <span>{text}</span>
    </span>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtShortRangeDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AnalyticsPage() {
  const todayIso = toLocalIsoDate(new Date());
  const defaultStartIso = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toLocalIsoDate(d);
  })();

  const [rangeMode, setRangeMode] = useState<'preset' | 'custom'>('preset');
  const [days, setDays] = useState(30);
  const [draftStartDate, setDraftStartDate] = useState(defaultStartIso);
  const [draftEndDate, setDraftEndDate] = useState(todayIso);
  const [appliedRange, setAppliedRange] = useState<{ startDate: string; endDate: string }>({
    startDate: defaultStartIso,
    endDate: todayIso,
  });
  const [dateError, setDateError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [activeTab, setActiveTab] = useState<'overview' | 'funnel' | 'live' | 'ai' | 'pages' | 'audience'>('overview');
  const [drilldownPage, setDrilldownPage] = useState<{ path: string; pageTitle?: string | null } | null>(null);
  const [aiBriefing, setAiBriefing] = useState<AiBriefingPayload | null>(null);
  const [aiQuota, setAiQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedBriefing, setCopiedBriefing] = useState(false);
  // Default collapsed on page load / revisit; auto-expands only right after freshly generating
  const [briefingExpanded, setBriefingExpanded] = useState(false);

  const activeRangeKey =
    rangeMode === 'custom'
      ? `custom:${appliedRange.startDate}:${appliedRange.endDate}`
      : `preset:${days}`;

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAiError(null);
    try {
      const query =
        rangeMode === 'custom'
          ? `startDate=${encodeURIComponent(appliedRange.startDate)}&endDate=${encodeURIComponent(appliedRange.endDate)}`
          : `days=${days}`;
      const res = await fetch(`/api/analytics?${query}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const json = await res.json() as AnalyticsData;
      setData(json);
      setLastRefreshed(new Date());
    } catch (e: any) {
      setError(e?.message || 'Failed to load analytics data. Make sure the database migration has been applied.');
    } finally {
      setLoading(false);
    }
  }, [rangeMode, days, appliedRange.startDate, appliedRange.endDate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Automatically restore persisted AI Executive Briefing from DB so navigating away & returning keeps it intact
  useEffect(() => {
    let cancelled = false;
    const loadSavedBriefing = async () => {
      try {
        const res = await fetch(`/api/analytics/ai-summary?rangeKey=${encodeURIComponent(activeRangeKey)}`);
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled) {
          if (json?.quota) setAiQuota(json.quota);
          if (json?.saved) {
            setAiBriefing({
              ...(json.saved as AiBriefingPayload),
              isExactRangeMatch: Boolean(json.isExactRangeMatch),
            });
          }
        }
      } catch {
        /* ignore cache restore errors */
      }
    };
    loadSavedBriefing();
    return () => {
      cancelled = true;
    };
  }, [activeRangeKey]);

  const handleApplyCustomRange = () => {
    if (!draftStartDate || !draftEndDate) {
      setDateError('Please select both start and end dates.');
      return;
    }
    if (draftStartDate > draftEndDate) {
      setDateError('Start date must be on or before end date.');
      return;
    }
    const startMs = new Date(`${draftStartDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${draftEndDate}T00:00:00Z`).getTime();
    const spanDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
    if (spanDays > 366) {
      setDateError('Custom date range cannot exceed 366 days.');
      return;
    }
    setDateError(null);
    setAppliedRange({ startDate: draftStartDate, endDate: draftEndDate });
  };

  const activeRangeLabel =
    rangeMode === 'custom'
      ? `${fmtShortRangeDate(appliedRange.startDate)} – ${fmtShortRangeDate(appliedRange.endDate)}`
      : days === 365
        ? 'Last 12 Months'
        : `Last ${days} Days`;

  const effectiveDays = data?.summary?.days ?? days;

  // Derived totals for the overview stat cards
  const totalAISessions = data?.aiReferrals?.reduce((s, r) => s + parseInt(r.sessions, 10), 0) ?? 0;
  const totalBotCrawls = data?.aiBotCrawls?.reduce((s, r) => s + parseInt(r.crawl_hits, 10), 0) ?? 0;
  const sparklineData = data?.dailyTrend?.map(d => parseInt(d.unique_visitors, 10)) ?? [];
  const maxDailyVisitors = Math.max(...sparklineData, 1);

  const prevRangeLabel = data?.comparison
    ? `${fmtShortRangeDate(data.comparison.previousStartDate)} – ${fmtShortRangeDate(data.comparison.previousEndDate)}`
    : undefined;

  const handleGenerateBriefing = async () => {
    if (!data) return;
    setConfirmRegenerate(false);
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/analytics/ai-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rangeKey: activeRangeKey,
          rangeLabel: activeRangeLabel,
          summary: data.summary,
          comparison: data.comparison,
          funnel: data.funnel,
          topPages: data.topPages,
          topCountries: data.topCountries,
          referrerSources: data.referrerSources,
          deviceBreakdown: data.deviceBreakdown,
          aiReferrals: data.aiReferrals,
          aiBotCrawls: data.aiBotCrawls,
          dailyTrend: data.dailyTrend,
        }),
      });
      const json = await res.json();
      if (json?.quota) setAiQuota(json.quota);
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setAiBriefing({
        ...(json as AiBriefingPayload),
        isExactRangeMatch: true,
      });
      setBriefingExpanded(true);
    } catch (e: any) {
      setAiError(e?.message || 'Could not generate AI briefing. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRequestBriefing = () => {
    if (!data || aiLoading) return;
    if (aiQuota && aiQuota.remaining <= 0) {
      setAiError(`Daily limit reached (${aiQuota.limit}/${aiQuota.limit} briefings used today). Resets at midnight IST.`);
      return;
    }
    if (aiBriefing) {
      setConfirmRegenerate(true);
      return;
    }
    void handleGenerateBriefing();
  };

  const formatGeneratedAt = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleCopyBriefing = async () => {
    if (!aiBriefing) return;
    const { headline, executiveSummary, highlights, leadAndConversion, opportunities, watchouts, priorityActions } = aiBriefing.briefing;
    const timeframeText =
      aiBriefing.startDate && aiBriefing.endDate
        ? `${aiBriefing.rangeLabel || activeRangeLabel} (${fmtShortRangeDate(aiBriefing.startDate)} – ${fmtShortRangeDate(aiBriefing.endDate)})`
        : aiBriefing.rangeLabel || activeRangeLabel;
    const text = [
      `Envint Executive Analytics Briefing — ${timeframeText}`,
      `Generated: ${formatGeneratedAt(aiBriefing.meta.generatedAt)}`,
      '',
      headline,
      ...(executiveSummary ? [executiveSummary] : []),
      '',
      'Key Performance Highlights:',
      ...highlights.map((h) => `- ${h}`),
      ...(leadAndConversion?.length ? ['', 'Lead Funnel & Conversions:', ...leadAndConversion.map((l) => `- ${l}`)] : []),
      '',
      'Actionable Growth Opportunities:',
      ...opportunities.map((o) => `- ${o}`),
      ...(watchouts.length ? ['', 'Watchouts:', ...watchouts.map((w) => `- ${w}`)] : []),
      ...(priorityActions?.length
        ? ['', 'Priority Next Actions:', ...priorityActions.map((a) => `- [${a.owner} · ${a.impact}] ${a.action}`)]
        : []),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBriefing(true);
      setTimeout(() => setCopiedBriefing(false), 2000);
    } catch {
      /* ignore clipboard error */
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const rows: Array<Array<unknown>> = [
      ['Envint Analytics Report', activeRangeLabel],
      ['Start Date', data.summary.startDate || '', 'End Date', data.summary.endDate || ''],
      [],
      ['SUMMARY METRIC', 'CURRENT PERIOD', 'PREVIOUS PERIOD', 'CHANGE (%)'],
      ['Unique Visitors', data.summary.uniqueVisitors, data.comparison?.previousVisitors ?? '', data.comparison?.visitorsDeltaPct ?? ''],
      ['Total Page Views', data.summary.totalViews, data.comparison?.previousViews ?? '', data.comparison?.viewsDeltaPct ?? ''],
      ['AI Search Visitors', totalAISessions, data.comparison?.previousAISessions ?? '', data.comparison?.aiSessionsDeltaPct ?? ''],
      ['AI Bot Crawls', totalBotCrawls, data.comparison?.previousBotCrawls ?? '', data.comparison?.botCrawlsDeltaPct ?? ''],
      [],
      ['DAILY TREND'],
      ['Date', 'Unique Visitors', 'Page Views'],
      ...data.dailyTrend.map((d) => [d.date, d.unique_visitors, d.page_views]),
      [],
      ['TOP PAGES'],
      ['Path', 'Title', 'Views', 'Unique Visitors'],
      ...data.topPages.map((p) => [p.path, p.page_title || '', p.views, p.unique_visitors]),
      [],
      ['TRAFFIC SOURCES'],
      ['Source', 'Visitors', 'Sessions'],
      ...data.referrerSources.map((r) => [REFERRER_META[r.referrer_source]?.label || r.referrer_source, r.visitors, r.sessions]),
      [],
      ['TOP COUNTRIES'],
      ['Country Code', 'Country Name', 'Visitors', 'Views'],
      ...data.topCountries.map((c) => [c.country, getCountryName(c.country), c.visitors, c.views]),
      [],
      ['AI SEARCH REFERRALS'],
      ['AI Engine', 'Sessions', 'Unique Visitors', 'Top Cited Pages'],
      ...data.aiReferrals.map((a) => [AI_SOURCE_META[a.referrer_source]?.label || a.referrer_source, a.sessions, a.unique_visitors, (a.top_pages || []).join(' | ')]),
      [],
      ['AI BOT CRAWLS'],
      ['Bot Agent', 'Crawl Hits', 'Pages Crawled', 'Last Seen'],
      ...data.aiBotCrawls.map((b) => [b.bot_agent, b.crawl_hits, b.pages_crawled, b.last_seen]),
    ];

    const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slugStart = data.summary.startDate || 'start';
    const slugEnd = data.summary.endDate || 'end';
    a.href = url;
    a.download = `envint-analytics-${slugStart}-to-${slugEnd}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!data) return;
    openExecutivePdfReport({
      rangeLabel: activeRangeLabel,
      startDate: data.summary.startDate,
      endDate: data.summary.endDate,
      summary: {
        uniqueVisitors: data.summary.uniqueVisitors,
        totalViews: data.summary.totalViews,
        totalAISessions,
        totalBotCrawls,
      },
      comparison: data.comparison,
      funnel: data.funnel,
      aiBriefing: aiBriefing?.briefing || null,
      topPages: data.topPages,
      referrerSources: data.referrerSources.map((r) => ({
        label: REFERRER_META[r.referrer_source]?.label || r.referrer_source,
        visitors: r.visitors,
        sessions: r.sessions,
      })),
      topCountries: data.topCountries.map((c) => ({
        code: (c.country || '??').toUpperCase(),
        name: getCountryName(c.country),
        visitors: c.visitors,
        views: c.views,
      })),
      aiReferrals: data.aiReferrals.map((a) => ({
        label: AI_SOURCE_META[a.referrer_source]?.label || a.referrer_source,
        sessions: a.sessions,
        unique_visitors: a.unique_visitors,
        top_pages: a.top_pages || [],
      })),
    });
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/analytics" />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 36px', overflowX: 'hidden' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BarChart2 size={28} color="#3079bd" />
              Analytics & AI Visibility
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.9rem', marginTop: '4px' }}>
              First-party traffic insights · AI referrals · Bot crawl activity · Zero cookies
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {/* Range preset / custom selector */}
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <select
                  value={rangeMode === 'custom' ? 'custom' : String(days)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setRangeMode('custom');
                      setDateError(null);
                    } else {
                      setRangeMode('preset');
                      setDateError(null);
                      setDays(Number(val));
                    }
                  }}
                  style={{
                    appearance: 'none',
                    padding: '8px 36px 8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#fff',
                    color: '#0f172a',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <option value="7">Last 7 days</option>
                  <option value="14">Last 14 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="365">Last 12 months</option>
                  <option value="custom">Custom range…</option>
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: '10px', color: '#64748b', pointerEvents: 'none' }} />
              </div>

              {/* Export CSV button */}
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={loading || !data}
                title="Download CSV report for the selected date range"
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 14px', borderRadius: '8px',
                  border: '1px solid #e2e8f0', backgroundColor: '#fff',
                  color: '#0f172a', fontWeight: 600, fontSize: '0.85rem',
                  cursor: loading || !data ? 'not-allowed' : 'pointer',
                  opacity: loading || !data ? 0.6 : 1,
                }}
              >
                <Download size={14} color="#3079bd" />
                CSV
              </button>

              {/* Export PDF Executive Report button */}
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={loading || !data}
                title="Open formatted Executive Report to Print or Save as PDF"
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 14px', borderRadius: '8px',
                  border: '1px solid #cbd5e1', backgroundColor: '#004E35',
                  color: '#ffffff', fontWeight: 600, fontSize: '0.85rem',
                  cursor: loading || !data ? 'not-allowed' : 'pointer',
                  opacity: loading || !data ? 0.6 : 1,
                }}
              >
                <Printer size={14} color="#34d399" />
                PDF Report
              </button>

              {/* Refresh button */}
              <button
                onClick={fetchData}
                disabled={loading}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 14px', borderRadius: '8px',
                  border: '1px solid #e2e8f0', backgroundColor: '#fff',
                  color: '#475569', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer',
                }}
              >
                <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
                Refresh
              </button>
            </div>

            {/* Custom Date Range Picker */}
            {rangeMode === 'custom' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                }}
              >
                <Calendar size={14} color="#3079bd" />
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 600, color: '#475569' }}>
                  <span>From</span>
                  <input
                    type="date"
                    value={draftStartDate}
                    max={draftEndDate || todayIso}
                    onChange={(e) => {
                      setDraftStartDate(e.target.value);
                      setDateError(null);
                    }}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.8rem',
                      color: '#0f172a',
                      backgroundColor: '#f8fafc',
                    }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 600, color: '#475569' }}>
                  <span>To</span>
                  <input
                    type="date"
                    value={draftEndDate}
                    min={draftStartDate}
                    max={todayIso}
                    onChange={(e) => {
                      setDraftEndDate(e.target.value);
                      setDateError(null);
                    }}
                    style={{
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.8rem',
                      color: '#0f172a',
                      backgroundColor: '#f8fafc',
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleApplyCustomRange}
                  disabled={loading}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: '#3079bd',
                    color: '#ffffff',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Apply
                </button>
              </div>
            )}

            {dateError && (
              <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600 }}>
                {dateError}
              </span>
            )}
          </div>
        </div>

        {/* Last refreshed */}
        <p style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: '24px', marginTop: '-16px' }}>
          Last refreshed: {lastRefreshed.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} •{' '}
          {rangeMode === 'custom'
            ? `Showing ${activeRangeLabel} (${effectiveDays} ${effectiveDays === 1 ? 'day' : 'days'})`
            : `Showing last ${days} days of data`}
        </p>

        {/* Error state */}
        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            padding: '16px 20px', borderRadius: '10px',
            backgroundColor: '#fef2f2', border: '1px solid #fee2e2',
            color: '#b91c1c', marginBottom: '28px', fontSize: '0.88rem',
          }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* ── Stat Cards ───────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px', marginBottom: '24px' }}>
          {[
            {
              label: 'Unique Visitors',
              value: data ? fmtNumber(data.summary.uniqueVisitors) : '—',
              currentNum: data?.summary.uniqueVisitors ?? 0,
              previousNum: data?.comparison?.previousVisitors,
              deltaPct: data?.comparison?.visitorsDeltaPct,
              icon: Users, color: '#3079bd',
              subtitle: `vs previous ${effectiveDays}d period`,
              sparkData: sparklineData,
            },
            {
              label: 'Total Page Views',
              value: data ? fmtNumber(data.summary.totalViews) : '—',
              currentNum: data?.summary.totalViews ?? 0,
              previousNum: data?.comparison?.previousViews,
              deltaPct: data?.comparison?.viewsDeltaPct,
              icon: Eye, color: '#45b653',
              subtitle: `Human visits (bots excluded)`,
              sparkData: data?.dailyTrend?.map(d => parseInt(d.page_views, 10)) ?? [],
            },
            {
              label: 'AI Search Visitors',
              value: data ? fmtNumber(totalAISessions) : '—',
              currentNum: totalAISessions,
              previousNum: data?.comparison?.previousAISessions,
              deltaPct: data?.comparison?.aiSessionsDeltaPct,
              icon: Sparkles, color: '#7c3aed',
              subtitle: `ChatGPT · Grok · Perplexity · Claude`,
              sparkData: [],
            },
            {
              label: 'AI Bot Crawls',
              value: data ? fmtNumber(totalBotCrawls) : '—',
              currentNum: totalBotCrawls,
              previousNum: data?.comparison?.previousBotCrawls,
              deltaPct: data?.comparison?.botCrawlsDeltaPct,
              icon: Bot, color: '#f59e0b',
              subtitle: `GPTBot · PerplexityBot · ClaudeBot`,
              sparkData: [],
            },
          ].map((card) => (
            <div key={card.label} style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '22px 22px 18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                <div style={{
                  width: '38px', height: '38px', borderRadius: '10px',
                  backgroundColor: `${card.color}15`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: card.color
                }}>
                  <card.icon size={18} />
                </div>
                {card.sparkData.length > 1 && (
                  <Sparkline data={card.sparkData} color={card.color} />
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                  {loading ? <div style={{ width: '60px', height: '28px', backgroundColor: '#f1f5f9', borderRadius: '6px' }} /> : card.value}
                </div>
                {!loading && data?.comparison && (
                  <DeltaBadge
                    deltaPct={card.deltaPct}
                    current={card.currentNum}
                    previous={card.previousNum}
                    prevRangeLabel={prevRangeLabel}
                  />
                )}
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginTop: '6px' }}>{card.label}</div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>{card.subtitle}</div>
            </div>
          ))}
        </div>

        {/* ── AI Executive Briefing Panel ──────────────────────────── */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #16243d 65%, #0b3a2c 100%)',
            borderRadius: '14px',
            padding: '20px 24px',
            marginBottom: '26px',
            color: '#f8fafc',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(16, 185, 129, 0.18)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#34d399',
                  flexShrink: 0,
                }}
              >
                <Sparkles size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#ffffff' }}>
                    AI Executive Briefing
                  </h2>
                  <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '2px 9px', borderRadius: '9999px', backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' }}>
                    {aiBriefing
                      ? `${aiBriefing.rangeLabel || activeRangeLabel}${aiBriefing.startDate && aiBriefing.endDate ? ` (${fmtShortRangeDate(aiBriefing.startDate)} – ${fmtShortRangeDate(aiBriefing.endDate)})` : ''}`
                      : activeRangeLabel}
                  </span>
                  {aiBriefing?.meta && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        backgroundColor: aiBriefing.meta.provider === 'gemini' ? 'rgba(168, 85, 247, 0.22)' : 'rgba(16, 185, 129, 0.2)',
                        color: aiBriefing.meta.provider === 'gemini' ? '#d8b4fe' : '#6ee7b7',
                      }}
                    >
                      {aiBriefing.meta.provider === 'openrouter'
                        ? `OpenRouter Free${aiBriefing.meta.keySlot ? ` #${aiBriefing.meta.keySlot}` : ''}`
                        : 'Gemini Fallback'}{' '}
                      · {aiBriefing.meta.model.split('/').pop()} · {(aiBriefing.meta.latencyMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>
                <p style={{ fontSize: '0.77rem', color: '#cbd5e1', margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {aiBriefing?.meta?.generatedAt ? (
                    <>
                      <Clock size={12} color="#94a3b8" />
                      <span>
                        Last generated: <strong style={{ color: '#e2e8f0' }}>{formatGeneratedAt(aiBriefing.meta.generatedAt)}</strong>
                        {aiBriefing.meta.generatedBy ? ` by ${aiBriefing.meta.generatedBy}` : ''} · Persisted for your team across sessions
                      </span>
                    </>
                  ) : (
                    <span>Board-ready synthesis of traffic, lead funnel conversions, geographies, AI search referrals, and priority actions.</span>
                  )}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {aiQuota && (
                <span
                  title="Daily AI Executive Briefing quota (resets at midnight IST)"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    padding: '4px 9px',
                    borderRadius: '999px',
                    backgroundColor: aiQuota.remaining === 0 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                    border: `1px solid ${aiQuota.remaining === 0 ? 'rgba(248, 113, 113, 0.45)' : 'rgba(148, 163, 184, 0.25)'}`,
                    color: aiQuota.remaining === 0 ? '#fecaca' : '#cbd5e1',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {aiQuota.remaining}/{aiQuota.limit} left today
                </span>
              )}
              {aiBriefing && (
                <button
                  type="button"
                  onClick={() => setBriefingExpanded((prev) => !prev)}
                  aria-expanded={briefingExpanded}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(148, 163, 184, 0.35)',
                    backgroundColor: briefingExpanded ? 'rgba(255, 255, 255, 0.12)' : 'rgba(16, 185, 129, 0.16)',
                    color: briefingExpanded ? '#e2e8f0' : '#6ee7b7',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {briefingExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>{briefingExpanded ? 'Collapse' : 'Expand Briefing'}</span>
                </button>
              )}
              {aiBriefing && (
                <button
                  type="button"
                  onClick={handleCopyBriefing}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    color: '#e2e8f0',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copiedBriefing ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                  <span>{copiedBriefing ? 'Copied' : 'Copy'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRequestBriefing}
                disabled={aiLoading || loading || !data || (aiQuota !== null && aiQuota.remaining <= 0)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#10b981',
                  color: '#022c22',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: aiLoading || loading || !data || (aiQuota !== null && aiQuota.remaining <= 0) ? 'not-allowed' : 'pointer',
                  opacity: aiLoading || loading || !data || (aiQuota !== null && aiQuota.remaining <= 0) ? 0.55 : 1,
                  boxShadow: '0 2px 10px rgba(16, 185, 129, 0.3)',
                }}
              >
                <Sparkles size={14} style={{ animation: aiLoading ? 'spin 1.2s linear infinite' : 'none' }} />
                <span>
                  {aiLoading
                    ? 'Analyzing metrics…'
                    : aiQuota !== null && aiQuota.remaining <= 0
                      ? 'Daily Limit Reached (15/15)'
                      : aiBriefing && aiBriefing.isExactRangeMatch === false
                        ? `Generate for ${activeRangeLabel}`
                        : aiBriefing
                          ? 'Regenerate Briefing'
                          : 'Generate AI Briefing'}
                </span>
              </button>
            </div>
          </div>

          {confirmRegenerate && aiBriefing && (
            <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '10px', backgroundColor: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(251, 191, 36, 0.45)', color: '#fef3c7', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: 1, minWidth: '240px', lineHeight: 1.45 }}>
                <AlertCircle size={16} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Generating a new briefing will <strong>permanently replace</strong> the currently saved summary for{' '}
                  <strong>{aiBriefing.rangeLabel || activeRangeLabel}</strong>. Please <strong>Copy</strong> or export a <strong>PDF Report</strong> first if you want to keep a copy.
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={handleCopyBriefing}
                  style={{ padding: '6px 11px', borderRadius: '6px', border: '1px solid rgba(251, 191, 36, 0.45)', backgroundColor: 'rgba(255,255,255,0.08)', color: '#fef3c7', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  {copiedBriefing ? 'Copied ✓' : 'Copy Current'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRegenerate(false)}
                  style={{ padding: '6px 11px', borderRadius: '6px', border: '1px solid rgba(148, 163, 184, 0.35)', backgroundColor: 'transparent', color: '#e2e8f0', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGenerateBriefing}
                  style={{ padding: '6px 13px', borderRadius: '6px', border: 'none', backgroundColor: '#f59e0b', color: '#0f172a', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Replace &amp; Generate
                </button>
              </div>
            </div>
          )}

          {aiBriefing && aiBriefing.isExactRangeMatch === false && (
            <div style={{ marginTop: '12px', padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(251, 191, 36, 0.35)', color: '#fde68a', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={14} />
              <span>
                Showing saved briefing from <strong>{aiBriefing.rangeLabel}</strong>. Click <strong>Generate for {activeRangeLabel}</strong> to analyze the currently selected timeframe.
              </span>
            </div>
          )}

          {aiError && (
            <div style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.16)', border: '1px solid rgba(248, 113, 113, 0.35)', color: '#fecaca', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={15} />
              <span>{aiError}</span>
            </div>
          )}

          {aiBriefing && (
            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(148, 163, 184, 0.2)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                onClick={() => {
                  if (!briefingExpanded) setBriefingExpanded(true);
                }}
                style={{
                  cursor: briefingExpanded ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0, lineHeight: 1.45 }}>
                    {aiBriefing.briefing.headline}
                  </p>
                  {briefingExpanded && aiBriefing.briefing.executiveSummary && (
                    <p style={{ fontSize: '0.84rem', color: '#cbd5e1', margin: '6px 0 0', lineHeight: 1.6 }}>
                      {aiBriefing.briefing.executiveSummary}
                    </p>
                  )}
                </div>
                {!briefingExpanded && (
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: '#7dd3fc',
                      whiteSpace: 'nowrap',
                      marginTop: '2px',
                    }}
                  >
                    Read full summary ↓
                  </span>
                )}
              </div>

              {briefingExpanded && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px' }}>
                {aiBriefing.briefing.highlights.length > 0 && (
                  <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: '10px', padding: '15px 17px', border: '1px solid rgba(52, 211, 153, 0.22)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#6ee7b7', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '9px' }}>
                      <TrendingUp size={13} />
                      <span>Key Performance Highlights</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.82rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                      {aiBriefing.briefing.highlights.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiBriefing.briefing.leadAndConversion && aiBriefing.briefing.leadAndConversion.length > 0 && (
                  <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: '10px', padding: '15px 17px', border: '1px solid rgba(167, 139, 250, 0.28)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#c4b5fd', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '9px' }}>
                      <Target size={13} />
                      <span>Lead Funnel &amp; Conversions</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.82rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                      {aiBriefing.briefing.leadAndConversion.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiBriefing.briefing.opportunities.length > 0 && (
                  <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: '10px', padding: '15px 17px', border: '1px solid rgba(56, 189, 248, 0.24)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '9px' }}>
                      <Lightbulb size={13} />
                      <span>Actionable Growth Opportunities</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.82rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                      {aiBriefing.briefing.opportunities.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiBriefing.briefing.watchouts.length > 0 && (
                  <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: '10px', padding: '15px 17px', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#fcd34d', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '9px' }}>
                      <ShieldAlert size={13} />
                      <span>Watchouts &amp; Risks</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.82rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                      {aiBriefing.briefing.watchouts.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {aiBriefing.briefing.priorityActions && aiBriefing.briefing.priorityActions.length > 0 && (
                <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.08)', borderRadius: '10px', padding: '14px 16px', border: '1px solid rgba(52, 211, 153, 0.24)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 700, color: '#6ee7b7', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px' }}>
                    <CheckCircle2 size={13} />
                    <span>Priority Next Actions</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
                    {aiBriefing.briefing.priorityActions.map((act, idx) => (
                      <div key={idx} style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: 'rgba(15, 23, 42, 0.45)', border: '1px solid rgba(148, 163, 184, 0.18)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '4px', backgroundColor: 'rgba(56, 189, 248, 0.18)', color: '#7dd3fc' }}>
                            {act.owner}
                          </span>
                          <span style={{ fontSize: '0.67rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', backgroundColor: act.impact === 'High' ? 'rgba(16, 185, 129, 0.22)' : 'rgba(148, 163, 184, 0.2)', color: act.impact === 'High' ? '#6ee7b7' : '#cbd5e1' }}>
                            {act.impact} Impact
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#f1f5f9', lineHeight: 1.45 }}>
                          {act.action}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
                </>
              )}
            </div>
          )}
        </div>

        {/* ── Tab Navigation ───────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '24px', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '10px', width: 'fit-content', flexWrap: 'wrap' }}>
          {(['overview', 'funnel', 'live', 'ai', 'pages', 'audience'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: '7px 16px',
                borderRadius: '7px',
                border: 'none',
                fontWeight: 600,
                fontSize: '0.83rem',
                cursor: 'pointer',
                backgroundColor: activeTab === tab ? '#ffffff' : 'transparent',
                color: activeTab === tab ? '#0f172a' : '#64748b',
                boxShadow: activeTab === tab ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              {tab === 'ai'
                ? '🤖 AI Mentions'
                : tab === 'overview'
                  ? '📊 Overview'
                  : tab === 'funnel'
                    ? `🎯 Funnel & Leads${data?.funnel ? ` (${data.funnel.totalLeads})` : ''}`
                    : tab === 'live'
                      ? '🟢 Live (30m)'
                      : tab === 'pages'
                        ? '📄 Top Pages'
                        : '🌍 Audience'}
            </button>
          ))}
        </div>

        {/* ══════════════════════════════════════════════════════════ */}
        {/* OVERVIEW TAB                                              */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>

            {/* Daily Trend Chart */}
            <DailyTrendChart
              data={data?.dailyTrend ?? []}
              days={effectiveDays}
              rangeLabel={activeRangeLabel}
            />

            {/* Referrer Sources */}
            <div style={{
              backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px',
              border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 18px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ExternalLink size={16} color="#3079bd" />
                Traffic Sources
              </h2>
              {data?.referrerSources.length ? (() => {
                const maxV = Math.max(...data.referrerSources.map(r => parseInt(r.visitors, 10)));
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {data.referrerSources.map((r) => {
                      const meta = REFERRER_META[r.referrer_source] ?? { label: r.referrer_source, color: '#94a3b8' };
                      const v = parseInt(r.visitors, 10);
                      return (
                        <div key={r.referrer_source}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: meta.color, flexShrink: 0 }} />
                              <span style={{ fontSize: '0.83rem', fontWeight: 600, color: '#334155' }}>{meta.label}</span>
                            </div>
                            <span style={{ fontSize: '0.83rem', color: '#64748b', fontWeight: 700 }}>{fmtNumber(v)}</span>
                          </div>
                          <MiniBar value={v} max={maxV} color={meta.color} />
                        </div>
                      );
                    })}
                  </div>
                );
              })() : (
                <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>{loading ? 'Loading...' : 'No referral data yet.'}</p>
              )}
            </div>

            {/* Device Breakdown */}
            <div style={{
              backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px',
              border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 18px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Monitor size={16} color="#45b653" />
                Device Breakdown
              </h2>
              {data?.deviceBreakdown?.length ? (() => {
                const total = data.deviceBreakdown.reduce((s, d) => s + parseInt(d.visitors, 10), 0);
                const icons: Record<string, typeof Monitor> = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };
                const colors: Record<string, string> = { desktop: '#3079bd', mobile: '#45b653', tablet: '#f59e0b' };
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {data.deviceBreakdown.map((d) => {
                      const Icon = icons[d.device_type] || Monitor;
                      const v = parseInt(d.visitors, 10);
                      const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                      const color = colors[d.device_type] || '#94a3b8';
                      return (
                        <div key={d.device_type} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', color, flexShrink: 0 }}>
                            <Icon size={16} />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', textTransform: 'capitalize' }}>{d.device_type}</span>
                              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>{pct}% · {fmtNumber(v)}</span>
                            </div>
                            <MiniBar value={v} max={parseInt(data.deviceBreakdown[0]?.visitors ?? '1', 10)} color={color} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })() : (
                <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>{loading ? 'Loading...' : 'No device data yet.'}</p>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* FUNNEL & LEAD ATTRIBUTION TAB                             */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'funnel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
            {/* Visual 4-Stage Conversion Funnel */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px', border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Target size={17} color="#004E35" />
                    <span>Lead Conversion Funnel ({activeRangeLabel})</span>
                  </h2>
                  <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                    Tracks visitor progression from first visit → reading Envint content → visiting <code>/connect</code> → submitting a lead.
                  </p>
                </div>
                <Link
                  href="/leads"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.8rem', fontWeight: 600, textDecoration: 'none' }}
                >
                  <Inbox size={14} />
                  <span>Open Leads Inbox</span>
                </Link>
              </div>

              {data?.funnel ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                  {[
                    {
                      step: 'Stage 1',
                      label: 'Total Site Visitors',
                      value: data.funnel.totalVisitors,
                      pctText: '100% baseline',
                      barPct: 100,
                      color: '#3079bd',
                    },
                    {
                      step: 'Stage 2',
                      label: 'Engaged Content Readers',
                      value: data.funnel.contentVisitors,
                      pctText: `${data.funnel.totalVisitors > 0 ? Math.round((data.funnel.contentVisitors / data.funnel.totalVisitors) * 100) : 0}% read articles/case studies/services`,
                      barPct: data.funnel.totalVisitors > 0 ? Math.min(100, (data.funnel.contentVisitors / data.funnel.totalVisitors) * 100) : 0,
                      color: '#0284c7',
                    },
                    {
                      step: 'Stage 3',
                      label: 'Visited /connect',
                      value: data.funnel.connectVisitors,
                      pctText: `${data.funnel.visitorToConnectRate}% of visitors (${data.funnel.connectViews} views)`,
                      barPct: data.funnel.totalVisitors > 0 ? Math.min(100, Math.max(4, (data.funnel.connectVisitors / data.funnel.totalVisitors) * 100)) : 0,
                      color: '#059669',
                    },
                    {
                      step: 'Stage 4',
                      label: 'Leads Submitted',
                      value: data.funnel.totalLeads,
                      pctText: `${data.funnel.overallConversionRate}% site conv. · ${data.funnel.contactLeads} contact · ${data.funnel.newsletterLeads} newsletter`,
                      barPct: data.funnel.totalVisitors > 0 ? Math.min(100, Math.max(4, (data.funnel.totalLeads / data.funnel.totalVisitors) * 100)) : 0,
                      color: '#004E35',
                      delta: true,
                    },
                  ].map((s) => (
                    <div key={s.step} style={{ borderRadius: '12px', border: '1px solid #e2e8f0', padding: '16px', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: s.color }}>{s.step}</span>
                        {s.delta && (
                          <DeltaBadge
                            deltaPct={data.funnel!.leadsDeltaPct}
                            current={data.funnel!.totalLeads}
                            previous={data.funnel!.previousLeads}
                            prevRangeLabel={prevRangeLabel}
                          />
                        )}
                      </div>
                      <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                        {fmtNumber(s.value)}
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1e293b' }}>{s.label}</div>
                      <div style={{ height: '6px', borderRadius: '3px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${s.barPct}%`, backgroundColor: s.color, borderRadius: '3px' }} />
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{s.pctText}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Loading funnel metrics…</p>
              )}
            </div>

            {/* Attribution Breakdown */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '20px' }}>
              {/* Content pages visited by /connect visitors */}
              <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', padding: '20px 22px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ margin: '0 0 4px', fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
                  Top Pages Influencing /connect Visits
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.74rem', color: '#64748b' }}>
                  Pages read by visitors who also visited <code>/connect</code> on the same day.
                </p>
                {data?.funnel?.convertingPages.length ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {data.funnel.convertingPages.map((p) => (
                      <div
                        key={p.path}
                        onClick={() => setDrilldownPage({ path: p.path, pageTitle: p.page_title })}
                        style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.81rem', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.page_title || p.path}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#64748b' }}><code>{p.path}</code></div>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#004E35', flexShrink: 0 }}>
                          {p.visitors} {p.visitors === 1 ? 'visitor' : 'visitors'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: '#94a3b8', fontSize: '0.82rem', margin: 0 }}>No cross-page /connect journeys recorded in this window yet.</p>
                )}
              </div>

              {/* Channels driving /connect visitors */}
              <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', padding: '20px 22px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ margin: '0 0 4px', fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
                  High-Intent Channels
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.74rem', color: '#64748b' }}>
                  Referrer channels of visitors who reached <code>/connect</code>.
                </p>
                {data?.funnel?.convertingChannels.length ? (() => {
                  const maxC = Math.max(...data.funnel!.convertingChannels.map((c) => c.visitors), 1);
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {data.funnel!.convertingChannels.map((c) => {
                        const meta = REFERRER_META[c.referrer_source] || { label: c.referrer_source, color: '#64748b' };
                        return (
                          <div key={c.referrer_source}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                              <span style={{ fontWeight: 600, color: '#334155' }}>{meta.label}</span>
                              <span style={{ fontWeight: 700, color: '#0f172a' }}>{c.visitors}</span>
                            </div>
                            <MiniBar value={c.visitors} max={maxC} color={meta.color} />
                          </div>
                        );
                      })}
                    </div>
                  );
                })() : (
                  <p style={{ color: '#94a3b8', fontSize: '0.82rem', margin: 0 }}>No channel attribution data in this window.</p>
                )}
              </div>

              {/* Lead topics breakdown */}
              <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', padding: '20px 22px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ margin: '0 0 4px', fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
                  Inquiry Topics &amp; Form Mix
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.74rem', color: '#64748b' }}>
                  What prospects asked about in this range.
                </p>
                {data?.funnel?.leadCategories.length ? (() => {
                  const maxL = Math.max(...data.funnel!.leadCategories.map((l) => l.count), 1);
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {data.funnel!.leadCategories.map((cat) => (
                        <div key={cat.label}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 600, color: '#334155' }}>{cat.label}</span>
                            <span style={{ fontWeight: 700, color: '#004E35' }}>{cat.count}</span>
                          </div>
                          <MiniBar value={cat.count} max={maxL} color="#004E35" />
                        </div>
                      ))}
                    </div>
                  );
                })() : (
                  <p style={{ color: '#94a3b8', fontSize: '0.82rem', margin: 0 }}>No lead submissions in this date range.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* LIVE ACTIVITY TAB                                         */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'live' && (
          <LiveActivityPanel
            onSelectPage={(path, pageTitle) => setDrilldownPage({ path, pageTitle })}
          />
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* AI MENTIONS TAB                                           */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'ai' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>

            {/* Explanation card */}
            <div style={{
              padding: '16px 20px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(124,58,237,0.08) 0%, rgba(48,121,189,0.06) 100%)',
              border: '1px solid rgba(124,58,237,0.2)',
              display: 'flex', alignItems: 'flex-start', gap: '12px',
            }}>
              <Sparkles size={18} color="#7c3aed" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, color: '#4c1d95' }}>How this works</p>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#6d28d9', lineHeight: 1.5 }}>
                  When a user asks ChatGPT, Grok, Perplexity, or Claude and clicks a link to envintglobal.com,
                  the AI platform sends an HTTP referrer header that we detect automatically.
                  AI Bot Crawls show which AI systems are actively reading your content to answer future user questions.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>

              {/* AI Referrals — inbound clicks from AI search */}
              <div style={{
                backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px',
                border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
              }}>
                <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 6px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <MessageSquare size={16} color="#7c3aed" />
                  AI Search Referrals
                </h2>
                <p style={{ fontSize: '0.76rem', color: '#94a3b8', margin: '0 0 18px' }}>Users who clicked Envint's link from an AI chat response</p>

                {data?.aiReferrals.length ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {data.aiReferrals.map((r) => {
                      const meta = AI_SOURCE_META[r.referrer_source] ?? { label: r.referrer_source, color: '#7c3aed', emoji: '🤖' };
                      return (
                        <div key={r.referrer_source} style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fafafa', border: '1px solid #f1f5f9' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontSize: '1.2rem' }}>{meta.emoji}</span>
                              <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>{meta.label}</span>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: meta.color }}>{fmtNumber(parseInt(r.unique_visitors, 10))}</div>
                              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>unique visitors</div>
                            </div>
                          </div>
                          {r.top_pages && r.top_pages.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {r.top_pages.slice(0, 3).map((p) => (
                                <span key={p} style={{ fontSize: '0.7rem', backgroundColor: `${meta.color}10`, color: meta.color, padding: '2px 8px', borderRadius: '20px', fontWeight: 600 }}>{p}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ padding: '32px 0', textAlign: 'center', color: '#94a3b8' }}>
                    <Sparkles size={32} style={{ marginBottom: '10px', opacity: 0.4 }} />
                    <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>No AI referrals yet</p>
                    <p style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>This will show data once visitors click on Envint links in AI chat responses.</p>
                  </div>
                )}
              </div>

              {/* AI Bot Crawls — what AI is indexing */}
              <div style={{
                backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px',
                border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
              }}>
                <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 6px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bot size={16} color="#f59e0b" />
                  AI Bot Crawl Activity
                </h2>
                <p style={{ fontSize: '0.76rem', color: '#94a3b8', margin: '0 0 18px' }}>AI engines reading your content to answer future questions</p>

                {data?.aiBotCrawls.length ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {data.aiBotCrawls.map((b) => (
                      <div key={b.bot_agent} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '12px 14px', borderRadius: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a',
                      }}>
                        <div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#92400e' }}>{b.bot_agent}</div>
                          <div style={{ fontSize: '0.72rem', color: '#d97706', marginTop: '2px' }}>
                            {b.pages_crawled} pages crawled · last seen {new Date(b.last_seen).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#92400e' }}>{fmtNumber(parseInt(b.crawl_hits, 10))}</div>
                          <div style={{ fontSize: '0.68rem', color: '#d97706' }}>total hits</div>
                        </div>
                      </div>
                    ))}
                    <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: '#94a3b8', lineHeight: 1.5 }}>
                      ✅ More AI bot crawls = AI models have fresher knowledge about Envint's services.
                    </p>
                  </div>
                ) : (
                  <div style={{ padding: '32px 0', textAlign: 'center', color: '#94a3b8' }}>
                    <Bot size={32} style={{ marginBottom: '10px', opacity: 0.4 }} />
                    <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>No bot crawls detected</p>
                    <p style={{ margin: '4px 0 0', fontSize: '0.78rem' }}>GPTBot and PerplexityBot will appear here when they index envintglobal.com.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* TOP PAGES TAB                                             */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'pages' && (
          <div style={{
            backgroundColor: '#ffffff', borderRadius: '14px',
            border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Search size={16} color="#3079bd" />
                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>Top Pages by Unique Visitors</h2>
              </div>
              <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                Click any row for page-level daily trend, referrers &amp; countries
              </span>
            </div>
            {data?.topPages.length ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc' }}>
                    <th style={{ padding: '10px 24px', textAlign: 'left', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>#</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Page</th>
                    <th style={{ padding: '10px 24px', textAlign: 'right', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Visitors</th>
                    <th style={{ padding: '10px 24px', textAlign: 'right', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Views</th>
                    <th style={{ padding: '10px 24px', textAlign: 'left', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Traffic Bar</th>
                    <th style={{ padding: '10px 20px', textAlign: 'right', color: '#64748b', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Drill-Down</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topPages.map((p, i) => {
                    const maxV = parseInt(data.topPages[0]?.unique_visitors ?? '1', 10);
                    return (
                      <tr
                        key={p.path}
                        className="admin-table-row"
                        onClick={() => setDrilldownPage({ path: p.path, pageTitle: p.page_title })}
                        style={{ borderTop: '1px solid #f1f5f9', cursor: 'pointer' }}
                      >
                        <td style={{ padding: '14px 24px', color: '#94a3b8', fontWeight: 700 }}>{i + 1}</td>
                        <td style={{ padding: '14px 8px' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{p.page_title || p.path}</div>
                          <a
                            href={`https://envintglobal.com${p.path}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            style={{ fontSize: '0.72rem', color: '#3079bd', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}
                          >
                            {p.path} <ExternalLink size={10} />
                          </a>
                        </td>
                        <td style={{ padding: '14px 24px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                          {fmtNumber(parseInt(p.unique_visitors, 10))}
                        </td>
                        <td style={{ padding: '14px 24px', textAlign: 'right', color: '#64748b' }}>
                          {fmtNumber(parseInt(p.views, 10))}
                        </td>
                        <td style={{ padding: '14px 24px', minWidth: '120px' }}>
                          <MiniBar value={parseInt(p.unique_visitors, 10)} max={maxV} color="#3079bd" />
                        </td>
                        <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.76rem', fontWeight: 600, color: '#3079bd' }}>
                            <span>Inspect</span>
                            <ChevronRight size={13} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div style={{ padding: '48px', textAlign: 'center', color: '#94a3b8' }}>
                <Activity size={36} style={{ marginBottom: '12px', opacity: 0.4 }} />
                <p style={{ margin: 0, fontWeight: 600 }}>No page data yet</p>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>Visit the public site to start generating data.</p>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* AUDIENCE TAB                                              */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'audience' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>
            <div style={{
              backgroundColor: '#ffffff', borderRadius: '14px', padding: '24px',
              border: '1px solid #e2e8f0', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
              gridColumn: '1 / -1',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 20px' }}>
                <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Globe size={16} color="#3079bd" />
                  Visitor Countries
                </h2>
                {data?.topCountries.length ? (
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {data.topCountries.length} {data.topCountries.length === 1 ? 'country' : 'countries'}
                  </span>
                ) : null}
              </div>
              {data?.topCountries.length ? (
                (() => {
                  const totalCountryVisitors = data.topCountries.reduce((sum, c) => sum + parseInt(c.visitors, 10), 0);
                  const maxV = Math.max(...data.topCountries.map(c => parseInt(c.visitors, 10)), 1);
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
                      {data.topCountries.map((c, i) => {
                        const rawCode = (c.country || '??').trim();
                        const code = rawCode.toUpperCase();
                        const fullName = getCountryName(code);
                        const v = parseInt(c.visitors, 10);
                        const pct = totalCountryVisitors > 0 ? Math.round((v / totalCountryVisitors) * 100) : 0;
                        const isTop = i === 0;

                        return (
                          <div
                            key={c.country}
                            title={`${fullName} (${code}) — ${fmtNumber(v)} ${v === 1 ? 'visitor' : 'visitors'} (${pct}% of traffic)`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              padding: '10px 14px',
                              borderRadius: '8px',
                              backgroundColor: isTop ? '#f0f7ff' : '#fafafa',
                              border: `1px solid ${isTop ? '#bfdbfe' : '#f1f5f9'}`,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {/* Country Code Pill */}
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifySelf: 'center',
                                justifyContent: 'center',
                                minWidth: '34px',
                                height: '24px',
                                padding: '0 6px',
                                borderRadius: '5px',
                                backgroundColor: isTop ? '#dbeafe' : '#f1f5f9',
                                color: isTop ? '#1e40af' : '#475569',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                letterSpacing: '0.04em',
                                border: `1px solid ${isTop ? '#bfdbfe' : '#e2e8f0'}`,
                                flexShrink: 0,
                              }}
                            >
                              {code}
                            </span>

                            {/* Country Name + Visitor Count */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px', gap: '8px' }}>
                                <span
                                  style={{
                                    fontWeight: 700,
                                    fontSize: '0.86rem',
                                    color: '#0f172a',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={`${fullName} (${code})`}
                                >
                                  {fullName}
                                </span>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', flexShrink: 0 }}>
                                  <span style={{ fontWeight: 800, fontSize: '0.88rem', color: isTop ? '#3079bd' : '#334155' }}>
                                    {fmtNumber(v)}
                                  </span>
                                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 500 }}>
                                    ({pct}%)
                                  </span>
                                </div>
                              </div>
                              <MiniBar value={v} max={maxV} color={isTop ? '#3079bd' : '#94a3b8'} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  <Globe size={36} style={{ marginBottom: '12px', opacity: 0.4 }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>No geographic data yet</p>
                  <p style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>Country data requires the analytics beacon to be active on the public site.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom note */}
        <div style={{ marginTop: '32px', padding: '14px 18px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Zap size={14} color="#45b653" />
          <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>
            <strong>Privacy-first:</strong> Unique visitors are identified by a daily-rotating SHA-256 hash of IP + browser — no cookies, no fingerprinting, no personal data stored. Compliant with GDPR and India's DPDP Act.
          </p>
        </div>

      </main>

      {drilldownPage && (
        <PageDrilldownModal
          path={drilldownPage.path}
          pageTitle={drilldownPage.pageTitle}
          rangeMode={rangeMode}
          days={days}
          startDate={rangeMode === 'custom' ? appliedRange.startDate : undefined}
          endDate={rangeMode === 'custom' ? appliedRange.endDate : undefined}
          rangeLabel={activeRangeLabel}
          onClose={() => setDrilldownPage(null)}
        />
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
