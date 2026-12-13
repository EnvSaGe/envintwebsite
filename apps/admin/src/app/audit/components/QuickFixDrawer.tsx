'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Save,
  Image as ImageIcon,
  Monitor,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Wand2,
} from 'lucide-react';
import { MediaPickerModal } from '@/components/MediaPickerModal';
import { saveInlineSeoFix, type AuditReferenceCatalog } from '../actions';
import type { AuditedContentItem } from '@/lib/audit/types';
import { FieldLabelWithHelp, InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

interface QuickFixDrawerProps {
  item: AuditedContentItem | null;
  catalog: AuditReferenceCatalog;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function QuickFixDrawer({ item, catalog, onClose, onSaved }: QuickFixDrawerProps) {
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [noIndex, setNoIndex] = useState(false);
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>([]);
  const [altMap, setAltMap] = useState<Record<string, string>>({});
  const [serpMode, setSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [altAiLoading, setAltAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setSeoTitle(item.seoTitle || '');
    setSeoDescription(item.seoDescription || '');
    setCanonicalUrl(item.canonicalUrl || '');
    setOgImageUrl(item.ogImageUrl || item.coverImageUrl || '');
    setNoIndex(Boolean(item.noIndex));
    setAiNote(null);
    setError(null);

    const matchedIds = catalog.categories
      .filter((c) => item.categories.some((name) => name.toLowerCase() === c.name.toLowerCase()))
      .map((c) => c.id);
    setSelectedCatIds(matchedIds);

    const initialAlts: Record<string, string> = {};
    for (const img of item.missingAltImages || []) {
      initialAlts[img.src] = img.currentAlt || '';
    }
    setAltMap(initialAlts);
  }, [item, catalog.categories]);

  if (!item) return null;

  const titleLen = seoTitle.trim().length;
  const descLen = seoDescription.trim().length;

  const handleAiGenerateSeo = async () => {
    setAiLoading(true);
    setError(null);
    setAiNote(null);
    try {
      const res = await fetch('/api/ai/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: item.path,
          pageTitle: item.title,
          currentSeoTitle: seoTitle,
          currentSeoDescription: seoDescription,
          contentText: item.contentExcerpt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI SEO generation failed');
      if (data.seoTitle) setSeoTitle(data.seoTitle);
      if (data.seoDescription) setSeoDescription(data.seoDescription);
      setAiNote(
        `AI generated (${data.meta?.provider || 'hybrid'}${data.checks?.allPassed ? ' · 6/6 checks passed' : ''})${data.reasoning ? ` — ${data.reasoning}` : ''}`,
      );
    } catch (err: any) {
      setError(err?.message || 'AI SEO generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiGenerateAlts = async () => {
    if (!item.missingAltImages.length) return;
    setAltAiLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/alt-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: item.missingAltImages.map((img, i) => ({
            id: String(i),
            src: img.src,
            filename: img.src.split('/').pop() || 'image',
            pageTitle: item.title,
            context: item.contentExcerpt.slice(0, 200),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Alt text generation failed');
      const next = { ...altMap };
      for (const r of data.results || []) {
        const idx = Number(r.id);
        const img = item.missingAltImages[idx];
        if (img && r.altText) next[img.src] = r.altText;
      }
      setAltMap(next);
    } catch (err: any) {
      setError(err?.message || 'Alt text generation failed.');
    } finally {
      setAltAiLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const altUpdates = Object.entries(altMap)
      .filter(([, alt]) => alt.trim().length > 0)
      .map(([src, alt]) => ({ src, alt: alt.trim() }));

    const res = await saveInlineSeoFix({
      contentType: item.contentType,
      rawId: item.rawId,
      path: item.path,
      slug: item.slug,
      seoTitle,
      seoDescription,
      canonicalUrl,
      ogImageUrl,
      noIndex,
      categoryIds: item.contentType === 'insight' ? selectedCatIds : undefined,
      altUpdates: altUpdates.length > 0 ? altUpdates : undefined,
    });

    setSaving(false);
    if (!res.success) {
      setError(res.error || 'Could not save changes.');
      return;
    }
    onSaved(`Saved "${item.title}"${res.revalidated ? ' & revalidated live cache' : ''}.`);
    onClose();
  };

  const previewTitle = seoTitle.trim() || item.title;
  const previewDesc = seoDescription.trim() || item.contentExcerpt.slice(0, 155) || 'Add a compelling meta description for search engines...';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 180,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(640px, 100vw)',
          height: '100vh',
          backgroundColor: '#ffffff',
          boxShadow: '-12px 0 40px rgba(15, 23, 42, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#004E35' }}>
              Inline Quick-Fix · {item.contentType}
            </div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.title}
            </h2>
            <code style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.path}</code>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {error && (
            <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.82rem' }}>
              {error}
            </div>
          )}

          {aiNote && (
            <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.8rem', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{aiNote}</span>
            </div>
          )}

          {/* 1-Click AI SEO Generator Bar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 14px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%)',
              border: '1px solid #bbf7d0',
            }}
          >
            <div style={{ fontSize: '0.8rem', color: '#0f172a' }}>
              <strong>1-Click AI SEO Fix</strong>
              <div style={{ fontSize: '0.73rem', color: '#475569' }}>
                Generates verified 45–60 char title &amp; 130–160 char description grounded in page content.
              </div>
            </div>
            <button
              type="button"
              onClick={handleAiGenerateSeo}
              disabled={aiLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#004E35',
                color: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: aiLoading ? 'wait' : 'pointer',
                flexShrink: 0,
              }}
            >
              {aiLoading ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} color="#45B653" />}
              <span>{aiLoading ? 'Generating…' : 'AI Fill Meta'}</span>
            </button>
          </div>

          {/* Live Google SERP Preview */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', backgroundColor: '#fafafa' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#64748b' }}>
                Live Google SERP Preview
              </span>
              <div style={{ display: 'inline-flex', gap: '4px', backgroundColor: '#e2e8f0', padding: '2px', borderRadius: '7px' }}>
                <button
                  type="button"
                  onClick={() => setSerpMode('desktop')}
                  style={{
                    border: 'none',
                    padding: '4px 8px',
                    borderRadius: '5px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    backgroundColor: serpMode === 'desktop' ? '#ffffff' : 'transparent',
                    color: '#0f172a',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Monitor size={12} /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setSerpMode('mobile')}
                  style={{
                    border: 'none',
                    padding: '4px 8px',
                    borderRadius: '5px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    backgroundColor: serpMode === 'mobile' ? '#ffffff' : 'transparent',
                    color: '#0f172a',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Smartphone size={12} /> Mobile
                </button>
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                padding: '12px 14px',
                border: '1px solid #f1f5f9',
                maxWidth: serpMode === 'mobile' ? '360px' : '100%',
              }}
            >
              <div style={{ fontSize: '0.74rem', color: '#202124', marginBottom: '3px' }}>
                envintglobal.com › {item.path.replace(/^\//, '')}
              </div>
              <div style={{ fontSize: serpMode === 'mobile' ? '1rem' : '1.12rem', color: '#1a0dab', fontWeight: 500, lineHeight: 1.28, marginBottom: '4px' }}>
                {previewTitle.slice(0, 62)}{previewTitle.length > 62 ? '…' : ''}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#4d5156', lineHeight: 1.45 }}>
                {previewDesc.slice(0, 162)}{previewDesc.length > 162 ? '…' : ''}
              </div>
            </div>
          </div>

          {/* SEO Title */}
          <div>
            <FieldLabelWithHelp
              label="Google Search Title (SEO Title)"
              help={FIELD_HELP.seoTitle}
              rightSlot={
                <span
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    color: titleLen >= 30 && titleLen <= 60 ? '#15803d' : titleLen > 60 ? '#dc2626' : '#d97706',
                  }}
                >
                  {titleLen} / 60 chars
                </span>
              }
            />
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              placeholder="Concise keyword-rich title (45–60 chars)"
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem' }}
            />
          </div>

          {/* SEO Meta Description */}
          <div>
            <FieldLabelWithHelp
              label="Google Summary (Meta Description)"
              help={FIELD_HELP.seoDescription}
              rightSlot={
                <span
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    color: descLen >= 100 && descLen <= 160 ? '#15803d' : descLen > 160 ? '#dc2626' : '#d97706',
                  }}
                >
                  {descLen} / 160 chars
                </span>
              }
            />
            <textarea
              rows={3}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              placeholder="Compelling executive summary (120–160 chars)"
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', resize: 'vertical' }}
            />
          </div>

          {/* Canonical URL + OG Image */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '14px' }}>
            {item.contentType !== 'team-member' && (
              <div>
                <FieldLabelWithHelp
                  label="Canonical URL (Optional)"
                  help={FIELD_HELP.canonicalUrl}
                  subHint="Safe to leave blank — Envint automatically marks this page as its own official URL."
                />
                <input
                  type="text"
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder={`https://envintglobal.com${item.path === '/' ? '/' : `${item.path}/`}`}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                />
              </div>
            )}

            <div>
              <FieldLabelWithHelp
                label="Social Share & Cover Image (OpenGraph)"
                help={FIELD_HELP.ogImageUrl}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  value={ogImageUrl}
                  onChange={(e) => setOgImageUrl(e.target.value)}
                  placeholder="https://... or /images/..."
                  style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                />
                <button
                  type="button"
                  onClick={() => setMediaOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <ImageIcon size={14} /> Media
                </button>
              </div>
            </div>
          </div>

          {/* noIndex Toggle */}
          {(item.contentType === 'page' || item.contentType === 'insight' || item.contentType === 'case-study') && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '10px',
                border: noIndex ? '1px solid #fde68a' : '1px solid #e2e8f0',
                backgroundColor: noIndex ? '#fffbeb' : '#f8fafc',
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {noIndex && <AlertTriangle size={14} color="#d97706" />}
                  <span>Hide From Google Search (noindex)</span>
                  <InfoTooltip help={FIELD_HELP.noIndex} />
                </div>
                <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                  When enabled, adds <code>noindex, follow</code> meta tag and removes this URL from <code>sitemap.xml</code> &amp; <code>llms.txt</code>.
                </div>
              </div>
              <input
                type="checkbox"
                checked={noIndex}
                onChange={(e) => setNoIndex(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: '#004E35' }}
              />
            </label>
          )}

          {/* Hub Categories (Insights) */}
          {item.contentType === 'insight' && catalog.categories.length > 0 && (
            <div>
              <FieldLabelWithHelp
                label="Hub Categories (Envision / Enviki / Glossary / How-To)"
                help={FIELD_HELP.hubCategories}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {catalog.categories.map((cat) => {
                  const checked = selectedCatIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCatIds((prev) =>
                          prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id],
                        )
                      }
                      style={{
                        padding: '5px 11px',
                        borderRadius: '999px',
                        border: checked ? '1px solid #004E35' : '1px solid #cbd5e1',
                        backgroundColor: checked ? '#ecfdf5' : '#ffffff',
                        color: checked ? '#065f46' : '#475569',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {checked ? '✓ ' : '+ '}
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Missing Image Alt Texts */}
          {item.missingAltImages.length > 0 && (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                  <span>Missing Image Alt Texts ({item.missingAltImages.length})</span>
                  <InfoTooltip help={FIELD_HELP.imageAltText} />
                </span>
                <button
                  type="button"
                  onClick={handleAiGenerateAlts}
                  disabled={altAiLoading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: altAiLoading ? 'wait' : 'pointer',
                  }}
                >
                  <Wand2 size={12} />
                  <span>{altAiLoading ? 'Writing Alt Texts…' : 'AI Generate All Alt Text'}</span>
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {item.missingAltImages.map((img) => (
                  <div key={img.src} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <code style={{ fontSize: '0.71rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {img.src}
                    </code>
                    <input
                      type="text"
                      value={altMap[img.src] || ''}
                      onChange={(e) => setAltMap((prev) => ({ ...prev, [img.src]: e.target.value }))}
                      placeholder="Describe this image naturally (<= 125 chars)"
                      style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '9px 16px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#475569',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 18px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#004E35',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: saving ? 'wait' : 'pointer',
            }}
          >
            {saving ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={15} />}
            <span>{saving ? 'Saving & Revalidating…' : 'Save & Revalidate Live'}</span>
          </button>
        </div>
      </div>

      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onSelect={(m) => setOgImageUrl(m.url)}
        title="Select OpenGraph / Cover Image"
      />
    </div>
  );
}
