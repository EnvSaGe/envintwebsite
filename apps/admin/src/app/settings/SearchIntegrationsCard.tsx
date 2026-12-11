'use client';

import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  RefreshCw,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Upload,
  ShieldCheck,
  Search,
} from 'lucide-react';
import type { SearchIntegrationsPublicStatus } from '@/lib/audit/search-console';
import {
  getSearchIntegrationsSettings,
  removeBingWebmasterKey,
  removeGoogleSearchConsoleKey,
  saveBingWebmasterKey,
  saveGoogleSearchConsoleKey,
  testSearchIntegrationAction,
} from './actions';

export function SearchIntegrationsCard() {
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [status, setStatus] = useState<SearchIntegrationsPublicStatus | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'warn' | 'error'; text: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Google Search Console form
  const [gscPropertyUrl, setGscPropertyUrl] = useState('sc-domain:envintglobal.com');
  const [gscJson, setGscJson] = useState('');
  const [gscBusy, setGscBusy] = useState(false);

  // Bing Webmaster form
  const [bingSiteUrl, setBingSiteUrl] = useState('https://envintglobal.com/');
  const [bingApiKey, setBingApiKey] = useState('');
  const [bingBusy, setBingBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await getSearchIntegrationsSettings();
      if (!active) return;
      setIsSuperAdmin(res.isSuperAdmin);
      setStatus(res.status);
      if (res.status?.gsc.propertyUrl) setGscPropertyUrl(res.status.gsc.propertyUrl);
      if (res.status?.bing.siteUrl) setBingSiteUrl(res.status.bing.siteUrl);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveGsc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gscPropertyUrl.trim() || !gscJson.trim()) {
      setBanner({ kind: 'error', text: 'Please enter the GSC Property URL and paste or upload the Service Account JSON.' });
      return;
    }
    setGscBusy(true);
    setBanner(null);
    const res = await saveGoogleSearchConsoleKey({
      propertyUrl: gscPropertyUrl,
      serviceAccountJson: gscJson,
    });
    setGscBusy(false);
    if (res.status) setStatus(res.status);
    if (res.success) {
      setGscJson('');
      setBanner({ kind: res.testOk ? 'success' : 'warn', text: res.message });
    } else {
      setBanner({ kind: 'error', text: res.message });
    }
  };

  const handleRemoveGsc = async () => {
    if (!confirm('Remove the saved Google Search Console Service Account key?')) return;
    setGscBusy(true);
    setBanner(null);
    const res = await removeGoogleSearchConsoleKey();
    setGscBusy(false);
    if (res.status) setStatus(res.status);
    setBanner({ kind: res.success ? 'success' : 'error', text: res.message });
  };

  const handleSaveBing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bingSiteUrl.trim() || !bingApiKey.trim()) {
      setBanner({ kind: 'error', text: 'Please enter the Bing Site URL and API Key.' });
      return;
    }
    setBingBusy(true);
    setBanner(null);
    const res = await saveBingWebmasterKey({
      siteUrl: bingSiteUrl,
      apiKey: bingApiKey,
    });
    setBingBusy(false);
    if (res.status) setStatus(res.status);
    if (res.success) {
      setBingApiKey('');
      setBanner({ kind: res.testOk ? 'success' : 'warn', text: res.message });
    } else {
      setBanner({ kind: 'error', text: res.message });
    }
  };

  const handleRemoveBing = async () => {
    if (!confirm('Remove the saved Bing Webmaster Tools API key?')) return;
    setBingBusy(true);
    setBanner(null);
    const res = await removeBingWebmasterKey();
    setBingBusy(false);
    if (res.status) setStatus(res.status);
    setBanner({ kind: res.success ? 'success' : 'error', text: res.message });
  };

  const handleRetest = async (provider: 'gsc' | 'bing') => {
    if (provider === 'gsc') setGscBusy(true);
    else setBingBusy(true);
    setBanner(null);
    const res = await testSearchIntegrationAction(provider);
    if (provider === 'gsc') setGscBusy(false);
    else setBingBusy(false);
    if (res.status) setStatus(res.status);
    setBanner({ kind: res.testOk ? 'success' : 'warn', text: res.message });
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setGscJson(text);
    e.target.value = '';
  };

  if (loading) {
    return (
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px', marginTop: '24px', color: '#94a3b8', fontSize: '0.85rem' }}>
        Checking Search Engine API integrations…
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px 24px', marginTop: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Lock size={18} />
        </div>
        <div>
          <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
            Search Engine API Keys (Google Search Console &amp; Bing Webmaster)
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            Super Admin access is required to view, add, or remove Search Console and Bing Webmaster API credentials.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px', marginTop: '24px', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '9px', backgroundColor: '#eff6ff', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <KeyRound size={19} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#0f172a' }}>
                Search Engine API Keys (Google Search Console &amp; Bing Webmaster)
              </h3>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#ecfdf5', color: '#047857', fontSize: '0.7rem', fontWeight: 700 }}>
                <ShieldCheck size={12} /> Super Admin Only · AES-256-GCM Encrypted
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Stores encrypted credentials in 1 settings row (&lt;3 KB total). Live clicks, impressions &amp; rankings are fetched on-demand in <code>/audit</code> with zero ongoing DB growth.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
        >
          <HelpCircle size={14} color="#2563eb" />
          <span>Where do I get these keys?</span>
          {guideOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Collapsible Setup Guide */}
      {guideOpen && (
        <div style={{ marginBottom: '18px', padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '16px', fontSize: '0.78rem', color: '#334155', lineHeight: 1.55 }}>
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>1. Bing Webmaster Tools API Key (Fastest — 2 mins)</div>
            <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <li>Sign in at <strong>bing.com/webmasters</strong> and click <strong>Import from Google Search Console</strong> (auto-verifies &amp; imports your sitemap in 1 click).</li>
              <li>Click the <strong>Settings gear</strong> (top-right) → <strong>API Access</strong> → <strong>API Key</strong> → <strong>Generate API Key</strong>.</li>
              <li>Copy the key and paste it into the Bing Webmaster box below.</li>
            </ol>
          </div>
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>2. Google Search Console API (Service Account JSON — 3 mins)</div>
            <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <li>Open <strong>console.cloud.google.com</strong> → select/create a project → enable <strong>Google Search Console API</strong>.</li>
              <li>Go to <strong>IAM &amp; Admin → Service Accounts → Create Service Account</strong> → open it → <strong>Keys → Add Key → Create new key (JSON)</strong>.</li>
              <li>Copy the <code>client_email</code> from the downloaded JSON, go to <strong>Google Search Console → Settings → Users and permissions → Add User</strong>, paste the email with <strong>Restricted</strong> permission.</li>
              <li>Upload or paste the JSON key below and save.</li>
            </ol>
          </div>
        </div>
      )}

      {banner && (
        <div
          style={{
            marginBottom: '16px',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '0.8rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: banner.kind === 'success' ? '#f0fdf4' : banner.kind === 'warn' ? '#fffbeb' : '#fef2f2',
            border: `1px solid ${banner.kind === 'success' ? '#bbf7d0' : banner.kind === 'warn' ? '#fde68a' : '#fecaca'}`,
            color: banner.kind === 'success' ? '#15803d' : banner.kind === 'warn' ? '#92400e' : '#b91c1c',
          }}
        >
          {banner.kind === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Two-Column Provider Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
        {/* Google Search Console Card */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px', backgroundColor: '#fafafa', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Search size={16} color="#2563eb" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>Google Search Console</span>
            </div>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: status?.gsc.configured ? '#ecfdf5' : '#f1f5f9',
                color: status?.gsc.configured ? '#047857' : '#64748b',
              }}
            >
              {status?.gsc.configured ? 'Connected (Encrypted)' : 'Not Connected'}
            </span>
          </div>

          {status?.gsc.configured && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', fontSize: '0.76rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Property:</strong> <code>{status.gsc.propertyUrl}</code></div>
              <div><strong>Service Account:</strong> <code>{status.gsc.clientEmail}</code></div>
              {status.gsc.lastTestMessage && (
                <div style={{ color: status.gsc.lastTestOk ? '#15803d' : '#b45309', marginTop: '2px' }}>
                  {status.gsc.lastTestOk ? '✓ ' : '⚠ '} {status.gsc.lastTestMessage}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleRetest('gsc')}
                  disabled={gscBusy}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <RefreshCw size={12} /> Test Connection
                </button>
                <button
                  type="button"
                  onClick={handleRemoveGsc}
                  disabled={gscBusy}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <Trash2 size={12} /> Remove Key
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveGsc} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                GSC Property URL
              </label>
              <input
                type="text"
                value={gscPropertyUrl}
                onChange={(e) => setGscPropertyUrl(e.target.value)}
                placeholder="sc-domain:envintglobal.com or https://envintglobal.com/"
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569' }}>
                  Service Account JSON Key {status?.gsc.configured ? '(replace existing)' : ''}
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: '#2563eb', cursor: 'pointer' }}>
                  <Upload size={12} /> Upload .json
                  <input type="file" accept=".json,application/json" onChange={handleJsonFileUpload} style={{ display: 'none' }} />
                </label>
              </div>
              <textarea
                rows={4}
                value={gscJson}
                onChange={(e) => setGscJson(e.target.value)}
                placeholder='Paste full JSON: { "type": "service_account", "client_email": "...", "private_key": "-----BEGIN PRIVATE KEY-----..." }'
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.75rem', fontFamily: 'monospace' }}
              />
            </div>

            <button
              type="submit"
              disabled={gscBusy}
              style={{ alignSelf: 'flex-start', padding: '8px 14px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.8rem', fontWeight: 700, cursor: gscBusy ? 'wait' : 'pointer', opacity: gscBusy ? 0.7 : 1 }}
            >
              {gscBusy ? 'Encrypting & Testing…' : status?.gsc.configured ? 'Replace & Test GSC Key' : 'Save & Test GSC Key'}
            </button>
          </form>
        </div>

        {/* Bing Webmaster Tools Card */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px', backgroundColor: '#fafafa', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Search size={16} color="#0284c7" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>Bing Webmaster Tools</span>
            </div>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: status?.bing.configured ? '#ecfdf5' : '#f1f5f9',
                color: status?.bing.configured ? '#047857' : '#64748b',
              }}
            >
              {status?.bing.configured ? 'Connected (Encrypted)' : 'Not Connected'}
            </span>
          </div>

          {status?.bing.configured && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', fontSize: '0.76rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Site URL:</strong> <code>{status.bing.siteUrl}</code></div>
              <div><strong>API Key:</strong> <code>{status.bing.apiKeyMasked}</code></div>
              {status.bing.lastTestMessage && (
                <div style={{ color: status.bing.lastTestOk ? '#15803d' : '#b45309', marginTop: '2px' }}>
                  {status.bing.lastTestOk ? '✓ ' : '⚠ '} {status.bing.lastTestMessage}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleRetest('bing')}
                  disabled={bingBusy}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <RefreshCw size={12} /> Test Connection
                </button>
                <button
                  type="button"
                  onClick={handleRemoveBing}
                  disabled={bingBusy}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <Trash2 size={12} /> Remove Key
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveBing} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                Verified Bing Site URL
              </label>
              <input
                type="url"
                value={bingSiteUrl}
                onChange={(e) => setBingSiteUrl(e.target.value)}
                placeholder="https://envintglobal.com/"
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
                Bing Webmaster API Key {status?.bing.configured ? '(replace existing)' : ''}
              </label>
              <input
                type="password"
                value={bingApiKey}
                onChange={(e) => setBingApiKey(e.target.value)}
                placeholder="Paste your 32-character Bing Webmaster API key"
                autoComplete="off"
                style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.8rem', fontFamily: 'monospace' }}
              />
            </div>

            <div style={{ fontSize: '0.73rem', color: '#64748b', lineHeight: 1.45 }}>
              Bing also powers <strong>ChatGPT Search</strong> and <strong>Microsoft Copilot</strong> index visibility. Combined with IndexNow in <code>/audit</code>, your pages get indexed in minutes.
            </div>

            <button
              type="submit"
              disabled={bingBusy}
              style={{ alignSelf: 'flex-start', padding: '8px 14px', borderRadius: '7px', border: 'none', backgroundColor: '#2F7ABE', color: '#ffffff', fontSize: '0.8rem', fontWeight: 700, cursor: bingBusy ? 'wait' : 'pointer', opacity: bingBusy ? 0.7 : 1 }}
            >
              {bingBusy ? 'Encrypting & Testing…' : status?.bing.configured ? 'Replace & Test Bing Key' : 'Save & Test Bing Key'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
