'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Globe2,
  Layers,
  LayoutGrid,
  Leaf,
  List,
  MapPin,
  Pause,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AboutPageContent, TaxonomyTermItem } from '@/lib/data/about-content';
import type { TeamCardMember } from '@/components/about/TeamGrid';
import styles from '@/app/about/about-v2.module.css';

interface AboutExperienceProps {
  content: AboutPageContent;
}

const KINETIC_WORDS = ['better.', 'resilient.', 'net-zero.', 'accountable.'] as const;

const MARQUEE_FRAMEWORKS = [
  'SEBI BRSR CORE',
  'EU CSRD',
  'CARBON BORDER (CBAM)',
  'SBTi NET-ZERO',
  'GHG PROTOCOL',
  'IFC PERFORMANCE STANDARDS',
  'TCFD & TNFD',
  'ISO 14064',
  'GRESB & UN PRI',
  'MAPSENSE™ SPATIAL',
  'ESQ™ DIAGNOSTICS',
] as const;

const THESIS_LENSES = [
  {
    id: 'returns',
    label: 'Financial Returns',
    headline: 'ESG engineered for the P&L, not just the annual report.',
    body: 'We embed sustainability into capital allocation, supply chain resilience, and energy transition so every ecological milestone compounds long-term enterprise value.',
    metric: '100+ Listed & Growth Clients',
  },
  {
    id: 'regulatory',
    label: 'Regulatory Edge',
    headline: 'Ahead of BRSR Core, EU CSRD, CBAM, and global buyer mandates.',
    body: 'From assurance-ready GHG inventories to Tier-2 supplier audits under LkSG, we turn tightening cross-border compliance into speed-to-market advantage.',
    metric: '300+ Advisory Mandates',
  },
  {
    id: 'capital',
    label: 'Capital Access',
    headline: 'Built for PE/VC funds, multilateral DFIs, and institutional LPs.',
    body: 'Rapid pre-investment red-flag screening, practical ESAP execution, and exit-ready ESG value creation stories aligned with IFC & UN PRI benchmarks.',
    metric: 'Full Deal-Lifecycle Coverage',
  },
] as const;

const ENVINT_WAY_MODES = [
  {
    id: 'balanced',
    code: '01',
    title: 'Balanced',
    subtitle: 'Commercial rigour meets ecological stewardship',
    description:
      'Pragmatic decisions that satisfy boards, lenders, regulators, and planetary boundaries simultaneously.',
    image: '/images/envintway-balanced.webp',
    tags: ['Board-ready strategy', 'ROI-linked roadmaps'],
  },
  {
    id: 'committed',
    code: '02',
    title: 'Committed',
    subtitle: 'Beyond diagnostics into on-ground execution',
    description:
      'We stay through plant rollouts, quarterly ESAP tracking, and assurance cycles—working shoulder-to-shoulder with operating teams.',
    image: '/images/envintway-committed.webp',
    tags: ['Multi-year ESAPs', 'Hands-on assurance'],
  },
  {
    id: 'focused',
    code: '03',
    title: 'Focused',
    subtitle: 'Pure-play ESG intelligence & proprietary tech',
    description:
      'Exclusively dedicated to sustainability, climate action, and responsible investment—accelerated by MapSense™ and ESQ™.',
    image: '/images/envintway-focused.webp',
    tags: ['MapSense™', 'ESQ™ Diagnostics'],
  },
] as const;

const HUBS_INDIA = [
  { city: 'Mumbai', tag: 'HQ · Est. 2018', coords: '19.07° N, 72.87° E', lat: 19.07, lng: 72.87, side: 'top', focus: 'Founding Hub & Financial Advisory' },
  { city: 'Bangalore', tag: 'South Hub', coords: '12.97° N, 77.59° E', lat: 12.97, lng: 77.59, side: 'right', focus: 'Climate Tech & Enterprise ESG' },
  { city: 'Delhi NCR', tag: 'North Hub', coords: '28.61° N, 77.20° E', lat: 28.61, lng: 77.2, side: 'right', focus: 'Policy, Energy & Infrastructure' },
  { city: 'Pune', tag: 'West Hub', coords: '18.52° N, 73.85° E', lat: 18.52, lng: 73.85, side: 'bottom', focus: 'Manufacturing & Auto Decarbonization' },
  { city: 'Hyderabad', tag: 'Deccan Hub', coords: '17.38° N, 78.48° E', lat: 17.38, lng: 78.48, side: 'right', focus: 'Life Sciences & Industrial ESG' },
  { city: 'Kolkata', tag: 'East Hub', coords: '22.57° N, 88.36° E', lat: 22.57, lng: 88.36, side: 'left', focus: 'Metals, Mining & Supply Chains' },
] as const;

/** Projects lat/lng onto the stylised India atlas canvas (percent coordinates). */
function hubPoint(lat: number, lng: number) {
  const x = 16 + ((lng - 71) / (90 - 71)) * 68;
  const y = 10 + ((31 - lat) / (31 - 11)) * 78;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

const hqPoint = hubPoint(HUBS_INDIA[0].lat, HUBS_INDIA[0].lng);

type TaxonomyLensId = 'sectors' | 'themes' | 'capabilities';

const TAXONOMY_LENSES: ReadonlyArray<{
  id: TaxonomyLensId;
  label: string;
  shortLabel: string;
  desc: string;
  icon: typeof Layers;
}> = [
  { id: 'sectors', label: 'Industries & Sectors', shortLabel: 'Sectors', desc: 'Where we operate', icon: Layers },
  { id: 'themes', label: 'ESG Themes', shortLabel: 'Themes', desc: 'What we solve', icon: Leaf },
  { id: 'capabilities', label: 'Advisory Capabilities', shortLabel: 'Capabilities', desc: 'How we deliver', icon: Compass },
];

function caseStudyLabel(count: number): string {
  if (count <= 0) return 'Explore archive';
  return count === 1 ? '1 Case Study' : `${count} Case Studies`;
}

const GLOBAL_CORRIDORS = [
  { region: 'Europe & UK', focus: 'CSRD, CBAM & Voluntary Carbon Markets' },
  { region: 'South Asia', focus: 'Multilateral DFI & Infrastructure ESIA' },
  { region: 'Southeast Asia', focus: 'Cross-Border Supply Chain & Fund ESG' },
  { region: 'Middle East', focus: 'Energy Transition & Climate Risk' },
  { region: 'North America', focus: 'Global LP & Portfolio Value Creation' },
] as const;

const PRACTICES = [
  {
    num: '01',
    title: 'Sustainability Integration',
    href: '/sustainability-integration/',
    desc: 'Double materiality, BRSR Core/CSRD disclosures & supply chain transformation.',
  },
  {
    num: '02',
    title: 'Responsible Investment',
    href: '/responsible-investment/',
    desc: 'Pre-deal ESG due diligence, ESAPs, portfolio KPI monitoring & exit readiness.',
  },
  {
    num: '03',
    title: 'Climate Action',
    href: '/climate-action/',
    desc: 'Scope 1–3 GHG accounting, SBTi pathways, TCFD/TNFD & carbon markets.',
  },
] as const;

const ENVINT_LETTERS = ['E', 'N', 'V', 'I', 'N', 'T'] as const;
const INVENT_LETTERS = ['I', 'N', 'V', 'E', 'N', 'T'] as const;

function LinkedinIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.55C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.72C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

function handleGlassSheen(e: React.MouseEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

function CountUp({
  target,
  suffix = '',
  className,
}: {
  target: number;
  suffix?: string;
  className?: string;
}) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVal(target);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !done.current) {
          done.current = true;
          const start = performance.now();
          const duration = 900;
          const step = (now: number) => {
            const p = Math.min((now - start) / duration, 1);
            setVal(Math.round((1 - Math.pow(1 - p, 3)) * target));
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [target]);

  return (
    <span ref={ref} className={className}>
      {val}
      {suffix}
    </span>
  );
}

function bioTeaser(text: string, maxWords = 24): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.split(' ');
  if (words.length <= maxWords) return clean;
  return `${words
    .slice(0, maxWords)
    .join(' ')
    .replace(/[,;:\s]+$/, '')}…`;
}

