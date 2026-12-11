'use client';

import React, { useMemo, useState } from 'react';
import {
  Bot,
  Sparkles,
  Users,
  FileCode2,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  UserCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { LlmsConfig, RobotsConfig } from '@envint/shared';
import type { AuditedContentItem, EndpointHealthSummary, GeoTelemetrySummary } from '@/lib/audit/types';
import type { AuditReferenceCatalog } from '../actions';
import { assignInsightAuthor, quickUpdateAuthorProfile } from '../aeo-geo-actions';
import { LlmsTxtEditor } from './LlmsTxtEditor';
import { RobotsTxtEditor } from './RobotsTxtEditor';
import { TabGuideCard } from './TabGuideCard';

type GeoSubView = 'telemetry' | 'eeat' | 'citability' | 'llms' | 'robots';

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
  onRefreshAudit,
}: GeoAiVisibilityTabProps) {
  const [subView, setSubView] = useState<GeoSubView>('telemetry');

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
              { label: '/llms.txt Endpoint', ep: endpoints.llmsTxt },
              { label: '/llms-full.txt Endpoint', ep: endpoints.llmsFullTxt },
              { label: '/robots.txt Endpoint', ep: endpoints.robotsTxt },
            ].map(({ label, ep }) => (
              <div key={label} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '11px', padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a' }}>{label}</span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', backgroundColor: ep.ok ? '#ecfdf5' : '#fef2f2', color: ep.ok ? '#065f46' : '#b91c1c' }}>
                    {ep.ok ? `HTTP ${ep.status || 200}` : ep.status ? `HTTP ${ep.status}` : 'Check'}
                  </span>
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
              <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', fontWeight: 800, color: '#0f172a' }}>
                AI Bot Crawl Activity (Last {telemetry.windowDays} Days)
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
              <h3 style={{ margin: '0 0 10px', fontSize: '0.94rem', fontWeight: 800, color: '#0f172a' }}>
                AI Search Referral Traffic (Last {telemetry.windowDays} Days)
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

          {/* Priority Queue: AI-Crawled Pages With Open Issues */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.94rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <AlertTriangle size={16} color="#d97706" />
              <span>Highest-Priority GEO Fixes: Actively AI-Crawled Pages With Open Issues ({crawledWithIssues.length})</span>
            </h3>
            {crawledWithIssues.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: '#15803d', padding: '10px 0' }}>
                <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                No actively AI-crawled pages currently have critical or warning health issues.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                {crawledWithIssues.slice(0, 15).map((item) => (
                  <div key={item.id} style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>{item.title}</strong>{' '}
                      <code style={{ fontSize: '0.73rem', color: '#64748b' }}>{item.path}</code>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e' }}>
                      {item.aiCrawlCount30d} AI crawls · {item.issues.length} issue(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-view 2: Quick E-E-A-T Fixer */}
      {subView === 'eeat' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', fontWeight: 800, color: '#0f172a' }}>
              Unattributed Insights ({unattributedInsights.length})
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
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
              On-Demand AI Citability &amp; Brand Readiness Analyzer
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
    </div>
  );
}
