'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Search,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Settings,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type {
  LiveSearchPerformanceSnapshot,
  ProviderPerformanceResult,
} from '@/lib/audit/search-console';
import { fetchLiveSearchConsoleMetrics } from '../aeo-geo-actions';
import { InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

function ProviderCard({
  title,
  accent,
  data,
}: {
  title: string;
  accent: string;
  data: ProviderPerformanceResult;
}) {
  if (!data.connected) {
    return (
      <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px dashed #cbd5e1', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>{title}</div>
        <div style={{ fontSize: '0.78rem', color: '#64748b', lineHeight: 1.5 }}>
          Not connected yet. A Super Admin can add the encrypted API credential in{' '}
          <Link href="/settings" style={{ color: '#004E35', fontWeight: 700 }}>
            Settings → Search Engine API Keys
          </Link>
          .
        </div>
      </div>
    );
  }

  if (!data.ok) {
    return (
      <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertCircle size={15} /> {title} ({data.siteLabel})
        </div>
        <div style={{ fontSize: '0.78rem', color: '#b91c1c' }}>{data.error || 'Could not load metrics.'}</div>
      </div>
    );
  }

  return (
    <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.9rem', color: accent }}>{title}</div>
          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{data.siteLabel} · {data.windowLabel}</div>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
        {(
          [
            ['Clicks', data.totalClicks.toLocaleString(), FIELD_HELP.searchMetricsClicks, 'left'],
            ['Impressions', data.totalImpressions.toLocaleString(), FIELD_HELP.searchMetricsImpressions, 'left'],
            ['Avg CTR', `${data.avgCtr}%`, FIELD_HELP.searchMetricsCtr, 'center'],
            ['Avg Pos', data.avgPosition ? `#${data.avgPosition}` : '—', FIELD_HELP.searchMetricsPosition, 'right'],
          ] as const
        ).map(([label, val, help, align]) => (
          <div key={label} style={{ padding: '8px 10px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center' }}>
              <span>{label}</span>
              <InfoTooltip help={help} size={11} align={align} />
            </div>
            <div style={{ fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>{val}</div>
          </div>
        ))}
      </div>

      {/* Top Queries */}
      {data.topQueries.length > 0 && (
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', marginBottom: '6px' }}>
            Top Search Queries
          </div>
          <div style={{ maxHeight: '190px', overflowY: 'auto', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                  <th style={{ padding: '6px 9px' }}>Query</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>Clicks</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>Impr.</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>Pos</th>
                </tr>
              </thead>
              <tbody>
                {data.topQueries.slice(0, 8).map((row) => (
                  <tr key={row.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 9px', color: '#0f172a', fontWeight: 600 }}>{row.key}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: '#004E35' }}>{row.clicks}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#475569' }}>{row.impressions.toLocaleString()}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#64748b' }}>{row.position || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Top Pages */}
      {data.topPages.length > 0 && (
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase', marginBottom: '6px' }}>
            Top Organic Pages
          </div>
          <div style={{ maxHeight: '170px', overflowY: 'auto', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
              <tbody>
                {data.topPages.slice(0, 8).map((row) => (
                  <tr key={row.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 9px', color: '#334155', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.key}>
                      {row.key.replace(/^https?:\/\/[^/]+/, '') || '/'}
                    </td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: '#004E35' }}>{row.clicks} clicks</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#64748b' }}>{row.impressions.toLocaleString()} impr</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function SearchPerformancePanel() {
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<LiveSearchPerformanceSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Default collapsed on page load/revisit; auto-expands when freshly fetched
  const [expanded, setExpanded] = useState(false);

  const handleFetch = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    const res = await fetchLiveSearchConsoleMetrics(forceRefresh);
    setLoading(false);
    if (res.success && res.snapshot) {
      setSnapshot(res.snapshot);
      setExpanded(true);
    } else {
      setError(res.error || 'Could not fetch live search engine performance.');
    }
  };

  const headlineSummary = snapshot
    ? [
        snapshot.google.connected
          ? snapshot.google.ok
            ? `Google: ${snapshot.google.totalClicks.toLocaleString()} clicks · ${snapshot.google.totalImpressions.toLocaleString()} impressions`
            : 'Google: connection needs attention'
          : 'Google: not connected',
        snapshot.bing.connected
          ? snapshot.bing.ok
            ? `Bing: ${snapshot.bing.totalClicks.toLocaleString()} clicks · ${snapshot.bing.totalImpressions.toLocaleString()} impressions`
            : 'Bing: connection needs attention'
          : 'Bing: not connected',
      ].join('  ·  ')
    : 'On-demand live Google Search Console & Bing Webmaster performance (0 DB storage growth).';

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div
          onClick={() => {
            if (snapshot) setExpanded((v) => !v);
          }}
          style={{ cursor: snapshot ? 'pointer' : 'default', flex: 1, minWidth: '240px' }}
        >
          <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Search size={16} color="#2F7ABE" />
            <span>Live Search Console &amp; Bing Webmaster Performance</span>
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: '0.78rem', fontWeight: snapshot ? 600 : 400, color: snapshot ? '#334155' : '#64748b' }}>
            {headlineSummary}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Link
            href="/settings"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '0.76rem', fontWeight: 700, textDecoration: 'none' }}
          >
            <Settings size={13} /> Manage API Keys
          </Link>

          {snapshot && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
            >
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{expanded ? 'Collapse' : 'Expand'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleFetch(Boolean(snapshot))}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 13px', borderRadius: '8px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.75 : 1 }}
          >
            {loading ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <RefreshCw size={13} />}
            <span>{loading ? 'Fetching Live Data…' : snapshot ? 'Refresh Live Data' : 'Fetch Live Search Data'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginTop: '12px', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.78rem' }}>
          {error}
        </div>
      )}

      {snapshot && expanded && (
        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
          <ProviderCard title="Google Search Console" accent="#1d4ed8" data={snapshot.google} />
          <ProviderCard title="Bing Webmaster Tools" accent="#0284c7" data={snapshot.bing} />
        </div>
      )}
    </div>
  );
}
