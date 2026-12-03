/**
 * Generates a crisp, print-optimized Executive Analytics Report HTML document
 * and opens the browser Print / Save-as-PDF dialog (zero heavy PDF bundles).
 */

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDelta(delta: number | null | undefined): string {
  if (delta == null) return '—';
  if (delta > 0) return `+${delta}%`;
  return `${delta}%`;
}

export interface PdfReportInput {
  rangeLabel: string;
  startDate?: string;
  endDate?: string;
  summary: {
    uniqueVisitors: number;
    totalViews: number;
    totalAISessions: number;
    totalBotCrawls: number;
  };
  comparison?: {
    visitorsDeltaPct: number | null;
    viewsDeltaPct: number | null;
    aiSessionsDeltaPct: number | null;
    botCrawlsDeltaPct: number | null;
    previousStartDate: string;
    previousEndDate: string;
  };
  funnel?: {
    totalVisitors: number;
    contentVisitors: number;
    connectVisitors: number;
    totalLeads: number;
    contactLeads: number;
    newsletterLeads: number;
    eventLeads: number;
    visitorToConnectRate: number;
    connectToLeadRate: number;
    overallConversionRate: number;
  };
  aiBriefing?: {
    headline: string;
    executiveSummary?: string;
    highlights: string[];
    leadAndConversion?: string[];
    opportunities: string[];
    watchouts: string[];
    priorityActions?: Array<{ owner: string; action: string; impact: string }>;
  } | null;
  topPages: Array<{ path: string; page_title: string | null; views: string; unique_visitors: string }>;
  referrerSources: Array<{ label: string; visitors: string; sessions: string }>;
  topCountries: Array<{ code: string; name: string; visitors: string; views: string }>;
  aiReferrals: Array<{ label: string; sessions: string; unique_visitors: string; top_pages: string[] }>;
}

