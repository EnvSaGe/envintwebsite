'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { AlertCircle, CheckCircle2, RefreshCw, FileSearch, Link2, Bot, Globe2, Cpu } from 'lucide-react';
import {
  DEFAULT_LLMS_CONFIG,
  DEFAULT_ORGANIZATION_SCHEMA_CONFIG,
  DEFAULT_ROBOTS_CONFIG,
  type IndexNowConfig,
  type LlmsConfig,
  type OrganizationSchemaConfig,
  type RobotsConfig,
} from '@envint/shared';
import {
  loadInitialAuditWorkspace,
  runContentHealthAudit,
  type AuditHistoryPoint,
  type AuditReferenceCatalog,
  type AuditReport,
} from './actions';
import { loadSeoGlobalSettings } from './aeo-geo-actions';
import { AuditHeaderScores, type CommandTabId } from './components/AuditHeaderScores';
import { AuditPlaybookBanner } from './components/AuditPlaybookBanner';
import { OnPageSeoTab } from './components/OnPageSeoTab';
import { LinksAndRedirectsTab } from './components/LinksAndRedirectsTab';
import { AeoSchemaTab } from './components/AeoSchemaTab';
import { GeoAiVisibilityTab } from './components/GeoAiVisibilityTab';
import { TechnicalHistoryTab } from './components/TechnicalHistoryTab';

