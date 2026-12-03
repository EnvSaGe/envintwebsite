'use client';

/**
 * ============================================================================
 * INSIGHTS & ARTICLES MANAGEMENT (`/insights`)
 * ============================================================================
 * 
 * PURPOSE:
 * Content management dashboard for all published and draft articles across
 * the Enviki knowledge hub, Behind the Buzz, Glossary Zone, and How-to Articles.
 * 
 * CAPABILITIES:
 * 1. Inventory table: Title, slug, author, categories, publication date, status.
 * 2. Search & filter: Real-time filtering by keyword and category tag.
 * 3. Rich Text Editing: WYSIWYG editor for body content, cover image S3 URL,
 *    excerpt, and SEO metadata.
 * 4. Actions: Create article, Edit, Direct preview, and Delete with instant cache purge.
 * ============================================================================
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sidebar } from '../../components/Sidebar';
import { 
  BookOpen, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Eye, 
  Save, 
  X, 
  Check, 
  ExternalLink,
  Calendar,
  Sparkles,
  Copy
} from 'lucide-react';
import { fetchInsights, saveInsightAction, publishInsightAction, unpublishInsightAction, deleteInsightAction, duplicateInsightAction } from './actions';
import { RichTextEditor } from '../../components/RichTextEditor';
import { AiContentAssistPanel } from '../../components/AiContentAssistPanel';

const STANDARD_INSIGHT_CATEGORIES = [
  'Enviki',
  'Envision',
  'Behind the Buzz',
  'How to Articles',
  'Glossary Zone',
  'Featured',
];

export default function InsightsPage() {
  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingArticle, setEditingArticle] = useState<any | null>(null);
  const [customCategory, setCustomCategory] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [duplicatingSlug, setDuplicatingSlug] = useState<string | null>(null);
  const [aiSeoLoading, setAiSeoLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchInsights();
      setArticles(data);
    } catch (err: any) {
      setMessage(err.message || 'Failed to load articles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = articles.filter((a) => {
    const q = searchQuery.toLowerCase();
    return a.title?.toLowerCase().includes(q) || a.slug?.toLowerCase().includes(q);
  });

  const handleCreateNew = () => {
    setEditingArticle({
      id: Date.now(),
      title: '',
      slug: '',
      excerpt: '',
      contentHtml: '<p>Write your insight article content here...</p>',
      categories: ['Enviki'],
      tags: [],
      status: 'PUBLISHED',
      seoTitle: '',
      seoDescription: '',
      coverImageUrl: 'https://envintcms.s3.ap-south-1.amazonaws.com/images/about-hero.webp',
    });
  };

  const handleToggleStatus = async (slug: string, currentStatus: string) => {
    try {
      if (currentStatus === 'PUBLISHED') {
        if (!confirm(`Unpublish "/${slug}"? It will be hidden from the live site (kept as a draft).`)) return;
        await unpublishInsightAction(slug);
      } else {
        await publishInsightAction(slug);
      }
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error updating article status');
    }
  };

  const handleGenerateInsightSeo = async () => {
    if (!editingArticle) return;
    const plainBody = String(editingArticle.contentHtml || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!editingArticle.title?.trim() && !plainBody) {
      alert('Please enter an article title or body text first.');
      return;
    }
    setAiSeoLoading(true);
    try {
      const res = await fetch('/api/ai/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: `/${editingArticle.slug || ''}`,
          pageTitle: editingArticle.title || '',
          currentSeoTitle: editingArticle.seoTitle || '',
          currentSeoDescription: editingArticle.seoDescription || '',
          contentText: `${editingArticle.excerpt || ''}\n${plainBody}`.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setEditingArticle((prev: any) =>
        prev
          ? {
              ...prev,
              seoTitle: json.seo.seoTitle || prev.seoTitle,
              seoDescription: json.seo.seoDescription || prev.seoDescription,
              excerpt: prev.excerpt?.trim()
                ? prev.excerpt
                : json.seo.excerpt || json.seo.seoDescription,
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
    if (!editingArticle.title || !editingArticle.slug) {
      alert('Please provide at least a title and URL slug.');
      return;
    }
    setIsSaving(true);
    try {
      await saveInsightAction(editingArticle);
      setMessage('Article saved successfully!');
      setTimeout(() => setMessage(null), 3000);
      setEditingArticle(null);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving article');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (slug: string, title: string) => {
    if (!confirm(`Are you sure you want to delete article "${title}"?`)) return;
    try {
      await deleteInsightAction(slug);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Error deleting article');
    }
  };

  const handleDuplicate = async (slug: string) => {
    setDuplicatingSlug(slug);
    try {
      const res = await duplicateInsightAction(slug);
      if (!res.success) {
        alert(res.error || 'Error duplicating article');
        return;
      }
      setMessage(`Duplicated as draft "/${res.newSlug}"!`);
      setTimeout(() => setMessage(null), 4000);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Error duplicating article');
    } finally {
      setDuplicatingSlug(null);
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/insights" />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 36px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a', margin: 0 }}>
              Insights & Thought Leadership
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.95rem', marginTop: '6px' }}>
              Manage research articles, market commentaries, regulatory updates, and ESG insights.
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
            <span>Write New Article</span>
          </button>
        </div>

        {message && (
          <div style={{ backgroundColor: 'rgba(69, 182, 83, 0.12)', border: '1px solid rgba(69, 182, 83, 0.3)', color: '#45b653', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Check size={18} />
            <span>{message}</span>
          </div>
        )}

        {/* Search Bar */}
        <div style={{ marginBottom: '24px', position: 'relative', maxWidth: '400px' }}>
          <Search size={18} style={{ position: 'absolute', left: '14px', top: '12px', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Search articles by title or slug..."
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

        {/* Articles Table */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(280px, 2.8fr) minmax(180px, 1.3fr) minmax(135px, 0.9fr) auto',
            columnGap: '20px',
            padding: '14px 24px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: '#64748b',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            minWidth: '920px',
          }}>
            <div>Article Title & URL</div>
            <div>Categories</div>
            <div>Published</div>
            <div style={{ textAlign: 'right' }}>Actions</div>
          </div>

          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>Loading insights...</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>No articles match your search.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {filtered.map((item, index) => (
                <div
                  key={item.slug || index}
                  className="admin-table-row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(280px, 2.8fr) minmax(180px, 1.3fr) minmax(135px, 0.9fr) auto',
                    columnGap: '20px',
                    padding: '16px 24px',
                    alignItems: 'center',
                    borderBottom: index < filtered.length - 1 ? '1px solid #f1f5f9' : 'none',
                    minWidth: '920px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: '#0f172a' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                      <code>/{item.slug}</code>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {(item.categories || []).map((cat: string) => (
                      <span
                        key={cat}
                        style={{
                          fontSize: '0.75rem',
                          backgroundColor: '#f1f5f9',
                          color: '#475569',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontWeight: 500
                        }}
                      >
                        {cat}
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(item.slug, item.status || 'PUBLISHED')}
                      title={item.status === 'PUBLISHED' ? 'Click to unpublish (hide from live site)' : 'Click to publish live'}
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: item.status === 'PUBLISHED' ? '#45b653' : '#f59e0b',
                        backgroundColor: item.status === 'PUBLISHED' ? 'rgba(69, 182, 83, 0.12)' : '#fffbeb',
                        padding: '2px 8px',
                        borderRadius: '20px',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      ● {item.status || 'PUBLISHED'}
                    </button>
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      {item.publishedAt ? item.publishedAt.slice(0, 10) : 'Draft'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <a
                      href={`https://envintglobal.com/${item.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="View on Live Site"
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        color: '#64748b',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <Eye size={15} />
                    </a>

                    <Link
                      href={`/pages/editor?slug=/${item.slug}`}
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
                      onClick={() => setEditingArticle(item)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 13px',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                      title="Edit metadata & summary"
                    >
                      <Edit3 size={14} />
                      <span>Quick Meta</span>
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
                      style={{
                        padding: '6px 8px',
                        borderRadius: '6px',
                        color: '#ef4444',
                        backgroundColor: '#fef2f2',
                        fontSize: '0.82rem'
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Full-screen Editor Modal */}
        {editingArticle && (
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
              maxWidth: '900px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden'
            }}>
              {/* Modal Header */}
              <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BookOpen size={20} color="#3079bd" />
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                    {editingArticle.id ? 'Edit Article Metadata' : 'New Article'}
                  </h2>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {editingArticle.slug && (
                    <Link
                      href={`/pages/editor?slug=/${editingArticle.slug}`}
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
                  <button onClick={() => setEditingArticle(null)} style={{ color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto', padding: '24px', gap: '18px' }}>
                {editingArticle.slug && (
                  <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: '#166534' }}>
                        Prefer full visual drag-and-drop page editing?
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#15803d', marginTop: '2px' }}>
                        Design this article on the live interactive canvas with typography, images, and block controls.
                      </div>
                    </div>
                    <Link
                      href={`/pages/editor?slug=/${editingArticle.slug}`}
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
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Article Headline / Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingArticle.title || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', fontWeight: 600 }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      URL Slug * (e.g. climate-risk-guide)
                    </label>
                    <input
                      type="text"
                      required
                      value={editingArticle.slug || ''}
                      onChange={(e) => setEditingArticle({ ...editingArticle, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Cover Image URL / S3 Path
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {(editingArticle.coverImageUrl || editingArticle.coverImage?.url) ? (
                        <img
                          src={editingArticle.coverImageUrl || editingArticle.coverImage?.url}
                          alt="Cover"
                          style={{ width: '48px', height: '36px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                          onError={(e: any) => { e.target.style.display = 'none'; }}
                        />
                      ) : null}
                      <input
                        type="text"
                        value={editingArticle.coverImageUrl || editingArticle.coverImage?.url || ''}
                        onChange={(e) => setEditingArticle({ ...editingArticle, coverImageUrl: e.target.value, coverImage: { url: e.target.value } })}
                        style={{ flex: 1, padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                        placeholder="https://envintcms.s3.ap-south-1.amazonaws.com/images/..."
                      />
                    </div>
                  </div>
                </div>

                {/* Categories & Hub Placement */}
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, color: '#0f172a' }}>
                        Categories &amp; Hub Placement *
                      </label>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        Select where this article appears on envintglobal.com (e.g. Enviki, Envision, Behind the Buzz, How to Articles).
                      </span>
                    </div>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#004E35', backgroundColor: '#e6f4ea', padding: '2px 8px', borderRadius: '9999px' }}>
                      {(editingArticle.categories || []).length} selected
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                    {STANDARD_INSIGHT_CATEGORIES.map((cat) => {
                      const isSelected = (editingArticle.categories || []).includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            const current = editingArticle.categories || [];
                            const next = isSelected
                              ? current.filter((c: string) => c !== cat)
                              : [...current, cat];
                            setEditingArticle({ ...editingArticle, categories: next });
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
                          }}
                        >
                          <span style={{ fontWeight: 700 }}>{isSelected ? '✓' : '+'}</span>
                          <span>{cat}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Add custom category..."
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (customCategory.trim()) {
                            const trimmed = customCategory.trim();
                            const current = editingArticle.categories || [];
                            if (!current.includes(trimmed)) {
                              setEditingArticle({ ...editingArticle, categories: [...current, trimmed] });
                            }
                            setCustomCategory('');
                          }
                        }
                      }}
                      style={{ flex: 1, padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customCategory.trim()) {
                          const trimmed = customCategory.trim();
                          const current = editingArticle.categories || [];
                          if (!current.includes(trimmed)) {
                            setEditingArticle({ ...editingArticle, categories: [...current, trimmed] });
                          }
                          setCustomCategory('');
                        }
                      }}
                      style={{ padding: '6px 14px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {/* Keyword & Sector Tags */}
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                        ESG &amp; Sector Tags
                      </label>
                      <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                        Topic tags used for search, related articles, and taxonomy archives (e.g. BRSR Core, Scope 3, Net Zero).
                      </span>
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#1d4ed8', backgroundColor: '#eff6ff', padding: '2px 8px', borderRadius: '9999px' }}>
                      {(editingArticle.tags || []).length} tags
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', minHeight: '30px', marginBottom: '8px' }}>
                    {(editingArticle.tags || []).length === 0 ? (
                      <span style={{ fontSize: '0.76rem', color: '#94a3b8', fontStyle: 'italic', alignSelf: 'center' }}>
                        No tags yet — type a tag below or use AI Auto-Tagging.
                      </span>
                    ) : (
                      (editingArticle.tags || []).map((tag: string) => (
                        <span
                          key={tag}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            color: '#1e40af',
                            padding: '3px 9px',
                            borderRadius: '9999px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                          }}
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = (editingArticle.tags || []).filter((t: string) => t !== tag);
                              setEditingArticle({ ...editingArticle, tags: next });
                            }}
                            style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: 0, fontSize: '13px', lineHeight: 1 }}
                            title={`Remove ${tag}`}
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Add tag (e.g. BRSR Core, Decarbonization)..."
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = customTag.trim();
                          if (trimmed) {
                            const current: string[] = editingArticle.tags || [];
                            if (!current.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
                              setEditingArticle({ ...editingArticle, tags: [...current, trimmed] });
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
                        const trimmed = customTag.trim();
                        if (trimmed) {
                          const current: string[] = editingArticle.tags || [];
                          if (!current.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
                            setEditingArticle({ ...editingArticle, tags: [...current, trimmed] });
                          }
                          setCustomTag('');
                        }
                      }}
                      style={{ padding: '6px 14px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      + Add Tag
                    </button>
                  </div>
                </div>

                {/* AI Auto-Tagging & Internal Link Suggester */}
                <AiContentAssistPanel
                  itemKey={String(editingArticle.id || editingArticle.slug || 'new-insight')}
                  contentType="insight"
                  slug={editingArticle.slug || ''}
                  title={editingArticle.title || ''}
                  summary={editingArticle.excerpt || ''}
                  contentHtml={editingArticle.contentHtml || ''}
                  currentCategories={editingArticle.categories || []}
                  currentTags={editingArticle.tags || []}
                  onApplyCategories={(catsToAdd) => {
                    setEditingArticle((prev: any) => {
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
                  onApplyTags={(tagsToAdd) => {
                    setEditingArticle((prev: any) => {
                      if (!prev) return prev;
                      const current: string[] = prev.tags || [];
                      const lower = new Set(current.map((t) => t.toLowerCase()));
                      const merged = [...current];
                      for (const t of tagsToAdd) {
                        if (!lower.has(t.toLowerCase())) {
                          lower.add(t.toLowerCase());
                          merged.push(t);
                        }
                      }
                      return { ...prev, tags: merged };
                    });
                  }}
                  onInsertLinkHtml={(htmlSnippet) => {
                    setEditingArticle((prev: any) =>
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
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Published articles appear immediately on the public site.</div>
                  </div>
                  <select
                    value={editingArticle.status || 'PUBLISHED'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, status: e.target.value as 'PUBLISHED' | 'DRAFT' })}
                    style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem', fontWeight: 600, backgroundColor: '#ffffff', color: '#0f172a' }}
                  >
                    <option value="PUBLISHED">Published (Live)</option>
                    <option value="DRAFT">Draft (Hidden)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Excerpt Summary (1-2 sentences for search cards)
                  </label>
                  <textarea
                    rows={2}
                    value={editingArticle.excerpt || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, excerpt: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Full Article Content (Rich Format)
                  </label>
                  <RichTextEditor
                    value={editingArticle.contentHtml || ''}
                    onChange={(html) => setEditingArticle({ ...editingArticle, contentHtml: html })}
                    minHeight={340}
                    placeholder="Write the full article…"
                  />
                </div>

                {/* SEO Accordion */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', backgroundColor: '#f8fafc' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                      <Sparkles size={16} color="#3079bd" />
                      <span>SEO Meta Settings</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateInsightSeo}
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
                        value={editingArticle.seoTitle || ''}
                        onChange={(e) => setEditingArticle({ ...editingArticle, seoTitle: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        SEO Meta Description
                      </label>
                      <input
                        type="text"
                        value={editingArticle.seoDescription || ''}
                        onChange={(e) => setEditingArticle({ ...editingArticle, seoDescription: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setEditingArticle(null)}
                    style={{ padding: '10px 18px', borderRadius: '6px', border: '1px solid #cbd5e1', color: '#64748b', fontSize: '0.88rem', fontWeight: 600 }}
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
                      padding: '10px 22px',
                      backgroundColor: '#3079bd',
                      color: '#ffffff',
                      borderRadius: '6px',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: 'none',
                      boxShadow: '0 2px 8px rgba(48, 121, 189, 0.25)'
                    }}
                  >
                    <Save size={16} />
                    <span>
                      {isSaving
                        ? 'Saving Article...'
                        : (editingArticle.status || 'PUBLISHED') === 'PUBLISHED'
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
