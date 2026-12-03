'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Sidebar } from '@/components/Sidebar';
import {
  runContentHealthAudit,
  type AuditReport,
  type AuditedContentItem,
} from './actions';
import {
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  Link2Off,
  Search,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  FileWarning,
  ImageOff,
  AlertCircle,
  CornerUpRight,
} from 'lucide-react';

type IssueFilter = 'ALL_ISSUES' | 'BROKEN_LINKS' | 'REDIRECTED_LINKS' | 'SEO' | 'MEDIA_CATS' | 'HEALTHY';
type TypeFilter = 'ALL' | 'insight' | 'case-study' | 'page';

export default function ContentAuditPage() {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('ALL_ISSUES');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await runContentHealthAudit();
    if (res.success && res.report) {
      setReport(res.report);
    } else {
      setError(res.error || 'Could not run content health audit.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const filteredItems = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.items.filter((item) => {
      if (typeFilter !== 'ALL' && item.contentType !== typeFilter) return false;
      if (issueFilter === 'ALL_ISSUES' && item.issues.length === 0) return false;
      if (issueFilter === 'HEALTHY' && item.issues.length > 0) return false;
      if (issueFilter === 'BROKEN_LINKS' && !item.issues.some((i) => i.code === 'broken_link')) return false;
      if (issueFilter === 'REDIRECTED_LINKS' && !item.issues.some((i) => i.code === 'redirected_link')) return false;
      if (issueFilter === 'SEO' && !item.issues.some((i) => i.category === 'seo')) return false;
      if (issueFilter === 'MEDIA_CATS' && !item.issues.some((i) => i.category === 'media')) return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.issues.some((i) => i.message.toLowerCase().includes(q))
      );
    });
  }, [report, issueFilter, typeFilter, searchQuery]);

  const typeLabel = (t: AuditedContentItem['contentType']) =>
    t === 'case-study' ? 'Case Study' : t === 'insight' ? 'Insight' : 'Page';

  const typeColors = (t: AuditedContentItem['contentType']) =>
    t === 'case-study'
      ? { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' }
      : t === 'insight'
        ? { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' }
        : { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/audit" />

      <main style={{ flex: 1, padding: '32px 36px', width: '100%', minWidth: 0 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
          <div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldCheck size={27} color="#004E35" />
              <span>SEO &amp; Broken Link Health Audit</span>
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '4px 0 0' }}>
              Automatically scans all published pages, insights, and case studies for broken internal links, missing SEO metadata, cover images, and categories.
            </p>
          </div>

          <button
            type="button"
            onClick={loadAudit}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#004E35',
              color: '#ffffff',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.7 : 1,
            }}
          >
            <RefreshCw size={15} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>{loading ? 'Scanning Site…' : 'Re-run Audit'}</span>
          </button>
        </div>

        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', marginBottom: '20px', fontSize: '0.88rem' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          {[
            {
              label: 'Site Health Score',
              value: report ? `${report.summary.healthScorePct}%` : '—',
              sub: report ? `${report.summary.healthyCount}/${report.summary.totalChecked} published items clean` : 'Scanning...',
              icon: CheckCircle2,
              color: (report?.summary.healthScorePct ?? 100) >= 80 ? '#16a34a' : '#d97706',
            },
            {
              label: 'Broken Links (404)',
              value: report ? String(report.summary.brokenLinksCount) : '—',
              sub: report
                ? `${report.summary.redirectedLinksCount} redirected (301) links found`
                : 'Verified via live HTTP check',
              icon: Link2Off,
              color: (report?.summary.brokenLinksCount ?? 0) > 0 ? '#dc2626' : '#16a34a',
            },
            {
              label: 'SEO Meta Flags',
              value: report ? String(report.summary.missingSeoCount) : '—',
              sub: 'Missing or oversized title / description',
              icon: FileWarning,
              color: '#d97706',
            },
            {
              label: 'Missing Cover / Category',
              value: report ? String(report.summary.missingMediaOrCategoryCount) : '—',
              sub: 'Cards missing thumbnail or hub tag',
              icon: ImageOff,
              color: '#3079bd',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>{card.label}</div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>{card.value}</div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>{card.sub}</div>
                </div>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: `${card.color}15`, color: card.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={20} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Bar + Table */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {(
                [
                  { id: 'ALL_ISSUES', label: `Needs Attention (${report?.summary.itemsWithIssues ?? 0})` },
                  { id: 'BROKEN_LINKS', label: `Broken 404 (${report?.items.filter((i) => i.issues.some((x) => x.code === 'broken_link')).length ?? 0})` },
                  { id: 'REDIRECTED_LINKS', label: `301 Redirects (${report?.items.filter((i) => i.issues.some((x) => x.code === 'redirected_link')).length ?? 0})` },
                  { id: 'SEO', label: `SEO Flags (${report?.items.filter((i) => i.issues.some((x) => x.category === 'seo')).length ?? 0})` },
                  { id: 'MEDIA_CATS', label: `Cover & Categories (${report?.items.filter((i) => i.issues.some((x) => x.category === 'media')).length ?? 0})` },
                  { id: 'HEALTHY', label: `Healthy (${report?.summary.healthyCount ?? 0})` },
                ] as Array<{ id: IssueFilter; label: string }>
              ).map((tab) => {
                const active = issueFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setIssueFilter(tab.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                      backgroundColor: active ? '#ecfdf5' : '#ffffff',
                      color: active ? '#065f46' : '#475569',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 600, color: '#334155', backgroundColor: '#ffffff' }}
              >
                <option value="ALL">All Types</option>
                <option value="insight">Insights</option>
                <option value="case-study">Case Studies</option>
                <option value="page">Pages</option>
              </select>

              <div style={{ position: 'relative', minWidth: '220px' }}>
                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="search"
                  placeholder="Filter by title, URL, or issue..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
              Auditing all published pages, insights, case studies, and internal links…
            </div>
          ) : filteredItems.length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
              {issueFilter === 'HEALTHY' ? 'No items match this filter.' : '🎉 Zero issues found in this category!'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {filteredItems.map((item, idx) => {
                const tc = typeColors(item.contentType);
                return (
                  <div
                    key={item.id}
                    className="admin-table-row"
                    style={{
                      padding: '16px 20px',
                      borderBottom: idx < filteredItems.length - 1 ? '1px solid #f1f5f9' : 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '16px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 7px', borderRadius: '5px', backgroundColor: tc.bg, color: tc.color, border: `1px solid ${tc.border}` }}>
                          {typeLabel(item.contentType)}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>{item.title}</span>
                        <code style={{ fontSize: '0.76rem', color: '#64748b' }}>{item.path}</code>
                      </div>

                      {item.issues.length === 0 ? (
                        <div style={{ marginTop: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', fontWeight: 600, color: '#15803d', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '3px 9px', borderRadius: '6px' }}>
                          <CheckCircle2 size={12} />
                          <span>All SEO, media, category, and internal link checks passed</span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                          {item.issues.map((issue, iIdx) => {
                            const style =
                              issue.severity === 'error'
                                ? { bg: '#fef2f2', border: '#fecaca', color: '#b91c1c' }
                                : issue.severity === 'warning'
                                  ? { bg: '#fffbeb', border: '#fde68a', color: '#b45309' }
                                  : { bg: '#f1f5f9', border: '#cbd5e1', color: '#475569' };
                            return (
                              <span
                                key={`${issue.code}-${iIdx}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '3px 9px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: 600,
                                  backgroundColor: style.bg,
                                  border: `1px solid ${style.border}`,
                                  color: style.color,
                                }}
                              >
                                {issue.code === 'broken_link' ? (
                                  <Link2Off size={11} />
                                ) : issue.code === 'redirected_link' ? (
                                  <CornerUpRight size={11} />
                                ) : (
                                  <AlertTriangle size={11} />
                                )}
                                <span>{issue.message}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <a
                        href={item.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', color: '#475569', fontSize: '0.78rem', fontWeight: 600, textDecoration: 'none' }}
                      >
                        <ExternalLink size={13} />
                        <span>Live</span>
                      </a>
                      <Link
                        href={item.studioHref}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.78rem', fontWeight: 600, textDecoration: 'none' }}
                      >
                        <Sparkles size={13} color="#34d399" />
                        <span>Fix in Studio</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