function avatarFor(member: TeamCardMember): string {
  return member.imageUrl || (member.slug ? `/images/team-${member.slug}.webp` : '');
}

function isPartnerRole(member: TeamCardMember): boolean {
  const role = (member.roleTitle || member.role || '').toLowerCase();
  return (
    role.includes('partner') ||
    role.includes('founder') ||
    role.includes('director') ||
    role.includes('head')
  );
}

export default function AboutExperience({ content }: AboutExperienceProps) {
  // Reading progress hairline
  const [scrollPct, setScrollPct] = useState(0);

  // Act I — Kinetic hero word cycle
  const [kineticIdx, setKineticIdx] = useState(0);

  // Act II — Bento Atlas interactive states
  const [thesisLens, setThesisLens] = useState<(typeof THESIS_LENSES)[number]['id']>('returns');
  const [wordMode, setWordMode] = useState<'envint' | 'invent'>('envint');
  const [ethosIdx, setEthosIdx] = useState(0);

  // Act III — 3D Decade Deck
  const [deckIdx, setDeckIdx] = useState(0);
  const [autoTour, setAutoTour] = useState(false);
  const deckTouchStartX = useRef<number | null>(null);

  // Act IV — Living Taxonomy & Footprint Workspace
  const [atlasTab, setAtlasTab] = useState<TaxonomyLensId>('sectors');
  const [activeTermIdx, setActiveTermIdx] = useState(0);
  const [activeHubIdx, setActiveHubIdx] = useState(0);
  const selectLens = (id: TaxonomyLensId) => {
    setAtlasTab(id);
    setActiveTermIdx(0);
  };

  // Act V — Leadership Spotlight + Dual-Mode Team Directory
  const partners = useMemo(
    () => content.teamMembers.filter(isPartnerRole),
    [content.teamMembers]
  );
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [teamView, setTeamView] = useState<'index' | 'gallery'>('index');
  const [teamFilter, setTeamFilter] = useState<'all' | 'leadership' | 'advisory'>('all');
  const [teamQuery, setTeamQuery] = useState('');
  const [hoveredRowIdx, setHoveredRowIdx] = useState(0);
  const [modalMemberIdx, setModalMemberIdx] = useState<number | null>(null);

  const milestones = content.milestones;
  const activeMilestone = milestones[deckIdx] || milestones[0];
  const activeEthos = ENVINT_WAY_MODES[ethosIdx] || ENVINT_WAY_MODES[0];
  const activeLens = THESIS_LENSES.find((l) => l.id === thesisLens) || THESIS_LENSES[0];
  const activePartner = partners[spotlightIdx] || content.teamMembers[0];

  // Scroll hairline
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      setScrollPct(Math.min(Math.max((window.scrollY / max) * 100, 0), 100));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Kinetic word shifter
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      setKineticIdx((i) => (i + 1) % KINETIC_WORDS.length);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  // Scroll reveal observer
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!els.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((e) => e.setAttribute('data-revealed', 'true'));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-revealed', 'true');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    els.forEach((e) => obs.observe(e));
    return () => obs.disconnect();
  }, []);

  // Auto-tour Decade Deck
  useEffect(() => {
    if (!autoTour || milestones.length <= 1) return;
    const timer = setInterval(() => {
      setDeckIdx((prev) => (prev + 1) % milestones.length);
    }, 3400);
    return () => clearInterval(timer);
  }, [autoTour, milestones.length]);

  const activeTaxonomyTerms: TaxonomyTermItem[] = useMemo(
    () => content.taxonomy[atlasTab] ?? content.taxonomy.sectors,
    [atlasTab, content.taxonomy]
  );
  const activeTerm = activeTaxonomyTerms[activeTermIdx] || activeTaxonomyTerms[0];
  const activeLensMeta = TAXONOMY_LENSES.find((l) => l.id === atlasTab) || TAXONOMY_LENSES[0];
  const activeHub = HUBS_INDIA[activeHubIdx] || HUBS_INDIA[0];

  const maxTermCount = useMemo(
    () => Math.max(...activeTaxonomyTerms.map((t) => t.count), 1),
    [activeTaxonomyTerms]
  );

  const advisoryCount = content.teamMembers.length - partners.length;

  const filteredTeam = useMemo(() => {
    const q = teamQuery.trim().toLowerCase();
    return content.teamMembers.filter((m) => {
      if (teamFilter === 'leadership' && !isPartnerRole(m)) return false;
      if (teamFilter === 'advisory' && isPartnerRole(m)) return false;
      if (!q) return true;
      return `${m.name} ${m.roleTitle || ''} ${m.bioText || ''}`.toLowerCase().includes(q);
    });
  }, [content.teamMembers, teamFilter, teamQuery]);

  const previewRowMember = filteredTeam[hoveredRowIdx] || filteredTeam[0] || null;
  const activeModalMember =
    modalMemberIdx !== null && filteredTeam[modalMemberIdx] ? filteredTeam[modalMemberIdx] : null;

  const openMemberBySlug = (slug: string) => {
    const idxInFiltered = filteredTeam.findIndex((m) => m.slug === slug);
    if (idxInFiltered >= 0) {
      setModalMemberIdx(idxInFiltered);
      return;
    }
    setTeamFilter('all');
    setTeamQuery('');
    const idxAll = content.teamMembers.findIndex((m) => m.slug === slug);
    if (idxAll >= 0) setModalMemberIdx(idxAll);
  };

  const goPrevModal = useCallback(() => {
    setModalMemberIdx((i) =>
      i === null || filteredTeam.length === 0
        ? i
        : (i - 1 + filteredTeam.length) % filteredTeam.length
    );
  }, [filteredTeam.length]);

  const goNextModal = useCallback(() => {
    setModalMemberIdx((i) =>
      i === null || filteredTeam.length === 0 ? i : (i + 1) % filteredTeam.length
    );
  }, [filteredTeam.length]);

  useEffect(() => {
    if (modalMemberIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalMemberIdx(null);
      else if (e.key === 'ArrowLeft') goPrevModal();
      else if (e.key === 'ArrowRight') goNextModal();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [modalMemberIdx, goNextModal, goPrevModal]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Compute top 3 stacked cards for the 3D Decade Deck
  const stackedMilestones = useMemo(() => {
    if (milestones.length === 0) return [];
    const total = milestones.length;
    const indices = [deckIdx, (deckIdx + 1) % total, (deckIdx + 2) % total];
    return Array.from(new Set(indices)).map((idx, depth) => ({
      idx,
      depth,
      item: milestones[idx],
    }));
  }, [deckIdx, milestones]);

  return (
    <div className={styles.pageRoot}>
      {/* Lightweight Reading Progress Hairline */}
      <div className={styles.progressTrack} aria-hidden="true">
        <div
          className={styles.progressFill}
          style={{ transform: `scaleX(${scrollPct / 100})` }}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT I — CINEMATIC FULL-BLEED ARCHITECTURAL HERO STAGE
         ═══════════════════════════════════════════════════════════════════════ */}
      <section className={styles.heroCanvas} aria-label="About Envint">
        <div
          className={styles.heroFullBg}
          style={{ backgroundImage: `url(${content.heroImage})` }}
          aria-hidden="true"
        />
        <div className={styles.heroDirectionalScrim} aria-hidden="true" />
        <div className={styles.heroBottomFade} aria-hidden="true" />
        <div className={styles.heroGlowLeft} aria-hidden="true" />

        <div className={`container ${styles.heroContainer}`}>
          {/* Top Coordinate Micro-Bar */}
          <div className={`${styles.heroTelemetryBar} ${styles.enter1}`}>
            <span className={styles.telemetryChip}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>ENVINT SERVICES LLP · FOUNDED JUNE 2018</span>
            </span>
            <span className={styles.telemetryCoords}>
              MUMBAI HQ · 6 INDIA HUBS · GLOBAL MANDATES
            </span>
          </div>

          {/* Main Editorial Statement (Left-Anchored so Hero Subject Shines on Right) */}
          <div className={styles.heroMainStage}>
            <div className={styles.heroLeftCol}>
              <span className={`${styles.heroThesisChip} ${styles.enter1}`}>
                <Sparkles size={13} />
                <span>Green makes sense beyond conscience</span>
              </span>

              <h1 className={`${styles.heroDisplay} ${styles.enter2}`}>
                Our vision for the future is one that’s{' '}
                <span className={styles.kineticWordWrap} aria-live="polite">
                  <span key={KINETIC_WORDS[kineticIdx]} className={styles.kineticWord}>
                    {KINETIC_WORDS[kineticIdx]}
                  </span>
                </span>
              </h1>

              <p className={`${styles.heroSubcopy} ${styles.enter3}`}>
                {content.purposeParagraphs[0]}
              </p>

              <div className={`${styles.heroCtaCluster} ${styles.enter4}`}>
                <button
                  type="button"
                  className={styles.heroBtnPrimary}
                  onClick={() => scrollTo('founders')}
                >
                  <span>Explore Our Story</span>
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  className={styles.heroBtnGlass}
                  onClick={() => scrollTo('leadership')}
                >
                  <span>Meet the {content.stats.teamCount} Advisors</span>
                  <ArrowRight size={15} />
                </button>
                <Link href="/connect/" className={styles.heroTextCta}>
                  <span>Start a Conversation</span>
                  <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>
          </div>

          {/* Full-Width Frosted Liquid-Glass Impact Ribbon */}
          <div
            className={`${styles.heroImpactRibbon} ${styles.enter5}`}
            onMouseMove={handleGlassSheen}
            aria-label="Envint impact metrics"
          >
            <div className={styles.ribbonStat}>
              <CountUp target={100} suffix="+" className={styles.ribbonNumber} />
              <div className={styles.ribbonLabel}>Clients Advised</div>
              <div className={styles.ribbonSub}>Corporates, PE/VC &amp; DFIs</div>
            </div>
            <div className={styles.ribbonSep} aria-hidden="true" />
            <div className={styles.ribbonStat}>
              <CountUp target={300} suffix="+" className={styles.ribbonNumber} />
              <div className={styles.ribbonLabel}>ESG Mandates</div>
              <div className={styles.ribbonSub}>Strategy, diligence &amp; climate</div>
            </div>
            <div className={styles.ribbonSep} aria-hidden="true" />
            <div className={styles.ribbonStat}>
              <CountUp target={6} suffix="+" className={styles.ribbonNumber} />
              <div className={styles.ribbonLabel}>Indian Hubs</div>
              <div className={styles.ribbonSub}>Plus 5 global corridors</div>
            </div>
            <div className={styles.ribbonSep} aria-hidden="true" />
            <Link href="/impact/" className={styles.ribbonActionStat}>
              <div>
                <CountUp
                  target={content.stats.caseStudiesCount}
                  suffix="+"
                  className={styles.ribbonNumber}
                />
                <div className={styles.ribbonLabel}>Published Case Studies</div>
                <div className={styles.ribbonSub}>Explore real client outcomes</div>
              </div>
              <span className={styles.ribbonArrowOrb} aria-hidden="true">
                <ArrowUpRight size={16} />
              </span>
            </Link>
          </div>
        </div>

        {/* Continuous Kinetic ESG Framework Ticker */}
        <div className={styles.marqueeWrap} aria-label="ESG & Climate Frameworks">
          <div className={styles.marqueeTrack}>
            {[...MARQUEE_FRAMEWORKS, ...MARQUEE_FRAMEWORKS].map((item, idx) => (
              <span key={`${item}-${idx}`} className={styles.marqueeItem}>
                <span className={styles.marqueeDot} aria-hidden="true" />
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT II — DEDICATED FLAGSHIP FOUNDERS & ORIGIN SHOWCASE
          (Priority editorial spread honoring Co-Founders Anand & Manish)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="founders" className={styles.foundersShowcaseSection}>
        <div className={styles.foundersWatermark} aria-hidden="true">
          2018
        </div>
        <div className={`container ${styles.foundersShowcaseContainer}`}>
          <div className={styles.foundersSpread} data-reveal="">
            {/* Left: Unobstructed Gallery Portrait + Direct Founder Bio Plinth */}
            <div className={styles.foundersGalleryCol}>
              <div className={styles.foundersPortraitFrame}>
                <img
                  src={content.foundersImage}
                  alt="Envint Co-Founders Anand Krishnamurthy and Manish R Jain"
                  className={styles.foundersPortraitImg}
                />
                <span className={styles.foundersLocationChip}>
                  <MapPin size={13} />
                  <span>Mumbai · June 2018</span>
                </span>
              </div>

              <div className={styles.foundersPlinth}>
                {partners.slice(0, 2).map((founder) => (
                  <button
                    key={founder.slug || founder.name}
                    type="button"
                    className={styles.founderPlinthBtn}
                    onClick={() => openMemberBySlug(founder.slug)}
                  >
                    <div className={styles.founderPlinthMeta}>
                      <strong>{founder.name}</strong>
                      <span>{founder.roleTitle || 'Co-Founder & Partner'}</span>
                    </div>
                    <span className={styles.founderPlinthArrow} aria-hidden="true">
                      <ArrowUpRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Premium Editorial Origin Story */}
            <div className={styles.foundersStoryCol}>
              <span className={styles.kickerPill}>01 · Founders &amp; Origin · Est. June 2018</span>
              <h2 className={styles.foundersHeroHeading}>{content.foundersTitle}</h2>

              <blockquote className={styles.foundersPullQuote}>
                <span className={styles.foundersPullBar} aria-hidden="true" />
                <p>
                  Inspired by India’s innate wisdom on living in harmony with nature—and built on
                  the conviction that green makes sense beyond conscience.
                </p>
              </blockquote>

              <div className={styles.foundersNarrativeStack}>
                {content.foundersParagraphs.map((paragraph, idx) => (
                  <p key={idx} className={styles.foundersNarrativeText}>
                    {paragraph}
                  </p>
                ))}
              </div>

              <div className={styles.foundersSignatureRow}>
                <div className={styles.foundersSigItem}>
                  <strong>June 2018</strong>
                  <span>Founded in Mumbai</span>
                </div>
                <div className={styles.foundersSigSep} aria-hidden="true" />
                <div className={styles.foundersSigItem}>
                  <strong>2 → {content.stats.teamCount}+</strong>
                  <span>Founders to Advisory Team</span>
                </div>
                <div className={styles.foundersSigSep} aria-hidden="true" />
                <div className={styles.foundersSigItem}>
                  <strong>300+</strong>
                  <span>ESG &amp; Climate Mandates</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT III — THE "LIVING THESIS" 12-COLUMN ASYMMETRIC BENTO ATLAS
          (Clean balanced 7+5 / 7+5 modular spatial grid)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="atlas" className={styles.atlasSection}>
        <div className={styles.atlasAmbientA} aria-hidden="true" />
        <div className={styles.atlasAmbientB} aria-hidden="true" />

        <div className={`container ${styles.atlasContainer}`}>
          <div className={styles.sectionEyebrowRow} data-reveal="">
            <div>
              <span className={styles.kickerPill}>02 · The Living Thesis Atlas</span>
              <h2 className={styles.editorialH2}>
                Built where environmental intelligence meets enterprise performance.
              </h2>
            </div>
            <p className={styles.eyebrowSideNote}>
              Every block below is interactive—explore our thesis lenses, decode our name, cycle
              through the Envint Way, or launch our proprietary tools.
            </p>
          </div>

          <div className={styles.bentoAtlas} data-reveal="">
            {/* TILE A (7 cols): Deep Forest Interactive Thesis Card */}
            <article
              className={`${styles.bentoTile} ${styles.tileThesis}`}
              onMouseMove={handleGlassSheen}
            >
              <div className={styles.tileTopBar}>
                <span className={styles.tileCodeDark}>THESIS · 01</span>
                <div className={styles.lensTabs} role="tablist" aria-label="Thesis perspectives">
                  {THESIS_LENSES.map((lens) => (
                    <button
                      key={lens.id}
                      type="button"
                      role="tab"
                      aria-selected={thesisLens === lens.id}
                      onClick={() => setThesisLens(lens.id)}
                      className={`${styles.lensTab} ${
                        thesisLens === lens.id ? styles.lensTabActive : ''
                      }`}
                    >
                      {lens.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.tileThesisBody} aria-live="polite">
                <h3 key={activeLens.id} className={styles.tileThesisHeading}>
                  {activeLens.headline}
                </h3>
                <p className={styles.tileThesisDesc}>{activeLens.body}</p>
                {content.purposeParagraphs[2] && (
                  <p className={styles.tileThesisQuote}>{content.purposeParagraphs[2]}</p>
                )}
              </div>

              <div className={styles.tileThesisFoot}>
                <span className={styles.tileMetricBadge}>{activeLens.metric}</span>
                <Link href="/services/" className={styles.tileDarkLink}>
                  <span>Explore Advisory Practices</span>
                  <ArrowUpRight size={15} />
                </Link>
              </div>
            </article>

            {/* TILE B (5 cols): Kinetic ENVINT ↔ INVENT Name Architecture Lab */}
            <article
              className={`${styles.bentoTile} ${styles.tileEtymology}`}
              onMouseMove={handleGlassSheen}
            >
              <div className={styles.tileTopBar}>
                <span className={styles.tileCodeLight}>
                  <Sparkles size={13} />
                  <span>NAME LAB · 02</span>
                </span>
                <div className={styles.miniSwitch} role="tablist" aria-label="Word mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={wordMode === 'envint'}
                    onClick={() => setWordMode('envint')}
                    className={`${styles.miniSwitchBtn} ${
                      wordMode === 'envint' ? styles.miniSwitchActive : ''
                    }`}
                  >
                    ENV+INT
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={wordMode === 'invent'}
                    onClick={() => setWordMode('invent')}
                    className={`${styles.miniSwitchBtn} ${
                      wordMode === 'invent' ? styles.miniSwitchActive : ''
                    }`}
                  >
                    INVENT
                  </button>
                </div>
              </div>

              <div
                className={styles.kineticLetters}
                onClick={() => setWordMode((m) => (m === 'envint' ? 'invent' : 'envint'))}
                title="Click to transform ENVINT ↔ INVENT"
                aria-live="polite"
              >
                {(wordMode === 'envint' ? ENVINT_LETTERS : INVENT_LETTERS).map((char, idx) => (
                  <span
                    key={`${wordMode}-${idx}`}
                    style={{ animationDelay: `${idx * 35}ms` }}
                    className={`${styles.kLetter} ${
                      wordMode === 'invent'
                        ? styles.kLetterInvent
                        : idx < 3
                          ? styles.kLetterGreen
                          : styles.kLetterBlue
                    }`}
                  >
                    {char}
                  </span>
                ))}
              </div>

              <p className={styles.tileMutedCopy}>
                {wordMode === 'envint' ? (
                  <>
                    A portmanteau of <strong className={styles.accentGreen}>Environment</strong> +{' '}
                    <strong className={styles.accentBlue}>Intelligence</strong>—tapping India’s
                    innate wisdom on sustainable living.
                  </>
                ) : (
                  <>
                    An exact anagram of <strong className={styles.accentGreen}>INVENT</strong>—our
                    conviction that sustainability calls for a sharper, inventive model of business.
                  </>
                )}
              </p>
            </article>

            {/* TILE C (7 cols): The Envint Way Interactive Photographic Dial */}
            <article className={`${styles.bentoTile} ${styles.tileEthos}`}>
              <div className={styles.ethosMediaBackdrop}>
                <img
                  key={activeEthos.image}
                  src={activeEthos.image}
                  alt={`${activeEthos.title} — The Envint Way`}
                  className={styles.ethosBackdropImg}
                />
                <div className={styles.ethosBackdropScrim} aria-hidden="true" />
              </div>

              <div className={styles.ethosTileContent}>
                <div className={styles.ethosDialRow} role="tablist" aria-label="The Envint Way">
                  {ENVINT_WAY_MODES.map((mode, idx) => (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={ethosIdx === idx}
                      onClick={() => setEthosIdx(idx)}
                      className={`${styles.ethosDialBtn} ${
                        ethosIdx === idx ? styles.ethosDialBtnActive : ''
                      }`}
                    >
                      <span>{mode.code}</span>
                      <span>{mode.title}</span>
                    </button>
                  ))}
                </div>

                <div className={styles.ethosCardGlass} aria-live="polite">
                  <span className={styles.ethosMiniKicker}>The Envint Way</span>
                  <h3 className={styles.ethosGlassTitle}>{activeEthos.title}</h3>
                  <p className={styles.ethosGlassSub}>{activeEthos.subtitle}</p>
                  <p className={styles.ethosGlassDesc}>{activeEthos.description}</p>
                  <div className={styles.ethosTagsRow}>
                    {activeEthos.tags.map((t) => (
                      <span key={t} className={styles.ethosTag}>
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </article>

            {/* TILE D (5 cols): Proprietary Tools & Research Signal Tile */}
            <article
              className={`${styles.bentoTile} ${styles.tileTools}`}
              onMouseMove={handleGlassSheen}
            >
              <span className={styles.tileCodeLight}>PLATFORMS · 04</span>
              <h3 className={styles.tileToolsHeading}>Proprietary Intelligence</h3>

              <div className={styles.toolsStack}>
                <Link href="/mapsense/" className={styles.toolLinkTile}>
                  <div>
                    <strong>MapSense™</strong>
                    <span>Spatial E&amp;S project screening for infrastructure &amp; renewables</span>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/esq/" className={styles.toolLinkTile}>
                  <div>
                    <strong>ESQ™</strong>
                    <span>Proprietary sustainability maturity &amp; diagnostic assessment</span>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>
              </div>

              <div className={styles.toolsFootPulse}>
                <div>
                  <strong>{content.stats.insightsCount}+</strong>
                  <span>Open ESG Insights &amp; Playbooks</span>
                </div>
                <Link href="/enviki/" className={styles.toolsFootLink}>
                  Browse Enviki →
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT III — "THE DECADE DECK" 3D-STACKED CHRONOLOGY GALLERY
          (Dark Obsidian Forest stage + Z-axis peeking photo deck)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="journey" className={styles.deckSection}>
        <div className={styles.deckGridPattern} aria-hidden="true" />
        <div className={`container ${styles.deckContainer}`}>
          <div className={styles.deckHeader} data-reveal="">
            <div>
              <span className={styles.kickerPillDark}>03 · Chronology · 2018 → Horizon</span>
              <h2 className={styles.editorialH2Light}>{content.journeyTitle}</h2>
            </div>

            <div className={styles.deckControls}>
              <button
                type="button"
                className={styles.deckTourBtn}
                onClick={() => setAutoTour((v) => !v)}
              >
                {autoTour ? <Pause size={14} /> : <Play size={14} />}
                <span>{autoTour ? 'Pause Tour' : 'Auto-Play'}</span>
              </button>
              <div className={styles.deckArrows}>
                <button
                  type="button"
                  className={styles.deckArrowBtn}
                  onClick={() => {
                    setAutoTour(false);
                    setDeckIdx((i) => (i - 1 + milestones.length) % milestones.length);
                  }}
                  aria-label="Previous year"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className={styles.deckArrowBtn}
                  onClick={() => {
                    setAutoTour(false);
                    setDeckIdx((i) => (i + 1) % milestones.length);
                  }}
                  aria-label="Next year"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>

          <div className={styles.deckSplit} data-reveal="">
            {/* Left: Vertical Year Architectural Index + Narrative */}
            <div className={styles.deckLeftRail}>
              <div className={styles.deckBigYear} aria-live="polite">
                {activeMilestone?.month && (
                  <span className={styles.deckBigMonth}>{activeMilestone.month}</span>
                )}
                <span>{activeMilestone?.year}</span>
              </div>

              <p className={styles.deckActiveDesc}>{activeMilestone?.desc}</p>

              <div className={styles.yearIndexList} role="tablist" aria-label="Journey years">
                {milestones.map((m, idx) => {
                  const active = idx === deckIdx;
                  return (
                    <button
                      key={`${m.year}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setAutoTour(false);
                        setDeckIdx(idx);
                      }}
                      className={`${styles.yearIndexRow} ${
                        active ? styles.yearIndexRowActive : ''
                      }`}
                    >
                      <span className={styles.yearIndexNum}>{m.year}</span>
                      <span className={styles.yearIndexText}>{m.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: 3D Z-Axis Stacked Photo Deck */}
            <div
              className={styles.deckStackStage}
              onTouchStart={(e) => {
                deckTouchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = deckTouchStartX.current;
                const endX = e.changedTouches[0]?.clientX;
                deckTouchStartX.current = null;
                if (startX === null || endX === undefined || milestones.length <= 1) return;
                const delta = endX - startX;
                if (Math.abs(delta) > 40) {
                  setAutoTour(false);
                  setDeckIdx((i) =>
                    delta < 0
                      ? (i + 1) % milestones.length
                      : (i - 1 + milestones.length) % milestones.length
                  );
                }
              }}
            >
              {stackedMilestones
                .slice()
                .reverse()
                .map(({ idx, depth, item }) => (
                  <div
                    key={`${item.year}-${idx}`}
                    className={`${styles.deckCard} ${
                      depth === 0
                        ? styles.deckCardFront
                        : depth === 1
                          ? styles.deckCardMid
                          : styles.deckCardBack
                    }`}
                    onClick={() => {
                      if (depth > 0) {
                        setAutoTour(false);
                        setDeckIdx(idx);
                      } else {
                        setAutoTour(false);
                        setDeckIdx((deckIdx + 1) % milestones.length);
                      }
                    }}
                    role="button"
                    tabIndex={depth === 0 ? 0 : -1}
                    aria-label={`${item.year} milestone — click to advance`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDeckIdx((deckIdx + 1) % milestones.length);
                      }
                    }}
                  >
                    <img
                      src={item.img}
                      alt={`${item.month ? `${item.month} ` : ''}${item.year} — ${item.desc}`}
                      className={styles.deckCardImg}
                    />
                    <div className={styles.deckCardGlassFoot}>
                      <span className={styles.deckCardBadge}>
                        {String(idx + 1).padStart(2, '0')} / {String(milestones.length).padStart(2, '0')}
                      </span>
                      <span className={styles.deckCardCaption}>
                        {item.month ? `${item.month} ${item.year}` : item.year}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT IV — DOMAIN COMMAND STUDIO + SPATIAL FOOTPRINT ATLAS
          (Lens switcher → bento domain grid → live CMS spotlight dock)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="taxonomy" className={styles.taxonomySection}>
        <div className={styles.taxAurora} aria-hidden="true" />
        <div className="container">
          <div className={styles.taxHead} data-reveal="">
            <div className={styles.taxHeadCopy}>
              <span className={styles.kickerPill}>04 · Domain Architecture</span>
              <h2 className={styles.editorialH2}>
                Depth across industries, themes &amp; <span className={styles.taxHeadAccent}>geographies.</span>
              </h2>
              <p className={styles.taxLead}>
                One connected practice, mapped three ways. Choose a lens, then hover any domain to
                surface live mandates straight from our published case-study archive.
              </p>
            </div>
            <div className={styles.taxStatRail}>
              {(
                [
                  [content.taxonomy.sectors.length, 'Sectors'],
                  [content.taxonomy.themes.length, 'ESG Themes'],
                  [content.taxonomy.capabilities.length, 'Capabilities'],
                  [content.stats.caseStudiesCount, 'Case Studies'],
                ] as const
              ).map(([num, label]) => (
                <div key={label} className={styles.taxStat}>
                  <CountUp target={num} className={styles.taxStatNum} />
                  <span className={styles.taxStatLabel}>{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.lensSwitch} role="tablist" aria-label="Choose a taxonomy lens" data-reveal="">
            {TAXONOMY_LENSES.map((lens) => {
              const Icon = lens.icon;
              const active = atlasTab === lens.id;
              return (
                <button
                  key={lens.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectLens(lens.id)}
                  className={`${styles.lensBtn} ${active ? styles.lensBtnActive : ''}`}
                >
                  <span className={styles.lensIcon}>
                    <Icon size={18} />
                  </span>
                  <span className={styles.lensText}>
                    <span className={styles.lensLabel}>
                      <span className={styles.lensLabelFull}>{lens.label}</span>
                      <span className={styles.lensLabelShort}>{lens.shortLabel}</span>
                    </span>
                    <span className={styles.lensDesc}>{lens.desc}</span>
                  </span>
                  <span className={styles.lensCount}>
                    {String(content.taxonomy[lens.id].length).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.studioGrid}>
            <div className={styles.domainGrid} role="tabpanel" aria-label={activeLensMeta.label}>
              {activeTaxonomyTerms.map((term, idx) => {
                const active = idx === activeTermIdx;
                const pct = term.count > 0 ? Math.max((term.count / maxTermCount) * 100, 16) : 8;
                return (
                  <button
                    key={`${atlasTab}-${term.slug}`}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.domainCard} ${active ? styles.domainCardActive : ''}`}
                    style={{ animationDelay: `${idx * 40}ms` }}
                    onMouseEnter={() => setActiveTermIdx(idx)}
                    onFocus={() => setActiveTermIdx(idx)}
                    onClick={() => setActiveTermIdx(idx)}
                    onMouseMove={handleGlassSheen}
                  >
                    <span className={styles.domainCardTop}>
                      <span className={styles.domainIdx}>{String(idx + 1).padStart(2, '0')}</span>
                      <span className={styles.domainCount}>{caseStudyLabel(term.count)}</span>
                    </span>
                    <h3 className={styles.domainTitle}>{term.name}</h3>
                    <p className={styles.domainSummary}>{term.summary}</p>
                    <span className={styles.domainMeter} aria-hidden="true">
                      <span className={styles.domainMeterFill} style={{ width: `${pct}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>

            <aside className={styles.spotlightDock} aria-live="polite">
              {activeTerm && (
                <div key={`${atlasTab}-${activeTerm.slug}`} className={styles.dockInner}>
                  <div className={styles.dockTop}>
                    <span className={styles.dockLens}>
                      <span className={styles.dockPulse} />
                      {activeLensMeta.label}
                    </span>
                    <span className={styles.dockIdx}>
                      {String(activeTermIdx + 1).padStart(2, '0')} /{' '}
                      {String(activeTaxonomyTerms.length).padStart(2, '0')}
                    </span>
                  </div>

                  <h3 className={styles.dockTitle}>{activeTerm.name}</h3>
                  <p className={styles.dockSummary}>{activeTerm.summary}</p>

                  <div className={styles.dockBenchmark}>
                    <Sparkles size={14} />
                    <span>{activeTerm.benchmark}</span>
                  </div>

                  <div className={styles.dockTags}>
                    {activeTerm.focusTags.map((tag) => (
                      <span key={tag} className={styles.dockTag}>
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className={styles.dockMandatesHead}>
                    <span>{activeTerm.count > 0 ? 'Featured Mandates' : 'Related Mandates'}</span>
                    <span>{caseStudyLabel(activeTerm.count)}</span>
                  </div>

                  <div className={styles.dockMandates}>
                    {activeTerm.featuredImpacts.map((imp) => (
                      <Link key={imp.href} href={imp.href} className={styles.mandateCard}>
                        <span className={styles.mandateThumb}>
                          <img src={imp.image} alt="" loading="lazy" />
                        </span>
                        <span className={styles.mandateBody}>
                          <span className={styles.mandateBadge}>{imp.badge}</span>
                          <span className={styles.mandateTitle}>{imp.title}</span>
                        </span>
                        <ArrowUpRight size={16} className={styles.mandateArrow} />
                      </Link>
                    ))}
                  </div>

                  <div className={styles.dockCtas}>
                    <Link href={activeTerm.href} className={styles.dockPrimary}>
                      Explore {activeTerm.name}
                      <ArrowRight size={15} />
                    </Link>
                    <Link href="/impact/" className={styles.dockGhost}>
                      All case studies
                    </Link>
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* Part B — Spatial Footprint Atlas */}
          <div id="footprint" className={styles.atlasCard} data-reveal="">
            <div className={styles.atlasMapCol}>
              <div className={styles.atlasMapHead}>
                <span className={styles.atlasEyebrow}>
                  <Globe2 size={14} /> Footprint · India Network
                </span>
                <span className={styles.atlasCoordsLive}>{activeHub.coords}</span>
              </div>

              <div className={styles.atlasMap}>
                <svg
                  className={styles.atlasLinks}
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {HUBS_INDIA.slice(1).map((hub, i) => {
                    const p = hubPoint(hub.lat, hub.lng);
                    return (
                      <line
                        key={hub.city}
                        x1={hqPoint.x}
                        y1={hqPoint.y}
                        x2={p.x}
                        y2={p.y}
                        className={`${styles.atlasLine} ${
                          activeHubIdx === i + 1 ? styles.atlasLineActive : ''
                        }`}
                      />
                    );
                  })}
                </svg>
                <span
                  className={styles.atlasRing}
                  style={{ left: `${hqPoint.x}%`, top: `${hqPoint.y}%` }}
                  aria-hidden="true"
                />
                {HUBS_INDIA.map((hub, i) => {
                  const p = hubPoint(hub.lat, hub.lng);
                  const active = i === activeHubIdx;
                  return (
                    <button
                      key={hub.city}
                      type="button"
                      aria-label={`${hub.city} — ${hub.focus}`}
                      aria-pressed={active}
                      className={`${styles.beacon} ${active ? styles.beaconActive : ''}`}
                      style={{ left: `${p.x}%`, top: `${p.y}%` }}
                      onMouseEnter={() => setActiveHubIdx(i)}
                      onFocus={() => setActiveHubIdx(i)}
                      onClick={() => setActiveHubIdx(i)}
                    >
                      <span className={styles.beaconDot} />
                      <span
                        className={`${styles.beaconLabel} ${
                          hub.side === 'left'
                            ? styles.beaconLabelLeft
                            : hub.side === 'top'
                              ? styles.beaconLabelTop
                              : hub.side === 'bottom'
                                ? styles.beaconLabelBottom
                                : ''
                        }`}
                      >
                        {hub.city}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className={styles.hubPillsRow} role="tablist" aria-label="Select India hub">
                {HUBS_INDIA.map((hub, i) => (
                  <button
                    key={hub.city}
                    type="button"
                    role="tab"
                    aria-selected={i === activeHubIdx}
                    onClick={() => setActiveHubIdx(i)}
                    className={`${styles.hubPillBtn} ${
                      i === activeHubIdx ? styles.hubPillBtnActive : ''
                    }`}
                  >
                    {hub.city}
                  </button>
                ))}
              </div>

              <div key={activeHub.city} className={styles.hubDetail}>
                <span className={styles.hubDetailTag}>
                  <MapPin size={13} /> {activeHub.tag}
                </span>
                <h3 className={styles.hubDetailCity}>{activeHub.city}</h3>
                <p className={styles.hubDetailFocus}>{activeHub.focus}</p>
              </div>
            </div>

            <div className={styles.atlasInfoCol}>
              <span className={styles.atlasEyebrow}>Global Mandate Corridors</span>
              <h3 className={styles.atlasTitle}>
                Six Indian hubs. <span>Five international corridors.</span>
              </h3>
              <ul className={styles.corridorList}>
                {GLOBAL_CORRIDORS.map((c, i) => (
                  <li key={c.region} className={styles.corridorItem}>
                    <span className={styles.corridorIdx}>{String(i + 1).padStart(2, '0')}</span>
                    <span className={styles.corridorText}>
                      <strong>{c.region}</strong>
                      <span>{c.focus}</span>
                    </span>
                    <span className={styles.corridorDot} aria-hidden="true" />
                  </li>
                ))}
              </ul>

              <div className={styles.atlasPractices}>
                {PRACTICES.map((pr) => (
                  <Link key={pr.href} href={pr.href} className={styles.atlasPractice}>
                    <span className={styles.atlasPracticeNum}>{pr.num}</span>
                    <span className={styles.atlasPracticeTitle}>{pr.title}</span>
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT V — HUMANIZING AUTHORITY: PARTNER SPOTLIGHT + DUAL-MODE ROSTER
          (Replaces generic 4-col grid with Spotlight Stage + Swiss Hover Index!)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="leadership" className={styles.teamSection}>
        <div className="container">
          <div className={styles.sectionEyebrowRow} data-reveal="">
            <div>
              <span className={styles.kickerPill}>05 · Humanizing Authority</span>
              <h2 className={styles.editorialH2}>{content.teamTitle}</h2>
            </div>
            <p className={styles.eyebrowSideNote}>{content.teamSubtitle}</p>
          </div>

          {/* Part A: Founding & Senior Partner Spotlight */}
          {partners.length > 0 && activePartner && (
            <div className={styles.partnerSpotlight} data-reveal="">
              <div className={styles.spotlightTabs} role="tablist" aria-label="Envint leadership">
                {partners.map((p, idx) => (
                  <button
                    key={p.slug || p.name}
                    type="button"
                    role="tab"
                    aria-selected={spotlightIdx === idx}
                    onClick={() => setSpotlightIdx(idx)}
                    className={`${styles.spotlightTab} ${
                      spotlightIdx === idx ? styles.spotlightTabActive : ''
                    }`}
                  >
                    <span className={styles.spotlightTabNum}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className={styles.spotlightTabMeta}>
                      <strong>{p.name}</strong>
                      <span>{p.roleTitle || p.role}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className={styles.spotlightStage} aria-live="polite">
                <div className={styles.spotlightImgWrap}>
                  <img
                    key={activePartner.slug}
                    src={avatarFor(activePartner)}
                    alt={`${activePartner.name} — ${activePartner.roleTitle || ''}`}
                    className={styles.spotlightImg}
                  />
                </div>
                <div className={styles.spotlightCopy}>
                  <span className={styles.spotlightRoleChip}>
                    {activePartner.roleTitle || activePartner.role}
                  </span>
                  <h3 className={styles.spotlightName}>{activePartner.name}</h3>
                  <p className={styles.spotlightBio}>
                    {bioTeaser(activePartner.bioText || '', 55)}
                  </p>
                  <div className={styles.spotlightActions}>
                    <button
                      type="button"
                      className={styles.spotlightBioBtn}
                      onClick={() => openMemberBySlug(activePartner.slug)}
                    >
                      <span>Read Full Biography</span>
                      <ArrowRight size={15} />
                    </button>
                    {activePartner.linkedinUrl && (
                      <a
                        href={activePartner.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.spotlightSocialBtn}
                      >
                        <LinkedinIcon />
                        <span>LinkedIn</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Part B: Dual-Mode Full Directory (Swiss Hover Index / Visual Gallery) */}
          <div className={styles.rosterBar} data-reveal="">
            <div className={styles.rosterFilters}>
              <button
                type="button"
                onClick={() => {
                  setTeamFilter('all');
                  setHoveredRowIdx(0);
                }}
                className={`${styles.rosterPill} ${
                  teamFilter === 'all' ? styles.rosterPillActive : ''
                }`}
              >
                All ({content.teamMembers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeamFilter('leadership');
                  setHoveredRowIdx(0);
                }}
                className={`${styles.rosterPill} ${
                  teamFilter === 'leadership' ? styles.rosterPillActive : ''
                }`}
              >
                Leadership ({partners.length})
              </button>
              {advisoryCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTeamFilter('advisory');
                    setHoveredRowIdx(0);
                  }}
                  className={`${styles.rosterPill} ${
                    teamFilter === 'advisory' ? styles.rosterPillActive : ''
                  }`}
                >
                  Advisory ({advisoryCount})
                </button>
              )}
            </div>

            <div className={styles.rosterRightTools}>
              <div className={styles.rosterSearch}>
                <Search size={14} className={styles.rosterSearchIcon} />
                <input
                  type="search"
                  value={teamQuery}
                  onChange={(e) => {
                    setTeamQuery(e.target.value);
                    setHoveredRowIdx(0);
                  }}
                  placeholder="Filter by name or expertise..."
                  className={styles.rosterSearchInput}
                  aria-label="Filter team members"
                />
              </div>

              <div className={styles.viewToggle} role="group" aria-label="Directory view mode">
                <button
                  type="button"
                  onClick={() => setTeamView('index')}
                  className={`${styles.viewToggleBtn} ${
                    teamView === 'index' ? styles.viewToggleActive : ''
                  }`}
                  title="Editorial Index View"
                >
                  <List size={15} />
                  <span>Index</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTeamView('gallery')}
                  className={`${styles.viewToggleBtn} ${
                    teamView === 'gallery' ? styles.viewToggleActive : ''
                  }`}
                  title="Portrait Gallery View"
                >
                  <LayoutGrid size={15} />
                  <span>Gallery</span>
                </button>
              </div>
            </div>
          </div>

          {filteredTeam.length === 0 ? (
            <div className={styles.emptyRoster}>
              <p>No team members match “{teamQuery}”.</p>
              <button
                type="button"
                className={styles.rosterPillActive}
                onClick={() => {
                  setTeamQuery('');
                  setTeamFilter('all');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : teamView === 'index' ? (
            /* Signature 2027 Swiss Editorial Index + Live Sticky Preview Card */
            <div className={styles.swissIndexLayout}>
              <div className={styles.swissRows}>
                {filteredTeam.map((member, idx) => {
                  const isFocused = idx === hoveredRowIdx;
                  return (
                    <div
                      key={member.slug || member.name}
                      className={`${styles.swissRow} ${isFocused ? styles.swissRowFocused : ''}`}
                      onMouseEnter={() => setHoveredRowIdx(idx)}
                      onFocus={() => setHoveredRowIdx(idx)}
                      onClick={() => setModalMemberIdx(idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setModalMemberIdx(idx);
                        }
                      }}
                    >
                      <span className={styles.swissRowNum}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className={styles.swissRowMain}>
                        <span className={styles.swissRowName}>{member.name}</span>
                        <span className={styles.swissRowRole}>
                          {member.roleTitle || member.role}
                        </span>
                      </span>
                      <span className={styles.swissRowAction}>
                        <span>Bio</span>
                        <ArrowUpRight size={15} />
                      </span>
                    </div>
                  );
                })}
              </div>

              {previewRowMember && (
                <aside className={styles.swissPreviewRail}>
                  <div className={styles.swissPreviewCard}>
                    <div className={styles.swissPreviewImgWrap}>
                      <img
                        key={previewRowMember.slug}
                        src={avatarFor(previewRowMember)}
                        alt={previewRowMember.name}
                        className={styles.swissPreviewImg}
                      />
                    </div>
                    <div className={styles.swissPreviewBody}>
                      <span className={styles.swissPreviewRole}>
                        {previewRowMember.roleTitle || previewRowMember.role}
                      </span>
                      <h4 className={styles.swissPreviewName}>{previewRowMember.name}</h4>
                      <p className={styles.swissPreviewBio}>
                        {bioTeaser(previewRowMember.bioText || '', 26)}
                      </p>
                      <div className={styles.swissPreviewFoot}>
                        <button
                          type="button"
                          className={styles.swissPreviewBtn}
                          onClick={() => setModalMemberIdx(hoveredRowIdx)}
                        >
                          <span>Full Profile</span>
                          <ArrowRight size={14} />
                        </button>
                        {previewRowMember.linkedinUrl && (
                          <a
                            href={previewRowMember.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.swissLinkedinBtn}
                            aria-label={`${previewRowMember.name} on LinkedIn`}
                          >
                            <LinkedinIcon />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          ) : (
            /* Portrait Gallery View */
            <div className={styles.galleryGrid}>
              {filteredTeam.map((member, idx) => (
                <article
                  key={member.slug || member.name}
                  className={styles.galleryCard}
                  onClick={() => setModalMemberIdx(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setModalMemberIdx(idx);
                    }
                  }}
                >
                  <div className={styles.galleryImgFrame}>
                    <img
                      src={avatarFor(member)}
                      alt={`${member.name} — ${member.roleTitle || ''}`}
                      className={styles.galleryImg}
                      loading="lazy"
                    />
                  </div>
                  <div className={styles.galleryGlassPlate}>
                    <h4>{member.name}</h4>
                    <p>{member.roleTitle || member.role}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          ACT VI — MONUMENTAL HORIZON CTA
         ═══════════════════════════════════════════════════════════════════════ */}
      <section className={styles.horizonSection}>
        <div className="container">
          <div className={styles.horizonCard} data-reveal="" onMouseMove={handleGlassSheen}>
            <div className={styles.horizonCopy}>
              <span className={styles.kickerPillDark}>Next Chapter</span>
              <h2 className={styles.horizonTitle}>
                Shape a sustainability strategy that outperforms.
              </h2>
              <p className={styles.horizonDesc}>
                Partner with Envint across corporate strategy, responsible investment, and climate
                action—from Mumbai to global markets.
              </p>
            </div>
            <div className={styles.horizonActions}>
              <Link href="/connect/" className={styles.horizonBtnPrimary}>
                <span>Start a Conversation</span>
                <ArrowRight size={16} />
              </Link>
              <Link href="/impact/" className={styles.horizonBtnGlass}>
                <span>View {content.stats.caseStudiesCount}+ Case Studies</span>
                <ArrowUpRight size={16} />
              </Link>
              <Link href="/careers-at-envint/" className={styles.horizonTextLink}>
                Explore Careers at Envint →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          SPATIAL FULL-BIO LIGHTBOX MODAL
         ═══════════════════════════════════════════════════════════════════════ */}
      {activeModalMember && modalMemberIdx !== null && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setModalMemberIdx(null)}
          role="presentation"
        >
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            aria-label={`${activeModalMember.name} — Biography`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalImgCol}>
              <img
                src={avatarFor(activeModalMember)}
                alt={activeModalMember.name}
                className={styles.modalImg}
              />
              <span className={styles.modalCounter}>
                {String(modalMemberIdx + 1).padStart(2, '0')} /{' '}
                {String(filteredTeam.length).padStart(2, '0')}
              </span>
            </div>

            <div className={styles.modalBodyCol}>
              <div className={styles.modalTopRow}>
                <span className={styles.modalRolePill}>
                  {activeModalMember.roleTitle || activeModalMember.role}
                </span>
                <button
                  type="button"
                  className={styles.modalClose}
                  onClick={() => setModalMemberIdx(null)}
                  aria-label="Close biography"
                >
                  <X size={18} />
                </button>
              </div>

              <h3 className={styles.modalName}>{activeModalMember.name}</h3>

              <div className={styles.modalLinks}>
                {activeModalMember.linkedinUrl && (
                  <a
                    href={activeModalMember.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.modalLinkedin}
                  >
                    <LinkedinIcon />
                    <span>LinkedIn</span>
                  </a>
                )}
                {activeModalMember.hasStandaloneRoute && activeModalMember.slug && (
                  <Link
                    href={`/member/${activeModalMember.slug}/`}
                    className={styles.modalStandalone}
                  >
                    <span>Standalone Profile</span>
                    <ArrowUpRight size={14} />
                  </Link>
                )}
              </div>

              <div className={styles.modalScroll}>
                {activeModalMember.bioText
                  ?.split(/\n{2,}/)
                  .filter(Boolean)
                  .map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
              </div>

              <div className={styles.modalNavFoot}>
                <button type="button" className={styles.modalNavBtn} onClick={goPrevModal}>
                  <ChevronLeft size={16} />
                  <span>Previous</span>
                </button>
                <button type="button" className={styles.modalNavBtn} onClick={goNextModal}>
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
