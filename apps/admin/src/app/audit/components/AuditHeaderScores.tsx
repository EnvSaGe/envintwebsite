'use client';

import React from 'react';
import {
  ShieldCheck,
  RefreshCw,
  FileSearch,
  Link2,
  Bot,
  Globe2,
  Cpu,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AuditReport } from '@/lib/audit/types';
import { InfoTooltip } from './FieldTooltip';

export type CommandTabId = 'seo' | 'links' | 'aeo' | 'geo' | 'technical';

interface AuditHeaderScoresProps {
  report: AuditReport | null;
  running: boolean;
  activeTab: CommandTabId;
  summaryExpanded: boolean;
  onToggleSummary: () => void;
  onSelectTab: (tab: CommandTabId) => void;
  onRunAudit: () => void;
}

function scoreColor(score: number): string {
  if (score >= 85) return '#15803d';
  if (score >= 65) return '#d97706';
  return '#dc2626';
}

function scoreBg(score: number): string {
  if (score >= 85) return '#f0fdf4';
  if (score >= 65) return '#fffbeb';
  return '#fef2f2';
}

function scoreLabel(score: number): string {
  if (score >= 85) return 'Healthy';
  if (score >= 65) return 'Needs Attention';
  return 'Action Needed';
}

export function AuditHeaderScores({
  report,
  running,
  activeTab,
  summaryExpanded,
  onToggleSummary,
  onSelectTab,
  onRunAudit,
}: AuditHeaderScoresProps) {
  const scores = report?.summary.scores;
  const overall = scores?.overall ?? 0;

  const pillars: Array<{
    id: CommandTabId;
    label: string;
    score: number | null;
    sub: string;
    icon: typeof FileSearch;
  }> = [
    {
      id: 'seo',
      label: 'On-Page SEO',
      score: scores ? scores.seo : null,
      sub: report
        ? `${report.summary.missingSeoCount} flags · ${report.summary.duplicateMetaCount} dupes`
        : 'Titles, meta, headings, alt',
      icon: FileSearch,
    },
    {
      id: 'links',
      label: 'Links & Redirects',
      score: scores ? scores.links : null,
      sub: report
        ? `${report.summary.brokenLinksCount} 404s · ${report.summary.redirectedLinksCount} 301s · ${report.summary.open404Count} logs`
        : '404s, 301s, orphans, redirects',
      icon: Link2,
    },
    {
      id: 'aeo',
      label: 'AEO & Schema',
      score: scores ? scores.aeo : null,
      sub: report
        ? `${report.summary.missingAeoCount} AEO gaps · ${report.summary.schemaErrorCount} schema errors`
        : 'Quick answers, FAQs, JSON-LD',
      icon: Bot,
    },
    {
      id: 'geo',
      label: 'GEO & AI Visibility',
      score: scores ? scores.geo : null,
      sub: report
        ? `${report.geoTelemetry.totalAiBotCrawls} AI crawls · ${report.geoTelemetry.totalAiReferrals} referrals`
        : 'llms.txt, robots, E-E-A-T',
      icon: Globe2,
    },
    {
      id: 'technical',
      label: 'Technical & Index',
      score: scores ? scores.technical : null,
      sub: report
        ? `${report.sitemapValidation.totalUrls} sitemap URLs · ${report.summary.oversizedMediaCount} heavy media`
        : 'Sitemap, media, IndexNow',
      icon: Cpu,
    },
  ];

  return (
    <div style={{ marginBottom: '22px' }}>
      {/* Top Executive Title + Action Row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h1
            style={{
              fontSize: '1.75rem',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: '#0f172a',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <ShieldCheck size={28} color="#004E35" />
            <span>Website Health, Search &amp; AI Visibility Hub</span>
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.88rem', margin: '5px 0 0' }}>
            One self-hosted workspace to keep <strong>envintglobal.com</strong> healthy on Google, Bing, ChatGPT &amp; Perplexity — fix titles, broken links, FAQs, redirects, and indexing with zero coding.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {report?.summary.auditedAt && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.78rem',
                color: '#475569',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                padding: '7px 12px',
                borderRadius: '8px',
              }}
            >
              <Clock size={13} color="#64748b" />
              <span>
                Last audited {new Date(report.summary.auditedAt).toLocaleString()}
                {report.summary.durationMs ? ` (${(report.summary.durationMs / 1000).toFixed(1)}s)` : ''}
              </span>
            </span>
          )}

          {report && (
            <button
              type="button"
              onClick={onToggleSummary}
              aria-expanded={summaryExpanded}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 13px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                backgroundColor: summaryExpanded ? '#f1f5f9' : '#ffffff',
                color: '#0f172a',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {summaryExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span>{summaryExpanded ? 'Collapse Summary' : 'Expand Summary'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRunAudit}
            disabled={running}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '9px',
              border: 'none',
              backgroundColor: '#004E35',
              color: '#ffffff',
              fontSize: '0.86rem',
              fontWeight: 700,
              cursor: running ? 'wait' : 'pointer',
              opacity: running ? 0.78 : 1,
              boxShadow: '0 4px 12px rgba(0, 78, 53, 0.2)',
            }}
          >
            <RefreshCw size={15} style={{ animation: running ? 'spin 1s linear infinite' : 'none' }} />
            <span>{running ? 'Running Full Site Audit…' : 'Run Full Audit'}</span>
          </button>
        </div>
      </div>

      {/* Executive Health Banner: Compact Headline Bar when collapsed, Full Gauge + 5 Pillar Scorecards when expanded */}
      {!summaryExpanded && report ? (
        <div
          onClick={onToggleSummary}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleSummary();
            }
          }}
          style={{
            background: 'linear-gradient(135deg, #003D32 0%, #004E35 65%, #0c5d56 100%)',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0, 61, 50, 0.14)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'baseline',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: 'rgba(255,255,255,0.14)',
                fontWeight: 800,
                fontSize: '0.9rem',
              }}
            >
              <span>Overall {overall}/100</span>
            </span>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f8fafc' }}>
              {report.summary.healthyCount}/{report.summary.totalChecked} pages healthy · {report.summary.brokenLinksCount} broken links · {report.summary.missingAeoCount} AEO gaps
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {pillars.map((p) => (
              <span
                key={p.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTab(p.id);
                }}
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: activeTab === p.id ? '#ffffff' : 'rgba(255,255,255,0.12)',
                  color: activeTab === p.id ? '#004E35' : '#e2e8f0',
                }}
              >
                {p.label.split(' ')[0]} {p.score ?? '—'}
              </span>
            ))}
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#8FD3FF', marginLeft: '4px' }}>
              Details ↓
            </span>
          </div>
        </div>
      ) : (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(200px, 230px) 1fr',
          gap: '14px',
          alignItems: 'stretch',
        }}
      >
        {/* Overall Score Card */}
        <div
          style={{
            background: 'linear-gradient(140deg, #003D32 0%, #004E35 65%, #0c5d56 100%)',
            color: '#ffffff',
            borderRadius: '14px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 8px 24px rgba(0, 61, 50, 0.16)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#8FD3FF' }}>
            <span>Overall Site Health</span>
            <InfoTooltip
              size={12}
              help={{
                title: 'How Overall Health Score Works',
                whatItIs: 'Weighted average of all 5 pillars: Search Basics (SEO), Links & 404s, AI Answers (AEO), AI Visibility (GEO), and Technical Indexing.',
                whenToUse: '85–100 = Healthy (Green) · 65–84 = Needs Attention (Amber) · Below 65 = Action Needed (Red). Click any pillar card to jump straight to its fixes.',
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', margin: '6px 0' }}>
            <span style={{ fontSize: '2.5rem', fontWeight: 800, lineHeight: 1 }}>
              {scores ? overall : '—'}
            </span>
            {scores && <span style={{ fontSize: '0.95rem', opacity: 0.75 }}>/ 100</span>}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.82)' }}>
            {report
              ? `${report.summary.healthyCount} clean / ${report.summary.totalChecked} audited items`
              : 'Click Run Full Audit to scan'}
          </div>
        </div>

        {/* 5 Pillar Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '12px',
          }}
        >
          {pillars.map((p) => {
            const Icon = p.icon;
            const active = activeTab === p.id;
            const c = p.score !== null ? scoreColor(p.score) : '#64748b';
            const bg = p.score !== null ? scoreBg(p.score) : '#f8fafc';
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectTab(p.id)}
                style={{
                  textAlign: 'left',
                  backgroundColor: '#ffffff',
                  border: active ? '2px solid #004E35' : '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '15px 16px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '8px',
                  boxShadow: active ? '0 6px 18px rgba(0, 78, 53, 0.12)' : '0 1px 2px rgba(15,23,42,0.03)',
                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>{p.label}</span>
                  <span
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '8px',
                      backgroundColor: active ? '#004E35' : bg,
                      color: active ? '#ffffff' : c,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={15} />
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px' }}>
                    <span style={{ fontSize: '1.55rem', fontWeight: 800, color: c, lineHeight: 1 }}>
                      {p.score !== null ? p.score : '—'}
                    </span>
                    {p.score !== null && <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>/100</span>}
                  </div>
                  {p.score !== null && (
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor: bg,
                        color: c,
                      }}
                    >
                      {scoreLabel(p.score)}
                    </span>
                  )}
                </div>

                <div style={{ fontSize: '0.72rem', color: '#64748b', lineHeight: 1.35 }}>{p.sub}</div>
              </button>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}
