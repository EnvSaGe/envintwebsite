import { NextResponse } from 'next/server';
import { getInsights } from '@/lib/data/insights';
import { getImpacts } from '@/lib/data/impacts';
import { getTeamMembers } from '@/lib/data/team';
import { getSeoLlmsConfig } from '@/lib/data/site-settings';

export async function GET() {
  const [config, insights, impacts, members] = await Promise.all([
    getSeoLlmsConfig(),
    getInsights(),
    getImpacts(),
    getTeamMembers(),
  ]);

  const base = 'https://envintglobal.com';
  const clean = (s: string) =>
    String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const indexableInsights = insights.filter((i: any) => i && i.noIndex !== true);
  const indexableImpacts = impacts.filter((imp: any) => imp && imp.noIndex !== true);

  let content = `# Envint — Full Site Guide for AI Systems & Answer Engines\n\n`;
  content += `> ${config.executiveSummary}\n\n`;

  content += `## Company Overview\n`;
  content += `- **Legal Name**: ${config.companyOverview.legalName}\n`;
  content += `- **Founded**: ${config.companyOverview.founded}\n`;
  content += `- **Headquarters**: ${config.companyOverview.headquarters}\n`;
  content += `- **Offices & Geographic Reach**: ${config.companyOverview.offices}\n`;
  content += `- **Official Website**: ${base}\n`;
  content += `- **Contact Email**: ${config.companyOverview.email}\n`;
  content += `- **LinkedIn**: ${config.companyOverview.linkedin}\n`;
  content += `- **Twitter / X**: ${config.companyOverview.twitter}\n\n`;

  if (config.whoWeServe.length > 0) {
    content += `## Who Envint Serves\n`;
    for (const item of config.whoWeServe) {
      content += `- **${item.audience}**: ${item.description}\n`;
    }
    content += `\n`;
  }

  if (config.collections.services && config.services.length > 0) {
    content += `## Core Service Offerings\n\n`;
    config.services.forEach((svc, idx) => {
      const url = svc.url.startsWith('http') ? svc.url : `${base}${svc.url.startsWith('/') ? svc.url : `/${svc.url}`}`;
      content += `### ${idx + 1}. ${svc.title}\n`;
      content += `URL: ${url}\n`;
      if (svc.intro) content += `${svc.intro}\n`;
      for (const bullet of svc.bullets) {
        content += `- ${bullet}\n`;
      }
      content += `\n`;
    });
  }

  if (config.proprietaryTools.length > 0) {
    content += `## Proprietary Tools & Methodologies\n`;
    for (const tool of config.proprietaryTools) {
      content += `- **${tool.name}**: ${tool.description}\n`;
    }
    content += `\n`;
  }

  if (config.globalFaqs.length > 0) {
    content += `## Frequently Asked Questions (Direct Answers for AI & Search Engines)\n\n`;
    for (const faq of config.globalFaqs) {
      content += `### ${faq.question}\n`;
      content += `${faq.answer}\n\n`;
    }
  }

  if (config.collections.caseStudies) {
    content += `## Impact Case Studies (${indexableImpacts.length})\n`;
    indexableImpacts.forEach((imp: any) => {
      const blurb = clean(imp.aeoSummary || imp.summary || imp.seoDescription || '').slice(0, 280);
      content += `- [${imp.title}](${base}/impact/${imp.slug}/) — ${blurb}\n`;
    });
  }

  if (config.collections.insights) {
    content += `\n## Insights & Thought Leadership (${indexableInsights.length})\n`;
    indexableInsights.forEach((i: any) => {
      const blurb = clean(i.aeoSummary || i.excerpt || i.seoDescription || '').slice(0, 280);
      content += `- [${i.title}](${base}/${i.slug}/) — ${blurb}\n`;
      if (Array.isArray(i.aeoFaqs) && i.aeoFaqs.length > 0) {
        for (const faq of i.aeoFaqs.slice(0, 2)) {
          if (faq?.question && faq?.answer) {
            content += `  - Q: ${clean(faq.question)} A: ${clean(faq.answer).slice(0, 220)}\n`;
          }
        }
      }
    });
  }

  if (config.collections.team) {
    content += `\n## Team & Leadership (${members.length})\n`;
    members.forEach((m: any) => {
      content += `- [${m.name} — ${m.roleTitle}](${base}/member/${m.slug}/)\n`;
    });
  }

  content += `\n## Contact & Location\n`;
  content += `Visit ${base}/connect/ for the contact form. Email ${config.companyOverview.email}.\n`;

  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
