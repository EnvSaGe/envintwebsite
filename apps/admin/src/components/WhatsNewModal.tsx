'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  BarChart2,
  ShieldCheck,
  Inbox,
  Wand2,
  Copy,
  X,
  ArrowRight,
  CheckCircle2,
  CheckCheck,
} from 'lucide-react';
import {
  WHATS_NEW_ITEMS,
  WHATS_NEW_RELEASE,
  type WhatsNewIconKey,
  markWhatsNewSeen,
  markAllWhatsNewSeen,
} from '@/lib/whats-new';

function FeatureIcon({ icon }: { icon: WhatsNewIconKey }) {
  switch (icon) {
    case 'sparkles':
      return <Sparkles size={18} />;
    case 'bar-chart':
      return <BarChart2 size={18} />;
    case 'shield':
      return <ShieldCheck size={18} />;
    case 'inbox':
      return <Inbox size={18} />;
    case 'wand':
      return <Wand2 size={18} />;
    case 'copy':
      return <Copy size={18} />;
  }
}

function getBadgeColors(badge: 'NEW' | 'AI' | 'IMPROVED') {
  if (badge === 'AI') {
    return { bg: 'rgba(139, 92, 246, 0.12)', color: '#7c3aed', border: 'rgba(139, 92, 246, 0.28)' };
  }
  if (badge === 'IMPROVED') {
    return { bg: 'rgba(48, 121, 189, 0.12)', color: '#2563eb', border: 'rgba(48, 121, 189, 0.28)' };
  }
  return { bg: 'rgba(69, 182, 83, 0.12)', color: '#15803d', border: 'rgba(69, 182, 83, 0.3)' };
}

export function WhatsNewModal({
  open,
  seenIds,
  onClose,
}: {
  open: boolean;
  seenIds: Set<string>;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalCount = WHATS_NEW_ITEMS.length;
  const exploredCount = WHATS_NEW_ITEMS.filter((i) => seenIds.has(i.id)).length;
  const allSeen = exploredCount >= totalCount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What's New in Envint CMS"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '88vh',
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          overflow: 'hidden',
          boxShadow: '0 32px 70px -15px rgba(15, 23, 42, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid rgba(148, 163, 184, 0.2)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '22px 26px',
            background: 'linear-gradient(135deg, #0f172a 0%, #102a27 55%, #0f172a 100%)',
            color: '#f8fafc',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '16px',
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: '#4ade80',
                  backgroundColor: 'rgba(69, 182, 83, 0.18)',
                  border: '1px solid rgba(69, 182, 83, 0.35)',
                  padding: '3px 9px',
                  borderRadius: '999px',
                }}
              >
                <Sparkles size={12} />
                {WHATS_NEW_RELEASE.label}
              </span>
              <span
                style={{
                  fontSize: '0.74rem',
                  color: '#94a3b8',
                  fontWeight: 500,
                }}
              >
                {exploredCount} of {totalCount} explored
              </span>
            </div>
            <h2
              style={{
                fontSize: '1.3rem',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                margin: 0,
                color: '#ffffff',
              }}
            >
              {WHATS_NEW_RELEASE.headline}
            </h2>
            <p
              style={{
                fontSize: '0.86rem',
                color: '#cbd5e1',
                margin: '6px 0 0',
                lineHeight: 1.45,
              }}
            >
              {WHATS_NEW_RELEASE.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close What's New"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              color: '#cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Feature Cards Grid */}
        <div
          style={{
            padding: '22px 26px',
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
            gap: '14px',
            backgroundColor: '#f8fafc',
            flex: 1,
          }}
        >
          {WHATS_NEW_ITEMS.map((item) => {
            const isSeen = seenIds.has(item.id);
            const badgeStyle = getBadgeColors(item.badge);

            return (
              <div
                key={item.id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  padding: '16px 18px',
                  border: isSeen ? '1px solid #e2e8f0' : '1px solid rgba(69, 182, 83, 0.45)',
                  boxShadow: isSeen
                    ? '0 1px 2px rgba(15, 23, 42, 0.04)'
                    : '0 4px 14px rgba(69, 182, 83, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '9px',
                          backgroundColor: isSeen ? '#f1f5f9' : 'rgba(69, 182, 83, 0.12)',
                          color: isSeen ? '#475569' : '#15803d',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <FeatureIcon icon={item.icon} />
                      </div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: '#64748b',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {item.category}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: badgeStyle.bg,
                          color: badgeStyle.color,
                          border: `1px solid ${badgeStyle.border}`,
                        }}
                      >
                        {item.badge}
                      </span>
                      {isSeen ? (
                        <CheckCircle2 size={15} color="#22c55e" aria-label="Explored" />
                      ) : (
                        <span
                          title="New — not yet visited"
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '999px',
                            backgroundColor: '#45b653',
                            boxShadow: '0 0 0 3px rgba(69, 182, 83, 0.22)',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <h3
                    style={{
                      fontSize: '0.94rem',
                      fontWeight: 700,
                      color: '#0f172a',
                      margin: '0 0 6px',
                      lineHeight: 1.3,
                    }}
                  >
                    {item.title}
                  </h3>
                  <p
                    style={{
                      fontSize: '0.81rem',
                      color: '#475569',
                      margin: 0,
                      lineHeight: 1.5,
                    }}
                  >
                    {item.summary}
                  </p>
                </div>

                <Link
                  href={item.href}
                  onClick={() => {
                    markWhatsNewSeen(item.id);
                    onClose();
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: isSeen ? '#f1f5f9' : '#0f172a',
                    color: isSeen ? '#0f172a' : '#ffffff',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    transition: 'opacity 0.15s ease',
                  }}
                >
                  <span>{item.ctaLabel}</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 26px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Sidebar <strong>NEW</strong> badges clear automatically once you visit each section.
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {!allSeen && (
              <button
                type="button"
                onClick={() => {
                  markAllWhatsNewSeen();
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <CheckCheck size={14} />
                Mark all as seen
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '7px 16px',
                borderRadius: '8px',
                backgroundColor: '#45b653',
                color: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
