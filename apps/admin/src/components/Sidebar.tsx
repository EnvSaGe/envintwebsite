'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  LayoutDashboard,
  FileText,
  BookOpen,
  Briefcase,
  Users,
  Image as ImageIcon,
  Settings,
  ExternalLink,
  Layers3,
  BarChart2,
  Inbox,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from 'lucide-react';
import { UserButton } from '@clerk/nextjs';
import { WhatsNewModal } from './WhatsNewModal';
import {
  WHATS_NEW_CHANGE_EVENT,
  WHATS_NEW_OPEN_EVENT,
  getSeenWhatsNewIds,
  getUnseenCount,
  hasUnseenForNav,
  markWhatsNewRouteSeen,
} from '@/lib/whats-new';

const STORAGE_KEY = 'envint_admin_sidebar_collapsed';

const navItems = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Analytics & AI', href: '/analytics', icon: BarChart2 },
  { label: 'Leads & Inquiries', href: '/leads', icon: Inbox },
  { label: 'Pages & Layouts', href: '/pages', icon: FileText },
  { label: 'Shared Templates', href: '/templates', icon: Layers3 },
  { label: 'Insights & Articles', href: '/insights', icon: BookOpen },
  { label: 'Case Studies', href: '/case-studies', icon: Briefcase },
  { label: 'SEO & Link Audit', href: '/audit', icon: ShieldCheck },
  { label: 'Team & Leadership', href: '/team', icon: Users },
  { label: 'Media Library', href: '/media', icon: ImageIcon },
  { label: 'Settings', href: '/settings', icon: Settings },
];

