import { NextRequest, NextResponse } from 'next/server';
import { executeFullSiteAudit } from '@/app/audit/actions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Optional scheduled weekly audit endpoint.
 * Disabled by default (`AUDIT_CRON_ENABLED !== 'true'`) to respect Neon free-tier compute limits.
 * Authenticate with `Authorization: Bearer <CRON_SECRET>` or `x-cron-secret`.
 */
export async function POST(req: NextRequest) {
  if (process.env.AUDIT_CRON_ENABLED !== 'true') {
    return NextResponse.json(
      { ok: false, skipped: true, reason: 'Scheduled audit is disabled (set AUDIT_CRON_ENABLED=true to enable).' },
      { status: 200 },
    );
  }

  const expectedSecret = (process.env.CRON_SECRET || process.env.REVALIDATION_SECRET_TOKEN || '').trim();
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = (req.headers.get('x-cron-secret') || '').trim();

  if (!expectedSecret || (bearer !== expectedSecret && headerSecret !== expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const report = await executeFullSiteAudit({ triggerType: 'scheduled', triggeredByClerkId: null });
    return NextResponse.json({
      ok: true,
      runId: report.runId,
      scores: report.summary.scores,
      totalChecked: report.summary.totalChecked,
      itemsWithIssues: report.summary.itemsWithIssues,
      durationMs: report.summary.durationMs,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Scheduled audit failed.' },
      { status: 500 },
    );
  }
}
