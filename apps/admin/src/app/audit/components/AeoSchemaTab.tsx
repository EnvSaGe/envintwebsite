'use client';

import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Save,
  Code2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Copy,
  Building2,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AeoFaqItem, OrganizationSchemaConfig } from '@envint/shared';
import type { AuditedContentItem } from '@/lib/audit/types';
import { saveItemAeoAndSchema, saveOrganizationSchemaConfig } from '../aeo-geo-actions';
import { TabGuideCard } from './TabGuideCard';

interface AeoSchemaTabProps {
  items: AuditedContentItem[];
  orgSchema: OrganizationSchemaConfig;
  onRefreshAudit: (toastMsg: string) => void;
  onOrgSaved: (next: OrganizationSchemaConfig) => void;
}

export function AeoSchemaTab({ items, orgSchema, onRefreshAudit, onOrgSaved }: AeoSchemaTabProps) {
  const editableItems = useMemo(
    () => items.filter((i) => i.contentType === 'page' || i.contentType === 'insight' || i.contentType === 'case-study'),
    [items],
  );
  const [selectedId, setSelectedId] = useState<string>(() => editableItems[0]?.id || '');
  const selectedItem = editableItems.find((i) => i.id === selectedId) || editableItems[0] || null;

  const [aeoSummary, setAeoSummary] = useState(selectedItem?.aeoSummary || '');
  const [faqs, setFaqs] = useState<AeoFaqItem[]>(selectedItem?.aeoFaqs || []);
  const [schemaType, setSchemaType] = useState(selectedItem?.schemaOverrides?.schemaType || '');
  const [aboutText, setAboutText] = useState((selectedItem?.schemaOverrides?.about || []).join(', '));
  const [mentionsText, setMentionsText] = useState((selectedItem?.schemaOverrides?.mentions || []).join(', '));
  const [sameAsText, setSameAsText] = useState((selectedItem?.schemaOverrides?.sameAs || []).join(', '));
  const [search, setSearch] = useState('');

  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [jsonLdExpanded, setJsonLdExpanded] = useState(false);

  // Global Organization Schema panel
  const [orgOpen, setOrgOpen] = useState(false);
  const [orgDraft, setOrgDraft] = useState<OrganizationSchemaConfig>(orgSchema);
  const [orgSaving, setOrgSaving] = useState(false);

  const selectItem = (item: AuditedContentItem) => {
    setSelectedId(item.id);
    setAeoSummary(item.aeoSummary || '');
    setFaqs(item.aeoFaqs || []);
    setSchemaType(item.schemaOverrides?.schemaType || '');
    setAboutText((item.schemaOverrides?.about || []).join(', '));
    setMentionsText((item.schemaOverrides?.mentions || []).join(', '));
    setSameAsText((item.schemaOverrides?.sameAs || []).join(', '));
    setError(null);
  };

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return editableItems.filter(
      (i) => !q || i.title.toLowerCase().includes(q) || i.path.toLowerCase().includes(q),
    );
  }, [editableItems, search]);

  const handleAiGenerateAeo = async () => {
    if (!selectedItem) return;
    setAiBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/aeo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate',
          title: selectedItem.title,
          path: selectedItem.path,
          existingSummary: aeoSummary,
          contentText: selectedItem.contentExcerpt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AEO generation failed');
      if (data.aeoSummary) setAeoSummary(data.aeoSummary);
      if (Array.isArray(data.aeoFaqs) && data.aeoFaqs.length > 0) setFaqs(data.aeoFaqs);
      if (Array.isArray(data.suggestedAbout) && data.suggestedAbout.length > 0 && !aboutText.trim()) {
        setAboutText(data.suggestedAbout.join(', '));
      }
    } catch (err: any) {
      setError(err?.message || 'Could not generate AEO FAQs & Quick Answer.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveItem = async () => {
    if (!selectedItem) return;
    setSaving(true);
    setError(null);
    const parseCsv = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
    const res = await saveItemAeoAndSchema({
      contentType: selectedItem.contentType,
      rawId: selectedItem.rawId,
      path: selectedItem.path,
      slug: selectedItem.slug,
      aeoSummary,
      aeoFaqs: faqs,
      schemaOverrides: {
        schemaType: schemaType.trim() || undefined,
        about: parseCsv(aboutText),
        mentions: parseCsv(mentionsText),
        sameAs: parseCsv(sameAsText),
      },
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error || 'Save failed.');
      return;
    }
    onRefreshAudit(`Saved AEO Quick Answer, ${faqs.length} FAQ(s) & Schema overrides for "${selectedItem.title}".`);
  };

  const handleSaveOrg = async () => {
    setOrgSaving(true);
    const res = await saveOrganizationSchemaConfig(orgDraft);
    setOrgSaving(false);
    if (!res.success) {
      setError(res.error || 'Could not save Organization schema.');
      return;
    }
    onOrgSaved(orgDraft);
    setOrgOpen(false);
    onRefreshAudit('Updated global Organization JSON-LD schema & revalidated live site.');
  };

  const summaryWords = aeoSummary.trim() ? aeoSummary.trim().split(/\s+/).filter(Boolean).length : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <TabGuideCard
        tabTitle="AI Answers & FAQs (AEO & Schema)"
        plainSummary="Adds short direct answers and structured FAQs so Google AI Overviews, ChatGPT, and voice assistants quote Envint accurately."
        accentColor="#7c3aed"
        steps={[
          'Pick any important page, Enviki article, or Case Study from the list on the left.',
          'Click "AI Generate Quick Answer & FAQs" to automatically draft a 40–60 word executive answer + 3–5 FAQs.',
          'Review/edit the text if needed, then click "Save AEO & Schema Live" — it automatically injects Google-valid FAQPage code.',
        ]}
        useCases={[
          {
            title: 'AI Quick Answer Summary',
            whenToUse: 'A key service page or Enviki guide should be quoted verbatim by Google AI Overviews or Perplexity.',
            howItHelps: 'Gives AI engines a crisp, verified 40–60 word answer straight from Envint instead of guessing.',
          },
          {
            title: 'Page FAQs (FAQPage JSON-LD)',
            whenToUse: 'Clients commonly ask 3–5 follow-up questions about a topic (e.g., BRSR Core, Scope 3, ESG DD).',
            howItHelps: 'Automatically adds structured FAQ markup that search engines and answer engines love to cite.',
          },
          {
            title: 'Global Organization Entity',
            whenToUse: 'Envint updates its office cities, official LinkedIn/social profiles, logo, or company description.',
            howItHelps: 'Keeps Google Knowledge Graph and AI models accurate about who Envint Services LLP is.',
            actionLabel: orgOpen ? 'Hide Organization Editor' : 'Open Organization Entity',
            onAction: () => setOrgOpen(true),
          },
          {
            title: 'Live JSON-LD Inspector',
            whenToUse: 'You want to double-check that Google sees zero schema errors on the selected page.',
            howItHelps: 'Shows PASS/WARNING/ERROR status and lets you copy the structured data in one click.',
            actionLabel: 'Inspect Live JSON-LD',
            onAction: () => setJsonLdExpanded(true),
          },
        ]}
      />

      {/* Collapsible Global Organization JSON-LD Card */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Building2 size={18} color="#004E35" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                Global Organization JSON-LD Entity ({orgDraft.legalName})
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                Injected site-wide in <code>layout.tsx</code> for Google Knowledge Graph &amp; AI entity disambiguation.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOrgOpen((v) => !v)}
            style={{ padding: '7px 13px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {orgOpen ? 'Hide Entity Editor' : 'Edit Organization Schema'}
          </button>
        </div>

        {orgOpen && (
          <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Legal Name</label>
              <input
                type="text"
                value={orgDraft.legalName}
                onChange={(e) => setOrgDraft((p) => ({ ...p, legalName: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Contact Email</label>
              <input
                type="email"
                value={orgDraft.email}
                onChange={(e) => setOrgDraft((p) => ({ ...p, email: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Logo URL</label>
              <input
                type="text"
                value={orgDraft.logoUrl}
                onChange={(e) => setOrgDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Organization Description</label>
              <textarea
                rows={2}
                value={orgDraft.description}
                onChange={(e) => setOrgDraft((p) => ({ ...p, description: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Social sameAs URLs (one per line)</label>
              <textarea
                rows={2}
                value={orgDraft.sameAs.join('\n')}
                onChange={(e) => setOrgDraft((p) => ({ ...p, sameAs: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Office Locations (comma-separated)</label>
              <input
                type="text"
                value={orgDraft.officeLocations.join(', ')}
                onChange={(e) => setOrgDraft((p) => ({ ...p, officeLocations: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleSaveOrg}
                disabled={orgSaving}
                style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
              >
                {orgSaving ? 'Saving…' : 'Save Organization Schema & Revalidate'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Split Studio: Page Selector Left + AEO/FAQ Builder & JSON-LD Inspector Right */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
        {/* Left List */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '12px', borderBottom: '1px solid #e2e8f0' }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter pages, insights, case studies..."
              style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
            />
          </div>
          <div style={{ maxHeight: '680px', overflowY: 'auto' }}>
            {filteredList.map((item) => {
              const active = selectedItem?.id === item.id;
              const faqCount = item.aeoFaqs.length;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectItem(item)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '11px 14px',
                    border: 'none',
                    borderBottom: '1px solid #f1f5f9',
                    backgroundColor: active ? '#ecfdf5' : '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: active ? '#065f46' : '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </span>
                    {item.schemaValidation.status === 'error' ? (
                      <AlertCircle size={13} color="#dc2626" />
                    ) : item.schemaValidation.status === 'warning' ? (
                      <AlertTriangle size={13} color="#d97706" />
                    ) : (
                      <CheckCircle2 size={13} color="#16a34a" />
                    )}
                  </div>
                  <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '3px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{item.path}</span>
                    <span>{faqCount} FAQ{faqCount === 1 ? '' : 's'} · {item.aeoSummary ? 'Answer ✓' : 'No Answer'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Editor & JSON-LD Inspector */}
        {selectedItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>{selectedItem.title}</h3>
                  <code style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedItem.path}</code>
                  <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '4px' }}>
                    Question Headings: <strong>{selectedItem.questionHeadingCount}</strong> · Lists/Tables: <strong>{selectedItem.listOrTableCount}</strong> · Detected Schemas: <strong>{selectedItem.schemaValidation.types.join(', ')}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAiGenerateAeo}
                  disabled={aiBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#2F7ABE',
                    color: '#ffffff',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: aiBusy ? 'wait' : 'pointer',
                  }}
                >
                  {aiBusy ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} />}
                  <span>{aiBusy ? 'Generating AEO…' : 'AI Generate Quick Answer & FAQs'}</span>
                </button>
              </div>

              {error && (
                <div style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.8rem' }}>
                  {error}
                </div>
              )}

              {/* Direct-Answer Quick Summary */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                    AEO Quick Answer Summary (used by Answer Engines &amp; llms-full.txt)
                  </label>
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: summaryWords >= 35 && summaryWords <= 65 ? '#15803d' : '#d97706' }}>
                    {summaryWords} words (target 40–60)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={aeoSummary}
                  onChange={(e) => setAeoSummary(e.target.value)}
                  placeholder="Write a crisp, self-contained 40–60 word executive answer that AI Overviews and Perplexity can quote verbatim..."
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                />
              </div>

              {/* FAQPage Builder */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                    Page FAQs ({faqs.length}) — Auto-injected as valid <code>FAQPage</code> JSON-LD
                  </label>
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => [...prev, { question: '', answer: '' }])}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <Plus size={12} /> Add FAQ
                  </button>
                </div>

                {faqs.length === 0 ? (
                  <div style={{ padding: '16px', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.8rem', textAlign: 'center' }}>
                    No FAQs yet. Click <strong>AI Generate Quick Answer &amp; FAQs</strong> or <strong>Add FAQ</strong>.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {faqs.map((faq, fIdx) => (
                      <div key={fIdx} style={{ padding: '10px 12px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <input
                            type="text"
                            value={faq.question}
                            onChange={(e) =>
                              setFaqs((prev) => prev.map((x, idx) => (idx === fIdx ? { ...x, question: e.target.value } : x)))
                            }
                            placeholder="Question (e.g. How does Envint support BRSR Core assurance?)"
                            style={{ flex: 1, padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 600 }}
                          />
                          <button
                            type="button"
                            onClick={() => setFaqs((prev) => prev.filter((_, idx) => idx !== fIdx))}
                            style={{ padding: '6px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', cursor: 'pointer' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={faq.answer}
                          onChange={(e) =>
                            setFaqs((prev) => prev.map((x, idx) => (idx === fIdx ? { ...x, answer: e.target.value } : x)))
                          }
                          placeholder="Concise, factual 2–3 sentence answer..."
                          style={{ width: '100%', padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Schema Overrides */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                    Schema @type Override (optional)
                  </label>
                  <input
                    type="text"
                    value={schemaType}
                    onChange={(e) => setSchemaType(e.target.value)}
                    placeholder="e.g. Article, TechArticle, Service"
                    style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                    Schema `about` Topics (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={aboutText}
                    onChange={(e) => setAboutText(e.target.value)}
                    placeholder="BRSR Core, ESG Due Diligence, SBTi"
                    style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                    Schema `mentions` Entities
                  </label>
                  <input
                    type="text"
                    value={mentionsText}
                    onChange={(e) => setMentionsText(e.target.value)}
                    placeholder="SEBI, GHG Protocol, IFC"
                    style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                    Schema `sameAs` URLs
                  </label>
                  <input
                    type="text"
                    value={sameAsText}
                    onChange={(e) => setSameAsText(e.target.value)}
                    placeholder="https://en.wikipedia.org/..."
                    style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={handleSaveItem}
                  disabled={saving}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#004E35',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: saving ? 'wait' : 'pointer',
                  }}
                >
                  {saving ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={14} />}
                  <span>{saving ? 'Saving & Revalidating…' : 'Save AEO & Schema Live'}</span>
                </button>
              </div>
            </div>

            {/* Live JSON-LD Inspector & Validator (Collapsible — closed by default to reduce scroll) */}
            <div style={{ backgroundColor: '#0f172a', color: '#e2e8f0', borderRadius: '12px', padding: '14px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div
                  onClick={() => setJsonLdExpanded((v) => !v)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer', flexWrap: 'wrap' }}
                >
                  <Code2 size={16} color="#8FD3FF" />
                  <span>Live JSON-LD Validator &amp; Preview</span>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      backgroundColor:
                        selectedItem.schemaValidation.status === 'pass'
                          ? '#166534'
                          : selectedItem.schemaValidation.status === 'warning'
                            ? '#92400e'
                            : '#991b1b',
                      color: '#ffffff',
                    }}
                  >
                    {selectedItem.schemaValidation.status.toUpperCase()}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 500 }}>
                    {selectedItem.schemaValidation.types.join(', ')}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(selectedItem.schemaValidation.previewBlocks, null, 2));
                      setCopiedJson(true);
                      setTimeout(() => setCopiedJson(false), 1800);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#1e293b', color: '#e2e8f0', fontSize: '0.73rem', cursor: 'pointer' }}
                  >
                    <Copy size={12} />
                    <span>{copiedJson ? 'Copied!' : 'Copy JSON-LD'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setJsonLdExpanded((v) => !v)}
                    aria-expanded={jsonLdExpanded}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: '#1e293b', color: '#8FD3FF', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    {jsonLdExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    <span>{jsonLdExpanded ? 'Collapse' : 'Inspect'}</span>
                  </button>
                </div>
              </div>

              {jsonLdExpanded && (
                <div style={{ marginTop: '12px' }}>
                  {selectedItem.schemaValidation.messages.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '10px' }}>
                      {selectedItem.schemaValidation.messages.map((m, idx) => (
                        <div
                          key={idx}
                          style={{
                            fontSize: '0.76rem',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            backgroundColor: m.severity === 'error' ? 'rgba(220,38,38,0.2)' : 'rgba(217,119,6,0.2)',
                            color: m.severity === 'error' ? '#fca5a5' : '#fde68a',
                          }}
                        >
                          {m.severity.toUpperCase()}: {m.text}
                        </div>
                      ))}
                    </div>
                  )}

                  <pre
                    style={{
                      margin: 0,
                      maxHeight: '280px',
                      overflow: 'auto',
                      fontSize: '0.74rem',
                      lineHeight: 1.5,
                      color: '#a7f3d0',
                      backgroundColor: '#020617',
                      padding: '12px',
                      borderRadius: '8px',
                    }}
                  >
                    {JSON.stringify(selectedItem.schemaValidation.previewBlocks, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
