'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal,
  Wand2,
} from 'lucide-react';
import type { AuditContentType, AuditedContentItem } from '@/lib/audit/types';
import type { AuditReferenceCatalog } from '../actions';
import { QuickFixDrawer } from './QuickFixDrawer';
import { BulkAiFixModal } from './BulkAiFixModal';
import { TabGuideCard } from './TabGuideCard';
import { InfoTooltip } from './FieldTooltip';
import { ISSUE_HELP } from './audit-help-copy';

type SeoFilter = 'ALL_SEO' | 'META' | 'DUPLICATES' | 'CANONICAL_NOINDEX' | 'STRUCTURE' | 'ALT_MEDIA' | 'HEALTHY';
type TypeFilter = 'ALL' | AuditContentType;

interface OnPageSeoTabProps {
  items: AuditedContentItem[];
  catalog: AuditReferenceCatalog;
  onRefreshAudit: (toastMsg: string) => void;
}

export function OnPageSeoTab({ items, catalog, onRefreshAudit }: OnPageSeoTabProps) {
  const [filter, setFilter] = useState<SeoFilter>('ALL_SEO');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drawerItem, setDrawerItem] = useState<AuditedContentItem | null>(null);
  const [bulkItems, setBulkItems] = useState<AuditedContentItem[] | null>(null);

  const seoIssuesFor = (item: AuditedContentItem) =>
    item.issues.filter((i) => i.category === 'seo' || i.category === 'media');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'ALL' && item.contentType !== typeFilter) return false;
      const sIssues = seoIssuesFor(item);
      if (filter === 'ALL_SEO' && sIssues.length === 0) return false;
      if (filter === 'HEALTHY' && sIssues.length > 0) return false;
      if (
        filter === 'META' &&
        !sIssues.some((i) =>
          ['missing_seo_title', 'seo_title_short', 'seo_title_long', 'missing_seo_description', 'seo_description_short', 'seo_description_long'].includes(i.code),
        )
      ) {
        return false;
      }
      if (
        filter === 'DUPLICATES' &&
        !sIssues.some((i) => i.code === 'duplicate_seo_title' || i.code === 'duplicate_seo_description')
      ) {
        return false;
      }
      if (
        filter === 'CANONICAL_NOINDEX' &&
        !sIssues.some((i) => i.code === 'malformed_canonical' || i.code === 'canonical_mismatch' || i.code === 'unintended_noindex')
      ) {
        return false;
      }
      if (
        filter === 'STRUCTURE' &&
        !sIssues.some((i) => ['missing_h1', 'multiple_h1', 'skipped_heading_level', 'thin_content'].includes(i.code))
      ) {
        return false;
      }
      if (
        filter === 'ALT_MEDIA' &&
        !sIssues.some((i) => ['missing_cover_image', 'missing_category', 'missing_image_alt'].includes(i.code))
      ) {
        return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        sIssues.some((i) => i.message.toLowerCase().includes(q))
      );
    });
  }, [items, filter, typeFilter, query]);

  const missingMetaItems = useMemo(
    () =>
      items.filter((i) =>
        i.issues.some((x) =>
          ['missing_seo_title', 'seo_title_long', 'missing_seo_description', 'seo_description_long'].includes(x.code),
        ),
      ),
    [items],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openBulkForSelected = () => {
    const picked = items.filter((i) => selectedIds.has(i.id));
    if (picked.length > 0) setBulkItems(picked);
  };

  const typeLabel = (t: AuditContentType) =>
    t === 'case-study'
      ? 'Case Study'
      : t === 'team-member'
        ? 'Team'
        : t === 'service'
          ? 'Service'
          : t === 'insight'
            ? 'Insight'
            : 'Page';

  return (
    <div>
      <TabGuideCard
        tabTitle="Search Basics (On-Page SEO)"
        plainSummary="Controls the title, summary description, headings, and cover image Google shows for each page on envintglobal.com."
        accentColor="#004E35"
        steps={[
          'Pick a filter pill below (start with "Title & Desc" or "Duplicates" for the biggest Google impact).',
          'Click "Quick Fix" on any single page to edit and save live, OR tick checkboxes and click "Bulk AI Fix" to draft up to 20 pages at once.',
          'Every save updates the live website automatically — no developer or redeploy needed.',
        ]}
        useCases={[
          {
            title: 'Bulk AI Fix All Meta',
            whenToUse: 'Many articles or pages are missing a Google SEO Title or Meta Description.',
            howItHelps: 'AI reads each page and drafts crisp Google-sized titles (≤60 chars) & descriptions (≤160 chars) for your review.',
            actionLabel: missingMetaItems.length > 0 ? `Fix ${Math.min(missingMetaItems.length, 20)} Pages with AI` : 'View Title & Desc Flags',
            onAction: () => {
              if (missingMetaItems.length > 0) setBulkItems(missingMetaItems);
              else setFilter('META');
            },
          },
          {
            title: 'Duplicates Filter',
            whenToUse: 'Two or more pages accidentally share the exact same Google title or description.',
            howItHelps: 'Stops pages from competing against each other in Google search results.',
            actionLabel: 'Show Duplicates',
            onAction: () => setFilter('DUPLICATES'),
          },
          {
            title: 'Canonical / noIndex Safety',
            whenToUse: 'A live page is accidentally hidden from Google (noIndex) or points to the wrong main URL.',
            howItHelps: 'Ensures important Envint pages are actually visible on Google.',
            actionLabel: 'Check Indexing Flags',
            onAction: () => setFilter('CANONICAL_NOINDEX'),
          },
          {
            title: 'Alt, Cover & Categories',
            whenToUse: 'Articles are missing a cover image, image description (alt text), or category tag.',
            howItHelps: 'Makes cards look sharp on the site and improves Google Image & accessibility scores.',
            actionLabel: 'Show Media & Tag Gaps',
            onAction: () => setFilter('ALT_MEDIA'),
          },
        ]}
      />

      {/* Action Toolbar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          overflow: 'visible',
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {(
              [
                { id: 'ALL_SEO', label: `All SEO Flags (${items.filter((i) => seoIssuesFor(i).length > 0).length})` },
                { id: 'META', label: `Title & Desc (${missingMetaItems.length})` },
                {
                  id: 'DUPLICATES',
                  label: `Duplicates (${items.filter((i) => i.issues.some((x) => x.code === 'duplicate_seo_title' || x.code === 'duplicate_seo_description')).length})`,
                },
                {
                  id: 'CANONICAL_NOINDEX',
                  label: `Canonical / noIndex (${items.filter((i) => i.issues.some((x) => ['malformed_canonical', 'canonical_mismatch', 'unintended_noindex'].includes(x.code))).length})`,
                },
                {
                  id: 'STRUCTURE',
                  label: `Headings & Thin (${items.filter((i) => i.issues.some((x) => ['missing_h1', 'multiple_h1', 'skipped_heading_level', 'thin_content'].includes(x.code))).length})`,
                },
                {
                  id: 'ALT_MEDIA',
                  label: `Alt, Cover & Cats (${items.filter((i) => i.issues.some((x) => ['missing_cover_image', 'missing_category', 'missing_image_alt'].includes(x.code))).length})`,
                },
                { id: 'HEALTHY', label: `SEO Clean (${items.filter((i) => seoIssuesFor(i).length === 0).length})` },
              ] as Array<{ id: SeoFilter; label: string }>
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '999px',
                    border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                    backgroundColor: active ? '#ecfdf5' : '#ffffff',
                    color: active ? '#065f46' : '#475569',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={openBulkForSelected}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 13px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#2F7ABE',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Wand2 size={14} />
                <span>Bulk AI Fix Selected ({selectedIds.size})</span>
              </button>
            ) : (
              missingMetaItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkItems(missingMetaItems)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 13px',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={14} />
                  <span>Bulk AI Fix All Meta ({Math.min(missingMetaItems.length, 20)})</span>
                </button>
              )
            )}

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontWeight: 600, color: '#334155', backgroundColor: '#ffffff' }}
            >
              <option value="ALL">All Types ({items.length})</option>
              <option value="page">Pages</option>
              <option value="insight">Insights</option>
              <option value="case-study">Case Studies</option>
              <option value="service">Services</option>
              <option value="team-member">Team Members</option>
            </select>

            <div style={{ position: 'relative', minWidth: '210px' }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, URL, issue..."
                style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>
          </div>
        </div>

        {/* Visual Legend Bar so non-technical users know what Red / Amber / Grey / Green badges mean */}
        <div
          style={{
            padding: '8px 18px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '0.72rem',
            color: '#475569',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: '#dc2626' }} />
              <strong>Red = High Priority</strong> (fix first)
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: '#d97706' }} />
              <strong>Amber = Recommended</strong> (improves clicks &amp; ranking)
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: '#16a34a' }} />
              <strong>Green = All Checks Passed</strong>
            </span>
          </div>
          <span style={{ color: '#64748b', fontStyle: 'italic' }}>
            Tip: Hover or click any colored issue badge below for a plain-English explanation &amp; fix.
          </span>
        </div>

        {/* Rows */}
        {filtered.length === 0 ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
            {filter === 'HEALTHY' ? 'No items match this filter.' : 'Zero On-Page SEO issues found in this view!'}
          </div>
        ) : (
          <div>
            {filtered.map((item, idx) => {
              const sIssues = seoIssuesFor(item);
              const checked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  style={{
                    padding: '15px 18px',
                    borderBottom: idx < filtered.length - 1 ? '1px solid #f1f5f9' : 'none',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '14px',
                    flexWrap: 'wrap',
                    backgroundColor: checked ? '#f0fdf440' : 'transparent',
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px', flex: 1, minWidth: '280px' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(item.id)}
                      aria-label={`Select ${item.title}`}
                      style={{ marginTop: '4px', accentColor: '#004E35', cursor: 'pointer' }}
                    />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '5px',
                            backgroundColor: '#f1f5f9',
                            color: '#334155',
                            border: '1px solid #cbd5e1',
                          }}
                        >
                          {typeLabel(item.contentType)}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>{item.title}</span>
                        <code style={{ fontSize: '0.74rem', color: '#64748b' }}>{item.path}</code>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          {item.wordCount} words · H1:{item.h1Count}
                        </span>
                      </div>

                      {sIssues.length === 0 ? (
                        <div style={{ marginTop: '7px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: 600, color: '#15803d', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '3px 9px', borderRadius: '6px' }}>
                          <CheckCircle2 size={12} />
                          <span>All On-Page SEO, structure &amp; media checks passed</span>
                          <InfoTooltip
                            size={11}
                            help={{
                              title: 'Why Is This Green?',
                              whatItIs: 'This page passed every Google basics check: optimal SEO Title, Meta Description, clean H1 heading structure, cover image, categories, and image alt text.',
                            }}
                          />
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '7px' }}>
                          {sIssues.map((iss, iIdx) => {
                            const palette =
                              iss.severity === 'error'
                                ? { bg: '#fef2f2', border: '#fecaca', color: '#b91c1c' }
                                : iss.severity === 'warning'
                                  ? { bg: '#fffbeb', border: '#fde68a', color: '#b45309' }
                                  : { bg: '#f1f5f9', border: '#cbd5e1', color: '#475569' };
                            const helpSpec = ISSUE_HELP[iss.code] || {
                              title: iss.message,
                              whatItIs: 'Detected during the automated site health check.',
                              whenToUse: 'Click "Quick Fix" on the right to review and resolve.',
                            };
                            return (
                              <InfoTooltip key={`${iss.code}-${iIdx}`} help={helpSpec}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontSize: '0.73rem',
                                    fontWeight: 600,
                                    backgroundColor: palette.bg,
                                    border: `1px solid ${palette.border}`,
                                    color: palette.color,
                                  }}
                                >
                                  <AlertTriangle size={11} />
                                  <span>{iss.message}</span>
                                </span>
                              </InfoTooltip>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => setDrawerItem(item)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 12px',
                        borderRadius: '7px',
                        border: 'none',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <SlidersHorizontal size={13} />
                      <span>Quick Fix</span>
                    </button>
                    <a
                      href={item.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', color: '#475569', fontSize: '0.76rem', fontWeight: 600, textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} />
                      <span>Live</span>
                    </a>
                    <Link
                      href={item.studioHref}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.76rem', fontWeight: 600, textDecoration: 'none' }}
                    >
                      <span>Studio</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <QuickFixDrawer
        item={drawerItem}
        catalog={catalog}
        onClose={() => setDrawerItem(null)}
        onSaved={(msg) => onRefreshAudit(msg)}
      />

      {bulkItems && (
        <BulkAiFixModal
          items={bulkItems}
          onClose={() => setBulkItems(null)}
          onApplied={(count) => {
            setSelectedIds(new Set());
            onRefreshAudit(`Applied ${count} AI SEO metadata fix(es) and revalidated live cache.`);
          }}
        />
      )}
    </div>
  );
}
