/**
 * Shared SEO, AEO & GEO Configuration Contracts
 * Used by both `apps/admin` (Command Center editors) and `apps/web` (public renderers & routes).
 */

export const SEO_SETTINGS_KEYS = {
  ROBOTS_CONFIG: 'seo.robots_config',
  LLMS_CONFIG: 'seo.llms_config',
  ORGANIZATION_SCHEMA: 'seo.organization_schema',
  INDEXNOW_KEY: 'seo.indexnow_key',
  SEARCH_INTEGRATIONS: 'seo.search_integrations',
} as const;

export interface AeoFaqItem {
  question: string;
  answer: string;
}

export interface SchemaOverrides {
  schemaType?: string;
  about?: string[];
  mentions?: string[];
  sameAs?: string[];
  howToSteps?: Array<{ name: string; text: string }>;
  [key: string]: unknown;
}

export type BotPolicyAction = 'allow' | 'allow_llms' | 'disallow';

export interface RobotsBotPolicy {
  agent: string;
  label: string;
  category: 'search' | 'ai_search' | 'ai_training';
  policy: BotPolicyAction;
}

export interface RobotsConfig {
  defaultDisallow: string[];
  bots: RobotsBotPolicy[];
  customDisallow: string[];
  sitemapUrl: string;
}

export const DEFAULT_ROBOTS_CONFIG: RobotsConfig = {
  defaultDisallow: ['/api/', '/search/', '/?s='],
  bots: [
    { agent: 'Googlebot', label: 'Google Search', category: 'search', policy: 'allow' },
    { agent: 'Bingbot', label: 'Microsoft Bing', category: 'search', policy: 'allow' },
    { agent: 'GPTBot', label: 'OpenAI GPTBot', category: 'ai_training', policy: 'allow_llms' },
    { agent: 'OAI-SearchBot', label: 'OpenAI SearchBot', category: 'ai_search', policy: 'allow_llms' },
    { agent: 'ChatGPT-User', label: 'ChatGPT Live Browsing', category: 'ai_search', policy: 'allow_llms' },
    { agent: 'ClaudeBot', label: 'Anthropic ClaudeBot', category: 'ai_search', policy: 'allow_llms' },
    { agent: 'Claude-Web', label: 'Anthropic Claude-Web', category: 'ai_search', policy: 'allow_llms' },
    { agent: 'anthropic-ai', label: 'Anthropic AI', category: 'ai_training', policy: 'allow_llms' },
    { agent: 'PerplexityBot', label: 'Perplexity AI', category: 'ai_search', policy: 'allow_llms' },
    { agent: 'Google-Extended', label: 'Google Gemini / AI', category: 'ai_training', policy: 'allow_llms' },
    { agent: 'Applebot-Extended', label: 'Apple Intelligence', category: 'ai_training', policy: 'allow_llms' },
    { agent: 'cohere-ai', label: 'Cohere AI', category: 'ai_training', policy: 'allow_llms' },
  ],
  customDisallow: [],
  sitemapUrl: 'https://envintglobal.com/sitemap.xml',
};

export interface LlmsServiceEntry {
  title: string;
  url: string;
  intro: string;
  bullets: string[];
}

export interface LlmsConfig {
  tagline: string;
  executiveSummary: string;
  companyOverview: {
    legalName: string;
    founded: string;
    headquarters: string;
    offices: string;
    email: string;
    linkedin: string;
    twitter: string;
  };
  whoWeServe: Array<{ audience: string; description: string }>;
  services: LlmsServiceEntry[];
  proprietaryTools: Array<{ name: string; description: string }>;
  globalFaqs: AeoFaqItem[];
  collections: {
    corePages: boolean;
    services: boolean;
    knowledgeHubs: boolean;
    taxonomies: boolean;
    insights: boolean;
    caseStudies: boolean;
    team: boolean;
  };
}

