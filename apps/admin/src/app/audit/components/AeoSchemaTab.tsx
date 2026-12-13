'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
import { FieldLabelWithHelp, InfoTooltip } from './FieldTooltip';
import { FIELD_HELP, explainSchemaMessage } from './audit-help-copy';

type AeoListFilter = 'ALL' | 'ISSUES' | 'NO_AEO' | 'VALID';

function shortReasonBadge(rawText: string): string {
  const t = rawText.toLowerCase();
  if (t.includes('no faqpage')) return 'Needs FAQs';
  if (t.includes('falls back to organization')) return 'Needs named author';
  if (t.includes('image')) return 'Missing cover image';
  if (t.includes('description')) return 'Missing description';
  if (t.includes('datepublished')) return 'Missing date';
  if (t.includes('sameas')) return 'Missing LinkedIn';
  return rawText.slice(0, 32);
}

interface AeoSchemaTabProps {
  items: AuditedContentItem[];
  orgSchema: OrganizationSchemaConfig;
  focusedItemId?: string | null;
  onRefreshAudit: (toastMsg: string) => void;
  onOrgSaved: (next: OrganizationSchemaConfig) => void;
}

export function AeoSchemaTab({ items, orgSchema, focusedItemId, onRefreshAudit, onOrgSaved }: AeoSchemaTabProps) {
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
  const [listFilter, setListFilter] = useState<AeoListFilter>('ALL');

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

  // Auto-select exact page when jumped here from another tab (e.g. GEO Priority Fixes)
  useEffect(() => {
    if (!focusedItemId) return;
    const match = editableItems.find((i) => i.id === focusedItemId);
    if (match) {
      setSelectedId(match.id);
      setAeoSummary(match.aeoSummary || '');
      setFaqs(match.aeoFaqs || []);
      setSchemaType(match.schemaOverrides?.schemaType || '');
      setAboutText((match.schemaOverrides?.about || []).join(', '));
      setMentionsText((match.schemaOverrides?.mentions || []).join(', '));
      setSameAsText((match.schemaOverrides?.sameAs || []).join(', '));
      setError(null);
    }
  }, [focusedItemId, editableItems]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return editableItems.filter((i) => {
      if (listFilter === 'ISSUES' && i.schemaValidation.status === 'pass') return false;
      if (listFilter === 'NO_AEO' && i.aeoFaqs.length > 0 && Boolean(i.aeoSummary.trim())) return false;
      if (listFilter === 'VALID' && i.schemaValidation.status !== 'pass') return false;
      return !q || i.title.toLowerCase().includes(q) || i.path.toLowerCase().includes(q);
    });
  }, [editableItems, search, listFilter]);

  const warningErrorCount = useMemo(
    () => editableItems.filter((i) => i.schemaValidation.status !== 'pass').length,
    [editableItems],
  );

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
              <FieldLabelWithHelp label="Legal Name" help={FIELD_HELP.orgLegalName} />
              <input
                type="text"
                value={orgDraft.legalName}
                onChange={(e) => setOrgDraft((p) => ({ ...p, legalName: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <FieldLabelWithHelp
                label="Contact Email"
                help={{ title: 'Primary Organization Email', whatItIs: 'Official contact email displayed in Envint’s Google Knowledge Graph entity.' }}
              />
              <input
                type="email"
                value={orgDraft.email}
                onChange={(e) => setOrgDraft((p) => ({ ...p, email: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <FieldLabelWithHelp
                label="Logo URL"
                help={{ title: 'Official Brand Logo URL', whatItIs: 'Direct image link to Envint’s official logo shown next to your company name in search & knowledge panels.' }}
              />
              <input
                type="text"
                value={orgDraft.logoUrl}
                onChange={(e) => setOrgDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <FieldLabelWithHelp
                label="Organization Description"
                help={{ title: 'Official Company Summary', whatItIs: 'Short 1–2 sentence official description Google & AI assistants use to summarize what Envint does.' }}
              />
              <textarea
                rows={2}
                value={orgDraft.description}
                onChange={(e) => setOrgDraft((p) => ({ ...p, description: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
              />
            </div>
            <div>
              <FieldLabelWithHelp label="Social sameAs URLs (one per line)" help={FIELD_HELP.orgSameAs} />
              <textarea
                rows={2}
                value={orgDraft.sameAs.join('\n')}
                onChange={(e) => setOrgDraft((p) => ({ ...p, sameAs: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) }))}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <FieldLabelWithHelp label="Office Locations (comma-separated)" help={FIELD_HELP.orgOffices} align="right" />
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
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'visible' }}>
          <div style={{ padding: '12px', borderBottom: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter pages, insights, case studies..."
              style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
            />

            {/* Quick Status Filter Pills */}
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'ALL', label: `All (${editableItems.length})` },
                  { id: 'ISSUES', label: `Warnings (${warningErrorCount})` },
                  { id: 'NO_AEO', label: 'Needs AI Answer' },
                  { id: 'VALID', label: 'Schema OK' },
                ] as Array<{ id: AeoListFilter; label: string }>
              ).map((f) => {
                const active = listFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setListFilter(f.id)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '999px',
                      border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                      backgroundColor: active ? '#ecfdf5' : '#f8fafc',
                      color: active ? '#065f46' : '#475569',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Crystal-Clear Icon Legend so users know what Green Tick vs Warning Triangle means */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap', padding: '6px 8px', borderRadius: '7px', backgroundColor: '#f8fafc', border: '1px solid #f1f5f9', fontSize: '0.68rem', color: '#475569' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={12} color="#16a34a" />
                <span>Schema Valid</span>
                <InfoTooltip
                  size={11}
                  help={{
                    title: 'Green Checkmark = Valid Technical Schema',
                    whatItIs: 'Google structured data (like Article, WebPage, Breadcrumbs) has zero errors. Note: A page can have a green technical tick and still benefit from adding a Quick Answer & FAQs for ChatGPT / AI Overviews!',
                  }}
                />
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <AlertTriangle size={12} color="#d97706" />
                <span>Warning</span>
                <InfoTooltip
                  size={11}
                  align="center"
                  help={{
                    title: 'Amber Triangle = Recommended Fix',
                    whatItIs: 'The page works live, but is missing a recommended signal (for example: no FAQs on a core service page, generic "Envint" author, or missing description). Click the page to see the exact reason.',
                  }}
                />
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <AlertCircle size={12} color="#dc2626" />
                <span>Error</span>
                <InfoTooltip
                  size={11}
                  align="right"
                  help={{
                    title: 'Red Circle = Required Field Missing',
                    whatItIs: 'Missing a required Google structured data field (such as an article cover image). Click the page to see the exact fix.',
                  }}
                />
              </span>
            </div>
          </div>

          <div style={{ maxHeight: '680px', overflowY: 'auto' }}>
            {filteredList.map((item) => {
              const active = selectedItem?.id === item.id;
              const faqCount = item.aeoFaqs.length;
              const firstMsg = item.schemaValidation.messages[0];
              const tooltipHelp =
                item.schemaValidation.status === 'pass'
                  ? {
                      title: 'Schema Valid (No Technical Errors)',
                      whatItIs: `Google structured data (${item.schemaValidation.types.join(', ')}) passed all checks.`,
                      whenToUse:
                        faqCount === 0 || !item.aeoSummary
                          ? 'Optional AI boost: Add a Quick Answer & FAQs on the right so Google AI Overviews & ChatGPT cite this page.'
                          : 'Both technical schema and AI Answer content are complete!',
                    }
                  : {
                      title:
                        item.schemaValidation.status === 'error'
                          ? `Schema Error (${item.schemaValidation.messages.length})`
                          : `Schema Warning (${item.schemaValidation.messages.length})`,
                      whatItIs: item.schemaValidation.messages
                        .map((m) => explainSchemaMessage(m.text).plain)
                        .join(' • '),
                      whenToUse: firstMsg ? explainSchemaMessage(firstMsg.text).fix : 'Select this page to review details.',
                    };

              return (
                <div
                  key={item.id}
                  onClick={() => selectItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectItem(item);
                    }
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '11px 14px',
                    borderBottom: '1px solid #f1f5f9',
                    backgroundColor: active ? '#ecfdf5' : '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: active ? '#065f46' : '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </span>
                    <InfoTooltip help={tooltipHelp} align="right">
                      {item.schemaValidation.status === 'error' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.66rem', fontWeight: 700, color: '#dc2626', backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: '1px 6px', borderRadius: '999px' }}>
                          <AlertCircle size={11} />
                          <span>Error</span>
                        </span>
                      ) : item.schemaValidation.status === 'warning' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.66rem', fontWeight: 700, color: '#b45309', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: '999px' }}>
                          <AlertTriangle size={11} />
                          <span>Warn</span>
                        </span>
                      ) : (
                        <CheckCircle2 size={14} color="#16a34a" />
                      )}
                    </InfoTooltip>
                  </div>
                  <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '3px', display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.path}</span>
                    <span style={{ flexShrink: 0 }}>{faqCount} FAQ{faqCount === 1 ? '' : 's'} · {item.aeoSummary ? 'Answer ✓' : 'No Answer'}</span>
                  </div>
                  {firstMsg && (
                    <div
                      style={{
                        marginTop: '4px',
                        fontSize: '0.69rem',
                        fontWeight: 600,
                        color: firstMsg.severity === 'error' ? '#b91c1c' : '#b45309',
                      }}
                    >
                      {firstMsg.severity === 'error' ? '✕ ' : '⚠ '}
                      {shortReasonBadge(firstMsg.text)}
                      {item.schemaValidation.messages.length > 1 ? ` (+${item.schemaValidation.messages.length - 1} more)` : ''}
                    </div>
                  )}
                </div>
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
                  <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      Question Headings: <strong style={{ marginLeft: '3px' }}>{selectedItem.questionHeadingCount}</strong>
                      <InfoTooltip help={FIELD_HELP.questionHeadingsMetric} size={11} />
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      Lists/Tables: <strong style={{ marginLeft: '3px' }}>{selectedItem.listOrTableCount}</strong>
                      <InfoTooltip help={FIELD_HELP.listsTablesMetric} size={11} />
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      Detected Schemas: <strong style={{ marginLeft: '3px' }}>{selectedItem.schemaValidation.types.join(', ')}</strong>
                      <InfoTooltip help={FIELD_HELP.detectedSchemasMetric} size={11} align="right" />
                    </span>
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

              {/* Crystal-Clear Status Explanation Banner (Explains WHY this page has a Green Tick, Warning, or Error!) */}
              {selectedItem.schemaValidation.messages.length > 0 ? (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: selectedItem.schemaValidation.status === 'error' ? '#fef2f2' : '#fffbeb',
                    border: `1px solid ${selectedItem.schemaValidation.status === 'error' ? '#fecaca' : '#fde68a'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: selectedItem.schemaValidation.status === 'error' ? '#991b1b' : '#92400e',
                    }}
                  >
                    {selectedItem.schemaValidation.status === 'error' ? (
                      <AlertCircle size={15} color="#dc2626" />
                    ) : (
                      <AlertTriangle size={15} color="#d97706" />
                    )}
                    <span>
                      Why this page shows {selectedItem.schemaValidation.status === 'error' ? 'an Error' : 'a Warning'} ({selectedItem.schemaValidation.messages.length})
                    </span>
                  </div>
                  {selectedItem.schemaValidation.messages.map((m, idx) => {
                    const explained = explainSchemaMessage(m.text);
                    return (
                      <div key={idx} style={{ fontSize: '0.77rem', color: '#334155', lineHeight: 1.45, paddingLeft: '22px' }}>
                        <div>
                          <strong style={{ color: m.severity === 'error' ? '#b91c1c' : '#92400e' }}>
                            {explained.plain}
                          </strong>
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#475569', marginTop: '1px' }}>
                          <strong>How to fix:</strong> {explained.fix}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  style={{
                    padding: '11px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '9px',
                    fontSize: '0.78rem',
                    color: '#14532d',
                    lineHeight: 1.45,
                  }}
                >
                  <CheckCircle2 size={16} color="#16a34a" style={{ flexShrink: 0, marginTop: '1px' }} />
                  <div>
                    <strong>Why this page shows a Green Checkmark:</strong> Its technical Google structured data (<code>{selectedItem.schemaValidation.types.join(', ')}</code>) is 100% valid with zero errors.
                    {(!selectedItem.aeoSummary || selectedItem.aeoFaqs.length === 0) && (
                      <div style={{ color: '#166534', marginTop: '2px' }}>
                        <strong>Optional AI Boost:</strong> You can still click <strong>AI Generate Quick Answer &amp; FAQs</strong> above so ChatGPT, Perplexity &amp; Google AI Overviews quote this page directly.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Direct-Answer Quick Summary */}
              <div>
                <FieldLabelWithHelp
                  label="AEO Quick Answer Summary"
                  help={FIELD_HELP.aeoSummary}
                  subHint="Short 40–60 word executive answer quoted directly by Google AI Overviews, ChatGPT & /llms-full.txt."
                  rightSlot={
                    <span style={{ fontSize: '0.73rem', fontWeight: 700, color: summaryWords >= 35 && summaryWords <= 65 ? '#15803d' : '#d97706' }}>
                      {summaryWords} words (target 40–60)
                    </span>
                  }
                />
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
                <FieldLabelWithHelp
                  label={`Page FAQs (${faqs.length})`}
                  help={FIELD_HELP.aeoFaqs}
                  subHint="Client questions & answers automatically injected as Google-approved FAQPage structured data."
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setFaqs((prev) => [...prev, { question: '', answer: '' }])}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Plus size={12} /> Add FAQ
                    </button>
                  }
                />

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

              {/* Optional Advanced Schema Overrides — Every Field Explained With Interactive Tooltips */}
              <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a' }}>
                      Optional Advanced Schema Tags <span style={{ fontWeight: 600, color: '#15803d', fontSize: '0.72rem' }}>(100% safe to leave blank)</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                      Extra behind-the-scenes context for Google &amp; AI. Hover or click any <strong>?</strong> icon for plain-English guidance and examples.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                  <div>
                    <FieldLabelWithHelp
                      label="Page Type Override"
                      help={FIELD_HELP.schemaTypeOverride}
                      subHint="Leave blank for automatic default (Article / Service / AboutPage)."
                    />
                    <input
                      type="text"
                      value={schemaType}
                      onChange={(e) => setSchemaType(e.target.value)}
                      placeholder="e.g. Article, TechArticle, Service"
                      style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <FieldLabelWithHelp
                      label="Main Topics (about)"
                      help={FIELD_HELP.schemaAbout}
                      subHint="2–4 main ESG subjects this page teaches (comma-separated)."
                    />
                    <input
                      type="text"
                      value={aboutText}
                      onChange={(e) => setAboutText(e.target.value)}
                      placeholder="BRSR Core, ESG Due Diligence, SBTi"
                      style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <FieldLabelWithHelp
                      label="Frameworks / Regulators (mentions)"
                      help={FIELD_HELP.schemaMentions}
                      subHint="External standards or bodies referenced inside the text."
                    />
                    <input
                      type="text"
                      value={mentionsText}
                      onChange={(e) => setMentionsText(e.target.value)}
                      placeholder="SEBI, GHG Protocol, IFC"
                      style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <FieldLabelWithHelp
                      label="Reference URLs (sameAs)"
                      help={FIELD_HELP.schemaSameAs}
                      align="right"
                      subHint="Wikipedia or official standard URLs (only for glossary/entity pages)."
                    />
                    <input
                      type="text"
                      value={sameAsText}
                      onChange={(e) => setSameAsText(e.target.value)}
                      placeholder="https://en.wikipedia.org/..."
                      style={{ width: '100%', padding: '7px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
                    />
                  </div>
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
