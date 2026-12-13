'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Link2Off,
  CornerUpRight,
  Globe,
  GitBranch,
  ArrowRightLeft,
  Wrench,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AuditedContentItem, ExternalLinkAuditRow } from '@/lib/audit/types';
import {
  applySiteWideUrlReplace,
  bypassAll301Redirects,
  previewSiteWideUrlReplace,
  replaceLinkInItem,
} from '../link-actions';
import { RedirectManagerPanel } from './RedirectManagerPanel';
import { NotFoundLogPanel } from './NotFoundLogPanel';
import { TabGuideCard } from './TabGuideCard';
import { InfoTooltip } from './FieldTooltip';
import { FIELD_HELP, ISSUE_HELP } from './audit-help-copy';

type LinksSubView = 'broken_internal' | 'external' | 'orphans' | 'redirects' | 'not_found';

interface LinksAndRedirectsTabProps {
  items: AuditedContentItem[];
  externalLinks: ExternalLinkAuditRow[];
  open404Count: number;
  activeRedirectsCount: number;
  onRefreshAudit: (toastMsg: string) => void;
  onToast: (toastMsg: string) => void;
}

export function LinksAndRedirectsTab({
  items,
  externalLinks,
  open404Count,
  activeRedirectsCount,
  onRefreshAudit,
  onToast,
}: LinksAndRedirectsTabProps) {
  const [subView, setSubView] = useState<LinksSubView>('broken_internal');
  const [replaceInputs, setReplaceInputs] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bypassBusy, setBypassBusy] = useState(false);

  // Site-wide find & replace state (collapsed by default to keep broken links immediately visible)
  const [rewriterOpen, setRewriterOpen] = useState(false);
  const [findUrl, setFindUrl] = useState('');
  const [replaceUrl, setReplaceUrl] = useState('');
  const [previewMatches, setPreviewMatches] = useState<Array<{ contentType: string; title: string; path: string; count: number }> | null>(null);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [findBusy, setFindBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemsWithLinkIssues = useMemo(
    () =>
      items.filter((i) =>
        i.issues.some((iss) =>
          ['broken_link', 'redirected_link', 'broken_media_url', 'broken_external_link'].includes(iss.code),
        ),
      ),
    [items],
  );

  const all301Pairs = useMemo(() => {
    const pairs: Array<{ oldUrl: string; newUrl: string }> = [];
    for (const item of items) {
      for (const iss of item.issues) {
        if (iss.code === 'redirected_link' && iss.targetUrl && iss.suggestedUrl) {
          pairs.push({ oldUrl: iss.targetUrl, newUrl: iss.suggestedUrl });
        }
      }
    }
    return pairs;
  }, [items]);

  const orphanItems = useMemo(
    () => items.filter((i) => i.issues.some((iss) => iss.code === 'orphan_page')),
    [items],
  );

  const handleSingleReplace = async (
    item: AuditedContentItem,
    oldUrl: string,
    defaultSuggested?: string,
  ) => {
    const key = `${item.id}::${oldUrl}`;
    const newUrl = (replaceInputs[key] ?? defaultSuggested ?? '').trim();
    if (!newUrl) {
      setError('Enter a destination URL before replacing.');
      return;
    }
    setBusyKey(key);
    setError(null);
    const res = await replaceLinkInItem({
      contentType: item.contentType,
      rawId: item.rawId,
      path: item.path,
      slug: item.slug,
      oldUrl,
      newUrl,
    });
    setBusyKey(null);
    if (!res.success) {
      setError(res.error || 'Replacement failed.');
      return;
    }
    onRefreshAudit(`Replaced ${res.replacements} occurrence(s) of ${oldUrl} → ${newUrl} on "${item.title}".`);
  };

  const handleBypassAll301 = async () => {
    if (all301Pairs.length === 0) return;
    setBypassBusy(true);
    setError(null);
    const res = await bypassAll301Redirects(all301Pairs);
    setBypassBusy(false);
    if (!res.success) {
      setError(res.error || '301 bypass failed.');
      return;
    }
    onRefreshAudit(`Bypassed 301 redirects across ${res.affectedItems} item(s) (${res.totalReplacements} links updated directly to 200 OK).`);
  };

  const handlePreviewSiteWide = async () => {
    if (!findUrl.trim()) return;
    setFindBusy(true);
    setError(null);
    const res = await previewSiteWideUrlReplace(findUrl.trim());
    setFindBusy(false);
    if (!res.success) {
      setError(res.error || 'Preview failed.');
      return;
    }
    setPreviewMatches(res.matches);
    setPreviewTotal(res.totalOccurrences);
  };

  const handleApplySiteWide = async () => {
    if (!findUrl.trim() || !replaceUrl.trim()) return;
    setFindBusy(true);
    setError(null);
    const res = await applySiteWideUrlReplace({
      oldUrl: findUrl.trim(),
      newUrl: replaceUrl.trim(),
      confirmed: true,
    });
    setFindBusy(false);
    if (!res.success) {
      setError(res.error || 'Site-wide replace failed.');
      return;
    }
    setPreviewMatches(null);
    setFindUrl('');
    setReplaceUrl('');
    onRefreshAudit(`Site-wide replace updated ${res.totalReplacements} link(s) across ${res.affectedItems} item(s) (with revision snapshots).`);
  };

  const brokenExtCount = externalLinks.filter((e) => e.status === 'broken').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <TabGuideCard
        tabTitle="Links, 404s & Redirects"
        plainSummary="Keeps visitors from ever hitting a dead 'Page Not Found' screen by fixing broken links and forwarding old URLs automatically."
        accentColor="#2F7ABE"
        steps={[
          'Start with "Broken Links, 301s & Media" to fix any dead links inside your articles or pages.',
          'Check "Live 404 Hit Log" to see real missing URLs visitors tried to open — click "Create Redirect" to send them to the right page.',
          'Whenever you rename or retire a page, add a 301 rule in "Redirect Manager" so Google rankings transfer smoothly.',
        ]}
        useCases={[
          {
            title: 'Broken Links & 301s',
            whenToUse: 'A button or text link inside a page points to a missing page or an old redirected URL.',
            howItHelps: 'Updates the link directly inside the article in one click and keeps a backup snapshot.',
            actionLabel: 'View Broken Links',
            onAction: () => setSubView('broken_internal'),
          },
          {
            title: 'Redirect Manager (301/302)',
            whenToUse: 'You changed a page URL (e.g. /old-service → /new-service) or shared an old link on LinkedIn/email.',
            howItHelps: 'Automatically forwards visitors and Google from the old URL to the new destination.',
            actionLabel: 'Manage Redirects',
            onAction: () => setSubView('redirects'),
          },
          {
            title: 'Live 404 Hit Log',
            whenToUse: 'You want to see which missing links real visitors or bots are hitting on envintglobal.com.',
            howItHelps: 'Lets you turn any real 404 error into a working 301 redirect in seconds.',
            actionLabel: `Check 404 Log (${open404Count})`,
            onAction: () => setSubView('not_found'),
          },
          {
            title: 'Orphan Pages',
            whenToUse: 'A published page has zero other Envint pages linking to it.',
            howItHelps: 'Shows isolated articles so you can link to them from hub pages and boost their Google visibility.',
            actionLabel: `View Orphans (${orphanItems.length})`,
            onAction: () => setSubView('orphans'),
          },
        ]}
      />

      {/* Sub-view Switcher */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {(
          [
            { id: 'broken_internal', label: `Broken Links, 301s & Media (${itemsWithLinkIssues.length})`, icon: Link2Off },
            { id: 'external', label: `External Links (${brokenExtCount} broken / ${externalLinks.length})`, icon: Globe },
            { id: 'orphans', label: `Orphan Pages (${orphanItems.length})`, icon: GitBranch },
            { id: 'redirects', label: `Redirect Manager (${activeRedirectsCount})`, icon: ArrowRightLeft },
            { id: 'not_found', label: `Live 404 Hit Log (${open404Count})`, icon: AlertTriangle },
          ] as Array<{ id: LinksSubView; label: string; icon: typeof Link2Off }>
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

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      {subView === 'broken_internal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Power Tools Strip: Collapsible Site-Wide Find & Replace + 1-Click Bypass 301s */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: rewriterOpen ? '12px' : 0 }}>
              <div onClick={() => setRewriterOpen((v) => !v)} style={{ cursor: 'pointer', flex: 1, minWidth: '220px' }}>
                <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                  Bulk Find &amp; Replace an Old Link Everywhere
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
                  Need to swap one moved URL across all pages &amp; articles at once? Expand to preview &amp; replace safely (backups saved automatically).
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {all301Pairs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBypassAll301}
                    disabled={bypassBusy}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#2F7ABE',
                      color: '#ffffff',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: bypassBusy ? 'wait' : 'pointer',
                    }}
                  >
                    {bypassBusy ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CornerUpRight size={14} />}
                    <span>Clean Up All {all301Pairs.length} Redirected Links</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRewriterOpen((v) => !v)}
                  aria-expanded={rewriterOpen}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 11px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#0f172a',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {rewriterOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>{rewriterOpen ? 'Collapse' : 'Open Find & Replace'}</span>
                </button>
              </div>
            </div>

            {rewriterOpen && (
            <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '10px', alignItems: 'center' }}>
              <input
                type="text"
                value={findUrl}
                onChange={(e) => {
                  setFindUrl(e.target.value);
                  setPreviewMatches(null);
                }}
                placeholder="Find broken or moved URL (e.g. /old-article)"
                style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
              <input
                type="text"
                value={replaceUrl}
                onChange={(e) => setReplaceUrl(e.target.value)}
                placeholder="Replace with canonical URL (e.g. /new-article/)"
                style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
              <button
                type="button"
                onClick={handlePreviewSiteWide}
                disabled={findBusy || !findUrl.trim()}
                style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
              >
                {findBusy ? 'Scanning…' : 'Preview Impact'}
              </button>
            </div>

            {previewMatches !== null && (
              <div style={{ marginTop: '12px', padding: '12px 14px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                    Found {previewTotal} occurrence(s) across {previewMatches.length} item(s)
                  </div>
                  {previewTotal > 0 && replaceUrl.trim() && (
                    <button
                      type="button"
                      onClick={handleApplySiteWide}
                      disabled={findBusy}
                      style={{ padding: '7px 14px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Confirm &amp; Replace Everywhere ({previewTotal})
                    </button>
                  )}
                </div>
                {previewMatches.length > 0 && (
                  <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {previewMatches.slice(0, 12).map((m, idx) => (
                      <span key={idx} style={{ fontSize: '0.73rem', padding: '3px 8px', borderRadius: '6px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', color: '#334155' }}>
                        {m.contentType}: {m.title} ({m.count})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            </div>
            )}
          </div>

          {/* Per-Item Broken & Redirected Link Rows */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
            {itemsWithLinkIssues.length === 0 ? (
              <div style={{ padding: '44px', textAlign: 'center', color: '#15803d', fontSize: '0.9rem', fontWeight: 600 }}>
                <CheckCircle2 size={20} style={{ verticalAlign: 'middle', marginRight: '8px' }} />
                Zero broken internal links, 301 redirect chains, or broken media URLs detected!
              </div>
            ) : (
              itemsWithLinkIssues.map((item, idx) => {
                const linkIssues = item.issues.filter((iss) =>
                  ['broken_link', 'redirected_link', 'broken_media_url', 'broken_external_link'].includes(iss.code),
                );
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '16px 20px',
                      borderBottom: idx < itemsWithLinkIssues.length - 1 ? '1px solid #f1f5f9' : 'none',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>{item.title}</span>{' '}
                        <code style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.path}</code>
                      </div>
                      <Link href={item.studioHref} style={{ fontSize: '0.76rem', fontWeight: 600, color: '#2F7ABE', textDecoration: 'none' }}>
                        Open in Studio →
                      </Link>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {linkIssues.map((iss, iIdx) => {
                        const targetUrl = iss.targetUrl || iss.detail || '';
                        const rowKey = `${item.id}::${targetUrl}`;
                        const inputVal = replaceInputs[rowKey] ?? iss.suggestedUrl ?? '';
                        const isBusy = busyKey === rowKey;
                        return (
                          <div
                            key={`${iss.code}-${iIdx}`}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                              flexWrap: 'wrap',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              backgroundColor: iss.severity === 'error' ? '#fef2f2' : '#fffbeb',
                              border: iss.severity === 'error' ? '1px solid #fecaca' : '1px solid #fde68a',
                            }}
                          >
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: iss.severity === 'error' ? '#991b1b' : '#92400e', flex: 1, minWidth: '220px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span>{iss.message}</span>
                              <InfoTooltip
                                size={11}
                                help={
                                  ISSUE_HELP[iss.code] || {
                                    title: iss.message,
                                    whatItIs: 'Link health issue detected inside this page.',
                                    whenToUse: 'Enter the working destination URL on the right and click "Fix Link Here".',
                                  }
                                }
                              />
                            </div>
                            {targetUrl && (
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <input
                                  type="text"
                                  value={inputVal}
                                  onChange={(e) => setReplaceInputs((p) => ({ ...p, [rowKey]: e.target.value }))}
                                  placeholder="/replacement-url/"
                                  style={{ width: '210px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.76rem', backgroundColor: '#ffffff' }}
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSingleReplace(item, targetUrl, iss.suggestedUrl)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    backgroundColor: '#004E35',
                                    color: '#ffffff',
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    cursor: isBusy ? 'wait' : 'pointer',
                                  }}
                                >
                                  <Wrench size={12} />
                                  <span>{isBusy ? 'Fixing…' : 'Fix Link Here'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subView === 'external' && (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#0f172a' }}>
              Outbound External Link Audit ({externalLinks.length} unique URLs probed safely)
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
              Separates definitive 404/410/5xx dead links from bot-protected 403/429 hosts (e.g. LinkedIn or Cloudflare).
            </p>
          </div>
          {externalLinks.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
              No external outbound links found in audited content.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '10px 16px' }}>Status</th>
                    <th style={{ padding: '10px 16px' }}>External URL</th>
                    <th style={{ padding: '10px 16px' }}>Referenced On</th>
                  </tr>
                </thead>
                <tbody>
                  {externalLinks.map((row) => (
                    <tr key={row.url} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}>
                        <InfoTooltip
                          help={{
                            title:
                              row.status === 'broken'
                                ? `Dead External Link (${row.httpStatus || 'Error'})`
                                : row.status === 'ok'
                                  ? `Working External Link (HTTP ${row.httpStatus || 200})`
                                  : row.status === 'timeout'
                                    ? 'Website Timed Out'
                                    : `Bot Firewall Check (${row.httpStatus || 403})`,
                            whatItIs:
                              row.status === 'broken'
                                ? 'This outside website returned a definite error — visitors clicking it will see a broken page.'
                                : row.status === 'ok'
                                  ? 'Verified live and reachable.'
                                  : row.status === 'timeout'
                                    ? 'The external website took too long to answer our check. Click the URL once to confirm manually.'
                                    : 'This site (like LinkedIn or Cloudflare) blocks automated checkers even though it usually opens normally for real humans.',
                            whenToUse:
                              row.status === 'broken'
                                ? 'Open the listed Envint page and replace or remove this dead link.'
                                : row.status === 'ok'
                                  ? 'No action needed.'
                                  : 'Click the URL once in your browser to double-check.',
                          }}
                        >
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontSize: '0.71rem',
                              fontWeight: 700,
                              backgroundColor:
                                row.status === 'broken'
                                  ? '#fef2f2'
                                  : row.status === 'ok'
                                    ? '#ecfdf5'
                                    : '#fffbeb',
                              color:
                                row.status === 'broken'
                                  ? '#b91c1c'
                                  : row.status === 'ok'
                                    ? '#065f46'
                                    : '#92400e',
                            }}
                          >
                            {row.status === 'broken'
                              ? `Broken (${row.httpStatus || 'ERR'})`
                              : row.status === 'ok'
                                ? `OK (${row.httpStatus || 200})`
                                : row.status === 'timeout'
                                  ? 'Timeout'
                                  : `Bot Check (${row.httpStatus || 403})`}
                          </span>
                        </InfoTooltip>
                      </td>
                      <td style={{ padding: '10px 16px', maxWidth: '420px', wordBreak: 'break-all' }}>
                        <a href={row.url} target="_blank" rel="noopener noreferrer" style={{ color: '#2F7ABE', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span>{row.url}</span>
                          <ExternalLink size={11} />
                        </a>
                      </td>
                      <td style={{ padding: '10px 16px', color: '#475569' }}>
                        {row.usedOn.map((u) => u.path).slice(0, 3).join(', ')}
                        {row.usedOn.length > 3 ? ` +${row.usedOn.length - 3} more` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subView === 'orphans' && (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
              <span>Orphan Pages ({orphanItems.length} pages with 0 incoming internal links)</span>
              <InfoTooltip help={FIELD_HELP.orphanPages} />
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
              Pages with zero internal links are harder for Google and AI crawlers to discover. Add links from the suggested topic-matched source pages below.
            </p>
          </div>
          {orphanItems.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: '#15803d', fontWeight: 600 }}>
              Every published page is connected in your internal link graph!
            </div>
          ) : (
            orphanItems.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  padding: '14px 18px',
                  borderBottom: idx < orphanItems.length - 1 ? '1px solid #f1f5f9' : 'none',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>
                    {item.title} <code style={{ fontWeight: 400, fontSize: '0.74rem', color: '#64748b' }}>{item.path}</code>
                  </div>
                  {item.suggestedLinkSources.length > 0 && (
                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '0.74rem', color: '#475569' }}>
                      <span>Suggested source pages to link from:</span>
                      {item.suggestedLinkSources.map((src) => (
                        <Link
                          key={src.path}
                          href={`/pages/editor?slug=${encodeURIComponent(src.path)}`}
                          style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {src.title.slice(0, 36)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                <Link href={item.studioHref} style={{ fontSize: '0.76rem', fontWeight: 600, color: '#004E35', textDecoration: 'none' }}>
                  Edit Page →
                </Link>
              </div>
            ))
          )}
        </div>
      )}

      {subView === 'redirects' && <RedirectManagerPanel onToast={onToast} />}
      {subView === 'not_found' && <NotFoundLogPanel onToast={onToast} />}
    </div>
  );
}
