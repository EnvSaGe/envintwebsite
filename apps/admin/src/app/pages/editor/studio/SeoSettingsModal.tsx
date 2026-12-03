'use client';

/**
 * ============================================================================
 * SEO & SOCIAL SETTINGS MODAL (`/pages/editor/studio`)
 * ============================================================================
 * 
 * PURPOSE:
 * Interactive modal allowing editors to audit and configure search engine
 * optimization (SEO) and social media sharing previews (OpenGraph / Twitter).
 * 
 * KEY CAPABILITIES:
 * 1. SEO Title & Description: Real-time character count and length warnings
 *    (60 chars for title, 160 chars for description).
 * 2. Focus Keyphrase Scoring: Checks whether the primary keyword appears in title,
 *    description, and URL slug.
 * 3. Live Google Search Preview: Previews how the page will appear in Google desktop
 *    and mobile search results.
 * 4. Social Sharing Cards (OpenGraph / Twitter): Live Facebook/LinkedIn and Twitter
 *    card previews with custom OG Image URL picker.
 * 5. Advanced Controls: Canonical URL overrides and `noindex` robots directive.
 * ============================================================================
 */

import React, { useState } from 'react';
import type { PageBlockTree } from '@envint/shared';
import {
  Search,
  Share2,
  SlidersHorizontal,
  X,
  Check,
  Link2,
  EyeOff,
  BarChart2,
  Info,
  Target,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';

function extractTreePlainText(tree?: PageBlockTree): string {
  if (!tree?.nodes) return '';
  const parts: string[] = [];
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = tree.nodes[id];
    if (!node) return;
    const low = id.toLowerCase();
    if (!low.includes('cta') && !low.includes('meta')) {
      if (node.type === 'heading' && node.content?.text) {
        parts.push(String(node.content.text).trim());
      } else if (node.type === 'paragraph' || node.type === 'rich-text') {
        const raw = typeof node.content?.html === 'string'
          ? node.content.html
          : String(node.content?.text || '');
        const plain = raw
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&nbsp;/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (plain && !/^connect with our advisory teams/i.test(plain)) {
          parts.push(plain);
        }
      }
    }
    if (Array.isArray(node.children)) {
      for (const childId of node.children) visit(childId);
    }
  };
  for (const rootId of tree.rootIds || []) visit(rootId);
  return parts.join('\n').slice(0, 5500);
}

const SLUG_STOP_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into',
  'of', 'on', 'or', 'the', 'to', 'via', 'with',
]);

function getTitleLengthColor(len: number): string {
  if (len === 0) return '#94a3b8';
  if (len > 60) return '#ef4444';
  if (len >= 45) return '#22c55e';
  return '#f59e0b';
}

function getDescriptionLengthColor(len: number): string {
  if (len === 0) return '#94a3b8';
  if (len > 160) return '#ef4444';
  if (len >= 130) return '#22c55e';
  return '#f59e0b';
}

interface AiSeoSuggestion {
  seo: {
    focusKeyphrase: string;
    seoTitle: string;
    seoDescription: string;
    excerpt?: string;
    reasoning?: string;
  };
  checks?: {
    inTitle: boolean;
    inDescription: boolean;
    inSlug: boolean;
    wordCountOk: boolean;
    titleLenOk: boolean;
    descLenOk: boolean;
    allPassed: boolean;
  };
  meta: {
    provider: 'openrouter' | 'gemini';
    model: string;
    keySlot: number | null;
    fallbackUsed: boolean;
    repaired?: boolean;
    latencyMs: number;
  };
}

export interface SeoSettingsModalProps {
  slug: string;
  pageTitle: string;
  tree?: PageBlockTree;
  seoTitle: string;
  seoDescription: string;
  focusKeyphrase?: string;
  canonicalUrl: string;
  ogImageUrl: string;
  noIndex: boolean;
  onUpdate: (fields: {
    seoTitle?: string;
    seoDescription?: string;
    focusKeyphrase?: string;
    canonicalUrl?: string;
    ogImageUrl?: string;
    noIndex?: boolean;
  }) => void;
  onClose: () => void;
}

