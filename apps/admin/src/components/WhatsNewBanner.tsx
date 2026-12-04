'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, ArrowRight, X } from 'lucide-react';
import {
  WHATS_NEW_ITEMS,
  WHATS_NEW_RELEASE,
  WHATS_NEW_CHANGE_EVENT,
  getSeenWhatsNewIds,
  getUnseenCount,
  isReleaseBadgeActive,
  isWhatsNewBannerDismissed,
  dismissWhatsNewBanner,
  markWhatsNewSeen,
  triggerOpenWhatsNewModal,
} from '@/lib/whats-new';

export function WhatsNewBanner() {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sync = () => {
      setSeenIds(getSeenWhatsNewIds());
      setDismissed(isWhatsNewBannerDismissed());
    };
    sync();
    setMounted(true);

    window.addEventListener(WHATS_NEW_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(WHATS_NEW_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (!mounted || dismissed || !isReleaseBadgeActive()) return null;

  const unseenItems = WHATS_NEW_ITEMS.filter((item) => !seenIds.has(item.id));
  const unseenCount = getUnseenCount(seenIds);
  if (unseenCount === 0) return null;

  const quickPicks = unseenItems.slice(0, 3);

  return (
    <div
      style={{
        marginBottom: '26px',
        borderRadius: '14px',
        padding: '18px 22px',
        background: 'linear-gradient(135deg, #0f172a 0%, #102a27 58%, #0d2238 100%)',
        border: '1px solid rgba(69, 182, 83, 0.35)',
        boxShadow: '0 10px 28px -10px rgba(15, 23, 42, 0.35)',
        color: '#f8fafc',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
      }}
    >
      <div style={{ flex: '1 1 380px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.7rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              color: '#4ade80',
              backgroundColor: 'rgba(69, 182, 83, 0.18)',
              border: '1px solid rgba(69, 182, 83, 0.38)',
              padding: '2px 9px',
              borderRadius: '999px',
            }}
          >
            <Sparkles size={11} />
            What&apos;s New · {WHATS_NEW_RELEASE.label}
          </span>
          <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500 }}>
            {unseenCount} new {unseenCount === 1 ? 'upgrade' : 'upgrades'} to explore
          </span>
        </div>

        <div style={{ fontSize: '1.02rem', fontWeight: 700, color: '#ffffff', letterSpacing: '-0.01em' }}>
          {WHATS_NEW_RELEASE.headline}
        </div>
        <p style={{ margin: '3px 0 10px', fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.45 }}>
          {WHATS_NEW_RELEASE.subtitle}
        </p>

        {/* Quick-jump feature pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {quickPicks.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => markWhatsNewSeen(item.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                color: '#e2e8f0',
                fontSize: '0.75rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '999px',
                  backgroundColor: item.badge === 'AI' ? '#a78bfa' : '#45b653',
                }}
              />
              <span>{item.title}</span>
              <ArrowRight size={11} color="#94a3b8" />
            </Link>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => triggerOpenWhatsNewModal()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '10px 16px',
            borderRadius: '9px',
            backgroundColor: '#45b653',
            color: '#ffffff',
            fontSize: '0.84rem',
            fontWeight: 700,
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(69, 182, 83, 0.35)',
            whiteSpace: 'nowrap',
          }}
        >
          <span>Explore All ({unseenCount})</span>
          <ArrowRight size={15} />
        </button>

        <button
          type="button"
          onClick={() => dismissWhatsNewBanner()}
          title="Dismiss announcement"
          aria-label="Dismiss What's New banner"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
