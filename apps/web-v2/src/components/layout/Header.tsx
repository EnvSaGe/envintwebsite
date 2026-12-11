'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, ChevronDown, Menu, Search, X } from 'lucide-react';
import type { HeaderNavEntry } from '@/lib/data/layout-content';
import styles from './layout-shell.module.css';

const DARK_HERO_PAGES = [
  '/',
  '/about',
  '/services',
  '/impact',
  '/careers-at-envint',
  '/connect',
  '/enviki',
  '/envision',
  '/behind-the-buzz',
  '/glossary-zone',
  '/how-to-articles',
  '/mapsense',
  '/connect-gbc2024',
];

const DEFAULT_NAVIGATION: HeaderNavEntry[] = [
  { label: 'About', href: '/about/', items: [] },
  {
    label: 'Services',
    href: '/services/',
    items: [
      { label: 'Our Services', href: '/services/' },
      { label: 'Sustainability Integration', href: '/sustainability-integration/' },
      { label: 'Responsible Investment', href: '/responsible-investment/' },
      { label: 'Climate Action', href: '/climate-action/' },
    ],
  },
  { label: 'Impact', href: '/impact/', items: [] },
  { label: 'Careers', href: '/careers-at-envint/', items: [] },
  {
    label: 'Insights',
    href: '/envision/',
    items: [
      { label: 'Envision', href: '/envision/' },
      { label: 'Enviki', href: '/enviki/' },
    ],
  },
  { label: 'Connect', href: '/connect/', items: [] },
];

const SUBITEM_DESCRIPTIONS: Record<string, { desc: string; tag: string }> = {
  '/services': {
    desc: 'Integrated ESG advisory tailored for enterprise scale',
    tag: 'Overview',
  },
  '/sustainability-integration': {
    desc: 'Materiality, BRSR Core, CSRD & resilient supply chains',
    tag: 'Corporate',
  },
  '/responsible-investment': {
    desc: 'Pre-deal ESG due diligence, ESAPs & portfolio value',
    tag: 'Capital',
  },
  '/climate-action': {
    desc: 'Scope 1–3 inventories, SBTi pathways & carbon markets',
    tag: 'Net Zero',
  },
  '/envision': {
    desc: 'Executive viewpoints on climate, capital & policy',
    tag: 'Editorial',
  },
  '/enviki': {
    desc: 'Structured ESG primers, regulatory explainers & briefs',
    tag: 'Knowledge',
  },
};

const QUICK_JUMP_ITEMS = [
  { label: 'Sustainability Integration', meta: 'BRSR, CSRD & Strategy', href: '/sustainability-integration/' },
  { label: 'Responsible Investment', meta: 'ESG Due Diligence & ESAP', href: '/responsible-investment/' },
  { label: 'Climate Action', meta: 'Scope 1–3 & SBTi Pathways', href: '/climate-action/' },
  { label: 'Impact Case Studies', meta: '300+ Mandates Delivered', href: '/impact/' },
  { label: 'MapSense™ Spatial Tool', meta: 'E&S Sensitivity Screening', href: '/mapsense/' },
  { label: 'Connect with Partners', meta: 'Mumbai to Global Markets', href: '/connect/' },
];

function normalizePath(href: string): string {
  if (!href || href === '/') return '/';
  return href.replace(/\/+$/, '') || '/';
}

