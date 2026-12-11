import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getNavigationItems, type NavItem } from '@/lib/data/navigation';
import { getPublicSiteSettings, textSetting } from '@/lib/data/site-settings';
import styles from './layout-shell.module.css';

const DEFAULT_QUICK_LINKS = [
  { label: 'About', href: '/about/' },
  { label: 'Impact', href: '/impact/' },
  { label: 'Careers', href: '/careers-at-envint/' },
  { label: 'Envision', href: '/envision/' },
  { label: 'Enviki', href: '/enviki/' },
  { label: 'Disclaimer', href: '/disclaimer/' },
];

const DEFAULT_SERVICE_LINKS = [
  { label: 'Our Services', href: '/services/' },
  { label: 'Sustainability Integration', href: '/sustainability-integration/' },
  { label: 'Responsible Investment', href: '/responsible-investment/' },
  { label: 'Climate Action', href: '/climate-action/' },
  { label: 'MapSense™', href: '/mapsense/' },
  { label: 'ESQ™', href: '/esq/' },
];

function chooseCmsLinks(
  items: NavItem[],
  defaults: Array<{ label: string; href: string }>,
): Array<{ label: string; href: string }> {
  return defaults.map((fallback) => {
    const normalized = fallback.href.replace(/\/$/, '');
    const match = items.find((item) => item.href.replace(/\/$/, '') === normalized);
    return match ? { label: match.label, href: match.href } : fallback;
  });
}

export async function Footer() {
  const [footerNavigation, socialNavigation, settings] = await Promise.all([
    getNavigationItems('footer'),
    getNavigationItems('social'),
    getPublicSiteSettings(),
  ]);

  const quickLinks = chooseCmsLinks(footerNavigation, DEFAULT_QUICK_LINKS);
  const serviceLinks = chooseCmsLinks(footerNavigation, DEFAULT_SERVICE_LINKS);
  const newsletterHeading = textSetting(
    settings,
    'footer.newsletterHeading',
    'Subscribe to ESQ — our sustainability intelligence briefing'
  );
  const brandTagline = textSetting(
    settings,
    'footer.tagline',
    'We help businesses progress on sustainability, responsible investment, and climate action.'
  );
  const contactEmail = textSetting(settings, 'contact.email', 'connect@envintglobal.com');
  const copyright = textSetting(
    settings,
    'footer.copyright',
    '© 2026 Envint Services LLP. All Rights Reserved.'
  );

  const rawSocialLinks =
    socialNavigation.length > 0
      ? socialNavigation
      : [
          {
            id: 'linkedin',
            label: 'LinkedIn',
            href: 'https://www.linkedin.com/company/envintglobal/',
            openInNewTab: true,
          },
          {
            id: 'twitter',
            label: 'Twitter',
            href: 'https://twitter.com/envintglobal',
            openInNewTab: true,
          },
        ];

  const socialLinks = Array.from(
    rawSocialLinks.reduce((links, item) => {
      const key = item.label.toLowerCase();
      const current = links.get(key);
      if (!current || item.href.toLowerCase().includes('envintglobal')) links.set(key, item);
      return links;
    }, new Map<string, (typeof rawSocialLinks)[number]>()),
  ).map(([, item]) => item);

  return (
    <footer className={styles.footerRoot}>
      <div className={styles.footerGlow} aria-hidden="true" />
      <div className={`container ${styles.footerInner}`}>
        {/* Frosted Newsletter Briefing Capsule */}
        <div className={styles.footerBriefingBar}>
          <div className={styles.footerBriefingCopy}>
            <span className={styles.footerBriefingKicker}>Envint Intelligence</span>
            <h3 className={styles.footerBriefingTitle}>{newsletterHeading}</h3>
          </div>

          <form action="/api/forms/newsletter" method="POST" className={styles.footerForm}>
            <div style={{ display: 'none' }} aria-hidden="true">
              <input type="text" name="website_hp" tabIndex={-1} autoComplete="off" />
            </div>
            <input
              type="email"
              name="email"
              required
              placeholder="Work email address"
              className={styles.footerInput}
              aria-label="Work email address"
            />
            <button type="submit" className={styles.footerSubmitBtn}>
              Subscribe
            </button>
          </form>
        </div>

        {/* 4-Column Architectural Footer */}
        <div className={styles.footerGrid}>
          <div className={styles.footerBrandCol}>
            <Link href="/" className={styles.footerLogoPill} aria-label="Envint Home">
              <Image
                src="/images/envint-logo.webp"
                alt="Envint - Business for Better"
                width={116}
                height={42}
                style={{ objectFit: 'contain', width: '116px', height: 'auto' }}
              />
            </Link>
            <p className={styles.footerTagline}>{brandTagline}</p>
          </div>

          <div>
            <h4 className={styles.footerColTitle}>Explore</h4>
            <div className={styles.footerLinkList}>
              {quickLinks.map((item, index) => (
                <Link
                  key={`${item.label}:${item.href}:${index}`}
                  href={item.href}
                  className={styles.footerLink}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h4 className={styles.footerColTitle}>Practices &amp; Tools</h4>
            <div className={styles.footerLinkList}>
              {serviceLinks.map((item, index) => (
                <Link
                  key={`${item.label}:${item.href}:${index}`}
                  href={item.href}
                  className={styles.footerLink}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h4 className={styles.footerColTitle}>Connect</h4>
            <div className={styles.footerSocialRow}>
              {socialLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  target={item.openInNewTab ? '_blank' : undefined}
                  rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                  aria-label={`Envint ${item.label}`}
                  className={styles.footerSocialBtn}
                >
                  {item.label.toLowerCase().includes('linkedin') ? (
                    <svg width="17" height="17" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.63 1.63 0 1 0 0-3.26 1.63 1.63 0 0 0 0 3.26m1.4 9.74V9.93H5.06v8.57h2.8z" />
                    </svg>
                  ) : (
                    <svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  )}
                </a>
              ))}
              <a href={`mailto:${contactEmail}`} aria-label="Email Envint" className={styles.footerSocialBtn}>
                <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-10 7L2 7" />
                </svg>
              </a>
            </div>
            <a href={`mailto:${contactEmail}`} className={styles.footerMetaEmail}>
              {contactEmail}
            </a>
            <div style={{ marginTop: '10px', fontSize: '13px', color: 'rgba(255,255,255,0.52)' }}>
              Mumbai · Bangalore · Delhi NCR · Pune · Hyderabad · Kolkata
            </div>
          </div>
        </div>

        <div className={styles.footerBottomMeta}>
          <span>{copyright}</span>
          <span>Business for Better · Est. June 2018</span>
        </div>

        <div className={styles.footerGhostWordmark} aria-hidden="true">
          ENVINT
        </div>
      </div>
    </footer>
  );
}
