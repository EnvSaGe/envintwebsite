'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Power,
} from 'lucide-react';
import {
  deleteRedirectRule,
  importLegacyRedirectsToDb,
  listRedirects,
  toggleRedirectRule,
  upsertRedirectRule,
  type RedirectRuleRow,
} from '../link-actions';
import { FieldLabelWithHelp, InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

interface RedirectManagerPanelProps {
  onToast: (msg: string) => void;
}

export function RedirectManagerPanel({ onToast }: RedirectManagerPanelProps) {
  const [rules, setRules] = useState<RedirectRuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourcePath, setSourcePath] = useState('');
  const [destinationPath, setDestinationPath] = useState('');
  const [statusCode, setStatusCode] = useState<number>(301);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    const res = await listRedirects();
    if (res.success) setRules(res.rules);
    else setError(res.error || 'Could not load redirects.');
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setWarning(null);
    const res = await upsertRedirectRule({
      sourcePath,
      destinationPath,
      statusCode,
      note,
      isActive: true,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error || 'Could not save redirect.');
      return;
    }
    if (res.warning) setWarning(res.warning);
    setSourcePath('');
    setDestinationPath('');
    setNote('');
    onToast(`Saved ${statusCode} rule for ${res.rule?.sourcePath} and revalidated live redirect cache.`);
    await loadRules();
  };

  const handleImportLegacy = async () => {
    setImporting(true);
    setError(null);
    const res = await importLegacyRedirectsToDb();
    setImporting(false);
    if (!res.success) {
      setError(res.error || 'Import failed.');
      return;
    }
    onToast(
      res.importedCount > 0
        ? `Imported ${res.importedCount} legacy redirect rule(s) into Postgres.`
        : 'All 15 legacy _redirects rules are already present in the database.',
    );
    await loadRules();
  };

  const handleToggle = async (rule: RedirectRuleRow) => {
    const res = await toggleRedirectRule(rule.id, !rule.isActive);
    if (!res.success) {
      setError(res.error || 'Toggle failed.');
      return;
    }
    setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, isActive: !r.isActive } : r)));
    onToast(`${rule.sourcePath} ${rule.isActive ? 'paused' : 'activated'}.`);
  };

  const handleDelete = async (id: string) => {
    const res = await deleteRedirectRule(id);
    setConfirmDeleteId(null);
    if (!res.success) {
      setError(res.error || 'Delete failed.');
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== id));
    onToast('Redirect rule deleted & live cache revalidated.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Action Bar & Create Form */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
              DB-Backed Live Redirect Manager ({rules.length} rules)
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Changes take effect immediately via cached middleware lookup with automatic loop &amp; chain protection—zero code deploy required.
            </p>
          </div>
          <button
            type="button"
            onClick={handleImportLegacy}
            disabled={importing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#334155',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: importing ? 'wait' : 'pointer',
            }}
          >
            {importing ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={14} />}
            <span>Import Legacy _redirects (15 rules)</span>
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: '12px', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.8rem' }}>
            {error}
          </div>
        )}
        {warning && (
          <div style={{ marginBottom: '12px', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '0.8rem', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <AlertTriangle size={15} />
            <span>{warning}</span>
          </div>
        )}

        <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1.2fr) minmax(180px, 1.2fr) 125px minmax(140px, 0.9fr) auto', gap: '10px', alignItems: 'end' }}>
          <div>
            <FieldLabelWithHelp label="Old Path (Source)" help={FIELD_HELP.redirectSource} />
            <input
              type="text"
              required
              value={sourcePath}
              onChange={(e) => setSourcePath(e.target.value)}
              placeholder="/old-page-slug"
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
            />
          </div>
          <div>
            <FieldLabelWithHelp label="New Page (Destination)" help={FIELD_HELP.redirectDestination} />
            <input
              type="text"
              required={statusCode !== 410}
              disabled={statusCode === 410}
              value={statusCode === 410 ? '' : destinationPath}
              onChange={(e) => setDestinationPath(e.target.value)}
              placeholder={statusCode === 410 ? '(Not needed for 410 Gone)' : '/new-canonical-slug/'}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: statusCode === 410 ? '#f1f5f9' : '#ffffff' }}
            />
          </div>
          <div>
            <FieldLabelWithHelp label="Type" help={FIELD_HELP.redirectHttpCode} align="center" />
            <select
              value={statusCode}
              onChange={(e) => setStatusCode(Number(e.target.value))}
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: '#ffffff' }}
            >
              <option value={301}>301 Perm</option>
              <option value={302}>302 Temp</option>
              <option value={410}>410 Gone</option>
            </select>
          </div>
          <div>
            <FieldLabelWithHelp
              label="Note (Optional)"
              align="right"
              help={{ title: 'Internal Note', whatItIs: 'Short reminder for your team explaining why this redirect was added (e.g. "Merged old BRSR guide"). Not visible to visitors.' }}
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reason..."
              style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#004E35',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: saving ? 'wait' : 'pointer',
              height: '36px',
            }}
          >
            <Plus size={14} />
            <span>{saving ? 'Saving…' : 'Add Rule'}</span>
          </button>
        </form>
      </div>

      {/* Rules Table */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
            Loading redirects…
          </div>
        ) : rules.length === 0 ? (
          <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
            No database redirect rules yet. Click <strong>Import Legacy _redirects</strong> above to migrate your 15 existing rules in one click.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '10px 16px' }}>Status</th>
                  <th style={{ padding: '10px 16px' }}>Rule (Source → Destination)</th>
                  <th style={{ padding: '10px 16px' }}>Hits</th>
                  <th style={{ padding: '10px 16px' }}>Note</th>
                  <th style={{ padding: '10px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id} style={{ borderBottom: '1px solid #f1f5f9', opacity: rule.isActive ? 1 : 0.55 }}>
                    <td style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}>
                      <InfoTooltip
                        help={{
                          title:
                            rule.statusCode === 410
                              ? '410 Gone (Permanently Removed)'
                              : rule.statusCode === 302
                                ? '302 Temporary Redirect'
                                : '301 Permanent Redirect',
                          whatItIs:
                            rule.statusCode === 410
                              ? 'Tells Google & visitors this page was intentionally retired and should be removed from search results.'
                              : rule.statusCode === 302
                                ? 'Temporarily forwards visitors without permanently transferring Google rankings.'
                                : 'Permanently forwards visitors and transfers Google SEO authority to the new destination URL.',
                        }}
                      >
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor:
                              rule.statusCode === 410 ? '#fef2f2' : rule.statusCode === 302 ? '#eff6ff' : '#ecfdf5',
                            color:
                              rule.statusCode === 410 ? '#b91c1c' : rule.statusCode === 302 ? '#1d4ed8' : '#065f46',
                          }}
                        >
                          {rule.statusCode === 410 ? '410 Gone' : rule.statusCode === 302 ? '302 Temp' : '301 Perm'}
                        </span>
                      </InfoTooltip>
                    </td>
                    <td style={{ padding: '11px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <code style={{ fontWeight: 700, color: '#0f172a' }}>{rule.sourcePath}</code>
                        {rule.statusCode !== 410 && (
                          <>
                            <ArrowRight size={13} color="#94a3b8" />
                            <code style={{ color: '#004E35', fontWeight: 600 }}>{rule.destinationPath}</code>
                          </>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '11px 16px', fontWeight: 700, color: '#334155' }}>{rule.hitCount}</td>
                    <td style={{ padding: '11px 16px', color: '#64748b' }}>{rule.note || '—'}</td>
                    <td style={{ padding: '11px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleToggle(rule)}
                          title={rule.isActive ? 'Pause redirect' : 'Activate redirect'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 9px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: rule.isActive ? '#065f46' : '#64748b',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {rule.isActive ? <CheckCircle2 size={12} /> : <Power size={12} />}
                          <span>{rule.isActive ? 'Active' : 'Paused'}</span>
                        </button>

                        {confirmDeleteId === rule.id ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(rule.id)}
                            style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#dc2626', color: '#ffffff', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rule.id)}
                            style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                            title="Delete rule"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
