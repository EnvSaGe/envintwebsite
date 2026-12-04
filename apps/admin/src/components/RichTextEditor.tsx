'use client';

/**
 * RichTextEditor — dependency-free WYSIWYG editor for long-form HTML content.
 *
 * Two modes:
 *  - Visual: contentEditable surface with a formatting toolbar (document.execCommand).
 *  - HTML: raw <textarea> for power users / pasting pre-baked markup.
 *
 * The value contract is sanitized HTML in → sanitized HTML out, so it is a
 * drop-in replacement for the raw <textarea> fields it replaces.
 *
 * Paste hygiene: content pasted from Google Sheets / Word / web pages is
 * stripped of script/style spans, tracking attributes, and Sheets' encoded
 * data-sheets-* blobs before entering the value.
 */

import React from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link2,
  Undo2,
  Redo2,
  Code2,
  Eye,
  RemoveFormatting,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  minHeight?: number;
  placeholder?: string;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

/** Toolbar action definitions (execCommand-based; universally supported). */
type ToolAction =
  | { cmd: 'bold' | 'italic' | 'underline' | 'insertUnorderedList' | 'insertOrderedList' | 'formatBlock'; arg?: string }
  | { custom: 'link' | 'cleanup' | 'undo' | 'redo' };

const TOOL_GROUPS: Array<Array<{ icon: React.ReactNode; title: string; action: ToolAction; activeCmd?: string; fullOnly?: boolean }>> = [
  [
    { icon: <Bold size={14} />, title: 'Bold (Ctrl+B)', action: { cmd: 'bold' }, activeCmd: 'bold' },
    { icon: <Italic size={14} />, title: 'Italic (Ctrl+I)', action: { cmd: 'italic' }, activeCmd: 'italic' },
    { icon: <Underline size={14} />, title: 'Underline (Ctrl+U)', action: { cmd: 'underline' }, activeCmd: 'underline' },
  ],
  [
    { icon: <Heading2 size={14} />, title: 'Heading', action: { cmd: 'formatBlock', arg: 'h2' }, fullOnly: true },
    { icon: <Heading3 size={14} />, title: 'Subheading', action: { cmd: 'formatBlock', arg: 'h3' }, fullOnly: true },
    { icon: <Quote size={14} />, title: 'Quote', action: { cmd: 'formatBlock', arg: 'blockquote' }, fullOnly: true },
  ],
  [
    { icon: <List size={14} />, title: 'Bullet list', action: { cmd: 'insertUnorderedList' }, activeCmd: 'insertUnorderedList' },
    { icon: <ListOrdered size={14} />, title: 'Numbered list', action: { cmd: 'insertOrderedList' }, activeCmd: 'insertOrderedList' },
  ],
  [
    { icon: <Link2 size={14} />, title: 'Insert link', action: { custom: 'link' } },
    { icon: <RemoveFormatting size={14} />, title: 'Clear formatting', action: { custom: 'cleanup' } },
  ],
  [
    { icon: <Undo2 size={14} />, title: 'Undo', action: { custom: 'undo' } },
    { icon: <Redo2 size={14} />, title: 'Redo', action: { custom: 'redo' } },
  ],
];

/**
 * Extract clean HTML from pasted clipboard data, preferring text/html that has
 * been scrubbed of junk. Falls back to plain text with paragraph conversion.
 */
