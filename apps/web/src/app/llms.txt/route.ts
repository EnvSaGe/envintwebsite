import { NextResponse } from 'next/server';
import { getInsights } from '@/lib/data/insights';
import { getImpacts } from '@/lib/data/impacts';
import { getTeamMembers } from '@/lib/data/team';
import { getSeoLlmsConfig } from '@/lib/data/site-settings';
import archiveRoutes from '@/data/archive-routes.json';

export async function GET() {
  const [config, insights, impacts, members] = await Promise.all([
    getSeoLlmsConfig(),
    getInsights(),
    getImpacts(),
    getTeamMembers(),
  ]);

  const base = 'https://envintglobal.com';
  const indexableInsights = insights.filter((i: any) => i && i.noIndex !== true);
  const indexableImpacts = impacts.filter((imp: any) => imp && imp.noIndex !== true);

  let content = `# Envint\n\n`;
  content += `> ${config.tagline}\n`;
  content += `> Contact: ${config.companyOverview.email} | ${base}/connect/\n\n`;

  if (config.collections.corePages) {
    content += `## Core Pages\n`;
    for (const p of [
      ['About Envint', '/about/'],
      ['Our Services', '/services/'],
      ['Impact Case Studies', '/impact/'],
      ['Careers at Envint', '/careers-at-envint/'],
      ['Connect (Contact)', '/connect/'],
      ['ESQ Newsletter', '/esq/'],
      ['Mapsense Screening Tool', '/mapsense/'],
    ] as const) {
      content += `- [${p[0]}](${base}${p[1]})\n`;
    }
  }

  if (config.collections.services) {
    content += `\n## Services\n`;
    for (const svc of config.services) {
      const url = svc.url.startsWith('http') ? svc.url : `${base}${svc.url.startsWith('/') ? svc.url : `/${svc.url}`}`;
      content += `- [${svc.title}](${url})\n`;
    }
  }

  if (config.collections.knowledgeHubs) {
    const hubs = [
      ['Envision', '/envision/'],
      ['Enviki', '/enviki/'],
      ['Behind the Buzz', '/behind-the-buzz/'],
      ['Glossary Zone', '/glossary-zone/'],
      ['How to Articles', '/how-to-articles/'],
    ] as const;
    content += `\n## Knowledge Hubs\n`;
    for (const [name, path] of hubs) {
      content += `- [${name}](${base}${path})\n`;
    }
  }

  if (config.collections.taxonomies) {
    content += `\n## Taxonomy Archives\n`;
    for (const r of archiveRoutes as { type: string; slug: string }[]) {
      content += `- [${r.type}/${r.slug}](${base}/${r.type}/${r.slug}/)\n`;
    }
  }

  if (config.collections.insights) {
    content += `\n## Insights & Thought Leadership (${indexableInsights.length} Articles)\n`;
    indexableInsights.forEach((i: any) => {
      content += `- [${i.title}](${base}/${i.slug}/)\n`;
    });
  }

  if (config.collections.caseStudies) {
    content += `\n## Impact Case Studies (${indexableImpacts.length})\n`;
    indexableImpacts.forEach((imp: any) => {
      content += `- [${imp.title}](${base}/impact/${imp.slug}/)\n`;
    });
  }

  if (config.collections.team) {
    content += `\n## Team & Leadership\n`;
    members.forEach((m: any) => {
      content += `- [${m.name} - ${m.roleTitle}](${base}/member/${m.slug}/)\n`;
    });
  }

  content += `\n## Machine-Readable Index\n`;
  content += `- [Full page summaries for AI (llms-full.txt)](${base}/llms-full.txt)\n`;
  content += `- [Sitemap XML](${base}/sitemap.xml)\n`;

  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
