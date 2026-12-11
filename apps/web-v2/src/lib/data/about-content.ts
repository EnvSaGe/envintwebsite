import sanitizeHtml from 'sanitize-html';
import { resolveCmsImage, type PageBlockTree } from '@envint/shared';
import { getPage } from '@/lib/data/pages';
import { getTeamMembers } from '@/lib/data/team';
import { getImpacts } from '@/lib/data/impacts';
import { getInsights } from '@/lib/data/insights';
import type { JourneyMilestone } from '@/components/about/JourneyCarousel';
import type { TeamCardMember } from '@/components/about/TeamGrid';

export interface TaxonomyFeaturedImpact {
  title: string;
  href: string;
  image: string;
  summary: string;
  badge: string;
}

export interface TaxonomyTermItem {
  slug: string;
  name: string;
  href: string;
  count: number;
  summary: string;
  focusTags: string[];
  benchmark: string;
  featuredImpacts: TaxonomyFeaturedImpact[];
}

export interface AboutPageContent {
  heroHeadline: string;
  heroImage: string;
  purposeTitle: string;
  purposeParagraphs: string[];
  foundersTitle: string;
  foundersImage: string;
  foundersParagraphs: string[];
  journeyTitle: string;
  milestones: JourneyMilestone[];
  teamTitle: string;
  teamSubtitle: string;
  teamMembers: TeamCardMember[];
  taxonomy: {
    sectors: TaxonomyTermItem[];
    themes: TaxonomyTermItem[];
    capabilities: TaxonomyTermItem[];
  };
  stats: {
    caseStudiesCount: number;
    insightsCount: number;
    teamCount: number;
  };
}

const DEFAULT_MILESTONES: JourneyMilestone[] = [
  {
    year: '2018',
    month: 'June',
    img: resolveCmsImage('/images/journey-2018.webp'),
    desc: 'Envint starts in Mumbai with two founding Partners',
  },
  {
    year: '2019',
    month: '',
    img: resolveCmsImage('/images/journey-2019.webp'),
    desc: 'Few ESG engagements and knowledge partnerships',
  },
  {
    year: '2020',
    month: '',
    img: resolveCmsImage('/images/journey-2020.webp'),
    desc: 'COVID, lockdowns, changed world, first ESG due diligence',
  },
  {
    year: '2021',
    month: '',
    img: resolveCmsImage('/images/journey-2021.webp'),
    desc: 'RI Head joins, first client on sustainability, team crosses double digits, first off-site',
  },
  {
    year: '2022',
    month: '',
    img: resolveCmsImage('/images/journey-2022.webp'),
    desc: 'Expands to four offices across India, team crosses 20, number of clients touch 50',
  },
  {
    year: '2023',
    month: '',
    img: resolveCmsImage('/images/journey-2023.webp'),
    desc: 'New themes in ESG, multiple DFI mandates, seeds of international expansion',
  },
  {
    year: '2024',
    month: '',
    img: resolveCmsImage('/images/journey-2024.webp'),
    desc: '6 years of creating impact, client roster crosses 100 with 300+ engagements',
  },
];

interface CatalogSeed {
  slug: string;
  name: string;
  summary: string;
  focusTags: string[];
  benchmark: string;
}

