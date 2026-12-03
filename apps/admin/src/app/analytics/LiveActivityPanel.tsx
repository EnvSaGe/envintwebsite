'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  RefreshCw,
  Users,
  Eye,
  FileText,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
  ExternalLink,
  AlertCircle,
  Radio,
} from 'lucide-react';

interface RealtimePayload {
  minutes: number;
  asOf: string;
  summary: {
    activeVisitors: number;
    views: number;
    activePages: number;
  };
  activePages: Array<{
    path: string;
    pageTitle: string | null;
    activeVisitors: number;
    views: number;
    lastSeen: string;
  }>;
  recentEvents: Array<{
    id: string;
    path: string;
    pageTitle: string | null;
    referrerSource: string;
    country: string | null;
    city: string | null;
    deviceType: string;
    createdAt: string;
  }>;
}

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

function getCountryDisplay(code: string | null, city: string | null): string {
  const clean = (code || '').trim().toUpperCase();
  let countryName = '';
  if (clean && clean !== 'XX' && clean !== 'ZZ') {
    try {
      countryName = regionNames?.of(clean) || clean;
    } catch {
      countryName = clean;
    }
  }
  if (city && countryName) return `${city}, ${countryName}`;
  return countryName || city || 'Unknown';
}

export function LiveActivityPanel({
  onSelectPage,
}: {
  onSelectPage?: (path: string, title?: string | null) => void;
}) {
  const [minutes, setMinutes] = useState(30);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [data, setData] = useState<RealtimePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRealtime = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/analytics/realtime?minutes=${minutes}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setData(json as RealtimePayload);
    } catch (e: any) {
      setError(e?.message || 'Could not load live activity.');
    } finally {
      setLoading(false);
    }
  }, [minutes]);

  useEffect(() => {
    fetchRealtime();
  }, [fetchRealtime]);

  // Opt-in 30s live polling — pauses automatically when browser tab is hidden to keep Neon sleeping
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchRealtime();
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchRealtime]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Live Control Bar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: '#10b981',
              boxShadow: '0 0 0 4px rgba(16, 185, 129, 0.2)',
              display: 'inline-block',
            }}
          />
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
              Real-Time Visitor Activity
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Human visitors on envintglobal.com in the last {minutes} minutes
              {data?.asOf ? ` · Updated ${new Date(data.asOf).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#0f172a',
              backgroundColor: '#ffffff',
            }}
          >
            <option value={15}>Last 15 min</option>
            <option value={30}>Last 30 min</option>
            <option value={60}>Last 60 min</option>
          </select>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '8px',
              border: autoRefresh ? '1px solid #10b981' : '1px solid #cbd5e1',
              backgroundColor: autoRefresh ? '#ecfdf5' : '#ffffff',
              color: autoRefresh ? '#047857' : '#475569',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Radio size={13} />
            <span>{autoRefresh ? 'Auto-refresh: ON (30s)' : 'Auto-refresh: OFF'}</span>
          </button>

          <button
            type="button"
            onClick={fetchRealtime}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: loading ? 'wait' : 'pointer',
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>Refresh Now</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 3 Live KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
        {[
          { label: `Active Visitors (${minutes}m)`, value: data?.summary.activeVisitors ?? 0, icon: Users, color: '#10b981' },
          { label: `Live Page Views (${minutes}m)`, value: data?.summary.views ?? 0, icon: Eye, color: '#3079bd' },
          { label: 'Active Pages Read', value: data?.summary.activePages ?? 0, icon: FileText, color: '#7c3aed' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>{card.label}</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                  {loading && !data ? '—' : card.value.toLocaleString()}
                </div>
              </div>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: `${card.color}15`, color: card.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={19} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Pages + Live Stream */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: '20px' }}>
        {/* Active Pages */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '0.94rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Activity size={15} color="#10b981" />
            <span>Pages Being Read Now</span>
          </h3>
          {data?.activePages.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.activePages.map((p) => (
                <div
                  key={p.path}
                  onClick={() => onSelectPage?.(p.path, p.pageTitle)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    cursor: onSelectPage ? 'pointer' : 'default',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.pageTitle || p.path}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                      <code>{p.path}</code> · {formatRelative(p.lastSeen)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#059669' }}>{p.activeVisitors}</div>
                    <div style={{ fontSize: '0.67rem', color: '#64748b' }}>{p.views} views</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: '#94a3b8', fontSize: '0.84rem' }}>
              {loading ? 'Checking live traffic…' : `No human pageviews in the last ${minutes} minutes.`}
            </div>
          )}
        </div>

        {/* Live Feed Stream */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '0.94rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Globe size={15} color="#3079bd" />
            <span>Live Activity Stream (Latest 30)</span>
          </h3>
          {data?.recentEvents.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
              {data.recentEvents.map((ev) => {
                const DevIcon = ev.deviceType === 'mobile' ? Smartphone : ev.deviceType === 'tablet' ? Tablet : Monitor;
                return (
                  <div
                    key={ev.id}
                    style={{
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #f1f5f9',
                      backgroundColor: '#fafafa',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <DevIcon size={14} color="#64748b" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ev.path}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '2px' }}>
                          {getCountryDisplay(ev.country, ev.city)} · via <strong style={{ textTransform: 'capitalize' }}>{ev.referrerSource}</strong>
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#059669' }}>
                        {formatRelative(ev.createdAt)}
                      </span>
                      <a
                        href={`https://envintglobal.com${ev.path}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#94a3b8', display: 'inline-flex' }}
                      >
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: '#94a3b8', fontSize: '0.84rem' }}>
              {loading ? 'Loading live events…' : 'Waiting for incoming visitor activity.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