export function Header({ navigation = [] }: { navigation?: HeaderNavEntry[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const normalizedPath = normalizePath(pathname || '/');

  const navEntries = navigation.length > 0 ? navigation : DEFAULT_NAVIGATION;
  const connectEntry =
    navEntries.find((item) => item.href.startsWith('/connect')) ?? DEFAULT_NAVIGATION[5];
  const menuEntries = navEntries.filter((item) => item !== connectEntry);

  const [scrolled, setScrolled] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState<string | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileGroupOpen, setMobileGroupOpen] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [glideStyle, setGlideStyle] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeEntryLabel = useMemo(() => {
    const match = menuEntries.find((entry) => {
      const entryBase = normalizePath(entry.href);
      return (
        normalizedPath === entryBase ||
        entry.items.some((sub) => normalizePath(sub.href) === normalizedPath)
      );
    });
    return match?.label ?? null;
  }, [menuEntries, normalizedPath]);

  const targetLabel = hoveredLabel ?? desktopOpen ?? activeEntryLabel ?? null;

  const updateGlidePill = useCallback(() => {
    if (!targetLabel || !trackRef.current) {
      setGlideStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const el = itemRefs.current[targetLabel];
    if (!el) {
      setGlideStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setGlideStyle({
      left: el.offsetLeft,
      width: el.offsetWidth,
      visible: true,
    });
  }, [targetLabel]);

  useEffect(() => {
    updateGlidePill();
    window.addEventListener('resize', updateGlidePill);
    return () => window.removeEventListener('resize', updateGlidePill);
  }, [updateGlidePill]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 36);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setDesktopOpen(null);
    setHoveredLabel(null);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        setDesktopOpen(null);
      } else if (e.key === 'Escape') {
        setDesktopOpen(null);
        setSearchOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (searchOpen) {
      const id = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => {
        cancelAnimationFrame(id);
        document.body.style.overflow = prevOverflow;
      };
    }
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen, searchOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const cancelCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setDesktopOpen(null);
      setHoveredLabel(null);
    }, 110);
  };

  const handleOpenDropdown = (label: string, hasItems: boolean) => {
    cancelCloseTimer();
    setHoveredLabel(label);
    setDesktopOpen(hasItems ? label : null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    if (q) {
      router.push(`/search/?q=${encodeURIComponent(q)}`);
    } else {
      router.push('/search/');
    }
  };

  const isDarkHero = DARK_HERO_PAGES.includes(normalizedPath);
  const useLightTheme = scrolled || !isDarkHero;
  const openMenuEntry = menuEntries.find((e) => e.label === desktopOpen && e.items.length > 0);

  return (
    <>
      <header
        className={`${styles.headerDockOuter} ${
          scrolled ? styles.headerDockScrolled : ''
        } ${useLightTheme ? styles.themeLight : styles.themeDark}`}
      >
        <div className={styles.headerDockGrid}>
          {/* ─── ISLAND 1: BRAND & EMBLEM POD ───────────────────────────── */}
          <Link href="/" className={styles.brandIsland} aria-label="Envint Home">
            <span className={styles.emblemOrb}>
              <Image
                src="/images/envint-circle-logo.png"
                alt="Envint"
                width={24}
                height={24}
                style={{ width: '24px', height: '24px' }}
                priority
              />
            </span>
            <span className={styles.brandWordmarkGroup}>
              <span className={styles.brandName}>Envint</span>
              <span className={styles.brandSub}>Business for Better</span>
            </span>
            <span className={styles.brandLiveTag} aria-hidden="true">
              <span className={styles.brandLiveSep} />
              <span className={styles.brandLiveDot} />
              <span className={styles.brandLiveText}>EST. 2018</span>
            </span>
          </Link>

          {/* ─── ISLAND 2: GLIDING GLASS NAV TRACK + 2-ZONE MEGA MENU ───── */}
          <div
            className={styles.navIsland}
            onMouseLeave={scheduleClose}
            onMouseEnter={cancelCloseTimer}
          >
            <nav ref={trackRef} className={styles.navTrack} aria-label="Primary navigation">
              <span
                className={styles.navGlidePill}
                aria-hidden="true"
                style={{
                  transform: `translateX(${glideStyle.left}px)`,
                  width: `${glideStyle.width}px`,
                  opacity: glideStyle.visible ? 1 : 0,
                }}
              />

              {menuEntries.map((entry) => {
                const entryBase = normalizePath(entry.href);
                const isActive =
                  normalizedPath === entryBase ||
                  entry.items.some((sub) => normalizePath(sub.href) === normalizedPath);
                const hasItems = entry.items.length > 0;
                const isOpen = desktopOpen === entry.label;

                return (
                  <Link
                    key={entry.label}
                    ref={(node) => {
                      itemRefs.current[entry.label] = node;
                    }}
                    href={entry.href}
                    aria-haspopup={hasItems ? 'menu' : undefined}
                    aria-expanded={hasItems ? isOpen : undefined}
                    className={`${styles.navEntry} ${isActive ? styles.navEntryActive : ''}`}
                    onMouseEnter={() => handleOpenDropdown(entry.label, hasItems)}
                    onFocus={() => handleOpenDropdown(entry.label, hasItems)}
                  >
                    {isActive && <span className={styles.navActiveDot} aria-hidden="true" />}
                    <span>{entry.label}</span>
                    {hasItems && (
                      <ChevronDown
                        size={13}
                        className={`${styles.navChevron} ${isOpen ? styles.navChevronOpen : ''}`}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            {openMenuEntry && (
              <div
                className={styles.megaBridge}
                onMouseEnter={cancelCloseTimer}
                onMouseLeave={scheduleClose}
              >
                <div className={styles.megaPanel} role="menu" aria-label={openMenuEntry.label}>
                  <div className={styles.megaListCol}>
                    <div className={styles.megaKicker}>
                      {openMenuEntry.label === 'Services'
                        ? 'Advisory Practices'
                        : 'Knowledge & Editorial'}
                    </div>
                    <ul className={styles.megaItemList}>
                      {openMenuEntry.items.map((sub, idx) => {
                        const meta = SUBITEM_DESCRIPTIONS[normalizePath(sub.href)];
                        return (
                          <li key={sub.href} role="none">
                            <Link
                              href={sub.href}
                              role="menuitem"
                              className={styles.megaItemCard}
                              onClick={() => {
                                setDesktopOpen(null);
                                setHoveredLabel(null);
                              }}
                            >
                              <span className={styles.megaItemLeft}>
                                <span className={styles.megaIndexBadge}>
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span>
                                  <span className={styles.megaItemTitle}>{sub.label}</span>
                                  <span className={styles.megaItemDesc}>
                                    {meta?.desc || 'Explore Envint advisory & perspectives'}
                                  </span>
                                </span>
                              </span>
                              <ArrowUpRight size={15} className={styles.megaItemArrow} />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className={styles.megaSpotlightCol}>
                    <div className={styles.megaSpotlightHeader}>
                      {openMenuEntry.label === 'Services'
                        ? 'Proprietary Platforms'
                        : 'Research Hubs'}
                    </div>

                    {openMenuEntry.label === 'Services' ? (
                      <div className={styles.megaSpotlightList}>
                        <Link
                          href="/mapsense/"
                          className={styles.megaSpotlightCard}
                          onClick={() => setDesktopOpen(null)}
                        >
                          <span>
                            <span className={styles.megaSpotlightTitle}>MapSense™</span>
                            <span className={styles.megaSpotlightSub}>
                              Spatial E&amp;S sensitivity screening
                            </span>
                          </span>
                          <ArrowUpRight size={14} />
                        </Link>
                        <Link
                          href="/esq/"
                          className={styles.megaSpotlightCard}
                          onClick={() => setDesktopOpen(null)}
                        >
                          <span>
                            <span className={styles.megaSpotlightTitle}>ESQ™</span>
                            <span className={styles.megaSpotlightSub}>
                              Sustainability maturity diagnostic
                            </span>
                          </span>
                          <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    ) : (
                      <div className={styles.megaSpotlightList}>
                        <Link
                          href="/glossary-zone/"
                          className={styles.megaSpotlightCard}
                          onClick={() => setDesktopOpen(null)}
                        >
                          <span>
                            <span className={styles.megaSpotlightTitle}>Glossary Zone</span>
                            <span className={styles.megaSpotlightSub}>
                              Clear ESG &amp; climate definitions
                            </span>
                          </span>
                          <ArrowUpRight size={14} />
                        </Link>
                        <Link
                          href="/how-to-articles/"
                          className={styles.megaSpotlightCard}
                          onClick={() => setDesktopOpen(null)}
                        >
                          <span>
                            <span className={styles.megaSpotlightTitle}>How-To Guides</span>
                            <span className={styles.megaSpotlightSub}>
                              Actionable BRSR &amp; GHG playbooks
                            </span>
                          </span>
                          <ArrowUpRight size={14} />
                        </Link>
                        <Link
                          href="/behind-the-buzz/"
                          className={styles.megaSpotlightCard}
                          onClick={() => setDesktopOpen(null)}
                        >
                          <span>
                            <span className={styles.megaSpotlightTitle}>Behind the Buzz</span>
                            <span className={styles.megaSpotlightSub}>
                              Unpacking emerging ESG headlines
                            </span>
                          </span>
                          <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    )}

                    <Link
                      href={openMenuEntry.label === 'Services' ? '/impact/' : '/enviki/'}
                      className={styles.megaSpotlightFoot}
                      onClick={() => setDesktopOpen(null)}
                    >
                      <span>
                        {openMenuEntry.label === 'Services'
                          ? 'Browse 300+ Case Studies'
                          : 'Explore All Publications'}
                      </span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ─── ISLAND 3: ⌘K SEARCH POD + DUAL-TONE ARROW-ORB CTA ──────── */}
          <div className={styles.actionIsland}>
            <button
              type="button"
              className={styles.searchTriggerBtn}
              onClick={() => setSearchOpen(true)}
              aria-label="Search site (Command+K)"
            >
              <Search size={15} />
              <span className={styles.kbdBadge}>⌘K</span>
            </button>

            <Link href={connectEntry.href} className={styles.ctaOrbBtn}>
              <span>{connectEntry.label === 'Connect' ? 'Connect' : connectEntry.label}</span>
              <span className={styles.ctaArrowCircle} aria-hidden="true">
                <ArrowUpRight size={15} />
              </span>
            </Link>

            <div className={styles.mobileActionCluster}>
              <button
                type="button"
                className={styles.mobileSearchBtn}
                onClick={() => setSearchOpen(true)}
                aria-label="Search site"
              >
                <Search size={17} />
              </button>
              <button
                type="button"
                className={styles.mobileMenuBtn}
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu size={16} />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ─── COSMIC ⌘K QUICK SEARCH & COMMAND SPOTLIGHT MODAL ───────────────── */}
      {searchOpen && (
        <div
          className={styles.cmdBackdrop}
          onClick={() => setSearchOpen(false)}
          role="presentation"
        >
          <div
            className={styles.cmdModal}
            role="dialog"
            aria-modal="true"
            aria-label="Search Envint"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSearchSubmit} className={styles.cmdForm}>
              <Search size={18} className={styles.cmdSearchIcon} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ESG insights, BRSR, case studies..."
                className={styles.cmdInput}
                aria-label="Search Envint"
              />
              <button
                type="button"
                className={styles.cmdEscBtn}
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                <span className={styles.cmdEscText}>ESC</span>
                <X size={16} className={styles.cmdEscIcon} aria-hidden="true" />
              </button>
              <button type="submit" className={styles.cmdSubmitBtn}>
                Search
              </button>
            </form>

            <div className={styles.cmdBody}>
              <div className={styles.cmdSectionLabel}>Quick Jump</div>
              <div className={styles.cmdQuickGrid}>
                {QUICK_JUMP_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={styles.cmdQuickCard}
                    onClick={() => setSearchOpen(false)}
                  >
                    <span>
                      <span className={styles.cmdQuickTitle}>{item.label}</span>
                      <span className={styles.cmdQuickMeta}>{item.meta}</span>
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── FULLSCREEN SPATIAL MOBILE DRAWER ──────────────────────────────── */}
      {mobileOpen && (
        <div className={styles.mobileDrawer} role="dialog" aria-modal="true" aria-label="Menu">
          <div className={styles.mobileDrawerTop}>
            <div className={styles.mobileBrandWrap}>
              <span className={styles.emblemOrb}>
                <Image
                  src="/images/envint-circle-logo.png"
                  alt="Envint"
                  width={22}
                  height={22}
                  style={{ width: '22px', height: '22px' }}
                />
              </span>
              <span className={styles.mobileBrandTitle}>Envint</span>
            </div>
            <button
              type="button"
              className={styles.mobileCloseBtn}
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={20} />
            </button>
          </div>

          <div className={styles.mobileNavList}>
            {menuEntries.map((entry, idx) => {
              const num = String(idx + 1).padStart(2, '0');
              if (entry.items.length === 0) {
                return (
                  <Link
                    key={entry.label}
                    href={entry.href}
                    className={styles.mobileNavLink}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className={styles.mobileNavLabelWrap}>
                      <span className={styles.mobileChapterNum}>{num}</span>
                      <span>{entry.label}</span>
                    </span>
                    <ArrowUpRight size={18} />
                  </Link>
                );
              }
              const open = mobileGroupOpen === entry.label;
              return (
                <div key={entry.label}>
                  <button
                    type="button"
                    className={styles.mobileGroupBtn}
                    onClick={() => setMobileGroupOpen(open ? null : entry.label)}
                    aria-expanded={open}
                  >
                    <span className={styles.mobileNavLabelWrap}>
                      <span className={styles.mobileChapterNum}>{num}</span>
                      <span>{entry.label}</span>
                    </span>
                    <ChevronDown
                      size={18}
                      className={`${styles.navChevron} ${open ? styles.navChevronOpen : ''}`}
                    />
                  </button>
                  {open && (
                    <div className={styles.mobileSubList}>
                      {entry.items.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className={styles.mobileSubLink}
                          onClick={() => setMobileOpen(false)}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className={styles.mobileToolsRow}>
            <Link
              href="/mapsense/"
              className={styles.mobileToolPill}
              onClick={() => setMobileOpen(false)}
            >
              <span>MapSense™</span>
              <ArrowUpRight size={14} />
            </Link>
            <Link
              href="/esq/"
              className={styles.mobileToolPill}
              onClick={() => setMobileOpen(false)}
            >
              <span>ESQ™</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>

          <Link
            href={connectEntry.href}
            className={styles.mobileDrawerCta}
            onClick={() => setMobileOpen(false)}
          >
            <span>Start a Conversation</span>
            <ArrowUpRight size={17} />
          </Link>
        </div>
      )}
    </>
  );
}