export function openExecutivePdfReport(input: PdfReportInput): void {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) {
    alert('Pop-up blocked. Please allow pop-ups for this site to export the PDF report.');
    return;
  }

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Envint Executive Analytics Report — ${esc(input.rangeLabel)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 28px 34px;
      background: #ffffff;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #004E35;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .brand { font-size: 20px; font-weight: 800; color: #004E35; letter-spacing: -0.02em; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 3px; }
    .meta { text-align: right; font-size: 11px; color: #64748b; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; background: #f8fafc; }
    .kpi-label { font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { font-size: 22px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    .kpi-delta { font-size: 11px; font-weight: 700; color: #059669; margin-top: 2px; }
    h2 {
      font-size: 13.5px;
      font-weight: 800;
      color: #0f172a;
      margin: 20px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .briefing {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 16px;
    }
    .briefing-headline { font-weight: 700; font-size: 13px; color: #065f46; margin: 0 0 8px; }
    .briefing ul { margin: 4px 0 8px; padding-left: 18px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { text-align: left; background: #f8fafc; color: #475569; padding: 7px 8px; border-bottom: 1px solid #cbd5e1; font-weight: 700; }
    td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
    .funnel-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 12px; }
    .funnel-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
    .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10.5px; color: #94a3b8; display: flex; justify-content: space-between; }
    .no-print { margin-bottom: 16px; display: flex; gap: 8px; justify-content: flex-end; }
    .btn { padding: 7px 14px; border-radius: 6px; border: none; background: #004E35; color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
      h2 { page-break-after: avoid; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="header">
    <div>
      <div class="brand">ENVINT — Executive Analytics Report</div>
      <div class="subtitle">Website Traffic, AI Visibility &amp; Lead Conversion Summary (envintglobal.com)</div>
    </div>
    <div class="meta">
      <div><strong>Period:</strong> ${esc(input.rangeLabel)}</div>
      ${input.startDate && input.endDate ? `<div>${esc(input.startDate)} to ${esc(input.endDate)}</div>` : ''}
      <div>Generated: ${esc(generatedAt)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Unique Visitors</div>
      <div class="kpi-val">${input.summary.uniqueVisitors.toLocaleString()}</div>
      <div class="kpi-delta">vs prev: ${esc(fmtDelta(input.comparison?.visitorsDeltaPct))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Page Views</div>
      <div class="kpi-val">${input.summary.totalViews.toLocaleString()}</div>
      <div class="kpi-delta">vs prev: ${esc(fmtDelta(input.comparison?.viewsDeltaPct))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">AI Search Visitors</div>
      <div class="kpi-val">${input.summary.totalAISessions.toLocaleString()}</div>
      <div class="kpi-delta">vs prev: ${esc(fmtDelta(input.comparison?.aiSessionsDeltaPct))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">AI Bot Crawls</div>
      <div class="kpi-val">${input.summary.totalBotCrawls.toLocaleString()}</div>
      <div class="kpi-delta">vs prev: ${esc(fmtDelta(input.comparison?.botCrawlsDeltaPct))}</div>
    </div>
  </div>

  ${
    input.aiBriefing
      ? `<div class="briefing">
          <p class="briefing-headline">AI Executive Briefing: ${esc(input.aiBriefing.headline)}</p>
          ${input.aiBriefing.executiveSummary ? `<p style="margin:0 0 8px;color:#1e293b;">${esc(input.aiBriefing.executiveSummary)}</p>` : ''}
          ${
            input.aiBriefing.highlights.length
              ? `<strong>Key Performance Highlights</strong><ul>${input.aiBriefing.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
              : ''
          }
          ${
            input.aiBriefing.leadAndConversion?.length
              ? `<strong>Lead Funnel &amp; Conversions</strong><ul>${input.aiBriefing.leadAndConversion.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`
              : ''
          }
          ${
            input.aiBriefing.opportunities.length
              ? `<strong>Actionable Opportunities</strong><ul>${input.aiBriefing.opportunities.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>`
              : ''
          }
          ${
            input.aiBriefing.priorityActions?.length
              ? `<strong>Priority Next Actions</strong><ul>${input.aiBriefing.priorityActions.map((a) => `<li><strong>[${esc(a.owner)} · ${esc(a.impact)}]</strong> ${esc(a.action)}</li>`).join('')}</ul>`
              : ''
          }
        </div>`
      : ''
  }

  ${
    input.funnel
      ? `<h2>Lead Conversion Funnel</h2>
        <div class="funnel-row">
          <div class="funnel-card">
            <div class="kpi-label">1. Site Visitors</div>
            <div class="kpi-val">${input.funnel.totalVisitors.toLocaleString()}</div>
          </div>
          <div class="funnel-card">
            <div class="kpi-label">2. Engaged Readers</div>
            <div class="kpi-val">${input.funnel.contentVisitors.toLocaleString()}</div>
          </div>
          <div class="funnel-card">
            <div class="kpi-label">3. /connect Visitors</div>
            <div class="kpi-val">${input.funnel.connectVisitors.toLocaleString()}</div>
            <div class="kpi-delta">${input.funnel.visitorToConnectRate}% of visitors</div>
          </div>
          <div class="funnel-card">
            <div class="kpi-label">4. Leads Submitted</div>
            <div class="kpi-val">${input.funnel.totalLeads.toLocaleString()}</div>
            <div class="kpi-delta">${input.funnel.overallConversionRate}% site conv. (${input.funnel.contactLeads} contact)</div>
          </div>
        </div>`
      : ''
  }

  <h2>Top Pages</h2>
  <table>
    <thead>
      <tr><th>#</th><th>Page</th><th>Path</th><th class="num">Visitors</th><th class="num">Views</th></tr>
    </thead>
    <tbody>
      ${input.topPages
        .slice(0, 12)
        .map(
          (p, i) => `<tr>
            <td>${i + 1}</td>
            <td>${esc(p.page_title || p.path)}</td>
            <td><code>${esc(p.path)}</code></td>
            <td class="num">${Number(p.unique_visitors).toLocaleString()}</td>
            <td class="num">${Number(p.views).toLocaleString()}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  <div class="grid-2">
    <div>
      <h2>Traffic Sources</h2>
      <table>
        <thead><tr><th>Channel</th><th class="num">Visitors</th><th class="num">Sessions</th></tr></thead>
        <tbody>
          ${input.referrerSources
            .slice(0, 10)
            .map(
              (r) => `<tr><td>${esc(r.label)}</td><td class="num">${Number(r.visitors).toLocaleString()}</td><td class="num">${Number(r.sessions).toLocaleString()}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
    <div>
      <h2>Top Visitor Countries</h2>
      <table>
        <thead><tr><th>Country</th><th class="num">Visitors</th><th class="num">Views</th></tr></thead>
        <tbody>
          ${input.topCountries
            .slice(0, 10)
            .map(
              (c) => `<tr><td>${esc(c.name)} (${esc(c.code)})</td><td class="num">${Number(c.visitors).toLocaleString()}</td><td class="num">${Number(c.views).toLocaleString()}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </div>

  ${
    input.aiReferrals.length
      ? `<h2>AI Search Referrals</h2>
        <table>
          <thead><tr><th>AI Platform</th><th class="num">Unique Visitors</th><th class="num">Sessions</th><th>Top Cited Pages</th></tr></thead>
          <tbody>
            ${input.aiReferrals
              .map(
                (a) => `<tr><td>${esc(a.label)}</td><td class="num">${Number(a.unique_visitors).toLocaleString()}</td><td class="num">${Number(a.sessions).toLocaleString()}</td><td>${esc((a.top_pages || []).slice(0, 3).join(', '))}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : ''
  }

  <div class="footer">
    <span>Privacy-first first-party analytics (zero cookies · GDPR &amp; India DPDP compliant)</span>
    <span>Envint Advisory · envintglobal.com</span>
  </div>

  <script>
    window.addEventListener('load', () => {
      setTimeout(() => { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