export default function ContentAuditCommandCenterPage() {
  const [activeTab, setActiveTab] = useState<CommandTabId>('seo');
  const [report, setReport] = useState<AuditReport | null>(null);
  const [history, setHistory] = useState<AuditHistoryPoint[]>([]);
  const [catalog, setCatalog] = useState<AuditReferenceCatalog>({
    categories: [],
    sectors: [],
    themes: [],
    services: [],
    teamMembers: [],
  });
  const [llmsConfig, setLlmsConfig] = useState<LlmsConfig>(DEFAULT_LLMS_CONFIG);
  const [robotsConfig, setRobotsConfig] = useState<RobotsConfig>(DEFAULT_ROBOTS_CONFIG);
  const [orgSchema, setOrgSchema] = useState<OrganizationSchemaConfig>(DEFAULT_ORGANIZATION_SCHEMA_CONFIG);
  const [indexNowConfig, setIndexNowConfig] = useState<IndexNowConfig>({ key: '', autoPing: false });

  const [initialLoading, setInitialLoading] = useState(true);
  const [runningAudit, setRunningAudit] = useState(false);
  // Default collapsed on page load / revisit; auto-expands right after freshly running an audit
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [focusedAeoItemId, setFocusedAeoItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 5000);
  }, []);

  const runFullAudit = useCallback(
    async (successBanner?: string) => {
      setRunningAudit(true);
      setError(null);
      const res = await runContentHealthAudit();
      if (res.success && res.report) {
        setReport(res.report);
        if (res.history) setHistory(res.history);
        setSummaryExpanded(true);
        if (successBanner) showToast(successBanner);
      } else {
        setError(res.error || 'Could not run full site audit.');
      }
      setRunningAudit(false);
    },
    [showToast],
  );

  // Instant initial load from persisted `audit_runs` + global SEO settings (Neon compute friendly!)
  useEffect(() => {
    let active = true;
    (async () => {
      setInitialLoading(true);
      const [ws, globalRes] = await Promise.all([
        loadInitialAuditWorkspace(),
        loadSeoGlobalSettings(),
      ]);
      if (!active) return;

      if (ws.success) {
        setReport(ws.report);
        setHistory(ws.history);
        setCatalog(ws.catalog);
      } else if (ws.error) {
        setError(ws.error);
      }

      if (globalRes.success && globalRes.settings) {
        setLlmsConfig(globalRes.settings.llms);
        setRobotsConfig(globalRes.settings.robots);
        setOrgSchema(globalRes.settings.organization);
        setIndexNowConfig(globalRes.settings.indexNow);
      }

      setInitialLoading(false);

      // If no audit has ever been persisted yet, automatically trigger the first baseline run
      if (ws.success && !ws.report) {
        runFullAudit('Initial baseline SEO, Links, AEO & GEO audit completed and saved.');
      }
    })();

    return () => {
      active = false;
    };
  }, [runFullAudit]);

  const handleSavedAndRefresh = useCallback(
    (msg: string) => {
      showToast(msg);
      runFullAudit();
    },
    [showToast, runFullAudit],
  );

  const handleJumpToAeoItem = useCallback((itemId: string) => {
    setFocusedAeoItemId(itemId);
    setActiveTab('aeo');
  }, []);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/audit" />

      <main style={{ flex: 1, padding: '28px 34px', width: '100%', minWidth: 0 }}>
        <AuditHeaderScores
          report={report}
          running={runningAudit}
          activeTab={activeTab}
          summaryExpanded={summaryExpanded}
          onToggleSummary={() => setSummaryExpanded((prev) => !prev)}
          onSelectTab={setActiveTab}
          onRunAudit={() => runFullAudit('Full site audit completed and snapshot saved.')}
        />

        <AuditPlaybookBanner
          report={report}
          open={playbookOpen}
          onToggle={() => setPlaybookOpen((prev) => !prev)}
          onSelectTab={setActiveTab}
        />

        {toast && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              padding: '11px 16px',
              borderRadius: '10px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              marginBottom: '16px',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={16} />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '12px 16px',
              borderRadius: '10px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              marginBottom: '16px',
              fontSize: '0.86rem',
            }}
          >
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Clean Plain-English Tab Bar */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            borderBottom: '1px solid #e2e8f0',
            marginBottom: '18px',
            paddingBottom: '12px',
          }}
          role="tablist"
          aria-label="Website Health and Search Tabs"
        >
          {(
            [
              {
                id: 'seo',
                label: '1. Search Basics (SEO)',
                hint: 'Titles, descriptions & headings',
                icon: FileSearch,
                badge: report ? report.summary.missingSeoCount : null,
              },
              {
                id: 'links',
                label: '2. Links & 404s',
                hint: 'Dead links & redirects',
                icon: Link2,
                badge: report ? report.summary.brokenLinksCount + report.summary.open404Count : null,
              },
              {
                id: 'aeo',
                label: '3. AI Answers & FAQs',
                hint: 'Quick answers & JSON-LD',
                icon: Bot,
                badge: report ? report.summary.missingAeoCount : null,
              },
              {
                id: 'geo',
                label: '4. AI Visibility (GEO)',
                hint: 'ChatGPT, llms.txt & authors',
                icon: Globe2,
                badge: null,
              },
              {
                id: 'technical',
                label: '5. Search Console & Indexing',
                hint: 'Google/Bing data, media & history',
                icon: Cpu,
                badge: null,
              },
            ] as Array<{ id: CommandTabId; label: string; hint: string; icon: typeof FileSearch; badge: number | null }>
          ).map((t) => {
            const active = activeTab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 14px',
                  borderRadius: '10px',
                  border: active ? '1px solid #004E35' : '1px solid #e2e8f0',
                  backgroundColor: active ? '#004E35' : '#ffffff',
                  color: active ? '#ffffff' : '#334155',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textAlign: 'left',
                  boxShadow: active ? '0 3px 10px rgba(0, 78, 53, 0.16)' : 'none',
                }}
              >
                <Icon size={15} color={active ? '#8FD3FF' : '#64748b'} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>{t.label}</span>
                    {t.badge !== null && t.badge > 0 && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          backgroundColor: active ? 'rgba(255,255,255,0.2)' : '#fef3c7',
                          color: active ? '#ffffff' : '#92400e',
                        }}
                      >
                        {t.badge}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 500, color: active ? 'rgba(255,255,255,0.78)' : '#64748b', marginTop: '1px' }}>
                    {t.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Tab Surface */}
        {initialLoading || (!report && runningAudit) ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '56px 24px',
              textAlign: 'center',
              color: '#475569',
              fontSize: '0.92rem',
            }}
          >
            <RefreshCw size={22} color="#004E35" style={{ animation: 'spin 1s linear infinite', marginBottom: '10px' }} />
            <div style={{ fontWeight: 700, color: '#0f172a' }}>
              {runningAudit
                ? 'Running full SEO, Links, AEO, GEO & Technical site audit…'
                : 'Loading saved audit workspace…'}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>
              Scanning Pages, Insights, Case Studies, Services, Team Members, Redirects, AI Bot Telemetry &amp; Sitemap.
            </div>
          </div>
        ) : !report ? (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '48px', textAlign: 'center' }}>
            <p style={{ color: '#475569', marginBottom: '14px' }}>No audit snapshot loaded yet.</p>
            <button
              type="button"
              onClick={() => runFullAudit('Full site audit completed.')}
              style={{ padding: '10px 18px', borderRadius: '9px', border: 'none', backgroundColor: '#004E35', color: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
            >
              Run First Full Site Audit
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'seo' && (
              <OnPageSeoTab
                items={report.items}
                catalog={catalog}
                onRefreshAudit={handleSavedAndRefresh}
              />
            )}

            {activeTab === 'links' && (
              <LinksAndRedirectsTab
                items={report.items}
                externalLinks={report.externalLinks}
                open404Count={report.summary.open404Count}
                activeRedirectsCount={report.summary.activeRedirectsCount}
                onRefreshAudit={handleSavedAndRefresh}
                onToast={showToast}
              />
            )}

            {activeTab === 'aeo' && (
              <AeoSchemaTab
                items={report.items}
                orgSchema={orgSchema}
                focusedItemId={focusedAeoItemId}
                onRefreshAudit={handleSavedAndRefresh}
                onOrgSaved={setOrgSchema}
              />
            )}

            {activeTab === 'geo' && (
              <GeoAiVisibilityTab
                items={report.items}
                telemetry={report.geoTelemetry}
                endpoints={report.endpoints}
                catalog={catalog}
                llmsConfig={llmsConfig}
                robotsConfig={robotsConfig}
                onLlmsSaved={(next, msg) => {
                  setLlmsConfig(next);
                  showToast(msg);
                }}
                onRobotsSaved={(next, msg) => {
                  setRobotsConfig(next);
                  showToast(msg);
                }}
                onJumpToTab={setActiveTab}
                onJumpToAeoItem={handleJumpToAeoItem}
                onRefreshAudit={handleSavedAndRefresh}
              />
            )}

            {activeTab === 'technical' && (
              <TechnicalHistoryTab
                report={report}
                history={history}
                catalog={catalog}
                indexNowConfig={indexNowConfig}
                onIndexNowChange={setIndexNowConfig}
                onRefreshAudit={handleSavedAndRefresh}
                onToast={showToast}
              />
            )}
          </>
        )}
      </main>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
