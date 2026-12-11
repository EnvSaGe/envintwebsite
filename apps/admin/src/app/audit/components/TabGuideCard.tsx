'use client';

import React, { useState } from 'react';
import {
  HelpCircle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  CheckCircle2,
  Compass,
} from 'lucide-react';

export interface GuideUseCaseCard {
  title: string;
  whenToUse: string;
  howItHelps: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface TabGuideCardProps {
  tabTitle: string;
  plainSummary: string;
  steps: string[];
  useCases: GuideUseCaseCard[];
  accentColor?: string;
}

/**
 * Compact, collapsible plain-English guide shown at the top of each Audit tab.
 * Starts collapsed to 1 clean row so it never adds scroll, and expands into
 * scannable "What to use for what" cards + step-by-step workflow + quick actions.
 */
export function TabGuideCard({
  tabTitle,
  plainSummary,
  steps,
  useCases,
  accentColor = '#004E35',
}: TabGuideCardProps) {
  const [open, setOpen] = useState(false);

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: `1px solid ${open ? '#cbd5e1' : '#e2e8f0'}`,
        borderLeft: `4px solid ${accentColor}`,
        borderRadius: '11px',
        padding: open ? '15px 18px' : '11px 16px',
        marginBottom: '14px',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
      }}
    >
      <div
        onClick={() => setOpen((v) => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
          <span
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              backgroundColor: `${accentColor}14`,
              color: accentColor,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <HelpCircle size={15} />
          </span>
          <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.4 }}>
            <strong style={{ color: '#0f172a' }}>{tabTitle}:</strong> {plainSummary}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 11px',
            borderRadius: '999px',
            border: '1px solid #cbd5e1',
            backgroundColor: open ? '#f1f5f9' : '#f8fafc',
            color: '#0f172a',
            fontSize: '0.74rem',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <span>{open ? 'Hide Guide' : 'How to Use & What to Pick'}</span>
          {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {open && (
        <div
          style={{
            marginTop: '14px',
            paddingTop: '14px',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Quick 3-Step Workflow */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '9px',
              padding: '11px 14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.72rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: accentColor,
                marginBottom: '8px',
              }}
            >
              <Compass size={13} />
              <span>Recommended Workflow (No Coding Needed)</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
              {steps.map((step, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    fontSize: '0.78rem',
                    color: '#334155',
                    lineHeight: 1.45,
                  }}
                >
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '999px',
                      backgroundColor: accentColor,
                      color: '#ffffff',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '1px',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* What to Use for What — Expandable Action Cards */}
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#64748b',
                marginBottom: '8px',
              }}
            >
              What Each Tool Does &amp; When to Use It
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
              {useCases.map((uc, idx) => (
                <div
                  key={idx}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '9px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CheckCircle2 size={13} color={accentColor} />
                      <span>{uc.title}</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.45 }}>
                      <strong style={{ color: '#0f172a' }}>Use when:</strong> {uc.whenToUse}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', lineHeight: 1.45 }}>
                      <strong style={{ color: '#334155' }}>Result:</strong> {uc.howItHelps}
                    </div>
                  </div>
                  {uc.actionLabel && uc.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        uc.onAction?.();
                        setOpen(false);
                      }}
                      style={{
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 10px',
                        borderRadius: '7px',
                        border: `1px solid ${accentColor}40`,
                        backgroundColor: `${accentColor}10`,
                        color: accentColor,
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        marginTop: '2px',
                      }}
                    >
                      <span>{uc.actionLabel}</span>
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
