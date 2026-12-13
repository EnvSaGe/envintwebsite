'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, Info } from 'lucide-react';

export interface TooltipHelpSpec {
  title: string;
  whatItIs: string;
  whenToUse?: string;
  example?: string;
  optionalNote?: string;
}

interface InfoTooltipProps {
  help: TooltipHelpSpec;
  /** Compact inline icon variant (default: HelpCircle) */
  variant?: 'question' | 'info';
  /** Preferred horizontal alignment of the popover */
  align?: 'left' | 'right' | 'center';
  /** Optional size of the trigger icon */
  size?: number;
  /** Optional custom trigger element instead of the default icon */
  children?: React.ReactNode;
}

/**
 * Interactive hover + click plain-English tooltip popover.
 * Works cleanly on desktop hover, keyboard focus, and mobile tap,
 * and never clips off the edge of drawers or narrow panels.
 */
export function InfoTooltip({
  help,
  variant = 'question',
  align = 'left',
  size = 13,
  children,
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const handleDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinned(false);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const posStyle: React.CSSProperties =
    align === 'right'
      ? { right: 0 }
      : align === 'center'
        ? { left: '50%', transform: 'translateX(-50%)' }
        : { left: 0 };

  const Icon = variant === 'info' ? Info : HelpCircle;

  return (
    <span
      ref={wrapRef}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      {children ? (
        <span
          role="button"
          tabIndex={0}
          aria-describedby={open ? popoverId : undefined}
          onClick={(e) => {
            e.stopPropagation();
            const next = !pinned;
            setPinned(next);
            setOpen(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              const next = !pinned;
              setPinned(next);
              setOpen(next);
            }
          }}
          style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help' }}
        >
          {children}
        </span>
      ) : (
        <button
          type="button"
          aria-label={`Explain ${help.title}`}
          aria-expanded={open}
          aria-describedby={open ? popoverId : undefined}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const next = !pinned;
            setPinned(next);
            setOpen(next);
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: `${size + 7}px`,
            height: `${size + 7}px`,
            borderRadius: '999px',
            border: 'none',
            backgroundColor: open ? '#dbeafe' : '#f1f5f9',
            color: open ? '#1d4ed8' : '#64748b',
            cursor: 'help',
            padding: 0,
            marginLeft: '5px',
            flexShrink: 0,
            transition: 'background-color 0.15s ease, color 0.15s ease',
          }}
        >
          <Icon size={size} />
        </button>
      )}

      {open && (
        <div
          id={popoverId}
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 'calc(100% + 7px)',
            ...posStyle,
            zIndex: 260,
            width: 'min(310px, 82vw)',
            backgroundColor: '#0f172a',
            color: '#f8fafc',
            borderRadius: '10px',
            padding: '12px 14px',
            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.34)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            fontSize: '0.75rem',
            lineHeight: 1.5,
            fontWeight: 400,
            textAlign: 'left',
            whiteSpace: 'normal',
            pointerEvents: 'auto',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.78rem', color: '#8FD3FF', marginBottom: '5px' }}>
            {help.title}
          </div>
          <div style={{ color: '#e2e8f0' }}>{help.whatItIs}</div>

          {help.whenToUse && (
            <div style={{ marginTop: '7px', paddingTop: '6px', borderTop: '1px solid rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}>
              <strong style={{ color: '#6ee7b7' }}>When to use: </strong>
              {help.whenToUse}
            </div>
          )}

          {help.example && (
            <div
              style={{
                marginTop: '6px',
                padding: '5px 8px',
                borderRadius: '6px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                color: '#fde68a',
                fontSize: '0.72rem',
              }}
            >
              <strong>Example: </strong>
              {help.example}
            </div>
          )}

          {help.optionalNote && (
            <div style={{ marginTop: '6px', fontSize: '0.7rem', color: '#94a3b8', fontStyle: 'italic' }}>
              {help.optionalNote}
            </div>
          )}
        </div>
      )}
    </span>
  );
}

interface FieldLabelProps {
  label: React.ReactNode;
  help: TooltipHelpSpec;
  align?: 'left' | 'right' | 'center';
  rightSlot?: React.ReactNode;
  subHint?: string;
}

/**
 * Standard form field label with an integrated plain-English InfoTooltip
 * and optional subtle 1-line subtitle.
 */
export function FieldLabelWithHelp({
  label,
  help,
  align = 'left',
  rightSlot,
  subHint,
}: FieldLabelProps) {
  return (
    <div style={{ marginBottom: '5px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
          <span>{label}</span>
          <InfoTooltip help={help} align={align} />
        </label>
        {rightSlot}
      </div>
      {subHint && (
        <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '2px', lineHeight: 1.35 }}>
          {subHint}
        </div>
      )}
    </div>
  );
}
