'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Sidebar } from '@/components/Sidebar';
import {
  getLeadSubmissions,
  toggleLeadProcessed,
  deleteLeadSubmission,
  updateLeadPipelineAction,
  addLeadNoteAction,
  deleteLeadNoteAction,
  type LeadSubmissionItem,
  type LeadAiTriage,
  type LeadPipelineStage,
} from './actions';
import {
  Inbox,
  Mail,
  Search,
  RefreshCw,
  Download,
  CheckCircle2,
  Clock,
  Trash2,
  Building2,
  MapPin,
  Phone,
  Tag,
  X,
  ExternalLink,
  AlertCircle,
  Users,
  MessageSquare,
  Sparkles,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Briefcase,
  UserCheck,
  StickyNote,
  Plus,
} from 'lucide-react';

const PIPELINE_STAGES: Array<{
  id: LeadPipelineStage;
  label: string;
  bg: string;
  color: string;
  border: string;
}> = [
  { id: 'NEW', label: 'New', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  { id: 'CONTACTED', label: 'Contacted', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  { id: 'QUALIFIED', label: 'Qualified', bg: '#f3e8ff', color: '#7e22ce', border: '#d8b4fe' },
  { id: 'PROPOSAL_SENT', label: 'Proposal Sent', bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd' },
  { id: 'WON', label: 'Won', bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  { id: 'LOST', label: 'Closed / Lost', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
];

function getStageMeta(stage: LeadPipelineStage) {
  return PIPELINE_STAGES.find((s) => s.id === stage) || PIPELINE_STAGES[0];
}

type FilterTab = 'ALL' | 'CONTACT' | 'NEWSLETTER_ESQ' | 'EVENT_GBC' | 'PENDING';

const FORM_TYPE_META: Record<string, { label: string; bg: string; color: string; border: string }> = {
  CONTACT: { label: 'Contact Inquiry', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  NEWSLETTER_ESQ: { label: 'Newsletter', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
  EVENT_GBC: { label: 'GBC Event', bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff' },
};

function getFormMeta(formType: string) {
  return (
    FORM_TYPE_META[formType] || {
      label: formType,
      bg: '#f1f5f9',
      color: '#475569',
      border: '#cbd5e1',
    }
  );
}

function escapeCsvCell(value: string | null | undefined): string {
  const raw = String(value ?? '');
  // Prevent CSV formula injection in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function LeadsPage() {
  const [leads, setLeads] = useState<LeadSubmissionItem[]>([]);
  const [teamOptions, setTeamOptions] = useState<string[]>([]);
  const [userRole, setUserRole] = useState<'super_admin' | 'editor'>('editor');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [stageFilter, setStageFilter] = useState<LeadPipelineStage | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLead, setSelectedLead] = useState<LeadSubmissionItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assigneeDraft, setAssigneeDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [pipelineSaving, setPipelineSaving] = useState(false);
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [copiedDraft, setCopiedDraft] = useState(false);

  useEffect(() => {
    setTriageError(null);
    setCopiedDraft(false);
    setNoteDraft('');
    setAssigneeDraft(selectedLead?.pipeline?.assignee || '');
    if (selectedLead?.aiTriage) {
      setDraftSubject(selectedLead.aiTriage.draftReplySubject || '');
      setDraftBody(selectedLead.aiTriage.draftReplyBody || '');
    } else {
      setDraftSubject('');
      setDraftBody('');
    }
  }, [selectedLead?.id, selectedLead?.aiTriage?.analyzedAt]);

  const handleStageChange = async (lead: LeadSubmissionItem, nextStage: LeadPipelineStage) => {
    setBusyId(lead.id);
    setPipelineSaving(true);
    const res = await updateLeadPipelineAction(lead.id, { stage: nextStage });
    if (res.success && res.pipeline) {
      const updatedPipeline = res.pipeline;
      const nextProcessed = res.isProcessed ?? lead.isProcessed;
      setLeads((prev) =>
        prev.map((item) =>
          item.id === lead.id
            ? { ...item, pipeline: updatedPipeline, isProcessed: nextProcessed }
            : item,
        ),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id
          ? { ...prev, pipeline: updatedPipeline, isProcessed: nextProcessed }
          : prev,
      );
    } else if (res.error) {
      setError(res.error);
    }
    setBusyId(null);
    setPipelineSaving(false);
  };

  const handleSaveAssignee = async (lead: LeadSubmissionItem, nextAssignee: string) => {
    setPipelineSaving(true);
    const res = await updateLeadPipelineAction(lead.id, { assignee: nextAssignee || null });
    if (res.success && res.pipeline) {
      const updatedPipeline = res.pipeline;
      setLeads((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, pipeline: updatedPipeline } : item)),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id ? { ...prev, pipeline: updatedPipeline } : prev,
      );
    } else if (res.error) {
      setError(res.error);
    }
    setPipelineSaving(false);
  };

  const handleAddNote = async (lead: LeadSubmissionItem) => {
    if (!noteDraft.trim()) return;
    setPipelineSaving(true);
    const res = await addLeadNoteAction(lead.id, noteDraft);
    if (res.success && res.pipeline) {
      const updatedPipeline = res.pipeline;
      setLeads((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, pipeline: updatedPipeline } : item)),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id ? { ...prev, pipeline: updatedPipeline } : prev,
      );
      setNoteDraft('');
    } else if (res.error) {
      setError(res.error);
    }
    setPipelineSaving(false);
  };

  const handleDeleteNote = async (lead: LeadSubmissionItem, noteId: string) => {
    setPipelineSaving(true);
    const res = await deleteLeadNoteAction(lead.id, noteId);
    if (res.success && res.pipeline) {
      const updatedPipeline = res.pipeline;
      setLeads((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, pipeline: updatedPipeline } : item)),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id ? { ...prev, pipeline: updatedPipeline } : prev,
      );
    } else if (res.error) {
      setError(res.error);
    }
    setPipelineSaving(false);
  };

  const handleRunLeadTriage = async (lead: LeadSubmissionItem, forceRefresh = false) => {
    setTriageLoading(true);
    setTriageError(null);
    try {
      const res = await fetch('/api/ai/lead-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.id, forceRefresh }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      const triage = json.triage as LeadAiTriage;
      setLeads((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, aiTriage: triage } : item)),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id ? { ...prev, aiTriage: triage } : prev,
      );
      setDraftSubject(triage.draftReplySubject || '');
      setDraftBody(triage.draftReplyBody || '');
    } catch (err: any) {
      setTriageError(err?.message || 'Failed to analyze lead with AI.');
    } finally {
      setTriageLoading(false);
    }
  };

  const getUrgencyStyle = (urgency: LeadAiTriage['urgency']) => {
    if (urgency === 'High') {
      return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
    }
    if (urgency === 'Medium') {
      return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
    }
    return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  };

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getLeadSubmissions();
    if (res.success) {
      setLeads(res.leads);
      setTeamOptions(res.teamOptions || []);
      if (res.role) setUserRole(res.role);
    } else {
      setError(res.error || 'Could not load leads.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const counts = useMemo(() => {
    let contact = 0;
    let newsletter = 0;
    let gbc = 0;
    let pending = 0;
    for (const lead of leads) {
      if (lead.formType === 'CONTACT') contact++;
      else if (lead.formType === 'NEWSLETTER_ESQ') newsletter++;
      else if (lead.formType === 'EVENT_GBC') gbc++;
      if (!lead.isProcessed) pending++;
    }
    return { total: leads.length, contact, newsletter, gbc, pending };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (activeTab === 'PENDING' && lead.isProcessed) return false;
      if (activeTab !== 'ALL' && activeTab !== 'PENDING' && lead.formType !== activeTab) {
        return false;
      }
      if (stageFilter !== 'ALL' && lead.pipeline?.stage !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (lead.fullName || '').toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        (lead.company || '').toLowerCase().includes(q) ||
        (lead.category || '').toLowerCase().includes(q) ||
        (lead.location || '').toLowerCase().includes(q) ||
        (lead.pipeline?.assignee || '').toLowerCase().includes(q) ||
        (lead.message || '').toLowerCase().includes(q)
      );
    });
  }, [leads, activeTab, stageFilter, searchQuery]);

  const handleToggleProcessed = async (lead: LeadSubmissionItem) => {
    setBusyId(lead.id);
    const nextState = !lead.isProcessed;
    const res = await toggleLeadProcessed(lead.id, nextState);
    if (res.success) {
      setLeads((prev) =>
        prev.map((item) =>
          item.id === lead.id
            ? { ...item, isProcessed: nextState, pipeline: res.pipeline || item.pipeline }
            : item,
        ),
      );
      setSelectedLead((prev) =>
        prev && prev.id === lead.id
          ? { ...prev, isProcessed: nextState, pipeline: res.pipeline || prev.pipeline }
          : prev,
      );
    } else if (res.error) {
      setError(res.error);
    }
    setBusyId(null);
  };

  const handleDelete = async (lead: LeadSubmissionItem) => {
    if (!window.confirm(`Delete submission from ${lead.email}? This cannot be undone.`)) {
      return;
    }
    setBusyId(lead.id);
    const res = await deleteLeadSubmission(lead.id);
    if (res.success) {
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      if (selectedLead?.id === lead.id) setSelectedLead(null);
    } else if (res.error) {
      setError(res.error);
    }
    setBusyId(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Pipeline Stage',
      'Assignee',
      'Status',
      'Form Type',
      'Full Name',
      'Email',
      'Phone',
      'Company',
      'Location',
      'Category',
      'AI Service Area',
      'AI Urgency',
      'AI Fit Score',
      'Internal Notes',
      'Message',
    ];
    const rows = filteredLeads.map((l) => [
      escapeCsvCell(l.createdAt),
      escapeCsvCell(getStageMeta(l.pipeline?.stage || 'NEW').label),
      escapeCsvCell(l.pipeline?.assignee || ''),
      escapeCsvCell(l.isProcessed ? 'Handled' : 'Pending'),
      escapeCsvCell(getFormMeta(l.formType).label),
      escapeCsvCell(l.fullName),
      escapeCsvCell(l.email),
      escapeCsvCell(l.phone),
      escapeCsvCell(l.company),
      escapeCsvCell(l.location),
      escapeCsvCell(l.category),
      escapeCsvCell(l.aiTriage?.serviceArea || ''),
      escapeCsvCell(l.aiTriage?.urgency || ''),
      escapeCsvCell(l.aiTriage ? `${l.aiTriage.fitScore}/10` : ''),
      escapeCsvCell((l.pipeline?.notes || []).map((n) => `[${n.author}] ${n.text}`).join(' | ')),
      escapeCsvCell(l.message),
    ]);
    const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `envint-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildMailtoHref = (
    lead: LeadSubmissionItem,
    customSubject?: string,
    customBody?: string,
  ) => {
    const rawSubject =
      customSubject?.trim() ||
      `Re: ${lead.category ? `${lead.category} — ` : ''}Your Inquiry with Envint`;
    const greeting = lead.fullName ? `Hi ${lead.fullName},\n\n` : 'Hello,\n\n';
    const rawBody =
      customBody?.trim() ||
      `${greeting}Thank you for reaching out to Envint.\n\nBest regards,\nEnvint Team`;
    // Keep mailto body safely under cross-OS URL limits (~1600 raw chars)
    const safeBody = rawBody.length > 1600 ? `${rawBody.slice(0, 1590)}...` : rawBody;
    return `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(rawSubject)}&body=${encodeURIComponent(safeBody)}`;
  };

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'ALL', label: 'All Submissions', count: counts.total },
    { id: 'CONTACT', label: 'Contact (/connect)', count: counts.contact },
    { id: 'NEWSLETTER_ESQ', label: 'Newsletter', count: counts.newsletter },
    { id: 'EVENT_GBC', label: 'GBC Event', count: counts.gbc },
    { id: 'PENDING', label: 'Pending Review', count: counts.pending },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <Sidebar currentPath="/leads" />

      <main style={{ flex: 1, padding: '32px 36px', width: '100%', minWidth: 0 }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '28px',
          }}
        >
          <div>
            <h1
              style={{
                fontSize: '1.75rem',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                color: '#0f172a',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <Inbox size={26} color="#3079bd" />
              <span>Leads &amp; Inquiries</span>
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.92rem', margin: '4px 0 0' }}>
              Review contact form submissions from <code>/connect/</code>, newsletter signups, and event inquiries.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={fetchLeads}
              disabled={loading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontSize: '0.86rem',
                fontWeight: 600,
                cursor: loading ? 'wait' : 'pointer',
              }}
            >
              <RefreshCw size={15} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLeads.length === 0}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#004E35',
                color: '#ffffff',
                fontSize: '0.86rem',
                fontWeight: 600,
                cursor: filteredLeads.length === 0 ? 'not-allowed' : 'pointer',
                opacity: filteredLeads.length === 0 ? 0.6 : 1,
              }}
            >
              <Download size={15} />
              <span>Export CSV ({filteredLeads.length})</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              padding: '12px 16px',
              borderRadius: '10px',
              marginBottom: '20px',
              fontSize: '0.88rem',
            }}
          >
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Summary KPI Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '16px',
            marginBottom: '24px',
          }}
        >
          {[
            { label: 'Total Submissions', value: counts.total, icon: Inbox, color: '#3079bd' },
            { label: 'Pending Review', value: counts.pending, icon: Clock, color: '#d97706' },
            { label: 'Contact Inquiries', value: counts.contact, icon: MessageSquare, color: '#004E35' },
            { label: 'Newsletter Signups', value: counts.newsletter, icon: Users, color: '#45b653' },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '18px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>
                    {card.label}
                  </div>
                  <div
                    style={{
                      fontSize: '1.65rem',
                      fontWeight: 800,
                      color: '#0f172a',
                      marginTop: '4px',
                    }}
                  >
                    {loading ? '—' : card.value}
                  </div>
                </div>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    backgroundColor: `${card.color}15`,
                    color: card.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={20} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Bar + Search */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '14px 18px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: active ? '1px solid #3079bd' : '1px solid #e2e8f0',
                      backgroundColor: active ? '#eff6ff' : '#ffffff',
                      color: active ? '#1d4ed8' : '#475569',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>{tab.label}</span>
                    <span
                      style={{
                        backgroundColor: active ? '#dbeafe' : '#f1f5f9',
                        color: active ? '#1e40af' : '#64748b',
                        padding: '1px 7px',
                        borderRadius: '999px',
                        fontSize: '0.74rem',
                      }}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as LeadPipelineStage | 'ALL')}
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#334155',
                  backgroundColor: '#ffffff',
                }}
              >
                <option value="ALL">All Stages</option>
                {PIPELINE_STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>

              <div style={{ position: 'relative', minWidth: '230px', flex: '0 1 280px' }}>
                <Search
                  size={15}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, company, owner..."
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 34px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    color: '#0f172a',
                    outline: 'none',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '0.92rem' }}>
              Loading lead submissions...
            </div>
          ) : filteredLeads.length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#64748b', fontSize: '0.92rem' }}>
              No submissions match the current filter.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Pipeline Stage</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Type</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Contact</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Organization &amp; Topic</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Message</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600 }}>Received</th>
                    <th style={{ padding: '12px 16px', color: '#475569', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => {
                    const meta = getFormMeta(lead.formType);
                    const isBusy = busyId === lead.id;
                    return (
                      <tr
                        key={lead.id}
                        className="admin-table-row"
                        onClick={() => setSelectedLead(lead)}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: lead.isProcessed ? '#ffffff' : '#fffdf5',
                          cursor: 'pointer',
                        }}
                      >
                        <td
                          style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(() => {
                            const st = getStageMeta(lead.pipeline?.stage || 'NEW');
                            const noteCount = lead.pipeline?.notes?.length || 0;
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                                <select
                                  value={lead.pipeline?.stage || 'NEW'}
                                  disabled={isBusy}
                                  onChange={(e) => handleStageChange(lead, e.target.value as LeadPipelineStage)}
                                  style={{
                                    padding: '3px 8px',
                                    borderRadius: '999px',
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    backgroundColor: st.bg,
                                    color: st.color,
                                    border: `1px solid ${st.border}`,
                                    cursor: isBusy ? 'wait' : 'pointer',
                                    outline: 'none',
                                  }}
                                >
                                  {PIPELINE_STAGES.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {(lead.pipeline?.assignee || noteCount > 0) && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: '#64748b' }}>
                                    {lead.pipeline?.assignee && (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600, color: '#334155' }}>
                                        <UserCheck size={10} color="#004E35" />
                                        {lead.pipeline.assignee}
                                      </span>
                                    )}
                                    {noteCount > 0 && (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                        <StickyNote size={10} />
                                        {noteCount}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              backgroundColor: meta.bg,
                              color: meta.color,
                              border: `1px solid ${meta.border}`,
                            }}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>
                            {lead.fullName || '—'}
                          </div>
                          <div style={{ color: '#3079bd', fontSize: '0.8rem', marginTop: '2px' }}>
                            {lead.email}
                          </div>
                          {lead.phone && (
                            <div style={{ color: '#64748b', fontSize: '0.76rem', marginTop: '2px' }}>
                              {lead.phone}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ color: '#1e293b', fontWeight: 500 }}>
                            {lead.company || '—'}
                          </div>
                          {lead.category && (
                            <div style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '2px' }}>
                              {lead.category}
                            </div>
                          )}
                          {lead.aiTriage && (() => {
                            const u = getUrgencyStyle(lead.aiTriage.urgency);
                            return (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' }}>
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 600,
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: '#ecfdf5',
                                    color: '#065f46',
                                    border: '1px solid #a7f3d0',
                                  }}
                                >
                                  {lead.aiTriage.serviceArea}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: u.bg,
                                    color: u.color,
                                    border: `1px solid ${u.border}`,
                                  }}
                                >
                                  {lead.aiTriage.urgency} · {lead.aiTriage.fitScore}/10
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                        <td
                          style={{
                            padding: '12px 16px',
                            maxWidth: '420px',
                            color: '#475569',
                          }}
                        >
                          <div
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {lead.message || '—'}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', color: '#64748b', fontSize: '0.8rem' }}>
                          {formatDateTime(lead.createdAt)}
                        </td>
                        <td
                          style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLead(lead);
                                if (!lead.aiTriage) {
                                  void handleRunLeadTriage(lead, false);
                                }
                              }}
                              title={lead.aiTriage ? 'View AI Triage & Draft Reply' : 'Run AI Triage & Draft Reply'}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '30px',
                                height: '30px',
                                borderRadius: '6px',
                                border: lead.aiTriage ? '1px solid #a7f3d0' : '1px solid #cbd5e1',
                                backgroundColor: lead.aiTriage ? '#ecfdf5' : '#ffffff',
                                color: '#004E35',
                                cursor: 'pointer',
                              }}
                            >
                              <Sparkles size={14} />
                            </button>
                            <a
                              href={buildMailtoHref(
                                lead,
                                lead.aiTriage?.draftReplySubject,
                                lead.aiTriage?.draftReplyBody,
                              )}
                              title="Reply via Email"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '30px',
                                height: '30px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#3079bd',
                              }}
                            >
                              <Mail size={14} />
                            </a>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleProcessed(lead)}
                              title={lead.isProcessed ? 'Mark as Pending' : 'Mark as Handled'}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '30px',
                                height: '30px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: lead.isProcessed ? '#f0fdf4' : '#ffffff',
                                color: lead.isProcessed ? '#15803d' : '#64748b',
                                cursor: isBusy ? 'wait' : 'pointer',
                              }}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                            {userRole === 'super_admin' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(lead)}
                                title="Delete Submission"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecaca',
                                  backgroundColor: '#fff5f5',
                                  color: '#dc2626',
                                  cursor: isBusy ? 'wait' : 'pointer',
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Detail Modal */}
      {selectedLead && (
        <div
          onClick={() => setSelectedLead(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div
              style={{
                padding: '18px 22px',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                  {selectedLead.fullName || selectedLead.email}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                  {getFormMeta(selectedLead.formType).label} • {formatDateTime(selectedLead.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#64748b',
                  padding: '4px',
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '14px',
                  fontSize: '0.86rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                  <Mail size={15} color="#3079bd" />
                  <a href={buildMailtoHref(selectedLead)} style={{ color: '#3079bd', fontWeight: 600 }}>
                    {selectedLead.email}
                  </a>
                </div>
                {selectedLead.phone && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                    <Phone size={15} color="#64748b" />
                    <span>{selectedLead.phone}</span>
                  </div>
                )}
                {selectedLead.company && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                    <Building2 size={15} color="#64748b" />
                    <span>{selectedLead.company}</span>
                  </div>
                )}
                {selectedLead.location && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                    <MapPin size={15} color="#64748b" />
                    <span>{selectedLead.location}</span>
                  </div>
                )}
                {selectedLead.category && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                    <Tag size={15} color="#64748b" />
                    <span>{selectedLead.category}</span>
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', marginBottom: '6px' }}>
                  Message
                </div>
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '14px',
                    fontSize: '0.9rem',
                    lineHeight: 1.6,
                    color: '#1e293b',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {selectedLead.message || 'No message provided.'}
                </div>
              </div>

              {/* Pipeline Stage, Team Owner & Internal Notes */}
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <UserCheck size={15} color="#004E35" />
                    <span>Pipeline Stage &amp; Owner</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="text"
                      list="envint-team-assignees"
                      value={assigneeDraft}
                      onChange={(e) => setAssigneeDraft(e.target.value)}
                      placeholder="Assign to team member..."
                      style={{
                        padding: '5px 9px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.78rem',
                        backgroundColor: '#ffffff',
                        width: '190px',
                      }}
                    />
                    <datalist id="envint-team-assignees">
                      {teamOptions.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    <button
                      type="button"
                      disabled={pipelineSaving}
                      onClick={() => handleSaveAssignee(selectedLead, assigneeDraft)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: pipelineSaving ? 'wait' : 'pointer',
                      }}
                    >
                      Assign
                    </button>
                  </div>
                </div>

                {/* Stage Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {PIPELINE_STAGES.map((st) => {
                    const active = (selectedLead.pipeline?.stage || 'NEW') === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={pipelineSaving}
                        onClick={() => handleStageChange(selectedLead, st.id)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: pipelineSaving ? 'wait' : 'pointer',
                          backgroundColor: active ? st.bg : '#ffffff',
                          color: active ? st.color : '#64748b',
                          border: active ? `1.5px solid ${st.color}` : '1px solid #cbd5e1',
                        }}
                      >
                        {active ? '● ' : ''}
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                {/* Internal Team Notes */}
                <div style={{ paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <StickyNote size={13} color="#64748b" />
                    <span>Internal Notes ({selectedLead.pipeline?.notes?.length || 0})</span>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddNote(selectedLead);
                        }
                      }}
                      placeholder="Add an internal note (e.g. Call scheduled for Friday, sent BRSR deck)..."
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.8rem',
                        backgroundColor: '#ffffff',
                      }}
                    />
                    <button
                      type="button"
                      disabled={pipelineSaving || !noteDraft.trim()}
                      onClick={() => handleAddNote(selectedLead)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '7px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#004E35',
                        color: '#ffffff',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: pipelineSaving || !noteDraft.trim() ? 'not-allowed' : 'pointer',
                        opacity: pipelineSaving || !noteDraft.trim() ? 0.6 : 1,
                      }}
                    >
                      <Plus size={13} />
                      <span>Add Note</span>
                    </button>
                  </div>

                  {selectedLead.pipeline?.notes?.length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                      {selectedLead.pipeline.notes.map((note) => (
                        <div
                          key={note.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '7px',
                            backgroundColor: '#ffffff',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '8px',
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', color: '#1e293b', lineHeight: 1.45 }}>
                            <div>{note.text}</div>
                            <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '3px' }}>
                              <strong>{note.author}</strong> · {formatDateTime(note.createdAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={pipelineSaving}
                            onClick={() => handleDeleteNote(selectedLead, note.id)}
                            title="Delete note"
                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.76rem', color: '#94a3b8', fontStyle: 'italic' }}>
                      No internal notes yet.
                    </div>
                  )}
                </div>
              </div>

              {/* AI Lead Triage & Draft Reply Panel */}
              <div
                style={{
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    background: 'linear-gradient(135deg, #0f172a 0%, #134e4a 100%)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Sparkles size={15} color="#34d399" />
                      <span>AI Lead Triage &amp; Draft Reply</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', color: '#cbd5e1', marginTop: '3px' }}>
                      <ShieldCheck size={12} color="#6ee7b7" />
                      <span>Private Prepaid Gemini API · Email &amp; phone stripped before analysis</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={triageLoading}
                    onClick={() => handleRunLeadTriage(selectedLead, Boolean(selectedLead.aiTriage))}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 13px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: '#34d399',
                      color: '#022c22',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: triageLoading ? 'wait' : 'pointer',
                      opacity: triageLoading ? 0.75 : 1,
                    }}
                  >
                    {triageLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    <span>
                      {triageLoading
                        ? 'Analyzing…'
                        : selectedLead.aiTriage
                          ? 'Re-analyze'
                          : 'Analyze & Draft Reply'}
                    </span>
                  </button>
                </div>

                {triageError && (
                  <div
                    style={{
                      margin: '12px 16px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#991b1b',
                      fontSize: '0.8rem',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      lineHeight: 1.45,
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>{triageError}</span>
                  </div>
                )}

                {selectedLead.aiTriage ? (
                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {/* Triage Badges */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          backgroundColor: '#ecfdf5',
                          color: '#065f46',
                          border: '1px solid #a7f3d0',
                        }}
                      >
                        {selectedLead.aiTriage.serviceArea}
                      </span>
                      {(() => {
                        const u = getUrgencyStyle(selectedLead.aiTriage.urgency);
                        return (
                          <span
                            style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              backgroundColor: u.bg,
                              color: u.color,
                              border: `1px solid ${u.border}`,
                            }}
                          >
                            Urgency: {selectedLead.aiTriage.urgency}
                          </span>
                        );
                      })()}
                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          backgroundColor: selectedLead.aiTriage.fitScore >= 8 ? '#f0fdf4' : '#f8fafc',
                          color: selectedLead.aiTriage.fitScore >= 8 ? '#15803d' : '#334155',
                          border: '1px solid #cbd5e1',
                        }}
                      >
                        Fit: {selectedLead.aiTriage.fitScore}/10 ({selectedLead.aiTriage.fitLabel})
                      </span>
                      <span style={{ fontSize: '0.7rem', color: '#64748b', marginLeft: 'auto' }}>
                        {selectedLead.aiTriage.model} · {formatDateTime(selectedLead.aiTriage.analyzedAt)}
                      </span>
                    </div>

                    {/* Executive Summary & Next Steps */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '12px 14px',
                        fontSize: '0.83rem',
                        color: '#1e293b',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.74rem', textTransform: 'uppercase', color: '#64748b', marginBottom: '4px' }}>
                        Executive Summary
                      </div>
                      <p style={{ margin: 0, lineHeight: 1.5 }}>{selectedLead.aiTriage.summary}</p>

                      {selectedLead.aiTriage.suggestedNextSteps.length > 0 && (
                        <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.74rem', textTransform: 'uppercase', color: '#64748b', marginBottom: '4px' }}>
                            Suggested Next Steps
                          </div>
                          <ul style={{ margin: 0, paddingLeft: '18px', lineHeight: 1.55, color: '#334155' }}>
                            {selectedLead.aiTriage.suggestedNextSteps.map((step, idx) => (
                              <li key={idx}>{step}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Relevant Case Studies */}
                    {selectedLead.aiTriage.recommendedCaseStudies.length > 0 && (
                      <div
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '12px 14px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.74rem', textTransform: 'uppercase', color: '#64748b', marginBottom: '8px' }}>
                          <Briefcase size={13} color="#004E35" />
                          <span>Verified Envint Case Studies to Cite</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {selectedLead.aiTriage.recommendedCaseStudies.map((cs) => (
                            <div
                              key={cs.slug}
                              style={{
                                padding: '7px 10px',
                                borderRadius: '6px',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                fontSize: '0.8rem',
                              }}
                            >
                              <a
                                href={cs.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  color: '#004E35',
                                  fontWeight: 700,
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <span>{cs.title}</span>
                                <ExternalLink size={12} />
                              </a>
                              <div style={{ color: '#475569', fontSize: '0.75rem', marginTop: '2px' }}>
                                {cs.relevance}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Editable First-Response Email Draft */}
                    <div
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '12px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.74rem', textTransform: 'uppercase', color: '#64748b' }}>
                          Tailored First-Response Draft (Editable)
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              const full = `Subject: ${draftSubject}\n\n${draftBody}`;
                              navigator.clipboard?.writeText(full).catch(() => {});
                              setCopiedDraft(true);
                              setTimeout(() => setCopiedDraft(false), 1800);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: copiedDraft ? '#15803d' : '#334155',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            {copiedDraft ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedDraft ? 'Copied Draft' : 'Copy Email'}</span>
                          </button>
                          <a
                            href={buildMailtoHref(selectedLead, draftSubject, draftBody)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              backgroundColor: '#004E35',
                              color: '#ffffff',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              textDecoration: 'none',
                            }}
                          >
                            <Mail size={12} />
                            <span>Open in Mail App</span>
                          </a>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={draftSubject}
                        onChange={(e) => setDraftSubject(e.target.value)}
                        placeholder="Email subject..."
                        style={{
                          width: '100%',
                          padding: '7px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: '#0f172a',
                        }}
                      />
                      <textarea
                        rows={7}
                        value={draftBody}
                        onChange={(e) => setDraftBody(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '9px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.82rem',
                          lineHeight: 1.55,
                          color: '#1e293b',
                          fontFamily: 'inherit',
                          resize: 'vertical',
                        }}
                      />
                    </div>
                  </div>
                ) : !triageLoading && !triageError ? (
                  <div style={{ padding: '12px 16px', fontSize: '0.8rem', color: '#475569' }}>
                    Click <strong>Analyze &amp; Draft Reply</strong> to classify this inquiry by Envint service area, score commercial fit &amp; urgency, surface relevant Envint case studies, and draft a tailored first-response email.
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '8px',
                  borderTop: '1px solid #e2e8f0',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  disabled={busyId === selectedLead.id}
                  onClick={() => handleToggleProcessed(selectedLead)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: selectedLead.isProcessed ? '#f0fdf4' : '#ffffff',
                    color: selectedLead.isProcessed ? '#15803d' : '#334155',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>{selectedLead.isProcessed ? 'Marked as Handled (Reopen)' : 'Mark as Handled'}</span>
                </button>

                <a
                  href={buildMailtoHref(
                    selectedLead,
                    draftSubject || selectedLead.aiTriage?.draftReplySubject,
                    draftBody || selectedLead.aiTriage?.draftReplyBody,
                  )}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#3079bd',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <Mail size={15} />
                  <span>{selectedLead.aiTriage ? 'Reply with AI Draft' : 'Reply via Email'}</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