export const DEFAULT_LLMS_CONFIG: LlmsConfig = {
  tagline:
    'Envint is a sustainability & ESG solutions firm. We help clients integrate sustainability, channelize responsible investment and enable climate action.',
  executiveSummary:
    'Envint (https://envintglobal.com) is a premier sustainability and ESG solutions firm founded in Mumbai in 2018. Envint helps organizations integrate sustainability into business strategy and operations, channelize responsible investment across the private equity and venture capital lifecycle, and enable concrete climate action. The firm serves leading Indian corporates, global multinationals, development finance institutions (DFIs), private equity and venture capital funds, startups, and public sector institutions.',
  companyOverview: {
    legalName: 'Envint Services LLP',
    founded: '2018 in Mumbai, India',
    headquarters: 'Mumbai, India',
    offices:
      'Mumbai, Bangalore, Pune, Delhi NCR, Kolkata, and Hyderabad. Serving clients across India, South Asia, Southeast Asia, Middle East, Europe, and North America.',
    email: 'connect@envintglobal.com',
    linkedin: 'https://www.linkedin.com/company/envintglobal/',
    twitter: 'https://twitter.com/EnvintGlobal',
  },
  whoWeServe: [
    {
      audience: 'Large Corporates & Listed Entities',
      description:
        'BRSR reporting, ESG maturity assessments, double materiality, decarbonization pathways, and sustainable supply chain due diligence.',
    },
    {
      audience: 'Private Equity & Venture Capital Funds',
      description:
        'ESG due diligence (pre-investment), Environmental and Social Action Plans (ESAP), LP reporting, and portfolio monitoring.',
    },
    {
      audience: 'Development Finance Institutions (DFIs) & Lenders',
      description:
        'Compliance with IFC Performance Standards, Equator Principles, and E&S risk frameworks.',
    },
    {
      audience: 'Infrastructure & Real Estate Developers',
      description:
        'GRESB assessments, Environmental & Social Impact Assessments (ESIA), and green building alignment.',
    },
    {
      audience: 'Supply Chain & Global Buyers',
      description:
        'Supply chain audits under German Supply Chain Act (LkSG), UK Modern Slavery Act, and EU CSRD.',
    },
  ],
  services: [
    {
      title: 'Sustainability Integration',
      url: '/sustainability-integration/',
      intro:
        "Envint's five-step ESG integration process supports organizations at every stage of their sustainability maturity:",
      bullets: [
        '**Strategy & Roadmaps**: Materiality assessments, peer benchmarking, stakeholder engagement, and structured multi-year ESG roadmaps.',
        '**Baselining & Assessments**: Scope 1, Scope 2, Scope 3 GHG footprint accounting, organizational ESG maturity benchmarking, and ESIA for infrastructure.',
        '**Rollout & Implementation**: ESG governance frameworks, policy development, capacity building and trainings, and ESG metrics tracking systems.',
        '**Disclosure & Communication**: Statutory reporting (SEBI BRSR, CSRD, SFDR) and voluntary frameworks (GRI, SASB, ISSB, CDP, DJSI CSA, TCFD, TNFD).',
        '**Supply Chain Integration**: Tier-1 and Tier-2 supply chain risk screening, compliance with international human rights and labor laws, and supplier audits.',
      ],
    },
    {
      title: 'Responsible Investment',
      url: '/responsible-investment/',
      intro: 'Envint integrates ESG across the entire investment lifecycle:',
      bullets: [
        '**Portfolio Alignment**: Building and nurturing portfolio companies in alignment with LP expectations, UN PRI, and emerging ESG themes.',
        '**Screening & Due Diligence**: Rapid pre-investment screening, detailed on-site E&S due diligences, red flag identification, and ESAP formulation.',
        '**Post-Investment Monitoring**: Tracking ESAP implementation, quarterly ESG KPI monitoring, incident reporting, and board-level ESG updates.',
        '**Exit Readiness**: Documenting ESG value creation and impact metrics for secondary or IPO exits.',
      ],
    },
    {
      title: 'Climate Action',
      url: '/climate-action/',
      intro: 'Envint guides organizations through the low-carbon transition:',
      bullets: [
        '**Assessments & Scenarios**: Comprehensive Scope 1-3 GHG accounting in accordance with GHG Protocol and ISO 14064; financed emissions calculation for financial institutions.',
        '**Decarbonization Pathways**: Science-based targets (SBTi alignment), energy efficiency evaluation, renewable energy sourcing, and internal carbon pricing.',
        '**Climate Risk & TCFD/TNFD**: Physical and transition risk modeling under IPCC climate scenarios, climate vulnerability analysis, and TCFD-aligned disclosures.',
        '**Carbon Markets**: Voluntary carbon credit project identification, validation, registration, and advisory on carbon offset integrity.',
      ],
    },
  ],
  proprietaryTools: [
    {
      name: 'MapSense™',
      description:
        "Envint's proprietary spatial screening tool for rapid environmental and social sensitivity analysis of infrastructure and renewable projects.",
    },
    {
      name: 'ESQ™',
      description: "Envint's proprietary sustainability maturity and diagnostic assessment tool.",
    },
  ],
  globalFaqs: [
    {
      question: 'What is BRSR compliance in India, and how does Envint assist?',
      answer:
        'The Business Responsibility and Sustainability Report (BRSR) is mandated by SEBI for the top 1,000 listed companies in India. Envint helps corporates identify material topics, gather and validate cross-functional data (HR, supply chain, environmental metrics), calculate Scope 1-3 emissions, and compile compliant BRSR and BRSR Core disclosures.',
    },
    {
      question: 'How does Envint conduct ESG due diligence for private equity and venture capital?',
      answer:
        'Envint conducts pre-investment ESG screening and deep-dive due diligence against international benchmarks (IFC Performance Standards, World Bank EHS guidelines, local regulations). Envint identifies critical environmental, health & safety, labor, and governance risks, delivers actionable red-flag reports, and prepares concrete Environmental and Social Action Plans (ESAP) with timelines and budgets.',
    },
    {
      question: "What is Envint's approach to Scope 1, Scope 2, and Scope 3 GHG accounting?",
      answer:
        'Envint adheres to the GHG Protocol Corporate Accounting and Reporting Standard and ISO 14064. Envint determines organizational and operational boundaries, calculates direct emissions (Scope 1), purchased electricity/heat (Scope 2), and value chain emissions across upstream and downstream categories (Scope 3), using internationally verified emission factors.',
    },
    {
      question: 'Does Envint work with international clients outside India?',
      answer:
        'Yes. Envint works with global MNCs, multilateral DFIs, and international investment funds across South Asia, Southeast Asia, the Middle East, Europe, and the US, providing cross-border ESG due diligence, supply chain assessments (LkSG, UK Modern Slavery Act), and global disclosure alignment (CSRD, GRI, CDP).',
    },
    {
      question: 'How can organizations contact Envint for advisory services?',
      answer:
        'Organizations can reach out via email at connect@envintglobal.com or fill out the contact form at https://envintglobal.com/connect/. Envint has active team presences in Mumbai, Bangalore, Pune, Delhi NCR, Kolkata, and Hyderabad.',
    },
  ],
  collections: {
    corePages: true,
    services: true,
    knowledgeHubs: true,
    taxonomies: true,
    insights: true,
    caseStudies: true,
    team: true,
  },
};

