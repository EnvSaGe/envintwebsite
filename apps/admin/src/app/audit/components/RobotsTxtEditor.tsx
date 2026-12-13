'use client';

import React, { useMemo, useState } from 'react';
import { Save, ShieldAlert, Loader2, ExternalLink } from 'lucide-react';
import type { BotPolicyAction, RobotsConfig } from '@envint/shared';
import { saveRobotsConfig } from '../aeo-geo-actions';
import { FieldLabelWithHelp, InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

interface RobotsTxtEditorProps {
  initialConfig: RobotsConfig;
  onSaved: (next: RobotsConfig, msg: string) => void;
}

export function RobotsTxtEditor({ initialConfig, onSaved }: RobotsTxtEditorProps) {
  const [cfg, setCfg] = useState<RobotsConfig>(initialConfig);
  const [customText, setCustomText] = useState(initialConfig.customDisallow.join('\n'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedCustom = useMemo(
    () => customText.split('\n').map((s) => s.trim()).filter(Boolean),
    [customText],
  );

  const previewRobots = useMemo(() => {
    const baseDis = Array.from(new Set([...cfg.defaultDisallow, ...parsedCustom.filter((p) => p !== '/')]));
    const lines: string[] = ['User-agent: *', 'Allow: /'];
    baseDis.forEach((d) => lines.push(`Disallow: ${d}`));

    const llmsBots = cfg.bots.filter((b) => b.policy === 'allow_llms').map((b) => b.agent);
    const allowBots = cfg.bots.filter((b) => b.policy === 'allow').map((b) => b.agent);
    const blockBots = cfg.bots.filter((b) => b.policy === 'disallow').map((b) => b.agent);

    if (llmsBots.length) {
      lines.push('');
      llmsBots.forEach((a) => lines.push(`User-agent: ${a}`));
      lines.push('Allow: /', 'Allow: /llms.txt', 'Allow: /llms-full.txt', 'Disallow: /api/');
    }
    if (allowBots.length) {
      lines.push('');
      allowBots.forEach((a) => lines.push(`User-agent: ${a}`));
      lines.push('Allow: /');
      baseDis.forEach((d) => lines.push(`Disallow: ${d}`));
    }
    if (blockBots.length) {
      lines.push('');
      blockBots.forEach((a) => lines.push(`User-agent: ${a}`));
      lines.push('Disallow: /');
    }

    lines.push('', `Sitemap: ${cfg.sitemapUrl || 'https://envintglobal.com/sitemap.xml'}`);
    return lines.join('\n');
  }, [cfg, parsedCustom]);

  const setBotPolicy = (agent: string, policy: BotPolicyAction) => {
    setCfg((p) => ({
      ...p,
      bots: p.bots.map((b) => (b.agent === agent ? { ...b, policy } : b)),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const nextCfg: RobotsConfig = { ...cfg, customDisallow: parsedCustom };
    const res = await saveRobotsConfig(nextCfg);
    setSaving(false);
    if (!res.success) {
      setError(res.error || 'Failed to save robots.txt rules.');
      return;
    }
    setCfg(nextCfg);
    onSaved(nextCfg, 'Updated robots.txt AI crawler policies & revalidated /robots.txt.');
  };

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
            <span>robots.txt &amp; AI Crawler Policy Manager</span>
            <InfoTooltip help={FIELD_HELP.robotsBotPolicy} />
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            Control search engines and AI bots individually with built-in safeguards preventing accidental site-wide de-indexing.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <a
            href="https://envintglobal.com/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.76rem', fontWeight: 600, textDecoration: 'none' }}
          >
            <span>/robots.txt</span>
            <ExternalLink size={11} />
          </a>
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
        <div style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.8rem', display: 'flex', gap: '7px', alignItems: 'center' }}>
          <ShieldAlert size={15} />
          <span>{error}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(260px, 0.9fr)', gap: '16px', alignItems: 'start' }}>
        {/* Per-Bot Matrix */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {cfg.bots.map((bot) => (
            <div
              key={bot.agent}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 12px',
                borderRadius: '9px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a' }}>
                  {bot.label} <code style={{ fontWeight: 500, fontSize: '0.73rem', color: '#64748b' }}>({bot.agent})</code>
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {bot.category.replace('_', ' ')}
                </div>
              </div>
              <div style={{ display: 'inline-flex', gap: '4px' }}>
                {(
                  [
                    ['allow', 'Allow'],
                    ['allow_llms', 'Allow + llms.txt'],
                    ['disallow', 'Disallow'],
                  ] as Array<[BotPolicyAction, string]>
                ).map(([val, lbl]) => {
                  const active = bot.policy === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBotPolicy(bot.agent, val)}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '6px',
                        border: active ? '1px solid transparent' : '1px solid #cbd5e1',
                        backgroundColor: active
                          ? val === 'disallow'
                            ? '#dc2626'
                            : '#004E35'
                          : '#ffffff',
                        color: active ? '#ffffff' : '#475569',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Custom Disallow + Live Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <FieldLabelWithHelp
              label="Additional Custom Disallow Paths (one per line)"
              help={FIELD_HELP.robotsCustomDisallow}
              align="right"
            />
            <textarea
              rows={3}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="/internal-drafts/&#10;/private-landing/"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontFamily: 'ui-monospace, monospace' }}
            />
          </div>

          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
              Live Production robots.txt Preview
            </div>
            <pre
              style={{
                margin: 0,
                maxHeight: '300px',
                overflow: 'auto',
                padding: '12px',
                borderRadius: '9px',
                backgroundColor: '#0f172a',
                color: '#cbd5e1',
                fontSize: '0.74rem',
                lineHeight: 1.5,
              }}
            >
              {previewRobots}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
