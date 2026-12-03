'use server';

import { db, leadSubmissions, teamMembers, adminUsers, desc, eq } from '@envint/db';
import { requireRole, getCurrentUserInfo } from '@/lib/clerk-rbac';
import { revalidatePath } from 'next/cache';
import crypto from 'crypto';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LeadPipelineStage =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'PROPOSAL_SENT'
  | 'WON'
  | 'LOST';

const VALID_STAGES = new Set<LeadPipelineStage>([
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'PROPOSAL_SENT',
  'WON',
  'LOST',
]);

export interface LeadInternalNote {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface LeadPipelineState {
  stage: LeadPipelineStage;
  assignee: string | null;
  notes: LeadInternalNote[];
  updatedAt: string | null;
}

export interface LeadRecommendedCaseStudy {
  slug: string;
  title: string;
  url: string;
  relevance: string;
}

export interface LeadAiTriage {
  serviceArea: string;
  urgency: 'High' | 'Medium' | 'Low';
  fitScore: number;
  fitLabel: 'Strong Fit' | 'Moderate Fit' | 'Low Fit' | 'Non-Commercial';
  summary: string;
  suggestedNextSteps: string[];
  recommendedCaseStudies: LeadRecommendedCaseStudy[];
  draftReplySubject: string;
  draftReplyBody: string;
  analyzedAt: string;
  provider: 'gemini' | 'openrouter';
  model: string;
}

export interface LeadSubmissionItem {
  id: string;
  formType: string;
  fullName: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  location: string | null;
  category: string | null;
  message: string | null;
  ipAddress: string | null;
  isProcessed: boolean;
  createdAt: string;
  aiTriage: LeadAiTriage | null;
  pipeline: LeadPipelineState;
}

function extractAiTriage(metadata: unknown): LeadAiTriage | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const candidate = (metadata as Record<string, unknown>).aiTriage;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.serviceArea !== 'string' || typeof obj.draftReplyBody !== 'string') return null;
  return candidate as LeadAiTriage;
}

function extractPipeline(metadata: unknown, isProcessed: boolean): LeadPipelineState {
  const defaultState: LeadPipelineState = {
    stage: isProcessed ? 'CONTACTED' : 'NEW',
    assignee: null,
    notes: [],
    updatedAt: null,
  };
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return defaultState;
  const raw = (metadata as Record<string, unknown>).pipeline;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultState;
  const obj = raw as Record<string, unknown>;

  const stageCandidate = String(obj.stage || '').toUpperCase() as LeadPipelineStage;
  const stage: LeadPipelineStage = VALID_STAGES.has(stageCandidate)
    ? stageCandidate
    : isProcessed
      ? 'CONTACTED'
      : 'NEW';

  const assignee = typeof obj.assignee === 'string' && obj.assignee.trim() ? obj.assignee.trim() : null;
  const notes: LeadInternalNote[] = Array.isArray(obj.notes)
    ? obj.notes
        .filter((n): n is LeadInternalNote => Boolean(n && typeof n === 'object' && typeof (n as any).text === 'string'))
        .map((n) => ({
          id: String(n.id || crypto.randomUUID()),
          author: String(n.author || 'Envint Team'),
          text: String(n.text),
          createdAt: String(n.createdAt || new Date().toISOString()),
        }))
    : [];

  return {
    stage,
    assignee,
    notes,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : null,
  };
}

