'use client';

import { useEffect } from 'react';

/**
 * Fire-and-forget client beacon mounted on the 404 page to log real missed URLs
 * into `not_found_logs` so editors can create 1-click 301 redirects from `/audit`.
 */
export function NotFoundLogger() {
  useEffect(() => {
    try {
      const path = window.location.pathname;
      if (!path || path === '/' || path.startsWith('/_next/') || path.startsWith('/api/')) return;
      const referrer = document.referrer || '';
      fetch('/api/telemetry/404', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, referrer }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never affect user experience on 404 page
    }
  }, []);

  return null;
}
