'use client';

import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Tags,
  Link2,
  Check,
  Plus,
  Copy,
  ExternalLink,
  AlertCircle,
  X,
} from 'lucide-react';

export interface SuggestedInternalLink {
  type: 'case-study' | 'insight';
  slug: string;
  path: string;
  url: string;
  title: string;
  anchorText: string;
  reason: string;
}

interface ContentAssistResponse {
  suggestions: {
    categories: string[];
    tags: string[];
    internalLinks: SuggestedInternalLink[];
    reasoning?: string;
  };
  meta: {
    provider: 'openrouter' | 'gemini';
    model: string;
    keySlot: number | null;
    fallbackUsed: boolean;
    latencyMs: number;
  };
}

export interface AiContentAssistPanelProps {
  /** Unique key representing the edited item; resets preview when switching items */
  itemKey: string;
  contentType: 'insight' | 'case-study';
  slug: string;
  title: string;
  summary: string;
  contentHtml: string;
  currentCategories: string[];
  currentTags?: string[];
  onApplyCategories: (catsToAdd: string[]) => void;
  /** Optional for insights (writes to `tags`); if omitted, tags apply to categories */
  onApplyTags?: (tagsToAdd: string[]) => void;
  onInsertLinkHtml: (htmlSnippet: string) => void;
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function AiContentAssistPanel({
  itemKey,
  contentType,
  slug,
  title,
  summary,
  contentHtml,
  currentCategories,
  currentTags = [],
  onApplyCategories,
  onApplyTags,
  onInsertLinkHtml,
}: AiContentAssistPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ContentAssistResponse | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [insertedSlugs, setInsertedSlugs] = useState<Set<string>>(new Set());

  useEffect(() => {
    setResult(null);
    setError(null);
    setCopiedSlug(null);
    setInsertedSlugs(new Set());
  }, [itemKey]);

  const handleAnalyze = async () => {
    const plainBody = contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!title.trim() && !summary.trim() && !plainBody) {
      setError('Add a title, summary, or body text first so AI can analyze the content.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/content-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentType,
          slug,
          title,
          summary,
          contentHtml,
          currentCategories,
          currentTags,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setResult(json as ContentAssistResponse);
      setInsertedSlugs(new Set());
    } catch (err: any) {
      setError(err?.message || 'Could not generate suggestions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const normalizedCurrentCats = new Set(currentCategories.map((c) => c.toLowerCase()));
  const normalizedCurrentTags = new Set(
    (onApplyTags ? currentTags : currentCategories).map((t) => t.toLowerCase())
  );

  const handleCopyHtmlLink = (link: SuggestedInternalLink) => {
    const html = `<a href="${escapeHtmlAttr(link.path)}">${escapeHtmlAttr(link.anchorText)}</a>`;
    navigator.clipboard?.writeText(html).catch(() => {});
    setCopiedSlug(`${link.type}:${link.slug}`);
    setTimeout(() => setCopiedSlug(null), 1800);
  };

  const handleInsertLink = (link: SuggestedInternalLink) => {
    const prefix = link.type === 'case-study' ? 'Related Case Study:' : 'Related Reading:';
    const snippet = `<p><strong>${prefix}</strong> <a href="${escapeHtmlAttr(link.path)}">${escapeHtmlAttr(link.anchorText)}</a></p>`;
    onInsertLinkHtml(snippet);
    setInsertedSlugs((prev) => {
      const next = new Set(prev);
      next.add(`${link.type}:${link.slug}`);
      return next;
    });
  };

  return (
    <div
      style={{
        borderRadius: '10px',
        padding: '14px 16px',
        background: 'linear-gradient(135deg, #0f172a 0%, #134e4a 100%)',
        color: '#ffffff',
        border: '1px solid rgba(52, 211, 153, 0.25)',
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
              flexShrink: 0,
            }}
          >
            <Sparkles size={15} color="#34d399" />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#ffffff' }}>
              AI Auto-Tagging &amp; Internal Link Suggester
            </div>
            <div style={{ fontSize: '0.73rem', color: '#cbd5e1', marginTop: '2px' }}>
              Suggests {contentType === 'insight' ? 'Enviki/Envision categories, ESG tags' : 'service & sector tags'}, and verified Envint case studies &amp; articles to link.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {result && (
            <button
              type="button"
              onClick={() => setResult(null)}
              title="Close suggestions"
              style={{
                padding: '6px',
                borderRadius: '6px',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                backgroundColor: 'transparent',
                color: '#cbd5e1',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <X size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 13px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: '#34d399',
              color: '#022c22',
              fontSize: '0.77rem',
              fontWeight: 700,
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.75 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            <span>{loading ? 'Analyzing…' : result ? 'Re-analyze' : 'Suggest Tags & Links'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            marginTop: '10px',
            padding: '8px 10px',
            borderRadius: '6px',
            backgroundColor: 'rgba(239, 68, 68, 0.18)',
            border: '1px solid rgba(248, 113, 113, 0.35)',
            color: '#fecaca',
            fontSize: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <AlertCircle size={13} />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div
          style={{
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid rgba(148, 163, 184, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* Meta Pill */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#6ee7b7' }}>
              {result.meta.provider === 'openrouter'
                ? `OpenRouter Free${result.meta.keySlot ? ` #${result.meta.keySlot}` : ''}`
                : 'Gemini Fallback'}{' '}
              · {result.meta.model.split('/').pop()} · {(result.meta.latencyMs / 1000).toFixed(1)}s
            </span>
            {result.suggestions.reasoning && (
              <span style={{ fontSize: '0.71rem', color: '#cbd5e1', fontStyle: 'italic' }}>
                {result.suggestions.reasoning}
              </span>
            )}
          </div>

          {/* Suggested Categories */}
          {result.suggestions.categories.length > 0 && (
            <div style={{ backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '8px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8' }}>
                  <Tags size={12} color="#34d399" />
                  <span>Recommended Categories</span>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyCategories(result.suggestions.categories)}
                  style={{
                    padding: '3px 9px',
                    borderRadius: '5px',
                    border: 'none',
                    backgroundColor: '#34d399',
                    color: '#022c22',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Apply All
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {result.suggestions.categories.map((cat) => {
                  const already = normalizedCurrentCats.has(cat.toLowerCase());
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={already}
                      onClick={() => onApplyCategories([cat])}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: already ? 'default' : 'pointer',
                        border: already ? '1px solid rgba(52, 211, 153, 0.5)' : '1px solid rgba(148, 163, 184, 0.45)',
                        backgroundColor: already ? 'rgba(16, 185, 129, 0.25)' : 'rgba(15, 23, 42, 0.45)',
                        color: already ? '#a7f3d0' : '#f8fafc',
                      }}
                    >
                      {already ? <Check size={11} /> : <Plus size={11} />}
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Suggested Tags */}
          {result.suggestions.tags.length > 0 && (
            <div style={{ backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '8px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8' }}>
                  <Tags size={12} color="#38bdf8" />
                  <span>{onApplyTags ? 'Recommended ESG & Sector Tags' : 'Additional Sector / Topic Tags'}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onApplyTags
                      ? onApplyTags(result.suggestions.tags)
                      : onApplyCategories(result.suggestions.tags)
                  }
                  style={{
                    padding: '3px 9px',
                    borderRadius: '5px',
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    backgroundColor: 'rgba(56, 189, 248, 0.16)',
                    color: '#bae6fd',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Apply All Tags
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {result.suggestions.tags.map((tag) => {
                  const already = normalizedCurrentTags.has(tag.toLowerCase());
                  return (
                    <button
                      key={tag}
                      type="button"
                      disabled={already}
                      onClick={() =>
                        onApplyTags ? onApplyTags([tag]) : onApplyCategories([tag])
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        cursor: already ? 'default' : 'pointer',
                        border: already ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid rgba(148, 163, 184, 0.4)',
                        backgroundColor: already ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.45)',
                        color: already ? '#bae6fd' : '#e2e8f0',
                      }}
                    >
                      {already ? <Check size={11} /> : <Plus size={11} />}
                      <span>{tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Suggested Internal Links */}
          <div style={{ backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '8px', padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', marginBottom: '8px' }}>
              <Link2 size={12} color="#fbbf24" />
              <span>Verified Internal Links ({result.suggestions.internalLinks.length})</span>
            </div>

            {result.suggestions.internalLinks.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
                No matching live internal links found yet. Try adding more detail to the article body.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {result.suggestions.internalLinks.map((link) => {
                  const key = `${link.type}:${link.slug}`;
                  const isCopied = copiedSlug === key;
                  const isInserted = insertedSlugs.has(key);
                  return (
                    <div
                      key={key}
                      style={{
                        padding: '9px 11px',
                        borderRadius: '7px',
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        border: '1px solid rgba(148, 163, 184, 0.22)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.64rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: link.type === 'case-study' ? 'rgba(52, 211, 153, 0.2)' : 'rgba(56, 189, 248, 0.2)',
                                color: link.type === 'case-study' ? '#6ee7b7' : '#7dd3fc',
                              }}
                            >
                              {link.type === 'case-study' ? 'Case Study' : 'Insight'}
                            </span>
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#ffffff' }}>
                              {link.title}
                            </span>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Preview ${link.url}`}
                              style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center' }}
                            >
                              <ExternalLink size={12} />
                            </a>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>
                            <code>{link.path}</code> · Anchor: <span style={{ color: '#e2e8f0' }}>&ldquo;{link.anchorText}&rdquo;</span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: '3px', lineHeight: 1.4 }}>
                            {link.reason}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => handleCopyHtmlLink(link)}
                            title="Copy HTML <a> tag"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 8px',
                              borderRadius: '5px',
                              border: '1px solid rgba(148, 163, 184, 0.35)',
                              backgroundColor: 'transparent',
                              color: isCopied ? '#6ee7b7' : '#cbd5e1',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isCopied ? <Check size={11} /> : <Copy size={11} />}
                            <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertLink(link)}
                            disabled={isInserted}
                            title="Append a Related Reading link at the end of the body"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 9px',
                              borderRadius: '5px',
                              border: 'none',
                              backgroundColor: isInserted ? 'rgba(16, 185, 129, 0.25)' : '#34d399',
                              color: isInserted ? '#a7f3d0' : '#022c22',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: isInserted ? 'default' : 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isInserted ? <Check size={11} /> : <Plus size={11} />}
                            <span>{isInserted ? 'Inserted' : 'Append Link'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