function extractPastedHtml(clipboardEvent: ClipboardEvent): string {
  const dt = clipboardEvent.clipboardData;
  if (!dt) return '';

  const html = dt.getData('text/html');
  const text = dt.getData('text/plain');

  if (html) return sanitizePastedHtml(html);

  // Plain text: convert blank-line-separated blocks into paragraphs
  if (text) {
    return text
      .split(/\n{2,}/)
      .map((block) => `<p>${escapeHtmlText(block).replace(/\n/g, '<br>')}</p>`)
      .join('');
  }
  return '';
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** DOM-based scrub of pasted rich text — removes Google Docs / Word / Sheets junk while keeping real formatting. */
function sanitizePastedHtml(rawHtml: string): string {
  const host = document.createElement('div');
  host.innerHTML = rawHtml;

  // Remove whole junk elements
  host.querySelectorAll('script, style, meta, link, o\\:p, xml, table[class*="Mso"]').forEach((el) => el.remove());

  const isHeadingTag = (t: string) => /^h[1-6]$/.test(t);
  const isNormalWeight = (w: string) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    if (clean === 'normal' || clean === 'lighter') return true;
    const num = parseInt(clean, 10);
    return Number.isFinite(num) && num <= 450;
  };
  const isBoldWeight = (w: string) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    if (clean === 'bold' || clean === 'bolder') return true;
    const num = parseInt(clean, 10);
    return Number.isFinite(num) && num >= 600;
  };

  const isUnderlineDecoration = (el: HTMLElement) => {
    const td = (el.style?.textDecoration || el.style?.textDecorationLine || '').toLowerCase();
    return /\bunderline\b/.test(td);
  };

  const wrapSemanticFormatting = (
    nodes: ChildNode[],
    opts: { bold: boolean; italic: boolean; underline: boolean }
  ): HTMLElement => {
    let inner: ChildNode[] = nodes;
    if (opts.underline) {
      const u = document.createElement('u');
      u.append(...inner);
      inner = [u];
    }
    if (opts.italic) {
      const em = document.createElement('em');
      em.append(...inner);
      inner = [em];
    }
    if (opts.bold) {
      const strong = document.createElement('strong');
      strong.append(...inner);
      inner = [strong];
    }
    return inner[0] as HTMLElement;
  };

  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();

      // Google Sheets root spans: replace with their text content
      if (child.hasAttribute('data-sheets-root') || (tag === 'span' && child.hasAttribute('data-sheets-value'))) {
        const nodes = Array.from(child.childNodes);
        child.replaceWith(...nodes);
        walk(el);
        return;
      }

      // Google Docs wraps copied content in `<b id="docs-internal-guid-..." style="font-weight:normal;">`
      // Unwrap fake bold wrappers BEFORE stripping style/id attributes so normal text doesn't become bold!
      if (child instanceof HTMLElement && (tag === 'b' || tag === 'strong')) {
        const inlineWeight = child.style?.fontWeight || '';
        const idVal = child.getAttribute('id') || '';
        if (idVal.startsWith('docs-internal-guid-') || isNormalWeight(inlineWeight)) {
          const nodes = Array.from(child.childNodes);
          child.replaceWith(...nodes);
          walk(el);
          return;
        }
      }

      // Preserve genuine Google Docs / Word / browser bold, italic & underline on <span> before stripping style attributes
      if (child instanceof HTMLElement && tag === 'span') {
        const inlineWeight = child.style?.fontWeight || '';
        const inlineStyle = (child.style?.fontStyle || '').trim().toLowerCase();
        const needsBold = isBoldWeight(inlineWeight);
        const needsItalic = inlineStyle === 'italic' || inlineStyle === 'oblique';
        const needsUnderline = isUnderlineDecoration(child);
        if (needsBold || needsItalic || needsUnderline) {
          walk(child);
          const wrapper = wrapSemanticFormatting(Array.from(child.childNodes), {
            bold: needsBold,
            italic: needsItalic,
            underline: needsUnderline,
          });
          child.replaceWith(wrapper);
          continue;
        }
      }

      // Invalid heading wrapping block elements (e.g. Google Docs `<h3><p>Body text...</p></h3>`):
      // unwrap the outer heading so body paragraphs don't render bold on the live site!
      if (isHeadingTag(tag) && child.querySelector('p, ul, ol, blockquote, div')) {
        const nodes = Array.from(child.childNodes);
        child.replaceWith(...nodes);
        walk(el);
        return;
      }

      // Strip all attributes except href/target/rel on links and src/alt on images
      const allowedAttrs: Record<string, string[]> = {
        a: ['href', 'target', 'rel'],
        img: ['src', 'alt'],
      };
      const keep = allowedAttrs[tag];
      if (keep) {
        for (const attr of Array.from(child.attributes)) {
          if (!keep.includes(attr.name)) child.removeAttribute(attr.name);
        }
        // Block javascript: URLs
        const href = child.getAttribute('href') || child.getAttribute('src') || '';
        if (/^\s*javascript:/i.test(href)) {
          child.remove();
          continue;
        }
        if (tag === 'a' && child.getAttribute('target') === '_blank') {
          child.setAttribute('rel', 'noopener noreferrer');
        }
      } else if (child instanceof HTMLElement) {
        // Drop class/style/id/dir/role/aria-* and any data-* (incl. Google Docs & Sheets blobs)
        for (const attr of Array.from(child.attributes)) {
          child.removeAttribute(attr.name);
        }
      }

      walk(child);
    }
  };
  walk(host);

  // Convert bare <div> wrappers (without nested block elements) to semantic <p>
  host.querySelectorAll('div').forEach((div) => {
    if (div.attributes.length === 0 && !div.querySelector('p, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, div, table')) {
      const p = document.createElement('p');
      p.append(...Array.from(div.childNodes));
      div.replaceWith(p);
    }
  });

  // Flatten plain attributeless <span> wrappers left behind by Google Docs / Sheets
  host.querySelectorAll('span').forEach((span) => {
    if (span.attributes.length === 0) {
      span.replaceWith(...Array.from(span.childNodes));
    }
  });

  // Remove empty inline/heading wrappers (`<b></b>`, `<strong></strong>`, `<h3></h3>`),
  // preserving whitespace-only text so adjacent words never glue together
  host.querySelectorAll('b, strong, i, em, u, h1, h2, h3, h4, h5, h6').forEach((node) => {
    if (!node.textContent?.trim() && !node.querySelector('img, br')) {
      if (node.textContent && node.textContent.length > 0) {
        node.replaceWith(document.createTextNode(node.textContent));
      } else {
        node.remove();
      }
    }
  });

  return host.innerHTML;
}

