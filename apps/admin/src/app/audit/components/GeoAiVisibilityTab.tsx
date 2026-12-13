'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Sparkles,
  Users,
  FileCode2,
  Shield,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import type { LlmsConfig, RobotsConfig } from '@envint/shared';
import type { AuditedContentItem, AuditIssue, EndpointHealthSummary, GeoTelemetrySummary } from '@/lib/audit/types';
import type { AuditReferenceCatalog } from '../actions';
import { assignInsightAuthor, quickUpdateAuthorProfile } from '../aeo-geo-actions';
import { LlmsTxtEditor } from './LlmsTxtEditor';
import { RobotsTxtEditor } from './RobotsTxtEditor';
import { TabGuideCard } from './TabGuideCard';
import { InfoTooltip } from './FieldTooltip';
import { FIELD_HELP, ISSUE_HELP, explainSchemaMessage } from './audit-help-copy';
import { QuickFixDrawer } from './QuickFixDrawer';
import type { CommandTabId } from './AuditHeaderScores';

type GeoSubView = 'telemetry' | 'eeat' | 'citability' | 'llms' | 'robots';
type GeoPriorityFilter = 'ALL' | 'ERRORS' | 'seo' | 'aeo' | 'geo' | 'links';

const QUICK_FIXABLE_SEO_CODES = new Set([
  'missing_seo_title',
  'seo_title_short',
  'seo_title_long',
  'duplicate_seo_title',
  'missing_seo_description',
  'seo_description_short',
  'seo_description_long',
  'duplicate_seo_description',
  'malformed_canonical',
  'canonical_mismatch',
  'unintended_noindex',
  'missing_cover_image',
  'missing_category',
  'missing_image_alt',
]);

const STUDIO_FIX_CODES = new Set([
  'missing_h1',
  'multiple_h1',
  'skipped_heading_level',
  'thin_content',
]);

interface CitabilityResult {
  citabilityScore: number;
  verdict: string;
  whatEnvintDoes: string;
  whoItServes: string;
  keyExtractableFacts: string[];
  gaps: string[];
  copyPasteImprovements: Array<{ section: string; suggestion: string }>;
}

interface GeoAiVisibilityTabProps {
  items: AuditedContentItem[];
  telemetry: GeoTelemetrySummary;
  endpoints: {
    llmsTxt: EndpointHealthSummary;
    llmsFullTxt: EndpointHealthSummary;
    robotsTxt: EndpointHealthSummary;
  };
  catalog: AuditReferenceCatalog;
  llmsConfig: LlmsConfig;
  robotsConfig: RobotsConfig;
  onLlmsSaved: (next: LlmsConfig, msg: string) => void;
  onRobotsSaved: (next: RobotsConfig, msg: string) => void;
  onJumpToTab?: (tab: CommandTabId) => void;
  onJumpToAeoItem?: (itemId: string) => void;
  onRefreshAudit: (msg: string) => void;
}