const SECTOR_CATALOG: CatalogSeed[] = [
  {
    slug: 'energy',
    name: 'Energy',
    summary: 'Renewables, grid transition & clean power diligence',
    focusTags: ['Utility-Scale Solar & Wind', 'IFC PS 1–8', 'Grid Storage & Green H₂'],
    benchmark: 'GW-scale clean energy & transmission diligence',
  },
  {
    slug: 'bfsi',
    name: 'BFSI',
    summary: 'Financed emissions, ESG risk & portfolio alignment',
    focusTags: ['PCAF Financed Emissions', 'ESMS Architecture', 'UN PRI & DFI Alignment'],
    benchmark: 'PE/VC funds, NBFCs & multilateral capital stewards',
  },
  {
    slug: 'infra-real-estate',
    name: 'Infra & Real Estate',
    summary: 'ESIA, GRESB & sustainable infrastructure',
    focusTags: ['TCFD Physical Risk', 'GRESB Benchmarking', 'Metro & Commercial Assets'],
    benchmark: 'Standing commercial portfolios & greenfield corridors',
  },
  {
    slug: 'automotive',
    name: 'Automotive',
    summary: 'EV value chains, circularity & Scope 3 accounting',
    focusTags: ['OEM & Tier-1 Suppliers', 'EV Lifecycle LCA', 'Scope 3 Cat 1 & 11'],
    benchmark: 'Auto OEMs, component clusters & EV platforms',
  },
  {
    slug: 'technology',
    name: 'Technology',
    summary: 'Net-zero operations, ESG data & disclosures',
    focusTags: ['SBTi Net-Zero', 'Data Center Efficiency', 'Global Buyer Audits'],
    benchmark: 'IT services, SaaS & digital infrastructure leaders',
  },
  {
    slug: 'consumer',
    name: 'Consumer',
    summary: 'Packaging circularity, EPR & ethical sourcing',
    focusTags: ['Plastic & Packaging EPR', 'Traceable Sourcing', 'Product Carbon Footprint'],
    benchmark: 'FMCG, retail & D2C brand value chains',
  },
  {
    slug: 'healthcare',
    name: 'Healthcare',
    summary: 'EHS compliance, waste & social governance',
    focusTags: ['Biomedical EHS', 'Hospital M&A ESG-DD', 'Pharma API Compliance'],
    benchmark: 'Pan-India hospital networks & healthcare PE funds',
  },
  {
    slug: 'metals-mining',
    name: 'Metals & Mining',
    summary: 'Hard-to-abate decarbonization & CBAM readiness',
    focusTags: ['EU CBAM Readiness', 'Process Abatement', 'Mine-to-Mill Safety'],
    benchmark: 'Steel, aluminium & industrial mineral producers',
  },
  {
    slug: 'agriculture',
    name: 'Agriculture',
    summary: 'Water stewardship, livelihoods & value chains',
    focusTags: ['Watershed Balance', 'Smallholder Livelihoods', 'Regenerative Inputs'],
    benchmark: 'Agri-inputs, food processing & rural supply networks',
  },
];

const THEME_CATALOG: CatalogSeed[] = [
  {
    slug: 'decarbonization',
    name: 'Decarbonization',
    summary: 'SBTi pathways, Scope 1–3 & internal carbon pricing',
    focusTags: ['SBTi Validation', 'MAC Abatement Curves', 'RE100 & Green Power'],
    benchmark: 'Facility-level abatement & net-zero capital roadmaps',
  },
  {
    slug: 'circular-economy',
    name: 'Circular Economy',
    summary: 'Waste valorization, LCA, PCF & product stewardship',
    focusTags: ['ISO 14040/44 LCA', 'Zero-Waste-to-Landfill', 'EPR & Circular Design'],
    benchmark: 'Cradle-to-gate product footprints & resource loops',
  },
  {
    slug: 'sustainable-supply-chain',
    name: 'Sustainable Supply Chain',
    summary: 'Tier-1/2 audits, LkSG, CSRD & supplier resilience',
    focusTags: ['BRSR Core Value Chain', 'German LkSG / EU CSDDD', 'Vendor ESG Scoring'],
    benchmark: 'Multi-tier supplier diagnostics & capacity rollouts',
  },
  {
    slug: 'esg-data',
    name: 'ESG Data',
    summary: 'Assurance-ready metrics, dashboards & governance',
    focusTags: ['Reasonable Assurance', 'Audit-Trail Controls', 'CXO KPI Cockpits'],
    benchmark: 'Investor-grade ESG data pipelines & SOP governance',
  },
  {
    slug: 'water',
    name: 'Water',
    summary: 'Watershed risk, balance assessments & positive targets',
    focusTags: ['Hydrogeological Risk', 'Water-Positive Roadmaps', 'ZLD & Recycling'],
    benchmark: 'Basin-level stress modeling & plant water audits',
  },
  {
    slug: 'electric-mobility',
    name: 'Electric Mobility',
    summary: 'Fleet electrification & clean mobility ecosystems',
    focusTags: ['Fleet TCO & Charging', 'Avoided Emissions (Scope 4)', 'Battery Circularity'],
    benchmark: 'Commercial fleet transition & EV ecosystem advisory',
  },
  {
    slug: 'bhr',
    name: 'Business & Human Rights',
    summary: 'UNGPs, labor standards & social risk assessments',
    focusTags: ['UN Guiding Principles', 'Workforce & Wage Audits', 'Grievance Systems'],
    benchmark: '100+ cross-sector human rights & labor assessments',
  },
];

