'use client';

/**
 * ============================================================================
 * VISUAL STUDIO EDITOR (Master Shell Component)
 * ============================================================================
 * 
 * PURPOSE:
 * The primary entry point and orchestrator for the visual page builder (Schema v2).
 * Assembles the three-panel visual workspace:
 *   - Left Panel (PaletteSidebar): Component blocks catalog & document tree layers
 *   - Center Panel (StudioCanvas): Interactive live canvas with viewport emulation
 *   - Right Panel (InspectorSidebar): Dynamic styling, content, & responsive settings
 *   - Top Bar (StudioTopbar): Viewport switchers, undo/redo, save draft, publish
 * 
 * KEY RESPONSIBILITIES:
 * 1. Coordinates state with `studioReducer` (StudioState.ts) for undo/redo and tree edits.
 * 2. Handles hotkeys: Ctrl+Z (Undo), Ctrl+Y (Redo), Delete (Remove Node), Esc (Deselect).
 * 3. Handles publishing, draft persistence, scheduling, and revision rollback modals.
 * 4. Manages multi-device preview resizing (Desktop 100%, Tablet 768px, Mobile 375px).
 * ============================================================================
 */

import React, { useReducer, useEffect, useState, useRef, useCallback } from 'react';
import { PageBlockTree, ElementType, createDefaultNode, ElementStyles, type StudioDynamicModules } from '@envint/shared';
import { createInitialStudioState, studioReducer, StudioState } from './StudioState';
import { StudioTopbar } from './StudioTopbar';
import { PaletteSidebar } from './PaletteSidebar';
import { StudioCanvas, ZoomLevel } from './StudioCanvas';
import { InspectorSidebar } from './InspectorSidebar';
import { QuickPalette } from './QuickPalette';
import { VersionHistoryModal } from './VersionHistoryModal';
import { SeoSettingsModal } from './SeoSettingsModal';
import { Copy, X, Loader2 } from 'lucide-react';
import {
  saveDraftTreeAction,
  publishTreeAction,
  restorePageRevision,
  /* Schedule publish temporarily disabled
  scheduleTreePublishAction,
  cancelScheduledPublishAction,
  */
  duplicatePageAction,
} from '../../actions';
/* Schedule publish temporarily disabled
import { SchedulePublishModal } from './SchedulePublishModal';
*/
import {
  publishTemplateAction,
  restoreTemplateRevisionAction,
  saveTemplateDraftAction,
} from '../../../templates/actions';
import { GlobalImpactWarning } from './GlobalImpactWarning';

interface VisualStudioEditorProps {
  initialTree: PageBlockTree;
  teamMembers?: Array<{ name: string; role?: string | null; imageUrl?: string | null }>;
  dynamicModules?: StudioDynamicModules;
  slug: string;
  pageTitle: string;
  seoTitle?: string;
  seoDescription?: string;
  focusKeyphrase?: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  noIndex?: boolean;
  scheduledAt?: string | null;
  entityType?: 'page' | 'template';
  contentScope?: 'Page' | 'Record' | 'Shared template' | 'Global';
  dependencyCount?: number;
}

/* ─────────────────── Panel sizing (persisted, UI-only) ─────────────────── */

const PANEL_STORE_KEY = 'envint.studio.v2';
const LEFT_DEFAULT = 256;
const LEFT_MIN = 200;
const LEFT_MAX = 320;
const RIGHT_DEFAULT = 328;
const RIGHT_MIN = 280;
const RIGHT_MAX = 420;

interface PanelPrefs {
  leftWidth: number;
  rightWidth: number;
}

function loadPanelPrefs(): PanelPrefs {
  if (typeof window === 'undefined') return { leftWidth: LEFT_DEFAULT, rightWidth: RIGHT_DEFAULT };
  try {
    const raw = window.localStorage.getItem(PANEL_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PanelPrefs>;
      return {
        leftWidth: Math.min(LEFT_MAX, Math.max(LEFT_MIN, parsed.leftWidth || LEFT_DEFAULT)),
        rightWidth: Math.min(RIGHT_MAX, Math.max(RIGHT_MIN, parsed.rightWidth || RIGHT_DEFAULT)),
      };
    }
  } catch {
    /* ignore */
  }
  return { leftWidth: LEFT_DEFAULT, rightWidth: RIGHT_DEFAULT };
}

