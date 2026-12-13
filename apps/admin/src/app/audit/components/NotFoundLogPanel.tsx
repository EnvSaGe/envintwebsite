'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CornerUpRight, Ban, EyeOff, RotateCcw, Bot, User } from 'lucide-react';
import { listNotFoundLogs, resolveNotFoundLog, type NotFoundLogRow } from '../link-actions';
import { InfoTooltip } from './FieldTooltip';
import { FIELD_HELP } from './audit-help-copy';

interface NotFoundLogPanelProps {
  onToast: (msg: string) => void;
}

export function NotFoundLogPanel({ onToast }: NotFoundLogPanelProps) {
  const [logs, setLogs] = useState<NotFoundLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [destInputs, setDestInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const res = await listNotFoundLogs();
    if (res.success) setLogs(res.logs);
    else setError(res.error || 'Could not load 404 logs.');
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleAction = async (
    row: NotFoundLogRow,
    action: 'redirect_301' | 'gone_410' | 'ignore' | 'reopen',
  ) => {
    setBusyId(row.id);
    setError(null);
    const destinationPath = (destInputs[row.id] || '/').trim();
    const res = await resolveNotFoundLog({
      logId: row.id,
      path: row.path,
      action,
      destinationPath,
    });
    setBusyId(null);
    if (!res.success) {
      setError(res.error || 'Action failed.');
      return;
    }
    onToast(
      action === 'redirect_301'
        ? `Created 301 redirect ${row.path} → ${destinationPath}`
        : action === 'gone_410'
          ? `Marked ${row.path} as 410 Gone.`
          : `Updated status for ${row.path}.`,
    );
    await loadLogs();
  };

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center' }}>
          <span>Live 404 Hit Log ({logs.filter((l) => l.status === 'OPEN').length} open)</span>
          <InfoTooltip help={FIELD_HELP.notFoundActions} />
        </h3>
        <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
          Real missed URLs hit by visitors and search/AI crawlers on envintglobal.com (scanner noise like wp-admin / .php is automatically filtered out).
        </p>
      </div>

      {error && (
        <div style={{ margin: '12px 20px', padding: '9px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.8rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
          Loading 404 logs…
        </div>
      ) : logs.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
          Zero 404 hits logged yet. Whenever a visitor or crawler hits a missing URL on the live site, it will appear here for 1-click redirect resolution.
        </div>
      ) : (
        <div>
          {logs.map((row, idx) => (
            <div
              key={row.id}
              style={{
                padding: '14px 20px',
                borderBottom: idx < logs.length - 1 ? '1px solid #f1f5f9' : 'none',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '14px',
                flexWrap: 'wrap',
                opacity: row.status === 'OPEN' ? 1 : 0.65,
              }}
            >
              <div style={{ flex: 1, minWidth: '250px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      backgroundColor:
                        row.status === 'OPEN' ? '#fef2f2' : row.status === 'RESOLVED' ? '#ecfdf5' : '#f1f5f9',
                      color:
                        row.status === 'OPEN' ? '#b91c1c' : row.status === 'RESOLVED' ? '#065f46' : '#64748b',
                    }}
                  >
                    {row.status}
                  </span>
                  <code style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>{row.path}</code>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#2F7ABE' }}>
                    {row.hitCount} hit{row.hitCount === 1 ? '' : 's'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.72rem', color: '#64748b' }}>
                    {row.isBot ? <Bot size={12} /> : <User size={12} />}
                    {row.isBot ? 'Bot' : 'Visitor'}
                  </span>
                </div>
                <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '4px' }}>
                  Last seen {new Date(row.lastSeenAt).toLocaleString()}
                  {row.sampleReferrer ? ` · Referrer: ${row.sampleReferrer.slice(0, 80)}` : ''}
                </div>
              </div>

              {row.status === 'OPEN' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    value={destInputs[row.id] ?? '/'}
                    onChange={(e) => setDestInputs((p) => ({ ...p, [row.id]: e.target.value }))}
                    placeholder="/target-path/"
                    style={{ width: '180px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                  />
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => handleAction(row, 'redirect_301')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 11px', borderRadius: '7px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <CornerUpRight size={12} />
                    <span>301 Redirect</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => handleAction(row, 'gone_410')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '7px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <Ban size={12} />
                    <span>410 Gone</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => handleAction(row, 'ignore')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#64748b', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    <EyeOff size={12} />
                    <span>Ignore</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => handleAction(row, 'reopen')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <RotateCcw size={12} />
                  <span>Reopen</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