export async function getLeadSubmissions(): Promise<{
  success: boolean;
  leads: LeadSubmissionItem[];
  teamOptions: string[];
  role?: 'super_admin' | 'editor';
  error?: string;
}> {
  try {
    const role = await requireRole(['super_admin', 'editor']);
    const [rows, teamRows, adminRows] = await Promise.all([
      db
        .select({
          id: leadSubmissions.id,
          formType: leadSubmissions.formType,
          fullName: leadSubmissions.fullName,
          email: leadSubmissions.email,
          phone: leadSubmissions.phone,
          company: leadSubmissions.company,
          location: leadSubmissions.location,
          category: leadSubmissions.category,
          message: leadSubmissions.message,
          ipAddress: leadSubmissions.ipAddress,
          isProcessed: leadSubmissions.isProcessed,
          metadata: leadSubmissions.metadata,
          createdAt: leadSubmissions.createdAt,
        })
        .from(leadSubmissions)
        .orderBy(desc(leadSubmissions.createdAt))
        .limit(500),
      db.select({ name: teamMembers.name }).from(teamMembers),
      db.select({ name: adminUsers.name }).from(adminUsers),
    ]);

    const teamSet = new Set<string>();
    for (const a of adminRows) {
      if (a.name?.trim()) teamSet.add(a.name.trim());
    }
    for (const t of teamRows) {
      if (t.name?.trim()) teamSet.add(t.name.trim());
    }

    return {
      success: true,
      role,
      teamOptions: Array.from(teamSet).sort((a, b) => a.localeCompare(b)),
      leads: rows.map((r) => ({
        id: r.id,
        formType: r.formType,
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        company: r.company,
        location: r.location,
        category: r.category,
        message: r.message,
        ipAddress: r.ipAddress,
        isProcessed: r.isProcessed,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        aiTriage: extractAiTriage(r.metadata),
        pipeline: extractPipeline(r.metadata, r.isProcessed),
      })),
    };
  } catch (err: any) {
    console.error('[leads] getLeadSubmissions failed:', err);
    return {
      success: false,
      leads: [],
      teamOptions: [],
      error: err?.message || 'Failed to load leads from database.',
    };
  }
}

export async function toggleLeadProcessed(
  id: string,
  isProcessed: boolean,
): Promise<{ success: boolean; pipeline?: LeadPipelineState; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!UUID_REGEX.test(id)) {
      return { success: false, error: 'Invalid submission ID.' };
    }

    const [existing] = await db
      .select({ metadata: leadSubmissions.metadata, isProcessed: leadSubmissions.isProcessed })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);

    if (!existing) return { success: false, error: 'Lead not found.' };

    const meta =
      existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const currentPipeline = extractPipeline(meta, existing.isProcessed);
    const nextStage: LeadPipelineStage = isProcessed
      ? currentPipeline.stage === 'NEW'
        ? 'CONTACTED'
        : currentPipeline.stage
      : 'NEW';

    const nextPipeline: LeadPipelineState = {
      ...currentPipeline,
      stage: nextStage,
      updatedAt: new Date().toISOString(),
    };

    await db
      .update(leadSubmissions)
      .set({
        isProcessed,
        metadata: { ...meta, pipeline: nextPipeline },
      })
      .where(eq(leadSubmissions.id, id));

    revalidatePath('/leads');
    return { success: true, pipeline: nextPipeline };
  } catch (err: any) {
    console.error('[leads] toggleLeadProcessed failed:', err);
    return { success: false, error: err?.message || 'Failed to update lead status.' };
  }
}

export async function updateLeadPipelineAction(
  id: string,
  updates: { stage?: LeadPipelineStage; assignee?: string | null },
): Promise<{
  success: boolean;
  pipeline?: LeadPipelineState;
  isProcessed?: boolean;
  error?: string;
}> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!UUID_REGEX.test(id)) {
      return { success: false, error: 'Invalid submission ID.' };
    }
    if (updates.stage && !VALID_STAGES.has(updates.stage)) {
      return { success: false, error: 'Invalid pipeline stage.' };
    }

    const [existing] = await db
      .select({ metadata: leadSubmissions.metadata, isProcessed: leadSubmissions.isProcessed })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);

    if (!existing) return { success: false, error: 'Lead not found.' };

    const meta =
      existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const currentPipeline = extractPipeline(meta, existing.isProcessed);

    const nextStage = updates.stage ?? currentPipeline.stage;
    const nextAssignee =
      updates.assignee !== undefined
        ? (updates.assignee || '').trim().slice(0, 120) || null
        : currentPipeline.assignee;
    const nextIsProcessed = nextStage !== 'NEW';

    const nextPipeline: LeadPipelineState = {
      ...currentPipeline,
      stage: nextStage,
      assignee: nextAssignee,
      updatedAt: new Date().toISOString(),
    };

    await db
      .update(leadSubmissions)
      .set({
        isProcessed: nextIsProcessed,
        metadata: { ...meta, pipeline: nextPipeline },
      })
      .where(eq(leadSubmissions.id, id));

    revalidatePath('/leads');
    return { success: true, pipeline: nextPipeline, isProcessed: nextIsProcessed };
  } catch (err: any) {
    console.error('[leads] updateLeadPipelineAction failed:', err);
    return { success: false, error: err?.message || 'Failed to update lead pipeline.' };
  }
}