export function GeoAiVisibilityTab({
  items,
  telemetry,
  endpoints,
  catalog,
  llmsConfig,
  robotsConfig,
  onLlmsSaved,
  onRobotsSaved,
  onJumpToTab,
  onJumpToAeoItem,
  onRefreshAudit,
}: GeoAiVisibilityTabProps) {
  const [subView, setSubView] = useState<GeoSubView>('telemetry');

  // Priority queue interactive state
  const [queueOpen, setQueueOpen] = useState(true);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [prioritySearch, setPrioritySearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<GeoPriorityFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(15);
  const [quickFixItem, setQuickFixItem] = useState<AuditedContentItem | null>(null);

  // E-E-A-T fixer state
  const [authorPicks, setAuthorPicks] = useState<Record<string, string>>({});
  const [linkedinEdits, setLinkedinEdits] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Citability analyzer state
  const [citeItemId, setCiteItemId] = useState<string>(() => items[0]?.id || '');
  const [citeLoading, setCiteLoading] = useState(false);
  const [citeResult, setCiteResult] = useState<CitabilityResult | null>(null);
  const [citeExpanded, setCiteExpanded] = useState(false);
  const [citeError, setCiteError] = useState<string | null>(null);

  const unattributedInsights = useMemo(
    () => items.filter((i) => i.contentType === 'insight' && !i.authorId),
    [items],
  );

  const crawledWithIssues = useMemo(
    () =>
      items
        .filter((i) => i.aiCrawlCount30d > 0 && i.issues.some((x) => x.severity === 'error' || x.severity === 'warning'))
        .sort((a, b) => b.aiCrawlCount30d - a.aiCrawlCount30d),
    [items],
  );

  const filteredPriorityItems = useMemo(() => {
    const q = prioritySearch.trim().toLowerCase();
    return crawledWithIssues.filter((item) => {
      if (priorityFilter === 'ERRORS' && !item.issues.some((x) => x.severity === 'error')) return false;
      if (
        (priorityFilter === 'seo' || priorityFilter === 'aeo' || priorityFilter === 'geo' || priorityFilter === 'links') &&
        !item.issues.some((x) => x.category === priorityFilter || (priorityFilter === 'seo' && x.category === 'media'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.issues.some((iss) => iss.message.toLowerCase().includes(q))
      );
    });
  }, [crawledWithIssues, prioritySearch, priorityFilter]);

  const categoryLabel = (cat: AuditIssue['category']) =>
    cat === 'seo' || cat === 'media'
      ? 'SEO'
      : cat === 'aeo'
        ? 'AEO'
        : cat === 'geo'
          ? 'GEO'
          : cat === 'links'
            ? 'Links'
            : 'Tech';

  const renderIssueAction = (item: AuditedContentItem, iss: AuditIssue) => {
    if (QUICK_FIXABLE_SEO_CODES.has(iss.code)) {
      return (
        <button
          type="button"
          onClick={() => setQuickFixItem(item)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 10px',
            borderRadius: '7px',
            border: 'none',
            backgroundColor: '#004E35',
            color: '#ffffff',
            fontSize: '0.73rem',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <SlidersHorizontal size={12} />
          <span>Quick Fix SEO</span>
        </button>
      );
    }

    if (STUDIO_FIX_CODES.has(iss.code)) {
      return (
        <Link
          href={item.studioHref}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '7px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontSize: '0.73rem',
            fontWeight: 700,
            textDecoration: 'none',
            flexShrink: 0,
          }}
        >
          <span>Open in Studio</span>
          <ArrowRight size={12} />
        </Link>
      );
    }

    if (iss.category === 'aeo') {
      if (item.contentType === 'page' || item.contentType === 'insight' || item.contentType === 'case-study') {
        return (
          <button
            type="button"
            onClick={() => onJumpToAeoItem?.(item.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: '#7c3aed',
              color: '#ffffff',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <span>Fix in AI Answers</span>
            <ArrowRight size={12} />
          </button>
        );
      }
      return (
        <Link
          href={item.studioHref}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '7px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontSize: '0.73rem',
            fontWeight: 700,
            textDecoration: 'none',
            flexShrink: 0,
          }}
        >
          <span>Edit Record</span>
          <ArrowRight size={12} />
        </Link>
      );
    }

    if (iss.category === 'links') {
      return (
        <button
          type="button"
          onClick={() => onJumpToTab?.('links')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '7px',
            border: 'none',
            backgroundColor: '#2F7ABE',
            color: '#ffffff',
            fontSize: '0.73rem',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <span>Fix in Links &amp; 404s</span>
          <ArrowRight size={12} />
        </button>
      );
    }

    if (iss.code === 'missing_author' || iss.code === 'author_incomplete_profile') {
      return (
        <button
          type="button"
          onClick={() => setSubView('eeat')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '7px',
            border: 'none',
            backgroundColor: '#0f766e',
            color: '#ffffff',
            fontSize: '0.73rem',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <UserCheck size={12} />
          <span>Assign Author</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          setCiteItemId(item.id);
          setSubView('citability');
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '5px 10px',
          borderRadius: '7px',
          border: '1px solid #bfdbfe',
          backgroundColor: '#eff6ff',
          color: '#1d4ed8',
          fontSize: '0.73rem',
          fontWeight: 700,
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        <Sparkles size={12} />
        <span>Test AI Citability</span>
      </button>
    );
  };

  const incompleteAuthors = useMemo(
    () => catalog.teamMembers.filter((m) => !m.linkedinUrl?.trim() || !m.shortBio?.trim()),
    [catalog.teamMembers],
  );

  const handleAssignAuthor = async (item: AuditedContentItem) => {
    const authorId = authorPicks[item.rawId];
    if (!authorId) return;
    setBusyId(item.rawId);
    const res = await assignInsightAuthor({ insightId: item.rawId, slug: item.slug, authorId });
    setBusyId(null);
    if (res.success) {
      onRefreshAudit(`Assigned author to "${item.title}" & revalidated live article JSON-LD.`);
    }
  };

  const handleSaveAuthorLinkedin = async (member: AuditReferenceCatalog['teamMembers'][number]) => {
    const url = (linkedinEdits[member.id] ?? member.linkedinUrl ?? '').trim();
    setBusyId(member.id);
    const res = await quickUpdateAuthorProfile({ memberId: member.id, slug: member.slug, linkedinUrl: url });
    setBusyId(null);
    if (res.success) {
      onRefreshAudit(`Updated LinkedIn entity sameAs URL for ${member.name}.`);
    }
  };

  const handleRunCitability = async () => {
    const target = items.find((i) => i.id === citeItemId);
    if (!target) return;
    setCiteLoading(true);
    setCiteError(null);
    setCiteResult(null);
    try {
      const res = await fetch('/api/ai/aeo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'citability',
          title: target.title,
          path: target.path,
          existingSummary: target.aeoSummary,
          contentText: target.contentExcerpt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Citability analysis failed');
      setCiteResult(data.citability);
      setCiteExpanded(true);
    } catch (err: any) {
      setCiteError(err?.message || 'Citability analysis failed.');
    } finally {
      setCiteLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <TabGuideCard
        tabTitle="AI Search Visibility & Author Trust (GEO)"
        plainSummary="Shows how often ChatGPT, Perplexity & Claude read Envint, lets you control what they see (/llms.txt & robots.txt), and connects articles to real Envint experts."
        accentColor="#0f766e"
        steps={[
          'Check "AI Crawls & Referrals" to see which AI assistants are visiting Envint and which popular pages have open fixes.',
          'Open "E-E-A-T & Authors" to attach a real Envint partner/advisor (with LinkedIn profile) to unattributed articles — Google & AI trust named experts far more.',
          'Run "AI Citability Analyzer" on key pages to see exactly what ChatGPT/Perplexity extracts and get copy-pasteable improvements.',
        ]}
        useCases={[
          {
            title: 'AI Crawls & Referrals',
            whenToUse: 'You want to know if GPTBot, ClaudeBot, and PerplexityBot are reading Envint and sending traffic.',
            howItHelps: 'Highlights the exact AI-crawled pages that need fixing first for maximum AI citation lift.',
            actionLabel: 'View AI Telemetry',
            onAction: () => setSubView('telemetry'),
          },
          {
            title: 'E-E-A-T & Author Verification',
            whenToUse: 'Insights show generic "Envint" as author instead of a named partner or advisor.',
            howItHelps: 'Links articles to real authors + LinkedIn profiles, boosting Google & AI credibility signals.',
            actionLabel: `Fix Authors (${unattributedInsights.length + incompleteAuthors.length})`,
            onAction: () => setSubView('eeat'),
          },
          {
            title: 'AI Citability Analyzer',
            whenToUse: 'You want to test how clearly an AI assistant understands a specific page before promoting it.',
            howItHelps: 'Scores citability out of 100 and gives ready-to-paste text improvements.',
            actionLabel: 'Test a Page Now',
            onAction: () => setSubView('citability'),
          },
          {
            title: 'llms.txt & robots.txt Studios',
            whenToUse: 'You want to update Envint’s official AI company brief (/llms.txt) or allow/block specific AI bots (/robots.txt).',
            howItHelps: 'Updates live AI crawler files safely without touching code (with built-in guard against blocking Google).',
            actionLabel: 'Open llms.txt Studio',
            onAction: () => setSubView('llms'),
          },
        ]}
      />

      {/* Sub-view Bar */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {(
          [
            { id: 'telemetry', label: `AI Crawls & Referrals (${telemetry.totalAiBotCrawls})`, icon: Bot },
            { id: 'eeat', label: `E-E-A-T & Authors (${unattributedInsights.length + incompleteAuthors.length})`, icon: Users },
            { id: 'citability', label: 'AI Citability Analyzer', icon: Sparkles },
            { id: 'llms', label: 'llms.txt Studio', icon: FileCode2 },
            { id: 'robots', label: 'robots.txt & AI Bots', icon: Shield },
          ] as Array<{ id: GeoSubView; label: string; icon: typeof Bot }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '9px',
                border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                backgroundColor: active ? '#004E35' : '#ffffff',
                color: active ? '#ffffff' : '#334155',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-view 1: AI Crawler & Referral Telemetry */}
      {subView === 'telemetry' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Endpoint Status Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {[
              { label: '/llms.txt Endpoint', ep: endpoints.llmsTxt, help: FIELD_HELP.endpointLlmsTxt },
              { label: '/llms-full.txt Endpoint', ep: endpoints.llmsFullTxt, help: FIELD_HELP.endpointLlmsFullTxt },
              { label: '/robots.txt Endpoint', ep: endpoints.robotsTxt, help: FIELD_HELP.endpointRobotsTxt },
            ].map(({ label, ep, help }) => (
              <div key={label} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '11px', padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', display: 'inline-flex', alignItems: 'center' }}>
                    <span>{label}</span>
                    <InfoTooltip help={help} size={12} />
                  </span>
                  <InfoTooltip
                    align="right"
                    help={{
                      title: ep.ok ? 'Endpoint Healthy (HTTP 200)' : 'Endpoint Needs Attention',
                      whatItIs: ep.ok
                        ? 'This live file responded normally and is readable by ChatGPT, Perplexity, Claude & Google crawlers.'
                        : 'Could not confirm HTTP 200 from the live domain. Check that the site is reachable.',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', backgroundColor: ep.ok ? '#ecfdf5' : '#fef2f2', color: ep.ok ? '#065f46' : '#b91c1c' }}>
                      {ep.ok ? `HTTP ${ep.status || 200}` : ep.status ? `HTTP ${ep.status}` : 'Check'}
                    </span>
                  </InfoTooltip>
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '6px' }}>
                  {ep.byteLength ? `${(ep.byteLength / 1024).toFixed(1)} KB` : '—'}
                  {ep.estimatedTokens ? ` · ~${ep.estimatedTokens.toLocaleString()} tokens` : ''}
                  {ep.note ? ` · ${ep.note}` : ''}
                </div>
              </div>
            ))}
          </div>

          {/* Bots & Referrers Breakdown */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
                <span>AI Bot Crawl Activity (Last {telemetry.windowDays} Days)</span>
                <InfoTooltip help={FIELD_HELP.aiBotCrawls} />
              </h3>
              {telemetry.botsBreakdown.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: '#64748b', padding: '16px 0' }}>
                  No AI bot crawl events recorded in the last {telemetry.windowDays} days yet. Live crawls from GPTBot, ClaudeBot, PerplexityBot, and Google-Extended are automatically logged via middleware.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {telemetry.botsBreakdown.map((b) => (
                    <div key={b.botAgent} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #f1f5f9', fontSize: '0.82rem' }}>
                      <strong style={{ color: '#0f172a' }}>{b.botAgent}</strong>
                      <span style={{ color: '#475569' }}>
                        <strong>{b.crawls}</strong> crawls · {b.uniquePages} unique pages
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
                <span>AI Search Referral Traffic (Last {telemetry.windowDays} Days)</span>
                <InfoTooltip help={FIELD_HELP.aiSearchReferrals} align="right" />
              </h3>
              {telemetry.referrersBreakdown.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: '#64748b', padding: '16px 0' }}>
                  No human visits referred from ChatGPT, Perplexity, Claude, Copilot, or Gemini in the last {telemetry.windowDays} days yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {telemetry.referrersBreakdown.map((r) => (
                    <div key={r.source} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '8px', backgroundColor: '#eff6ff', border: '1px solid #dbeafe', fontSize: '0.82rem' }}>
                      <strong style={{ color: '#1e3a8a', textTransform: 'capitalize' }}>{r.source}</strong>
                      <span style={{ fontWeight: 700, color: '#1d4ed8' }}>{r.visits} visit{r.visits === 1 ? '' : 's'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Priority Queue: AI-Crawled Pages With Open Issues (Expandable + 1-Click Fix Routing) */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div onClick={() => setQueueOpen((v) => !v)} style={{ cursor: 'pointer', flex: 1, minWidth: '240px' }}>
                <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <AlertTriangle size={16} color="#d97706" />
                  <span>Highest-Priority GEO Fixes: Actively AI-Crawled Pages With Open Issues ({crawledWithIssues.length})</span>
                  <InfoTooltip
                    help={{
                      title: 'Why Fix These Pages First?',
                      whatItIs: 'ChatGPT, Perplexity, and Claude bots are actively reading these exact pages right now. Fixing their open SEO, AEO, or Author gaps gives you the fastest lift in AI recommendations.',
                      whenToUse: 'Click any row below to inspect every issue in plain English and launch its 1-click fixer directly.',
                    }}
                  />
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                  Click any page below to view each exact issue in plain English and jump straight to the 1-click fix.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueOpen((v) => !v)}
                aria-expanded={queueOpen}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {queueOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>{queueOpen ? 'Collapse List' : 'Expand List'}</span>
              </button>
            </div>

            {queueOpen && (
              <div style={{ marginTop: '14px' }}>
                {crawledWithIssues.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: '#15803d', padding: '10px 0' }}>
                    <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                    No actively AI-crawled pages currently have critical or warning health issues.
                  </div>
                ) : (
                  <>
                    {/* Search & Category Filter Bar */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {(
                          [
                            { id: 'ALL', label: `All (${crawledWithIssues.length})` },
                            { id: 'ERRORS', label: `High Priority Errors (${crawledWithIssues.filter((i) => i.issues.some((x) => x.severity === 'error')).length})` },
                            { id: 'seo', label: 'SEO Flags' },
                            { id: 'aeo', label: 'AI Answers (AEO)' },
                            { id: 'geo', label: 'Authors & AI (GEO)' },
                            { id: 'links', label: 'Links' },
                          ] as Array<{ id: GeoPriorityFilter; label: string }>
                        ).map((pill) => {
                          const active = priorityFilter === pill.id;
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => {
                                setPriorityFilter(pill.id);
                                setVisibleLimit(15);
                              }}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '999px',
                                border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                                backgroundColor: active ? '#ecfdf5' : '#f8fafc',
                                color: active ? '#065f46' : '#475569',
                                fontSize: '0.73rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {pill.label}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ position: 'relative', minWidth: '210px' }}>
                        <Search size={13} color="#94a3b8" style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                          type="search"
                          value={prioritySearch}
                          onChange={(e) => setPrioritySearch(e.target.value)}
                          placeholder="Search page or issue..."
                          style={{ width: '100%', padding: '6px 10px 6px 28px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                        />
                      </div>
                    </div>

                    {filteredPriorityItems.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
                        No AI-crawled pages match this filter.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {filteredPriorityItems.slice(0, visibleLimit).map((item) => {
                          const isExpanded = expandedItemId === item.id;
                          const counts = item.issues.reduce<Record<string, number>>((acc, iss) => {
                            const k = categoryLabel(iss.category);
                            acc[k] = (acc[k] || 0) + 1;
                            return acc;
                          }, {});
                          const hasError = item.issues.some((iss) => iss.severity === 'error');

                          return (
                            <div
                              key={item.id}
                              style={{
                                borderRadius: '10px',
                                backgroundColor: isExpanded ? '#ffffff' : '#fffbeb',
                                border: isExpanded ? '1px solid #cbd5e1' : '1px solid #fde68a',
                                overflow: 'visible',
                                boxShadow: isExpanded ? '0 4px 14px rgba(15,23,42,0.06)' : 'none',
                              }}
                            >
                              {/* Clickable Accordion Row Header */}
                              <div
                                onClick={() => setExpandedItemId(isExpanded ? null : item.id)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setExpandedItemId(isExpanded ? null : item.id);
                                  }
                                }}
                                style={{
                                  padding: '11px 14px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: '12px',
                                  flexWrap: 'wrap',
                                  cursor: 'pointer',
                                  backgroundColor: isExpanded ? '#fefce8' : 'transparent',
                                  borderRadius: isExpanded ? '9px 9px 0 0' : '9px',
                                }}
                              >
                                <div style={{ flex: 1, minWidth: '220px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                                    {hasError ? (
                                      <AlertCircle size={14} color="#dc2626" />
                                    ) : (
                                      <AlertTriangle size={14} color="#d97706" />
                                    )}
                                    <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>{item.title}</strong>
                                    <code style={{ fontSize: '0.73rem', color: '#64748b' }}>{item.path}</code>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                                  {/* Category breakdown chips */}
                                  {Object.entries(counts).map(([cat, cnt]) => (
                                    <span
                                      key={cat}
                                      style={{
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                        backgroundColor: '#ffffff',
                                        border: '1px solid #e2e8f0',
                                        color: '#334155',
                                      }}
                                    >
                                      {cnt} {cat}
                                    </span>
                                  ))}

                                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#92400e', marginLeft: '2px' }}>
                                    {item.aiCrawlCount30d} AI crawls
                                  </span>

                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '4px 9px',
                                      borderRadius: '7px',
                                      backgroundColor: isExpanded ? '#004E35' : '#ffffff',
                                      border: isExpanded ? '1px solid #004E35' : '1px solid #f59e0b',
                                      color: isExpanded ? '#ffffff' : '#92400e',
                                      fontSize: '0.73rem',
                                      fontWeight: 700,
                                    }}
                                  >
                                    <span>{isExpanded ? 'Hide Issues' : `View ${item.issues.length} Issue${item.issues.length === 1 ? '' : 's'}`}</span>
                                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                  </span>
                                </div>
                              </div>

                              {/* Expanded Issue Breakdown + Direct 1-Click Fix Buttons */}
                              {isExpanded && (
                                <div style={{ padding: '14px 16px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {item.issues.map((iss, idx) => {
                                    const help = ISSUE_HELP[iss.code];
                                    const isSchemaMsg = iss.code === 'schema_warning' || iss.code === 'schema_missing_field';
                                    const schemaExplained = isSchemaMsg ? explainSchemaMessage(iss.message) : null;
                                    const sevPalette =
                                      iss.severity === 'error'
                                        ? { bg: '#fef2f2', border: '#fecaca', badge: '#dc2626', text: '#991b1b' }
                                        : iss.severity === 'warning'
                                          ? { bg: '#fffbeb', border: '#fde68a', badge: '#d97706', text: '#92400e' }
                                          : { bg: '#f8fafc', border: '#e2e8f0', badge: '#64748b', text: '#475569' };

                                    return (
                                      <div
                                        key={`${iss.code}-${idx}`}
                                        style={{
                                          padding: '10px 12px',
                                          borderRadius: '8px',
                                          backgroundColor: sevPalette.bg,
                                          border: `1px solid ${sevPalette.border}`,
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          gap: '12px',
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <div style={{ flex: 1, minWidth: '240px' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '3px' }}>
                                            <span
                                              style={{
                                                fontSize: '0.65rem',
                                                fontWeight: 800,
                                                textTransform: 'uppercase',
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                backgroundColor: sevPalette.badge,
                                                color: '#ffffff',
                                              }}
                                            >
                                              {categoryLabel(iss.category)} · {iss.severity === 'error' ? 'Error' : iss.severity === 'warning' ? 'Warning' : 'Tip'}
                                            </span>
                                            <strong style={{ fontSize: '0.8rem', color: sevPalette.text }}>
                                              {schemaExplained ? schemaExplained.plain : iss.message}
                                            </strong>
                                          </div>
                                          <div style={{ fontSize: '0.73rem', color: '#475569', lineHeight: 1.45 }}>
                                            {schemaExplained
                                              ? schemaExplained.fix
                                              : help
                                                ? `${help.whatItIs}${help.whenToUse ? ` → ${help.whenToUse}` : ''}`
                                                : 'Review and update this page using the action button on the right.'}
                                          </div>
                                        </div>

                                        {renderIssueAction(item, iss)}
                                      </div>
                                    );
                                  })}

                                  {/* Quick Page Shortcut Bar */}
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
                                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                      Quick page tools for <strong>{item.title}</strong>:
                                    </span>
                                    <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        onClick={() => setQuickFixItem(item)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer' }}
                                      >
                                        <SlidersHorizontal size={11} /> Quick Fix SEO
                                      </button>
                                      {(item.contentType === 'page' || item.contentType === 'insight' || item.contentType === 'case-study') && (
                                        <button
                                          type="button"
                                          onClick={() => onJumpToAeoItem?.(item.id)}
                                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #ddd6fe', backgroundColor: '#f5f3ff', color: '#6d28d9', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer' }}
                                        >
                                          AI Answers &amp; FAQs →
                                        </button>
                                      )}
                                      <a
                                        href={item.liveUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', fontSize: '0.73rem', fontWeight: 600, textDecoration: 'none' }}
                                      >
                                        <ExternalLink size={11} /> Live Page
                                      </a>
                                      <Link
                                        href={item.studioHref}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.73rem', fontWeight: 600, textDecoration: 'none' }}
                                      >
                                        Open Studio
                                      </Link>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Pagination / Show More Bar */}
                        {filteredPriorityItems.length > visibleLimit && (
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingTop: '8px' }}>
                            <button
                              type="button"
                              onClick={() => setVisibleLimit((n) => n + 15)}
                              style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Show 15 More ({filteredPriorityItems.length - visibleLimit} remaining)
                            </button>
                            <button
                              type="button"
                              onClick={() => setVisibleLimit(filteredPriorityItems.length)}
                              style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Show All ({filteredPriorityItems.length})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-view 2: Quick E-E-A-T Fixer */}
      {subView === 'eeat' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
              <span>Unattributed Insights ({unattributedInsights.length})</span>
              <InfoTooltip help={FIELD_HELP.eeatAuthors} />
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.78rem', color: '#64748b' }}>
              Assign a named partner or advisor to upgrade JSON-LD `author` from generic Organization to a verified `Person` entity with LinkedIn `sameAs`.
            </p>
            {unattributedInsights.length === 0 ? (
              <div style={{ color: '#15803d', fontSize: '0.84rem', fontWeight: 600 }}>
                All published insights have named team authors assigned!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {unattributedInsights.map((item) => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>{item.title}</strong>{' '}
                      <code style={{ fontSize: '0.73rem', color: '#64748b' }}>{item.path}</code>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <select
                        value={authorPicks[item.rawId] || ''}
                        onChange={(e) => setAuthorPicks((p) => ({ ...p, [item.rawId]: e.target.value }))}
                        style={{ padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem', backgroundColor: '#ffffff' }}
                      >
                        <option value="">Select Author…</option>
                        {catalog.teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>{m.name} ({m.roleTitle})</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!authorPicks[item.rawId] || busyId === item.rawId}
                        onClick={() => handleAssignAuthor(item)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 11px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        <UserCheck size={13} />
                        <span>{busyId === item.rawId ? 'Saving…' : 'Assign'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', fontWeight: 800, color: '#0f172a' }}>
              Team &amp; Author LinkedIn Verification (`sameAs`)
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
              {catalog.teamMembers.map((m) => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div>
                    <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>{m.name}</strong>{' '}
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>· {m.roleTitle}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      type="url"
                      value={linkedinEdits[m.id] ?? m.linkedinUrl ?? ''}
                      onChange={(e) => setLinkedinEdits((p) => ({ ...p, [m.id]: e.target.value }))}
                      placeholder="https://www.linkedin.com/in/..."
                      style={{ width: '250px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                    />
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleSaveAuthorLinkedin(m)}
                      style={{ padding: '6px 11px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {busyId === m.id ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-view 3: On-Demand AI Citability Analyzer */}
      {subView === 'citability' && (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
              <span>On-Demand AI Citability &amp; Brand Readiness Analyzer</span>
              <InfoTooltip help={FIELD_HELP.citabilityAnalyzer} />
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Tests how clearly an AI assistant (ChatGPT, Perplexity, Claude) can extract what Envint does, who it serves, and concrete verifiable facts from any page.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <select
              value={citeItemId}
              onChange={(e) => setCiteItemId(e.target.value)}
              style={{ flex: 1, minWidth: '260px', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', backgroundColor: '#ffffff' }}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  [{i.contentType}] {i.title} ({i.path})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRunCitability}
              disabled={citeLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '9px 18px', borderRadius: '8px', border: 'none', backgroundColor: '#2F7ABE', color: '#ffffff', fontSize: '0.84rem', fontWeight: 700, cursor: citeLoading ? 'wait' : 'pointer' }}
            >
              {citeLoading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={15} />}
              <span>{citeLoading ? 'Analyzing Citability…' : 'Analyze AI Citability'}</span>
            </button>
          </div>

          {citeError && (
            <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.82rem' }}>
              {citeError}
            </div>
          )}

          {citeResult && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  flexWrap: 'wrap',
                  padding: '14px 16px',
                  borderRadius: '10px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: '240px' }}>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#004E35', flexShrink: 0 }}>
                    {citeResult.citabilityScore}/100
                  </div>
                  <div style={{ flex: 1, fontSize: '0.86rem', color: '#0f172a' }}>
                    <strong>LLM Extraction Verdict:</strong> {citeResult.verdict}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCiteExpanded((v) => !v)}
                  aria-expanded={citeExpanded}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 11px',
                    borderRadius: '7px',
                    border: '1px solid #86efac',
                    backgroundColor: '#ffffff',
                    color: '#065f46',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {citeExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>{citeExpanded ? 'Collapse' : 'Expand Details'}</span>
                </button>
              </div>

              {citeExpanded && (
                <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>What AI Extracts Envint Does</div>
                  <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: '#0f172a' }}>{citeResult.whatEnvintDoes}</p>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Who AI Thinks It Serves</div>
                  <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: '#0f172a' }}>{citeResult.whoItServes}</p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '9px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#15803d', marginBottom: '6px' }}>Quotable Facts Found</div>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.8rem', color: '#334155', lineHeight: 1.55 }}>
                    {citeResult.keyExtractableFacts.map((f, i) => <li key={i}>{f}</li>)}
                  </ul>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '9px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#b45309', marginBottom: '6px' }}>Authority &amp; Clarity Gaps</div>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.8rem', color: '#334155', lineHeight: 1.55 }}>
                    {citeResult.gaps.map((g, i) => <li key={i}>{g}</li>)}
                  </ul>
                </div>
              </div>

              {citeResult.copyPasteImprovements.length > 0 && (
                <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#1e3a8a', marginBottom: '8px' }}>
                    Copy-Pasteable GEO Improvements
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {citeResult.copyPasteImprovements.map((imp, idx) => (
                      <div key={idx} style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #dbeafe' }}>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#2F7ABE' }}>{imp.section}</div>
                        <div style={{ fontSize: '0.81rem', color: '#0f172a', marginTop: '3px' }}>{imp.suggestion}</div>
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
      )}

      {/* Sub-view 4 & 5: llms.txt & robots.txt Editors */}
      {subView === 'llms' && <LlmsTxtEditor initialConfig={llmsConfig} onSaved={onLlmsSaved} />}
      {subView === 'robots' && <RobotsTxtEditor initialConfig={robotsConfig} onSaved={onRobotsSaved} />}

      {/* Inline Quick Fix Drawer launched directly from Priority GEO Issues */}
      <QuickFixDrawer
        item={quickFixItem}
        catalog={catalog}
        onClose={() => setQuickFixItem(null)}
        onSaved={(msg) => onRefreshAudit(msg)}
      />
    </div>
  );
}