/**
 * Lightweight sanitizer for live WYSIWYG edits (`onInput` / `onBlur` / toolbar actions).
 * Unlike `sanitizePastedHtml`, this preserves intentional inline formatting (bold, italic,
 * underline, safe inline styles/classes edited in HTML mode) while blocking XSS, cleaning
 * Chrome contentEditable `<div>` line wrappers into `<p>`, and unwrapping fake Google Docs `<b>`.
 */
function cleanEditorHtml(rawHtml: string): string {
  const host = document.createElement('div');
  host.innerHTML = rawHtml;

  // Remove dangerous elements
  host.querySelectorAll('script, style, meta, link, iframe, object, embed, o\\:p, xml').forEach((el) => el.remove());

  const isHeadingTag = (t: string) => /^h[1-6]$/.test(t);
  const isNormalWeight = (w: string) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    if (clean === 'normal' || clean === 'lighter') return true;
    const num = parseInt(clean, 10);
    return Number.isFinite(num) && num <= 450;
  };
  const isBoldWeight = (w: string) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    if (clean === 'bold' || clean === 'bolder') return true;
    const num = parseInt(clean, 10);
    return Number.isFinite(num) && num >= 600;
  };
  const isUnderlineDecoration = (el: HTMLElement) => {
    const td = (el.style?.textDecoration || el.style?.textDecorationLine || '').toLowerCase();
    return /\bunderline\b/.test(td);
  };

  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();

      // Strip event handler attributes (on*) and javascript: URLs
      for (const attr of Array.from(child.attributes)) {
        if (/^on/i.test(attr.name)) {
          child.removeAttribute(attr.name);
        } else if ((attr.name === 'href' || attr.name === 'src') && /^\s*javascript:/i.test(attr.value)) {
          child.removeAttribute(attr.name);
        }
      }
      if (tag === 'a' && child.getAttribute('target') === '_blank') {
        child.setAttribute('rel', 'noopener noreferrer');
      }

      // Unwrap Google Docs fake bold wrappers if any remain
      if (child instanceof HTMLElement && (tag === 'b' || tag === 'strong')) {
        const inlineWeight = child.style?.fontWeight || '';
        const idVal = child.getAttribute('id') || '';
        if (idVal.startsWith('docs-internal-guid-') || isNormalWeight(inlineWeight)) {
          const nodes = Array.from(child.childNodes);
          child.replaceWith(...nodes);
          walk(el);
          return;
        }
      }

      // Convert Chrome contentEditable formatting <span>s (bold / italic / underline) into semantic tags
      // while preserving any additional custom styles (color, font-size, etc.) on the span.
      if (child instanceof HTMLElement && tag === 'span') {
        const inlineWeight = child.style?.fontWeight || '';
        const inlineStyle = (child.style?.fontStyle || '').trim().toLowerCase();
        const needsBold = isBoldWeight(inlineWeight);
        const needsItalic = inlineStyle === 'italic' || inlineStyle === 'oblique';
        const needsUnderline = isUnderlineDecoration(child);

        if (needsBold || needsItalic || needsUnderline) {
          walk(child);
          if (needsBold) child.style.removeProperty('font-weight');
          if (needsItalic) child.style.removeProperty('font-style');
          if (needsUnderline) {
            child.style.removeProperty('text-decoration');
            child.style.removeProperty('text-decoration-line');
          }
          if (!child.getAttribute('style')?.trim()) child.removeAttribute('style');

          const hasRemainingAttrs = child.attributes.length > 0;
          let wrapped: ChildNode[] = hasRemainingAttrs
            ? [child.cloneNode(true) as ChildNode]
            : Array.from(child.childNodes);
          if (needsUnderline) {
            const u = document.createElement('u');
            u.append(...wrapped);
            wrapped = [u];
          }
          if (needsItalic) {
            const em = document.createElement('em');
            em.append(...wrapped);
            wrapped = [em];
          }
          if (needsBold) {
            const strong = document.createElement('strong');
            strong.append(...wrapped);
            wrapped = [strong];
          }
          child.replaceWith(...wrapped);
          continue;
        }
      }

      // Unwrap invalid heading wrapping block elements (`<h3><p>...</p></h3>`)
      if (isHeadingTag(tag) && child.querySelector('p, ul, ol, blockquote, div')) {
        const nodes = Array.from(child.childNodes);
        child.replaceWith(...nodes);
        walk(el);
        return;
      }

      walk(child);
    }
  };
  walk(host);

  // Convert bare attributeless <div> wrappers generated by contentEditable Enter into semantic <p>
  host.querySelectorAll('div').forEach((div) => {
    if (div.attributes.length === 0 && !div.querySelector('p, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, div, table')) {
      const p = document.createElement('p');
      p.append(...Array.from(div.childNodes));
      div.replaceWith(p);
    }
  });

  // Flatten empty attributeless <span> wrappers
  host.querySelectorAll('span').forEach((span) => {
    if (span.attributes.length === 0) {
      span.replaceWith(...Array.from(span.childNodes));
    }
  });

  // Remove empty inline/heading wrappers while preserving whitespace-only text between words
  host.querySelectorAll('b, strong, i, em, u, h1, h2, h3, h4, h5, h6').forEach((node) => {
    if (!node.textContent?.trim() && !node.querySelector('img, br')) {
      if (node.textContent && node.textContent.length > 0) {
        node.replaceWith(document.createTextNode(node.textContent));
      } else {
        node.remove();
      }
    }
  });

  return host.innerHTML;
}

