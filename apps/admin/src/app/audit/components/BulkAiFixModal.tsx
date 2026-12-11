'use client';

import React, { useState } from 'react';
import { X, Sparkles, Check, Loader2, AlertCircle } from 'lucide-react';
import { applyBulkSeoFixes } from '../actions';
import type { AuditedContentItem } from '@/lib/audit/types';

interface BulkFixDraft {
  item: AuditedContentItem;
  approved: boolean;
  status: 'pending' | 'generating' | 'ready' | 'error';
  seoTitle: string;
  seoDescription: string;
  error?: string;
}

interface BulkAiFixModalProps {
  items: AuditedContentItem[];
  onClose: () => void;
  onApplied: (count: number) => void;
}

export function BulkAiFixModal({ items, onClose, onApplied }: BulkAiFixModalProps) {
  const [drafts, setDrafts] = useState<BulkFixDraft[]>(() =>
    items.slice(0, 20).map((item) => ({
      item,
      approved: true,
      status: 'pending',
      seoTitle: item.seoTitle || '',
      seoDescription: item.seoDescription || '',
    })),
  );
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const handleGenerateAll = async () => {
    setGenerating(true);
    setGlobalError(null);
    setProgress(0);

    for (let i = 0; i < drafts.length; i++) {
      const target = drafts[i].item;
      setDrafts((prev) => prev.map((d, idx) => (idx === i ? { ...d, status: 'generating', error: undefined } : d)));
      try {
        const res = await fetch('/api/ai/seo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: target.path,
            pageTitle: target.title,
            currentSeoTitle: target.seoTitle,
            currentSeoDescription: target.seoDescription,
            contentText: target.contentExcerpt,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'AI error');
        setDrafts((prev) =>
          prev.map((d, idx) =>
            idx === i
              ? {
                  ...d,
                  status: 'ready',
                  seoTitle: data.seoTitle || d.seoTitle,
                  seoDescription: data.seoDescription || d.seoDescription,
                }
              : d,
          ),
        );
      } catch (err: any) {
        setDrafts((prev) =>
          prev.map((d, idx) =>
            idx === i ? { ...d, status: 'error', approved: false, error: err?.message || 'Failed' } : d,
          ),
        );
      }
      setProgress(Math.round(((i + 1) / drafts.length) * 100));
    }

    setGenerating(false);
  };

  const approvedReady = drafts.filter((d) => d.approved && d.status === 'ready');

  const handleApplyApproved = async () => {
    if (approvedReady.length === 0) return;
    setApplying(true);
    setGlobalError(null);
    const res = await applyBulkSeoFixes(
      approvedReady.map((d) => ({
        contentType: d.item.contentType,
        rawId: d.item.rawId,
        path: d.item.path,
        slug: d.item.slug,
        seoTitle: d.seoTitle,
        seoDescription: d.seoDescription,
      })),
    );
    setApplying(false);
    if (!res.success) {
      setGlobalError(res.error || 'Failed to apply batch fixes.');
      return;
    }
    onApplied(res.appliedCount);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 190,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(980px, 100%)',
          maxHeight: '88vh',
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(15, 23, 42, 0.28)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} color="#004E35" />
              <span>Bulk AI SEO Metadata Fixer ({drafts.length} items)</span>
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Generate verified titles &amp; descriptions in batch, review every diff below, then apply approved rows with a single revalidation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ width: '34px', height: '34px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Progress / Control Bar */}
        <div style={{ padding: '12px 22px', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px' }}>
            {generating ? (
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#004E35', marginBottom: '4px' }}>
                  Generating verified SEO copy… {progress}%
                </div>
                <div style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                  <div style={{ width: `${progress}%`, height: '100%', backgroundColor: '#004E35', transition: 'width 0.25s ease' }} />
                </div>
              </div>
            ) : (
              <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                {approvedReady.length > 0
                  ? `${approvedReady.length} fix(es) generated and approved for batch save.`
                  : 'Click "Generate All Drafts" to run AI SEO generation across selected pages.'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={generating || applying}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#2F7ABE',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: generating ? 'wait' : 'pointer',
            }}
          >
            {generating ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} />}
            <span>{generating ? 'Generating…' : 'Generate All Drafts'}</span>
          </button>
        </div>

        {globalError && (
          <div style={{ margin: '12px 22px 0', padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.82rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <AlertCircle size={15} />
            <span>{globalError}</span>
          </div>
        )}

        {/* Review Table */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {drafts.map((d, idx) => (
            <div
              key={d.item.id}
              style={{
                border: d.status === 'ready' ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                backgroundColor: d.status === 'ready' ? '#f0fdf430' : '#ffffff',
                borderRadius: '10px',
                padding: '12px 14px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>
                  <input
                    type="checkbox"
                    checked={d.approved}
                    disabled={d.status !== 'ready'}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, approved: e.target.checked } : row)),
                      )
                    }
                    style={{ accentColor: '#004E35' }}
                  />
                  <span>{d.item.title}</span>
                  <code style={{ fontWeight: 400, fontSize: '0.74rem', color: '#64748b' }}>{d.item.path}</code>
                </label>

                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor:
                      d.status === 'ready'
                        ? '#dcfce7'
                        : d.status === 'error'
                          ? '#fee2e2'
                          : d.status === 'generating'
                            ? '#dbeafe'
                            : '#f1f5f9',
                    color:
                      d.status === 'ready'
                        ? '#166534'
                        : d.status === 'error'
                          ? '#991b1b'
                          : d.status === 'generating'
                            ? '#1d4ed8'
                            : '#64748b',
                  }}
                >
                  {d.status === 'ready'
                    ? 'Ready'
                    : d.status === 'generating'
                      ? 'Generating…'
                      : d.status === 'error'
                        ? d.error || 'Error'
                        : 'Pending'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: '3px' }}>
                    SEO Title ({d.seoTitle.length}/60)
                  </div>
                  <input
                    type="text"
                    value={d.seoTitle}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, seoTitle: e.target.value } : row)),
                      )
                    }
                    style={{ width: '100%', padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: '3px' }}>
                    Meta Description ({d.seoDescription.length}/160)
                  </div>
                  <input
                    type="text"
                    value={d.seoDescription}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, seoDescription: e.target.value } : row)),
                      )
                    }
                    style={{ width: '100%', padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding: '14px 22px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleApplyApproved}
            disabled={approvedReady.length === 0 || applying || generating}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 18px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#004E35',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: approvedReady.length === 0 || applying ? 'not-allowed' : 'pointer',
              opacity: approvedReady.length === 0 ? 0.5 : 1,
            }}
          >
            {applying ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={15} />}
            <span>{applying ? 'Applying Batch…' : `Apply ${approvedReady.length} Approved Fixes`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
