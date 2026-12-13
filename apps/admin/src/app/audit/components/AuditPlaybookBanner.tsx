'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Sparkles,
  FileSearch,
  Link2,
  Bot,
  Globe2,
  Cpu,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { AuditReport } from '@/lib/audit/types';
import type { CommandTabId } from './AuditHeaderScores';

interface AuditPlaybookBannerProps {
  report: AuditReport | null;
  open: boolean;
  onToggle: () => void;
  onSelectTab: (tab: CommandTabId) => void;
}

const PILLAR_GUIDES: Array<{
  tab: CommandTabId;
  icon: typeof FileSearch;
  plainName: string;
  acronym: string;
  whatItIs: string;
  whenToUse: string;
  cta: string;
  accent: string;
}> = [
  {
    tab: 'seo',
    icon: FileSearch,
    plainName: 'Google Search Basics',
    acronym: 'On-Page SEO',
    whatItIs: 'Controls how Envint pages look on Google search results — titles, descriptions, headings, cover images, and categories.',
    whenToUse: 'Use after publishing a new article or whenever pages are missing Google titles, descriptions, or images.',
    cta: 'Fix Search Basics',
    accent: '#004E35',
  },
  {
    tab: 'links',
    icon: Link2,
    plainName: 'Broken Links & Redirects',
    acronym: 'Links & 404s',
    whatItIs: 'Finds dead links visitors click on, forwards old URLs to new pages (301 redirects), and highlights pages with no links pointing to them.',
    whenToUse: 'Use whenever you rename/delete a page, notice 404 errors, or want to fix broken internal/external links in one click.',
    cta: 'Fix Links & 404s',
    accent: '#2F7ABE',
  },
  {
    tab: 'aeo',
    icon: Bot,
    plainName: 'AI Answers & FAQs',
    acronym: 'AEO & Schema',
    whatItIs: 'Adds crisp 40–60 word Quick Answers and structured FAQs so Google AI Overviews, Siri, and ChatGPT quote Envint directly.',
    whenToUse: 'Use on key service pages, Enviki guides, and case studies you want appearing in Google AI answer boxes.',
    cta: 'Add Quick Answers & FAQs',
    accent: '#7c3aed',
  },
  {
    tab: 'geo',
    icon: Globe2,
    plainName: 'AI Search Visibility & Trust',
    acronym: 'GEO & E-E-A-T',
    whatItIs: 'Tracks how ChatGPT, Perplexity & Claude read Envint, lets you edit our AI directory (/llms.txt), and connects articles to real Envint authors.',
    whenToUse: 'Use monthly to check AI traffic, test how AI describes Envint, and assign named authors with LinkedIn profiles.',
    cta: 'Check AI Visibility',
    accent: '#0f766e',
  },
  {
    tab: 'technical',
    icon: Cpu,
    plainName: 'Search Console, LinkedIn, Indexing & Media',
    acronym: 'Technical, Social & History',
    whatItIs: 'Shows live Google, Bing & LinkedIn traffic/campaigns, lets you build trackable LinkedIn post links with live card previews, pushes updates via IndexNow, and fixes missing image alt text.',
    whenToUse: 'Use to check Google/Bing/LinkedIn traffic, create trackable LinkedIn links before posting, notify Bing & ChatGPT Search of updates, or export CSV/JSON reports.',
    cta: 'Open Search, LinkedIn & Indexing',
    accent: '#b45309',
  },
];

