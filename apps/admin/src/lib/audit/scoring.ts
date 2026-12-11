import type {
  AuditScores,
  AuditedContentItem,
  EndpointHealthSummary,
  MediaAssetAuditRow,
  SitemapValidationSummary,
} from './types';

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Computes transparent 0–100 scores for each of the 5 Command Center pillars
 * plus a weighted Overall score.
 */
export function computeAuditScores(params: {
  items: AuditedContentItem[];
  mediaAudit: MediaAssetAuditRow[];
  sitemapValidation: SitemapValidationSummary;
  endpoints: {
    llmsTxt: EndpointHealthSummary;
    llmsFullTxt: EndpointHealthSummary;
    robotsTxt: EndpointHealthSummary;
  };
  open404Count: number;
}): AuditScores {
  const { items, mediaAudit, sitemapValidation, endpoints, open404Count } = params;
  const total = Math.max(items.length, 1);

  // 1. On-Page SEO score (penalize errors & warnings per item)
  let seoPenalty = 0;
  for (const item of items) {
    let itemPen = 0;
    for (const iss of item.issues) {
      if (iss.category === 'seo' || iss.category === 'media') {
        itemPen += iss.severity === 'error' ? 28 : iss.severity === 'warning' ? 14 : 6;
      }
    }
    seoPenalty += Math.min(itemPen, 100);
  }
  const seo = clampScore(100 - seoPenalty / total);

  // 2. Links & Integrity score
  let linkPenalty = 0;
  for (const item of items) {
    let itemPen = 0;
    for (const iss of item.issues) {
      if (iss.category === 'links') {
        if (iss.code === 'broken_link' || iss.code === 'broken_media_url') itemPen += 35;
        else if (iss.code === 'broken_external_link') itemPen += 20;
        else if (iss.code === 'redirected_link') itemPen += 12;
        else if (iss.code === 'orphan_page') itemPen += 10;
        else itemPen += 5;
      }
    }
    linkPenalty += Math.min(itemPen, 100);
  }
  const notFoundPenalty = Math.min(open404Count * 2, 15);
  const links = clampScore(100 - linkPenalty / total - notFoundPenalty);

  // 3. AEO & Schema score
  let aeoPenalty = 0;
  for (const item of items) {
    let itemPen = 0;
    for (const iss of item.issues) {
      if (iss.category === 'aeo') {
        itemPen += iss.severity === 'error' ? 30 : iss.severity === 'warning' ? 16 : 8;
      }
    }
    aeoPenalty += Math.min(itemPen, 100);
  }
  const aeo = clampScore(100 - aeoPenalty / total);

  // 4. GEO & AI Visibility score
  let geoPenalty = 0;
  for (const item of items) {
    let itemPen = 0;
    for (const iss of item.issues) {
      if (iss.category === 'geo') {
        itemPen += iss.severity === 'error' ? 25 : iss.severity === 'warning' ? 14 : 6;
      }
    }
    geoPenalty += Math.min(itemPen, 100);
  }
  let geoEndpointPenalty = 0;
  if (!endpoints.llmsTxt.ok) geoEndpointPenalty += 12;
  if (!endpoints.llmsFullTxt.ok) geoEndpointPenalty += 12;
  const geo = clampScore(100 - geoPenalty / total - geoEndpointPenalty);

  // 5. Technical SEO score
  let techScore = 100;
  if (sitemapValidation.status === 'error') techScore -= 25;
  else if (sitemapValidation.status === 'warning') techScore -= 10;
  if (!endpoints.robotsTxt.ok) techScore -= 15;

  const mediaWithIssues = mediaAudit.filter((m) => m.issues.length > 0).length;
  if (mediaAudit.length > 0) {
    techScore -= Math.min(35, (mediaWithIssues / mediaAudit.length) * 45);
  }
  const technical = clampScore(techScore);

  // Weighted overall: SEO 28%, Links 24%, AEO 18%, GEO 15%, Technical 15%
  const overall = clampScore(
    seo * 0.28 + links * 0.24 + aeo * 0.18 + geo * 0.15 + technical * 0.15,
  );

  return { overall, seo, links, aeo, geo, technical };
}