export function Sidebar({ currentPath }: { currentPath?: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === '1') setCollapsed(true);
    } catch {
      /* ignore storage errors */
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    markWhatsNewRouteSeen(currentPath);
    const sync = () => setSeenIds(getSeenWhatsNewIds());
    const openModal = () => setWhatsNewOpen(true);
    sync();

    window.addEventListener(WHATS_NEW_CHANGE_EVENT, sync);
    window.addEventListener(WHATS_NEW_OPEN_EVENT, openModal);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(WHATS_NEW_CHANGE_EVENT, sync);
      window.removeEventListener(WHATS_NEW_OPEN_EVENT, openModal);
      window.removeEventListener('storage', sync);
    };
  }, [currentPath]);

  const unseenCount = mounted ? getUnseenCount(seenIds) : 0;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  return (
    <>
    <aside
      style={{
        width: collapsed ? '74px' : '256px',
        backgroundColor: '#0f172a',
        color: '#f8fafc',
        height: '100vh',
        position: 'sticky',
        top: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid #1e293b',
        flexShrink: 0,
        transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
      }}
    >
      {/* Brand Header + Collapse Toggle */}
      <div
        style={{
          padding: collapsed ? '16px 12px' : '18px 16px',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          flexDirection: collapsed ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: collapsed ? '10px' : '8px',
        }}
      >
        <Link
          href="/"
          title="Envint CMS Dashboard"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            minWidth: 0,
            textDecoration: 'none',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '5px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
              flexShrink: 0,
            }}
          >
            <Image
              src="/brand/envint.png"
              alt="Envint Logo"
              width={28}
              height={28}
              style={{ objectFit: 'contain', width: '100%', height: '100%' }}
              priority
            />
          </div>
          {!collapsed && (
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  fontSize: '1.02rem',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>ENVINT</span>
                <span
                  style={{
                    color: '#45b653',
                    fontWeight: 700,
                    fontSize: '0.74rem',
                    backgroundColor: 'rgba(69, 182, 83, 0.15)',
                    padding: '1px 6px',
                    borderRadius: '4px',
                  }}
                >
                  CMS
                </span>
              </div>
              <div
                style={{
                  fontSize: '0.7rem',
                  color: '#38bdf8',
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                  marginTop: '1px',
                  whiteSpace: 'nowrap',
                }}
              >
                business for better
              </div>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="admin-sidebar-toggle"
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '7px',
            border: '1px solid #1e293b',
            backgroundColor: '#1e293b',
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'all 0.15s ease',
          }}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        style={{
          padding: collapsed ? '14px 10px' : '14px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.href;
          const showNewBadge = mounted && !isActive && hasUnseenForNav(item.href, seenIds);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={showNewBadge ? `${item.label} (New features added)` : item.label}
              className={`admin-nav-link${isActive ? ' is-active' : ''}`}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                gap: collapsed ? '0px' : '12px',
                padding: collapsed ? '10px 0' : '10px 13px',
                borderRadius: '8px',
                fontSize: '0.88rem',
                fontWeight: isActive ? 600 : 500,
                color: isActive ? '#45b653' : '#94a3b8',
                backgroundColor: isActive ? 'rgba(69, 182, 83, 0.14)' : 'transparent',
                borderLeft: collapsed
                  ? '3px solid transparent'
                  : isActive
                    ? '3px solid #3079bd'
                    : '3px solid transparent',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap',
              }}
            >
              <Icon size={18} color={isActive ? '#45b653' : '#94a3b8'} style={{ flexShrink: 0 }} />
              {!collapsed && (
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                  {item.label}
                </span>
              )}
              {showNewBadge && !collapsed && (
                <span
                  style={{
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    color: '#4ade80',
                    backgroundColor: 'rgba(69, 182, 83, 0.18)',
                    border: '1px solid rgba(69, 182, 83, 0.38)',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    lineHeight: 1.4,
                    flexShrink: 0,
                  }}
                >
                  NEW
                </span>
              )}
              {showNewBadge && collapsed && (
                <span
                  aria-label="New feature available"
                  style={{
                    position: 'absolute',
                    top: '7px',
                    right: '14px',
                    width: '7px',
                    height: '7px',
                    borderRadius: '999px',
                    backgroundColor: '#45b653',
                    boxShadow: '0 0 0 2px #0f172a',
                  }}
                />
              )}
            </Link>
          );
        })}
      </nav>

      {/* What's New & Live Site Quick Links */}
      <div style={{ padding: collapsed ? '10px' : '12px 14px', borderTop: '1px solid #1e293b', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          type="button"
          onClick={() => setWhatsNewOpen(true)}
          title={unseenCount > 0 ? `What's New (${unseenCount} new upgrades)` : "What's New in Envint CMS"}
          className="admin-sidebar-toggle"
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: collapsed ? '9px 0' : '8px 12px',
            borderRadius: '7px',
            backgroundColor: unseenCount > 0 ? 'rgba(69, 182, 83, 0.14)' : '#1e293b',
            color: unseenCount > 0 ? '#dcfce7' : '#cbd5e1',
            fontSize: '0.8rem',
            fontWeight: 600,
            border: unseenCount > 0 ? '1px solid rgba(69, 182, 83, 0.4)' : '1px solid rgba(148, 163, 184, 0.2)',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            width: '100%',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Sparkles size={14} color={unseenCount > 0 ? '#4ade80' : '#94a3b8'} style={{ flexShrink: 0 }} />
            {!collapsed && <span>What&apos;s New</span>}
          </span>
          {!collapsed && unseenCount > 0 && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                backgroundColor: '#45b653',
                color: '#052e16',
                padding: '1px 7px',
                borderRadius: '999px',
                lineHeight: 1.35,
              }}
            >
              {unseenCount}
            </span>
          )}
          {collapsed && unseenCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: '5px',
                right: '10px',
                width: '7px',
                height: '7px',
                borderRadius: '999px',
                backgroundColor: '#45b653',
                boxShadow: '0 0 0 2px #0f172a',
              }}
            />
          )}
        </button>

        <a
          href="https://envintglobal.com"
          target="_blank"
          rel="noopener noreferrer"
          title="View Live Website (envintglobal.com)"
          className="admin-sidebar-toggle"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: collapsed ? '9px 0' : '8px 12px',
            borderRadius: '7px',
            backgroundColor: '#1e293b',
            color: '#cbd5e1',
            fontSize: '0.8rem',
            fontWeight: 500,
            border: '1px solid rgba(48, 121, 189, 0.25)',
            whiteSpace: 'nowrap',
          }}
        >
          {!collapsed && <span>View Live Website</span>}
          <ExternalLink size={14} color="#38bdf8" style={{ flexShrink: 0 }} />
        </a>
      </div>

      {/* User Profile Footer */}
      <div
        style={{
          padding: collapsed ? '14px 10px' : '14px 16px',
          borderTop: '1px solid #1e293b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: '12px',
        }}
      >
        <UserButton />
        {!collapsed && (
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap' }}>
              Team Account
            </div>
            <div style={{ fontSize: '0.7rem', color: '#45b653', fontWeight: 500, whiteSpace: 'nowrap' }}>
              Active • Envint CMS
            </div>
          </div>
        )}
      </div>
    </aside>
    <WhatsNewModal open={whatsNewOpen} seenIds={seenIds} onClose={() => setWhatsNewOpen(false)} />
    </>
  );
}
