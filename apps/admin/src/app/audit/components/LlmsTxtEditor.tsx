'use client';

import React, { useMemo, useState } from 'react';
import { Save, Plus, Trash2, Eye, Loader2, ExternalLink } from 'lucide-react';
import type { LlmsConfig } from '@envint/shared';
import { saveLlmsConfig } from '../aeo-geo-actions';
import { FieldLabelWithHelp } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

interface LlmsTxtEditorProps {
  initialConfig: LlmsConfig;
  onSaved: (next: LlmsConfig, msg: string) => void;
}

export function LlmsTxtEditor({ initialConfig, onSaved }: LlmsTxtEditorProps) {
  const [cfg, setCfg] = useState<LlmsConfig>(initialConfig);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewText = useMemo(() => {
    let out = `# Envint — Full Site Guide for AI Systems & Answer Engines\n\n`;
    out += `> ${cfg.executiveSummary}\n\n`;
    out += `## Company Overview\n- **Legal Name**: ${cfg.companyOverview.legalName}\n- **Founded**: ${cfg.companyOverview.founded}\n- **Offices**: ${cfg.companyOverview.offices}\n- **Email**: ${cfg.companyOverview.email}\n\n`;
    out += `## Who Envint Serves\n`;
    cfg.whoWeServe.forEach((w) => {
      out += `- **${w.audience}**: ${w.description}\n`;
    });
    out += `\n## Frequently Asked Questions (${cfg.globalFaqs.length})\n`;
    cfg.globalFaqs.forEach((f) => {
      out += `### ${f.question}\n${f.answer}\n\n`;
    });
    out += `## Enabled Dynamic Collections\n`;
    out += Object.entries(cfg.collections)
      .filter(([, enabled]) => enabled)
      .map(([k]) => `- ${k}`)
      .join('\n');
    return out;
  }, [cfg]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const res = await saveLlmsConfig(cfg);
    setSaving(false);
    if (!res.success) {
      setError(res.error || 'Could not save llms.txt settings.');
      return;
    }
    onSaved(cfg, 'Saved llms.txt & llms-full.txt Studio settings and revalidated live AI endpoints.');
  };

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
            llms.txt &amp; llms-full.txt Studio
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            Control the machine-readable brand guide read by ChatGPT, Perplexity, Claude, and Gemini crawlers.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <a
            href="https://envintglobal.com/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.76rem', fontWeight: 600, textDecoration: 'none' }}
          >
            <span>/llms.txt</span>
            <ExternalLink size={11} />
          </a>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
          >
            <Eye size={13} />
            <span>{showPreview ? 'Hide Raw Preview' : 'Live Raw Preview'}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.8rem', fontWeight: 700, cursor: saving ? 'wait' : 'pointer' }}
          >
            {saving ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={13} />}
            <span>{saving ? 'Saving…' : 'Save & Revalidate'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.8rem' }}>
          {error}
        </div>
      )}

      {showPreview && (
        <pre style={{ margin: 0, maxHeight: '280px', overflow: 'auto', padding: '14px', borderRadius: '9px', backgroundColor: '#0f172a', color: '#a7f3d0', fontSize: '0.75rem', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
          {previewText}
        </pre>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
        <div>
          <FieldLabelWithHelp
            label="Short Tagline (Header of /llms.txt)"
            help={FIELD_HELP.llmsTagline}
          />
          <input
            type="text"
            value={cfg.tagline}
            onChange={(e) => setCfg((p) => ({ ...p, tagline: e.target.value }))}
            style={{ width: '100%', padding: '8px 11px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.83rem' }}
          />
        </div>
        <div>
          <FieldLabelWithHelp
            label="Executive Positioning Summary (Header of /llms-full.txt)"
            help={FIELD_HELP.llmsExecSummary}
          />
          <textarea
            rows={3}
            value={cfg.executiveSummary}
            onChange={(e) => setCfg((p) => ({ ...p, executiveSummary: e.target.value }))}
            style={{ width: '100%', padding: '8px 11px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.83rem' }}
          />
        </div>
      </div>

      {/* Collection Inclusion Toggles */}
      <div>
        <FieldLabelWithHelp
          label="Included Dynamic Collections"
          help={FIELD_HELP.llmsCollections}
          subHint="Checked sections are automatically kept up to date inside /llms.txt & /llms-full.txt whenever you publish."
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {(
            [
              ['corePages', 'Core Pages'],
              ['services', 'Services'],
              ['knowledgeHubs', 'Knowledge Hubs'],
              ['taxonomies', 'Taxonomy Archives'],
              ['insights', 'Insights'],
              ['caseStudies', 'Case Studies'],
              ['team', 'Team & Leadership'],
            ] as Array<[keyof LlmsConfig['collections'], string]>
          ).map(([key, label]) => (
            <label
              key={key}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 11px',
                borderRadius: '8px',
                border: cfg.collections[key] ? '1px solid #004E35' : '1px solid #e2e8f0',
                backgroundColor: cfg.collections[key] ? '#ecfdf5' : '#f8fafc',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={cfg.collections[key]}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    collections: { ...p.collections, [key]: e.target.checked },
                  }))
                }
                style={{ accentColor: '#004E35' }}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Global AI FAQs */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>
            Global AI Direct-Answer FAQs ({cfg.globalFaqs.length})
          </span>
          <button
            type="button"
            onClick={() => setCfg((p) => ({ ...p, globalFaqs: [...p.globalFaqs, { question: '', answer: '' }] }))}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
          >
            <Plus size={12} /> Add Global FAQ
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {cfg.globalFaqs.map((faq, idx) => (
            <div key={idx} style={{ padding: '10px 12px', borderRadius: '9px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) =>
                    setCfg((p) => ({
                      ...p,
                      globalFaqs: p.globalFaqs.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x)),
                    }))
                  }
                  placeholder="Question..."
                  style={{ flex: 1, padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontWeight: 600 }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setCfg((p) => ({ ...p, globalFaqs: p.globalFaqs.filter((_, i) => i !== idx) }))
                  }
                  style={{ padding: '6px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', cursor: 'pointer' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <textarea
                rows={2}
                value={faq.answer}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    globalFaqs: p.globalFaqs.map((x, i) => (i === idx ? { ...x, answer: e.target.value } : x)),
                  }))
                }
                placeholder="Direct answer..."
                style={{ width: '100%', padding: '6px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.79rem' }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
