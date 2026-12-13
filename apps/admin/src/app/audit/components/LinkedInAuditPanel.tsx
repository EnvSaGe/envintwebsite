'use client';

import React, { useMemo, useState } from 'react';
import {
  Share2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import type { AuditedContentItem } from '@/lib/audit/types';
import type { AuditReferenceCatalog } from '../actions';
import { fetchLinkedInAuditMetrics, type LinkedInAuditMetrics } from '../aeo-geo-actions';
import { FieldLabelWithHelp, InfoTooltip } from './FieldTooltip';
import { QuickFixDrawer } from './QuickFixDrawer';

interface LinkedInAuditPanelProps {
  items: AuditedContentItem[];
  catalog: AuditReferenceCatalog;
  onRefreshAudit: (msg: string) => void;
}

export function LinkedInAuditPanel({ items, catalog, onRefreshAudit }: LinkedInAuditPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<LinkedInAuditMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Share link builder state
  const shareableItems = useMemo(
    () => items.filter((i) => !i.noIndex),
    [items],
  );
  const [selectedId, setSelectedId] = useState<string>(() => shareableItems[0]?.id || '');
  const [campaignTag, setCampaignTag] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [quickFixItem, setQuickFixItem] = useState<AuditedContentItem | null>(null);

  const selectedItem = shareableItems.find((i) => i.id === selectedId) || shareableItems[0] || null;

  const readyStats = useMemo(() => {
    let ready = 0;
    let missing = 0;
    for (const item of shareableItems) {
      const hasImg = Boolean((item.ogImageUrl || item.coverImageUrl || '').trim());
      const hasTitle = Boolean((item.seoTitle || item.title || '').trim());
      const hasDesc = Boolean((item.seoDescription || '').trim());
      if (hasImg && hasTitle && hasDesc) ready += 1;
      else missing += 1;
    }
    return { ready, missing, total: shareableItems.length };
  }, [shareableItems]);

  const generatedUrl = useMemo(() => {
    if (!selectedItem) return '';
    const base = selectedItem.liveUrl;
    const slugCamp = campaignTag
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    const params = new URLSearchParams({
      utm_source: 'linkedin',
      utm_medium: 'social',
      ...(slugCamp ? { utm_campaign: slugCamp } : {}),
    });
    return `${base}?${params.toString()}`;
  }, [selectedItem, campaignTag]);

  const handleLoadStats = async () => {
    setLoading(true);
    setError(null);
    const res = await fetchLinkedInAuditMetrics(30);
    setLoading(false);
    if (res.success && res.metrics) {
      setMetrics(res.metrics);
      setExpanded(true);
    } else {
      setError(res.error || 'Could not load LinkedIn traffic stats.');
    }
  };

  const handleCopyLink = async () => {
    if (!generatedUrl) return;
    try {
      await navigator.clipboard.writeText(generatedUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const previewImg = selectedItem ? (selectedItem.ogImageUrl || selectedItem.coverImageUrl || '').trim() : '';
  const previewTitle = selectedItem ? (selectedItem.seoTitle || selectedItem.title).trim() : '';
  const previewDesc = selectedItem ? (selectedItem.seoDescription || '').trim() : '';
  const cardReady = Boolean(previewImg && previewTitle && previewDesc);

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
      {/* Always-visible 1-line compact header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div onClick={() => setExpanded((v) => !v)} style={{ cursor: 'pointer', flex: 1, minWidth: '240px' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Share2 size={16} color="#0a66c2" />
            <span>LinkedIn Traffic, Post Campaign Builder &amp; Share-Card Check</span>
            <InfoTooltip
              help={{
                title: 'Automatic LinkedIn Tracking + Post Attribution',
                whatItIs: 'Tracks visitors arriving from linkedin.com, lnkd.in short links, the LinkedIn mobile app, and ?utm_source=linkedin share links — with zero cookies and zero external subscriptions.',
                whenToUse: 'Use the Link Builder before sharing any Enviki article or announcement on LinkedIn to verify its preview image and track exact clicks per post in /analytics.',
              }}
            />
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            {metrics
              ? `Last ${metrics.windowDays}d: ${metrics.uniqueVisitors} LinkedIn visitor(s) · ${metrics.totalViews} view(s) · ${metrics.connectVisitors} /connect visit(s) · ${readyStats.ready}/${readyStats.total} pages ready for LinkedIn cards.`
              : `Auto-tracks linkedin.com, lnkd.in & LinkedIn mobile app · ${readyStats.ready}/${readyStats.total} pages ready for LinkedIn share cards.`}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>{expanded ? 'Collapse' : 'Open Link Builder & Stats'}</span>
          </button>

          <button
            type="button"
            onClick={handleLoadStats}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', backgroundColor: '#0a66c2', color: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.75 : 1 }}
          >
            {loading ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <RefreshCw size={13} />}
            <span>{loading ? 'Loading Stats…' : metrics ? 'Refresh LinkedIn Stats' : 'Load Live LinkedIn Stats'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginTop: '12px', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.78rem' }}>
          {error}
        </div>
      )}

      {expanded && (
        <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Part 1: Live 30-Day LinkedIn Metrics (when loaded) */}
          {metrics && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                {(
                  [
                    [
                      'LinkedIn Visitors (30d)',
                      metrics.uniqueVisitors.toLocaleString(),
                      '#0a66c2',
                      {
                        title: 'Unique LinkedIn Visitors (Last 30 Days)',
                        whatItIs: 'Real human visitors who clicked into envintglobal.com from linkedin.com, lnkd.in short links, the LinkedIn mobile app, or a ?utm_source=linkedin post link.',
                      },
                      'left',
                    ],
                    [
                      'LinkedIn Page Views',
                      metrics.totalViews.toLocaleString(),
                      '#0f172a',
                      {
                        title: 'Total LinkedIn Page Views',
                        whatItIs: 'Total pages viewed on envintglobal.com during sessions originating from LinkedIn.',
                      },
                      'left',
                    ],
                    [
                      'Reached /connect Funnel',
                      metrics.connectVisitors.toLocaleString(),
                      '#004E35',
                      {
                        title: 'LinkedIn High-Intent /connect Visits',
                        whatItIs: 'How many LinkedIn visitors also visited Envint’s /connect contact page within the last 30 days — showing real business inquiry intent from LinkedIn.',
                      },
                      'center',
                    ],
                    [
                      'LinkedIn-Ready Pages',
                      `${readyStats.ready}/${readyStats.total}`,
                      readyStats.missing === 0 ? '#15803d' : '#d97706',
                      {
                        title: 'LinkedIn Share-Card Readiness',
                        whatItIs: 'Count of live pages that have all 3 required preview elements for LinkedIn: a Cover/OpenGraph image, an SEO Title, and a Meta Description.',
                        whenToUse: 'Select any page below to check its preview card and fix missing thumbnails in 1 click.',
                      },
                      'right',
                    ],
                  ] as const
                ).map(([lbl, val, col, help, align]) => (
                  <div key={lbl} style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center' }}>
                      <span>{lbl}</span>
                      <InfoTooltip help={help} size={11} align={align} />
                    </div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: col, marginTop: '2px' }}>{val}</div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    Top Pages Visited From LinkedIn
                  </div>
                  {metrics.topPages.length === 0 ? (
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      No LinkedIn visits logged in the last 30 days yet. Share a tracked link below to verify!
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {metrics.topPages.map((p) => (
                        <div key={p.path} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', gap: '8px' }}>
                          <code style={{ color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.path}</code>
                          <span style={{ color: '#0a66c2', fontWeight: 700, flexShrink: 0 }}>{p.views} views ({p.visitors})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    Tracked LinkedIn Post Campaigns (utm_campaign)
                  </div>
                  {metrics.topCampaigns.length === 0 ? (
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      No named campaigns tracked yet — create a link with a Post / Campaign Name below to measure each post individually.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {metrics.topCampaigns.map((c) => (
                        <div key={c.campaign} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', gap: '8px' }}>
                          <strong style={{ color: '#0f172a' }}>{c.campaign}</strong>
                          <span style={{ color: '#004E35', fontWeight: 700 }}>{c.views} views ({c.visitors} visitors)</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Part 2: 1-Click Trackable LinkedIn Share Link Builder + Live Card Preview */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div>
                <FieldLabelWithHelp
                  label="1. Pick Any Envint Page or Article to Share on LinkedIn"
                  help={{
                    title: 'Trackable LinkedIn Link Builder',
                    whatItIs: 'Adds ?utm_source=linkedin&utm_medium=social (and your optional post name) so even clicks from the LinkedIn mobile app or lnkd.in shortener are 100% credited to LinkedIn in /analytics.',
                  }}
                />
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', backgroundColor: '#ffffff' }}
                >
                  {shareableItems.map((i) => (
                    <option key={i.id} value={i.id}>
                      [{i.contentType}] {i.title} ({i.path})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabelWithHelp
                  label="2. Post / Campaign Name (Optional)"
                  help={{
                    title: 'Campaign Tag (utm_campaign)',
                    whatItIs: 'Give each LinkedIn post a short label so you can see exactly which post drove the most traffic and /connect leads.',
                    example: 'scope3-brsr-dec, anand-thought-leadership, webinar-invite',
                    optionalNote: 'Safe to leave blank if you only want general LinkedIn attribution.',
                  }}
                />
                <input
                  type="text"
                  value={campaignTag}
                  onChange={(e) => setCampaignTag(e.target.value)}
                  placeholder="e.g. scope3-brsr-post or founders-update"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                />
              </div>

              <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Ready-to-Paste Trackable LinkedIn URL
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <code style={{ flex: 1, fontSize: '0.74rem', color: '#0f172a', wordBreak: 'break-all' }}>
                    {generatedUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '7px', border: 'none', backgroundColor: copiedUrl ? '#15803d' : '#0a66c2', color: '#ffffff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                  >
                    {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedUrl ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live LinkedIn Link Card Preview */}
            {selectedItem && (
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#334155', display: 'inline-flex', alignItems: 'center' }}>
                    <span>Live LinkedIn Share Card Preview</span>
                    <InfoTooltip
                      size={11}
                      align="center"
                      help={{
                        title: 'Why Check Your LinkedIn Share Card?',
                        whatItIs: 'Shows the exact image thumbnail and headline LinkedIn will display when someone pastes this URL into a post or message.',
                        whenToUse: 'Green "Ready to Share" means Cover Image, SEO Title & Meta Description are all set. Amber means one is missing — click "Fix Now" to resolve in 10 seconds.',
                      }}
                    />
                  </span>
                  {cardReady ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', fontWeight: 700, color: '#15803d', backgroundColor: '#ecfdf5', padding: '2px 8px', borderRadius: '999px' }}>
                      <CheckCircle2 size={12} /> Ready to Share
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setQuickFixItem(selectedItem)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', fontWeight: 700, color: '#92400e', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '3px 8px', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      <AlertTriangle size={12} /> Missing {!previewImg ? 'Image' : 'Meta'} — Fix Now
                    </button>
                  )}
                </div>

                <div style={{ padding: '12px 14px' }}>
                  <div style={{ borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>
                    {previewImg ? (
                      <div style={{ width: '100%', aspectRatio: '1.91 / 1', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                        <img
                          src={previewImg}
                          alt={previewTitle}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </div>
                    ) : (
                      <div style={{ width: '100%', height: '120px', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#92400e', fontSize: '0.78rem', fontWeight: 700, padding: '12px', textAlign: 'center' }}>
                        No Cover / OpenGraph Image Set — LinkedIn will show a blank card!
                      </div>
                    )}
                    <div style={{ padding: '10px 12px', backgroundColor: '#f1f5f9' }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.35 }}>
                        {previewTitle}
                      </div>
                      <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '3px' }}>
                        envintglobal.com
                      </div>
                    </div>
                  </div>

                  {!cardReady && (
                    <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setQuickFixItem(selectedItem)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        <SlidersHorizontal size={12} /> Fix Preview Image / Title
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <QuickFixDrawer
        item={quickFixItem}
        catalog={catalog}
        onClose={() => setQuickFixItem(null)}
        onSaved={(msg) => onRefreshAudit(msg)}
      />
    </div>
  );
}