/* ═══════════════════════════ Shell component ═══════════════════════════ */

export function VisualStudioEditor({
  initialTree,
  teamMembers,
  dynamicModules,
  slug,
  pageTitle,
  seoTitle: initialSeoTitle = '',
  seoDescription: initialSeoDescription = '',
  focusKeyphrase: initialFocusKeyphrase = '',
  canonicalUrl: initialCanonicalUrl = '',
  ogImageUrl: initialOgImageUrl = '',
  noIndex: initialNoIndex = false,
  scheduledAt: initialScheduledAt = null,
  entityType = 'page',
  contentScope = 'Page',
  dependencyCount = 0,
}: VisualStudioEditorProps) {
  const [state, dispatch] = useReducer(
    studioReducer,
    createInitialStudioState(initialTree, teamMembers, dynamicModules),
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [zoom, setZoom] = useState<ZoomLevel>('fit');
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  /* SEO modal and settings state */
  const [currentSeoTitle, setCurrentSeoTitle] = useState(initialSeoTitle || '');
  const [currentSeoDescription, setCurrentSeoDescription] = useState(initialSeoDescription || '');
  const [currentFocusKeyphrase, setCurrentFocusKeyphrase] = useState(initialFocusKeyphrase || '');
  const [currentCanonicalUrl, setCurrentCanonicalUrl] = useState(initialCanonicalUrl || '');
  const [currentOgImageUrl, setCurrentOgImageUrl] = useState(initialOgImageUrl || '');
  const [currentNoIndex, setCurrentNoIndex] = useState(initialNoIndex ?? false);
  const [isSeoOpen, setIsSeoOpen] = useState(false);

  useEffect(() => {
    if (initialSeoTitle) setCurrentSeoTitle(initialSeoTitle);
    if (initialSeoDescription) setCurrentSeoDescription(initialSeoDescription);
    if (initialFocusKeyphrase !== undefined) setCurrentFocusKeyphrase(initialFocusKeyphrase);
    if (initialCanonicalUrl) setCurrentCanonicalUrl(initialCanonicalUrl);
    if (initialOgImageUrl) setCurrentOgImageUrl(initialOgImageUrl);
    if (initialNoIndex !== undefined) setCurrentNoIndex(initialNoIndex);
  }, [initialSeoTitle, initialSeoDescription, initialFocusKeyphrase, initialCanonicalUrl, initialOgImageUrl, initialNoIndex]);

  const seoRef = useRef({
    seoTitle: currentSeoTitle,
    seoDescription: currentSeoDescription,
    focusKeyphrase: currentFocusKeyphrase,
    canonicalUrl: currentCanonicalUrl,
    ogImageUrl: currentOgImageUrl,
    noIndex: currentNoIndex,
  });
  seoRef.current = {
    seoTitle: currentSeoTitle,
    seoDescription: currentSeoDescription,
    focusKeyphrase: currentFocusKeyphrase,
    canonicalUrl: currentCanonicalUrl,
    ogImageUrl: currentOgImageUrl,
    noIndex: currentNoIndex,
  };

  /* Scheduled publishing state (temporarily disabled)
  const [scheduledIso, setScheduledIso] = useState<string | null>(initialScheduledAt);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  */
  const [showImpactWarning, setShowImpactWarning] = useState(false);

  /* Duplicate Page modal state */
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [dupTitle, setDupTitle] = useState('');
  const [dupSlug, setDupSlug] = useState('');
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [dupError, setDupError] = useState<string | null>(null);

  /* Panel UI state */
  const [prefs, setPrefs] = useState<PanelPrefs>(loadPanelPrefs);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [quickPaletteOpen, setQuickPaletteOpen] = useState(false);
  const [resizing, setResizing] = useState<'left' | 'right' | null>(null);

  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightSaveRef = useRef(false);
  const dirtyRevisionRef = useRef(0);
  const lastSeenTreeRef = useRef(state.tree);
  if (lastSeenTreeRef.current !== state.tree) {
    lastSeenTreeRef.current = state.tree;
    dirtyRevisionRef.current += 1;
  }
  const [saveRetryTick, setSaveRetryTick] = useState(0);

  const leftPanelOffsetRef = useRef(leftCollapsed ? 56 : prefs.leftWidth);
  leftPanelOffsetRef.current = leftCollapsed ? 56 : prefs.leftWidth;

  /* Persist panel widths (debounced by nature of pointerup) */
  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_STORE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [prefs]);

  /* Responsive: auto-collapse panels on small viewports so the canvas stays usable.
     Only collapses (never force-re-expands) — the user can reopen via the toolbar. */
  useEffect(() => {
    const COLLAPSE_BELOW = 1024;
    const apply = () => {
      if (window.innerWidth < COLLAPSE_BELOW) {
        setLeftCollapsed(true);
        setRightCollapsed(true);
      }
    };
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, []);

  const showNotification = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  /* 1. Debounced Auto-Save to draft_blocks (race-safe: never drops edits made while a save is in flight) */
  useEffect(() => {
    if (!state.isDirty) return;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = setTimeout(async () => {
      if (inFlightSaveRef.current) return;
      inFlightSaveRef.current = true;
      const versionAtStart = dirtyRevisionRef.current;
      const treeSnapshot = stateRef.current.tree;
      const seoSnapshot = { ...seoRef.current };

      try {
        dispatch({ type: 'SET_SAVE_STATUS', status: 'saving' });
        if (entityType === 'template') await saveTemplateDraftAction(slug, treeSnapshot);
        else {
          await saveDraftTreeAction(slug, treeSnapshot, {
            title: pageTitle,
            ...seoSnapshot,
          });
        }
        if (dirtyRevisionRef.current === versionAtStart) {
          dispatch({ type: 'SET_SAVE_SUCCESS' });
        } else {
          // Newer edits arrived while this save was in flight — keep unsaved and schedule follow-up save
          dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
          setSaveRetryTick((n) => n + 1);
        }
      } catch (err) {
        console.error('Auto-save error:', err);
        dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
      } finally {
        inFlightSaveRef.current = false;
      }
    }, 1500);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [entityType, state.tree, state.isDirty, saveRetryTick, slug, pageTitle]);

  /* 2. Handlers */
  const stateRef = useRef(state);
  stateRef.current = state;

  const handleSaveDraft = useCallback(async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setIsSaving(true);
    inFlightSaveRef.current = true;
    const versionAtStart = dirtyRevisionRef.current;
    const treeSnapshot = stateRef.current.tree;
    const seoSnapshot = { ...seoRef.current };
    dispatch({ type: 'SET_SAVE_STATUS', status: 'saving' });
    try {
      if (entityType === 'template') await saveTemplateDraftAction(slug, treeSnapshot);
      else {
        await saveDraftTreeAction(slug, treeSnapshot, {
          title: pageTitle,
          ...seoSnapshot,
        });
      }
      if (dirtyRevisionRef.current === versionAtStart) {
        dispatch({ type: 'SET_SAVE_SUCCESS' });
      } else {
        dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
        setSaveRetryTick((n) => n + 1);
      }
      showNotification('Draft saved successfully to database!');
    } catch (err: any) {
      dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
      showNotification(`Failed to save draft: ${err.message}`, 'error');
    } finally {
      inFlightSaveRef.current = false;
      setIsSaving(false);
    }
  }, [entityType, slug, pageTitle]);

  const publishNow = useCallback(async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setIsPublishing(true);
    const versionAtStart = dirtyRevisionRef.current;
    const treeSnapshot = stateRef.current.tree;
    const seoSnapshot = { ...seoRef.current };
    try {
      if (entityType === 'template') {
        await publishTemplateAction({ slug, name: pageTitle, tree: treeSnapshot });
      } else {
        await publishTreeAction({
          slug,
          title: pageTitle,
          ...seoSnapshot,
          tree: treeSnapshot,
        });
      }
      if (dirtyRevisionRef.current === versionAtStart) {
        dispatch({ type: 'SET_SAVE_STATUS', status: 'published' });
      } else {
        dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
        setSaveRetryTick((n) => n + 1);
      }
      setShowImpactWarning(false);
      showNotification(`${entityType === 'template' ? 'Template' : 'Page'} published live! Public edge cache revalidated.`, 'success');
    } catch (err: any) {
      showNotification(`Publish failed: ${err.message}`, 'error');
    } finally {
      setIsPublishing(false);
    }
  }, [entityType, slug, pageTitle]);

  const handlePublish = useCallback(() => {
    if (entityType === 'template') setShowImpactWarning(true);
    else void publishNow();
  }, [entityType, publishNow]);

  const handleAddNode = useCallback(
    (type: ElementType, targetParentId?: string | null, position?: 'before' | 'after' | 'inside', relativeNodeId?: string) => {
      const newNode = createDefaultNode(type);
      dispatch({
        type: 'ADD_NODE',
        node: newNode,
        targetParentId,
        insertPosition: position,
        relativeNodeId,
      });
      showNotification(`Added ${newNode.name} to page`);
    },
    []
  );

  /* Schedule publish temporarily disabled
  const handleConfirmSchedule = useCallback(
    async (isoLocal: string) => {
      setIsScheduling(true);
      setScheduleError(null);
      try {
        // Persist the current draft first so the cron promotes exactly what
        // the editor is showing (draftBlocks is the source of truth for the
        // scheduled promotion).
        await saveDraftTreeAction(slug, stateRef.current.tree, {
          title: pageTitle,
          ...seoRef.current,
        });
        const res = await scheduleTreePublishAction({
          slug,
          title: pageTitle,
          ...seoRef.current,
          tree: stateRef.current.tree,
          scheduledAt: new Date(isoLocal).toISOString(),
        });
        setScheduledIso(res.scheduledAt);
        setIsScheduleOpen(false);
        dispatch({ type: 'SET_SAVE_STATUS', status: 'saved' });
        const when = new Date(res.scheduledAt).toLocaleString();
        showNotification(`Publish scheduled for ${when}. The live page is unchanged until then.`, 'success');
      } catch (err: any) {
        setScheduleError(err.message || 'Failed to schedule publish.');
      } finally {
        setIsScheduling(false);
      }
    },
    [slug, pageTitle]
  );

  const handleCancelSchedule = useCallback(async () => {
    try {
      await cancelScheduledPublishAction(slug);
      setScheduledIso(null);
      setIsScheduleOpen(false);
      showNotification('Scheduled publish cancelled.', 'info');
    } catch (err: any) {
      showNotification(`Failed to cancel schedule: ${err.message}`, 'error');
    }
  }, [slug]);
  */

  const handleRestoreRevision = async (revisionId: string) => {
    setIsHistoryOpen(false);
    showNotification('Restoring revision...', 'info');
    try {
      if (entityType === 'template') await restoreTemplateRevisionAction(slug, revisionId);
      else await restorePageRevision(slug, revisionId);
      window.location.reload();
    } catch (err: any) {
      showNotification(`Rollback failed: ${err.message}`, 'error');
    }
  };

  /* 3. Keyboard shortcuts */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inTextControl =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key.toLowerCase();

      // Cmd/Ctrl combos
      if (isCmdOrCtrl) {
        if (key === 'z' && !inTextControl) {
          e.preventDefault();
          if (e.shiftKey) dispatch({ type: 'REDO' });
          else dispatch({ type: 'UNDO' });
          return;
        }
        if (key === 'y' && !inTextControl) {
          e.preventDefault();
          dispatch({ type: 'REDO' });
          return;
        }
        if (key === 's') {
          e.preventDefault();
          handleSaveDraft();
          return;
        }
        if (key === 'k') {
          e.preventDefault();
          setQuickPaletteOpen((o) => !o);
          return;
        }
        if (key === '\\') {
          e.preventDefault();
          if (e.shiftKey) {
            setFocusMode((f) => !f);
          } else {
            // Toggle panels: if both visible → collapse both; else restore.
            setLeftCollapsed((l) => {
              setRightCollapsed((r) => (l && r ? false : !r));
              return !l;
            });
          }
          return;
        }
        if (key === 'd' && !inTextControl) {
          e.preventDefault();
          if (stateRef.current.selectedId) dispatch({ type: 'DUPLICATE_NODE', nodeId: stateRef.current.selectedId });
          return;
        }
        return;
      }

      // Non-modifier keys
      if (inTextControl) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (stateRef.current.selectedId) {
          e.preventDefault();
          dispatch({ type: 'DELETE_NODE', nodeId: stateRef.current.selectedId });
        }
        return;
      }

      if (e.key === 'Escape') {
        setQuickPaletteOpen(false);
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        // Select parent (walk up the tree)
        const selId = stateRef.current.selectedId;
        if (selId) {
          const parent = stateRef.current.tree.nodes[selId]?.parentId;
          if (parent !== undefined && parent !== null) {
            dispatch({ type: 'SELECT_NODE', id: parent });
          } else {
            dispatch({ type: 'SELECT_NODE', id: null });
          }
        }
        return;
      }

      if (e.shiftKey && key === 'f') {
        e.preventDefault();
        setFocusMode((f) => !f);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSaveDraft, focusMode]);

  /* 4. Panel resize (pointer capture drag handles) */
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: PointerEvent) => {
      if (resizing === 'left') {
        setPrefs((p) => ({ ...p, leftWidth: Math.min(LEFT_MAX, Math.max(LEFT_MIN, e.clientX)) }));
      } else {
        const w = e.clientX - leftPanelOffsetRef.current;
        setPrefs((p) => ({ ...p, rightWidth: Math.min(RIGHT_MAX, Math.max(RIGHT_MIN, w)) }));
      }
    };
    const onUp = () => setResizing(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizing]);

  const togglePanels = () => {
    if (leftCollapsed || rightCollapsed) {
      setLeftCollapsed(false);
      setRightCollapsed(false);
    } else {
      setLeftCollapsed(true);
      setRightCollapsed(true);
    }
  };

  /* Element-specific update for the canvas inline editor */
  const handleUpdateContent = useCallback((id: string, content: Partial<any>) => {
    dispatch({ type: 'UPDATE_CONTENT', nodeId: id, content });
  }, []);

  /* Drop-position indicator state (fires frequently during drag-over) */
  const handleDropTargetChange = useCallback((targetId: string | null, position: 'before' | 'after' | 'inside' | null) => {
    dispatch({ type: 'SET_DROP_TARGET', targetId, position });
  }, []);

  return (
    <div
      className="studio-shell flex h-screen w-screen flex-col overflow-hidden bg-[#090D14] text-white"
      style={{ height: '100dvh' }}
    >
      <StudioTopbar
        slug={slug}
        pageTitle={pageTitle}
        contentScope={contentScope}
        backHref={entityType === 'template' ? '/templates' : '/pages'}
        /* Schedule publish temporarily disabled
        allowScheduling={entityType === 'page'}
        */
        liveHref={entityType === 'template' ? null : undefined}
        state={state}
        onSetBreakpoint={(bp) => dispatch({ type: 'SET_BREAKPOINT', breakpoint: bp })}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenSeo={entityType === 'page' ? () => setIsSeoOpen(true) : undefined}
        onDuplicate={entityType === 'page' ? () => {
          const clean = slug.replace(/^\//, '');
          const baseSlug = clean === '' ? 'home' : clean;
          setDupTitle(`${pageTitle} (Copy)`);
          setDupSlug(`/${baseSlug}-copy`);
          setDupError(null);
          setIsDuplicateOpen(true);
        } : undefined}
        onSaveDraft={handleSaveDraft}
        onPublish={handlePublish}
        /* Schedule publish temporarily disabled
        onOpenSchedule={() => {
          setScheduleError(null);
          setIsScheduleOpen(true);
        }}
        onCancelSchedule={handleCancelSchedule}
        scheduledIso={scheduledIso}
        */
        isSaving={isSaving}
        isPublishing={isPublishing}
        leftCollapsed={leftCollapsed}
        rightCollapsed={rightCollapsed}
        focusMode={focusMode}
        onToggleLeft={() => setLeftCollapsed((v) => !v)}
        onToggleRight={() => setRightCollapsed((v) => !v)}
        onToggleFocus={() => setFocusMode((v) => !v)}
      />

      {/*
        Main 3-panel workspace. min-h-0 + min-w-0 everywhere so each panel
        scrolls independently; panels are either fixed/resizable widths or
        fully hidden (canvas takes the space instantly).
      */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && (
          <>
            <div className="relative flex min-h-0 min-w-0 overflow-hidden" style={{ width: leftCollapsed ? 56 : prefs.leftWidth }}>
              <PaletteSidebar
                state={state}
                collapsed={leftCollapsed}
                onToggleCollapsed={() => setLeftCollapsed((v) => !v)}
                onSelectNode={(id) => dispatch({ type: 'SELECT_NODE', id })}
                onAddNode={(type) => handleAddNode(type, state.selectedId, 'after', state.selectedId || undefined)}
                onDuplicateNode={(id) => dispatch({ type: 'DUPLICATE_NODE', nodeId: id })}
                onDeleteNode={(id) => dispatch({ type: 'DELETE_NODE', nodeId: id })}
                onMoveNode={(nodeId, targetParentId, targetIndex) =>
                  dispatch({ type: 'MOVE_NODE', nodeId, targetParentId, targetIndex })
                }
                onToggleVisibility={(id) => {
                  const bpKey = state.breakpoint;
                  const curr = state.tree.nodes[id]?.visibility?.[bpKey] !== false;
                  dispatch({ type: 'UPDATE_VISIBILITY', nodeId: id, visibility: { [bpKey]: !curr } });
                }}
                onRenameNode={(id, name) => dispatch({ type: 'RENAME_NODE', nodeId: id, name })}
                onSetLeftTab={(tab) => dispatch({ type: 'SET_LEFT_TAB', tab })}
              />
              {!leftCollapsed && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize components panel"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setResizing('left');
                  }}
                  onDoubleClick={() => setPrefs((p) => ({ ...p, leftWidth: LEFT_DEFAULT }))}
                  className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize transition-colors hover:bg-emerald-500/30"
                  title="Drag to resize · double-click to reset"
                />
              )}
            </div>

            {/* Right Inspector */}
            <div
              className="relative flex min-h-0 min-w-0 overflow-hidden"
              style={{ width: rightCollapsed ? 40 : prefs.rightWidth }}
            >
              <InspectorSidebar
                state={state}
                onUpdateContent={handleUpdateContent}
                onUpdateBinding={(id, field, binding) =>
                  dispatch({ type: 'UPDATE_BINDING', nodeId: id, field, binding })
                }
                onUpdateDynamicQuery={(id, query) =>
                  dispatch({ type: 'UPDATE_DYNAMIC_QUERY', nodeId: id, query })
                }
                onUpdateStyles={(id, styles, bp) =>
                  dispatch({ type: 'UPDATE_STYLES', nodeId: id, styles, breakpoint: bp })
                }
                onUpdateVisibility={(id, visibility) =>
                  dispatch({ type: 'UPDATE_VISIBILITY', nodeId: id, visibility })
                }
                onDuplicateNode={(id) => dispatch({ type: 'DUPLICATE_NODE', nodeId: id })}
                onDeleteNode={(id) => dispatch({ type: 'DELETE_NODE', nodeId: id })}
                onRenameNode={(id, name) => dispatch({ type: 'RENAME_NODE', nodeId: id, name })}
                onSelectNode={(id) => dispatch({ type: 'SELECT_NODE', id })}
                isCollapsed={rightCollapsed}
                onToggleCollapsed={() => setRightCollapsed((v) => !v)}
                width={prefs.rightWidth}
              />
              {!rightCollapsed && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize inspector panel"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setResizing('right');
                  }}
                  onDoubleClick={() => setPrefs((p) => ({ ...p, rightWidth: RIGHT_DEFAULT }))}
                  className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize transition-colors hover:bg-emerald-500/30"
                  title="Drag to resize · double-click to reset"
                />
              )}
            </div>
          </>
        )}

        {/* Center Visual Canvas — always rendered last so it keeps DOM order, flex-1 */}
        <StudioCanvas
          state={state}
          onSelectNode={(id) => dispatch({ type: 'SELECT_NODE', id: id as string | null })}
          onHoverNode={(id) => dispatch({ type: 'HOVER_NODE', id })}
          onAddNode={handleAddNode}
          onMoveNode={(nodeId, targetParentId, targetIndex) =>
            dispatch({ type: 'MOVE_NODE', nodeId, targetParentId, targetIndex })
          }
          onDuplicateNode={(id) => dispatch({ type: 'DUPLICATE_NODE', nodeId: id })}
          onDeleteNode={(id) => dispatch({ type: 'DELETE_NODE', nodeId: id })}
          onToggleVisibility={(id) => {
            const node = state.tree.nodes[id];
            if (!node) return;
            const bpKey = state.breakpoint as 'desktop' | 'tablet' | 'mobile';
            const curr = node.visibility?.[bpKey] !== false;
            dispatch({ type: 'UPDATE_VISIBILITY', nodeId: id, visibility: { [bpKey]: !curr } });
          }}
          onUpdateContent={handleUpdateContent}
          zoom={zoom}
          onZoomChange={setZoom}
          onDropTargetChange={handleDropTargetChange}
          dropTargetId={state.dropTargetId}
          dropPosition={state.dropPosition}
          isDragActive={state.dropTargetId !== null || state.draggedType !== null || state.draggedExistingId !== null}
        />
      </div>

      {/* Focus mode exit affordance */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-[#0D1220]/95 px-4 py-2 text-[11px] font-semibold text-emerald-300 shadow-2xl transition hover:bg-emerald-500 hover:text-slate-950"
        >
          Exit Focus Mode (Esc)
        </button>
      )}

      {/* Quick palette (Cmd/Ctrl+K) */}
      {quickPaletteOpen && (
        <QuickPalette
          state={state}
          onClose={() => setQuickPaletteOpen(false)}
          onAddNode={(type) => handleAddNode(type, state.selectedId, 'after', state.selectedId || undefined)}
          onSelectNode={(id) => dispatch({ type: 'SELECT_NODE', id })}
          onSaveDraft={handleSaveDraft}
          onSetBreakpoint={(bp) => dispatch({ type: 'SET_BREAKPOINT', breakpoint: bp })}
          onToggleFocus={() => setFocusMode((v) => !v)}
          onOpenNavigator={() => {
            setLeftCollapsed(false);
            dispatch({ type: 'SET_LEFT_TAB', tab: 'navigator' });
          }}
          onDuplicateNode={(id) => dispatch({ type: 'DUPLICATE_NODE', nodeId: id })}
          onDeleteNode={(id) => dispatch({ type: 'DELETE_NODE', nodeId: id })}
        />
      )}

      {/* Notification Toast */}
      {notification && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-2xl transition-all ${
            notification.type === 'error'
              ? 'bg-red-600 text-white'
              : notification.type === 'info'
                ? 'bg-blue-600 text-white'
                : 'bg-emerald-600 text-white'
          }`}
        >
          <span>{notification.message}</span>
        </div>
      )}

      {/* Version History Modal */}
      {isHistoryOpen && (
        <VersionHistoryModal slug={slug} entityType={entityType} onClose={() => setIsHistoryOpen(false)} onRestore={handleRestoreRevision} />
      )}

      {/* SEO Settings Modal */}
      {isSeoOpen && (
        <SeoSettingsModal
          slug={slug}
          pageTitle={pageTitle}
          tree={state.tree}
          seoTitle={currentSeoTitle}
          seoDescription={currentSeoDescription}
          focusKeyphrase={currentFocusKeyphrase}
          canonicalUrl={currentCanonicalUrl}
          ogImageUrl={currentOgImageUrl}
          noIndex={currentNoIndex}
          onUpdate={(fields) => {
            if (fields.seoTitle !== undefined) setCurrentSeoTitle(fields.seoTitle);
            if (fields.seoDescription !== undefined) setCurrentSeoDescription(fields.seoDescription);
            if (fields.focusKeyphrase !== undefined) setCurrentFocusKeyphrase(fields.focusKeyphrase);
            if (fields.canonicalUrl !== undefined) setCurrentCanonicalUrl(fields.canonicalUrl);
            if (fields.ogImageUrl !== undefined) setCurrentOgImageUrl(fields.ogImageUrl);
            if (fields.noIndex !== undefined) setCurrentNoIndex(fields.noIndex);
            dirtyRevisionRef.current += 1;
            dispatch({ type: 'SET_SAVE_STATUS', status: 'unsaved' });
          }}
          onClose={() => setIsSeoOpen(false)}
        />
      )}

      {/* Schedule Publish Modal (temporarily disabled)
      {entityType === 'page' && (
        <SchedulePublishModal
          open={isScheduleOpen}
          slug={slug}
          existingIso={scheduledIso}
          isScheduling={isScheduling}
          error={scheduleError}
          onClose={() => setIsScheduleOpen(false)}
          onConfirm={handleConfirmSchedule}
          onCancelSchedule={handleCancelSchedule}
        />
      )}
      */}

      {showImpactWarning && (
        <GlobalImpactWarning
          label={pageTitle}
          affectedRouteCount={dependencyCount}
          isPublishing={isPublishing}
          onCancel={() => setShowImpactWarning(false)}
          onConfirm={() => void publishNow()}
        />
      )}

      {/* Duplicate Page Modal */}
      {isDuplicateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-[#0D1220] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Copy size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Duplicate Page</h3>
                  <p className="text-[11px] text-slate-400">Clone current layout into a new draft</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDuplicateOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dupTitle.trim() || !dupSlug.trim()) {
                  setDupError('Title and Slug are required.');
                  return;
                }
                setIsDuplicating(true);
                setDupError(null);
                try {
                  const res = await duplicatePageAction({
                    sourceSlug: slug,
                    newSlug: dupSlug,
                    newTitle: dupTitle,
                  });
                  if (res && !res.success) {
                    setDupError(res.error || 'Failed to duplicate page');
                    setIsDuplicating(false);
                    return;
                  }
                  window.location.href = `/pages/editor?slug=${encodeURIComponent(res.slug || dupSlug)}`;
                } catch (err: any) {
                  setDupError(err.message || 'Failed to duplicate page');
                  setIsDuplicating(false);
                }
              }}
              className="space-y-4 p-5"
            >
              {dupError && (
                <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
                  {dupError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300">New Page Title *</label>
                <input
                  type="text"
                  required
                  value={dupTitle}
                  onChange={(e) => setDupTitle(e.target.value)}
                  placeholder="e.g. Energy Transition Strategy (Copy)"
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">New URL Slug *</label>
                <input
                  type="text"
                  required
                  value={dupSlug}
                  onChange={(e) => setDupSlug(e.target.value)}
                  placeholder="/new-page-url"
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-mono text-emerald-300 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-[11px] text-slate-400">
                Clones all blocks, styling, and configurations into a new <span className="font-semibold text-amber-400">DRAFT</span> page. You will be redirected to the new page editor immediately.
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDuplicateOpen(false)}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDuplicating}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {isDuplicating ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Duplicating…</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>Duplicate & Open</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* Keep ElementStyles referenced for the props type of dispatch helpers above. */
export type { ElementStyles, StudioState };
