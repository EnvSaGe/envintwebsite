'use client';

/**
 * ============================================================================
 * AI WRITING ASSISTANT (Visual Studio Inspector Widget)
 * ============================================================================
 *
 * Non-destructive AI rewrite & formatting assistant for Paragraph, Rich-Text,
 * and Heading nodes inside Visual Studio.
 *
 * - Calls `/api/ai/rewrite` (Hybrid OpenRouter Free Multi-Key → Prepaid Gemini).
 * - Always previews the result before modifying the canvas node.
 * - Supports Replace, Append Below (for paragraphs), and Discard.
 * - Auto-resets when the selected node changes so stale previews never bleed.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Check,
  X,
  Plus,
  List,
  ListOrdered,
  Wand2,
  Briefcase,
  Minimize2,
  BookmarkCheck,
  Send,
  AlertCircle,
} from 'lucide-react';

type RewriteAction =
  | 'polish'
  | 'executive'
  | 'bullets'
  | 'numbered'
  | 'shorten'
  | 'takeaways'
  | 'headline'
  | 'custom';

interface AiRewriteResult {
  html?: string;
  text?: string;
  meta: {
    provider: 'openrouter' | 'gemini';
    model: string;
    keySlot: number | null;
    fallbackUsed: boolean;
    latencyMs: number;
  };
}

interface AiWritingAssistantProps {
  nodeId: string;
  mode: 'paragraph' | 'heading';
  currentContent: string;
  onReplace: (nextValue: string) => void;
  onAppend?: (extraHtml: string) => void;
}

const PARAGRAPH_ACTIONS: Array<{ id: Exclude<RewriteAction, 'headline' | 'custom'>; label: string; icon: React.ReactNode }> = [
  { id: 'polish', label: 'Polish', icon: <Wand2 size={11} /> },
  { id: 'executive', label: 'Executive', icon: <Briefcase size={11} /> },
  { id: 'bullets', label: 'Bullets', icon: <List size={11} /> },
  { id: 'numbered', label: 'Numbered', icon: <ListOrdered size={11} /> },
  { id: 'shorten', label: 'Shorten', icon: <Minimize2 size={11} /> },
  { id: 'takeaways', label: 'Takeaways', icon: <BookmarkCheck size={11} /> },
];

export function AiWritingAssistant({
  nodeId,
  mode,
  currentContent,
  onReplace,
  onAppend,
}: AiWritingAssistantProps) {
  const [loadingAction, setLoadingAction] = useState<RewriteAction | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<AiRewriteResult | null>(null);

  // Clear preview/errors whenever the editor selects a different node
  useEffect(() => {
    setPreview(null);
    setError(null);
    setLoadingAction(null);
  }, [nodeId]);

  const plainContent = currentContent
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isEmpty = plainContent.length === 0;

  const runRewrite = async (action: RewriteAction) => {
    if (isEmpty) {
      setError('Write or paste some text in this block first.');
      return;
    }
    if (action === 'custom' && !customPrompt.trim()) {
      setError('Enter an instruction (e.g. "Bold the key terms").');
      return;
    }

    setLoadingAction(action);
    setError(null);
    try {
      const res = await fetch('/api/ai/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          mode,
          content: currentContent,
          customInstruction: action === 'custom' ? customPrompt.trim() : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setPreview(json as AiRewriteResult);
    } catch (err: any) {
      setError(err?.message || 'AI rewrite failed. Please try again.');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="mt-2.5 rounded-xl border border-emerald-500/25 bg-slate-900/70 p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={12} className="text-emerald-400" />
          <span className="text-[11px] font-semibold text-emerald-300">AI Writing Assistant</span>
        </div>
        {mode === 'paragraph' && (
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="text-[10px] font-medium text-slate-400 transition hover:text-emerald-300"
          >
            {showCustom ? 'Hide custom' : '+ Custom prompt'}
          </button>
        )}
      </div>

      {mode === 'heading' ? (
        <button
          type="button"
          disabled={Boolean(loadingAction) || isEmpty}
          onClick={() => runRewrite('headline')}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loadingAction ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          <span>{loadingAction ? 'Improving heading…' : 'Improve Heading with AI'}</span>
        </button>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {PARAGRAPH_ACTIONS.map((item) => {
              const busy = loadingAction === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={Boolean(loadingAction) || isEmpty}
                  onClick={() => runRewrite(item.id)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2 py-1.5 text-[10px] font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busy ? <Loader2 size={11} className="animate-spin text-emerald-400" /> : item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {showCustom && (
            <div className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runRewrite('custom');
                  }
                }}
                placeholder="e.g. Bold key ESG terms, rewrite for CFOs…"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={Boolean(loadingAction) || isEmpty || !customPrompt.trim()}
                onClick={() => runRewrite('custom')}
                title="Run custom instruction"
                className="flex items-center justify-center rounded-lg bg-emerald-500 px-2.5 py-1.5 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loadingAction === 'custom' ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              </button>
            </div>
          )}
        </>
      )}

      {error && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[10px] text-rose-300">
          <AlertCircle size={12} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {preview && (
        <div className="mt-2.5 rounded-lg border border-emerald-500/35 bg-slate-950/95 p-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold text-emerald-400">
              AI Preview ·{' '}
              {preview.meta.provider === 'openrouter'
                ? `OpenRouter Free${preview.meta.keySlot ? ` #${preview.meta.keySlot}` : ''}`
                : 'Gemini'}
            </span>
            <span className="text-[9px] text-slate-500">
              {(preview.meta.latencyMs / 1000).toFixed(1)}s
            </span>
          </div>

          {mode === 'heading' ? (
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-2 text-xs font-semibold text-slate-100">
              {preview.text}
            </div>
          ) : (
            <div
              className="ai-preview-html max-h-44 overflow-y-auto rounded-md border border-slate-800 bg-slate-900/70 p-2 text-[11px] leading-relaxed text-slate-100"
              dangerouslySetInnerHTML={{ __html: preview.html || '' }}
            />
          )}

          <div className="mt-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-slate-800"
            >
              <X size={10} /> Discard
            </button>
            {mode === 'paragraph' && onAppend && preview.html && (
              <button
                type="button"
                onClick={() => {
                  onAppend(preview.html!);
                  setPreview(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Plus size={10} /> Append
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onReplace(mode === 'heading' ? (preview.text || '') : (preview.html || ''));
                setPreview(null);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Check size={10} /> Replace
            </button>
          </div>

          <style dangerouslySetInnerHTML={{ __html: `
            .ai-preview-html p { margin: 0 0 0.5em; }
            .ai-preview-html p:last-child { margin-bottom: 0; }
            .ai-preview-html strong, .ai-preview-html b { font-weight: 700; color: #ffffff; }
            .ai-preview-html ul { list-style-type: disc; padding-left: 1.3em; margin: 0.35em 0; }
            .ai-preview-html ol { list-style-type: decimal; padding-left: 1.3em; margin: 0.35em 0; }
            .ai-preview-html li { margin-bottom: 0.25em; }
          ` }} />
        </div>
      )}
    </div>
  );
}
