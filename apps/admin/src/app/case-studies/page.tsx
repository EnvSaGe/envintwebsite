'use client';

/**
 * ============================================================================
 * CASE STUDIES MANAGEMENT DASHBOARD (`/case-studies`)
 * ============================================================================
 * 
 * PURPOSE:
 * Content management dashboard for all client impact case studies displayed
 * on the public `/impact` hub page.
 * 
 * FEATURES:
 * - Filterable table of case studies (Sustainability Integration, Responsible Investment,
 *   Climate Action, Manufacturing, BFSI, Real Estate, etc.).
 * - Modal editor: Title, client type, sector, theme, challenges, solutions, results HTML,
 *   and cover image.
 * - Actions: Create, Edit, Quick preview, Delete with automated cache purge.
 * ============================================================================
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sidebar } from '../../components/Sidebar';
import { 
  Briefcase, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Eye, 
  Save, 
  X, 
  Check, 
  ExternalLink,
  Sparkles,
  Copy
} from 'lucide-react';
import { fetchImpacts, saveImpactAction, publishImpactAction, unpublishImpactAction, deleteImpactAction, duplicateImpactAction } from './actions';
import { RichTextEditor } from '../../components/RichTextEditor';
import { AiContentAssistPanel } from '../../components/AiContentAssistPanel';

const STANDARD_CATEGORIES = [
  'Sustainability Integration',
  'Responsible Investment',
  'Climate Action',
  'Infrastructure & Real Estate',
  'Manufacturing',
  'Energy',
  'Agriculture',
  'BFSI',
  'Mining',
  'Healthcare',
  'Technology',
  'Supply Chain',
  'DEI',
  'BHR',
];

export default function CaseStudiesPage() {
  const [impacts, setImpacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingImpact, setEditingImpact] = useState<any | null>(null);
  const [customTag, setCustomTag] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [duplicatingSlug, setDuplicatingSlug] = useState<string | null>(null);
  const [aiSeoLoading, setAiSeoLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchImpacts();
      setImpacts(data);
    } catch (err: any) {
      setMessage(err.message || 'Failed to load case studies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = impacts.filter((item) => {
    const q = searchQuery.toLowerCase();
    return item.title?.toLowerCase().includes(q) || item.slug?.toLowerCase().includes(q) || item.summary?.toLowerCase().includes(q);
  });

  const handleCreateNew = () => {
    setEditingImpact({
      id: String(Date.now()),
      title: '',
      slug: '',
      summary: '',
      status: 'PUBLISHED',
      coverImageUrl: 'https://envintcms.s3.ap-south-1.amazonaws.com/images/about-hero.webp',
      categories: ['Climate Action'],
      contentHtml: '<p>Case study problem, solution, and measurable business impact...</p>',
    });
  };

  const handleToggleStatus = async (slug: string, currentStatus: string) => {
    try {
      const res = currentStatus === 'PUBLISHED'
        ? (confirm(`Unpublish "/impact/${slug}"? It will be hidden from the live site (kept as a draft).`)
            ? await unpublishImpactAction(slug)
            : null)
        : await publishImpactAction(slug);
      if (!res) return;
      if (!res.success) {
        alert(res.error || 'Error updating status');
        return;
      }
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error updating status');
    }
  };

  const handleGenerateImpactSeo = async () => {
    if (!editingImpact) return;
    const plainBody = String(editingImpact.contentHtml || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!editingImpact.title?.trim() && !plainBody) {
      alert('Please enter a case study title or body text first.');
      return;
    }
    setAiSeoLoading(true);
    try {
      const res = await fetch('/api/ai/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: `/impact/${editingImpact.slug || ''}`,
          pageTitle: editingImpact.title || '',
          currentSeoTitle: editingImpact.seoTitle || '',
          currentSeoDescription: editingImpact.seoDescription || '',
          contentText: `${editingImpact.summary || ''}\n${plainBody}`.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setEditingImpact((prev: any) =>
        prev
          ? {
              ...prev,
              seoTitle: json.seo.seoTitle || prev.seoTitle,
              seoDescription: json.seo.seoDescription || prev.seoDescription,
              summary: prev.summary?.trim() ? prev.summary : json.seo.excerpt || json.seo.seoDescription,
            }
          : prev
      );
    } catch (err: any) {
      alert(err?.message || 'Failed to generate SEO metadata with AI.');
    } finally {
      setAiSeoLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingImpact.title?.trim() || !editingImpact.slug?.trim()) {
      alert('Please provide title and slug.');
      return;
    }
    setIsSaving(true);
    try {
      const res = await saveImpactAction(editingImpact);
      if (res && !res.success) {
        alert(res.error || 'Error saving case study');
        setIsSaving(false);
        return;
      }
      setMessage('Case study saved successfully!');
      setTimeout(() => setMessage(null), 3000);
      setEditingImpact(null);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving case study');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (slug: string, title: string) => {
    if (!confirm(`Are you sure you want to delete "${title}"?`)) return;
    try {
      const res = await deleteImpactAction(slug);
      if (res && !res.success) {
        alert(res.error || 'Error deleting case study');
        return;
      }
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error deleting case study');
    }
  };

  const handleDuplicate = async (slug: string) => {
    setDuplicatingSlug(slug);
    try {
      const res = await duplicateImpactAction(slug);
      if (!res.success) {
        alert(res.error || 'Error duplicating case study');
        return;
      }
      setMessage(`Duplicated as draft "/impact/${res.newSlug}"!`);
      setTimeout(() => setMessage(null), 4000);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Error duplicating case study');
    } finally {
      setDuplicatingSlug(null);
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/case-studies" />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 36px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a', margin: 0 }}>
              Client Impact Case Studies
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.95rem', marginTop: '6px' }}>
              Showcase measurable ESG, decarbonization, and sustainability outcomes for corporate clients.
            </p>
          </div>

          <button
            onClick={handleCreateNew}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              backgroundColor: '#3079bd',
              color: '#ffffff',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '0.9rem',
              boxShadow: '0 2px 8px rgba(48, 121, 189, 0.25)',
              cursor: 'pointer',
              border: 'none',
            }}
          >
            <Plus size={18} />
            <span>Add Case Study</span>
          </button>
        </div>

        {message && (
          <div style={{ backgroundColor: 'rgba(69, 182, 83, 0.12)', border: '1px solid rgba(69, 182, 83, 0.3)', color: '#45b653', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Check size={18} />
            <span>{message}</span>
          </div>
        )}

        {/* Search */}
        <div style={{ marginBottom: '24px', position: 'relative', maxWidth: '400px' }}>
          <Search size={18} style={{ position: 'absolute', left: '14px', top: '12px', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Search by title, client, or slug..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 14px 10px 40px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.9rem',
              backgroundColor: '#ffffff'
            }}
          />
        </div>

        {/* List */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(260px, 2.4fr) minmax(240px, 2fr) minmax(160px, 1.2fr) auto',
            columnGap: '20px',
            padding: '14px 24px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: '#64748b',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            minWidth: '940px',
          }}>
            <div>Title & Route</div>
            <div>Client / Summary</div>
            <div>Categories</div>
            <div style={{ textAlign: 'right' }}>Actions</div>
          </div>

          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>Loading case studies...</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>No case studies found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {filtered.map((item, index) => (
                <div
                  key={item.slug || index}
                  className="admin-table-row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(260px, 2.4fr) minmax(240px, 2fr) minmax(160px, 1.2fr) auto',
                    columnGap: '20px',
                    padding: '16px 24px',
                    alignItems: 'center',
                    borderBottom: index < filtered.length - 1 ? '1px solid #f1f5f9' : 'none',
                    minWidth: '940px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {item.coverImageUrl ? (
                      <img
                        src={item.coverImageUrl}
                        alt={item.title}
                        style={{ width: '44px', height: '32px', borderRadius: '4px', objectFit: 'cover', border: '1px solid #e2e8f0', flexShrink: 0 }}
                        onError={(e: any) => { e.target.style.display = 'none'; }}
                      />
                    ) : null}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.95rem', color: '#0f172a' }}>
                          {item.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item.slug, item.status || 'PUBLISHED')}
                          title={item.status === 'PUBLISHED' ? 'Click to unpublish (hide from live site)' : 'Click to publish live'}
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            color: item.status === 'PUBLISHED' ? '#45b653' : '#f59e0b',
                            backgroundColor: item.status === 'PUBLISHED' ? 'rgba(69, 182, 83, 0.12)' : '#fffbeb',
                            padding: '2px 7px',
                            borderRadius: '20px',
                            border: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          ● {item.status || 'PUBLISHED'}
                        </button>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                        <code>/impact/{item.slug}</code>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.85rem', color: '#475569', paddingRight: '16px' }}>
                    {item.summary || 'Client outcome'}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {(item.categories || []).slice(0, 2).map((cat: string) => (
                      <span key={cat} style={{ fontSize: '0.75rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 8px', borderRadius: '4px' }}>
                        {cat}
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <a
                      href={`https://envintglobal.com/impact/${item.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="View Live Page"
                      style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #e2e8f0', color: '#64748b' }}
                    >
                      <Eye size={15} />
                    </a>

                    <Link
                      href={`/pages/editor?slug=/impact/${item.slug}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 13px',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        textDecoration: 'none',
                        whiteSpace: 'nowrap',
                        boxShadow: '0 1px 3px rgba(0,78,53,0.25)'
                      }}
                      title="Open in Cutting-Edge Visual Studio Canvas Editor"
                    >
                      <Sparkles size={14} color="#34d399" />
                      <span>Visual Studio</span>
                    </Link>

                    <button
                      onClick={() => setEditingImpact(item)}
                      style={{ padding: '7px 13px', backgroundColor: '#0f172a', color: '#ffffff', borderRadius: '6px', fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}
                    >
                      Quick Meta
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(item.slug)}
                      disabled={duplicatingSlug === item.slug}
                      title="Duplicate as Draft (clones metadata & Visual Studio layout)"
                      style={{
                        padding: '6px 9px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#334155',
                        display: 'flex',
                        alignItems: 'center',
                        cursor: duplicatingSlug === item.slug ? 'wait' : 'pointer',
                        opacity: duplicatingSlug === item.slug ? 0.6 : 1,
                      }}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(item.slug, item.title)}
                      style={{ padding: '6px 8px', borderRadius: '6px', color: '#ef4444', backgroundColor: '#fef2f2' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal */}
        {editingImpact && (
          <div style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            backdropFilter: 'blur(4px)',
            padding: '24px'
          }}>
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '800px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden'
            }}>
              <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  {editingImpact.id ? 'Edit Case Study Metadata' : 'New Case Study'}
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {editingImpact.slug && (
                    <Link
                      href={`/pages/editor?slug=/impact/${editingImpact.slug}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 14px',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        textDecoration: 'none',
                        boxShadow: '0 2px 6px rgba(0,78,53,0.2)',
                      }}
                    >
                      <Sparkles size={14} color="#34d399" />
                      <span>Visual Studio Editor</span>
                    </Link>
                  )}
                  <button onClick={() => setEditingImpact(null)} style={{ color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>
                    <X size={20} />
                  </button>
                </div>
              </div>

              <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto', padding: '24px', gap: '16px' }}>
                {editingImpact.slug && (
                  <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: '#166534' }}>
                        Prefer full visual drag-and-drop page editing?
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#15803d', marginTop: '2px' }}>
                        Design this case study on the live interactive canvas with typography, images, and block controls.
                      </div>
                    </div>
                    <Link
                      href={`/pages/editor?slug=/impact/${editingImpact.slug}`}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        textDecoration: 'none',
                        whiteSpace: 'nowrap',
                        marginLeft: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Sparkles size={13} color="#34d399" />
                      <span>Launch Studio</span>
                    </Link>
                  </div>
                )}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingImpact.title || ''}
                    onChange={(e) => setEditingImpact({ ...editingImpact, title: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.92rem' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Slug * (e.g. decarbonisation-indian-corporates)
                    </label>
                    <input
                      type="text"
                      required
                      value={editingImpact.slug || ''}
                      onChange={(e) => setEditingImpact({ ...editingImpact, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Client Type / Industry Summary
                    </label>
                    <input
                      type="text"
                      value={editingImpact.summary || ''}
                      onChange={(e) => setEditingImpact({ ...editingImpact, summary: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Cover Image URL / S3 Path
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {editingImpact.coverImageUrl ? (
                      <img
                        src={editingImpact.coverImageUrl}
                        alt="Preview"
                        style={{ width: '48px', height: '36px', borderRadius: '4px', objectFit: 'cover', border: '1px solid #cbd5e1' }}
                        onError={(e: any) => { e.target.style.display = 'none'; }}
                      />
                    ) : null}
                    <input
                      type="text"
                      value={editingImpact.coverImageUrl || ''}
                      onChange={(e) => setEditingImpact({ ...editingImpact, coverImageUrl: e.target.value })}
                      style={{ flex: 1, padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                      placeholder="https://envintcms.s3.ap-south-1.amazonaws.com/images/..."
                    />
                  </div>
                </div>

                {/* Categories & Sector Selection Field */}
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, color: '#0f172a' }}>
                        Categories & Sectors *
                      </label>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        Select sectors to automatically show this case study in the /impact filter tabs (e.g., Energy, Climate Action, BFSI).
                      </span>
                    </div>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#004E35', backgroundColor: '#e6f4ea', padding: '2px 8px', borderRadius: '9999px' }}>
                      {(editingImpact.categories || []).length} selected
                    </span>
                  </div>

                  {/* Active Selected Badges */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', minHeight: '34px', padding: '8px 10px', backgroundColor: '#ffffff', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '10px' }}>
                    {(editingImpact.categories || []).length === 0 ? (
                      <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic', alignSelf: 'center' }}>
                        No categories selected. Click the sector pills below or type custom tags.
                      </span>
                    ) : (
                      (editingImpact.categories || []).map((cat: string) => (
                        <span
                          key={cat}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#004E35',
                            color: '#ffffff',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                          }}
                        >
                          <span>{cat}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = (editingImpact.categories || []).filter((c: string) => c !== cat);
                              setEditingImpact({ ...editingImpact, categories: next });
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#a7f3d0',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'flex',
                              alignItems: 'center',
                              fontSize: '14px',
                              lineHeight: 1,
                            }}
                            title={`Remove ${cat}`}
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  {/* Sector Quick-Pick Buttons */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                    {STANDARD_CATEGORIES.map((cat) => {
                      const isSelected = (editingImpact.categories || []).includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            const current = editingImpact.categories || [];
                            const next = isSelected
                              ? current.filter((c: string) => c !== cat)
                              : [...current, cat];
                            setEditingImpact({ ...editingImpact, categories: next });
                          }}
                          style={{
                            padding: '4px 11px',
                            borderRadius: '9999px',
                            fontSize: '0.76rem',
                            fontWeight: isSelected ? 600 : 500,
                            cursor: 'pointer',
                            border: isSelected ? '1.5px solid #004E35' : '1px solid #cbd5e1',
                            backgroundColor: isSelected ? '#e6f4ea' : '#ffffff',
                            color: isSelected ? '#004E35' : '#475569',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span style={{ fontWeight: 700 }}>{isSelected ? '✓' : '+'}</span>
                          <span>{cat}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Tag write-in */}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Add custom sector or category (e.g. Decarbonization)..."
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (customTag.trim()) {
                            const trimmed = customTag.trim();
                            const current = editingImpact.categories || [];
                            if (!current.includes(trimmed)) {
                              setEditingImpact({ ...editingImpact, categories: [...current, trimmed] });
                            }
                            setCustomTag('');
                          }
                        }
                      }}
                      style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customTag.trim()) {
                          const trimmed = customTag.trim();
                          const current = editingImpact.categories || [];
                          if (!current.includes(trimmed)) {
                            setEditingImpact({ ...editingImpact, categories: [...current, trimmed] });
                          }
                          setCustomTag('');
                        }
                      }}
                      style={{
                        padding: '6px 14px',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      + Add Tag
                    </button>
                  </div>
                </div>

                {/* AI Auto-Tagging & Internal Link Suggester */}
                <AiContentAssistPanel
                  itemKey={String(editingImpact.id || editingImpact.slug || 'new-impact')}
                  contentType="case-study"
                  slug={editingImpact.slug || ''}
                  title={editingImpact.title || ''}
                  summary={editingImpact.summary || ''}
                  contentHtml={editingImpact.contentHtml || ''}
                  currentCategories={editingImpact.categories || []}
                  onApplyCategories={(catsToAdd) => {
                    setEditingImpact((prev: any) => {
                      if (!prev) return prev;
                      const current: string[] = prev.categories || [];
                      const lower = new Set(current.map((c) => c.toLowerCase()));
                      const merged = [...current];
                      for (const c of catsToAdd) {
                        if (!lower.has(c.toLowerCase())) {
                          lower.add(c.toLowerCase());
                          merged.push(c);
                        }
                      }
                      return { ...prev, categories: merged };
                    });
                  }}
                  onInsertLinkHtml={(htmlSnippet) => {
                    setEditingImpact((prev: any) =>
                      prev
                        ? { ...prev, contentHtml: `${prev.contentHtml || ''}\n${htmlSnippet}` }
                        : prev
                    );
                  }}
                />

                {/* Publish Status */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>Publication Status</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Published case studies appear immediately on envintglobal.com/impact.</div>
                  </div>
                  <select
                    value={editingImpact.status || 'PUBLISHED'}
                    onChange={(e) => setEditingImpact({ ...editingImpact, status: e.target.value as 'PUBLISHED' | 'DRAFT' })}
                    style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem', fontWeight: 600, backgroundColor: '#ffffff', color: '#0f172a' }}
                  >
                    <option value="PUBLISHED">Published (Live)</option>
                    <option value="DRAFT">Draft (Hidden)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Full Story & Outcomes
                  </label>
                  <RichTextEditor
                    value={editingImpact.contentHtml || ''}
                    onChange={(html) => setEditingImpact({ ...editingImpact, contentHtml: html })}
                    minHeight={300}
                    placeholder="Write the full story and outcomes…"
                  />
                </div>

                {/* SEO Meta Settings */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', backgroundColor: '#f8fafc' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                      <Sparkles size={16} color="#3079bd" />
                      <span>SEO Meta Settings</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateImpactSeo}
                      disabled={aiSeoLoading}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 11px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: aiSeoLoading ? 'wait' : 'pointer',
                        opacity: aiSeoLoading ? 0.7 : 1,
                      }}
                    >
                      <Sparkles size={12} color="#34d399" />
                      <span>{aiSeoLoading ? 'Generating…' : 'Generate with AI'}</span>
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        SEO Meta Title
                      </label>
                      <input
                        type="text"
                        value={editingImpact.seoTitle || ''}
                        onChange={(e) => setEditingImpact({ ...editingImpact, seoTitle: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        SEO Meta Description
                      </label>
                      <input
                        type="text"
                        value={editingImpact.seoDescription || ''}
                        onChange={(e) => setEditingImpact({ ...editingImpact, seoDescription: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setEditingImpact(null)}
                    style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 20px',
                      backgroundColor: '#3079bd',
                      color: '#ffffff',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: 'none',
                      boxShadow: '0 2px 8px rgba(48, 121, 189, 0.25)',
                    }}
                  >
                    <Save size={16} />
                    <span>
                      {isSaving
                        ? 'Saving...'
                        : (editingImpact.status || 'PUBLISHED') === 'PUBLISHED'
                          ? 'Save & Publish'
                          : 'Save Draft'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
