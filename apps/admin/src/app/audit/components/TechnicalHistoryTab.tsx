'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Zap,
  KeyRound,
  Download,
  Wand2,
  Save,
  Loader2,
  Image as ImageIcon,
  TrendingUp,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { IndexNowConfig } from '@envint/shared';
import type {
  AuditHistoryPoint,
  AuditReport,
  MediaAssetAuditRow,
  SitemapValidationSummary,
} from '@/lib/audit/types';
import { saveMediaAssetAltTexts } from '../actions';
import {
  generateAndSaveIndexNowKey,
  submitIndexNowUrls,
  updateIndexNowSettings,
} from '../aeo-geo-actions';
import { SearchPerformancePanel } from './SearchPerformancePanel';
import { LinkedInAuditPanel } from './LinkedInAuditPanel';
import { TabGuideCard } from './TabGuideCard';
import { InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';
import type { AuditReferenceCatalog } from '../actions';

interface TechnicalHistoryTabProps {
  report: AuditReport;
  history: AuditHistoryPoint[];
  catalog: AuditReferenceCatalog;
  indexNowConfig: IndexNowConfig;
  onIndexNowChange: (next: IndexNowConfig) => void;
  onRefreshAudit: (msg: string) => void;
  onToast: (msg: string) => void;
}

export function TechnicalHistoryTab({
  report,
  history,
  catalog,
  indexNowConfig,
  onIndexNowChange,
  onRefreshAudit,
  onToast,
}: TechnicalHistoryTabProps) {
  const [altEdits, setAltEdits] = useState<Record<string, string>>({});
  const [altAiBusy, setAltAiBusy] = useState(false);
  const [altSaveBusy, setAltSaveBusy] = useState(false);

  // IndexNow controls
  const [pingUrlsText, setPingUrlsText] = useState('');
  const [indexNowBusy, setIndexNowBusy] = useState(false);
  const [indexNowStatus, setIndexNowStatus] = useState<string | null>(null);

  // Collapsible long sections (closed by default on revisit to eliminate excess scrolling)
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [mediaExpanded, setMediaExpanded] = useState(false);

  const missingAltAssets = useMemo(
    () =>
      report.mediaAudit.filter(
        (m) => m.mimeType.toLowerCase().startsWith('image/') && !m.isDecorative && !m.altText.trim(),
      ),
    [report.mediaAudit],
  );

  const handleBulkGenerateAlt = async () => {
    const batch = missingAltAssets.slice(0, 20);
    if (batch.length === 0) return;
    setAltAiBusy(true);
    try {
      const res = await fetch('/api/ai/alt-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: batch.map((a) => ({
            id: a.id,
            filename: a.filename,
            src: a.url,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI alt generation failed');
      const next = { ...altEdits };
      for (const r of data.results || []) {
        if (r.id && r.altText) next[r.id] = r.altText;
      }
      setAltEdits(next);
      setMediaExpanded(true);
      onToast(`Generated AI alt text suggestions for ${data.results?.length || 0} media asset(s). Review and click Save.`);
    } catch (err: any) {
      onToast(err?.message || 'AI alt text generation failed.');
    } finally {
      setAltAiBusy(false);
    }
  };

  const handleSaveAlts = async () => {
    const updates = Object.entries(altEdits)
      .filter(([, alt]) => alt.trim().length > 0)
      .map(([id, altText]) => ({ id, altText }));
    if (updates.length === 0) return;
    setAltSaveBusy(true);
    const res = await saveMediaAssetAltTexts(updates);
    setAltSaveBusy(false);
    if (res.success) {
      setAltEdits({});
      onRefreshAudit(`Saved alt text for ${res.updatedCount} media asset(s).`);
    }
  };

  const handleGenerateKey = async () => {
    setIndexNowBusy(true);
    const res = await generateAndSaveIndexNowKey();
    setIndexNowBusy(false);
    if (res.success && res.config) {
      onIndexNowChange(res.config);
      onToast('Generated 32-char IndexNow key and revalidated verification endpoint.');
    } else {
      setIndexNowStatus(res.error || 'Failed to generate key.');
    }
  };

  const handleToggleAutoPing = async (autoPing: boolean) => {
    if (!indexNowConfig.key) return;
    setIndexNowBusy(true);
    const res = await updateIndexNowSettings({ key: indexNowConfig.key, autoPing });
    setIndexNowBusy(false);
    if (res.success && res.config) {
      onIndexNowChange(res.config);
      onToast(`Auto-ping IndexNow on save ${autoPing ? 'enabled' : 'disabled'}.`);
    }
  };

  const handlePingNow = async () => {
    const customList = pingUrlsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const urls =
      customList.length > 0
        ? customList
        : report.items
            .filter((i) => !i.noIndex)
            .slice(0, 50)
            .map((i) => i.liveUrl);

    setIndexNowBusy(true);
    setIndexNowStatus(null);
    const res = await submitIndexNowUrls(urls);
    setIndexNowBusy(false);
    setIndexNowStatus(res.message);
    if (res.success) {
      onIndexNowChange({
        ...indexNowConfig,
        lastPingAt: new Date().toISOString(),
        lastPingCount: res.submittedCount,
      });
      onToast(res.message);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `envint-seo-aeo-geo-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Type', 'Title', 'Path', 'Words', 'SEO Title Len', 'Meta Desc Len', 'FAQs', 'AI Crawls (30d)', 'Issues Count', 'Issues'];
    const rows = report.items.map((item) => [
      item.contentType,
      item.title,
      item.path,
      item.wordCount,
      item.seoTitle.length,
      item.seoDescription.length,
      item.aeoFaqs.length,
      item.aiCrawlCount30d,
      item.issues.length,
      item.issues.map((i) => i.message).join(' | '),
    ]);
    const csv = [header.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `envint-seo-aeo-geo-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sm: SitemapValidationSummary = report.sitemapValidation;
  const chartPoints = useMemo(() => [...history].reverse().slice(-16), [history]);
  const editedAltCount = Object.values(altEdits).filter((v) => v.trim().length > 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <TabGuideCard
        tabTitle="Search Console, LinkedIn, Indexing & Media"
        plainSummary="Streams live Google & Bing clicks/rankings, tracks LinkedIn visitors & post campaigns with a Share-Card Link Builder, notifies Bing & ChatGPT Search (IndexNow), checks sitemap.xml, and fixes image alt text."
        accentColor="#b45309"
        steps={[
          'Click "Fetch Live Search Data" to inspect real 28-day Google & Bing clicks, impressions & top search queries (Super Admins connect keys in Settings).',
          'Open "LinkedIn Traffic & Post Campaign Builder" before sharing an article on LinkedIn — preview how the card looks, fix missing images, and copy a trackable UTM link.',
          'Use "IndexNow Instant Indexing" after major updates so Bing & ChatGPT Search index your changes fast, or expand Media Hygiene to generate missing image alt text in bulk.',
        ]}
        useCases={[
          {
            title: 'Live Google & Bing Performance',
            whenToUse: 'You want real organic clicks, impressions, CTR, and top search queries without leaving the CMS.',
            howItHelps: 'Fetches live data on demand with zero extra database storage.',
          },
          {
            title: 'LinkedIn Link Builder & Share-Card Check',
            whenToUse: 'Before posting any Enviki article, report, or announcement on LinkedIn (company page or founder profiles).',
            howItHelps: 'Verifies the preview thumbnail/title, catches lnkd.in & LinkedIn mobile app clicks, and tracks exact visits & /connect conversions per post.',
          },
          {
            title: 'IndexNow Instant Indexing',
            whenToUse: 'You just published a new Enviki article or updated a service page and want Bing & ChatGPT Search to see it fast.',
            howItHelps: 'Pings search engines immediately — turn on Auto-Ping to make it 100% hands-free.',
          },
          {
            title: 'Audit History & CSV/JSON Export',
            whenToUse: 'You want to track how your site health score improved over time or share a spreadsheet with leadership.',
            howItHelps: 'Shows your trend chart and exports a full audit spreadsheet in one click.',
            actionLabel: historyExpanded ? 'Hide History' : 'Expand Audit History',
            onAction: () => setHistoryExpanded(true),
          },
          {
            title: 'Media Library & Bulk AI Alt-Text',
            whenToUse: 'Images are missing accessible descriptions or are heavier than 300 KB.',
            howItHelps: 'Generates descriptive alt text for up to 20 images at once for better accessibility & image SEO.',
            actionLabel: mediaExpanded ? 'Hide Media List' : `Fix Media (${missingAltAssets.length} missing alt)`,
            onAction: () => setMediaExpanded(true),
          },
        ]}
      />

      {/* Live Google Search Console & Bing Webmaster Performance (On-Demand, Zero DB Bloat) */}
      <SearchPerformancePanel />

      {/* LinkedIn Traffic Attribution, UTM Link Builder & Share-Card Preview */}
      <LinkedInAuditPanel
        items={report.items}
        catalog={catalog}
        onRefreshAudit={onRefreshAudit}
      />

      {/* Top Grid: Sitemap Validator + IndexNow Instant Indexing */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
        {/* Live sitemap.xml Validator */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>
              Live sitemap.xml Validator
            </h3>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                backgroundColor: sm.status === 'pass' ? '#ecfdf5' : sm.status === 'warning' ? '#fffbeb' : '#fef2f2',
                color: sm.status === 'pass' ? '#065f46' : sm.status === 'warning' ? '#92400e' : '#b91c1c',
              }}
            >
              {sm.status.toUpperCase()} · {sm.totalUrls} URLs
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
            {(
              [
                ['noIndex Leaks', sm.noIndexLeakCount, FIELD_HELP.sitemapNoIndexLeaks],
                ['Draft Leaks', sm.draftLeakCount, FIELD_HELP.sitemapDraftLeaks],
                ['Duplicates', sm.duplicateCount, FIELD_HELP.sitemapDuplicates],
                ['Redirect URLs', sm.redirectingUrlCount, FIELD_HELP.sitemapRedirects],
                ['Slash Issues', sm.trailingSlashIssuesCount, FIELD_HELP.sitemapSlashes],
                ['Total URLs', sm.totalUrls, FIELD_HELP.sitemapTotal],
              ] as const
            ).map(([lbl, val, help]) => (
              <div key={lbl} style={{ padding: '8px 10px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center' }}>
                  <span>{lbl}</span>
                  <InfoTooltip help={help} size={11} />
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800, color: Number(val) > 0 && lbl !== 'Total URLs' ? '#d97706' : '#0f172a' }}>{val}</div>
              </div>
            ))}
          </div>

          {sm.findings.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: '#15803d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={14} />
              <span>Sitemap is clean: zero noIndex leaks, duplicates, or draft URLs.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {sm.findings.map((f, idx) => (
                <div key={idx} style={{ fontSize: '0.78rem', padding: '7px 10px', borderRadius: '7px', backgroundColor: f.severity === 'error' ? '#fef2f2' : '#fffbeb', color: f.severity === 'error' ? '#991b1b' : '#92400e', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                  {f.severity === 'error' ? <AlertCircle size={14} /> : <AlertTriangle size={14} />}
                  <div>
                    <strong>{f.message}</strong>
                    {f.sampleUrls?.length ? (
                      <div style={{ fontSize: '0.71rem', opacity: 0.85, marginTop: '2px' }}>
                        {f.sampleUrls.join(', ')}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* IndexNow Instant Indexing */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Zap size={16} color="#004E35" />
                <span>IndexNow Instant Indexing</span>
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                Instantly notifies Bing, ChatGPT Search, Yandex, Seznam &amp; Naver when pages are fixed.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateKey}
              disabled={indexNowBusy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <KeyRound size={12} />
              <span>{indexNowConfig.key ? 'Rotate Key' : 'Generate Key'}</span>
            </button>
          </div>

          {indexNowConfig.key ? (
            <>
              <div style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: '0.76rem', color: '#065f46' }}>
                Key active: <code>{indexNowConfig.key}</code> · Verification file:{' '}
                <a href={`https://envintglobal.com/${indexNowConfig.key}.txt`} target="_blank" rel="noopener noreferrer" style={{ color: '#004E35', fontWeight: 700 }}>
                  /{indexNowConfig.key}.txt
                </a>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={indexNowConfig.autoPing}
                  onChange={(e) => handleToggleAutoPing(e.target.checked)}
                  style={{ accentColor: '#004E35' }}
                />
                <span>Auto-ping IndexNow whenever SEO/AEO fixes are saved</span>
                <InfoTooltip help={FIELD_HELP.indexNowAutoPing} align="right" />
              </label>

              <textarea
                rows={2}
                value={pingUrlsText}
                onChange={(e) => setPingUrlsText(e.target.value)}
                placeholder="Optional: specific paths or URLs (one per line). Leave blank to ping top 50 indexable pages."
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                  {indexNowConfig.lastPingAt
                    ? `Last ping: ${new Date(indexNowConfig.lastPingAt).toLocaleString()} (${indexNowConfig.lastPingCount || 0} URLs)`
                    : 'Not pinged yet'}
                </span>
                <button
                  type="button"
                  onClick={handlePingNow}
                  disabled={indexNowBusy}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.8rem', fontWeight: 700, cursor: indexNowBusy ? 'wait' : 'pointer' }}
                >
                  {indexNowBusy ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Zap size={13} />}
                  <span>Ping Search Engines Now</span>
                </button>
              </div>
              {indexNowStatus && (
                <div style={{ fontSize: '0.77rem', color: '#0f172a', backgroundColor: '#f8fafc', padding: '7px 10px', borderRadius: '7px', border: '1px solid #e2e8f0' }}>
                  {indexNowStatus}
                </div>
              )}
            </>
          ) : (
            <div style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px dashed #cbd5e1', fontSize: '0.8rem', color: '#475569' }}>
              Click <strong>Generate Key</strong> to activate free instant indexing for Bing, ChatGPT Search, and Yandex. The verification endpoint <code>/{'{key}'}.txt</code> is served automatically.
            </div>
          )}
        </div>
      </div>

      {/* Audit History Trend Chart + Export Bar (Collapsible) */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: historyExpanded ? '14px' : 0 }}>
          <div onClick={() => setHistoryExpanded((v) => !v)} style={{ cursor: 'pointer' }}>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <TrendingUp size={16} color="#004E35" />
              <span>Audit Score History &amp; Report Export ({history.length} saved runs)</span>
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
              {history[0]
                ? `Latest run: Overall ${history[0].overallScore}/100 (${new Date(history[0].createdAt).toLocaleDateString()}) · Persisted in Postgres (audit_runs).`
                : 'Persisted in Postgres (audit_runs) so /audit opens instantaneously while tracking score progress over time.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={exportCsv}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <Download size={13} /> Export CSV
            </button>
            <button
              type="button"
              onClick={exportJson}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <Download size={13} /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => setHistoryExpanded((v) => !v)}
              aria-expanded={historyExpanded}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
            >
              {historyExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{historyExpanded ? 'Collapse' : 'Expand'}</span>
            </button>
          </div>
        </div>

        {historyExpanded && chartPoints.length >= 2 && (
          <div style={{ marginBottom: '14px', padding: '12px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #f1f5f9' }}>
            <svg viewBox="0 0 640 120" style={{ width: '100%', height: '120px', display: 'block' }} aria-label="Overall health score trend">
              {[25, 50, 75, 100].map((v) => {
                const y = 110 - v;
                return (
                  <g key={v}>
                    <line x1="28" y1={y} x2="628" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="4" y={y + 3} fontSize="9" fill="#94a3b8">{v}</text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="#004E35"
                strokeWidth="2.5"
                points={chartPoints
                  .map((pt, idx) => {
                    const x = 32 + (idx / Math.max(chartPoints.length - 1, 1)) * 590;
                    const y = 110 - pt.overallScore;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {chartPoints.map((pt, idx) => {
                const x = 32 + (idx / Math.max(chartPoints.length - 1, 1)) * 590;
                const y = 110 - pt.overallScore;
                return <circle key={pt.id} cx={x} cy={y} r="3.5" fill="#004E35" />;
              })}
            </svg>
          </div>
        )}

        {historyExpanded && history.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 12px' }}>Date</th>
                  <th style={{ padding: '8px 12px' }}>Overall</th>
                  <th style={{ padding: '8px 12px' }}>SEO</th>
                  <th style={{ padding: '8px 12px' }}>Links</th>
                  <th style={{ padding: '8px 12px' }}>AEO</th>
                  <th style={{ padding: '8px 12px' }}>GEO</th>
                  <th style={{ padding: '8px 12px' }}>Tech</th>
                  <th style={{ padding: '8px 12px' }}>404 Links</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 10).map((run) => (
                  <tr key={run.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 12px', color: '#334155' }}>{new Date(run.createdAt).toLocaleString()}</td>
                    <td style={{ padding: '8px 12px', fontWeight: 800, color: '#004E35' }}>{run.overallScore}</td>
                    <td style={{ padding: '8px 12px' }}>{run.seoScore}</td>
                    <td style={{ padding: '8px 12px' }}>{run.linksScore}</td>
                    <td style={{ padding: '8px 12px' }}>{run.aeoScore}</td>
                    <td style={{ padding: '8px 12px' }}>{run.geoScore}</td>
                    <td style={{ padding: '8px 12px' }}>{run.technicalScore}</td>
                    <td style={{ padding: '8px 12px', color: run.brokenLinksCount > 0 ? '#dc2626' : '#15803d', fontWeight: 700 }}>
                      {run.brokenLinksCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Media & Performance Hygiene + Bulk AI Alt-Text Generator (Collapsible) */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: mediaExpanded ? '1px solid #e2e8f0' : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div onClick={() => setMediaExpanded((v) => !v)} style={{ cursor: 'pointer' }}>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <ImageIcon size={16} color="#2F7ABE" />
              <span>Media Library Hygiene &amp; Bulk AI Alt-Text ({report.mediaAudit.length} assets)</span>
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
              {missingAltAssets.length} image(s) missing alt text · {report.summary.oversizedMediaCount} oversized (&gt;300 KB).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {missingAltAssets.length > 0 && (
              <button
                type="button"
                onClick={handleBulkGenerateAlt}
                disabled={altAiBusy}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: '0.78rem', fontWeight: 700, cursor: altAiBusy ? 'wait' : 'pointer' }}
              >
                {altAiBusy ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Wand2 size={13} />}
                <span>AI Generate Missing Alt Texts ({Math.min(missingAltAssets.length, 20)})</span>
              </button>
            )}
            {editedAltCount > 0 && (
              <button
                type="button"
                onClick={handleSaveAlts}
                disabled={altSaveBusy}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: altSaveBusy ? 'wait' : 'pointer' }}
              >
                <Save size={13} />
                <span>{altSaveBusy ? 'Saving…' : `Save ${editedAltCount} Alt Text(s)`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMediaExpanded((v) => !v)}
              aria-expanded={mediaExpanded}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
            >
              {mediaExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{mediaExpanded ? 'Collapse' : 'Expand'}</span>
            </button>
          </div>
        </div>

        {mediaExpanded && (
        <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
          {report.mediaAudit.slice(0, 60).map((asset: MediaAssetAuditRow, idx: number) => (
            <div
              key={asset.id}
              style={{
                padding: '11px 18px',
                borderBottom: idx < Math.min(report.mediaAudit.length, 60) - 1 ? '1px solid #f1f5f9' : 'none',
                display: 'grid',
                gridTemplateColumns: '48px minmax(180px, 1fr) minmax(220px, 1.2fr)',
                gap: '12px',
                alignItems: 'center',
              }}
            >
              <div style={{ width: '48px', height: '38px', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#f1f5f9', border: '1px solid #e2e8f0' }}>
                {asset.mimeType.startsWith('image/') && (
                  <img src={asset.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {asset.filename}
                </div>
                <div style={{ fontSize: '0.71rem', color: '#64748b' }}>
                  {Math.round(asset.fileSizeBytes / 1024)} KB · {asset.mimeType}
                  {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}
                </div>
                {asset.issues.length > 0 && (
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
                    {asset.issues.map((iss) => (
                      <span key={iss} style={{ fontSize: '0.67rem', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
                        {iss}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <input
                type="text"
                value={altEdits[asset.id] ?? asset.altText}
                onChange={(e) => setAltEdits((p) => ({ ...p, [asset.id]: e.target.value }))}
                placeholder="Enter accessible alt text (<= 125 chars)..."
                style={{ width: '100%', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
              />
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