export interface OrganizationSchemaConfig {
  name: string;
  legalName: string;
  description: string;
  email: string;
  logoUrl: string;
  sameAs: string[];
  contactType: string;
  contactUrl: string;
  availableLanguages: string[];
  officeLocations: string[];
}

export const DEFAULT_ORGANIZATION_SCHEMA_CONFIG: OrganizationSchemaConfig = {
  name: 'Envint',
  legalName: 'Envint Services LLP',
  description:
    'Envint is a sustainability and ESG solutions firm. We help clients integrate sustainability, channelize responsible investment and enable climate action.',
  email: 'connect@envintglobal.com',
  logoUrl: 'https://envintglobal.com/images/envint-logo.webp',
  sameAs: [
    'https://www.linkedin.com/company/envintglobal/',
    'https://twitter.com/EnvintGlobal',
  ],
  contactType: 'sales',
  contactUrl: 'https://envintglobal.com/connect/',
  availableLanguages: ['English'],
  officeLocations: ['Mumbai', 'Bangalore', 'Pune', 'Delhi NCR', 'Kolkata', 'Hyderabad'],
};

export interface IndexNowConfig {
  key: string;
  autoPing: boolean;
  lastPingAt?: string | null;
  lastPingCount?: number;
}

export function mergeRobotsConfig(raw: unknown): RobotsConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_ROBOTS_CONFIG;
  const obj = raw as Partial<RobotsConfig>;
  return {
    defaultDisallow: Array.isArray(obj.defaultDisallow) && obj.defaultDisallow.length > 0
      ? obj.defaultDisallow.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : DEFAULT_ROBOTS_CONFIG.defaultDisallow,
    bots: Array.isArray(obj.bots) && obj.bots.length > 0 ? obj.bots : DEFAULT_ROBOTS_CONFIG.bots,
    customDisallow: Array.isArray(obj.customDisallow)
      ? obj.customDisallow.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [],
    sitemapUrl:
      typeof obj.sitemapUrl === 'string' && obj.sitemapUrl.trim()
        ? obj.sitemapUrl.trim()
        : DEFAULT_ROBOTS_CONFIG.sitemapUrl,
  };
}

