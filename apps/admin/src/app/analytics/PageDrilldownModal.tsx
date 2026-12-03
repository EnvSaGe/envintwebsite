'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Eye,
  Users,
  Sparkles,
  Bot,
  Globe,
  ExternalLink,
  Monitor,
  Smartphone,
  Tablet,
  Loader2,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import { DailyTrendChart } from './DailyTrendChart';

interface PageDetailResponse {
  path: string;
  pageTitle: string | null;
  days: number;
  startDate: string;
  endDate: string;
  summary: {
    views: number;
    uniqueVisitors: number;
    aiSessions: number;
    botCrawls: number;
  };
  dailyTrend: Array<{ date: string; unique_visitors: string; page_views: string }>;
  topReferrers: Array<{ referrerSource: string; visitors: number; views: number }>;
  topCountries: Array<{ country: string; visitors: number; views: number }>;
  deviceBreakdown: Array<{ deviceType: string; visitors: number }>;
}

const REFERRER_LABELS: Record<string, string> = {
  direct: 'Direct / None',
  google: 'Google Search',
  linkedin: 'LinkedIn',
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity AI',
  grok: 'Grok / xAI',
  claude: 'Claude',
  gemini: 'Google Gemini',
  copilot: 'Microsoft Copilot',
  social: 'Social Media',
  twitter: 'Twitter / X',
  other: 'Other / Unknown',
};

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function getCountryLabel(code: string): string {
  const clean = (code || '').trim().toUpperCase();
  if (!clean || clean === 'XX' || clean === 'ZZ') return 'Unknown';
  try {
    return regionNames?.of(clean) || clean;
  } catch {
    return clean;
  }
}

export interface PageDrilldownModalProps {
  path: string;
  pageTitle?: string | null;
  rangeMode: 'preset' | 'custom';
  days: number;
  startDate?: string;
  endDate?: string;
  rangeLabel: string;
  onClose: () => void;
}

export function PageDrilldownModal({
  path,
  pageTitle,
  rangeMode,
  days,
  startDate,
  endDate,
  rangeLabel,
  onClose,
}: PageDrilldownModalProps) {
  const [detail, setDetail] = useState<PageDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ path });
        if (rangeMode === 'custom' && startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        } else {
          params.set('days', String(days));
        }
        const res = await fetch(`/api/analytics/page-detail?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
        if (!cancelled) setDetail(json as PageDetailResponse);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not load page analytics.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [path, rangeMode, days, startDate, endDate]);

  const maxRef = Math.max(...(detail?.topReferrers.map((r) => r.visitors) || [1]), 1);
  const maxCountry = Math.max(...(detail?.topCountries.map((c) => c.visitors) || [1]), 1);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        zIndex: 1100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#f8fafc',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(15, 23, 42, 0.35)',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <TrendingUp size={17} color="#34d399" />
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {detail?.pageTitle || pageTitle || path}
              </h2>
              <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '999px', backgroundColor: 'rgba(56,189,248,0.18)', color: '#7dd3fc', fontWeight: 600 }}>
                {rangeLabel}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px', fontSize: '0.76rem', color: '#94a3b8' }}>
              <code>{path}</code>
              <a
                href={`https://envintglobal.com${path}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#7dd3fc', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <span>Open Live</span>
                <ExternalLink size={11} />
              </a>
              <Link
                href={`/pages/editor?slug=${encodeURIComponent(path)}`}
                style={{ color: '#6ee7b7', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
              >
                <Sparkles size={11} />
                <span>Edit in Visual Studio</span>
              </Link>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '22px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {loading ? (
            <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <Loader2 size={24} className="animate-spin" color="#3079bd" />
              <span style={{ fontSize: '0.88rem' }}>Loading page-level breakdown…</span>
            </div>
          ) : error ? (
            <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          ) : detail ? (
            <>
              {/* 4 Mini KPI Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                {[
                  { label: 'Unique Visitors', value: detail.summary.uniqueVisitors.toLocaleString(), icon: Users, color: '#3079bd' },
                  { label: 'Page Views', value: detail.summary.views.toLocaleString(), icon: Eye, color: '#45b653' },
                  { label: 'AI Referrals', value: detail.summary.aiSessions.toLocaleString(), icon: Sparkles, color: '#7c3aed' },
                  { label: 'AI Bot Crawls', value: detail.summary.botCrawls.toLocaleString(), icon: Bot, color: '#f59e0b' },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div key={kpi.label} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748b' }}>{kpi.label}</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>{kpi.value}</div>
                      </div>
                      <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: `${kpi.color}15`, color: kpi.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={16} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dedicated Daily Trend Chart */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr' }}>
                <DailyTrendChart data={detail.dailyTrend} days={detail.days} rangeLabel={`${path} · ${rangeLabel}`} />
              </div>

              {/* Referrers + Countries + Devices */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
                {/* Referrers */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ExternalLink size={14} color="#3079bd" />
                    <span>Top Referrers</span>
                  </div>
                  {detail.topReferrers.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No referrer data in this window.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                      {detail.topReferrers.map((r) => (
                        <div key={r.referrerSource}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '3px' }}>
                            <span style={{ fontWeight: 600, color: '#334155' }}>
                              {REFERRER_LABELS[r.referrerSource] || r.referrerSource}
                            </span>
                            <span style={{ color: '#64748b', fontWeight: 700 }}>{r.visitors}</span>
                          </div>
                          <div style={{ height: '5px', backgroundColor: '#f1f5f9', borderRadius: '3px' }}>
                            <div style={{ height: '100%', width: `${(r.visitors / maxRef) * 100}%`, backgroundColor: '#3079bd', borderRadius: '3px' }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Countries */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Globe size={14} color="#45b653" />
                    <span>Top Countries</span>
                  </div>
                  {detail.topCountries.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No country data in this window.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                      {detail.topCountries.map((c) => (
                        <div key={c.country}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '3px' }}>
                            <span style={{ fontWeight: 600, color: '#334155' }}>
                              {getCountryLabel(c.country)} ({c.country.toUpperCase()})
                            </span>
                            <span style={{ color: '#64748b', fontWeight: 700 }}>{c.visitors}</span>
                          </div>
                          <div style={{ height: '5px', backgroundColor: '#f1f5f9', borderRadius: '3px' }}>
                            <div style={{ height: '100%', width: `${(c.visitors / maxCountry) * 100}%`, backgroundColor: '#45b653', borderRadius: '3px' }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Devices */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 18px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Monitor size={14} color="#7c3aed" />
                    <span>Devices</span>
                  </div>
                  {detail.deviceBreakdown.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No device data in this window.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {(() => {
                        const totalDev = detail.deviceBreakdown.reduce((s, d) => s + d.visitors, 0);
                        return detail.deviceBreakdown.map((d) => {
                          const Icon = d.deviceType === 'mobile' ? Smartphone : d.deviceType === 'tablet' ? Tablet : Monitor;
                          const pct = totalDev > 0 ? Math.round((d.visitors / totalDev) * 100) : 0;
                          return (
                            <div key={d.deviceType} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155', fontWeight: 600, textTransform: 'capitalize' }}>
                                <Icon size={14} color="#64748b" />
                                <span>{d.deviceType}</span>
                              </div>
                              <span style={{ color: '#64748b', fontWeight: 700 }}>{pct}% ({d.visitors})</span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