export async function addLeadNoteAction(
  id: string,
  noteText: string,
): Promise<{ success: boolean; pipeline?: LeadPipelineState; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!UUID_REGEX.test(id)) {
      return { success: false, error: 'Invalid submission ID.' };
    }
    const cleanText = noteText.trim().slice(0, 1500);
    if (!cleanText) {
      return { success: false, error: 'Note text cannot be empty.' };
    }

    const user = await getCurrentUserInfo();
    const author = user?.name || 'Envint Team';

    const [existing] = await db
      .select({ metadata: leadSubmissions.metadata, isProcessed: leadSubmissions.isProcessed })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);

    if (!existing) return { success: false, error: 'Lead not found.' };

    const meta =
      existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const currentPipeline = extractPipeline(meta, existing.isProcessed);

    const newNote: LeadInternalNote = {
      id: crypto.randomUUID(),
      author,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };

    const nextPipeline: LeadPipelineState = {
      ...currentPipeline,
      notes: [newNote, ...currentPipeline.notes].slice(0, 50),
      updatedAt: new Date().toISOString(),
    };

    await db
      .update(leadSubmissions)
      .set({
        metadata: { ...meta, pipeline: nextPipeline },
      })
      .where(eq(leadSubmissions.id, id));

    revalidatePath('/leads');
    return { success: true, pipeline: nextPipeline };
  } catch (err: any) {
    console.error('[leads] addLeadNoteAction failed:', err);
    return { success: false, error: err?.message || 'Failed to add internal note.' };
  }
}

export async function deleteLeadNoteAction(
  id: string,
  noteId: string,
): Promise<{ success: boolean; pipeline?: LeadPipelineState; error?: string }> {
  try {
    await requireRole(['super_admin', 'editor']);
    if (!UUID_REGEX.test(id)) {
      return { success: false, error: 'Invalid submission ID.' };
    }

    const [existing] = await db
      .select({ metadata: leadSubmissions.metadata, isProcessed: leadSubmissions.isProcessed })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, id))
      .limit(1);

    if (!existing) return { success: false, error: 'Lead not found.' };

    const meta =
      existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const currentPipeline = extractPipeline(meta, existing.isProcessed);

    const nextPipeline: LeadPipelineState = {
      ...currentPipeline,
      notes: currentPipeline.notes.filter((n) => n.id !== noteId),
      updatedAt: new Date().toISOString(),
    };

    await db
      .update(leadSubmissions)
      .set({
        metadata: { ...meta, pipeline: nextPipeline },
      })
      .where(eq(leadSubmissions.id, id));

    revalidatePath('/leads');
    return { success: true, pipeline: nextPipeline };
  } catch (err: any) {
    console.error('[leads] deleteLeadNoteAction failed:', err);
    return { success: false, error: err?.message || 'Failed to delete internal note.' };
  }
}

export async function deleteLeadSubmission(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(['super_admin']);
    if (!UUID_REGEX.test(id)) {
      return { success: false, error: 'Invalid submission ID.' };
    }

    await db.delete(leadSubmissions).where(eq(leadSubmissions.id, id));

    revalidatePath('/leads');
    return { success: true };
  } catch (err: any) {
    console.error('[leads] deleteLeadSubmission failed:', err);
    return { success: false, error: err?.message || 'Failed to delete submission.' };
  }
}