export function RichTextEditor({
  value,
  onChange,
  minHeight = 260,
  placeholder,
  theme = 'light',
  compact = false,
}: RichTextEditorProps) {
  const isDark = theme === 'dark';
  const [mode, setMode] = React.useState<'visual' | 'html'>('visual');
  const [selectionTick, setSelectionTick] = React.useState(0);
  const editorRef = React.useRef<HTMLDivElement | null>(null);
  const htmlAreaRef = React.useRef<HTMLTextAreaElement | null>(null);
  // Null on first render so initial mount always populates innerHTML
  const lastEmitted = React.useRef<string | null>(null);

  // Sync external value changes (and mode switches back to visual) into the visual surface
  React.useEffect(() => {
    if (mode !== 'visual' || !editorRef.current) return;
    if (lastEmitted.current === null || (value !== lastEmitted.current && value !== editorRef.current.innerHTML)) {
      editorRef.current.innerHTML = value || '';
      lastEmitted.current = value;
    }
  }, [value, mode]);

  // Reset hydration marker when switching to HTML so returning to Visual re-hydrates
  const switchMode = (nextMode: 'visual' | 'html') => {
    if (nextMode === 'visual') {
      lastEmitted.current = null;
    }
    setMode(nextMode);
  };

  // Keep toolbar active state indicators (Bold / Lists) synced with caret position
  React.useEffect(() => {
    if (mode !== 'visual') return;
    const onSelectionChange = () => {
      const sel = document.getSelection();
      if (sel && editorRef.current && editorRef.current.contains(sel.anchorNode)) {
        setSelectionTick((t) => t + 1);
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [mode]);

  const emit = React.useCallback(
    (html: string) => {
      const clean = cleanEditorHtml(html);
      // Skip emitting when nothing actually changed (prevents onBlur from marking pages dirty or firing no-op updates)
      if (clean === lastEmitted.current) return;
      lastEmitted.current = clean;
      onChange(clean);
    },
    [onChange]
  );

  const ensureParagraphSeparator = React.useCallback(() => {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      /* ignore unsupported browsers */
    }
  }, []);

  const exec = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    ensureParagraphSeparator();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) emit(editorRef.current.innerHTML);
    setSelectionTick((t) => t + 1);
  };

  const runAction = (action: ToolAction) => {
    if ('cmd' in action) {
      exec(action.cmd, action.arg);
      return;
    }
    switch (action.custom) {
      case 'link': {
        // Save the live DOM selection BEFORE window.prompt() blurs the editor and collapses the range
        const sel = window.getSelection();
        let savedRange: Range | null = null;
        if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
          savedRange = sel.getRangeAt(0).cloneRange();
        }

        const rawUrl = window.prompt('Link URL (https://…, /path, or mailto:)');
        const trimmedUrl = rawUrl?.trim() || '';
        if (!trimmedUrl || /^\s*javascript:/i.test(trimmedUrl)) break;

        editorRef.current?.focus();
        ensureParagraphSeparator();

        if (savedRange && sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }

        if (!savedRange || savedRange.collapsed) {
          // No text selected — insert a clickable link using the URL as its text
          const safeHref = escapeHtmlText(trimmedUrl).replace(/"/g, '&quot;');
          const safeLabel = escapeHtmlText(trimmedUrl);
          document.execCommand('insertHTML', false, `<a href="${safeHref}">${safeLabel}</a>`);
          if (editorRef.current) emit(editorRef.current.innerHTML);
          setSelectionTick((t) => t + 1);
        } else {
          exec('createLink', trimmedUrl);
        }
        break;
      }
      case 'cleanup':
        exec('removeFormat');
        exec('formatBlock', 'p');
        break;
      case 'undo':
        exec('undo');
        break;
      case 'redo':
        exec('redo');
        break;
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = extractPastedHtml(e.nativeEvent as ClipboardEvent);
    if (!pasted) return; // let default happen (e.g. file drops)
    e.preventDefault();
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, pasted);
    if (editorRef.current) emit(editorRef.current.innerHTML);
  };

  const activeStates = React.useMemo(() => {
    if (mode !== 'visual' || typeof document === 'undefined') return {} as Record<string, boolean>;
    const safeQuery = (cmd: string) => {
      try {
        return document.queryCommandState(cmd);
      } catch {
        return false;
      }
    };
    return {
      bold: safeQuery('bold'),
      italic: safeQuery('italic'),
      underline: safeQuery('underline'),
      insertUnorderedList: safeQuery('insertUnorderedList'),
      insertOrderedList: safeQuery('insertOrderedList'),
    };
  }, [mode, value, selectionTick]);

  const visibleGroups = React.useMemo(
    () =>
      TOOL_GROUPS.map((group) => (compact ? group.filter((t) => !t.fullOnly) : group)).filter(
        (group) => group.length > 0
      ),
    [compact]
  );

  return (
    <div
      style={{
        border: isDark ? '1px solid rgba(51, 65, 85, 0.85)' : '1px solid #cbd5e1',
        borderRadius: isDark ? '8px' : '6px',
        overflow: 'hidden',
        backgroundColor: isDark ? '#020617' : '#ffffff',
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '2px',
          padding: compact ? '5px 6px' : '6px 8px',
          borderBottom: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
          backgroundColor: isDark ? '#0f172a' : '#f8fafc',
        }}
      >
        {visibleGroups.map((group, gi) => (
          <React.Fragment key={gi}>
            {gi > 0 && (
              <span
                style={{
                  width: '1px',
                  height: '16px',
                  backgroundColor: isDark ? '#334155' : '#cbd5e1',
                  margin: compact ? '0 3px' : '0 6px',
                }}
              />
            )}
            {group.map((tool, ti) => {
              const isActive = tool.activeCmd ? Boolean(activeStates[tool.activeCmd]) : false;
              return (
                <button
                  key={ti}
                  type="button"
                  title={tool.title}
                  onMouseDown={(e) => {
                    // Prevent losing selection in the editable surface
                    e.preventDefault();
                    runAction(tool.action);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: compact ? '25px' : '28px',
                    height: compact ? '24px' : '26px',
                    borderRadius: '4px',
                    border: 'none',
                    cursor: 'pointer',
                    color: isDark
                      ? isActive
                        ? '#34d399'
                        : '#cbd5e1'
                      : isActive
                        ? '#0f766e'
                        : '#334155',
                    backgroundColor: isDark
                      ? isActive
                        ? 'rgba(16, 185, 129, 0.18)'
                        : 'transparent'
                      : isActive
                        ? '#ccfbf1'
                        : 'transparent',
                  }}
                >
                  {tool.icon}
                </button>
              );
            })}
          </React.Fragment>
        ))}

        <span style={{ flex: 1 }} />

        {/* Mode switch */}
        <div
          style={{
            display: 'flex',
            borderRadius: '4px',
            overflow: 'hidden',
            border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
          }}
        >
          <button
            type="button"
            onClick={() => switchMode('visual')}
            title="Visual editing"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              padding: compact ? '2px 6px' : '3px 8px',
              fontSize: compact ? '10px' : '11px',
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
              backgroundColor:
                mode === 'visual' ? (isDark ? '#10b981' : '#0f766e') : isDark ? '#0f172a' : '#ffffff',
              color:
                mode === 'visual' ? (isDark ? '#020617' : '#ffffff') : isDark ? '#94a3b8' : '#475569',
            }}
          >
            <Eye size={11} /> Visual
          </button>
          <button
            type="button"
            onClick={() => switchMode('html')}
            title="Edit raw HTML"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              padding: compact ? '2px 6px' : '3px 8px',
              fontSize: compact ? '10px' : '11px',
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
              backgroundColor:
                mode === 'html' ? (isDark ? '#10b981' : '#0f766e') : isDark ? '#0f172a' : '#ffffff',
              color:
                mode === 'html' ? (isDark ? '#020617' : '#ffffff') : isDark ? '#94a3b8' : '#475569',
            }}
          >
            <Code2 size={11} /> HTML
          </button>
        </div>
      </div>

      {/* Editing surface */}
      {mode === 'visual' ? (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          data-studio-rte="true"
          role="textbox"
          aria-multiline="true"
          aria-label="Rich text editor"
          data-placeholder={placeholder}
          onFocus={ensureParagraphSeparator}
          onInput={() => {
            if (editorRef.current) emit(editorRef.current.innerHTML);
          }}
          onBlur={() => {
            if (editorRef.current) emit(editorRef.current.innerHTML);
          }}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            // Stop parent form / studio shortcuts (Delete, Backspace, etc.) from hijacking typing
            e.stopPropagation();
          }}
          style={{
            minHeight: `${minHeight}px`,
            maxHeight: compact ? '320px' : '420px',
            overflowY: 'auto',
            padding: compact ? '10px 12px' : '14px 16px',
            fontSize: compact ? '0.78rem' : '0.9rem',
            lineHeight: 1.65,
            color: isDark ? '#f1f5f9' : '#1e293b',
            outline: 'none',
            wordBreak: 'break-word',
            userSelect: 'text',
          }}
          className={isDark ? 'rte-surface rte-surface-dark' : 'rte-surface'}
        />
      ) : (
        <textarea
          ref={htmlAreaRef}
          value={value || ''}
          onChange={(e) => {
            lastEmitted.current = e.target.value;
            onChange(e.target.value);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          spellCheck={false}
          style={{
            display: 'block',
            width: '100%',
            minHeight: `${minHeight}px`,
            maxHeight: compact ? '320px' : '420px',
            overflowY: 'auto',
            padding: compact ? '10px 12px' : '14px 16px',
            fontSize: compact ? '0.72rem' : '0.82rem',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            lineHeight: 1.6,
            color: isDark ? '#e2e8f0' : '#334155',
            backgroundColor: isDark ? '#020617' : '#ffffff',
            border: 'none',
            outline: 'none',
            resize: 'vertical',
          }}
        />
      )}

      {/* Typography for the editable surface + rendered placeholder */}
      <style dangerouslySetInnerHTML={{ __html: `
        .rte-surface:empty::before {
          content: attr(data-placeholder);
          color: #94a3b8;
          pointer-events: none;
        }
        .rte-surface-dark:empty::before {
          color: #475569;
        }
        .rte-surface h2 { font-size: 1.35rem; font-weight: 700; margin: 0.8em 0 0.4em; color: #0f172a; }
        .rte-surface h3 { font-size: 1.1rem; font-weight: 700; margin: 0.7em 0 0.35em; color: #0f172a; }
        .rte-surface-dark h2, .rte-surface-dark h3 { color: #f8fafc; }
        .rte-surface p { margin: 0 0 0.7em; }
        .rte-surface strong, .rte-surface b { font-weight: 700; }
        .rte-surface em, .rte-surface i { font-style: italic; }
        .rte-surface u { text-decoration: underline; }
        .rte-surface ul, .rte-surface ol { margin: 0 0 0.7em 0; padding-left: 1.5em; }
        .rte-surface ul { list-style-type: disc; }
        .rte-surface ol { list-style-type: decimal; }
        .rte-surface li { margin-bottom: 0.3em; display: list-item; }
        .rte-surface blockquote {
          border-left: 3px solid #cbd5e1;
          margin: 0.6em 0;
          padding: 0.2em 0 0.2em 0.9em;
          color: #475569;
          font-style: italic;
        }
        .rte-surface-dark blockquote { border-left-color: #334155; color: #94a3b8; }
        .rte-surface a { color: #0f766e; text-decoration: underline; }
        .rte-surface-dark a { color: #34d399; text-decoration: underline; }
        .rte-surface img { max-width: 100%; height: auto; border-radius: 6px; }
      ` }} />
    </div>
  );
}