export function AuditPlaybookBanner({
  report,
  open,
  onToggle,
  onSelectTab,
}: AuditPlaybookBannerProps) {
  const [expandedPillar, setExpandedPillar] = useState<CommandTabId | null>(null);

  const priorityActions = useMemo(() => {
    if (!report) return [];
    const actions: Array<{
      id: string;
      tab: CommandTabId;
      severity: 'high' | 'medium' | 'good';
      title: string;
      explanation: string;
      cta: string;
    }> = [];

    if (report.summary.brokenLinksCount > 0 || report.summary.open404Count > 0) {
      actions.push({
        id: 'links',
        tab: 'links',
        severity: 'high',
        title: `Repair ${report.summary.brokenLinksCount} broken link(s) & ${report.summary.open404Count} visitor 404 hit(s)`,
        explanation: 'Dead links hurt visitor trust and Google rankings. Fix or redirect them in one click without touching code.',
        cta: 'Fix Links Now',
      });
    }

    if (report.summary.missingSeoCount > 0 || report.summary.duplicateMetaCount > 0) {
      actions.push({
        id: 'seo',
        tab: 'seo',
        severity: 'high',
        title: `Clean up ${report.summary.missingSeoCount} SEO flag(s) & ${report.summary.duplicateMetaCount} duplicate title/description(s)`,
        explanation: 'Use "Bulk AI Fix" to automatically write Google-ready titles and descriptions across up to 20 pages at once.',
        cta: 'Open Bulk AI SEO Fix',
      });
    }

    if (report.summary.missingAeoCount > 0) {
      actions.push({
        id: 'aeo',
        tab: 'aeo',
        severity: 'medium',
        title: `Add AI Quick Answers & FAQs to ${report.summary.missingAeoCount} key page(s)`,
        explanation: 'Helps Google AI Overviews, Perplexity, and ChatGPT quote Envint verbatim as the ESG authority.',
        cta: 'Generate AEO FAQs',
      });
    }

    if (report.summary.oversizedMediaCount > 0) {
      actions.push({
        id: 'technical',
        tab: 'technical',
        severity: 'medium',
        title: `Review ${report.summary.oversizedMediaCount} heavy image(s) & generate missing image alt text`,
        explanation: 'Descriptive image alt text improves accessibility and Google Image rankings — AI can draft them in seconds.',
        cta: 'Open Media Hygiene',
      });
    }

    if (actions.length === 0) {
      actions.push({
        id: 'healthy',
        tab: 'geo',
        severity: 'good',
        title: 'Site health looks strong! Check AI Search Visibility & live Google/Bing rankings',
        explanation: 'Run an AI Citability check on a flagship service page or inspect live clicks in Tab 5.',
        cta: 'Check AI Visibility',
      });
    }

    return actions.slice(0, 3);
  }, [report]);

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #dbeafe',
        borderRadius: '12px',
        marginBottom: '18px',
        overflow: 'hidden',
        boxShadow: '0 2px 8px rgba(47, 122, 190, 0.06)',
      }}
    >
      {/* Always-visible compact 1-line bar */}
      <div
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
        style={{
          padding: '11px 16px',
          background: 'linear-gradient(90deg, #eff6ff 0%, #f0fdf4 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '250px' }}>
          <span
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              backgroundColor: '#004E35',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BookOpen size={15} />
          </span>
          <div style={{ fontSize: '0.83rem', color: '#0f172a', lineHeight: 1.35 }}>
            <strong>Quick-Start Playbook &amp; Plain-English Guide:</strong>{' '}
            <span style={{ color: '#475569' }}>
              Not sure what SEO, AEO, or GEO means — or what to fix first? Expand for plain-English guides &amp; 1-click priorities.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-expanded={open}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '6px 12px',
            borderRadius: '999px',
            border: '1px solid #93c5fd',
            backgroundColor: '#ffffff',
            color: '#1d4ed8',
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>{open ? 'Close Playbook' : 'Open Plain-English Guide'}</span>
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Expanded Body: Smart Priority Actions + Expandable 5-Tab Plain-English Guide */}
      {open && (
        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '18px', borderTop: '1px solid #e2e8f0' }}>
          {/* Part 1: Recommended Top Actions Today */}
          {priorityActions.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#004E35', marginBottom: '10px' }}>
                <Sparkles size={14} />
                <span>What Should You Fix First? (Top Priorities Based on Your Latest Scan)</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                {priorityActions.map((act) => (
                  <div
                    key={act.id}
                    style={{
                      padding: '14px 16px',
                      borderRadius: '10px',
                      backgroundColor: act.severity === 'high' ? '#fffbeb' : act.severity === 'good' ? '#f0fdf4' : '#f8fafc',
                      border: `1px solid ${act.severity === 'high' ? '#fde68a' : act.severity === 'good' ? '#bbf7d0' : '#e2e8f0'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
                        {act.severity === 'good' ? (
                          <CheckCircle2 size={15} color="#15803d" />
                        ) : (
                          <AlertTriangle size={15} color={act.severity === 'high' ? '#d97706' : '#2F7ABE'} />
                        )}
                        <span>{act.title}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.76rem', color: '#475569', lineHeight: 1.5 }}>
                        {act.explanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab(act.tab);
                        onToggle();
                      }}
                      style={{
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 12px',
                        borderRadius: '7px',
                        border: 'none',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <span>{act.cta}</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Part 2: Plain-English Guide to All 5 Tabs (Expandable Cards) */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', marginBottom: '10px' }}>
              What Each Section Does (Click Any Card to Expand)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
              {PILLAR_GUIDES.map((g, index) => {
                const Icon = g.icon;
                const isOpen = expandedPillar === g.tab;
                return (
                  <div
                    key={g.tab}
                    style={{
                      border: `1px solid ${isOpen ? g.accent : '#e2e8f0'}`,
                      borderRadius: '10px',
                      backgroundColor: '#ffffff',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div
                      onClick={() => setExpandedPillar(isOpen ? null : g.tab)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedPillar(isOpen ? null : g.tab);
                        }
                      }}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', cursor: 'pointer' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                        <span
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            backgroundColor: `${g.accent}14`,
                            color: g.accent,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={15} />
                        </span>
                        <div>
                          <div style={{ fontSize: '0.83rem', fontWeight: 800, color: '#0f172a' }}>
                            {index + 1}. {g.plainName}
                          </div>
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: g.accent }}>
                            {g.acronym}
                          </div>
                        </div>
                      </div>
                      {isOpen ? <ChevronUp size={15} color="#64748b" /> : <ChevronDown size={15} color="#64748b" />}
                    </div>

                    {isOpen ? (
                      <div style={{ paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.76rem', color: '#475569', lineHeight: 1.5 }}>
                        <div>
                          <strong style={{ color: '#0f172a' }}>What it is:</strong> {g.whatItIs}
                        </div>
                        <div>
                          <strong style={{ color: '#0f172a' }}>When to use it:</strong> {g.whenToUse}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTab(g.tab);
                            onToggle();
                          }}
                          style={{
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '5px 11px',
                            borderRadius: '7px',
                            border: 'none',
                            backgroundColor: g.accent,
                            color: '#ffffff',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            marginTop: '3px',
                          }}
                        >
                          <span>{g.cta}</span>
                          <ArrowRight size={12} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.74rem', color: '#64748b', lineHeight: 1.4 }}>
                        {g.whatItIs}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Part 3: 30-Second Glossary (SEO vs AEO vs GEO) */}
          <div style={{ padding: '12px 14px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', fontSize: '0.76rem', color: '#475569' }}>
            <div>
              <strong style={{ color: '#004E35' }}>SEO (Search Engine Optimization):</strong> Helps people find Envint on traditional <strong>Google &amp; Bing</strong> search results.
            </div>
            <div>
              <strong style={{ color: '#7c3aed' }}>AEO (Answer Engine Optimization):</strong> Formats short answers &amp; FAQs so <strong>Google AI Overviews &amp; voice search</strong> quote Envint directly.
            </div>
            <div>
              <strong style={{ color: '#0f766e' }}>GEO (Generative Engine Optimization):</strong> Helps <strong>ChatGPT, Perplexity &amp; Claude</strong> accurately understand, trust, and recommend Envint.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