const CAPABILITY_CATALOG: CatalogSeed[] = [
  {
    slug: 'esg-dd',
    name: 'ESG Due Diligence',
    summary: 'Pre-investment red flags & IFC-aligned screening',
    focusTags: ['IFC Performance Standards', 'Deal Red-Flag Screening', '100-Day ESAPs'],
    benchmark: '100+ buy-side & sell-side PE, VC and DFI transactions',
  },
  {
    slug: 'reporting-disclosure',
    name: 'Reporting & Disclosure',
    summary: 'BRSR Core, GRI, ISSB, CSRD, CDP & TCFD',
    focusTags: ['SEBI BRSR Core', 'GRI & IFRS S1/S2', 'CDP & TCFD Reports'],
    benchmark: 'Assurance-ready statutory & voluntary ESG reports',
  },
  {
    slug: 'materiality',
    name: 'Materiality',
    summary: 'Double materiality & stakeholder prioritization',
    focusTags: ['ESRS Double Materiality', 'Board & Investor Surveys', 'Impact-Risk Matrix'],
    benchmark: 'Strategic issue prioritization linked to enterprise risk',
  },
  {
    slug: 'footprinting',
    name: 'Footprinting',
    summary: 'GHG Protocol & ISO 14064 carbon inventories',
    focusTags: ['Scope 1 & 2 Inventories', '15-Category Scope 3', 'Avoided Scope 4'],
    benchmark: 'Audit-ready corporate & financed GHG baselines',
  },
  {
    slug: 'esap',
    name: 'ESAP',
    summary: 'Actionable environmental & social management plans',
    focusTags: ['Covenant Milestones', 'EHS & ESMS Rollout', 'Quarterly LP Tracking'],
    benchmark: 'Post-deal value protection & compliance closure',
  },
  {
    slug: 'capacity-building',
    name: 'Capacity Building',
    summary: 'Board briefings & cross-functional ESG trainings',
    focusTags: ['Board ESG Workshops', 'Plant & Procurement Labs', 'Supplier Academies'],
    benchmark: 'Executive & operational capability institutionalization',
  },
  {
    slug: 'bhr-assessment',
    name: 'BHR Assessment',
    summary: 'Human rights impact & workplace diligence',
    focusTags: ['Salient HRIA Mapping', 'Contract Labor Diligence', 'POSH & Safety Audits'],
    benchmark: 'Deep-dive social safeguarding across $3B+ capital',
  },
  {
    slug: 'market-assessment',
    name: 'Market Assessment',
    summary: 'Climate tech, policy & green market intelligence',
    focusTags: ['Sector Opportunity Sizing', 'Policy & Carbon Markets', 'Green Tech Scouting'],
    benchmark: 'Commercial thesis validation for climate ventures',
  },
];

const ENTITY_DECODE: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
};

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/g, (match, name: string) => ENTITY_DECODE[name] ?? match);
}

