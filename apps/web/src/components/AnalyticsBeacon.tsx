'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * AnalyticsBeacon — lightweight client component (~0.6KB gzipped).
 *
 * Uses `navigator.sendBeacon` (fire-and-forget, doesn't block navigation)
 * to ping /api/telemetry with the current page path, title, referrer,
 * and optional UTM campaign tags (`utm_source`, `utm_medium`, `utm_campaign`).
 *
 * No cookies. No localStorage. No external scripts.
 * Pure first-party, GDPR & DPDP compliant tracking.
 */
export function AnalyticsBeacon() {
  const pathname = usePathname();
  const prevPath = useRef<string | null>(null);

  useEffect(() => {
    // Avoid double-fire on strict mode mount or same path
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;

    let utmSource: string | null = null;
    let utmMedium: string | null = null;
    let utmCampaign: string | null = null;
    try {
      const sp = new URLSearchParams(window.location.search);
      utmSource = sp.get('utm_source')?.trim().slice(0, 64) || null;
      utmMedium = sp.get('utm_medium')?.trim().slice(0, 64) || null;
      utmCampaign = sp.get('utm_campaign')?.trim().slice(0, 120) || null;
    } catch {
      // ignore invalid search string
    }

    const payload = JSON.stringify({
      path: pathname,
      title: document.title,
      referrer: document.referrer || null,
      utmSource,
      utmMedium,
      utmCampaign,
    });

    // sendBeacon works even if the user navigates away immediately
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/telemetry/', new Blob([payload], { type: 'application/json' }));
    } else {
      // Fallback for older browsers
      fetch('/api/telemetry/', {
        method: 'POST',
        body: payload,
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      }).catch(() => {});
    }
  }, [pathname]);

  // Renders nothing — purely a side-effect component
  return null;
}