export function mergeLlmsConfig(raw: unknown): LlmsConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_LLMS_CONFIG;
  const obj = raw as Partial<LlmsConfig>;
  return {
    tagline: typeof obj.tagline === 'string' && obj.tagline.trim() ? obj.tagline : DEFAULT_LLMS_CONFIG.tagline,
    executiveSummary:
      typeof obj.executiveSummary === 'string' && obj.executiveSummary.trim()
        ? obj.executiveSummary
        : DEFAULT_LLMS_CONFIG.executiveSummary,
    companyOverview: {
      ...DEFAULT_LLMS_CONFIG.companyOverview,
      ...(obj.companyOverview && typeof obj.companyOverview === 'object' ? obj.companyOverview : {}),
    },
    whoWeServe: Array.isArray(obj.whoWeServe) && obj.whoWeServe.length > 0 ? obj.whoWeServe : DEFAULT_LLMS_CONFIG.whoWeServe,
    services: Array.isArray(obj.services) && obj.services.length > 0 ? obj.services : DEFAULT_LLMS_CONFIG.services,
    proprietaryTools:
      Array.isArray(obj.proprietaryTools) && obj.proprietaryTools.length > 0
        ? obj.proprietaryTools
        : DEFAULT_LLMS_CONFIG.proprietaryTools,
    globalFaqs: Array.isArray(obj.globalFaqs) ? obj.globalFaqs : DEFAULT_LLMS_CONFIG.globalFaqs,
    collections: {
      ...DEFAULT_LLMS_CONFIG.collections,
      ...(obj.collections && typeof obj.collections === 'object' ? obj.collections : {}),
    },
  };
}

export function mergeOrganizationSchemaConfig(raw: unknown): OrganizationSchemaConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_ORGANIZATION_SCHEMA_CONFIG;
  const obj = raw as Partial<OrganizationSchemaConfig>;
  return {
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.name,
    legalName:
      typeof obj.legalName === 'string' && obj.legalName.trim()
        ? obj.legalName.trim()
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.legalName,
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.description,
    email: typeof obj.email === 'string' && obj.email.trim() ? obj.email.trim() : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.email,
    logoUrl:
      typeof obj.logoUrl === 'string' && obj.logoUrl.trim()
        ? obj.logoUrl.trim()
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.logoUrl,
    sameAs: Array.isArray(obj.sameAs) && obj.sameAs.length > 0
      ? obj.sameAs.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.sameAs,
    contactType:
      typeof obj.contactType === 'string' && obj.contactType.trim()
        ? obj.contactType.trim()
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.contactType,
    contactUrl:
      typeof obj.contactUrl === 'string' && obj.contactUrl.trim()
        ? obj.contactUrl.trim()
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.contactUrl,
    availableLanguages:
      Array.isArray(obj.availableLanguages) && obj.availableLanguages.length > 0
        ? obj.availableLanguages
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.availableLanguages,
    officeLocations:
      Array.isArray(obj.officeLocations) && obj.officeLocations.length > 0
        ? obj.officeLocations
        : DEFAULT_ORGANIZATION_SCHEMA_CONFIG.officeLocations,
  };
}