function cleanText(raw?: string | null): string {
  if (!raw) return '';
  const stripped = sanitizeHtml(raw, { allowedTags: [], allowedAttributes: {} });
  return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

function bioToText(html?: string | null): string {
  if (!html) return '';
  const marked = html
    .replace(/<\/(p|div|h[1-6]|li|ol|ul|section|article|blockquote)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n');
  const text = sanitizeHtml(marked, { allowedTags: [], allowedAttributes: {} });
  return decodeEntities(text)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

function readNodeText(tree: PageBlockTree | null | undefined, nodeId: string): string {
  const node = tree?.nodes?.[nodeId];
  if (!node?.content) return '';
  const raw =
    typeof node.content.text === 'string'
      ? node.content.text
      : typeof node.content.html === 'string'
        ? node.content.html
        : '';
  return cleanText(raw);
}

function normalizeTerm(value: string): string {
  return value
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/&/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchImpactsForTerm(impacts: any[], slug: string, name: string): any[] {
  const targets = new Set([normalizeTerm(slug), normalizeTerm(name)]);
  if (slug === 'bhr' || slug === 'bhr-assessment') {
    targets.add('bhr');
    targets.add('business human rights');
  }
  if (slug === 'esg-dd') targets.add('esg dd');
  return impacts.filter((imp) => {
    const cats: string[] = Array.isArray(imp?.categories) ? imp.categories : [];
    const relational = [
      imp?.sector?.name,
      imp?.sector?.slug,
      imp?.theme?.name,
      imp?.theme?.slug,
      imp?.service?.name,
      imp?.service?.slug,
    ].filter(Boolean);
    return [...cats, ...relational].some((c) => targets.has(normalizeTerm(String(c))));
  });
}

function toFeaturedImpact(imp: any, fallbackBadge: string): TaxonomyFeaturedImpact {
  const rawTitle = cleanText(imp?.title || 'Advisory Mandate');
  const parts = rawTitle.split('|').map((s) => s.trim()).filter(Boolean);
  const cleanTitle = parts.length > 1 ? `${parts[0]} — ${parts.slice(1).join(' · ')}` : rawTitle;
  const rawCats: string[] = Array.isArray(imp?.categories) ? imp.categories : [];
  const badge =
    cleanText(imp?.sector?.name || imp?.service?.name || rawCats[0] || '') || fallbackBadge;
  const summary =
    cleanText(imp?.summary || imp?.cardExcerpt || '') ||
    'Published advisory mandate & measurable sustainability outcomes.';
  const image = resolveCmsImage(
    imp?.heroImage || imp?.coverImageUrl || imp?.coverImage?.url || '/images/services-sustainability.webp'
  );
  return {
    title: cleanTitle,
    href: imp?.slug ? `/impact/${imp.slug}/` : '/impact/',
    image,
    summary,
    badge,
  };
}

function buildTaxonomyItem(
  seed: CatalogSeed,
  hrefPrefix: string,
  impacts: any[]
): TaxonomyTermItem {
  const directMatches = matchImpactsForTerm(impacts, seed.slug, seed.name);
  const crossSectorPool = impacts.filter((imp) => {
    const cats: string[] = Array.isArray(imp?.categories) ? imp.categories : [];
    return cats.some((c) => normalizeTerm(String(c)) === 'multiple');
  });
  const previewSource =
    directMatches.length >= 2
      ? directMatches.slice(0, 2)
      : [...directMatches, ...crossSectorPool, ...impacts]
          .filter(
            (item, idx, arr) =>
              Boolean(item?.slug) && arr.findIndex((x) => x?.slug === item?.slug) === idx
          )
          .slice(0, 2);

  return {
    ...seed,
    href: `${hrefPrefix}${seed.slug}/`,
    count: directMatches.length,
    featuredImpacts: previewSource.map((imp) => toFeaturedImpact(imp, seed.name)),
  };
}

export async function getAboutPageContent(): Promise<AboutPageContent> {
  const [cmsPage, rawTeam, impacts, insights] = await Promise.all([
    getPage('/about').catch(() => null),
    getTeamMembers().catch(() => []),
    getImpacts().catch(() => []),
    getInsights().catch(() => []),
  ]);

  const tree = (cmsPage?.draftBlocks ?? cmsPage?.publishedBlocks ?? null) as PageBlockTree | null;

  const heroHeadline =
    readNodeText(tree, 'h1_about_hero') || 'Our vision for the future is one that’s better';

  const heroBgRaw = tree?.nodes?.sec_about_hero?.styles?.backgroundImage;
  const heroImage =
    typeof heroBgRaw === 'string' && heroBgRaw.trim()
      ? resolveCmsImage(heroBgRaw.replace(/^url\(["']?|["']?\)$/g, ''))
      : resolveCmsImage('/images/about-hero.webp');

  const purposeTitle = readNodeText(tree, 'h2_purpose') || 'About Envint';
  const purposeParagraphs = [
    readNodeText(tree, 'p1_purpose') ||
      'Envint is a sustainability and ESG solutions firm, founded with a purpose to shape a more liveable planet for the coming generations.',
    readNodeText(tree, 'p2_purpose') ||
      'Our mission is to drive sustainability into mainstream thought and action, with the belief that ‘green makes sense beyond conscience’.',
    readNodeText(tree, 'p3_purpose') ||
      'We believe that by embedding environmental, social and governance principles in their core strategies, businesses can not only do good for the world, but also earn better financial returns.',
  ].filter(Boolean);

  const foundersTitle = readNodeText(tree, 'h2_founders') || 'How it all began';
  const foundersImgRaw = tree?.nodes?.img_founders?.content?.src;
  const foundersImage =
    typeof foundersImgRaw === 'string' && foundersImgRaw.trim()
      ? resolveCmsImage(foundersImgRaw)
      : resolveCmsImage('/images/founders-anand-manish.webp');

  const foundersParagraphs = [
    readNodeText(tree, 'p1_founders') ||
      'A deep conviction to create an impact in the environment sector, steadfast encouragement from family & friends and a few coffee shop meetings was all it took Anand and Manish to start Envint in June 2018. They derive their inspiration from India’s innate wisdom on sustainable living, that is in harmony with nature and its creations.',
    readNodeText(tree, 'p2_founders') ||
      'Envint is a portmanteau of ‘environment’ and ‘intelligence’ and an anagram of ‘invent’, reflecting a new approach to business. Initially conceived to provide intelligence for the environment sector, Envint has broadened its ambit to include the wider sustainability domain.',
  ].filter(Boolean);

  const journeyNode = tree?.nodes?.mod_about_journey;
  const journeyTitle =
    (typeof journeyNode?.content?.title === 'string' && journeyNode.content.title.trim()) ||
    'Our Journey';

  const cmsMilestones = Array.isArray(journeyNode?.content?.milestones)
    ? (journeyNode.content.milestones as JourneyMilestone[]).map((m) => ({
        year: String(m.year || '').trim(),
        month: m.month ? String(m.month).trim() : '',
        img: resolveCmsImage(m.img || '/images/journey-2018.webp'),
        desc: cleanText(m.desc),
      }))
    : [];

  const milestones = cmsMilestones.length > 0 ? cmsMilestones : DEFAULT_MILESTONES;

  const teamTitle = readNodeText(tree, 'h2_team') || "A team you'll be proud to call your own";
  const teamSubtitle =
    readNodeText(tree, 'p_team') ||
    'Our team is based across multiple locations in India and other geographies. We are on a shared journey to make businesses bring about change for the better.';

  const teamMembers: TeamCardMember[] = (rawTeam as any[]).map((member) => {
    const rawImage =
      member.avatar?.url ||
      member.avatarUrl ||
      member.image?.url ||
      (member.slug ? `/images/team-${member.slug}.webp` : '');

    return {
      name: member.name,
      slug: member.slug,
      roleTitle: member.roleTitle || member.role || '',
      role: member.roleTitle || member.role || '',
      bioText: bioToText(member.bio || member.bioText || member.shortBio || ''),
      linkedinUrl: member.linkedinUrl || null,
      imageUrl: rawImage ? resolveCmsImage(rawImage) : '',
      hasStandaloneRoute: member.hasStandaloneRoute !== false,
    };
  });

  const taxonomy = {
    sectors: SECTOR_CATALOG.map((item) => buildTaxonomyItem(item, '/sector/', impacts as any[])),
    themes: THEME_CATALOG.map((item) => buildTaxonomyItem(item, '/theme/', impacts as any[])),
    capabilities: CAPABILITY_CATALOG.map((item) =>
      buildTaxonomyItem(item, '/sub-service/', impacts as any[])
    ),
  };

  return {
    heroHeadline,
    heroImage,
    purposeTitle,
    purposeParagraphs,
    foundersTitle,
    foundersImage,
    foundersParagraphs,
    journeyTitle,
    milestones,
    teamTitle,
    teamSubtitle,
    teamMembers,
    taxonomy,
    stats: {
      caseStudiesCount: Math.max(impacts.length, 26),
      insightsCount: Math.max(insights.length, 54),
      teamCount: teamMembers.length || 15,
    },
  };
}