export function SeoSettingsModal({
  slug,
  pageTitle,
  tree,
  seoTitle,
  seoDescription,
  focusKeyphrase = '',
  canonicalUrl,
  ogImageUrl,
  noIndex,
  onUpdate,
  onClose,
}: SeoSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'search' | 'social' | 'advanced'>('search');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<AiSeoSuggestion | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [copiedExcerpt, setCopiedExcerpt] = useState(false);

  const handleGenerateSeo = async () => {
    setAiLoading(true);
    setAiError(null);
    setAppliedNotice(null);
    try {
      const contentText = extractTreePlainText(tree);
      const res = await fetch('/api/ai/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          pageTitle,
          currentSeoTitle: seoTitle,
          currentSeoDescription: seoDescription,
          currentFocusKeyphrase: focusKeyphrase,
          contentText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setAiSuggestion(json as AiSeoSuggestion);
    } catch (err: any) {
      setAiError(err?.message || 'Could not generate SEO suggestions. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAllSeo = () => {
    if (!aiSuggestion) return;
    onUpdate({
      focusKeyphrase: aiSuggestion.seo.focusKeyphrase,
      seoTitle: aiSuggestion.seo.seoTitle,
      seoDescription: aiSuggestion.seo.seoDescription,
    });
    setAppliedNotice('Applied all AI SEO fields! Remember to Save or Publish the page.');
    setAiSuggestion(null);
  };

  const cleanKeyphrase = focusKeyphrase.trim().toLowerCase().replace(/\s+/g, ' ');
  const keyphraseWords = cleanKeyphrase ? cleanKeyphrase.split(/\s+/).filter(Boolean) : [];
  const keyphraseWordCount = keyphraseWords.length;
  const isKeyphraseSet = cleanKeyphrase.length > 0;

  // Real-time checks (stop-word aware for URL slugs, exact contiguous match for Title & Description)
  const inTitle = isKeyphraseSet && seoTitle.toLowerCase().replace(/\s+/g, ' ').includes(cleanKeyphrase);
  const inDescription = isKeyphraseSet && seoDescription.toLowerCase().replace(/\s+/g, ' ').includes(cleanKeyphrase);

  const slugClean = slug.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const slugContentWords = keyphraseWords.filter((w) => !SLUG_STOP_WORDS.has(w));
  const wordsForSlugCheck = slugContentWords.length > 0 ? slugContentWords : keyphraseWords;
  const inSlug =
    isKeyphraseSet &&
    (slug === '/' ||
      slugClean.includes(cleanKeyphrase.replace(/[^a-z0-9]+/g, ' ').trim()) ||
      (wordsForSlugCheck.length > 0 && wordsForSlugCheck.every((w) => slugClean.includes(w))));

  const isGoodLength = keyphraseWordCount >= 2 && keyphraseWordCount <= 4;
  const allKeyphraseChecksPassed = inTitle && inDescription && inSlug && isGoodLength;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        backdropFilter: 'blur(6px)',
        padding: '20px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '760px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          color: '#0f172a',
          boxShadow: '0 32px 64px -12px rgba(0,0,0,0.35)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexShrink: 0,
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'rgba(56,189,248,0.15)',
                border: '1px solid rgba(56,189,248,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Search size={16} color="#38bdf8" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: '#f1f5f9' }}>
                SEO &amp; Meta Settings
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '2px 0 0' }}>
                Configure search visibility &amp; social sharing for{' '}
                <strong style={{ color: '#94a3b8' }}>{slug}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close SEO Modal"
            style={{
              color: '#64748b',
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              cursor: 'pointer',
              borderRadius: '8px',
              padding: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Nav */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            flexShrink: 0,
          }}
        >
          {([
            { id: 'search', label: 'Search Engine', icon: Search },
            { id: 'social', label: 'Social Sharing', icon: Share2 },
            { id: 'advanced', label: 'Advanced', icon: SlidersHorizontal },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              style={{
                flex: 1,
                padding: '12px 16px',
                border: 'none',
                borderBottom: activeTab === id ? '2px solid #3079bd' : '2px solid transparent',
                backgroundColor: 'transparent',
                color: activeTab === id ? '#3079bd' : '#64748b',
                fontWeight: activeTab === id ? 700 : 500,
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s',
              }}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '24px' }}>
          {/* SEARCH ENGINE TAB */}
          {activeTab === 'search' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* 1-Click AI SEO Generator */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #0f172a 0%, #162a42 60%, #0b3a2c 100%)',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  color: '#f8fafc',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(16, 185, 129, 0.18)',
                        border: '1px solid rgba(52, 211, 153, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#34d399',
                        flexShrink: 0,
                      }}
                    >
                      <Sparkles size={15} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#ffffff' }}>
                        AI SEO Generator
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: '1px' }}>
                        Reads your page content to craft an optimized Focus Keyphrase, Title (≤60), and Meta Description (≤160).
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateSeo}
                    disabled={aiLoading}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#10b981',
                      color: '#022c22',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: aiLoading ? 'wait' : 'pointer',
                      opacity: aiLoading ? 0.75 : 1,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {aiLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    <span>{aiLoading ? 'Generating…' : aiSuggestion ? 'Regenerate' : 'Generate with AI'}</span>
                  </button>
                </div>

                {aiError && (
                  <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', backgroundColor: 'rgba(239, 68, 68, 0.18)', border: '1px solid rgba(248, 113, 113, 0.35)', color: '#fecaca', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle size={13} />
                    <span>{aiError}</span>
                  </div>
                )}

                {appliedNotice && (
                  <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', backgroundColor: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(52, 211, 153, 0.35)', color: '#a7f3d0', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Check size={13} />
                    <span>{appliedNotice}</span>
                  </div>
                )}

                {aiSuggestion && (
                  <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(148, 163, 184, 0.2)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#6ee7b7' }}>
                        {aiSuggestion.meta.provider === 'openrouter'
                          ? `OpenRouter Free${aiSuggestion.meta.keySlot ? ` #${aiSuggestion.meta.keySlot}` : ''}`
                          : 'Gemini Fallback'}{' '}
                        · {aiSuggestion.meta.model.split('/').pop()} · {(aiSuggestion.meta.latencyMs / 1000).toFixed(1)}s
                        {aiSuggestion.checks?.allPassed ? ' · 6/6 Verified' : ''}
                      </span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setAiSuggestion(null)}
                          style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(148, 163, 184, 0.35)', backgroundColor: 'transparent', color: '#cbd5e1', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyAllSeo}
                          style={{ padding: '4px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#34d399', color: '#022c22', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Check size={12} /> Apply All
                        </button>
                      </div>
                    </div>

                    {aiSuggestion.checks && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[
                          { label: 'In Title', ok: aiSuggestion.checks.inTitle },
                          { label: 'In Description', ok: aiSuggestion.checks.inDescription },
                          { label: 'In URL Slug', ok: aiSuggestion.checks.inSlug },
                          { label: 'Optimal Length', ok: aiSuggestion.checks.titleLenOk && aiSuggestion.checks.descLenOk },
                        ].map((chk) => (
                          <span
                            key={chk.label}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '0.67rem',
                              fontWeight: 600,
                              backgroundColor: chk.ok ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                              color: chk.ok ? '#a7f3d0' : '#fde68a',
                              border: `1px solid ${chk.ok ? 'rgba(52, 211, 153, 0.38)' : 'rgba(251, 191, 36, 0.38)'}`,
                            }}
                          >
                            {chk.ok ? <Check size={10} /> : <AlertCircle size={10} />}
                            {chk.label}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.76rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.06)' }}>
                        <div>
                          <div style={{ fontSize: '0.66rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>Focus Keyphrase</div>
                          <div style={{ color: '#ffffff', fontWeight: 600, marginTop: '2px' }}>{aiSuggestion.seo.focusKeyphrase}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdate({ focusKeyphrase: aiSuggestion.seo.focusKeyphrase })}
                          style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid rgba(52, 211, 153, 0.4)', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#6ee7b7', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
                        >
                          Use
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.06)' }}>
                        <div>
                          <div style={{ fontSize: '0.66rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
                            SEO Title ({aiSuggestion.seo.seoTitle.length}/60)
                          </div>
                          <div style={{ color: '#ffffff', fontWeight: 600, marginTop: '2px' }}>{aiSuggestion.seo.seoTitle}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdate({ seoTitle: aiSuggestion.seo.seoTitle })}
                          style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid rgba(52, 211, 153, 0.4)', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#6ee7b7', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
                        >
                          Use
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.06)' }}>
                        <div>
                          <div style={{ fontSize: '0.66rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
                            Meta Description ({aiSuggestion.seo.seoDescription.length}/160)
                          </div>
                          <div style={{ color: '#e2e8f0', marginTop: '2px', lineHeight: 1.4 }}>{aiSuggestion.seo.seoDescription}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdate({ seoDescription: aiSuggestion.seo.seoDescription })}
                          style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid rgba(52, 211, 153, 0.4)', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#6ee7b7', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
                        >
                          Use
                        </button>
                      </div>

                      {aiSuggestion.seo.excerpt && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.06)' }}>
                          <div>
                            <div style={{ fontSize: '0.66rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
                              Card Excerpt ({aiSuggestion.seo.excerpt.length} chars)
                            </div>
                            <div style={{ color: '#e2e8f0', marginTop: '2px', lineHeight: 1.4 }}>{aiSuggestion.seo.excerpt}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(aiSuggestion.seo.excerpt || '').catch(() => {});
                              setCopiedExcerpt(true);
                              setTimeout(() => setCopiedExcerpt(false), 1800);
                            }}
                            style={{ padding: '4px 8px', borderRadius: '5px', border: '1px solid rgba(52, 211, 153, 0.4)', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#6ee7b7', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
                          >
                            {copiedExcerpt ? 'Copied ✓' : 'Copy'}
                          </button>
                        </div>
                      )}

                      {aiSuggestion.seo.reasoning && (
                        <div style={{ fontSize: '0.71rem', color: '#94a3b8', fontStyle: 'italic' }}>
                          {aiSuggestion.seo.reasoning}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    color: '#64748b',
                    marginBottom: '10px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  Google Search Preview
                </label>
                <div
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '16px 20px',
                    backgroundColor: '#fafafa',
                    fontFamily: 'Arial, sans-serif',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: '#202124',
                      marginBottom: '2px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        background: '#e2e8f0',
                        flexShrink: 0,
                      }}
                    />
                    <span>envintglobal.com</span>
                    <span style={{ color: '#5f6368' }}>
                      › {slug === '/' ? '' : slug.replace(/^\//, '')}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '1.05rem',
                      color: '#1a0dab',
                      lineHeight: 1.3,
                      marginBottom: '4px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {seoTitle || pageTitle || 'Page Title — Envint Global'}
                  </div>
                  <div
                    style={{
                      fontSize: '0.82rem',
                      color: '#4d5156',
                      lineHeight: 1.5,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {seoDescription ||
                      'Add a meta description to explain what this page is about to search engines and users.'}
                  </div>
                </div>
              </div>

              {/* Focus Keyphrase */}
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Target size={15} color="#3079bd" />
                    Focus Keyphrase
                    <span style={{ fontSize: '0.72rem', fontWeight: 400, color: '#64748b' }}>
                      (Target ranking keyword)
                    </span>
                  </label>
                  {isKeyphraseSet && (
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor: allKeyphraseChecksPassed ? '#dcfce7' : '#fef3c7',
                        color: allKeyphraseChecksPassed ? '#15803d' : '#b45309',
                      }}
                    >
                      {allKeyphraseChecksPassed ? 'All Keyphrase Checks Passed' : 'Needs Optimization'}
                    </span>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="e.g. sustainability reporting, carbon accounting software"
                    value={focusKeyphrase}
                    onChange={(e) => onUpdate({ focusKeyphrase: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      backgroundColor: '#ffffff',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                      fontWeight: 500,
                      color: '#0f172a',
                    }}
                  />
                </div>

                {isKeyphraseSet ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {/* In Title */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        backgroundColor: inTitle ? '#ecfdf5' : '#fff1f2',
                        border: `1px solid ${inTitle ? '#a7f3d0' : '#fecdd3'}`,
                        color: inTitle ? '#047857' : '#be123c',
                      }}
                    >
                      {inTitle ? <Check size={12} /> : <X size={12} />}
                      In SEO Title
                    </div>

                    {/* In Description */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        backgroundColor: inDescription ? '#ecfdf5' : '#fff1f2',
                        border: `1px solid ${inDescription ? '#a7f3d0' : '#fecdd3'}`,
                        color: inDescription ? '#047857' : '#be123c',
                      }}
                    >
                      {inDescription ? <Check size={12} /> : <X size={12} />}
                      In Meta Description
                    </div>

                    {/* In URL slug */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        backgroundColor: inSlug ? '#ecfdf5' : '#fff1f2',
                        border: `1px solid ${inSlug ? '#a7f3d0' : '#fecdd3'}`,
                        color: inSlug ? '#047857' : '#be123c',
                      }}
                    >
                      {inSlug ? <Check size={12} /> : <X size={12} />}
                      In URL Slug
                    </div>

                    {/* Word count */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        backgroundColor: isGoodLength ? '#ecfdf5' : '#fefce8',
                        border: `1px solid ${isGoodLength ? '#a7f3d0' : '#fef08a'}`,
                        color: isGoodLength ? '#047857' : '#854d0e',
                      }}
                    >
                      {isGoodLength ? <Check size={12} /> : <Info size={12} />}
                      {keyphraseWordCount} {keyphraseWordCount === 1 ? 'word' : 'words'}{' '}
                      {isGoodLength ? '(Good length)' : '(Recommend 2–4 words)'}
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.74rem', color: '#64748b', margin: 0, lineHeight: 1.4 }}>
                    💡 Set the exact phrase you want this page to rank for. We&apos;ll check if it appears in your title, description, and URL slug in real time.
                  </p>
                )}
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px',
                  }}
                >
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                    SEO Page Title{' '}
                    <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                      (browser tab &amp; Google)
                    </span>
                  </label>
                  <span
                    style={{
                      fontSize: '0.73rem',
                      color: getTitleLengthColor(seoTitle.length),
                      fontWeight: 600,
                    }}
                  >
                    {seoTitle.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  placeholder={`${pageTitle} — Envint Global`}
                  value={seoTitle}
                  onChange={(e) => onUpdate({ seoTitle: e.target.value })}
                  maxLength={80}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: `1px solid ${seoTitle.length > 60 ? '#fca5a5' : '#cbd5e1'}`,
                    fontSize: '0.88rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
                <div
                  style={{
                    marginTop: '6px',
                    height: '3px',
                    borderRadius: '999px',
                    backgroundColor: '#e2e8f0',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min((seoTitle.length / 60) * 100, 100)}%`,
                      backgroundColor: getTitleLengthColor(seoTitle.length),
                      transition: 'width 0.2s',
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.73rem', color: '#94a3b8', margin: '4px 0 0' }}>
                  Ideal: 45–60 characters. Longer titles get truncated in search results.
                </p>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px',
                  }}
                >
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>
                    Meta Description{' '}
                    <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                      (search result snippet)
                    </span>
                  </label>
                  <span
                    style={{
                      fontSize: '0.73rem',
                      color: getDescriptionLengthColor(seoDescription.length),
                      fontWeight: 600,
                    }}
                  >
                    {seoDescription.length}/160
                  </span>
                </div>
                <textarea
                  rows={3}
                  placeholder="Write a concise, compelling description that tells searchers what this page offers..."
                  value={seoDescription}
                  onChange={(e) => onUpdate({ seoDescription: e.target.value })}
                  maxLength={200}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: `1px solid ${seoDescription.length > 160 ? '#fca5a5' : '#cbd5e1'}`,
                    fontSize: '0.88rem',
                    resize: 'vertical',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    lineHeight: 1.5,
                  }}
                />
                <div
                  style={{
                    marginTop: '6px',
                    height: '3px',
                    borderRadius: '999px',
                    backgroundColor: '#e2e8f0',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min((seoDescription.length / 160) * 100, 100)}%`,
                      backgroundColor: getDescriptionLengthColor(seoDescription.length),
                      transition: 'width 0.2s',
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.73rem', color: '#94a3b8', margin: '4px 0 0' }}>
                  Ideal: 130–160 characters. Google may replace this with page content if it&apos;s not relevant.
                </p>
              </div>
            </div>
          )}

          {/* SOCIAL SHARING TAB */}
          {activeTab === 'social' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    color: '#64748b',
                    marginBottom: '10px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  Social Card Preview (LinkedIn / Twitter / WhatsApp)
                </label>
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    maxWidth: '500px',
                  }}
                >
                  {ogImageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ogImageUrl}
                      alt="OG Preview"
                      style={{
                        width: '100%',
                        height: '200px',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '200px',
                        backgroundColor: '#1e293b',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                      }}
                    >
                      <Share2 size={32} color="#475569" />
                      <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                        Add an OG image URL below to preview
                      </span>
                    </div>
                  )}
                  <div
                    style={{
                      padding: '14px 16px',
                      backgroundColor: '#ffffff',
                      borderTop: '1px solid #e2e8f0',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.68rem',
                        color: '#94a3b8',
                        textTransform: 'uppercase',
                        marginBottom: '4px',
                      }}
                    >
                      ENVINTGLOBAL.COM
                    </div>
                    <div
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 700,
                        color: '#0f172a',
                        lineHeight: 1.3,
                        marginBottom: '4px',
                      }}
                    >
                      {seoTitle || pageTitle || 'Page Title'}
                    </div>
                    <div
                      style={{
                        fontSize: '0.78rem',
                        color: '#64748b',
                        lineHeight: 1.4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                      }}
                    >
                      {seoDescription || 'Add a meta description to see it here.'}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: '6px',
                  }}
                >
                  Open Graph Image URL{' '}
                  <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                    (recommended: 1200×630 px)
                  </span>
                </label>
                <input
                  type="url"
                  placeholder="https://envintglobal.com/images/og-cover.jpg"
                  value={ogImageUrl}
                  onChange={(e) => onUpdate({ ogImageUrl: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
                <p style={{ fontSize: '0.73rem', color: '#94a3b8', margin: '6px 0 0' }}>
                  This image appears when your page is shared on LinkedIn, Twitter, WhatsApp, and other platforms. If blank, the site-wide default OG image is used.
                </p>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  backgroundColor: '#eff6ff',
                  borderRadius: '8px',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  gap: '10px',
                  alignItems: 'flex-start',
                }}
              >
                <Info size={15} color="#3b82f6" style={{ flexShrink: 0, marginTop: '1px' }} />
                <p style={{ fontSize: '0.78rem', color: '#1d4ed8', margin: 0, lineHeight: 1.5 }}>
                  The <strong>SEO Page Title</strong> and <strong>Meta Description</strong> set on the &ldquo;Search Engine&rdquo; tab are also used as the OG title and description for social sharing.
                </p>
              </div>
            </div>
          )}

          {/* ADVANCED TAB */}
          {activeTab === 'advanced' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: '6px',
                  }}
                >
                  Canonical URL{' '}
                  <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                    (optional — prevents duplicate content)
                  </span>
                </label>
                <div style={{ position: 'relative' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#94a3b8',
                    }}
                  >
                    <Link2 size={15} />
                  </div>
                  <input
                    type="url"
                    placeholder="https://envintglobal.com/page-slug"
                    value={canonicalUrl}
                    onChange={(e) => onUpdate({ canonicalUrl: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 14px 10px 36px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.73rem', color: '#94a3b8', margin: '6px 0 0' }}>
                  Leave blank to use the default URL. Set this only if the same content appears at multiple URLs.
                </p>
              </div>

              <div
                style={{
                  padding: '18px 20px',
                  borderRadius: '10px',
                  border: `2px solid ${noIndex ? '#fca5a5' : '#e2e8f0'}`,
                  backgroundColor: noIndex ? '#fff5f5' : '#fafafa',
                  transition: 'all 0.2s',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '16px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '4px',
                      }}
                    >
                      <EyeOff size={15} color={noIndex ? '#ef4444' : '#64748b'} />
                      <span
                        style={{
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          color: noIndex ? '#ef4444' : '#334155',
                        }}
                      >
                        Block search engines (noindex)
                      </span>
                    </div>
                    <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0, lineHeight: 1.5 }}>
                      When enabled, this page will <strong>not appear</strong> in Google, Bing, or other search engines.
                    </p>
                    {noIndex && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px 12px',
                          backgroundColor: '#fee2e2',
                          borderRadius: '6px',
                          border: '1px solid #fca5a5',
                          fontSize: '0.75rem',
                          color: '#b91c1c',
                          fontWeight: 600,
                        }}
                      >
                        ⚠️ This page is currently hidden from search engines.
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdate({ noIndex: !noIndex })}
                    aria-label="Toggle noIndex"
                    style={{
                      width: '48px',
                      height: '26px',
                      borderRadius: '999px',
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: noIndex ? '#ef4444' : '#d1d5db',
                      position: 'relative',
                      flexShrink: 0,
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        top: '3px',
                        left: noIndex ? 'calc(100% - 23px)' : '3px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        backgroundColor: '#ffffff',
                        transition: 'left 0.2s',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                      }}
                    />
                  </button>
                </div>
              </div>

              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#475569',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <BarChart2 size={14} color="#3079bd" />
                  SEO Checklist
                </div>
                {[
                  {
                    label: 'Focus keyphrase defined',
                    ok: isKeyphraseSet,
                  },
                  ...(isKeyphraseSet
                    ? [
                        {
                          label: 'Keyphrase in SEO Title',
                          ok: inTitle,
                        },
                        {
                          label: 'Keyphrase in Meta Description',
                          ok: inDescription,
                        },
                        {
                          label: 'Keyphrase in URL slug',
                          ok: inSlug,
                        },
                      ]
                    : []),
                  {
                    label: 'SEO Title set (≤60 chars)',
                    ok: seoTitle.length > 0 && seoTitle.length <= 60,
                  },
                  {
                    label: 'Title in ideal range (50–60 chars)',
                    ok: seoTitle.length >= 50 && seoTitle.length <= 60,
                  },
                  { label: 'Meta description set', ok: seoDescription.length > 0 },
                  {
                    label: 'Description in ideal range (140–160 chars)',
                    ok: seoDescription.length >= 140 && seoDescription.length <= 160,
                  },
                  { label: 'OG image configured', ok: ogImageUrl.startsWith('http') },
                  { label: 'Page is indexed by search engines', ok: !noIndex },
                ].map(({ label, ok }) => (
                  <div
                    key={label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '7px',
                    }}
                  >
                    <div
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        backgroundColor: ok ? '#dcfce7' : '#fee2e2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {ok ? <Check size={10} color="#16a34a" /> : <X size={10} color="#dc2626" />}
                    </div>
                    <span style={{ fontSize: '0.78rem', color: ok ? '#15803d' : '#64748b' }}>
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexShrink: 0,
            backgroundColor: '#f8fafc',
          }}
        >
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Changes apply when you <strong>Save Draft</strong> or <strong>Publish</strong>.
          </span>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 18px',
                borderRadius: '7px',
                backgroundColor: '#f1f5f9',
                color: '#475569',
                fontSize: '0.85rem',
                fontWeight: 600,
                border: '1px solid #e2e8f0',
                cursor: 'pointer',
              }}
            >
              Close
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 22px',
                borderRadius: '7px',
                background: 'linear-gradient(135deg, #004E35 0%, #006648 100%)',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Check size={14} />
              Apply SEO Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
